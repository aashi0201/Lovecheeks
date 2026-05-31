import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RoomsService } from '../rooms/rooms.service';
import { NotificationsService } from '../notifications/notifications.service';

/**
 * Scheduled Tasks.
 *
 * Centralized cron jobs for background maintenance.
 * All jobs are idempotent and safe to run concurrently.
 */
@Injectable()
export class TasksService {
  private readonly logger = new Logger(TasksService.name);

  constructor(
    private readonly roomsService: RoomsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Clean up expired temporary rooms.
   * Runs every 15 minutes.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async cleanupExpiredRooms() {
    try {
      const count = await this.roomsService.cleanupExpiredRooms();
      if (count > 0) {
        this.logger.log(`[Cron] Cleaned ${count} expired rooms`);
      }
    } catch (error: any) {
      this.logger.error(`[Cron] Room cleanup failed: ${error.message}`);
    }
  }

  /**
   * Clean up old read notifications (older than 30 days).
   * Runs daily at 3:00 AM.
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupOldNotifications() {
    try {
      const count = await this.notificationsService.cleanupOldNotifications(30);
      if (count > 0) {
        this.logger.log(`[Cron] Cleaned ${count} old notifications`);
      }
    } catch (error: any) {
      this.logger.error(`[Cron] Notification cleanup failed: ${error.message}`);
    }
  }
}
