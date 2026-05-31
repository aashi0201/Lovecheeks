import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Couple } from '../../couples/entities/couple.entity';
import { DailyPrompt } from './daily-prompt.entity';

/**
 * Prompt Response — a partner's answer to a daily prompt.
 *
 * Both partners answer independently; answers are revealed
 * only after both have responded (similar to Secret Snaps mechanic).
 */
@Entity('prompt_responses')
@Index(['coupleId', 'promptId'])
@Unique(['coupleId', 'promptId', 'responderId'])
export class PromptResponse {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  coupleId: string;

  @ManyToOne(() => Couple, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'coupleId' })
  couple: Couple;

  @Column({ type: 'uuid' })
  promptId: string;

  @ManyToOne(() => DailyPrompt, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'promptId' })
  prompt: DailyPrompt;

  @Column({ type: 'uuid' })
  responderId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'responderId' })
  responder: User;

  /**
   * The actual answer text (or option choice for A/B prompts).
   */
  @Column({ type: 'text' })
  answer: string;

  /**
   * For A/B prompts: which option was chosen.
   */
  @Column({ type: 'varchar', length: 1, nullable: true })
  selectedOption: 'A' | 'B' | null;

  /**
   * Whether both partners have answered (and answers are visible).
   */
  @Column({ type: 'boolean', default: false })
  isRevealed: boolean;

  /**
   * Round date (YYYY-MM-DD).
   */
  @Column({ type: 'varchar', length: 10 })
  round: string;

  @CreateDateColumn({ type: 'timestamptz' })
  answeredAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  revealedAt: Date | null;
}
