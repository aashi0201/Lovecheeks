import {
  Injectable,
  Inject,
  Logger,
  BadRequestException,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Or, Equal } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis';
import { Couple, CoupleStatus } from './entities';
import { UpdateCoupleDto } from './dto';

/**
 * Couples Service.
 *
 * Handles the full lifecycle of a couple pairing:
 *   1. Generate pairing code (Redis, 5-min TTL)
 *   2. Partner enters code → couple is created
 *   3. Manage couple settings, nicknames, streaks
 *   4. Unpair / end relationship
 *
 * Redis key schema:
 *   pairing:{code}         → JSON { userId, createdAt }   TTL = 300s
 *   pairing:user:{userId}  → code (to prevent multiple active codes)
 *
 * Business rules:
 *   - A user can only be in ONE active couple at a time
 *   - Pairing codes are single-use and expire after 5 minutes
 *   - Both users must not already be paired
 */
@Injectable()
export class CouplesService {
  private readonly logger = new Logger(CouplesService.name);
  private readonly PAIRING_TTL = 300; // 5 minutes
  private readonly PAIRING_PREFIX = 'pairing:';
  private readonly USER_PAIRING_PREFIX = 'pairing:user:';

  constructor(
    @InjectRepository(Couple)
    private readonly coupleRepo: Repository<Couple>,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ──────────────────────────────────────────────────────────
  // Pairing Flow
  // ──────────────────────────────────────────────────────────

  /**
   * Generate a 6-character pairing code for the current user.
   * Stored in Redis with a 5-minute TTL.
   */
  async generatePairingCode(userId: string): Promise<{ code: string; expiresInSeconds: number }> {
    // Check if user is already paired
    const existingCouple = await this.getActiveCouple(userId);
    if (existingCouple) {
      throw new ConflictException('You are already paired with someone. Unpair first.');
    }

    // Check for existing active code — revoke it
    const existingCode = await this.redis.get(`${this.USER_PAIRING_PREFIX}${userId}`);
    if (existingCode) {
      await this.redis.del(`${this.PAIRING_PREFIX}${existingCode}`);
      await this.redis.del(`${this.USER_PAIRING_PREFIX}${userId}`);
    }

    // Generate unique 6-char code
    const code = this.generateCode();

    // Store in Redis
    const pipeline = this.redis.pipeline();
    pipeline.setex(
      `${this.PAIRING_PREFIX}${code}`,
      this.PAIRING_TTL,
      JSON.stringify({ userId, createdAt: Date.now() }),
    );
    pipeline.setex(
      `${this.USER_PAIRING_PREFIX}${userId}`,
      this.PAIRING_TTL,
      code,
    );
    await pipeline.exec();

    this.logger.log(`Pairing code generated for user ${userId}`);

    return { code, expiresInSeconds: this.PAIRING_TTL };
  }

  /**
   * Enter a partner's pairing code to create a couple.
   */
  async enterPairingCode(
    userId: string,
    code: string,
  ): Promise<Couple> {
    // Check if user is already paired
    const existingCouple = await this.getActiveCouple(userId);
    if (existingCouple) {
      throw new ConflictException('You are already paired with someone');
    }

    // Look up the code in Redis
    const raw = await this.redis.get(`${this.PAIRING_PREFIX}${code}`);
    if (!raw) {
      throw new BadRequestException('Invalid or expired pairing code');
    }

    let data: { userId: string };
    try {
      data = JSON.parse(raw);
    } catch {
      throw new BadRequestException('Corrupted pairing code');
    }

    // Cannot pair with yourself
    if (data.userId === userId) {
      throw new BadRequestException('You cannot pair with yourself');
    }

    // Check if the code creator is already paired (race condition guard)
    const partnerCouple = await this.getActiveCouple(data.userId);
    if (partnerCouple) {
      throw new ConflictException('Your partner is already paired with someone');
    }

    // Create the couple! 🎉
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    const couple = this.coupleRepo.create({
      userOneId: data.userId,  // Code generator is "user one"
      userTwoId: userId,        // Code enterer is "user two"
      anniversaryDate: today,
      status: CoupleStatus.ACTIVE,
    });

    const saved = await this.coupleRepo.save(couple);

    // Clean up Redis
    const pipeline = this.redis.pipeline();
    pipeline.del(`${this.PAIRING_PREFIX}${code}`);
    pipeline.del(`${this.USER_PAIRING_PREFIX}${data.userId}`);
    await pipeline.exec();

    // Emit domain event
    this.eventEmitter.emit('couple.paired', {
      coupleId: saved.id,
      userOneId: data.userId,
      userTwoId: userId,
    });

    this.logger.log(
      `Couple created: ${data.userId} ❤️ ${userId} (${saved.id})`,
    );

    // Re-fetch with relations
    return this.getCoupleById(saved.id);
  }

  // ──────────────────────────────────────────────────────────
  // Couple Management
  // ──────────────────────────────────────────────────────────

  /**
   * Get the active couple for a user.
   */
  async getActiveCouple(userId: string): Promise<Couple | null> {
    return this.coupleRepo.findOne({
      where: [
        { userOneId: userId, status: CoupleStatus.ACTIVE },
        { userTwoId: userId, status: CoupleStatus.ACTIVE },
      ],
      relations: { userOne: true, userTwo: true },
    });
  }

  /**
   * Get couple by ID with relations.
   */
  async getCoupleById(coupleId: string): Promise<Couple> {
    const couple = await this.coupleRepo.findOne({
      where: { id: coupleId },
      relations: { userOne: true, userTwo: true },
    });
    if (!couple) throw new NotFoundException('Couple not found');
    return couple;
  }

  /**
   * Get the partner's user ID for a given user.
   */
  async getPartnerId(userId: string): Promise<string | null> {
    const couple = await this.getActiveCouple(userId);
    if (!couple) return null;
    return couple.userOneId === userId ? couple.userTwoId : couple.userOneId;
  }

  /**
   * Update couple settings (nickname, anniversary, theme).
   */
  async updateCouple(
    userId: string,
    dto: UpdateCoupleDto,
  ): Promise<Couple> {
    const couple = await this.getActiveCouple(userId);
    if (!couple) {
      throw new NotFoundException('You are not currently paired');
    }

    // Determine which user is making the update
    const isUserOne = couple.userOneId === userId;

    if (dto.nicknameForPartner !== undefined) {
      // The nickname is what THIS user calls their PARTNER
      // So user one sets nicknameForUserTwo, and vice versa
      if (isUserOne) {
        couple.nicknameForUserTwo = dto.nicknameForPartner;
      } else {
        couple.nicknameForUserOne = dto.nicknameForPartner;
      }
    }

    if (dto.anniversaryDate !== undefined) {
      couple.anniversaryDate = dto.anniversaryDate;
    }

    if (dto.theme !== undefined) {
      couple.theme = dto.theme;
    }

    return this.coupleRepo.save(couple);
  }

  /**
   * Get couple stats: days together, streak, milestones.
   */
  async getCoupleStats(userId: string): Promise<{
    daysTogether: number;
    monthsTogether: number;
    yearsTogether: number;
    streakDays: number;
    nextMilestone: { label: string; daysUntil: number };
  }> {
    const couple = await this.getActiveCouple(userId);
    if (!couple) {
      throw new NotFoundException('You are not currently paired');
    }

    const anniversary = new Date(couple.anniversaryDate);
    const now = new Date();
    const diffMs = now.getTime() - anniversary.getTime();
    const daysTogether = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    const monthsTogether = this.getMonthsDiff(anniversary, now);
    const yearsTogether = Math.floor(monthsTogether / 12);

    // Calculate next milestone
    const milestones = [
      { days: 7, label: '1 Week' },
      { days: 30, label: '1 Month' },
      { days: 100, label: '100 Days' },
      { days: 180, label: '6 Months' },
      { days: 365, label: '1 Year' },
      { days: 500, label: '500 Days' },
      { days: 730, label: '2 Years' },
      { days: 1000, label: '1000 Days' },
      { days: 1095, label: '3 Years' },
      { days: 1825, label: '5 Years' },
    ];

    const nextMilestone = milestones.find((m) => m.days > daysTogether) || {
      days: daysTogether + 365,
      label: `${yearsTogether + 1} Years`,
    };

    return {
      daysTogether,
      monthsTogether,
      yearsTogether,
      streakDays: couple.streakDays,
      nextMilestone: {
        label: nextMilestone.label,
        daysUntil: nextMilestone.days - daysTogether,
      },
    };
  }

  /**
   * Record daily streak activity (e.g. both users chatted today).
   */
  async recordStreakActivity(userId: string): Promise<{ streakDays: number }> {
    const couple = await this.getActiveCouple(userId);
    if (!couple) {
      throw new NotFoundException('You are not currently paired');
    }

    const now = new Date();
    const lastActivity = couple.lastStreakActivity
      ? new Date(couple.lastStreakActivity)
      : null;

    if (lastActivity) {
      const hoursSince = (now.getTime() - lastActivity.getTime()) / (1000 * 60 * 60);

      if (hoursSince < 24) {
        // Already recorded today
        return { streakDays: couple.streakDays };
      }

      if (hoursSince > 48) {
        // Streak broken — reset
        couple.streakDays = 1;
      } else {
        // Continue streak
        couple.streakDays += 1;
      }
    } else {
      // First activity ever
      couple.streakDays = 1;
    }

    couple.lastStreakActivity = now;
    await this.coupleRepo.save(couple);

    // Emit streak milestone events
    if ([7, 30, 50, 100, 365].includes(couple.streakDays)) {
      this.eventEmitter.emit('couple.streak_milestone', {
        coupleId: couple.id,
        streakDays: couple.streakDays,
      });
    }

    return { streakDays: couple.streakDays };
  }

  /**
   * Unpair / end the couple relationship.
   */
  async unpair(userId: string): Promise<void> {
    const couple = await this.getActiveCouple(userId);
    if (!couple) {
      throw new NotFoundException('You are not currently paired');
    }

    couple.status = CoupleStatus.ENDED;
    couple.endedAt = new Date();
    await this.coupleRepo.save(couple);

    this.eventEmitter.emit('couple.unpaired', {
      coupleId: couple.id,
      userOneId: couple.userOneId,
      userTwoId: couple.userTwoId,
      initiatedBy: userId,
    });

    this.logger.log(`Couple unpaired: ${couple.id} by ${userId}`);
  }

  // ──────────────────────────────────────────────────────────
  // Private Helpers
  // ──────────────────────────────────────────────────────────

  /**
   * Generate a short, easy-to-read pairing code.
   * Excludes ambiguous characters (O, 0, I, 1, L).
   */
  private generateCode(): string {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  private getMonthsDiff(from: Date, to: Date): number {
    return (
      (to.getFullYear() - from.getFullYear()) * 12 +
      (to.getMonth() - from.getMonth())
    );
  }
}
