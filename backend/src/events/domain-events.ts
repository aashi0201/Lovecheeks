/**
 * Domain events for cross-module communication.
 *
 * Using NestJS EventEmitter pattern so modules stay decoupled.
 * When we migrate to Supabase, these map to Postgres triggers
 * or Supabase Edge Function webhooks.
 */

// ── Auth Events ──────────────────────────────────────────
export class UserRegisteredEvent {
  constructor(
    public readonly userId: string,
    public readonly email: string,
    public readonly username: string,
  ) {}
}

export class UserLoggedInEvent {
  constructor(
    public readonly userId: string,
    public readonly ip: string,
  ) {}
}

// ── Room Events ──────────────────────────────────────────
export class RoomCreatedEvent {
  constructor(
    public readonly roomId: string,
    public readonly ownerId: string,
    public readonly name: string,
    public readonly vibeTheme: string,
  ) {}
}

export class UserJoinedRoomEvent {
  constructor(
    public readonly roomId: string,
    public readonly userId: string,
    public readonly joinMethod: 'direct' | 'invite' | 'qr',
  ) {}
}

export class UserLeftRoomEvent {
  constructor(
    public readonly roomId: string,
    public readonly userId: string,
  ) {}
}

export class RoomDeletedEvent {
  constructor(
    public readonly roomId: string,
    public readonly ownerId: string,
  ) {}
}

// ── Chat Events ──────────────────────────────────────────
export class MessageSentEvent {
  constructor(
    public readonly messageId: string,
    public readonly roomId: string,
    public readonly senderId: string,
    public readonly type: string,
  ) {}
}

export class MessageDeletedEvent {
  constructor(
    public readonly messageId: string,
    public readonly roomId: string,
    public readonly deletedBy: string,
  ) {}
}

// ── Presence Events ──────────────────────────────────────
export class UserOnlineEvent {
  constructor(
    public readonly userId: string,
    public readonly socketId: string,
  ) {}
}

export class UserOfflineEvent {
  constructor(public readonly userId: string) {}
}

export class MoodChangedEvent {
  constructor(
    public readonly userId: string,
    public readonly previousMood: string,
    public readonly newMood: string,
  ) {}
}

// ── Media Events ─────────────────────────────────────────
export class FileUploadedEvent {
  constructor(
    public readonly userId: string,
    public readonly fileKey: string,
    public readonly fileType: string,
    public readonly sizeBytes: number,
  ) {}
}

// ── Notification Events ──────────────────────────────────
export class NotificationCreatedEvent {
  constructor(
    public readonly recipientId: string,
    public readonly type: string,
    public readonly title: string,
    public readonly body: string,
    public readonly metadata?: Record<string, any>,
  ) {}
}

// ── Couple Events ────────────────────────────────────────
export class CouplePairedEvent {
  constructor(
    public readonly coupleId: string,
    public readonly userOneId: string,
    public readonly userTwoId: string,
  ) {}
}

export class CoupleUnpairedEvent {
  constructor(
    public readonly coupleId: string,
    public readonly userOneId: string,
    public readonly userTwoId: string,
    public readonly initiatedBy: string,
  ) {}
}

export class StreakMilestoneEvent {
  constructor(
    public readonly coupleId: string,
    public readonly streakDays: number,
  ) {}
}

// ── Secret Snap Events ───────────────────────────────────
export class SecretSnapRevealedEvent {
  constructor(
    public readonly coupleId: string,
    public readonly round: string,
    public readonly snapOneId: string,
    public readonly snapTwoId: string,
  ) {}
}

// ── Daily Prompt Events ──────────────────────────────────
export class PromptAnsweredEvent {
  constructor(
    public readonly coupleId: string,
    public readonly round: string,
    public readonly compatible?: boolean,
  ) {}
}
