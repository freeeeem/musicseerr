import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Music-only schema: replace TMDB/TVDB/IMDB numeric ids with a MusicBrainz
 * MBID (varchar) and drop the TV-season tables.
 *
 * SQLite cannot DROP COLUMN when the column is indexed or unique-constrained,
 * so the media table is recreated (temporary-table pattern). Existing rows
 * are kept with an empty mbid (movie/TV rows are meaningless in this fork).
 */
export class MusicOnlySchema1800000000001 implements MigrationInterface {
  name = 'MusicOnlySchema1800000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "season_request"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "season"`);
    await queryRunner.query(
      `ALTER TABLE "media_request" DROP COLUMN "languageProfileId"`
    );

    await queryRunner.query(
      `CREATE TABLE "temporary_media" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "mediaType" varchar NOT NULL, "mbid" varchar NOT NULL DEFAULT '', "status" integer NOT NULL DEFAULT (1), "status4k" integer NOT NULL DEFAULT (1), "createdAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), "updatedAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), "lastSeasonChange" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), "mediaAddedAt" datetime DEFAULT (CURRENT_TIMESTAMP), "serviceId" integer, "serviceId4k" integer, "externalServiceId" integer, "externalServiceId4k" integer, "externalServiceSlug" varchar, "externalServiceSlug4k" varchar, "ratingKey" varchar, "ratingKey4k" varchar, "plexRatingKeys" text, "jellyfinMediaId" varchar, "jellyfinMediaId4k" varchar)`
    );
    await queryRunner.query(
      `INSERT INTO "temporary_media"("id", "mediaType", "mbid", "status", "status4k", "createdAt", "updatedAt", "lastSeasonChange", "mediaAddedAt", "serviceId", "serviceId4k", "externalServiceId", "externalServiceId4k", "externalServiceSlug", "externalServiceSlug4k", "ratingKey", "ratingKey4k", "plexRatingKeys", "jellyfinMediaId", "jellyfinMediaId4k") SELECT "id", "mediaType", '', "status", "status4k", "createdAt", "updatedAt", "lastSeasonChange", "mediaAddedAt", "serviceId", "serviceId4k", "externalServiceId", "externalServiceId4k", "externalServiceSlug", "externalServiceSlug4k", "ratingKey", "ratingKey4k", "plexRatingKeys", "jellyfinMediaId", "jellyfinMediaId4k" FROM "media"`
    );
    await queryRunner.query(`DROP TABLE "media"`);
    await queryRunner.query(
      `ALTER TABLE "temporary_media" RENAME TO "media"`
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_media_mbid" ON "media" ("mbid") `
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_media_mbid_type" ON "media" ("mbid", "mediaType") `
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_media_status" ON "media" ("status") `
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_media_status4k" ON "media" ("status4k") `
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_media_status4k"`);
    await queryRunner.query(`DROP INDEX "IDX_media_status"`);
    await queryRunner.query(`DROP INDEX "IDX_media_mbid_type"`);
    await queryRunner.query(`DROP INDEX "IDX_media_mbid"`);
    await queryRunner.query(
      `CREATE TABLE "temporary_media" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "mediaType" varchar NOT NULL, "mbid" varchar NOT NULL DEFAULT '', "tmdbId" integer, "tvdbId" integer, "imdbId" varchar, "status" integer NOT NULL DEFAULT (1), "status4k" integer NOT NULL DEFAULT (1), "createdAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), "updatedAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), "lastSeasonChange" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), "mediaAddedAt" datetime DEFAULT (CURRENT_TIMESTAMP), "serviceId" integer, "serviceId4k" integer, "externalServiceId" integer, "externalServiceId4k" integer, "externalServiceSlug" varchar, "externalServiceSlug4k" varchar, "ratingKey" varchar, "ratingKey4k" varchar, "plexRatingKeys" text, "jellyfinMediaId" varchar, "jellyfinMediaId4k" varchar)`
    );
    await queryRunner.query(
      `INSERT INTO "temporary_media"("id", "mediaType", "mbid", "status", "status4k", "createdAt", "updatedAt", "lastSeasonChange", "mediaAddedAt", "serviceId", "serviceId4k", "externalServiceId", "externalServiceId4k", "externalServiceSlug", "externalServiceSlug4k", "ratingKey", "ratingKey4k", "plexRatingKeys", "jellyfinMediaId", "jellyfinMediaId4k") SELECT "id", "mediaType", "mbid", "status", "status4k", "createdAt", "updatedAt", "lastSeasonChange", "mediaAddedAt", "serviceId", "serviceId4k", "externalServiceId", "externalServiceId4k", "externalServiceSlug", "externalServiceSlug4k", "ratingKey", "ratingKey4k", "plexRatingKeys", "jellyfinMediaId", "jellyfinMediaId4k" FROM "media"`
    );
    await queryRunner.query(`DROP TABLE "media"`);
    await queryRunner.query(
      `ALTER TABLE "temporary_media" RENAME TO "media"`
    );
    await queryRunner.query(
      `ALTER TABLE "media_request" ADD COLUMN "languageProfileId" integer`
    );
  }
}
