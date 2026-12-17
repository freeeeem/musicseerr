import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Music-only quotas: rename the upstream movie quota columns to music quota
 * columns. Conditional so it works both on databases migrated from upstream
 * (movieQuota* columns) and fresh ones (musicQuota* columns already present).
 */
export class MusicQuotas1800000000002 implements MigrationInterface {
  name = 'MusicQuotas1800000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const columns: { column_name: string }[] = await queryRunner.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'user'`
    );
    const names = columns.map((c) => c.column_name);

    if (names.includes('movieQuotaLimit') && !names.includes('musicQuotaLimit')) {
      await queryRunner.query(
        `ALTER TABLE "user" RENAME COLUMN "movieQuotaLimit" TO "musicQuotaLimit"`
      );
    }
    if (names.includes('movieQuotaDays') && !names.includes('musicQuotaDays')) {
      await queryRunner.query(
        `ALTER TABLE "user" RENAME COLUMN "movieQuotaDays" TO "musicQuotaDays"`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const columns: { column_name: string }[] = await queryRunner.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'user'`
    );
    const names = columns.map((c) => c.column_name);

    if (names.includes('musicQuotaLimit')) {
      await queryRunner.query(
        `ALTER TABLE "user" RENAME COLUMN "musicQuotaLimit" TO "movieQuotaLimit"`
      );
    }
    if (names.includes('musicQuotaDays')) {
      await queryRunner.query(
        `ALTER TABLE "user" RENAME COLUMN "musicQuotaDays" TO "movieQuotaDays"`
      );
    }
  }
}
