import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Exclude } from 'class-transformer';

/**
 * Valid status moods for users.
 * These show as colored badges next to usernames.
 */
export enum StatusMood {
  ONLINE = 'online',
  VIBING = 'vibing',
  STUDYING = 'studying',
  OPEN_TO_TALK = 'open_to_talk',
  DO_NOT_DISTURB = 'do_not_disturb',
  GAMING = 'gaming',
  ON_A_BREAK = 'on_a_break',
  OFFLINE = 'offline',
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 255 })
  @Exclude()
  passwordHash: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  username: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  displayName: string;

  @Column({ type: 'text', nullable: true })
  avatarUrl: string;

  @Column({ type: 'varchar', length: 160, nullable: true })
  bio: string;

  @Column({
    type: 'enum',
    enum: StatusMood,
    default: StatusMood.ONLINE,
  })
  statusMood: StatusMood;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
