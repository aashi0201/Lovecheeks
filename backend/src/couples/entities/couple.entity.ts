import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

/**
 * Couple entity — the heart of the app.
 *
 * Represents a paired relationship between two users.
 * Only one active couple per user is allowed at a time.
 *
 * Pairing flow:
 *   1. User A generates a 6-digit pairing code (stored in Redis, 5-min TTL)
 *   2. User B enters the code
 *   3. Server validates and creates the Couple record
 *   4. Both users are linked; their private space is activated
 */
export enum CoupleStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',      // Temporarily paused (e.g. taking a break)
  ENDED = 'ended',        // Relationship ended / unpaired
}

@Entity('couples')
@Unique(['userOneId', 'userTwoId'])
export class Couple {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  userOneId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userOneId' })
  userOne: User;

  @Column({ type: 'uuid' })
  @Index()
  userTwoId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userTwoId' })
  userTwo: User;

  @Column({
    type: 'enum',
    enum: CoupleStatus,
    default: CoupleStatus.ACTIVE,
  })
  status: CoupleStatus;

  /**
   * The date the couple started their relationship.
   * Used for the "together for X days" counter.
   * Defaults to pairing date but can be backdated.
   */
  @Column({ type: 'date' })
  anniversaryDate: string;

  /**
   * Optional pet names partners have for each other.
   */
  @Column({ type: 'varchar', length: 50, nullable: true })
  nicknameForUserOne: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  nicknameForUserTwo: string | null;

  /**
   * Couple-level settings.
   */
  @Column({ type: 'varchar', length: 20, default: 'midnight' })
  theme: string;

  @Column({ type: 'int', default: 0 })
  streakDays: number;

  @Column({ type: 'timestamptz', nullable: true })
  lastStreakActivity: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  pairedAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  endedAt: Date | null;
}
