import type { MigrationInterface, QueryRunner } from 'typeorm';

export class BatchCosting1765740007000 implements MigrationInterface {
  async up(r: QueryRunner) {
    await r.query(`ALTER TABLE flock_batches ADD CONSTRAINT uq_batch_farm UNIQUE(id,farm_id);
   CREATE TABLE batch_finance_entries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), farm_id uuid NOT NULL, batch_id uuid NOT NULL,
    FOREIGN KEY(batch_id,farm_id) REFERENCES flock_batches(id,farm_id),
    kind text NOT NULL CHECK(kind IN ('expense','sale')), day date NOT NULL,
    amount numeric(16,2) NOT NULL CHECK(amount>=0), category text, quantity numeric(16,3) CHECK(quantity>0),
    unit_cost numeric(16,2) CHECK(unit_cost>=0), birds integer CHECK(birds>0), weight_kg numeric(16,3) CHECK(weight_kg>0),
    notes text NOT NULL, diesel_ref varchar(128), recorded_by uuid NOT NULL REFERENCES users(id),
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), version integer NOT NULL DEFAULT 1,
    CHECK ((kind='expense' AND category IS NOT NULL AND category IN ('Chicks','Feed','Medicine','Diesel') AND birds IS NULL AND weight_kg IS NULL AND amount>0)
      OR (kind='sale' AND category IS NULL AND quantity IS NULL AND birds IS NOT NULL AND weight_kg IS NOT NULL)),
    CHECK (diesel_ref IS NULL OR (kind='expense' AND category='Diesel')),
    UNIQUE(farm_id,diesel_ref));
   CREATE INDEX finance_entries_batch_day ON batch_finance_entries(batch_id,day);
   CREATE TABLE batch_finance_closures(batch_id uuid PRIMARY KEY REFERENCES flock_batches(id),actor uuid NOT NULL REFERENCES users(id),closed_at timestamptz NOT NULL DEFAULT now());
   CREATE TABLE batch_finance_history(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), batch_id uuid NOT NULL REFERENCES flock_batches(id),
     actor uuid NOT NULL REFERENCES users(id),event text NOT NULL,at timestamptz NOT NULL DEFAULT now(),request_key uuid NOT NULL,
     fingerprint text NOT NULL, before_value jsonb, after_value jsonb NOT NULL, UNIQUE(batch_id,request_key));
   CREATE INDEX finance_history_batch ON batch_finance_history(batch_id,at);`);
  }
  async down(r: QueryRunner) {
    await r.query(
      'DROP TABLE batch_finance_history,batch_finance_closures,batch_finance_entries; ALTER TABLE flock_batches DROP CONSTRAINT uq_batch_farm',
    );
  }
}
