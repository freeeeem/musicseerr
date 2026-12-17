import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Replace the upstream numeric TMDB id with a MusicBrainz MBID. */
export class MusicWatchlist1800000000003 implements MigrationInterface {
  name = 'MusicWatchlist1800000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const columns: { name: string }[] = await queryRunner.query(
      `PRAGMA table_info("watchlist")`
    );
    const names = columns.map((column) => column.name);

    if (!names.includes('tmdbId')) {
      return;
    }

    const mbid = names.includes('mbid')
      ? `COALESCE(NULLIF("mbid", ''), CAST("tmdbId" AS varchar))`
      : `CAST("tmdbId" AS varchar)`;

    await queryRunner.query(`DROP TABLE IF EXISTS "temporary_watchlist"`);
    await queryRunner.query(
      `CREATE TABLE "temporary_watchlist" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "ratingKey" varchar NOT NULL, "mediaType" varchar NOT NULL, "title" varchar NOT NULL, "mbid" varchar NOT NULL, "createdAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), "updatedAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), "requestedById" integer, "mediaId" integer, CONSTRAINT "UNIQUE_USER_DB" UNIQUE ("mbid", "mediaType", "requestedById"), CONSTRAINT "FK_6641da8d831b93dfcb429f8b8bc" FOREIGN KEY ("mediaId") REFERENCES "media" ("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "FK_ae34e6b153a90672eb9dc4857d7" FOREIGN KEY ("requestedById") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`
    );
    await queryRunner.query(
      `INSERT INTO "temporary_watchlist"("id", "ratingKey", "mediaType", "title", "mbid", "createdAt", "updatedAt", "requestedById", "mediaId") SELECT "id", "ratingKey", "mediaType", "title", ${mbid}, "createdAt", "updatedAt", "requestedById", "mediaId" FROM "watchlist" WHERE "mediaType" IN ('artist', 'album')`
    );
    await queryRunner.query(`DROP TABLE "watchlist"`);
    await queryRunner.query(
      `ALTER TABLE "temporary_watchlist" RENAME TO "watchlist"`
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_watchlist_mbid" ON "watchlist" ("mbid")`
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_watchlist_requestedBy" ON "watchlist" ("requestedById")`
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_watchlist_media" ON "watchlist" ("mediaId")`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const columns: { name: string }[] = await queryRunner.query(
      `PRAGMA table_info("watchlist")`
    );
    const names = columns.map((column) => column.name);

    if (!names.includes('mbid') || names.includes('tmdbId')) {
      return;
    }

    await queryRunner.query(`DROP TABLE IF EXISTS "temporary_watchlist"`);
    await queryRunner.query(
      `CREATE TABLE "temporary_watchlist" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "ratingKey" varchar NOT NULL, "mediaType" varchar NOT NULL, "title" varchar NOT NULL, "tmdbId" integer NOT NULL, "createdAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), "updatedAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), "requestedById" integer, "mediaId" integer, CONSTRAINT "UNIQUE_USER_DB" UNIQUE ("tmdbId", "mediaType", "requestedById"), CONSTRAINT "FK_6641da8d831b93dfcb429f8b8bc" FOREIGN KEY ("mediaId") REFERENCES "media" ("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "FK_ae34e6b153a90672eb9dc4857d7" FOREIGN KEY ("requestedById") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`
    );
    await queryRunner.query(
      `INSERT INTO "temporary_watchlist"("id", "ratingKey", "mediaType", "title", "tmdbId", "createdAt", "updatedAt", "requestedById", "mediaId") SELECT "id", "ratingKey", "mediaType", "title", "id", "createdAt", "updatedAt", "requestedById", "mediaId" FROM "watchlist"`
    );
    await queryRunner.query(`DROP TABLE "watchlist"`);
    await queryRunner.query(
      `ALTER TABLE "temporary_watchlist" RENAME TO "watchlist"`
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_939f205946256cc0d2a1ac51a8" ON "watchlist" ("tmdbId")`
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ae34e6b153a90672eb9dc4857d" ON "watchlist" ("requestedById")`
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6641da8d831b93dfcb429f8b8b" ON "watchlist" ("mediaId")`
    );
  }
}
