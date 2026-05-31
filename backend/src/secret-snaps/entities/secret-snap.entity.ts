import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Couple } from '../../couples/entities/couple.entity';

/**
 * Secret Snap entity.
 *
 * Implements the "mutual reveal" mechanic:
 *   1. Partner A uploads a snap → it's stored but NOT visible to Partner B
 *   2. Partner B uploads their snap → BOTH snaps are revealed simultaneously
 *
 * This creates excitement and ensures fair participation.
 * Kulfi calls this "Secret Snaps" — you must share to see.
 */
@Entity('secret_snaps')
@Index(['coupleId', 'createdAt'])
export class SecretSnap {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  coupleId: string;

  @ManyToOne(() => Couple, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'coupleId' })
  couple: Couple;

  @Column({ type: 'uuid' })
  senderId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'senderId' })
  sender: User;

  /**
   * The image URL (stored in S3/R2 via media service).
   */
  @Column({ type: 'text' })
  imageUrl: string;

  /**
   * Optional caption for the snap.
   */
  @Column({ type: 'varchar', length: 200, nullable: true })
  caption: string | null;

  /**
   * Whether this snap has been revealed (partner also uploaded).
   */
  @Column({ type: 'boolean', default: false })
  isRevealed: boolean;

  /**
   * The paired snap from the partner (set when both have uploaded).
   */
  @Column({ type: 'uuid', nullable: true })
  pairedSnapId: string | null;

  /**
   * Round identifier — groups snaps into daily rounds.
   * Format: YYYY-MM-DD
   */
  @Column({ type: 'varchar', length: 10 })
  round: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  revealedAt: Date | null;
}
