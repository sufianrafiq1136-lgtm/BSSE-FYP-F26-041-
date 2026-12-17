import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type { HeatStressConfig } from './risk-engine';
import { SimulatedWeatherDto } from './heat-stress.dto';

export interface WeatherStatus {
  available: boolean;
  source: 'live' | 'simulated' | 'unavailable';
  stale: boolean;
  observedAt: string | null;
  outsideTempC: number | null;
  outsideHumidity: number | null;
  forecast1hTempC: number | null;
  forecast2hTempC: number | null;
  forecast3hTempC: number | null;
  locationName: string;
  note: string;
}

const WEATHER_STALE_MS = 2 * 3600 * 1000;

@Injectable()
export class WeatherService {
  constructor(
    private readonly db: DataSource,
    private readonly configService: ConfigService,
  ) {}

  async recordSimulated(farmId: string, dto: SimulatedWeatherDto) {
    const [row] = await this.db.query(
      `INSERT INTO weather_observations(
         farm_id, observed_at, outside_temp_c, outside_humidity,
         forecast_1h_temp_c, forecast_2h_temp_c, forecast_3h_temp_c, source
       ) VALUES($1, now(), $2, $3, $4, $5, $6, 'simulated')
       RETURNING *`,
      [
        farmId,
        dto.outsideTempC,
        dto.outsideHumidity ?? null,
        dto.forecast1hTempC ?? dto.outsideTempC,
        dto.forecast2hTempC ?? dto.outsideTempC,
        dto.forecast3hTempC ?? dto.outsideTempC,
      ],
    );
    return row;
  }

  async getWeather(
    farmId: string,
    config: HeatStressConfig,
  ): Promise<WeatherStatus> {
    if (
      config.weatherEnabled &&
      config.latitude !== null &&
      config.longitude !== null
    ) {
      await this.tryRefreshLiveWeather(farmId, config.latitude, config.longitude);
    }

    const [latest] = await this.db.query<
      {
        observed_at: Date;
        outside_temp_c: number;
        outside_humidity: number | null;
        forecast_1h_temp_c: number | null;
        forecast_2h_temp_c: number | null;
        forecast_3h_temp_c: number | null;
        source: 'live' | 'simulated';
      }[]
    >(
      `SELECT observed_at, outside_temp_c, outside_humidity,
              forecast_1h_temp_c, forecast_2h_temp_c, forecast_3h_temp_c, source
       FROM weather_observations WHERE farm_id=$1
       ORDER BY observed_at DESC LIMIT 1`,
      [farmId],
    );

    if (!latest) {
      return {
        available: false,
        source: 'unavailable',
        stale: true,
        observedAt: null,
        outsideTempC: null,
        outsideHumidity: null,
        forecast1hTempC: null,
        forecast2hTempC: null,
        forecast3hTempC: null,
        locationName: config.locationName,
        note: config.weatherEnabled
          ? 'Live weather service is currently unreachable; forecasts use shed telemetry only.'
          : 'Outside weather integration is disabled or not configured.',
      };
    }

    const ageMs = Date.now() - new Date(latest.observed_at).getTime();
    const stale = ageMs > WEATHER_STALE_MS;

    return {
      available: true,
      source: latest.source,
      stale,
      observedAt: new Date(latest.observed_at).toISOString(),
      outsideTempC: Number(latest.outside_temp_c),
      outsideHumidity:
        latest.outside_humidity != null ? Number(latest.outside_humidity) : null,
      forecast1hTempC:
        latest.forecast_1h_temp_c != null
          ? Number(latest.forecast_1h_temp_c)
          : null,
      forecast2hTempC:
        latest.forecast_2h_temp_c != null
          ? Number(latest.forecast_2h_temp_c)
          : null,
      forecast3hTempC:
        latest.forecast_3h_temp_c != null
          ? Number(latest.forecast_3h_temp_c)
          : null,
      locationName: config.locationName,
      note:
        latest.source === 'simulated'
          ? 'Simulated weather input for testing.'
          : stale
            ? 'Cached weather observation is stale (>2 hours old).'
            : 'Live outside weather observation.',
    };
  }

  private async tryRefreshLiveWeather(
    farmId: string,
    lat: number,
    lon: number,
  ): Promise<void> {
    const baseUrl = this.configService.get<string>(
      'WEATHER_API_URL',
      'https://api.open-meteo.com/v1/forecast',
    );
    if (!baseUrl || baseUrl === 'disabled') return;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    try {
      const url = `${baseUrl}?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,relative_humidity_2m&hourly=temperature_2m&forecast_hours=4`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return;
      const body = (await res.json()) as {
        current?: { temperature_2m?: number; relative_humidity_2m?: number };
        hourly?: { temperature_2m?: number[] };
      };
      const curTemp = body.current?.temperature_2m;
      if (typeof curTemp !== 'number' || !Number.isFinite(curTemp)) return;
      const hourly = body.hourly?.temperature_2m ?? [];
      await this.db.query(
        `INSERT INTO weather_observations(
           farm_id, observed_at, outside_temp_c, outside_humidity,
           forecast_1h_temp_c, forecast_2h_temp_c, forecast_3h_temp_c, source
         ) VALUES($1, now(), $2, $3, $4, $5, $6, 'live')`,
        [
          farmId,
          curTemp,
          typeof body.current?.relative_humidity_2m === 'number'
            ? body.current.relative_humidity_2m
            : null,
          typeof hourly[1] === 'number' ? hourly[1] : curTemp,
          typeof hourly[2] === 'number' ? hourly[2] : curTemp,
          typeof hourly[3] === 'number' ? hourly[3] : curTemp,
        ],
      );
    } catch {
      // Graceful degradation: weather service unreachable
    } finally {
      clearTimeout(timeout);
    }
  }
}
