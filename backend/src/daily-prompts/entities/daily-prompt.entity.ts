import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

/**
 * Daily Prompt — a question or challenge for couples.
 *
 * Categories:
 *   - question: "What's your favorite memory of us?"
 *   - wouldyourather: "Would you rather... A or B?"
 *   - challenge: "Send your partner a voice note right now!"
 *   - quiz: "What's your partner's favorite color?"
 *   - thisorthat: "Beach vacation or Mountain cabin?"
 */
export enum PromptCategory {
  QUESTION = 'question',
  WOULD_YOU_RATHER = 'would_you_rather',
  CHALLENGE = 'challenge',
  QUIZ = 'quiz',
  THIS_OR_THAT = 'this_or_that',
}

@Entity('daily_prompts')
export class DailyPrompt {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  text: string;

  @Column({
    type: 'enum',
    enum: PromptCategory,
    default: PromptCategory.QUESTION,
  })
  category: PromptCategory;

  /**
   * For would-you-rather and this-or-that, store the two options.
   */
  @Column({ type: 'varchar', length: 200, nullable: true })
  optionA: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  optionB: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  useCount: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
