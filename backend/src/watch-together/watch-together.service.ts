import { Injectable, Inject, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis';

/**
 * Watch Together Sync Engine.
 *
 * Manages synchronized media playback state across all users in a room.
 * The state is stored in Redis for instant access and auto-cleanup.
 *
 * Sync model:
 *   - One user is the "host" who controls playback
 *   - All state changes (play, pause, seek) are broadcast to the room
 *   - Late joiners get the current state immediately
 *   - Server calculates "real" position based on server time
 *
 * Key schema:
 *   watch:{roomId} → JSON { mediaUrl, hostId, state, position, updatedAt, ... }
 */

export interface WatchState {
  roomId: string;
  mediaUrl: string;
  mediaTitle: string;
  hostId: string;
  state: 'playing' | 'paused' | 'buffering' | 'idle';
  position: number;       // seconds
  duration: number;       // total duration in seconds
  playbackRate: number;   // 1.0 = normal speed
  updatedAt: number;      // timestamp when state was last changed
  viewers: string[];      // user IDs currently watching
}

@Injectable()
export class WatchTogetherService {
  private readonly logger = new Logger(WatchTogetherService.name);
  private readonly PREFIX = 'watch:';
  private readonly SESSION_TTL = 3600 * 6; // 6 hours

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  /**
   * Start a watch session in a room.
   */
  async startSession(
    roomId: string,
    hostId: string,
    mediaUrl: string,
    mediaTitle: string,
    duration: number,
  ): Promise<WatchState> {
    const state: WatchState = {
      roomId,
      mediaUrl,
      mediaTitle,
      hostId,
      state: 'paused',
      position: 0,
      duration,
      playbackRate: 1.0,
      updatedAt: Date.now(),
      viewers: [hostId],
    };

    await this.redis.setex(
      `${this.PREFIX}${roomId}`,
      this.SESSION_TTL,
      JSON.stringify(state),
    );

    this.logger.log(`Watch session started in room ${roomId} by ${hostId}`);
    return state;
  }

  /**
   * Get current watch state for a room (late joiner sync).
   * Calculates real-time position based on elapsed time.
   */
  async getState(roomId: string): Promise<WatchState | null> {
    const raw = await this.redis.get(`${this.PREFIX}${roomId}`);
    if (!raw) return null;

    try {
      const state: WatchState = JSON.parse(raw);

      // Calculate real position if playing
      if (state.state === 'playing') {
        const elapsed = (Date.now() - state.updatedAt) / 1000;
        state.position = Math.min(
          state.position + elapsed * state.playbackRate,
          state.duration,
        );
      }

      return state;
    } catch {
      return null;
    }
  }

  /**
   * Update playback state (play, pause, seek).
   * Only the host can update.
   */
  async updateState(
    roomId: string,
    hostId: string,
    update: Partial<Pick<WatchState, 'state' | 'position' | 'playbackRate'>>,
  ): Promise<WatchState | null> {
    const current = await this.getRawState(roomId);
    if (!current || current.hostId !== hostId) return null;

    // Merge update
    if (update.state !== undefined) current.state = update.state;
    if (update.position !== undefined) current.position = update.position;
    if (update.playbackRate !== undefined) current.playbackRate = update.playbackRate;
    current.updatedAt = Date.now();

    await this.redis.setex(
      `${this.PREFIX}${roomId}`,
      this.SESSION_TTL,
      JSON.stringify(current),
    );

    return current;
  }

  /**
   * Add a viewer to the session.
   */
  async addViewer(roomId: string, userId: string): Promise<void> {
    const state = await this.getRawState(roomId);
    if (!state) return;

    if (!state.viewers.includes(userId)) {
      state.viewers.push(userId);
      await this.redis.setex(
        `${this.PREFIX}${roomId}`,
        this.SESSION_TTL,
        JSON.stringify(state),
      );
    }
  }

  /**
   * Remove a viewer from the session.
   */
  async removeViewer(roomId: string, userId: string): Promise<void> {
    const state = await this.getRawState(roomId);
    if (!state) return;

    state.viewers = state.viewers.filter((id) => id !== userId);

    // If no viewers left, end session
    if (state.viewers.length === 0) {
      await this.endSession(roomId);
      return;
    }

    // If host left, transfer to next viewer
    if (state.hostId === userId) {
      state.hostId = state.viewers[0];
      this.logger.log(`Host transferred to ${state.hostId} in room ${roomId}`);
    }

    await this.redis.setex(
      `${this.PREFIX}${roomId}`,
      this.SESSION_TTL,
      JSON.stringify(state),
    );
  }

  /**
   * Transfer host control to another user.
   */
  async transferHost(
    roomId: string,
    currentHostId: string,
    newHostId: string,
  ): Promise<boolean> {
    const state = await this.getRawState(roomId);
    if (!state || state.hostId !== currentHostId) return false;

    if (!state.viewers.includes(newHostId)) return false;

    state.hostId = newHostId;
    state.updatedAt = Date.now();

    await this.redis.setex(
      `${this.PREFIX}${roomId}`,
      this.SESSION_TTL,
      JSON.stringify(state),
    );

    return true;
  }

  /**
   * End a watch session.
   */
  async endSession(roomId: string): Promise<void> {
    await this.redis.del(`${this.PREFIX}${roomId}`);
    this.logger.log(`Watch session ended in room ${roomId}`);
  }

  /**
   * Check if a room has an active watch session.
   */
  async hasActiveSession(roomId: string): Promise<boolean> {
    return (await this.redis.exists(`${this.PREFIX}${roomId}`)) === 1;
  }

  // ── Internal ──────────────────────────────────────────────

  private async getRawState(roomId: string): Promise<WatchState | null> {
    const raw = await this.redis.get(`${this.PREFIX}${roomId}`);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
}
