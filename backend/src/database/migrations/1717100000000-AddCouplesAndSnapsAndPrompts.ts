import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: Add Couples, Secret Snaps, and Daily Prompts features.
 *
 * New tables:
 *   - couples            — partner pairing with streaks & anniversaries
 *   - secret_snaps       — mutual-reveal photo sharing
 *   - daily_prompts      — relationship questions & compatibility games
 *   - prompt_responses   — partner answers to daily prompts
 *
 * Also adds `bio` column to users table.
 */
export class AddCouplesAndSnapsAndPrompts1717100000000
  implements MigrationInterface
{
  name = 'AddCouplesAndSnapsAndPrompts1717100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Add bio to users ─────────────────────────────────
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN IF NOT EXISTS "bio" VARCHAR(160) DEFAULT NULL
    `);

    // ── Create couple_status enum ────────────────────────
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'couple_status_enum') THEN
          CREATE TYPE "couple_status_enum" AS ENUM ('active', 'paused', 'ended');
        END IF;
      END $$
    `);

    // ── Create couples table ─────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "couples" (
        "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
        "userOneId" UUID NOT NULL,
        "userTwoId" UUID NOT NULL,
        "status" "couple_status_enum" NOT NULL DEFAULT 'active',
        "anniversaryDate" DATE NOT NULL,
        "nicknameForUserOne" VARCHAR(50) DEFAULT NULL,
        "nicknameForUserTwo" VARCHAR(50) DEFAULT NULL,
        "theme" VARCHAR(20) NOT NULL DEFAULT 'midnight',
        "streakDays" INT NOT NULL DEFAULT 0,
        "lastStreakActivity" TIMESTAMPTZ DEFAULT NULL,
        "pairedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "endedAt" TIMESTAMPTZ DEFAULT NULL,
        CONSTRAINT "PK_couples" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_couples_users" UNIQUE ("userOneId", "userTwoId"),
        CONSTRAINT "FK_couples_userOne" FOREIGN KEY ("userOneId")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_couples_userTwo" FOREIGN KEY ("userTwoId")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_couples_userOneId" ON "couples" ("userOneId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_couples_userTwoId" ON "couples" ("userTwoId")`);

    // ── Create secret_snaps table ────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "secret_snaps" (
        "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
        "coupleId" UUID NOT NULL,
        "senderId" UUID NOT NULL,
        "imageUrl" TEXT NOT NULL,
        "caption" VARCHAR(200) DEFAULT NULL,
        "isRevealed" BOOLEAN NOT NULL DEFAULT false,
        "pairedSnapId" UUID DEFAULT NULL,
        "round" VARCHAR(10) NOT NULL,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "revealedAt" TIMESTAMPTZ DEFAULT NULL,
        CONSTRAINT "PK_secret_snaps" PRIMARY KEY ("id"),
        CONSTRAINT "FK_secret_snaps_couple" FOREIGN KEY ("coupleId")
          REFERENCES "couples"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_secret_snaps_sender" FOREIGN KEY ("senderId")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_secret_snaps_couple_date" ON "secret_snaps" ("coupleId", "createdAt")`);

    // ── Create prompt_category enum ──────────────────────
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'prompt_category_enum') THEN
          CREATE TYPE "prompt_category_enum" AS ENUM ('question', 'would_you_rather', 'challenge', 'quiz', 'this_or_that');
        END IF;
      END $$
    `);

    // ── Create daily_prompts table ───────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "daily_prompts" (
        "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
        "text" TEXT NOT NULL,
        "category" "prompt_category_enum" NOT NULL DEFAULT 'question',
        "optionA" VARCHAR(200) DEFAULT NULL,
        "optionB" VARCHAR(200) DEFAULT NULL,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "useCount" INT NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_daily_prompts" PRIMARY KEY ("id")
      )
    `);

    // ── Create prompt_responses table ────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "prompt_responses" (
        "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
        "coupleId" UUID NOT NULL,
        "promptId" UUID NOT NULL,
        "responderId" UUID NOT NULL,
        "answer" TEXT NOT NULL,
        "selectedOption" VARCHAR(1) DEFAULT NULL,
        "isRevealed" BOOLEAN NOT NULL DEFAULT false,
        "round" VARCHAR(10) NOT NULL,
        "answeredAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "revealedAt" TIMESTAMPTZ DEFAULT NULL,
        CONSTRAINT "PK_prompt_responses" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_prompt_responses_couple_prompt_user" UNIQUE ("coupleId", "promptId", "responderId"),
        CONSTRAINT "FK_prompt_responses_couple" FOREIGN KEY ("coupleId")
          REFERENCES "couples"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_prompt_responses_prompt" FOREIGN KEY ("promptId")
          REFERENCES "daily_prompts"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_prompt_responses_responder" FOREIGN KEY ("responderId")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_prompt_responses_couple_prompt" ON "prompt_responses" ("coupleId", "promptId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "prompt_responses"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "daily_prompts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "secret_snaps"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "couples"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "prompt_category_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "couple_status_enum"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "bio"`);
  }
}
