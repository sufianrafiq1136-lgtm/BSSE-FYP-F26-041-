import { MigrationInterface, QueryRunner } from 'typeorm';
export class SensorTelemetry1765740008000 implements MigrationInterface {
  name = 'SensorTelemetry1765740008000';
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE sensor_nodes (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), identifier varchar(100) UNIQUE NOT NULL,
        farm_id uuid NOT NULL REFERENCES farms(id), shed_id uuid NOT NULL REFERENCES sheds(id),
        controller_id uuid NOT NULL REFERENCES controller_devices(id),
        name varchar(120) NOT NULL, type varchar(20) NOT NULL CHECK (type IN ('temperature','humidity','ammonia','co2')),
        source varchar(12) NOT NULL CHECK (source IN ('physical','simulator')),
        installed_at timestamptz NOT NULL, interval_seconds integer NOT NULL CHECK(interval_seconds BETWEEN 1 AND 86400),
        enabled boolean NOT NULL DEFAULT true, policy jsonb NOT NULL,
        last_communication_at timestamptz, duplicate_count bigint NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE(farm_id,id)
      );
      CREATE TABLE sensor_schedules (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), node_id uuid NOT NULL REFERENCES sensor_nodes(id) ON DELETE CASCADE,
        starts_at timestamptz NOT NULL, ends_at timestamptz, interval_seconds integer NOT NULL,
        enabled boolean NOT NULL
      );
      CREATE TABLE sensor_readings (
        id uuid NOT NULL, node_id uuid NOT NULL REFERENCES sensor_nodes(id) ON DELETE CASCADE,
        sequence bigint NOT NULL CHECK(sequence>=0), measured_at timestamptz NOT NULL,
        received_at timestamptz NOT NULL DEFAULT now(), value double precision NOT NULL,
        clock_offset_seconds double precision NOT NULL, policy jsonb NOT NULL,
        PRIMARY KEY(node_id,id), UNIQUE(node_id,sequence)
      );
      CREATE INDEX sensor_readings_time ON sensor_readings(node_id,measured_at DESC);
      CREATE INDEX sensor_nodes_scope ON sensor_nodes(farm_id,shed_id);
      CREATE TABLE sensor_faults (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), node_id uuid NOT NULL REFERENCES sensor_nodes(id) ON DELETE CASCADE,
        reading_id uuid, kind varchar(24) NOT NULL, detail text NOT NULL,
        detected_at timestamptz NOT NULL DEFAULT now(), observed_at timestamptz NOT NULL,
        assessment varchar(12) NOT NULL DEFAULT 'suspected' CHECK(assessment IN ('suspected','confirmed','dismissed')),
        resolved_at timestamptz, UNIQUE(node_id,reading_id,kind)
      );
      CREATE UNIQUE INDEX sensor_silent_open ON sensor_faults(node_id,kind) WHERE kind='silent' AND resolved_at IS NULL;
      CREATE TABLE sensor_fault_reviews (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), fault_id uuid NOT NULL REFERENCES sensor_faults(id) ON DELETE CASCADE,
        actor_id uuid NOT NULL REFERENCES users(id), assessment varchar(12) NOT NULL, resolved boolean NOT NULL,
        notes text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE sensor_outages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), node_id uuid NOT NULL REFERENCES sensor_nodes(id) ON DELETE CASCADE,
        started_at timestamptz NOT NULL, ended_at timestamptz
      );
      CREATE UNIQUE INDEX sensor_outage_open ON sensor_outages(node_id) WHERE ended_at IS NULL;
      CREATE TABLE sensor_calibrations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), node_id uuid NOT NULL REFERENCES sensor_nodes(id) ON DELETE CASCADE,
        request_id uuid UNIQUE NOT NULL, measured_at timestamptz NOT NULL, reference_instrument varchar(200) NOT NULL,
        sensor_value double precision NOT NULL, reference_value double precision NOT NULL, notes text NOT NULL,
        actor_id uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now()
      );
    `);
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query(
      'DROP TABLE sensor_calibrations, sensor_outages, sensor_fault_reviews, sensor_faults, sensor_readings, sensor_schedules, sensor_nodes',
    );
  }
}
