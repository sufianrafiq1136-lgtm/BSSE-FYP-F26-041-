import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateFarmsAndMembershipsTables1765740002000 implements MigrationInterface {
  name = 'CreateFarmsAndMembershipsTables1765740002000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "farm_role_enum" AS ENUM ('FARM_OWNER', 'FARM_MANAGER', 'FARM_WORKER')
    `);
    await queryRunner.query(`
      CREATE TABLE "farms" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "name" character varying(150) NOT NULL,
        "code" character varying(64) NOT NULL,
        "is_experimental_testbed" boolean NOT NULL DEFAULT false,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_farms_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_farms_code" UNIQUE ("code")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_farms_is_active" ON "farms" ("is_active")
    `);
    await queryRunner.query(`
      CREATE TABLE "farm_memberships" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "farm_id" uuid NOT NULL,
        "role" "farm_role_enum" NOT NULL,
        "is_active" boolean NOT NULL DEFAULT true,
        "assigned_by_user_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_farm_memberships_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_farm_memberships_user_farm" UNIQUE ("user_id", "farm_id"),
        CONSTRAINT "FK_farm_memberships_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_farm_memberships_farm" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_farm_memberships_assigned_by" FOREIGN KEY ("assigned_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_farm_memberships_farm_role_active" ON "farm_memberships" ("farm_id", "role", "is_active")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_farm_memberships_user_active" ON "farm_memberships" ("user_id", "is_active")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_farm_memberships_user_active"`);
    await queryRunner.query(
      `DROP INDEX "IDX_farm_memberships_farm_role_active"`,
    );
    await queryRunner.query(`DROP TABLE "farm_memberships"`);
    await queryRunner.query(`DROP INDEX "IDX_farms_is_active"`);
    await queryRunner.query(`DROP TABLE "farms"`);
    await queryRunner.query(`DROP TYPE "farm_role_enum"`);
  }
}
