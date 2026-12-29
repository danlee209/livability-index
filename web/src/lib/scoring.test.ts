import { describe, expect, it } from 'vitest';
import {
  ALL_PILLARS,
  DEFAULT_SLIDERS,
  calculateMonthlyCost,
  computeParetoFrontierIds,
  evaluateUniverse,
  fitOlsLogCost,
  normalizeWeights,
  weightedGeometricMean,
  type CityRecord,
  type PillarKey,
} from './scoring';

function makeMockCity(
  id: string,
  scores: Partial<Record<PillarKey, number>>,
  homeValue: number,
  propTax = 0.015,
  inc150 = 0.04,
  inc300 = 0.055,
  inc500 = 0.07
): CityRecord {
  const fullScores = {} as Record<PillarKey, number>;
  for (const k of ALL_PILLARS) {
    fullScores[k] = scores[k] ?? 70;
  }
  return {
    city_id: id,
    name: id,
    state: 'NJ',
    archetype: 'rail_suburb',
    fips_place: '0000000',
    fips_county: '00000',
    lat: 40,
    lon: -74,
    nearest_hub_airport: 'EWR',
    anchor_metro: 'Test Metro',
    scores: fullScores,
    cost_inputs: {
      median_home_value: homeValue,
      property_tax_rate: propTax,
      income_tax_eff_150k: inc150,
      income_tax_eff_300k: inc300,
      income_tax_eff_500k: inc500,
      local_income_tax_addon: 0,
      home_price_spread_ratio: 2.0,
      home_value_source: 'test',
    },
    metrics: {
      high_wage_jobs_45m: 500000,
      avg_annual_pay_regional: 85000,
      industry_diversification: 0.85,
      wage_emp_growth_5yr_pct: 15,
      nonstop_destinations_45m: 120,
      flight_route_frequency_45m: 400,
      airports_in_45m: ['EWR'],
      daily_rail_departures: 60,
      school_value_add_seda: 0.8,
      violent_crime_per_100k: 150,
      property_crime_per_100k: 1200,
      park_access_score: 80,
      pleasant_days_per_year: 140,
      extreme_heat_days_per_year: 5,
      median_us_aqi: 35,
      unhealthy_aqi_pct: 0.2,
      fema_risk_score: 50,
      fema_risk_rating: 'Moderate',
    },
    vibe_dossier: {
      osm_independent_ratio: 0.75,
      poi_density_1mi: 140,
      culinary_acclaim_per_100k: 8,
      intersection_density_sqmi: 190,
      home_price_spread_ratio: 2.0,
      vibe_source: 'test',
    },
    elo_matchups: [],
  };
}

describe('scoring engine', () => {
  it('normalizes 1-10 slider weights to sum to 1.0 with exact 50/50 default split', () => {
    const w = normalizeWeights(DEFAULT_SLIDERS);
    const total = ALL_PILLARS.reduce((acc, k) => acc + w[k], 0);
    expect(total).toBeCloseTo(1.0, 10);
    const hardSum =
      w.economic_gravity + w.connectivity + w.family_raising + w.civic_floor + w.climate_risk;
    const vibeSum =
      w.streetscape +
      w.culinary_craft +
      w.ambient_energy +
      w.groundedness +
      w.nature_integration +
      w.beach_access;
    expect(hardSum).toBeCloseTo(0.5, 10);
    expect(vibeSum).toBeCloseTo(0.5, 10);
  });

  it('computes weighted geometric mean with floor=1.0 and penalizes lopsided cities', () => {
    const equalWeights = normalizeWeights({
      economic_gravity: 5,
      connectivity: 5,
      family_raising: 5,
      civic_floor: 5,
      climate_risk: 5,
      streetscape: 5,
      culinary_craft: 5,
      ambient_energy: 5,
      groundedness: 5,
      nature_integration: 5,
      beach_access: 5,
    });

    const balanced = makeMockCity('balanced', {
      economic_gravity: 70,
      connectivity: 70,
      family_raising: 70,
      civic_floor: 70,
      climate_risk: 70,
      streetscape: 70,
      culinary_craft: 70,
      ambient_energy: 70,
      groundedness: 70,
      nature_integration: 70,
      beach_access: 70,
    }, 500000);

    // Same arithmetic mean (70), but lopsided (95s and 20s)
    const lopsided = makeMockCity('lopsided', {
      economic_gravity: 95,
      connectivity: 95,
      family_raising: 95,
      civic_floor: 95,
      climate_risk: 95,
      streetscape: 95,
      culinary_craft: 95,
      ambient_energy: 20,
      groundedness: 20,
      nature_integration: 20,
      beach_access: 20,
    }, 500000);

    const qBal = weightedGeometricMean(balanced.scores, equalWeights);
    const qLop = weightedGeometricMean(lopsided.scores, equalWeights);
    expect(qBal).toBeCloseTo(70, 6);
    expect(qLop).toBeLessThan(qBal - 10);

    // Floor protection: 0 score must not collapse product to 0
    const withZero = makeMockCity('zero', { economic_gravity: 0 }, 500000);
    const qZero = weightedGeometricMean(withZero.scores, equalWeights);
    expect(qZero).toBeGreaterThan(1);
  });

  it('calculates all-in monthly cost dynamically across income tiers', () => {
    const city = makeMockCity('nj', {}, 1_000_000, 0.024, 0.038, 0.054, 0.066);
    const c150 = calculateMonthlyCost(city.cost_inputs, 150000, 0.065);
    const c300 = calculateMonthlyCost(city.cost_inputs, 300000, 0.065);
    const c500 = calculateMonthlyCost(city.cost_inputs, 500000, 0.065);

    // 800k mortgage @ 6.5% 30yr = ~$5,057/mo; prop tax = $2,000/mo
    expect(c150.monthlyMortgage).toBeCloseTo(5057, -1);
    expect(c150.monthlyPropertyTax).toBe(2000);
    expect(c150.monthlyIncomeTax).toBe(Math.round((150000 * 0.038) / 12));
    expect(c300.monthlyIncomeTax).toBe(Math.round((300000 * 0.054) / 12));
    expect(c500.monthlyIncomeTax).toBe(Math.round((500000 * 0.066) / 12));
    expect(c500.monthlyTotal).toBeGreaterThan(c300.monthlyTotal);
    expect(c300.monthlyTotal).toBeGreaterThan(c150.monthlyTotal);
  });

  it('fits exact OLS regression on ln(cost) and computes zero-mean Value Alpha residuals', () => {
    // Perfect logarithmic relationship Q = 10 + 8 * ln(C)
    const pts = [2000, 4000, 6000, 9000].map((c) => ({
      cost: c,
      quality: 10 + 8 * Math.log(c),
    }));
    const reg = fitOlsLogCost(pts);
    expect(reg.intercept).toBeCloseTo(10, 5);
    expect(reg.slope).toBeCloseTo(8, 5);
    expect(reg.rSquared).toBeCloseTo(1.0, 5);
  });

  it('identifies the exact non-dominated upper-left Pareto Efficiency Frontier', () => {
    const items = [
      { city_id: 'cheap-good', cost: 2500, quality: 72 },     // Pareto
      { city_id: 'dominated', cost: 3500, quality: 70 },      // Dominated by cheap-good
      { city_id: 'mid-great', cost: 4200, quality: 82 },      // Pareto
      { city_id: 'expensive-meh', cost: 7000, quality: 79 },  // Dominated by mid-great
      { city_id: 'pricey-top', cost: 8500, quality: 91 },     // Pareto
    ];
    const frontier = computeParetoFrontierIds(items);
    expect(Array.from(frontier).sort()).toEqual(['cheap-good', 'mid-great', 'pricey-top']);
  });

  it('evaluates a universe with consistent ranks, Value Alpha sum ~0, and sorted Pareto hull', () => {
    const cities = [
      makeMockCity('a', { streetscape: 90, economic_gravity: 85 }, 900000),
      makeMockCity('b', { streetscape: 82, economic_gravity: 78 }, 450000),
      makeMockCity('c', { streetscape: 50, economic_gravity: 55 }, 650000),
      makeMockCity('d', { streetscape: 65, economic_gravity: 65 }, 300000),
    ];
    const res = evaluateUniverse(cities, DEFAULT_SLIDERS, 300000, 0.065);
    expect(res.cities.map((c) => c.rank)).toEqual([1, 2, 3, 4]);
    const alphaSum = res.cities.reduce((acc, c) => acc + c.valueAlpha, 0);
    expect(Math.abs(alphaSum)).toBeLessThan(0.1);
    // Pareto frontier must be monotonically increasing in both cost and quality
    for (let i = 1; i < res.paretoFrontier.length; i++) {
      expect(res.paretoFrontier[i].cost.monthlyTotal).toBeGreaterThanOrEqual(
        res.paretoFrontier[i - 1].cost.monthlyTotal
      );
      expect(res.paretoFrontier[i].quality).toBeGreaterThan(
        res.paretoFrontier[i - 1].quality
      );
    }
  });
});
