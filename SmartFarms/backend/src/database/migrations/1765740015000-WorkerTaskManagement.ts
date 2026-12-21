import { MigrationInterface, QueryRunner } from 'typeorm';

export class WorkerTaskManagement1765740015000 implements MigrationInterface {
  name = 'WorkerTaskManagement1765740015000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "worker_tasks" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "farm_id" uuid NOT NULL,
        "shed_id" uuid,
        "worker_id" uuid NOT NULL,
        "created_by_id" uuid,
        "title" character varying(160) NOT NULL,
        "description" text,
        "frequency" character varying(16) NOT NULL,
        "priority" character varying(16) NOT NULL DEFAULT 'medium',
        "start_date" date NOT NULL,
        "scheduled_time" character varying(8) NOT NULL,
        "due_date" date,
        "timezone" character varying(64) NOT NULL DEFAULT 'Asia/Karachi',
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_worker_tasks" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_worker_tasks_frequency" CHECK ("frequency" IN ('daily', 'weekly', 'one_time')),
        CONSTRAINT "CHK_worker_tasks_priority" CHECK ("priority" IN ('low', 'medium', 'high')),
        CONSTRAINT "FK_worker_tasks_farm" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_worker_tasks_shed" FOREIGN KEY ("shed_id") REFERENCES "sheds"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_worker_tasks_worker" FOREIGN KEY ("worker_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_worker_tasks_created_by" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_worker_tasks_farm_worker_active"
      ON "worker_tasks" ("farm_id", "worker_id", "is_active")
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_worker_tasks_worker_active"
      ON "worker_tasks" ("worker_id", "is_active")
    `);

    await queryRunner.query(`
      CREATE TABLE "worker_task_occurrences" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "task_id" uuid NOT NULL,
        "farm_id" uuid NOT NULL,
        "worker_id" uuid NOT NULL,
        "cycle_key" character varying(32) NOT NULL,
        "cycle_label" character varying(64) NOT NULL,
        "scheduled_date" date NOT NULL,
        "scheduled_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "due_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "is_completed" boolean NOT NULL DEFAULT false,
        "completed_at" TIMESTAMP WITH TIME ZONE,
        "completed_by_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_worker_task_occurrences" PRIMARY KEY ("id"),
        CONSTRAINT "uq_worker_task_occurrences_task_cycle" UNIQUE ("task_id", "cycle_key"),
        CONSTRAINT "FK_worker_task_occurrences_task" FOREIGN KEY ("task_id") REFERENCES "worker_tasks"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_worker_task_occurrences_farm" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_worker_task_occurrences_worker" FOREIGN KEY ("worker_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_worker_task_occurrences_completed_by" FOREIGN KEY ("completed_by_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_worker_task_occurrences_farm_worker_date"
      ON "worker_task_occurrences" ("farm_id", "worker_id", "scheduled_date")
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_worker_task_occurrences_task_date"
      ON "worker_task_occurrences" ("task_id", "scheduled_date")
    `);

    await queryRunner.query(`
      CREATE TABLE "worker_task_activity_logs" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "task_id" uuid NOT NULL,
        "occurrence_id" uuid,
        "farm_id" uuid NOT NULL,
        "worker_id" uuid NOT NULL,
        "actor_id" uuid,
        "actor_name" character varying(120) NOT NULL,
        "actor_role" character varying(32) NOT NULL,
        "action" character varying(32) NOT NULL,
        "cycle_key" character varying(32),
        "cycle_label" character varying(64),
        "scheduled_at" TIMESTAMP WITH TIME ZONE,
        "action_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "details" jsonb,
        CONSTRAINT "PK_worker_task_activity_logs" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_worker_task_activity_logs_action" CHECK ("action" IN ('created', 'updated', 'deactivated', 'reactivated', 'checked', 'unchecked')),
        CONSTRAINT "FK_worker_task_activity_logs_task" FOREIGN KEY ("task_id") REFERENCES "worker_tasks"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_worker_task_activity_logs_occurrence" FOREIGN KEY ("occurrence_id") REFERENCES "worker_task_occurrences"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_worker_task_activity_logs_farm" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_worker_task_activity_logs_worker" FOREIGN KEY ("worker_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_worker_task_activity_logs_actor" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_worker_task_activity_logs_farm_worker_time"
      ON "worker_task_activity_logs" ("farm_id", "worker_id", "action_at" DESC)
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_worker_task_activity_logs_task_time"
      ON "worker_task_activity_logs" ("task_id", "action_at" DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_worker_task_activity_logs_task_time"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_worker_task_activity_logs_farm_worker_time"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "worker_task_activity_logs"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_worker_task_occurrences_task_date"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_worker_task_occurrences_farm_worker_date"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "worker_task_occurrences"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_worker_tasks_worker_active"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_worker_tasks_farm_worker_active"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "worker_tasks"`);
  }
}
