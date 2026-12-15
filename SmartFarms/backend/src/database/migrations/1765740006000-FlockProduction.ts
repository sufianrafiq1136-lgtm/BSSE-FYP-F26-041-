import type { MigrationInterface, QueryRunner } from 'typeorm';

export class FlockProduction1765740006000 implements MigrationInterface {
  async up(r: QueryRunner) {
    await r.query(`ALTER TABLE sheds ADD COLUMN capacity integer CHECK(capacity > 0);
  CREATE TABLE flock_batches (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), farm_id uuid NOT NULL REFERENCES farms(id),
    shed_id uuid NOT NULL REFERENCES sheds(id), code varchar(64) NOT NULL, breed varchar(100) NOT NULL,
    placement date NOT NULL, expected date NOT NULL CHECK(expected >= placement),
    chicks integer NOT NULL CHECK(chicks > 0), initial_weight float8 NOT NULL CHECK(initial_weight > 0),
    status varchar(12) NOT NULL CHECK(status IN ('Planned','Active','Completed','Cancelled')),
    ended date, water_min float8, water_max float8,
    CHECK(water_min IS NULL OR (water_min >= 0 AND water_max > water_min)),
    UNIQUE(farm_id,code));
  CREATE UNIQUE INDEX flock_one_active ON flock_batches(shed_id) WHERE status='Active';
  CREATE TABLE flock_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), batch_id uuid NOT NULL REFERENCES flock_batches(id),
    day date NOT NULL, mortality integer NOT NULL CHECK(mortality>=0), culls integer NOT NULL CHECK(culls>=0),
    feed float8 NOT NULL CHECK(feed>=0), water float8 NOT NULL CHECK(water>=0),
    sample integer NOT NULL CHECK(sample>=0), weight float8, notes text NOT NULL,
    CHECK((sample=0 AND weight IS NULL) OR (sample>0 AND weight IS NOT NULL AND weight>0)),
    recorded_by uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(), version integer NOT NULL DEFAULT 1, UNIQUE(batch_id,day));
  CREATE TABLE flock_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), batch_id uuid NOT NULL REFERENCES flock_batches(id),
    actor uuid NOT NULL REFERENCES users(id), event varchar(40) NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(),
    request_key uuid, fingerprint text, before_value jsonb, after_value jsonb NOT NULL, UNIQUE(actor,request_key));
  CREATE INDEX flock_history_batch ON flock_history(batch_id,occurred_at);
  CREATE TABLE growth_standards (breed varchar(100) NOT NULL, edition varchar(50) NOT NULL, age integer NOT NULL,
    grams integer NOT NULL CHECK(grams>0), PRIMARY KEY(breed,edition,age));
  INSERT INTO growth_standards SELECT 'Cobb500','2022 as hatched',ordinality-1,grams
    FROM unnest(ARRAY[42,55,71,90,112,138,168,202,240,283,330,382,440,503,570,639,711,786,864,945,1029,1116,1205,1296,1390,1486,1583,1682,1783,1886,1989,2094,2200,2306,2413,2521,2629,2738,2846,2954,3062,3170,3278,3384,3490,3595,3699,3801,3902,4001,4099,4195,4289,4380,4470,4557,4641]) WITH ORDINALITY AS weights(grams,ordinality)`);
  }
  async down(r: QueryRunner) {
    await r.query(
      'DROP TABLE flock_history,flock_records,flock_batches,growth_standards; ALTER TABLE sheds DROP COLUMN capacity',
    );
  }
}
