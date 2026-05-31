import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SecretSnap } from './entities';
import { CouplesService } from '../couples/couples.service';

/**
 * Secret Snaps Service.
 *
 * Handles the mutual-reveal photo sharing mechanic:
 *   - Each "round" (typically daily) both partners can upload one snap
 *   - Snaps are hidden until BOTH partners have uploaded
 *   - Once both upload, both snaps are revealed simultaneously
 *   - Past rounds with revealed snaps become a shared photo timeline
 *
 * This mirrors Kulfi's "Secret Snaps" feature and NGL-style reveal mechanics.
 */
@Injectable()
export class SecretSnapsService {
  private readonly logger = new Logger(SecretSnapsService.name);

  constructor(
    @InjectRepository(SecretSnap)
    private readonly snapRepo: Repository<SecretSnap>,
    private readonly couplesService: CouplesService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Upload a secret snap for the current round.
   * If the partner has already uploaded, both snaps are revealed.
   */
  async uploadSnap(
    userId: string,
    data: { imageUrl: string; caption?: string },
  ): Promise<{
    snap: SecretSnap;
    revealed: boolean;
    partnerSnap?: SecretSnap;
  }> {
    const couple = await this.couplesService.getActiveCouple(userId);
    if (!couple) {
      throw new NotFoundException('You are not currently paired');
    }

    const round = this.getCurrentRound();

    // Check if user already uploaded for this round
    const existingSnap = await this.snapRepo.findOne({
      where: { coupleId: couple.id, senderId: userId, round },
    });
    if (existingSnap) {
      throw new BadRequestException('You already uploaded a snap for today');
    }

    // Save the snap (initially hidden)
    const snap = this.snapRepo.create({
      coupleId: couple.id,
      senderId: userId,
      imageUrl: data.imageUrl,
      caption: data.caption || null,
      round,
      isRevealed: false,
    });
    const savedSnap = await this.snapRepo.save(snap);

    // Check if partner already uploaded for this round
    const partnerId =
      couple.userOneId === userId ? couple.userTwoId : couple.userOneId;
    const partnerSnap = await this.snapRepo.findOne({
      where: { coupleId: couple.id, senderId: partnerId, round },
    });

    if (partnerSnap) {
      // Both have uploaded — REVEAL! 🎉
      const now = new Date();

      savedSnap.isRevealed = true;
      savedSnap.revealedAt = now;
      savedSnap.pairedSnapId = partnerSnap.id;

      partnerSnap.isRevealed = true;
      partnerSnap.revealedAt = now;
      partnerSnap.pairedSnapId = savedSnap.id;

      await this.snapRepo.save([savedSnap, partnerSnap]);

      // Record streak activity
      await this.couplesService.recordStreakActivity(userId);

      this.eventEmitter.emit('secretsnap.revealed', {
        coupleId: couple.id,
        round,
        snapOneId: savedSnap.id,
        snapTwoId: partnerSnap.id,
      });

      this.logger.log(`Secret snaps revealed for couple ${couple.id}, round ${round}`);

      return {
        snap: savedSnap,
        revealed: true,
        partnerSnap,
      };
    }

    this.logger.log(`Snap uploaded by ${userId}, waiting for partner`);

    return {
      snap: savedSnap,
      revealed: false,
    };
  }

  /**
   * Get today's snap status for the couple.
   */
  async getTodayStatus(userId: string): Promise<{
    round: string;
    mySnap: SecretSnap | null;
    partnerSnap: SecretSnap | null;
    revealed: boolean;
    waitingForPartner: boolean;
    waitingForMe: boolean;
  }> {
    const couple = await this.couplesService.getActiveCouple(userId);
    if (!couple) {
      throw new NotFoundException('You are not currently paired');
    }

    const round = this.getCurrentRound();
    const partnerId =
      couple.userOneId === userId ? couple.userTwoId : couple.userOneId;

    const mySnap = await this.snapRepo.findOne({
      where: { coupleId: couple.id, senderId: userId, round },
    });

    const partnerSnap = await this.snapRepo.findOne({
      where: { coupleId: couple.id, senderId: partnerId, round },
    });

    const revealed = !!(mySnap?.isRevealed && partnerSnap?.isRevealed);

    return {
      round,
      mySnap: mySnap || null,
      // Only show partner's snap if revealed
      partnerSnap: revealed ? partnerSnap : null,
      revealed,
      waitingForPartner: !!mySnap && !partnerSnap,
      waitingForMe: !mySnap && !!partnerSnap,
    };
  }

  /**
   * Get history of revealed snap rounds (shared photo timeline).
   */
  async getSnapHistory(
    userId: string,
    page: number = 1,
    limit: number = 20,
  ): Promise<{
    rounds: Array<{
      round: string;
      mySnap: SecretSnap;
      partnerSnap: SecretSnap;
    }>;
    total: number;
  }> {
    const couple = await this.couplesService.getActiveCouple(userId);
    if (!couple) {
      throw new NotFoundException('You are not currently paired');
    }

    const partnerId =
      couple.userOneId === userId ? couple.userTwoId : couple.userOneId;

    // Get revealed snaps for this user, ordered by round desc
    const [mySnaps, total] = await this.snapRepo.findAndCount({
      where: {
        coupleId: couple.id,
        senderId: userId,
        isRevealed: true,
      },
      order: { round: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    // Get matching partner snaps
    const rounds = await Promise.all(
      mySnaps.map(async (mySnap) => {
        const partnerSnap = await this.snapRepo.findOne({
          where: {
            coupleId: couple.id,
            senderId: partnerId,
            round: mySnap.round,
            isRevealed: true,
          },
        });
        return {
          round: mySnap.round,
          mySnap,
          partnerSnap: partnerSnap!,
        };
      }),
    );

    return { rounds, total };
  }

  // ──────────────────────────────────────────────────────────
  // Helpers
  // ──────────────────────────────────────────────────────────

  /**
   * Get today's round identifier (YYYY-MM-DD).
   */
  private getCurrentRound(): string {
    return new Date().toISOString().split('T')[0];
  }
}
