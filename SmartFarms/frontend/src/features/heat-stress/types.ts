export const heatStressTitles = {
  overview: "Heat-stress overview",
  shed: "Shed risk assessment",
  forecasts: "Environmental forecasts",
  ventilation: "Ventilation risk",
  history: "Risk history",
  settings: "Threshold settings",
} as const;

export type HeatStressView = keyof typeof heatStressTitles;
export type RiskLevel = "Low" | "Medium" | "High" | "Unknown";

export interface AdvisoryRecommendation {
  category: string;
  severity: "info" | "warning" | "critical";
  title: string;
  action: string;
  advisoryOnly: boolean;
}

export interface ForecastPoint {
  id?: string;
  shed_id: string;
  shed_name?: string;
  predicted_at: string;
  horizon_hours: number;
  target_time: string;
  current_temp_c: number;
  predicted_temp_c: number;
  baseline_temp_c: number;
  predicted_breach: boolean;
  target_temp_max_c: number;
  model_version: string;
  model_type: "trained_ai" | "persistence_baseline";
  weather_source: string;
}

export interface ShedRiskCard {
  shedId: string;
  shedName: string;
  riskLevel: RiskLevel;
  assessedAt: string | null;
  broilerAgeDays: number | null;
  breed: string;
  temperatureC: number | null;
  humidityRh: number | null;
  thi: number | null;
  ammoniaPpm: number | null;
  co2Ppm: number | null;
  targetTempMinC: number | null;
  targetTempMaxC: number | null;
  hysteresisApplied: boolean;
  explanation: string;
  recommendations: AdvisoryRecommendation[];
  dataQuality: Record<string, unknown>;
  forecasts: ForecastPoint[];
}

export interface WeatherStatus {
  available: boolean;
  source: "live" | "simulated" | "unavailable";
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

export interface AiModelStatus {
  available: boolean;
  serviceUrlConfigured: boolean;
  modelVersion: string | null;
  modelType: "trained_ai" | "persistence_baseline";
  partnerFarmValidated: boolean;
  horizons: number[];
  metadata: Record<string, unknown> | null;
  message: string;
}

export interface HeatStressConfig {
  defaultBreed: string;
  mediumTempExcessC: number;
  highTempExcessC: number;
  mediumThi: number;
  highThi: number;
  hysteresisTempC: number;
  hysteresisThi: number;
  ammoniaMediumPpm: number;
  ammoniaHighPpm: number;
  co2MediumPpm: number;
  co2HighPpm: number;
  humidityHighRh: number;
  staleTimeoutSeconds: number;
  locationName: string;
  latitude: number | null;
  longitude: number | null;
  weatherEnabled: boolean;
}

export interface HeatStressOverviewResponse {
  counts: Record<RiskLevel, number>;
  sheds: ShedRiskCard[];
  openEvents: {
    id: string;
    shed_name: string;
    event_type: string;
    severity: string;
    message: string;
    triggered_at: string;
  }[];
  weather: WeatherStatus;
  modelStatus: AiModelStatus;
  config: HeatStressConfig;
}

export interface HeatStressForecastsResponse {
  rows: ForecastPoint[];
  total: number;
  page: number;
  limit: number;
  modelStatus: AiModelStatus;
}

export interface HeatStressHistoryResponse {
  rows: {
    id: string;
    shed_name: string;
    assessed_at: string;
    broiler_age_days: number | null;
    breed: string;
    temperature_c: number | null;
    humidity_rh: number | null;
    thi: number | null;
    risk_level: RiskLevel;
    hysteresis_applied: boolean;
    explanation: string;
  }[];
  events: {
    id: string;
    shed_name: string;
    event_type: string;
    severity: string;
    status: string;
    message: string;
    triggered_at: string;
  }[];
  total: number;
  page: number;
  limit: number;
}

export function riskBadgeClass(level: string): string {
  switch (level) {
    case "High":
      return "bg-[#fef2f2] text-[#991b1b]";
    case "Medium":
      return "bg-[#fef3c7] text-[#92400e]";
    case "Low":
      return "bg-[#e5f2e8] text-[#24684d]";
    default:
      return "bg-[#f1f5f9] text-[#475569]";
  }
}

export function fmtNum(v: number | null | undefined, digits = 1): string {
  return v == null
    ? "—"
    : v.toLocaleString(undefined, { maximumFractionDigits: digits });
}

export function fmtTime(v: string | null | undefined): string {
  return v ? new Date(v).toLocaleString() : "Not assessed yet";
}
