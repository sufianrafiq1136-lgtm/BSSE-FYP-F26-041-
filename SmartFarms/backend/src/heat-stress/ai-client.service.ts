import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface AiPredictPayload {
  tempNow: number;
  tempLag1h: number;
  tempLag2h: number;
  tempLag3h: number;
  humidityNow: number;
  ammoniaNow: number;
  outsideTempC: number;
  hourUtc: number;
}

export interface AiPredictionResponse {
  modelVersion: string;
  modelType: 'trained_ai';
  datasetProvenance: string;
  partnerFarmValidated: boolean;
  predictedAt: string;
  predictions: {
    horizonHours: 1 | 2 | 3;
    predictedTempC: number;
    baselineTempC: number;
  }[];
}

export interface AiModelStatus {
  available: boolean;
  serviceUrlConfigured: boolean;
  modelVersion: string | null;
  modelType: 'trained_ai' | 'persistence_baseline';
  partnerFarmValidated: boolean;
  horizons: number[];
  metadata: Record<string, unknown> | null;
  message: string;
}

@Injectable()
export class AiClientService {
  constructor(private readonly configService: ConfigService) {}

  private getBaseUrl(): string {
    return this.configService.get<string>(
      'AI_SERVICE_URL',
      'http://127.0.0.1:8001',
    );
  }

  async getModelStatus(): Promise<AiModelStatus> {
    const base = this.getBaseUrl();
    if (!base || base === 'disabled') {
      return {
        available: false,
        serviceUrlConfigured: false,
        modelVersion: null,
        modelType: 'persistence_baseline',
        partnerFarmValidated: false,
        horizons: [1, 2, 3],
        metadata: null,
        message:
          'AI inference service is disabled. Forecasts fall back to the clearly labeled persistence baseline.',
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch(`${base.replace(/\/$/, '')}/model/metadata`, {
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const meta = (await res.json()) as Record<string, unknown>;
      return {
        available: true,
        serviceUrlConfigured: true,
        modelVersion:
          typeof meta.modelVersion === 'string' ? meta.modelVersion : 'unknown',
        modelType: 'trained_ai',
        partnerFarmValidated: Boolean(meta.partnerFarmValidated),
        horizons: Array.isArray(meta.horizons)
          ? (meta.horizons as number[])
          : [1, 2, 3],
        metadata: meta,
        message:
          'AI inference service connected (historical S1_Dataset.csv model; partner-farm validation pending).',
      };
    } catch {
      return {
        available: false,
        serviceUrlConfigured: true,
        modelVersion: null,
        modelType: 'persistence_baseline',
        partnerFarmValidated: false,
        horizons: [1, 2, 3],
        metadata: null,
        message:
          'AI inference service is currently unavailable. Forecasts use the clearly labeled persistence baseline.',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async predict(payload: AiPredictPayload): Promise<AiPredictionResponse | null> {
    const base = this.getBaseUrl();
    if (!base || base === 'disabled') return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch(`${base.replace(/\/$/, '')}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      return (await res.json()) as AiPredictionResponse;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
