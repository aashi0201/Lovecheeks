import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Initial schema migration.
 *
 * Creates all tables for the Cuple platform:
 *   - users (with status_mood enum)
 *   - rooms (with vibe_theme and room_type enums)
 *   - room_memberships (with member_role enum)
 *   - invite_links
 *   - messages (with message_type enum)
 *   - icebreakers (with icebreaker_category enum)
 *   - notifications (with notification_type enum)
 *
 * This migration was hand-written to match all entity definitions.
 * Future migrations should be auto-generated via:
 *   npx typeorm migration:generate src/database/migrations/MigrationName -d src/database/data-source.ts
 */
export class InitialSchema1717030000000 implements MigrationInterface {
  name = 'InitialSchema1717030000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Enums ──────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TYPE "status_mood_enum" AS ENUM (
        'online', 'vibing', 'studying', 'open_to_talk',
        'do_not_disturb', 'gaming', 'on_a_break', 'offline'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "vibe_theme_enum" AS ENUM (
        'midnight', 'sunset', 'forest', 'neon', 'ocean', 'cozy'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "room_type_enum" AS ENUM ('permanent', 'temporary')
    `);

    await queryRunner.query(`
      CREATE TYPE "member_role_enum" AS ENUM ('owner', 'admin', 'member')
    `);

    await queryRunner.query(`
      CREATE TYPE "message_type_enum" AS ENUM (
        'text', 'image', 'file', 'system', 'icebreaker'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "icebreaker_category_enum" AS ENUM (
        'general', 'fun', 'deep', 'gaming', 'music', 'tech', 'study', 'creative'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "notification_type_enum" AS ENUM (
        'room_invite', 'message_mention', 'room_activity', 'system', 'friend_online'
      )
    `);

    // ── Users ──────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "email" varchar(255) NOT NULL,
        "passwordHash" varchar(255) NOT NULL,
        "username" varchar(50) NOT NULL,
        "displayName" varchar(100),
        "avatarUrl" text,
        "statusMood" "status_mood_enum" NOT NULL DEFAULT 'online',
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_users" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_users_email" UNIQUE ("email"),
        CONSTRAINT "UQ_users_username" UNIQUE ("username")
      )
    `);

    // ── Rooms ──────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "rooms" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "name" varchar(100) NOT NULL,
        "slug" varchar(50) NOT NULL,
        "description" text,
        "type" "room_type_enum" NOT NULL DEFAULT 'permanent',
        "vibeTheme" "vibe_theme_enum" NOT NULL DEFAULT 'midnight',
        "ownerId" uuid NOT NULL,
        "isPublic" boolean NOT NULL DEFAULT false,
        "maxMembers" integer NOT NULL DEFAULT 50,
        "icebreakersEnabled" boolean NOT NULL DEFAULT true,
        "expiresAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_rooms" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_rooms_slug" UNIQUE ("slug"),
        CONSTRAINT "FK_rooms_owner" FOREIGN KEY ("ownerId")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    // ── Room Memberships ──────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "room_memberships" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "roomId" uuid NOT NULL,
        "userId" uuid NOT NULL,
        "role" "member_role_enum" NOT NULL DEFAULT 'member',
        "joinedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_room_memberships" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_room_memberships" UNIQUE ("roomId", "userId"),
        CONSTRAINT "FK_memberships_room" FOREIGN KEY ("roomId")
          REFERENCES "rooms"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_memberships_user" FOREIGN KEY ("userId")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    // ── Invite Links ──────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "invite_links" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "roomId" uuid NOT NULL,
        "code" varchar(20) NOT NULL,
        "createdBy" uuid NOT NULL,
        "maxUses" integer,
        "useCount" integer NOT NULL DEFAULT 0,
        "expiresAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_invite_links" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_invite_links_code" UNIQUE ("code"),
        CONSTRAINT "FK_invite_room" FOREIGN KEY ("roomId")
          REFERENCES "rooms"("id") ON DELETE CASCADE
      )
    `);

    // ── Messages ──────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "messages" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "roomId" uuid NOT NULL,
        "senderId" uuid,
        "content" text NOT NULL,
        "type" "message_type_enum" NOT NULL DEFAULT 'text',
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "editedAt" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_messages" PRIMARY KEY ("id"),
        CONSTRAINT "FK_messages_room" FOREIGN KEY ("roomId")
          REFERENCES "rooms"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_messages_sender" FOREIGN KEY ("senderId")
          REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    // Critical index for cursor-based pagination
    await queryRunner.query(`
      CREATE INDEX "IDX_messages_room_created"
        ON "messages" ("roomId", "createdAt")
    `);

    // ── Icebreakers ───────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "icebreakers" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "prompt" text NOT NULL,
        "category" "icebreaker_category_enum" NOT NULL DEFAULT 'general',
        "isActive" boolean NOT NULL DEFAULT true,
        "useCount" integer NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_icebreakers" PRIMARY KEY ("id")
      )
    `);

    // ── Notifications ─────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "notifications" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "recipientId" uuid NOT NULL,
        "type" "notification_type_enum" NOT NULL,
        "title" varchar(255) NOT NULL,
        "body" text NOT NULL,
        "metadata" jsonb,
        "isRead" boolean NOT NULL DEFAULT false,
        "readAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notifications" PRIMARY KEY ("id"),
        CONSTRAINT "FK_notifications_recipient" FOREIGN KEY ("recipientId")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    // Notification indexes
    await queryRunner.query(`
      CREATE INDEX "IDX_notifications_recipient_created"
        ON "notifications" ("recipientId", "createdAt")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_notifications_recipient_read"
        ON "notifications" ("recipientId", "isRead")
    `);

    // Enable uuid-ossp extension (required for uuid_generate_v4)
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop tables in reverse dependency order
    await queryRunner.query(`DROP TABLE IF EXISTS "notifications" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "icebreakers" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "messages" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "invite_links" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "room_memberships" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "rooms" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users" CASCADE`);

    // Drop enums
    await queryRunner.query(`DROP TYPE IF EXISTS "notification_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "icebreaker_category_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "message_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "member_role_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "room_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "vibe_theme_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "status_mood_enum"`);
  }
}
