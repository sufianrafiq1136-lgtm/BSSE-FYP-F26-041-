import { MigrationInterface, QueryRunner } from 'typeorm';

export class HeatStressAndForecasting1765740010000 implements MigrationInterface {
  name = 'HeatStressAndForecasting1765740010000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE heat_stress_configs (
        farm_id uuid PRIMARY KEY REFERENCES farms(id) ON DELETE CASCADE,
        default_breed varchar(40) NOT NULL DEFAULT 'Cobb500',
        medium_temp_excess_c double precision NOT NULL DEFAULT 2.0 CHECK (medium_temp_excess_c >= 0.5 AND medium_temp_excess_c <= 10),
        high_temp_excess_c double precision NOT NULL DEFAULT 4.0 CHECK (high_temp_excess_c >= 1.0 AND high_temp_excess_c <= 15),
        medium_thi double precision NOT NULL DEFAULT 26.0 CHECK (medium_thi >= 15 AND medium_thi <= 40),
        high_thi double precision NOT NULL DEFAULT 29.0 CHECK (high_thi >= 18 AND high_thi <= 45),
        hysteresis_temp_c double precision NOT NULL DEFAULT 0.5 CHECK (hysteresis_temp_c >= 0 AND hysteresis_temp_c <= 5),
        hysteresis_thi double precision NOT NULL DEFAULT 0.5 CHECK (hysteresis_thi >= 0 AND hysteresis_thi <= 5),
        ammonia_medium_ppm double precision NOT NULL DEFAULT 15.0 CHECK (ammonia_medium_ppm >= 1),
        ammonia_high_ppm double precision NOT NULL DEFAULT 25.0 CHECK (ammonia_high_ppm >= 2),
        co2_medium_ppm double precision NOT NULL DEFAULT 2500.0 CHECK (co2_medium_ppm >= 500),
        co2_high_ppm double precision NOT NULL DEFAULT 3000.0 CHECK (co2_high_ppm >= 800),
        humidity_high_rh double precision NOT NULL DEFAULT 75.0 CHECK (humidity_high_rh >= 50 AND humidity_high_rh <= 98),
        stale_timeout_seconds integer NOT NULL DEFAULT 600 CHECK (stale_timeout_seconds BETWEEN 60 AND 86400),
        location_name varchar(150) NOT NULL DEFAULT '',
        latitude double precision CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90)),
        longitude double precision CHECK (longitude IS NULL OR (longitude BETWEEN -180 AND 180)),
        weather_enabled boolean NOT NULL DEFAULT false,
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK (high_temp_excess_c > medium_temp_excess_c),
        CHECK (high_thi > medium_thi),
        CHECK (ammonia_high_ppm > ammonia_medium_ppm),
        CHECK (co2_high_ppm > co2_medium_ppm)
      );

      CREATE TABLE weather_observations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        observed_at timestamptz NOT NULL,
        outside_temp_c double precision NOT NULL,
        outside_humidity double precision,
        forecast_1h_temp_c double precision,
        forecast_2h_temp_c double precision,
        forecast_3h_temp_c double precision,
        source varchar(16) NOT NULL CHECK (source IN ('live','simulated')),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_weather_obs_farm_time ON weather_observations(farm_id, observed_at DESC);

      CREATE TABLE shed_risk_assessments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        shed_id uuid NOT NULL REFERENCES sheds(id) ON DELETE CASCADE,
        assessed_at timestamptz NOT NULL DEFAULT now(),
        broiler_age_days integer,
        breed varchar(40) NOT NULL DEFAULT 'Cobb500',
        temperature_c double precision,
        humidity_rh double precision,
        thi double precision,
        ammonia_ppm double precision,
        co2_ppm double precision,
        target_temp_min_c double precision NOT NULL,
        target_temp_max_c double precision NOT NULL,
        risk_level varchar(16) NOT NULL CHECK (risk_level IN ('Low','Medium','High','Unknown')),
        previous_risk_level varchar(16),
        hysteresis_applied boolean NOT NULL DEFAULT false,
        data_quality jsonb NOT NULL,
        explanation text NOT NULL,
        recommendations jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_shed_risk_farm_shed_time ON shed_risk_assessments(farm_id, shed_id, assessed_at DESC);

      CREATE TABLE temperature_forecasts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        shed_id uuid NOT NULL REFERENCES sheds(id) ON DELETE CASCADE,
        predicted_at timestamptz NOT NULL DEFAULT now(),
        horizon_hours integer NOT NULL CHECK (horizon_hours IN (1,2,3)),
        target_time timestamptz NOT NULL,
        current_temp_c double precision NOT NULL,
        predicted_temp_c double precision NOT NULL,
        baseline_temp_c double precision NOT NULL,
        predicted_breach boolean NOT NULL DEFAULT false,
        target_temp_max_c double precision NOT NULL,
        model_version varchar(80) NOT NULL,
        model_type varchar(32) NOT NULL CHECK (model_type IN ('trained_ai','persistence_baseline')),
        weather_source varchar(16) NOT NULL DEFAULT 'unavailable',
        data_quality jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_temp_forecasts_farm_shed_time ON temperature_forecasts(farm_id, shed_id, predicted_at DESC);

      CREATE TABLE risk_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        shed_id uuid NOT NULL REFERENCES sheds(id) ON DELETE CASCADE,
        assessment_id uuid REFERENCES shed_risk_assessments(id) ON DELETE SET NULL,
        event_type varchar(48) NOT NULL,
        severity varchar(16) NOT NULL CHECK (severity IN ('Medium','High')),
        status varchar(16) NOT NULL DEFAULT 'open' CHECK (status IN ('open','acknowledged','resolved')),
        dedup_key varchar(160) UNIQUE NOT NULL,
        message text NOT NULL,
        triggered_at timestamptz NOT NULL DEFAULT now(),
        resolved_at timestamptz
      );
      CREATE INDEX idx_risk_events_farm_status ON risk_events(farm_id, status, triggered_at DESC);
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DROP TABLE IF EXISTS
        risk_events,
        temperature_forecasts,
        shed_risk_assessments,
        weather_observations,
        heat_stress_configs;
    `);
  }
}
