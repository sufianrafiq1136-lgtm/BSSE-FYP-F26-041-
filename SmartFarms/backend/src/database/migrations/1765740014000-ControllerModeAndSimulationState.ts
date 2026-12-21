import { MigrationInterface, QueryRunner } from 'typeorm';

export class ControllerModeAndSimulationState1765740014000
  implements MigrationInterface
{
  name = 'ControllerModeAndSimulationState1765740014000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE controller_devices
        ADD COLUMN IF NOT EXISTS controller_mode varchar(16) NOT NULL DEFAULT 'physical'
          CHECK (controller_mode IN ('physical', 'simulated')),
        ADD COLUMN IF NOT EXISTS simulation_running boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS simulation_started_at timestamptz,
        ADD COLUMN IF NOT EXISTS simulation_last_reading_at timestamptz;
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_sensor_nodes_controller_type_sim
        ON sensor_nodes (controller_id, type)
        WHERE source = 'simulator' AND identifier LIKE 'sim\\_%';
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS uq_sensor_nodes_controller_type_sim;`,
    );
    await queryRunner.query(`
      ALTER TABLE controller_devices
        DROP COLUMN IF EXISTS simulation_last_reading_at,
        DROP COLUMN IF EXISTS simulation_started_at,
        DROP COLUMN IF EXISTS simulation_running,
        DROP COLUMN IF EXISTS controller_mode;
    `);
  }
}
