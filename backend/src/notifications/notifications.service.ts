import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import { Notification, NotificationType } from './entities';
import {
  UserJoinedRoomEvent,
  MessageSentEvent,
  NotificationCreatedEvent,
} from '../events';

/**
 * Notification Service.
 *
 * Handles creating, reading, and managing in-app notifications.
 * Listens to domain events to auto-generate notifications.
 *
 * Supabase-ready: Replace with Supabase Realtime subscriptions
 * and Postgres triggers for notification creation.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notifRepo: Repository<Notification>,
  ) {}

  /**
   * Create a notification for a user.
   */
  async create(data: {
    recipientId: string;
    type: NotificationType;
    title: string;
    body: string;
    metadata?: Record<string, any>;
  }): Promise<Notification> {
    const notification = this.notifRepo.create(data);
    const saved = await this.notifRepo.save(notification);
    this.logger.debug(`Notification created for ${data.recipientId}: ${data.title}`);
    return saved;
  }

  /**
   * Get notifications for a user (paginated, newest first).
   */
  async getUserNotifications(
    userId: string,
    page: number = 1,
    limit: number = 20,
  ): Promise<{ notifications: Notification[]; total: number; unreadCount: number }> {
    const [notifications, total] = await this.notifRepo.findAndCount({
      where: { recipientId: userId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const unreadCount = await this.notifRepo.count({
      where: { recipientId: userId, isRead: false },
    });

    return { notifications, total, unreadCount };
  }

  /**
   * Get unread count only (for badge).
   */
  async getUnreadCount(userId: string): Promise<number> {
    return this.notifRepo.count({
      where: { recipientId: userId, isRead: false },
    });
  }

  /**
   * Mark a single notification as read.
   */
  async markAsRead(notificationId: string, userId: string): Promise<void> {
    await this.notifRepo.update(
      { id: notificationId, recipientId: userId },
      { isRead: true, readAt: new Date() },
    );
  }

  /**
   * Mark all notifications as read for a user.
   */
  async markAllAsRead(userId: string): Promise<void> {
    await this.notifRepo.update(
      { recipientId: userId, isRead: false },
      { isRead: true, readAt: new Date() },
    );
  }

  /**
   * Delete old read notifications (cleanup cron).
   */
  async cleanupOldNotifications(olderThanDays: number = 30): Promise<number> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - olderThanDays);

    const result = await this.notifRepo.delete({
      isRead: true,
      createdAt: LessThan(cutoff),
    });

    const deletedCount = result.affected || 0;
    if (deletedCount > 0) {
      this.logger.log(`Cleaned up ${deletedCount} old notifications`);
    }
    return deletedCount;
  }

  // ──────────────────────────────────────────────────────────
  // Event Listeners — Auto-generate notifications
  // ──────────────────────────────────────────────────────────

  @OnEvent('notification.created')
  async handleNotificationCreated(event: NotificationCreatedEvent) {
    await this.create({
      recipientId: event.recipientId,
      type: event.type as NotificationType,
      title: event.title,
      body: event.body,
      metadata: event.metadata,
    });
  }
}
