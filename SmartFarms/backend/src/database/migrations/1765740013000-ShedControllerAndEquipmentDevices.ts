import { MigrationInterface, QueryRunner } from 'typeorm';

export class ShedControllerAndEquipmentDevices1765740013000
  implements MigrationInterface
{
  name = 'ShedControllerAndEquipmentDevices1765740013000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE controller_devices
        ADD COLUMN IF NOT EXISTS shed_id uuid REFERENCES sheds(id) ON DELETE SET NULL;
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_controller_devices_active_shed
        ON controller_devices (shed_id)
        WHERE shed_id IS NOT NULL AND is_active = true AND revoked_at IS NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS controller_equipment_devices (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        controller_id uuid NOT NULL REFERENCES controller_devices(id) ON DELETE CASCADE,
        shed_id uuid REFERENCES sheds(id) ON DELETE SET NULL,
        name varchar(150) NOT NULL,
        device_type varchar(32) NOT NULL CHECK (
          device_type IN ('ventilation_fan', 'light', 'heater', 'cooling_pad', 'air_inlet')
        ),
        is_on boolean NOT NULL DEFAULT false,
        activity_status varchar(80) NOT NULL DEFAULT 'Standby',
        control_mode varchar(16) NOT NULL DEFAULT 'manual' CHECK (
          control_mode IN ('manual', 'automatic')
        ),
        communication_status varchar(24) NOT NULL DEFAULT 'offline' CHECK (
          communication_status IN ('online', 'offline', 'fault')
        ),
        last_communication_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ctrl_equip_controller
        ON controller_equipment_devices (controller_id);
      CREATE INDEX IF NOT EXISTS idx_ctrl_equip_farm_shed
        ON controller_equipment_devices (farm_id, shed_id);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS controller_equipment_devices;`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS uq_controller_devices_active_shed;`,
    );
    await queryRunner.query(
      `ALTER TABLE controller_devices DROP COLUMN IF EXISTS shed_id;`,
    );
  }
}
