import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

/**
 * Icebreaker prompts that get suggested in quiet rooms.
 *
 * Categorized so rooms can have themed prompts matching their vibe.
 */
export enum IcebreakerCategory {
  GENERAL = 'general',
  FUN = 'fun',
  DEEP = 'deep',
  GAMING = 'gaming',
  MUSIC = 'music',
  TECH = 'tech',
  STUDY = 'study',
  CREATIVE = 'creative',
}

@Entity('icebreakers')
export class Icebreaker {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  prompt: string;

  @Column({
    type: 'enum',
    enum: IcebreakerCategory,
    default: IcebreakerCategory.GENERAL,
  })
  category: IcebreakerCategory;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  useCount: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
