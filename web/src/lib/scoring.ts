export type Archetype = 'major_metro_core' | 'rail_suburb' | 'mid_sized_city' | 'lifestyle_uni';

export const ALL_ARCHETYPES: Archetype[] = [
  'major_metro_core',
  'rail_suburb',
  'mid_sized_city',
  'lifestyle_uni',
];

export type PillarKey =
  | 'economic_gravity'
  | 'connectivity'
  | 'family_raising'
  | 'civic_floor'
  | 'climate_risk'
  | 'streetscape'
  | 'culinary_craft'
  | 'ambient_energy'
  | 'groundedness'
  | 'nature_integration'
  | 'beach_access';

export type IncomeTier = 150000 | 300000 | 500000;

export interface PillarMeta {
  key: PillarKey;
  label: string;
  shortLabel: string;
  group: 'hard' | 'vibe';
  defaultWeight: number;
  defaultSlider: number;
}

export interface EloMatchup {
  pillar: PillarKey;
  opponent_id: string;
  opponent_name: string;
  outcome: 'WIN' | 'LOSS' | 'TIE';
  reason: string;
  source: string;
}

export interface CityPhoto {
  url: string;
  thumb_url: string;
  width?: number;
  height?: number;
  caption: string;
  attribution: string;
  license: string;
  source_url: string;
}

export interface CityRecord {
  city_id: string;
  name: string;
  state: string;
  archetype: Archetype;
  fips_place: string;
  fips_county: string;
  lat: number;
  lon: number;
  nearest_hub_airport: string;
  anchor_metro: string;
  photo?: CityPhoto;
  scores: Record<PillarKey, number>;
  cost_inputs: {
    median_home_value: number;
    property_tax_rate: number;
    income_tax_eff_150k: number;
    income_tax_eff_300k: number;
    income_tax_eff_500k: number;
    local_income_tax_addon: number;
    home_price_spread_ratio: number;
    home_value_source: string;
  };
  metrics: {
    high_wage_jobs_45m: number;
    avg_annual_pay_regional: number;
    industry_diversification: number;
    wage_emp_growth_5yr_pct: number;
    nonstop_destinations_45m: number;
    flight_route_frequency_45m: number;
    airports_in_45m: string[];
    daily_rail_departures: number;
    school_value_add_seda: number;
    violent_crime_per_100k: number;
    property_crime_per_100k: number;
    park_access_score: number;
    pleasant_days_per_year: number;
    extreme_heat_days_per_year: number;
    median_us_aqi: number;
    unhealthy_aqi_pct: number;
    fema_risk_score: number;
    fema_risk_rating: string;
  };
  vibe_dossier: {
    osm_independent_ratio: number;
    poi_density_1mi: number;
    culinary_acclaim_per_100k: number;
    intersection_density_sqmi: number;
    home_price_spread_ratio: number;
    vibe_source: string;
  };
  elo_matchups: EloMatchup[];
}

export interface CitiesDataset {
  metadata: {
    generated_at_utc: string;
    universe_size: number;
    vibe_mode: string;
    default_mortgage_rate: number;
    default_down_payment_pct: number;
    pillars: PillarMeta[];
    data_sources: Record<string, unknown>;
  };
  cities: CityRecord[];
}

export type WeightSliders = Record<PillarKey, number>;

export interface CostBreakdown {
  monthlyMortgage: number;
  monthlyPropertyTax: number;
  monthlyIncomeTax: number;
  monthlyTotal: number;
}

export interface ScoredCity extends CityRecord {
  rank: number;
  quality: number;
  hardScore: number;
  vibeScore: number;
  cost: CostBreakdown;
  predictedQuality: number;
  valueAlpha: number;
  isPareto: boolean;
  topPillar: PillarKey;
  bottomPillar: PillarKey;
}

export interface OlsRegression {
  intercept: number;
  slope: number;
  rSquared: number;
}

export interface EvaluationResult {
  cities: ScoredCity[];
  regression: OlsRegression;
  paretoFrontier: ScoredCity[];
  normalizedWeights: Record<PillarKey, number>;
  hardWeightShare: number;
  vibeWeightShare: number;
}

export const HARD_PILLARS: PillarKey[] = [
  'economic_gravity',
  'connectivity',
  'family_raising',
  'civic_floor',
  'climate_risk',
];

export const VIBE_PILLARS: PillarKey[] = [
  'streetscape',
  'culinary_craft',
  'ambient_energy',
  'groundedness',
  'nature_integration',
  'beach_access',
];

export const ALL_PILLARS: PillarKey[] = [...HARD_PILLARS, ...VIBE_PILLARS];

export const PILLAR_LABELS: Record<PillarKey, { label: string; short: string; group: 'hard' | 'vibe' }> = {
  economic_gravity: { label: 'Economic Gravity', short: 'Econ', group: 'hard' },
  connectivity: { label: 'Connectivity', short: 'Conn', group: 'hard' },
  family_raising: { label: 'Raising Young Kids', short: 'Yng Kids', group: 'hard' },
  civic_floor: { label: 'Civic Floor', short: 'Civic', group: 'hard' },
  climate_risk: { label: 'Climate & Risk', short: 'Clim', group: 'hard' },
  streetscape: { label: 'Streetscape & Cohesion', short: 'Street', group: 'vibe' },
  culinary_craft: { label: 'Culinary & Third-Place', short: 'Culin', group: 'vibe' },
  ambient_energy: { label: 'Ambient Energy', short: 'Energy', group: 'vibe' },
  groundedness: { label: 'Groundedness', short: 'Ground', group: 'vibe' },
  nature_integration: { label: 'Nature Integration', short: 'Nature', group: 'vibe' },
  beach_access: { label: 'Beach Access', short: 'Beach', group: 'vibe' },
};

export const ARCHETYPE_META: Record<
  Archetype,
  { label: string; shortLabel: string; color: string; bgTint: string }
> = {
  major_metro_core: {
    label: 'Major Cities',
    shortLabel: 'Major City',
    color: '#E2E8F0',
    bgTint: 'rgba(226, 232, 240, 0.12)',
  },
  rail_suburb: {
    label: 'Rail Suburbs',
    shortLabel: 'Rail Suburb',
    color: '#38BDF8',
    bgTint: 'rgba(56, 189, 248, 0.12)',
  },
  mid_sized_city: {
    label: 'Mid-Sized Cities',
    shortLabel: 'Mid-Sized',
    color: '#34D399',
    bgTint: 'rgba(52, 211, 153, 0.12)',
  },
  lifestyle_uni: {
    label: 'Lifestyle / Uni',
    shortLabel: 'Lifestyle/Uni',
    color: '#F59E0B',
    bgTint: 'rgba(245, 158, 11, 0.12)',
  },
};

export interface WeightPreset {
  id: string;
  label: string;
  description: string;
  sliders: WeightSliders;
}

export const DEFAULT_SLIDERS: WeightSliders = {
  economic_gravity: 9,
  connectivity: 8,
  family_raising: 9,
  civic_floor: 5,
  climate_risk: 5,
  streetscape: 7,
  culinary_craft: 7,
  ambient_energy: 7,
  groundedness: 7,
  nature_integration: 6,
  beach_access: 2,
};

export const WEIGHT_PRESETS: WeightPreset[] = [
  {
    id: 'balanced',
    label: 'Balanced (50/50)',
    description: 'Exact 50% Hard Data / 50% Structured Vibes with heavy Raising Young Kids & Career Gravity and light Beach bonus',
    sliders: { ...DEFAULT_SLIDERS },
  },
  {
    id: 'family',
    label: 'Raising Young Kids',
    description: 'Maximizes playgrounds, stroller-friendly walkability, universal Pre-K, safety, and parent community (ages 0–5)',
    sliders: {
      economic_gravity: 7,
      connectivity: 6,
      family_raising: 10,
      civic_floor: 8,
      climate_risk: 6,
      streetscape: 9,
      culinary_craft: 6,
      ambient_energy: 6,
      groundedness: 6,
      nature_integration: 8,
      beach_access: 2,
    },
  },
  {
    id: 'commuter',
    label: 'Tethered Commuter',
    description: 'Prioritizes regional job depth, rail/flight reach, and family/school quality',
    sliders: {
      economic_gravity: 10,
      connectivity: 10,
      family_raising: 8,
      civic_floor: 7,
      climate_risk: 5,
      streetscape: 7,
      culinary_craft: 6,
      ambient_energy: 6,
      groundedness: 4,
      nature_integration: 4,
      beach_access: 1,
    },
  },
  {
    id: 'remote',
    label: 'Full Remote',
    description: 'Down-weights local job gravity; elevates nature, climate, family, and craft',
    sliders: {
      economic_gravity: 2,
      connectivity: 5,
      family_raising: 8,
      civic_floor: 7,
      climate_risk: 9,
      streetscape: 9,
      culinary_craft: 9,
      ambient_energy: 7,
      groundedness: 7,
      nature_integration: 10,
      beach_access: 4,
    },
  },
  {
    id: 'vibes',
    label: 'Vibes First',
    description: 'Heavy emphasis on streetscape, independent dining, foot traffic, and nature',
    sliders: {
      economic_gravity: 2,
      connectivity: 2,
      family_raising: 3,
      civic_floor: 3,
      climate_risk: 3,
      streetscape: 10,
      culinary_craft: 10,
      ambient_energy: 9,
      groundedness: 8,
      nature_integration: 9,
      beach_access: 4,
    },
  },
  {
    id: 'hard_data',
    label: 'Pure Hard Data',
    description: 'Maximizes objective economic, transit, raising-kids, civic, and climate indicators',
    sliders: {
      economic_gravity: 10,
      connectivity: 10,
      family_raising: 9,
      civic_floor: 8,
      climate_risk: 8,
      streetscape: 1,
      culinary_craft: 1,
      ambient_energy: 1,
      groundedness: 1,
      nature_integration: 1,
      beach_access: 1,
    },
  },
];

/**
 * Normalize integer slider values (r_i >= 0) so sum(w_i) = 1.
 */
export function normalizeWeights(sliders: WeightSliders): Record<PillarKey, number> {
  let total = 0;
  for (const k of ALL_PILLARS) {
    total += Math.max(0, sliders[k] ?? 0);
  }
  const out = {} as Record<PillarKey, number>;
  if (total <= 0) {
    const equal = 1 / ALL_PILLARS.length;
    for (const k of ALL_PILLARS) out[k] = equal;
    return out;
  }
  for (const k of ALL_PILLARS) {
    out[k] = Math.max(0, sliders[k] ?? 0) / total;
  }
  return out;
}

/**
 * Weighted Geometric Mean with floor of 1.0 to avoid zeroing:
 *   Q = prod(max(s_i, 1)^w_i)
 */
export function weightedGeometricMean(
  scores: Record<PillarKey, number>,
  weights: Record<PillarKey, number>,
  subset: PillarKey[] = ALL_PILLARS
): number {
  let weightSum = 0;
  for (const k of subset) {
    weightSum += Math.max(0, weights[k] ?? 0);
  }
  if (weightSum <= 0) return 0;

  let logSum = 0;
  for (const k of subset) {
    const w = Math.max(0, weights[k] ?? 0) / weightSum;
    if (w > 0) {
      const floored = Math.max(scores[k] ?? 1, 1.0);
      logSum += w * Math.log(floored);
    }
  }
  return Math.exp(logSum);
}

/**
 * Compute monthly all-in housing + tax carry at the selected household income tier.
 */
export function calculateMonthlyCost(
  costInputs: CityRecord['cost_inputs'],
  incomeTier: IncomeTier,
  mortgageRate = 0.065,
  downPaymentPct = 0.2
): CostBreakdown {
  const principal = Math.max(0, costInputs.median_home_value * (1 - downPaymentPct));
  const nPayments = 360;
  const rMonthly = mortgageRate / 12;

  let monthlyMortgage: number;
  if (rMonthly <= 0) {
    monthlyMortgage = principal / nPayments;
  } else {
    const factor = Math.pow(1 + rMonthly, nPayments);
    monthlyMortgage = (principal * (rMonthly * factor)) / (factor - 1);
  }

  const monthlyPropertyTax = (costInputs.median_home_value * costInputs.property_tax_rate) / 12;

  const effIncomeTaxRate =
    incomeTier === 150000
      ? costInputs.income_tax_eff_150k
      : incomeTier === 300000
        ? costInputs.income_tax_eff_300k
        : costInputs.income_tax_eff_500k;

  const monthlyIncomeTax = (incomeTier * effIncomeTaxRate) / 12;
  const monthlyTotal = monthlyMortgage + monthlyPropertyTax + monthlyIncomeTax;

  return {
    monthlyMortgage: Math.round(monthlyMortgage),
    monthlyPropertyTax: Math.round(monthlyPropertyTax),
    monthlyIncomeTax: Math.round(monthlyIncomeTax),
    monthlyTotal: Math.round(monthlyTotal),
  };
}

/**
 * Ordinary Least Squares regression of Quality Q on ln(C).
 */
export function fitOlsLogCost(points: Array<{ cost: number; quality: number }>): OlsRegression {
  const n = points.length;
  if (n < 2) {
    return { intercept: points[0]?.quality ?? 50, slope: 0, rSquared: 0 };
  }

  let sumX = 0;
  let sumY = 0;
  const xs = new Array<number>(n);
  const ys = new Array<number>(n);

  for (let i = 0; i < n; i++) {
    const x = Math.log(Math.max(points[i].cost, 1));
    const y = points[i].quality;
    xs[i] = x;
    ys[i] = y;
    sumX += x;
    sumY += y;
  }

  const meanX = sumX / n;
  const meanY = sumY / n;

  let ssXY = 0;
  let ssXX = 0;
  let ssYY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    ssXY += dx * dy;
    ssXX += dx * dx;
    ssYY += dy * dy;
  }

  const slope = ssXX > 1e-12 ? ssXY / ssXX : 0;
  const intercept = meanY - slope * meanX;

  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const pred = intercept + slope * xs[i];
    const err = ys[i] - pred;
    ssRes += err * err;
  }
  const rSquared = ssYY > 1e-12 ? Math.max(0, 1 - ssRes / ssYY) : 0;

  return { intercept, slope, rSquared };
}

/**
 * Identify non-dominated upper-left Pareto Efficiency Frontier:
 * no other city has both higher (or equal) Q and lower (or equal) C
 * with at least one strict improvement.
 */
export function computeParetoFrontierIds(
  items: Array<{ city_id: string; cost: number; quality: number }>
): Set<string> {
  const sorted = [...items].sort((a, b) => {
    if (a.cost !== b.cost) return a.cost - b.cost;
    return b.quality - a.quality;
  });

  const frontier = new Set<string>();
  let bestQualitySoFar = -Infinity;

  for (const item of sorted) {
    if (item.quality > bestQualitySoFar) {
      frontier.add(item.city_id);
      bestQualitySoFar = item.quality;
    }
  }
  return frontier;
}

/**
 * Evaluate the full 100-city universe in real time given slider weights,
 * household income tier, and mortgage rate.
 */
export function evaluateUniverse(
  cities: CityRecord[],
  sliders: WeightSliders,
  incomeTier: IncomeTier,
  mortgageRate = 0.065
): EvaluationResult {
  const normalizedWeights = normalizeWeights(sliders);
  const hardWeightShare = HARD_PILLARS.reduce((acc, k) => acc + normalizedWeights[k], 0);
  const vibeWeightShare = VIBE_PILLARS.reduce((acc, k) => acc + normalizedWeights[k], 0);

  const prelim = cities.map((city) => {
    const quality = weightedGeometricMean(city.scores, normalizedWeights, ALL_PILLARS);
    const hardScore = weightedGeometricMean(city.scores, normalizedWeights, HARD_PILLARS);
    const vibeScore = weightedGeometricMean(city.scores, normalizedWeights, VIBE_PILLARS);
    const cost = calculateMonthlyCost(city.cost_inputs, incomeTier, mortgageRate);

    let topPillar: PillarKey = ALL_PILLARS[0];
    let bottomPillar: PillarKey = ALL_PILLARS[0];
    for (const k of ALL_PILLARS) {
      if (city.scores[k] > city.scores[topPillar]) topPillar = k;
      if (city.scores[k] < city.scores[bottomPillar]) bottomPillar = k;
    }

    return {
      city,
      quality,
      hardScore,
      vibeScore,
      cost,
      topPillar,
      bottomPillar,
    };
  });

  // Fit OLS across the full universe (all 100 cities)
  const regression = fitOlsLogCost(
    prelim.map((p) => ({ cost: p.cost.monthlyTotal, quality: p.quality }))
  );

  // Pareto Frontier across the full universe
  const paretoIds = computeParetoFrontierIds(
    prelim.map((p) => ({
      city_id: p.city.city_id,
      cost: p.cost.monthlyTotal,
      quality: p.quality,
    }))
  );

  const ranked = prelim
    .map((p) => {
      const predictedQuality = regression.intercept + regression.slope * Math.log(Math.max(p.cost.monthlyTotal, 1));
      const valueAlpha = p.quality - predictedQuality;
      return {
        ...p.city,
        rank: 0,
        quality: Number(p.quality.toFixed(2)),
        hardScore: Number(p.hardScore.toFixed(1)),
        vibeScore: Number(p.vibeScore.toFixed(1)),
        cost: p.cost,
        predictedQuality: Number(predictedQuality.toFixed(2)),
        valueAlpha: Number(valueAlpha.toFixed(2)),
        isPareto: paretoIds.has(p.city.city_id),
        topPillar: p.topPillar,
        bottomPillar: p.bottomPillar,
      } satisfies ScoredCity;
    })
    .sort((a, b) => b.quality - a.quality);

  ranked.forEach((c, idx) => {
    c.rank = idx + 1;
  });

  const paretoFrontier = ranked
    .filter((c) => c.isPareto)
    .sort((a, b) => a.cost.monthlyTotal - b.cost.monthlyTotal);

  return {
    cities: ranked,
    regression,
    paretoFrontier,
    normalizedWeights,
    hardWeightShare,
    vibeWeightShare,
  };
}
