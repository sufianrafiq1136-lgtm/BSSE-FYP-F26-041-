import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AiClientService } from './ai-client.service';
import {
  HeatStressConfigDto,
  HeatStressFilterDto,
  SimulatedWeatherDto,
} from './heat-stress.dto';
import {
  assessEnvironmentalRisk,
  DEFAULT_HEAT_STRESS_CONFIG,
  type HeatStressConfig,
  type RiskLevel,
} from './risk-engine';
import { WeatherService } from './weather.service';

interface ConfigRow {
  default_breed: string;
  medium_temp_excess_c: number;
  high_temp_excess_c: number;
  medium_thi: number;
  high_thi: number;
  hysteresis_temp_c: number;
  hysteresis_thi: number;
  ammonia_medium_ppm: number;
  ammonia_high_ppm: number;
  co2_medium_ppm: number;
  co2_high_ppm: number;
  humidity_high_rh: number;
  stale_timeout_seconds: number;
  location_name: string;
  latitude: number | null;
  longitude: number | null;
  weather_enabled: boolean;
}

@Injectable()
export class HeatStressService {
  constructor(
    private readonly db: DataSource,
    private readonly aiClient: AiClientService,
    private readonly weatherService: WeatherService,
  ) {}

  private parseIsoDate(value: string): Date {
    if (
      !/(Z|[+-]\d{2}:\d{2})$/.test(value) ||
      !Number.isFinite(+new Date(value))
    ) {
      throw new BadRequestException('Use an ISO timestamp with a timezone.');
    }
    return new Date(value);
  }

  private mapConfig(row?: ConfigRow): HeatStressConfig {
    if (!row) return { ...DEFAULT_HEAT_STRESS_CONFIG };
    return {
      defaultBreed: row.default_breed,
      mediumTempExcessC: Number(row.medium_temp_excess_c),
      highTempExcessC: Number(row.high_temp_excess_c),
      mediumThi: Number(row.medium_thi),
      highThi: Number(row.high_thi),
      hysteresisTempC: Number(row.hysteresis_temp_c),
      hysteresisThi: Number(row.hysteresis_thi),
      ammoniaMediumPpm: Number(row.ammonia_medium_ppm),
      ammoniaHighPpm: Number(row.ammonia_high_ppm),
      co2MediumPpm: Number(row.co2_medium_ppm),
      co2HighPpm: Number(row.co2_high_ppm),
      humidityHighRh: Number(row.humidity_high_rh),
      staleTimeoutSeconds: Number(row.stale_timeout_seconds),
      locationName: row.location_name ?? '',
      latitude: row.latitude != null ? Number(row.latitude) : null,
      longitude: row.longitude != null ? Number(row.longitude) : null,
      weatherEnabled: Boolean(row.weather_enabled),
    };
  }

  async getConfig(farmId: string): Promise<HeatStressConfig> {
    const [row] = await this.db.query<ConfigRow[]>(
      'SELECT * FROM heat_stress_configs WHERE farm_id=$1',
      [farmId],
    );
    return this.mapConfig(row);
  }

  async updateConfig(farmId: string, dto: HeatStressConfigDto) {
    if (dto.highTempExcessC <= dto.mediumTempExcessC) {
      throw new BadRequestException(
        'High temperature excess must exceed medium temperature excess.',
      );
    }
    if (dto.highThi <= dto.mediumThi) {
      throw new BadRequestException('High THI must exceed medium THI.');
    }
    if (dto.ammoniaHighPpm <= dto.ammoniaMediumPpm) {
      throw new BadRequestException(
        'High ammonia threshold must exceed medium threshold.',
      );
    }
    if (dto.co2HighPpm <= dto.co2MediumPpm) {
      throw new BadRequestException(
        'High CO2 threshold must exceed medium threshold.',
      );
    }

    await this.db.query(
      `INSERT INTO heat_stress_configs(
         farm_id, default_breed, medium_temp_excess_c, high_temp_excess_c,
         medium_thi, high_thi, hysteresis_temp_c, hysteresis_thi,
         ammonia_medium_ppm, ammonia_high_ppm, co2_medium_ppm, co2_high_ppm,
         humidity_high_rh, stale_timeout_seconds, location_name, latitude, longitude,
         weather_enabled, updated_at
       ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,now())
       ON CONFLICT (farm_id) DO UPDATE SET
         default_breed = EXCLUDED.default_breed,
         medium_temp_excess_c = EXCLUDED.medium_temp_excess_c,
         high_temp_excess_c = EXCLUDED.high_temp_excess_c,
         medium_thi = EXCLUDED.medium_thi,
         high_thi = EXCLUDED.high_thi,
         hysteresis_temp_c = EXCLUDED.hysteresis_temp_c,
         hysteresis_thi = EXCLUDED.hysteresis_thi,
         ammonia_medium_ppm = EXCLUDED.ammonia_medium_ppm,
         ammonia_high_ppm = EXCLUDED.ammonia_high_ppm,
         co2_medium_ppm = EXCLUDED.co2_medium_ppm,
         co2_high_ppm = EXCLUDED.co2_high_ppm,
         humidity_high_rh = EXCLUDED.humidity_high_rh,
         stale_timeout_seconds = EXCLUDED.stale_timeout_seconds,
         location_name = EXCLUDED.location_name,
         latitude = EXCLUDED.latitude,
         longitude = EXCLUDED.longitude,
         weather_enabled = EXCLUDED.weather_enabled,
         updated_at = now()`,
      [
        farmId,
        dto.defaultBreed.trim(),
        dto.mediumTempExcessC,
        dto.highTempExcessC,
        dto.mediumThi,
        dto.highThi,
        dto.hysteresisTempC,
        dto.hysteresisThi,
        dto.ammoniaMediumPpm,
        dto.ammoniaHighPpm,
        dto.co2MediumPpm,
        dto.co2HighPpm,
        dto.humidityHighRh,
        dto.staleTimeoutSeconds,
        (dto.locationName ?? '').trim(),
        dto.latitude ?? null,
        dto.longitude ?? null,
        dto.weatherEnabled,
      ],
    );
    return this.getConfig(farmId);
  }

  async getWeather(farmId: string) {
    const config = await this.getConfig(farmId);
    return this.weatherService.getWeather(farmId, config);
  }

  async recordSimulatedWeather(farmId: string, dto: SimulatedWeatherDto) {
    return this.weatherService.recordSimulated(farmId, dto);
  }

  async getModelStatus() {
    return this.aiClient.getModelStatus();
  }

  private async loadLatestShedSensors(
    farmId: string,
    shedId: string,
    staleSeconds: number,
  ) {
    const rows = await this.db.query<
      {
        id: string;
        type: string;
        source: string;
        value: number | null;
        measured_at: Date | null;
        faulty: boolean;
      }[]
    >(
      `SELECT n.id, n.type, n.source, r.value, r.measured_at,
              EXISTS(
                SELECT 1 FROM sensor_faults f
                WHERE f.node_id = n.id AND f.assessment = 'confirmed' AND f.resolved_at IS NULL
              ) AS faulty
       FROM sensor_nodes n
       LEFT JOIN LATERAL (
         SELECT value, measured_at FROM sensor_readings
         WHERE node_id = n.id AND abs(clock_offset_seconds) <= (policy->>'clockSeconds')::int
         ORDER BY measured_at DESC, sequence DESC LIMIT 1
       ) r ON true
       WHERE n.farm_id=$1 AND n.shed_id=$2 AND n.enabled
         AND n.type IN ('temperature','humidity','ammonia','co2')
       ORDER BY r.measured_at DESC NULLS LAST`,
      [farmId, shedId],
    );

    const now = Date.now();
    const pick = (type: string) => {
      const match = rows.find((r) => r.type === type && r.value != null);
      if (!match || match.value == null || !match.measured_at) {
        return { value: null, fresh: false, faulty: false, nodeId: null, measuredAt: null, source: null };
      }
      const ageSec = (now - new Date(match.measured_at).getTime()) / 1000;
      return {
        value: Number(match.value),
        fresh: ageSec <= staleSeconds,
        faulty: Boolean(match.faulty),
        nodeId: match.id,
        measuredAt: new Date(match.measured_at),
        source: match.source,
      };
    };

    return {
      temperature: pick('temperature'),
      humidity: pick('humidity'),
      ammonia: pick('ammonia'),
      co2: pick('co2'),
    };
  }

  private async loadLagTemperatures(
    nodeId: string,
    latestMeasuredAt: Date,
    fallbackTemp: number,
  ) {
    const rows = await this.db.query<{ value: number; measured_at: Date }[]>(
      `SELECT value, measured_at FROM sensor_readings
       WHERE node_id=$1 AND measured_at >= $2::timestamptz - interval '4 hours'
         AND measured_at <= $2::timestamptz
       ORDER BY measured_at ASC`,
      [nodeId, latestMeasuredAt],
    );

    const nearestLag = (hoursAgo: number) => {
      const targetMs = latestMeasuredAt.getTime() - hoursAgo * 3600_000;
      let bestVal = fallbackTemp;
      let bestDiff = Number.POSITIVE_INFINITY;
      for (const r of rows) {
        const diff = Math.abs(new Date(r.measured_at).getTime() - targetMs);
        if (diff <= 45 * 60_000 && diff < bestDiff) {
          bestDiff = diff;
          bestVal = Number(r.value);
        }
      }
      return bestVal;
    };

    return {
      tempLag1h: nearestLag(1),
      tempLag2h: nearestLag(2),
      tempLag3h: nearestLag(3),
      historySamples: rows.length,
    };
  }

  async evaluateShed(farmId: string, shedId: string) {
    const [shed] = await this.db.query<{ id: string; name: string }[]>(
      'SELECT id, name FROM sheds WHERE farm_id=$1 AND id=$2 AND is_active',
      [farmId, shedId],
    );
    if (!shed) {
      throw new NotFoundException('Active shed not found in this farm.');
    }

    const config = await this.getConfig(farmId);
    const [activeBatch] = await this.db.query<
      { breed: string; placement: string }[]
    >(
      `SELECT breed, placement::text FROM flock_batches
       WHERE farm_id=$1 AND shed_id=$2 AND status='Active'
       ORDER BY placement DESC LIMIT 1`,
      [farmId, shedId],
    );
    const breed = activeBatch?.breed || config.defaultBreed;
    const broilerAgeDays = activeBatch
      ? Math.max(
          0,
          Math.floor(
            (Date.now() - new Date(activeBatch.placement).getTime()) / 86400_000,
          ),
        )
      : null;

    const [prevAssessment] = await this.db.query<{ risk_level: RiskLevel }[]>(
      `SELECT risk_level FROM shed_risk_assessments
       WHERE farm_id=$1 AND shed_id=$2 ORDER BY assessed_at DESC LIMIT 1`,
      [farmId, shedId],
    );

    const sensors = await this.loadLatestShedSensors(
      farmId,
      shedId,
      config.staleTimeoutSeconds,
    );

    const risk = assessEnvironmentalRisk(
      {
        temperatureC: sensors.temperature.value,
        temperatureFresh: sensors.temperature.fresh,
        temperatureFaulty: sensors.temperature.faulty,
        humidityRh: sensors.humidity.value,
        humidityFresh: sensors.humidity.fresh,
        ammoniaPpm: sensors.ammonia.fresh ? sensors.ammonia.value : null,
        co2Ppm: sensors.co2.fresh ? sensors.co2.value : null,
        broilerAgeDays,
        breed,
        previousRiskLevel: prevAssessment?.risk_level ?? null,
      },
      config,
    );

    const [savedAssessment] = await this.db.query(
      `INSERT INTO shed_risk_assessments(
         farm_id, shed_id, assessed_at, broiler_age_days, breed,
         temperature_c, humidity_rh, thi, ammonia_ppm, co2_ppm,
         target_temp_min_c, target_temp_max_c, risk_level, previous_risk_level,
         hysteresis_applied, data_quality, explanation, recommendations
       ) VALUES($1,$2,now(),$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       RETURNING *`,
      [
        farmId,
        shedId,
        broilerAgeDays,
        breed,
        sensors.temperature.value,
        sensors.humidity.value,
        risk.thi,
        sensors.ammonia.value,
        sensors.co2.value,
        risk.targetTempMinC,
        risk.targetTempMaxC,
        risk.riskLevel,
        prevAssessment?.risk_level ?? null,
        risk.hysteresisApplied,
        JSON.stringify({
          ...risk.dataQuality,
          source: sensors.temperature.source ?? 'none',
        }),
        risk.explanation,
        JSON.stringify(risk.recommendations),
      ],
    );

    // Deduplicated risk event creation (15-minute bucket per shed/severity/type) for C3 alerts
    if (risk.riskLevel === 'Medium' || risk.riskLevel === 'High') {
      const bucket = Math.floor(Date.now() / (15 * 60_000));
      const dedupKey = `risk:${shedId}:${risk.riskLevel}:${bucket}`;
      await this.db.query(
        `INSERT INTO risk_events(farm_id, shed_id, assessment_id, event_type, severity, dedup_key, message)
         VALUES($1,$2,$3,'heat_stress_risk',$4,$5,$6)
         ON CONFLICT (dedup_key) DO NOTHING`,
        [
          farmId,
          shedId,
          savedAssessment.id,
          risk.riskLevel,
          dedupKey,
          `${shed.name}: ${risk.riskLevel} risk — ${risk.explanation}`,
        ],
      );
    }

    // 1h, 2h, 3h temperature forecasting (AI service with graceful persistence baseline fallback)
    const weather = await this.weatherService.getWeather(farmId, config);
    const savedForecasts: Record<string, unknown>[] = [];

    if (
      sensors.temperature.value !== null &&
      sensors.temperature.fresh &&
      !sensors.temperature.faulty &&
      sensors.temperature.nodeId &&
      sensors.temperature.measuredAt
    ) {
      const curTemp = sensors.temperature.value;
      const lags = await this.loadLagTemperatures(
        sensors.temperature.nodeId,
        sensors.temperature.measuredAt,
        curTemp,
      );

      const aiResponse = await this.aiClient.predict({
        tempNow: curTemp,
        tempLag1h: lags.tempLag1h,
        tempLag2h: lags.tempLag2h,
        tempLag3h: lags.tempLag3h,
        humidityNow: sensors.humidity.value ?? 60.0,
        ammoniaNow: sensors.ammonia.value ?? 0.0,
        outsideTempC: weather.outsideTempC ?? curTemp,
        hourUtc: new Date().getUTCHours(),
      });

      const modelType = aiResponse ? 'trained_ai' : 'persistence_baseline';
      const modelVersion = aiResponse
        ? aiResponse.modelVersion
        : 'persistence-baseline-v1';
      const now = new Date();

      const horizonPreds = aiResponse
        ? aiResponse.predictions
        : ([1, 2, 3] as const).map((h) => ({
            horizonHours: h,
            predictedTempC: Number(curTemp.toFixed(2)),
            baselineTempC: Number(curTemp.toFixed(2)),
          }));

      const breachThreshold = risk.targetTempMaxC + config.mediumTempExcessC;

      for (const p of horizonPreds) {
        const targetTime = new Date(now.getTime() + p.horizonHours * 3600_000);
        const predictedBreach = p.predictedTempC >= breachThreshold;
        const [fc] = await this.db.query(
          `INSERT INTO temperature_forecasts(
             farm_id, shed_id, predicted_at, horizon_hours, target_time,
             current_temp_c, predicted_temp_c, baseline_temp_c, predicted_breach,
             target_temp_max_c, model_version, model_type, weather_source, data_quality
           ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
           RETURNING *`,
          [
            farmId,
            shedId,
            now,
            p.horizonHours,
            targetTime,
            curTemp,
            p.predictedTempC,
            p.baselineTempC,
            predictedBreach,
            risk.targetTempMaxC,
            modelVersion,
            modelType,
            weather.source,
            JSON.stringify({
              historySamples: lags.historySamples,
              sensorSource: sensors.temperature.source ?? 'none',
              weatherStale: weather.stale,
            }),
          ],
        );
        savedForecasts.push(fc);

        if (predictedBreach) {
          const bucket = Math.floor(Date.now() / (30 * 60_000));
          const dedupKey = `forecast_breach:${shedId}:${p.horizonHours}h:${bucket}`;
          await this.db.query(
            `INSERT INTO risk_events(farm_id, shed_id, assessment_id, event_type, severity, dedup_key, message)
             VALUES($1,$2,$3,'forecast_threshold_breach',$4,$5,$6)
             ON CONFLICT (dedup_key) DO NOTHING`,
            [
              farmId,
              shedId,
              savedAssessment.id,
              p.predictedTempC >= risk.targetTempMaxC + config.highTempExcessC
                ? 'High'
                : 'Medium',
              dedupKey,
              `${shed.name}: ${p.horizonHours}h forecast (${p.predictedTempC}°C via ${modelType}) exceeds heat-stress threshold (${breachThreshold.toFixed(1)}°C).`,
            ],
          );
        }
      }
    }

    return {
      shed,
      assessment: savedAssessment,
      forecasts: savedForecasts,
      weather,
    };
  }

  async overview(farmId: string) {
    const config = await this.getConfig(farmId);
    const sheds = await this.db.query<{ id: string; name: string }[]>(
      'SELECT id, name FROM sheds WHERE farm_id=$1 AND is_active ORDER BY name',
      [farmId],
    );

    const latestAssessments = await this.db.query<
      {
        shed_id: string;
        assessed_at: Date;
        broiler_age_days: number | null;
        breed: string;
        temperature_c: number | null;
        humidity_rh: number | null;
        thi: number | null;
        ammonia_ppm: number | null;
        co2_ppm: number | null;
        target_temp_min_c: number;
        target_temp_max_c: number;
        risk_level: RiskLevel;
        hysteresis_applied: boolean;
        explanation: string;
        recommendations: unknown;
        data_quality: Record<string, unknown>;
      }[]
    >(
      `SELECT DISTINCT ON (shed_id) *
       FROM shed_risk_assessments
       WHERE farm_id=$1
       ORDER BY shed_id, assessed_at DESC`,
      [farmId],
    );

    const assessmentMap = new Map(
      latestAssessments.map((a) => [a.shed_id, a]),
    );

    const latestForecasts = await this.db.query<
      {
        shed_id: string;
        horizon_hours: number;
        predicted_at: Date;
        target_time: Date;
        current_temp_c: number;
        predicted_temp_c: number;
        baseline_temp_c: number;
        predicted_breach: boolean;
        model_version: string;
        model_type: string;
      }[]
    >(
      `SELECT DISTINCT ON (shed_id, horizon_hours) *
       FROM temperature_forecasts
       WHERE farm_id=$1
       ORDER BY shed_id, horizon_hours, predicted_at DESC`,
      [farmId],
    );

    const forecastMap = new Map<string, typeof latestForecasts>();
    for (const f of latestForecasts) {
      const list = forecastMap.get(f.shed_id) ?? [];
      list.push(f);
      forecastMap.set(f.shed_id, list);
    }

    const openEvents = await this.db.query(
      `SELECT e.*, s.name AS shed_name
       FROM risk_events e JOIN sheds s ON s.id = e.shed_id
       WHERE e.farm_id=$1 AND e.status='open'
       ORDER BY e.triggered_at DESC LIMIT 20`,
      [farmId],
    );

    const [weather, modelStatus] = await Promise.all([
      this.weatherService.getWeather(farmId, config),
      this.aiClient.getModelStatus(),
    ]);

    const shedCards = sheds.map((s) => {
      const a = assessmentMap.get(s.id);
      return {
        shedId: s.id,
        shedName: s.name,
        riskLevel: a?.risk_level ?? 'Unknown',
        assessedAt: a?.assessed_at ?? null,
        broilerAgeDays: a?.broiler_age_days ?? null,
        breed: a?.breed ?? config.defaultBreed,
        temperatureC: a?.temperature_c ?? null,
        humidityRh: a?.humidity_rh ?? null,
        thi: a?.thi ?? null,
        ammoniaPpm: a?.ammonia_ppm ?? null,
        co2Ppm: a?.co2_ppm ?? null,
        targetTempMinC: a?.target_temp_min_c ?? null,
        targetTempMaxC: a?.target_temp_max_c ?? null,
        hysteresisApplied: a?.hysteresis_applied ?? false,
        explanation:
          a?.explanation ?? 'Run an assessment after sensor readings are available.',
        recommendations: a?.recommendations ?? [],
        dataQuality: a?.data_quality ?? { reliable: false },
        forecasts: (forecastMap.get(s.id) ?? []).sort(
          (x, y) => x.horizon_hours - y.horizon_hours,
        ),
      };
    });

    const counts = {
      High: shedCards.filter((c) => c.riskLevel === 'High').length,
      Medium: shedCards.filter((c) => c.riskLevel === 'Medium').length,
      Low: shedCards.filter((c) => c.riskLevel === 'Low').length,
      Unknown: shedCards.filter((c) => c.riskLevel === 'Unknown').length,
    };

    return {
      counts,
      sheds: shedCards,
      openEvents,
      weather,
      modelStatus,
      config,
    };
  }

  async shedDetail(farmId: string, shedId: string) {
    const [shed] = await this.db.query<{ id: string; name: string }[]>(
      'SELECT id, name FROM sheds WHERE farm_id=$1 AND id=$2',
      [farmId, shedId],
    );
    if (!shed) throw new NotFoundException('Shed not found.');

    const [latest] = await this.db.query(
      `SELECT * FROM shed_risk_assessments
       WHERE farm_id=$1 AND shed_id=$2 ORDER BY assessed_at DESC LIMIT 1`,
      [farmId, shedId],
    );
    const forecasts = await this.db.query(
      `SELECT DISTINCT ON (horizon_hours) *
       FROM temperature_forecasts
       WHERE farm_id=$1 AND shed_id=$2
       ORDER BY horizon_hours, predicted_at DESC`,
      [farmId, shedId],
    );
    return { shed, assessment: latest ?? null, forecasts };
  }

  async forecasts(farmId: string, filter: HeatStressFilterDto) {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 50;
    const from = filter.from ? this.parseIsoDate(filter.from) : null;
    const to = filter.to ? this.parseIsoDate(filter.to) : null;
    const args = [farmId, filter.shedId ?? null, from, to];
    const where = `f.farm_id=$1 AND ($2::uuid IS NULL OR f.shed_id=$2)
                   AND ($3::timestamptz IS NULL OR f.predicted_at >= $3)
                   AND ($4::timestamptz IS NULL OR f.predicted_at < $4)`;
    const [count] = await this.db.query<{ total: number }[]>(
      `SELECT count(*)::int AS total FROM temperature_forecasts f WHERE ${where}`,
      args,
    );
    const rows = await this.db.query(
      `SELECT f.*, s.name AS shed_name
       FROM temperature_forecasts f JOIN sheds s ON s.id = f.shed_id
       WHERE ${where}
       ORDER BY f.predicted_at DESC, f.horizon_hours ASC
       LIMIT $5 OFFSET $6`,
      [...args, limit, (page - 1) * limit],
    );
    const modelStatus = await this.aiClient.getModelStatus();
    return { rows, total: Number(count?.total ?? 0), page, limit, modelStatus };
  }

  async history(farmId: string, filter: HeatStressFilterDto) {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 50;
    const from = filter.from ? this.parseIsoDate(filter.from) : null;
    const to = filter.to ? this.parseIsoDate(filter.to) : null;
    const args = [
      farmId,
      filter.shedId ?? null,
      filter.riskLevel ?? null,
      from,
      to,
    ];
    const where = `a.farm_id=$1 AND ($2::uuid IS NULL OR a.shed_id=$2)
                   AND ($3::text IS NULL OR a.risk_level=$3)
                   AND ($4::timestamptz IS NULL OR a.assessed_at >= $4)
                   AND ($5::timestamptz IS NULL OR a.assessed_at < $5)`;
    const [count] = await this.db.query<{ total: number }[]>(
      `SELECT count(*)::int AS total FROM shed_risk_assessments a WHERE ${where}`,
      args,
    );
    const rows = await this.db.query(
      `SELECT a.*, s.name AS shed_name
       FROM shed_risk_assessments a JOIN sheds s ON s.id = a.shed_id
       WHERE ${where}
       ORDER BY a.assessed_at DESC, a.id
       LIMIT $6 OFFSET $7`,
      [...args, limit, (page - 1) * limit],
    );
    const events = await this.db.query(
      `SELECT e.*, s.name AS shed_name
       FROM risk_events e JOIN sheds s ON s.id = e.shed_id
       WHERE e.farm_id=$1 AND ($2::uuid IS NULL OR e.shed_id=$2)
       ORDER BY e.triggered_at DESC LIMIT 50`,
      [farmId, filter.shedId ?? null],
    );
    return { rows, events, total: Number(count?.total ?? 0), page, limit };
  }
}
