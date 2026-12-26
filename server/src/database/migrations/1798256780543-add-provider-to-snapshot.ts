import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProviderToSnapshot1798256780543 implements MigrationInterface {
  name = 'AddProviderToSnapshot1798256780543';

  public async up(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE "snapshot" ADD COLUMN "provider" varchar(255)`);
  }

  public async down(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE "snapshot" DROP COLUMN "provider"`);
  }
}
