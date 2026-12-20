import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFarmMaxOwners1765740012000 implements MigrationInterface {
  name = 'AddFarmMaxOwners1765740012000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE farms
        ADD COLUMN IF NOT EXISTS max_owners integer NOT NULL DEFAULT 1
        CHECK (max_owners >= 1);
    `);

    await queryRunner.query(`
      UPDATE farms f
      SET max_owners = GREATEST(
        1,
        COALESCE((
          SELECT COUNT(*)::int
          FROM farm_memberships m
          WHERE m.farm_id = f.id
            AND m.role = 'FARM_OWNER'
            AND m.is_active = true
        ), 0)
      );
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE farms
        DROP COLUMN IF EXISTS max_owners;
    `);
  }
}
