import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Music-only schema: replace TMDB/TVDB/IMDB numeric ids with a MusicBrainz
 * MBID (varchar) and drop the TV-season tables.
 */
export class MusicOnlySchema1800000000001 implements MigrationInterface {
  name = 'MusicOnlySchema1800000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "season_request"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "season"`);
    await queryRunner.query(
      `ALTER TABLE "media_request" DROP COLUMN "languageProfileId"`
    );
    await queryRunner.query(`ALTER TABLE "media" DROP COLUMN "imdbId"`);
    await queryRunner.query(`ALTER TABLE "media" DROP COLUMN "tvdbId"`);
    await queryRunner.query(`ALTER TABLE "media" DROP COLUMN "tmdbId"`);
    await queryRunner.query(
      `ALTER TABLE "media" ADD COLUMN "mbid" varchar NOT NULL DEFAULT ''`
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_media_mbid" ON "media" ("mbid") `
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_media_mbid_type" ON "media" ("mbid", "mediaType") `
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_media_mbid_type"`);
    await queryRunner.query(`DROP INDEX "IDX_media_mbid"`);
    await queryRunner.query(`ALTER TABLE "media" DROP COLUMN "mbid"`);
    await queryRunner.query(`ALTER TABLE "media" ADD COLUMN "tmdbId" integer`);
    await queryRunner.query(`ALTER TABLE "media" ADD COLUMN "tvdbId" integer`);
    await queryRunner.query(`ALTER TABLE "media" ADD COLUMN "imdbId" varchar`);
    await queryRunner.query(
      `ALTER TABLE "media_request" ADD COLUMN "languageProfileId" integer`
    );
  }
}
