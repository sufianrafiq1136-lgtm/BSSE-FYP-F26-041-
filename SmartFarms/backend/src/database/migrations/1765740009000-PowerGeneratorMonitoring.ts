import { MigrationInterface, QueryRunner } from 'typeorm';

export class PowerGeneratorMonitoring1765740009000 implements MigrationInterface {
  name = 'PowerGeneratorMonitoring1765740009000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE sensor_nodes DROP CONSTRAINT IF EXISTS sensor_nodes_type_check;
      ALTER TABLE sensor_nodes
        ADD CONSTRAINT sensor_nodes_type_check
        CHECK (type IN ('temperature','humidity','ammonia','co2','main_current','generator_current'));

      CREATE TABLE power_configs (
        farm_id uuid PRIMARY KEY REFERENCES farms(id) ON DELETE CASCADE,
        main_on_threshold_amps double precision NOT NULL DEFAULT 1.0 CHECK (main_on_threshold_amps >= 0),
        main_off_threshold_amps double precision NOT NULL DEFAULT 0.3 CHECK (main_off_threshold_amps >= 0),
        main_debounce_samples integer NOT NULL DEFAULT 2 CHECK (main_debounce_samples BETWEEN 1 AND 20),
        generator_on_threshold_amps double precision NOT NULL DEFAULT 1.5 CHECK (generator_on_threshold_amps >= 0),
        generator_off_threshold_amps double precision NOT NULL DEFAULT 0.5 CHECK (generator_off_threshold_amps >= 0),
        generator_debounce_samples integer NOT NULL DEFAULT 2 CHECK (generator_debounce_samples BETWEEN 1 AND 20),
        stale_timeout_seconds integer NOT NULL DEFAULT 300 CHECK (stale_timeout_seconds BETWEEN 30 AND 86400),
        diesel_rate_lph numeric(10,3) NOT NULL DEFAULT 3.500 CHECK (diesel_rate_lph > 0),
        default_diesel_price_pkr numeric(12,2) NOT NULL DEFAULT 280.00 CHECK (default_diesel_price_pkr >= 0),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK (main_off_threshold_amps <= main_on_threshold_amps),
        CHECK (generator_off_threshold_amps <= generator_on_threshold_amps)
      );

      CREATE TABLE electricity_outages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        node_id uuid NOT NULL REFERENCES sensor_nodes(id) ON DELETE CASCADE,
        started_at timestamptz NOT NULL,
        ended_at timestamptz,
        duration_seconds double precision,
        source varchar(12) NOT NULL CHECK (source IN ('physical','simulator')),
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (node_id, started_at)
      );
      CREATE INDEX idx_electricity_outages_farm_start ON electricity_outages(farm_id, started_at DESC);

      CREATE TABLE generator_sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        node_id uuid NOT NULL REFERENCES sensor_nodes(id) ON DELETE CASCADE,
        started_at timestamptz NOT NULL,
        ended_at timestamptz,
        duration_seconds double precision,
        estimated_diesel_liters numeric(12,3),
        estimated_cost_pkr numeric(16,2),
        source varchar(12) NOT NULL CHECK (source IN ('physical','simulator')),
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (node_id, started_at)
      );
      CREATE INDEX idx_generator_sessions_farm_start ON generator_sessions(farm_id, started_at DESC);

      CREATE TABLE generator_hour_meters (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        node_id uuid NOT NULL REFERENCES sensor_nodes(id) ON DELETE CASCADE,
        request_id uuid UNIQUE NOT NULL,
        recorded_at timestamptz NOT NULL,
        meter_hours numeric(12,2) NOT NULL CHECK (meter_hours >= 0),
        notes text NOT NULL DEFAULT '',
        actor_id uuid NOT NULL REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_generator_hour_meters_node_time ON generator_hour_meters(node_id, recorded_at DESC);

      CREATE TABLE diesel_consumption_logs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        node_id uuid REFERENCES sensor_nodes(id) ON DELETE SET NULL,
        request_id uuid UNIQUE NOT NULL,
        day date NOT NULL,
        actual_liters numeric(12,3) NOT NULL CHECK (actual_liters > 0),
        unit_price_pkr numeric(12,2) NOT NULL CHECK (unit_price_pkr >= 0),
        total_cost_pkr numeric(16,2) NOT NULL CHECK (total_cost_pkr > 0),
        notes text NOT NULL,
        allocation_method varchar(32) NOT NULL DEFAULT 'unallocated'
          CHECK (allocation_method IN ('unallocated','single_batch','equal_split','bird_count_weighted','custom_percentage')),
        allocated_at timestamptz,
        actor_id uuid NOT NULL REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_diesel_logs_farm_day ON diesel_consumption_logs(farm_id, day DESC);

      CREATE TABLE diesel_batch_allocations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        diesel_log_id uuid NOT NULL REFERENCES diesel_consumption_logs(id) ON DELETE CASCADE,
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        batch_id uuid NOT NULL,
        finance_entry_id uuid NOT NULL REFERENCES batch_finance_entries(id) ON DELETE CASCADE,
        diesel_ref varchar(128) NOT NULL,
        share_percent numeric(6,2) NOT NULL CHECK (share_percent > 0 AND share_percent <= 100),
        allocated_liters numeric(12,3) NOT NULL CHECK (allocated_liters > 0),
        allocated_cost_pkr numeric(16,2) NOT NULL CHECK (allocated_cost_pkr > 0),
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (diesel_log_id, batch_id),
        UNIQUE (farm_id, diesel_ref),
        FOREIGN KEY (batch_id, farm_id) REFERENCES flock_batches(id, farm_id)
      );
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DROP TABLE IF EXISTS
        diesel_batch_allocations,
        diesel_consumption_logs,
        generator_hour_meters,
        generator_sessions,
        electricity_outages,
        power_configs;
      ALTER TABLE sensor_nodes DROP CONSTRAINT IF EXISTS sensor_nodes_type_check;
      ALTER TABLE sensor_nodes
        ADD CONSTRAINT sensor_nodes_type_check
        CHECK (type IN ('temperature','humidity','ammonia','co2'));
    `);
  }
}
