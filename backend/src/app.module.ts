import { Module } from '@nestjs/common';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

// Core infrastructure
import { AppConfigModule } from './config';
import { DatabaseModule } from './database';
import { RedisModule } from './redis';

// Feature modules
import { UsersModule } from './users';
import { AuthModule } from './auth';
import { CouplesModule } from './couples';
import { RoomsModule } from './rooms';
import { ChatModule } from './chat';
import { PresenceModule } from './presence';
import { MediaModule } from './media';
import { IcebreakersModule } from './icebreakers';
import { NotificationsModule } from './notifications';
import { WatchTogetherModule } from './watch-together';
import { SecretSnapsModule } from './secret-snaps';
import { DailyPromptsModule } from './daily-prompts';

// Background tasks & monitoring
import { TasksModule } from './tasks';
import { HealthModule } from './health';

@Module({
  imports: [
    // ── Core Infrastructure ──────────────────────────────────
    AppConfigModule,
    DatabaseModule,
    RedisModule,
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot({
      wildcard: true,        // Enable 'user.*' style events
      delimiter: '.',
      maxListeners: 20,
      verboseMemoryLeak: true,
    }),

    // Global rate limiting
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            ttl: config.get<number>('THROTTLE_TTL', 60000),
            limit: config.get<number>('THROTTLE_LIMIT', 100),
          },
        ],
      }),
    }),

    // ── Feature Modules ──────────────────────────────────────
    UsersModule,
    AuthModule,
    CouplesModule,
    RoomsModule,
    ChatModule,
    PresenceModule,
    MediaModule,
    IcebreakersModule,
    NotificationsModule,
    WatchTogetherModule,
    SecretSnapsModule,
    DailyPromptsModule,

    // ── Background & Monitoring ──────────────────────────────
    TasksModule,
    HealthModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}

