import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Music-only schema: replace TMDB/TVDB/IMDB numeric ids with a MusicBrainz
 * MBID (varchar) and drop the TV-season tables.
 */
export class MusicOnlySchema1800000000001 implements MigrationInterface {
  name = 'MusicOnlySchema1800000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "season_request" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "season" CASCADE`);
    await queryRunner.query(
      `ALTER TABLE "media_request" DROP COLUMN IF EXISTS "languageProfileId"`
    );
    await queryRunner.query(
      `ALTER TABLE "media" DROP COLUMN IF EXISTS "imdbId"`
    );
    await queryRunner.query(
      `ALTER TABLE "media" DROP COLUMN IF EXISTS "tvdbId"`
    );
    await queryRunner.query(
      `ALTER TABLE "media" DROP COLUMN IF EXISTS "tmdbId"`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD COLUMN IF NOT EXISTS "mbid" varchar`
    );
    await queryRunner.query(
      `UPDATE "media" SET "mbid" = '' WHERE "mbid" IS NULL`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ALTER COLUMN "mbid" SET NOT NULL`
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_media_mbid" ON "media" ("mbid") `
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_media_mbid_type" ON "media" ("mbid", "mediaType") `
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_media_mbid_type"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_media_mbid"`);
    await queryRunner.query(`ALTER TABLE "media" DROP COLUMN IF EXISTS "mbid"`);
    await queryRunner.query(
      `ALTER TABLE "media" ADD COLUMN IF NOT EXISTS "tmdbId" integer`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD COLUMN IF NOT EXISTS "tvdbId" integer`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD COLUMN IF NOT EXISTS "imdbId" varchar`
    );
    await queryRunner.query(
      `ALTER TABLE "media_request" ADD COLUMN IF NOT EXISTS "languageProfileId" integer`
    );
  }
}
