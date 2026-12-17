export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Unknown';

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

export const DEFAULT_HEAT_STRESS_CONFIG: Readonly<HeatStressConfig> = {
  defaultBreed: 'Cobb500',
  mediumTempExcessC: 2.0,
  highTempExcessC: 4.0,
  mediumThi: 26.0,
  highThi: 29.0,
  hysteresisTempC: 0.5,
  hysteresisThi: 0.5,
  ammoniaMediumPpm: 15.0,
  ammoniaHighPpm: 25.0,
  co2MediumPpm: 2500.0,
  co2HighPpm: 3000.0,
  humidityHighRh: 75.0,
  staleTimeoutSeconds: 600,
  locationName: '',
  latitude: null,
  longitude: null,
  weatherEnabled: false,
};

/**
 * Stull (2011) psychrometric wet-bulb approximation (valid for RH 5-99%, T -20 to 50 C).
 */
export function computeWetBulbC(tempC: number, rhPercent: number): number {
  const rh = Math.max(5, Math.min(99, rhPercent));
  const tw =
    tempC * Math.atan(0.151977 * Math.sqrt(rh + 8.313659)) +
    Math.atan(tempC + rh) -
    Math.atan(rh - 1.676331) +
    0.00391838 * Math.pow(rh, 1.5) * Math.atan(0.023101 * rh) -
    4.686035;
  return Number(tw.toFixed(2));
}

/**
 * Broiler-specific Temperature-Humidity Index (Tao & Xin, 2003):
 * THI_broiler = 0.85 * T_drybulb + 0.15 * T_wetbulb.
 */
export function computeBroilerThi(tempC: number, rhPercent: number): number {
  const tw = computeWetBulbC(tempC, rhPercent);
  return Number((0.85 * tempC + 0.15 * tw).toFixed(2));
}

/**
 * Age- and breed-specific broiler shed temperature target ranges (Cobb500 / Ross308 management guides).
 * Returns [minC, maxC]. When age is unknown, uses conservative finisher target (20-23 C).
 */
export function getBroilerTargetRange(
  ageDays: number | null,
  breed: string,
): { minC: number; maxC: number; targetRhMin: number; targetRhMax: number } {
  const normalizedBreed = breed.trim().toLowerCase();
  const breedOffset = normalizedBreed.includes('ross') ? 0.0 : 0.0;

  let minC = 20.0;
  let maxC = 23.0;
  if (ageDays !== null && ageDays >= 0) {
    if (ageDays <= 3) {
      minC = 32.0;
      maxC = 34.0;
    } else if (ageDays <= 7) {
      minC = 30.0;
      maxC = 32.0;
    } else if (ageDays <= 14) {
      minC = 27.0;
      maxC = 30.0;
    } else if (ageDays <= 21) {
      minC = 24.0;
      maxC = 27.0;
    } else if (ageDays <= 28) {
      minC = 21.0;
      maxC = 24.0;
    } else {
      minC = 19.0;
      maxC = 22.0;
    }
  }

  return {
    minC: Number((minC + breedOffset).toFixed(1)),
    maxC: Number((maxC + breedOffset).toFixed(1)),
    targetRhMin: 50,
    targetRhMax: 70,
  };
}

export interface EnvironmentalInputs {
  temperatureC: number | null;
  temperatureFresh: boolean;
  temperatureFaulty: boolean;
  humidityRh: number | null;
  humidityFresh: boolean;
  ammoniaPpm: number | null;
  co2Ppm: number | null;
  broilerAgeDays: number | null;
  breed: string;
  previousRiskLevel: RiskLevel | null;
}

export interface AdvisoryRecommendation {
  category:
    | 'heat_stress'
    | 'minimum_ventilation'
    | 'humidity'
    | 'ammonia'
    | 'co2'
    | 'sensor_inspection';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  action: string;
  advisoryOnly: true;
}

export interface RiskAssessmentResult {
  riskLevel: RiskLevel;
  hysteresisApplied: boolean;
  thi: number | null;
  targetTempMinC: number;
  targetTempMaxC: number;
  explanation: string;
  recommendations: AdvisoryRecommendation[];
  dataQuality: {
    temperatureAvailable: boolean;
    temperatureFresh: boolean;
    temperatureFaulty: boolean;
    humidityAvailable: boolean;
    humidityFresh: boolean;
    ammoniaAvailable: boolean;
    co2Available: boolean;
    reliable: boolean;
  };
}

export function assessEnvironmentalRisk(
  input: EnvironmentalInputs,
  config: HeatStressConfig,
): RiskAssessmentResult {
  const target = getBroilerTargetRange(input.broilerAgeDays, input.breed);
  const recommendations: AdvisoryRecommendation[] = [];

  const tempReliable =
    input.temperatureC !== null &&
    input.temperatureFresh &&
    !input.temperatureFaulty;
  const humReliable = input.humidityRh !== null && input.humidityFresh;

  const dataQuality = {
    temperatureAvailable: input.temperatureC !== null,
    temperatureFresh: input.temperatureFresh,
    temperatureFaulty: input.temperatureFaulty,
    humidityAvailable: input.humidityRh !== null,
    humidityFresh: input.humidityFresh,
    ammoniaAvailable: input.ammoniaPpm !== null,
    co2Available: input.co2Ppm !== null,
    reliable: tempReliable,
  };

  if (!tempReliable) {
    recommendations.push({
      category: 'sensor_inspection',
      severity: 'warning',
      title: 'Temperature telemetry unavailable or stale',
      action:
        'Inspect the shed temperature sensor, power supply, and controller connection. Risk cannot be reliably classified until fresh measurements arrive.',
      advisoryOnly: true,
    });
    return {
      riskLevel: 'Unknown',
      hysteresisApplied: false,
      thi: null,
      targetTempMinC: target.minC,
      targetTempMaxC: target.maxC,
      explanation:
        'Risk level is Unknown because reliable, fresh temperature measurements are not available.',
      recommendations,
      dataQuality,
    };
  }

  const temp = input.temperatureC!;
  const thi = humReliable ? computeBroilerThi(temp, input.humidityRh!) : null;

  // Age-adjusted THI threshold: young brooding chicks tolerate warmer dry-bulb temps,
  // so THI thresholds apply strictly once birds are past brooding (>14 days) or when age is unknown.
  const applyThiThreshold =
    thi !== null && (input.broilerAgeDays === null || input.broilerAgeDays > 14);

  const excessC = temp - target.maxC;
  const reasons: string[] = [];

  const prev = input.previousRiskLevel;
  const hystT = config.hysteresisTempC;
  const hystThi = config.hysteresisThi;

  const isHighNow =
    excessC >= config.highTempExcessC ||
    (applyThiThreshold && thi! >= config.highThi) ||
    (input.ammoniaPpm !== null && input.ammoniaPpm >= config.ammoniaHighPpm) ||
    (input.co2Ppm !== null && input.co2Ppm >= config.co2HighPpm);

  const holdHigh =
    prev === 'High' &&
    (excessC >= config.highTempExcessC - hystT ||
      (applyThiThreshold && thi! >= config.highThi - hystThi));

  const isMediumNow =
    excessC >= config.mediumTempExcessC ||
    (applyThiThreshold && thi! >= config.mediumThi) ||
    (input.ammoniaPpm !== null && input.ammoniaPpm >= config.ammoniaMediumPpm) ||
    (input.co2Ppm !== null && input.co2Ppm >= config.co2MediumPpm) ||
    (humReliable && input.humidityRh! > config.humidityHighRh) ||
    temp < target.minC - 2.0;

  const holdMedium =
    prev === 'Medium' &&
    (excessC >= config.mediumTempExcessC - hystT ||
      (applyThiThreshold && thi! >= config.mediumThi - hystThi));

  let riskLevel: RiskLevel = 'Low';
  let hysteresisApplied = false;

  if (isHighNow) {
    riskLevel = 'High';
  } else if (holdHigh) {
    riskLevel = 'High';
    hysteresisApplied = true;
    reasons.push('Holding High risk within hysteresis band until conditions cool clearly');
  } else if (isMediumNow) {
    riskLevel = 'Medium';
  } else if (holdMedium) {
    riskLevel = 'Medium';
    hysteresisApplied = true;
    reasons.push('Holding Medium risk within hysteresis band');
  }

  if (excessC >= config.highTempExcessC) {
    reasons.push(
      `Temperature (${temp.toFixed(1)}°C) is ${excessC.toFixed(1)}°C above the ${target.maxC}°C target`,
    );
    recommendations.push({
      category: 'heat_stress',
      severity: 'critical',
      title: 'High heat-stress risk',
      action:
        'Advisory: inspect tunnel exhaust fans, cooling pad water flow, and drinker availability immediately. Avoid disturbing birds or feeding during peak heat.',
      advisoryOnly: true,
    });
  } else if (excessC >= config.mediumTempExcessC) {
    reasons.push(
      `Temperature (${temp.toFixed(1)}°C) is ${excessC.toFixed(1)}°C above the ${target.maxC}°C target`,
    );
    recommendations.push({
      category: 'heat_stress',
      severity: 'warning',
      title: 'Elevated shed temperature',
      action:
        'Advisory: verify ventilation airflow, check air inlets, and prepare cooling pads if outdoor temperature is rising.',
      advisoryOnly: true,
    });
  } else if (temp < target.minC - 2.0) {
    reasons.push(
      `Temperature (${temp.toFixed(1)}°C) is below minimum target (${target.minC}°C)`,
    );
    recommendations.push({
      category: 'minimum_ventilation',
      severity: 'warning',
      title: 'Cold stress / minimum ventilation check',
      action:
        'Advisory: inspect brooder heaters and side curtains for drafts while maintaining minimum fresh-air exchange.',
      advisoryOnly: true,
    });
  }

  if (applyThiThreshold && thi! >= config.highThi) {
    reasons.push(`Broiler THI (${thi}) reached high threshold (${config.highThi})`);
  } else if (applyThiThreshold && thi! >= config.mediumThi) {
    reasons.push(`Broiler THI (${thi}) reached medium threshold (${config.mediumThi})`);
  }

  if (humReliable && input.humidityRh! > config.humidityHighRh) {
    reasons.push(
      `Relative humidity (${input.humidityRh!.toFixed(1)}%) exceeds ${config.humidityHighRh}%`,
    );
    recommendations.push({
      category: 'humidity',
      severity: 'warning',
      title: 'Excess shed humidity',
      action:
        'Advisory: check nipple drinkers for leaks, inspect litter moisture, and verify minimum ventilation exchange.',
      advisoryOnly: true,
    });
  }

  if (input.ammoniaPpm !== null && input.ammoniaPpm >= config.ammoniaHighPpm) {
    reasons.push(`Ammonia (${input.ammoniaPpm.toFixed(1)} ppm) exceeds ${config.ammoniaHighPpm} ppm`);
    recommendations.push({
      category: 'ammonia',
      severity: 'critical',
      title: 'High ammonia concentration',
      action:
        'Advisory: increase ventilation inspection priority and check wet litter zones near drinkers.',
      advisoryOnly: true,
    });
  } else if (input.ammoniaPpm !== null && input.ammoniaPpm >= config.ammoniaMediumPpm) {
    reasons.push(`Ammonia (${input.ammoniaPpm.toFixed(1)} ppm) above ${config.ammoniaMediumPpm} ppm`);
    recommendations.push({
      category: 'ammonia',
      severity: 'warning',
      title: 'Elevated ammonia level',
      action: 'Advisory: inspect litter dryness and verify exhaust airflow.',
      advisoryOnly: true,
    });
  }

  if (input.co2Ppm !== null && input.co2Ppm >= config.co2HighPpm) {
    reasons.push(`CO₂ (${input.co2Ppm.toFixed(0)} ppm) exceeds ${config.co2HighPpm} ppm`);
    recommendations.push({
      category: 'co2',
      severity: 'critical',
      title: 'High CO₂ / insufficient ventilation',
      action:
        'Advisory: inspect minimum ventilation timers, air inlets, and heater combustion venting.',
      advisoryOnly: true,
    });
  } else if (input.co2Ppm !== null && input.co2Ppm >= config.co2MediumPpm) {
    reasons.push(`CO₂ (${input.co2Ppm.toFixed(0)} ppm) above ${config.co2MediumPpm} ppm`);
    recommendations.push({
      category: 'co2',
      severity: 'warning',
      title: 'Elevated CO₂ level',
      action: 'Advisory: check minimum ventilation air exchange.',
      advisoryOnly: true,
    });
  }

  if (!recommendations.length) {
    recommendations.push({
      category: 'minimum_ventilation',
      severity: 'info',
      title: 'Conditions within target range',
      action:
        'Advisory: continue routine shed inspections and monitor upcoming 1–3 hour forecasts.',
      advisoryOnly: true,
    });
  }

  const explanation = reasons.length
    ? reasons.join('; ') + '.'
    : `Temperature (${temp.toFixed(1)}°C) is within the ${target.minC}–${target.maxC}°C target range for ${input.breed}.`;

  return {
    riskLevel,
    hysteresisApplied,
    thi,
    targetTempMinC: target.minC,
    targetTempMaxC: target.maxC,
    explanation,
    recommendations,
    dataQuality,
  };
}
