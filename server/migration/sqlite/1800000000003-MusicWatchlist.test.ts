import { MusicWatchlist1800000000003 } from '@server/migration/sqlite/1800000000003-MusicWatchlist';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { DataSource, type QueryRunner } from 'typeorm';

describe('MusicWatchlist1800000000003', () => {
  let dataSource: DataSource;
  let queryRunner: QueryRunner;

  before(async () => {
    dataSource = new DataSource({ type: 'sqlite', database: ':memory:' });
    await dataSource.initialize();
    queryRunner = dataSource.createQueryRunner();
    await queryRunner.query(`CREATE TABLE "user" ("id" integer PRIMARY KEY)`);
    await queryRunner.query(`CREATE TABLE "media" ("id" integer PRIMARY KEY)`);
    await queryRunner.query(
      `CREATE TABLE "watchlist" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "ratingKey" varchar NOT NULL, "mediaType" varchar NOT NULL, "title" varchar NOT NULL, "tmdbId" integer NOT NULL, "createdAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), "updatedAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP), "requestedById" integer, "mediaId" integer, CONSTRAINT "UNIQUE_USER_DB" UNIQUE ("tmdbId", "mediaType", "requestedById"))`
    );
    await queryRunner.query(
      `INSERT INTO "watchlist"("ratingKey", "mediaType", "title", "tmdbId") VALUES ('', 'movie', 'Legacy movie', 10), ('', 'artist', 'Legacy artist', 20)`
    );
  });

  after(async () => {
    await queryRunner.release();
    await dataSource.destroy();
  });

  it('replaces tmdbId with mbid and removes non-music rows', async () => {
    const migration = new MusicWatchlist1800000000003();
    await migration.up(queryRunner);

    const columns: { name: string }[] = await queryRunner.query(
      `PRAGMA table_info("watchlist")`
    );
    const rows: { mbid: string; mediaType: string }[] = await queryRunner.query(
      `SELECT "mbid", "mediaType" FROM "watchlist"`
    );

    assert(columns.some((column) => column.name === 'mbid'));
    assert(!columns.some((column) => column.name === 'tmdbId'));
    assert.deepEqual(rows, [{ mbid: '20', mediaType: 'artist' }]);

    // Already-migrated databases are left untouched.
    await migration.up(queryRunner);
  });
});
