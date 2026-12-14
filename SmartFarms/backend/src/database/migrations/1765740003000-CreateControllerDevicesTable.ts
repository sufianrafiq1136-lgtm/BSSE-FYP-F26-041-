import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateControllerDevicesTable1765740003000 implements MigrationInterface {
  name = 'CreateControllerDevicesTable1765740003000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "controller_device_type_enum" AS ENUM ('ON_SITE_CONTROLLER', 'BENCH_TESTBED_CONTROLLER')
    `);
    await queryRunner.query(`
      CREATE TABLE "controller_devices" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "farm_id" uuid NOT NULL,
        "device_identifier" character varying(128) NOT NULL,
        "name" character varying(150) NOT NULL,
        "device_type" "controller_device_type_enum" NOT NULL DEFAULT 'ON_SITE_CONTROLLER',
        "secret_hash" character varying(128) NOT NULL,
        "is_active" boolean NOT NULL DEFAULT true,
        "revoked_at" TIMESTAMP WITH TIME ZONE,
        "last_seen_at" TIMESTAMP WITH TIME ZONE,
        "created_by_user_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_controller_devices_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_controller_devices_identifier" UNIQUE ("device_identifier"),
        CONSTRAINT "FK_controller_devices_farm" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_controller_devices_created_by" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_controller_devices_farm_active" ON "controller_devices" ("farm_id", "is_active")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_controller_devices_farm_active"`);
    await queryRunner.query(`DROP TABLE "controller_devices"`);
    await queryRunner.query(`DROP TYPE "controller_device_type_enum"`);
  }
}
