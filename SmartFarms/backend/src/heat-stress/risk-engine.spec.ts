import {
  assessEnvironmentalRisk,
  computeBroilerThi,
  DEFAULT_HEAT_STRESS_CONFIG,
  getBroilerTargetRange,
} from './risk-engine';

describe('poultry heat-stress risk engine', () => {
  it('computes broiler-specific THI (Tao & Xin 2003) and age-specific target ranges', () => {
    const thi = computeBroilerThi(32, 70);
    expect(thi).toBeGreaterThan(30);
    expect(thi).toBeLessThan(33);

    expect(getBroilerTargetRange(2, 'Cobb500')).toMatchObject({
      minC: 32,
      maxC: 34,
    });
    expect(getBroilerTargetRange(32, 'Cobb500')).toMatchObject({
      minC: 19,
      maxC: 22,
    });
  });

  it('returns Unknown when temperature telemetry is missing, stale, or faulty', () => {
    const missing = assessEnvironmentalRisk(
      {
        temperatureC: null,
        temperatureFresh: false,
        temperatureFaulty: false,
        humidityRh: 60,
        humidityFresh: true,
        ammoniaPpm: 5,
        co2Ppm: 900,
        broilerAgeDays: 25,
        breed: 'Cobb500',
        previousRiskLevel: 'Low',
      },
      DEFAULT_HEAT_STRESS_CONFIG,
    );
    expect(missing.riskLevel).toBe('Unknown');
    expect(missing.dataQuality.reliable).toBe(false);

    const stale = assessEnvironmentalRisk(
      {
        temperatureC: 35,
        temperatureFresh: false,
        temperatureFaulty: false,
        humidityRh: 70,
        humidityFresh: true,
        ammoniaPpm: 5,
        co2Ppm: 900,
        broilerAgeDays: 25,
        breed: 'Cobb500',
        previousRiskLevel: 'High',
      },
      DEFAULT_HEAT_STRESS_CONFIG,
    );
    expect(stale.riskLevel).toBe('Unknown');

    const faulty = assessEnvironmentalRisk(
      {
        temperatureC: 35,
        temperatureFresh: true,
        temperatureFaulty: true,
        humidityRh: 70,
        humidityFresh: true,
        ammoniaPpm: 5,
        co2Ppm: 900,
        broilerAgeDays: 25,
        breed: 'Cobb500',
        previousRiskLevel: 'Low',
      },
      DEFAULT_HEAT_STRESS_CONFIG,
    );
    expect(faulty.riskLevel).toBe('Unknown');
  });

  it('classifies Low, Medium, High and applies hysteresis band on downgrade', () => {
    // 32-day finisher target max = 22 C; Medium >= 24 C, High >= 26 C, hysteresis = 0.5 C
    const low = assessEnvironmentalRisk(
      {
        temperatureC: 21.5,
        temperatureFresh: true,
        temperatureFaulty: false,
        humidityRh: 60,
        humidityFresh: true,
        ammoniaPpm: 6,
        co2Ppm: 900,
        broilerAgeDays: 32,
        breed: 'Cobb500',
        previousRiskLevel: null,
      },
      DEFAULT_HEAT_STRESS_CONFIG,
    );
    expect(low.riskLevel).toBe('Low');

    const high = assessEnvironmentalRisk(
      {
        temperatureC: 26.5,
        temperatureFresh: true,
        temperatureFaulty: false,
        humidityRh: 65,
        humidityFresh: true,
        ammoniaPpm: 8,
        co2Ppm: 1200,
        broilerAgeDays: 32,
        breed: 'Cobb500',
        previousRiskLevel: 'Low',
      },
      DEFAULT_HEAT_STRESS_CONFIG,
    );
    expect(high.riskLevel).toBe('High');
    expect(high.recommendations.every((r) => r.advisoryOnly)).toBe(true);

    // Slight dip to 25.7 C (within 0.5 C hysteresis below 26.0 C) stays High
    const held = assessEnvironmentalRisk(
      {
        temperatureC: 25.7,
        temperatureFresh: true,
        temperatureFaulty: false,
        humidityRh: 60,
        humidityFresh: true,
        ammoniaPpm: 8,
        co2Ppm: 1200,
        broilerAgeDays: 32,
        breed: 'Cobb500',
        previousRiskLevel: 'High',
      },
      DEFAULT_HEAT_STRESS_CONFIG,
    );
    expect(held.riskLevel).toBe('High');
    expect(held.hysteresisApplied).toBe(true);

    // Cooling to 25.0 C clears hysteresis band and drops to Medium
    const cooled = assessEnvironmentalRisk(
      {
        temperatureC: 25.0,
        temperatureFresh: true,
        temperatureFaulty: false,
        humidityRh: 60,
        humidityFresh: true,
        ammoniaPpm: 8,
        co2Ppm: 1200,
        broilerAgeDays: 32,
        breed: 'Cobb500',
        previousRiskLevel: 'High',
      },
      DEFAULT_HEAT_STRESS_CONFIG,
    );
    expect(cooled.riskLevel).toBe('Medium');
    expect(cooled.hysteresisApplied).toBe(false);
  });

  it('flags ammonia, CO2, humidity, and minimum ventilation advisory recommendations', () => {
    const gas = assessEnvironmentalRisk(
      {
        temperatureC: 21.0,
        temperatureFresh: true,
        temperatureFaulty: false,
        humidityRh: 82,
        humidityFresh: true,
        ammoniaPpm: 28,
        co2Ppm: 3200,
        broilerAgeDays: 30,
        breed: 'Cobb500',
        previousRiskLevel: null,
      },
      DEFAULT_HEAT_STRESS_CONFIG,
    );
    expect(gas.riskLevel).toBe('High');
    const categories = gas.recommendations.map((r) => r.category);
    expect(categories).toEqual(
      expect.arrayContaining(['humidity', 'ammonia', 'co2']),
    );
  });
});
