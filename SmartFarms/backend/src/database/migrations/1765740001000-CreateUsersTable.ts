import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsersTable1765740001000 implements MigrationInterface {
  name = 'CreateUsersTable1765740001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "platform_role_enum" AS ENUM ('SUPER_ADMIN', 'NONE')
    `);
    await queryRunner.query(`
      CREATE TYPE "user_status_enum" AS ENUM ('ACTIVE', 'SUSPENDED', 'DEACTIVATED')
    `);
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "email" character varying(255),
        "username" character varying(100) NOT NULL,
        "full_name" character varying(150) NOT NULL,
        "password_hash" text NOT NULL,
        "platform_role" "platform_role_enum" NOT NULL DEFAULT 'NONE',
        "status" "user_status_enum" NOT NULL DEFAULT 'ACTIVE',
        "token_version" integer NOT NULL DEFAULT 1,
        "must_change_password" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_users_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_users_email" UNIQUE ("email"),
        CONSTRAINT "UQ_users_username" UNIQUE ("username")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_users_status" ON "users" ("status")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_users_status"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP TYPE "user_status_enum"`);
    await queryRunner.query(`DROP TYPE "platform_role_enum"`);
  }
}
