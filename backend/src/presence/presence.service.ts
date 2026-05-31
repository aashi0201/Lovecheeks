import { Injectable, Inject, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis';

/**
 * Redis-backed Presence Service.
 *
 * Tracks user online/offline state using Redis keys with TTL.
 * Each heartbeat refreshes the TTL — if a user stops sending
 * heartbeats (disconnect, crash, etc.), Redis auto-expires them.
 *
 * Key schema:
 *   presence:{userId}        → JSON { socketId, roomId, mood, lastSeen }
 *   room:online:{roomId}     → Redis SET of userIds currently in the room
 *
 * Supabase-ready: This maps directly to Supabase Realtime Presence channels.
 */
@Injectable()
export class PresenceService {
  private readonly logger = new Logger(PresenceService.name);
  private readonly HEARTBEAT_TTL = 45; // seconds — if no heartbeat for 45s, user is offline
  private readonly PREFIX = 'presence:';
  private readonly ROOM_PREFIX = 'room:online:';

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  /**
   * Mark a user as online in a specific room.
   */
  async setOnline(
    userId: string,
    data: { socketId: string; roomId?: string; mood?: string },
  ): Promise<void> {
    const key = `${this.PREFIX}${userId}`;
    const payload = JSON.stringify({
      socketId: data.socketId,
      roomId: data.roomId || null,
      mood: data.mood || 'online',
      lastSeen: new Date().toISOString(),
    });

    await this.redis.setex(key, this.HEARTBEAT_TTL, payload);

    // Add user to the room's online set
    if (data.roomId) {
      await this.redis.sadd(`${this.ROOM_PREFIX}${data.roomId}`, userId);
    }

    this.logger.debug(`User ${userId} is now online`);
  }

  /**
   * Refresh heartbeat — extends the TTL.
   */
  async heartbeat(userId: string): Promise<void> {
    const key = `${this.PREFIX}${userId}`;
    const exists = await this.redis.exists(key);
    if (exists) {
      await this.redis.expire(key, this.HEARTBEAT_TTL);
    }
  }

  /**
   * Mark a user as offline, clean up room sets.
   */
  async setOffline(userId: string): Promise<void> {
    const key = `${this.PREFIX}${userId}`;

    // Get current data to know which room to clean up
    const raw = await this.redis.get(key);
    if (raw) {
      try {
        const data = JSON.parse(raw);
        if (data.roomId) {
          await this.redis.srem(`${this.ROOM_PREFIX}${data.roomId}`, userId);
        }
      } catch {
        // Corrupted data, just delete
      }
    }

    await this.redis.del(key);
    this.logger.debug(`User ${userId} is now offline`);
  }

  /**
   * Check if a user is online.
   */
  async isOnline(userId: string): Promise<boolean> {
    return (await this.redis.exists(`${this.PREFIX}${userId}`)) === 1;
  }

  /**
   * Get presence data for a specific user.
   */
  async getPresence(userId: string): Promise<{
    online: boolean;
    socketId?: string;
    roomId?: string;
    mood?: string;
    lastSeen?: string;
  }> {
    const raw = await this.redis.get(`${this.PREFIX}${userId}`);
    if (!raw) {
      return { online: false };
    }

    try {
      const data = JSON.parse(raw);
      return { online: true, ...data };
    } catch {
      return { online: false };
    }
  }

  /**
   * Get all online users in a room.
   */
  async getRoomOnlineUsers(roomId: string): Promise<string[]> {
    const userIds = await this.redis.smembers(`${this.ROOM_PREFIX}${roomId}`);

    // Verify each user is actually still online (TTL may have expired)
    const pipeline = this.redis.pipeline();
    for (const userId of userIds) {
      pipeline.exists(`${this.PREFIX}${userId}`);
    }
    const results = await pipeline.exec();

    const onlineUsers: string[] = [];
    const staleUsers: string[] = [];

    userIds.forEach((userId, index) => {
      const [err, exists] = results![index];
      if (!err && exists === 1) {
        onlineUsers.push(userId);
      } else {
        staleUsers.push(userId);
      }
    });

    // Clean up stale entries
    if (staleUsers.length > 0) {
      await this.redis.srem(`${this.ROOM_PREFIX}${roomId}`, ...staleUsers);
    }

    return onlineUsers;
  }

  /**
   * Get bulk presence for multiple users.
   * Efficient pipeline-based lookup.
   */
  async getBulkPresence(
    userIds: string[],
  ): Promise<Map<string, { online: boolean; mood?: string }>> {
    if (userIds.length === 0) return new Map();

    const pipeline = this.redis.pipeline();
    for (const userId of userIds) {
      pipeline.get(`${this.PREFIX}${userId}`);
    }
    const results = await pipeline.exec();

    const presenceMap = new Map<string, { online: boolean; mood?: string }>();

    userIds.forEach((userId, index) => {
      const [err, raw] = results![index];
      if (!err && raw) {
        try {
          const data = JSON.parse(raw as string);
          presenceMap.set(userId, { online: true, mood: data.mood });
        } catch {
          presenceMap.set(userId, { online: false });
        }
      } else {
        presenceMap.set(userId, { online: false });
      }
    });

    return presenceMap;
  }

  /**
   * Move a user from one room to another.
   */
  async switchRoom(
    userId: string,
    fromRoomId: string | null,
    toRoomId: string,
    socketId: string,
    mood?: string,
  ): Promise<void> {
    if (fromRoomId) {
      await this.redis.srem(`${this.ROOM_PREFIX}${fromRoomId}`, userId);
    }
    await this.setOnline(userId, { socketId, roomId: toRoomId, mood });
  }

  /**
   * Get total online user count (for dashboard/stats).
   */
  async getTotalOnlineCount(): Promise<number> {
    let cursor = '0';
    let count = 0;

    do {
      const [nextCursor, keys] = await this.redis.scan(
        cursor,
        'MATCH',
        `${this.PREFIX}*`,
        'COUNT',
        100,
      );
      cursor = nextCursor;
      count += keys.length;
    } while (cursor !== '0');

    return count;
  }
}
