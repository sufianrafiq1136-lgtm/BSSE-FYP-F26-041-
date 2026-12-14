import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAuthSessionsTable1765740004000 implements MigrationInterface {
  name = 'CreateAuthSessionsTable1765740004000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "auth_channel_enum" AS ENUM ('SMARTPHONE', 'ON_SITE_CONTROLLER')
    `);
    await queryRunner.query(`
      CREATE TABLE "auth_sessions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "device_id" uuid,
        "farm_id" uuid,
        "family_id" uuid NOT NULL,
        "refresh_token_hash" character varying(128) NOT NULL,
        "channel" "auth_channel_enum" NOT NULL,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "revoked_at" TIMESTAMP WITH TIME ZONE,
        "replaced_by_session_id" uuid,
        "last_used_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_auth_sessions_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_auth_sessions_refresh_token_hash" UNIQUE ("refresh_token_hash"),
        CONSTRAINT "FK_auth_sessions_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_auth_sessions_device" FOREIGN KEY ("device_id") REFERENCES "controller_devices"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_auth_sessions_farm" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_auth_sessions_user_revoked" ON "auth_sessions" ("user_id", "revoked_at")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_auth_sessions_family" ON "auth_sessions" ("family_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_auth_sessions_expires" ON "auth_sessions" ("expires_at")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_auth_sessions_device_revoked" ON "auth_sessions" ("device_id", "revoked_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_auth_sessions_device_revoked"`);
    await queryRunner.query(`DROP INDEX "IDX_auth_sessions_expires"`);
    await queryRunner.query(`DROP INDEX "IDX_auth_sessions_family"`);
    await queryRunner.query(`DROP INDEX "IDX_auth_sessions_user_revoked"`);
    await queryRunner.query(`DROP TABLE "auth_sessions"`);
    await queryRunner.query(`DROP TYPE "auth_channel_enum"`);
  }
}
