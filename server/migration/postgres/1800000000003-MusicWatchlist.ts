import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Replace the upstream numeric TMDB id with a MusicBrainz MBID. */
export class MusicWatchlist1800000000003 implements MigrationInterface {
  name = 'MusicWatchlist1800000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const columns: { column_name: string }[] = await queryRunner.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'watchlist' AND table_schema = current_schema()`
    );
    const names = columns.map((column) => column.column_name);

    if (!names.includes('tmdbId')) {
      return;
    }

    await queryRunner.query(
      `ALTER TABLE "watchlist" DROP CONSTRAINT IF EXISTS "UNIQUE_USER_DB"`
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_939f205946256cc0d2a1ac51a8"`
    );
    await queryRunner.query(
      `ALTER TABLE "watchlist" ADD COLUMN IF NOT EXISTS "mbid" varchar`
    );
    await queryRunner.query(
      `UPDATE "watchlist" SET "mbid" = CAST("tmdbId" AS varchar) WHERE "mbid" IS NULL OR "mbid" = ''`
    );
    // Movie/TV watchlist entries have no meaning in the music-only schema.
    await queryRunner.query(
      `DELETE FROM "watchlist" WHERE "mediaType" NOT IN ('artist', 'album')`
    );
    await queryRunner.query(
      `ALTER TABLE "watchlist" ALTER COLUMN "mbid" SET NOT NULL`
    );
    await queryRunner.query(`ALTER TABLE "watchlist" DROP COLUMN "tmdbId"`);
    await queryRunner.query(
      `ALTER TABLE "watchlist" ADD CONSTRAINT "UNIQUE_USER_DB" UNIQUE ("mbid", "mediaType", "requestedById")`
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_watchlist_mbid" ON "watchlist" ("mbid")`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const columns: { column_name: string }[] = await queryRunner.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'watchlist' AND table_schema = current_schema()`
    );
    const names = columns.map((column) => column.column_name);

    if (!names.includes('mbid') || names.includes('tmdbId')) {
      return;
    }

    await queryRunner.query(
      `ALTER TABLE "watchlist" DROP CONSTRAINT IF EXISTS "UNIQUE_USER_DB"`
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_watchlist_mbid"`);
    await queryRunner.query(
      `ALTER TABLE "watchlist" ADD COLUMN IF NOT EXISTS "tmdbId" integer`
    );
    await queryRunner.query(`UPDATE "watchlist" SET "tmdbId" = "id"`);
    await queryRunner.query(
      `ALTER TABLE "watchlist" ALTER COLUMN "tmdbId" SET NOT NULL`
    );
    await queryRunner.query(`ALTER TABLE "watchlist" DROP COLUMN "mbid"`);
    await queryRunner.query(
      `ALTER TABLE "watchlist" ADD CONSTRAINT "UNIQUE_USER_DB" UNIQUE ("tmdbId", "mediaType", "requestedById")`
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_939f205946256cc0d2a1ac51a8" ON "watchlist" ("tmdbId")`
    );
  }
}
