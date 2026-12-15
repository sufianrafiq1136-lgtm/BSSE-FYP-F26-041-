import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSheds1765740005000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`CREATE TABLE sheds (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      name varchar(150) NOT NULL,
      is_active boolean NOT NULL DEFAULT true,
      UNIQUE (farm_id, name)
    )`);
  }
  async down(runner: QueryRunner) {
    await runner.query('DROP TABLE sheds');
  }
}
