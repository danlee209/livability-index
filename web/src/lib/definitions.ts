import type { Archetype, PillarKey } from './scoring';

export interface ConceptDefinition {
  id: string;
  term: string;
  symbol?: string;
  short: string;
  detail: string;
  formula?: string;
  interpretation?: string;
}

export interface PillarDefinition {
  key: PillarKey;
  title: string;
  shortLabel: string;
  group: 'hard' | 'vibe';
  defaultWeightPct: number;
  oneLiner: string;
  description: string;
  inputs: string[];
  highVsLow: string;
  calibrationAnchors?: {
    high: string;
    mid: string;
    low: string;
  };
}

export interface TelemetryDefinition {
  key: string;
  label: string;
  pillar: PillarKey | 'cost' | 'elo';
  short: string;
  detail: string;
  source: string;
  betterDirection: 'higher' | 'lower' | 'contextual';
}

export const CORE_CONCEPTS: Record<string, ConceptDefinition> = {
  quality: {
    id: 'quality',
    term: 'Composite Quality',
    symbol: 'Q',
    short: 'Weighted Geometric Mean of all 9 pillar scores (1–100). Penalizes lopsided places.',
    detail:
      'Combines all 4 Hard Data pillars and 5 Structured Vibe pillars using your active 1–10 slider weights. Unlike a simple average, a geometric mean penalizes severe weaknesses—a city scoring 95 everywhere but 20 on Connectivity or Climate drops sharply.',
    formula: 'Q = ∏ max(sᵢ, 1)^wᵢ   where Σ wᵢ = 1',
    interpretation:
      'Strictly measures livability quality independent of home prices or taxes. Higher is better (1–100 scale).',
  },
  monthly_carry: {
    id: 'monthly_carry',
    term: 'All-In Monthly Carry',
    symbol: 'C',
    short: 'Estimated monthly ownership + tax carry (mortgage P&I + property tax + state/local income tax).',
    detail:
      'Kept strictly separate from Quality (Q) so price never pollutes livability scoring. Sums a 30-year fixed mortgage (20% down on median single-family home value), effective county/municipal property tax, and the monthly state + local income tax bill at your selected household income tier ($150k / $300k / $500k).',
    formula: 'C = Mortgage(80% LTV) + (HomeValue × PropTaxRate)/12 + (Income × EffTaxRate)/12',
    interpretation:
      'Captures the real recurring fiscal cost of living in a jurisdiction—including no-income-tax states vs. high-property-tax suburbs.',
  },
  value_alpha: {
    id: 'value_alpha',
    term: 'Value Alpha',
    symbol: 'α',
    short: 'Quality outperformance vs. cost expectation from a live OLS regression of Q on ln(C).',
    detail:
      'Every time you move a weight slider or change income tier, the app runs an Ordinary Least Squares (OLS) regression of Quality (Q) against log Monthly Carry ln(C) across the full universe. Value Alpha is each city’s vertical residual above or below that market-clearing trendline.',
    formula: 'α = Q_actual − Q̂(C)   where Q̂(C) = β₀ + β₁ · ln(C)',
    interpretation:
      'Positive α (green) = undervalued livability relative to cost. Negative α (red) = paying a scarcity, legacy, or hype premium.',
  },
  pareto_frontier: {
    id: 'pareto_frontier',
    term: 'Pareto Efficiency Frontier',
    symbol: 'Hull',
    short: 'Non-dominated upper-left cities: no other city offers both higher Quality and lower Cost.',
    detail:
      'Connects the mathematical frontier of best-available tradeoffs across the universe. If a city sits on the crimson Pareto Frontier line, you cannot improve Quality (Q) without paying more Monthly Carry (C), nor cut Cost without giving up Quality.',
    interpretation:
      'Dynamically recomputed live whenever you adjust weights, mortgage rate, or household income tier.',
  },
  hard_vs_vibe: {
    id: 'hard_vs_vibe',
    term: 'Hard Data vs. Structured Vibes',
    short: '50/50 default split between objective public datasets (4 pillars) and Pairwise Elo ratings (5 pillars).',
    detail:
      'Hard Data pillars are derived from public statistical agencies (BLS, Census, BTS/OpenFlights, SEDA, FBI, NOAA, EPA, FEMA) via log-transform and 1st/99th percentile winsorization. Structured Vibe pillars are rated through a pairwise LLM-judge tournament fitted with a Bradley-Terry model to eliminate grade inflation.',
    interpretation:
      'Use the left weight rail or top presets to tilt toward Pure Hard Data, Vibes First, Tethered Commuter, or Full Remote.',
  },
  elo_tournament: {
    id: 'elo_tournament',
    term: 'Pairwise Elo & Bradley-Terry Fit',
    short: 'Head-to-head city comparisons grounded in objective dossiers, fitted into 1–100 ratings.',
    detail:
      'Rather than asking a judge for arbitrary 1–10 scores in isolation (which cluster around 7–8), each vibe pillar is evaluated via position-swapped head-to-head matchups between cities backed by quantitative OSM/POI dossiers and locked calibration anchors. A Bradley-Terry maximum-likelihood model converts win/loss records into a calibrated 1–100 scale.',
  },
};

export const ARCHETYPE_DEFINITIONS: Record<Archetype, { label: string; description: string }> = {
  major_metro_core: {
    label: 'Major Cities',
    description:
      'Flagship U.S. urban cores and NYC boroughs (e.g., Manhattan, Brooklyn, Queens, San Francisco, Boston, Chicago, Seattle, Washington DC) with peak job density, transit reach, and cultural infrastructure.',
  },
  rail_suburb: {
    label: 'Rail Suburbs',
    description:
      'Walkable, transit-connected inner-ring towns orbiting major U.S. hubs (e.g., Montclair NJ, Brookline MA, Evanston IL, Mill Valley CA). High regional job gravity and rail access.',
  },
  mid_sized_city: {
    label: 'Mid-Sized Cities',
    description:
      'Self-sustaining regional hubs with independent job markets, commercial airports, and distinct urban neighborhoods (e.g., Minneapolis MN, Richmond VA, Pittsburgh PA, Raleigh NC).',
  },
  lifestyle_uni: {
    label: 'Lifestyle / Uni',
    description:
      'High-amenity outdoor, coastal, or research-university towns where nature access or campus culture anchors daily life (e.g., Boulder CO, Ann Arbor MI, Bend OR, Charlottesville VA).',
  },
};

export const PILLAR_DEFINITIONS: Record<PillarKey, PillarDefinition> = {
  economic_gravity: {
    key: 'economic_gravity',
    title: 'Economic Gravity',
    shortLabel: 'Econ',
    group: 'hard',
    defaultWeightPct: 15,
    oneLiner: '45-minute regional job market depth, industry breadth, and 5-year wage/job momentum.',
    description:
      'Measures career optionality and economic resilience within a 45-minute commute shed—not just the municipal boundary. Rewards deep high-wage labor markets with diversified industries so your career does not hinge on a single employer or sector.',
    inputs: [
      'High-wage jobs reachable within 45 min (50% weight, log-scaled)',
      'Industry diversification via inverted Herfindahl-Hirschman Index (25% weight)',
      '5-year prime-age employment & wage growth (25% weight)',
    ],
    highVsLow:
      'High: NYC/Boston/SF/DC inner-ring suburbs and fast-growing diversified hubs. Low: Small isolated metros reliant on one sector.',
  },
  connectivity: {
    key: 'connectivity',
    title: 'Connectivity',
    shortLabel: 'Conn',
    group: 'hard',
    defaultWeightPct: 15,
    oneLiner: 'Nonstop flight reach within a 45-minute drive plus direct daily commuter/intercity rail.',
    description:
      'Measures how effortlessly you can reach major U.S./international destinations by air and commute or travel regionally without driving. Combines commercial airport reach with scheduled rail frequency.',
    inputs: [
      'Daily direct commuter rail & Amtrak departures (40% weight, log-scaled)',
      'Unique nonstop flight destinations within 45 min (35% weight, log-scaled)',
      'Daily nonstop flight route frequency within 45 min (25% weight, log-scaled)',
    ],
    highVsLow:
      'High: Northeast Corridor rail towns near EWR/BOS/DCA/PHL and Chicago/Bay Area rail suburbs. Low: Car-dependent towns near small regional airports.',
  },
  family_raising: {
    key: 'family_raising',
    title: 'Raising Kids',
    shortLabel: 'Kids',
    group: 'hard',
    defaultWeightPct: 13,
    oneLiner: 'Public schools, kid safety & autonomy, family-sized homes, and parks—blending hard data with pairwise Elo.',
    description:
      'Dedicated family-livability pillar evaluating how strong a place is for raising children from infancy through high school. Blends 50% objective family fundamentals (income-adjusted SEDA school value-add, low violent crime, and park access) with 50% live pairwise Bradley-Terry Elo judgments on neighborhood kid autonomy, 3–4BR housing practicality, playgrounds/libraries, and family community.',
    inputs: [
      'Stanford SEDA income-adjusted public school value-add (hard data)',
      'FBI violent crime safety & TPL park/playground access (hard data)',
      'Live Gemini pairwise Bradley-Terry Elo rating on raising-kids livability (family housing, kid walk/bike autonomy, community)',
    ],
    highVsLow:
      'High: Safe, walkable, school-rich rail suburbs and family-friendly towns with real 3–4BR homes and parks. Low: High-crime cores, cramped studio-heavy districts, or car-bound sprawl.',
    calibrationAnchors: {
      high: 'Brookline MA / Lexington MA / Montclair NJ',
      mid: 'Minneapolis MN / Brooklyn NY',
      low: 'Las Vegas NV / Manhattan NY',
    },
  },
  civic_floor: {
    key: 'civic_floor',
    title: 'Civic Floor',
    shortLabel: 'Civic',
    group: 'hard',
    defaultWeightPct: 10,
    oneLiner: 'Public school value-add (income-adjusted), low violent/property crime, and park access.',
    description:
      'Captures the baseline public-goods floor of daily life: how well local public schools lift student learning *above* what household wealth alone predicts, neighborhood safety, and everyday park/trail infrastructure.',
    inputs: [
      'Stanford SEDA school value-add controlling for income (35% weight)',
      'Violent crime rate per 100k residents, inverted & log-scaled (25% weight)',
      'Park & trail access score (25% weight)',
      'Property crime rate per 100k residents, inverted & log-scaled (15% weight)',
    ],
    highVsLow:
      'High: Safe, park-rich communities whose public schools outperform socioeconomic baselines. Low: High-crime jurisdictions with weak school growth.',
  },
  climate_risk: {
    key: 'climate_risk',
    title: 'Climate & Physical Risk',
    shortLabel: 'Clim',
    group: 'hard',
    defaultWeightPct: 10,
    oneLiner: 'Pleasant outdoor days per year, clean air (AQI), low FEMA disaster exposure, and mild heat.',
    description:
      'Evaluates year-round outdoor livability alongside long-term physical climate hazard exposure (flood, wildfire, hurricane, severe storms, and extreme heat waves).',
    inputs: [
      'Pleasant outdoor days/yr: 55°F–80°F with low precipitation (45% weight)',
      'FEMA National Risk Index composite hazard score, inverted (25% weight)',
      'EPA median daily US Air Quality Index, inverted (20% weight)',
      'Extreme heat days/yr (>95°F), inverted & log-scaled (10% weight)',
    ],
    highVsLow:
      'High: Mild coastal/temperate climates with clean air and low disaster risk. Low: Humid hurricane zones, severe heat belts, or high wildfire/smoke corridors.',
  },
  streetscape: {
    key: 'streetscape',
    title: 'Streetscape & Cohesion',
    shortLabel: 'Street',
    group: 'vibe',
    defaultWeightPct: 12,
    oneLiner: 'Tree-lined sidewalks, architectural charm, and human-scale main streets vs. 6-lane stroads.',
    description:
      'Pairwise Elo vibe pillar assessing the physical feel of walking around town: mature tree canopy, intact historic or varied architecture, fine-grained walkable blocks, and cohesive commercial corridors rather than strip malls and arterial highways.',
    inputs: [
      'Pairwise Elo Bradley-Terry tournament rating (500+ matchups)',
      'Grounded in intersection density per sq. mi. and core urban form',
    ],
    highVsLow:
      'High: Intact pre-war streetscapes, leafy residential blocks, walkable village cores. Low: Auto-oriented stroads, parking moats, fragmented subdivisions.',
    calibrationAnchors: {
      high: 'Brookline MA / Montclair NJ',
      mid: 'Richmond VA',
      low: 'Greensboro NC',
    },
  },
  culinary_craft: {
    key: 'culinary_craft',
    title: 'Culinary & Third-Place Craft',
    shortLabel: 'Culin',
    group: 'vibe',
    defaultWeightPct: 12,
    oneLiner: 'Independent coffee roasters, chef-driven dining, bakeries, bookstores, and neighborhood hubs.',
    description:
      'Pairwise Elo vibe pillar capturing the depth and originality of local "third places"—independent cafes, bakeries, chef-led restaurants, craft markets, and indie bookstores vs. national chain dominance.',
    inputs: [
      'Pairwise Elo Bradley-Terry tournament rating',
      'Grounded in OSM independent-to-chain cafe/restaurant ratio & culinary acclaim per 100k (James Beard / Michelin / Eater)',
    ],
    highVsLow:
      'High: Dense clusters of beloved indie roasters, bakeries, and nationally recognized dining. Low: Chain-dominated dining strips with thin specialty options.',
  },
  ambient_energy: {
    key: 'ambient_energy',
    title: 'Ambient Energy & Foot Traffic',
    shortLabel: 'Energy',
    group: 'vibe',
    defaultWeightPct: 10,
    oneLiner: 'Visible street life on a Saturday morning or Friday night vs. garage-to-parking-lot living.',
    description:
      'Pairwise Elo vibe pillar measuring whether the built environment actually feels alive with pedestrians, strollers, patio dining, farmers markets, and casual run-ins—or goes eerily quiet behind private driveways.',
    inputs: [
      'Pairwise Elo Bradley-Terry tournament rating',
      'Grounded in 1-mile core POI density and pedestrian-oriented commercial clustering',
    ],
    highVsLow:
      'High: Bustling sidewalks, active transit squares, lively neighborhood corridors all week. Low: Sleepy bedroom enclaves or car-bound office parks.',
  },
  groundedness: {
    key: 'groundedness',
    title: 'Groundedness / Anti-Bubble',
    shortLabel: 'Ground',
    group: 'vibe',
    defaultWeightPct: 8,
    oneLiner: 'Lived-in civic authenticity and socioeconomic mix vs. sterile subdivisions or luxury bubbles.',
    description:
      'Pairwise Elo vibe pillar measuring whether a place feels like a real, multi-generational, down-to-earth community with diverse housing stock and professions—as opposed to an ultra-curated status enclave, resort bubble, or sterile master-planned monoculture.',
    inputs: [
      'Pairwise Elo Bradley-Terry tournament rating',
      'Grounded in interquartile home-price spread ratio (P75/P25) and civic mix',
    ],
    highVsLow:
      'High: Unpretentious, socially mixed cities and lived-in neighborhoods where varied incomes coexist. Low: Ultra-insulated wealth bubbles or hyper-homogeneous luxury enclaves.',
    calibrationAnchors: {
      high: 'Richmond VA',
      mid: 'Montclair NJ',
      low: 'Boulder CO',
    },
  },
  nature_integration: {
    key: 'nature_integration',
    title: 'Nature Integration',
    shortLabel: 'Nature',
    group: 'vibe',
    defaultWeightPct: 8,
    oneLiner: 'Trails, rivers, coastlines, or mountains woven into daily routines without a 45-min drive.',
    description:
      'Pairwise Elo vibe pillar evaluating how immediately nature shows up in everyday life—morning trail runs, waterfront walks, foothills, gorges, or coastal bluffs accessible right from town rather than as a weekend highway expedition.',
    inputs: [
      'Pairwise Elo Bradley-Terry tournament rating',
      'Grounded in trail/waterfront proximity, topography, and daily-use park connectivity',
    ],
    highVsLow:
      'High: Mountains, oceans, rivers, or trail networks directly abutting residential neighborhoods. Low: Flat inland metro grids requiring long drives to reach real outdoors.',
    calibrationAnchors: {
      high: 'Boulder CO',
      mid: 'Richmond VA',
      low: 'Greensboro NC',
    },
  },
  beach_access: {
    key: 'beach_access',
    title: 'Beach Access',
    shortLabel: 'Beach',
    group: 'vibe',
    defaultWeightPct: 3,
    oneLiner: 'Proximity to swimmable ocean, gulf, bay, or Great Lakes beaches (light 2/10 default weight).',
    description:
      'Measures distance to the nearest major sandy ocean, gulf, bay, or Great Lakes beach weighted by coastline swimmability. Intentionally weighted lightly (2/10 default, ~2.8%) so inland gems are not penalized heavily, while coastal towns get a clean tiebreaker boost.',
    inputs: [
      'Great-circle distance to nearest major U.S. ocean, gulf, or Great Lakes beach (exponential decay)',
      'Coastline swimmability & beach quality tier (warm ocean/gulf vs. cool Atlantic/Pacific/Great Lakes)',
    ],
    highVsLow:
      'High: Walk-to-sand coastal towns (Laguna Beach, Encinitas, Santa Monica, Honolulu, Miami). Low: Landlocked inland metros.',
  },
};

export const TELEMETRY_DEFINITIONS: Record<string, TelemetryDefinition> = {
  high_wage_jobs_45m: {
    key: 'high_wage_jobs_45m',
    label: '45-Min High-Wage Jobs',
    pillar: 'economic_gravity',
    short: 'High-wage jobs accessible within a 45-minute regional commute.',
    detail:
      'Estimates the count of high-earning employment positions reachable within a 45-minute commute shed around the city or suburb, reflecting regional career depth.',
    source: 'Census LEHD/LODES & BLS QCEW',
    betterDirection: 'higher',
  },
  wage_emp_growth_5yr_pct: {
    key: 'wage_emp_growth_5yr_pct',
    label: '5-Yr Wage/Job Growth',
    pillar: 'economic_gravity',
    short: '5-year combined regional wage and prime-age employment growth (%).',
    detail:
      'Measures economic trajectory over the past five years, rewarding expanding metros and penalizing stagnant or shrinking regional economies.',
    source: 'Census ACS & BLS QCEW',
    betterDirection: 'higher',
  },
  industry_diversification: {
    key: 'industry_diversification',
    label: 'Industry Diversification',
    pillar: 'economic_gravity',
    short: 'Inverted Herfindahl-Hirschman Index (0–1) of regional sector diversity.',
    detail:
      'Penalizes single-industry company towns (e.g., pure tech, energy, or government) and rewards balanced employment across healthcare, finance, tech, education, and manufacturing.',
    source: 'BLS QCEW sector shares',
    betterDirection: 'higher',
  },
  nonstop_destinations_45m: {
    key: 'nonstop_destinations_45m',
    label: 'Nonstop Destinations',
    pillar: 'connectivity',
    short: 'Unique airports reachable via nonstop flights from airports within a 45-min drive.',
    detail:
      'Counts distinct commercial destinations served nonstop across all qualifying airports within 45 minutes, reflecting national and international travel reach.',
    source: 'BTS T-100 / OpenFlights',
    betterDirection: 'higher',
  },
  daily_rail_departures: {
    key: 'daily_rail_departures',
    label: 'Daily Rail Departures',
    pillar: 'connectivity',
    short: 'Scheduled weekday commuter rail and Amtrak departures serving the city.',
    detail:
      'Measures car-free regional transit frequency. Zero indicates no direct commuter or intercity rail station in town.',
    source: 'GTFS / Commuter Rail & Amtrak schedules',
    betterDirection: 'higher',
  },
  school_value_add_seda: {
    key: 'school_value_add_seda',
    label: 'School Value-Add (SEDA)',
    pillar: 'civic_floor',
    short: 'Income-adjusted public school learning gains (0.00 = national expected baseline).',
    detail:
      'Derived from Stanford Education Data Archive (SEDA) test-score growth controlling for family socioeconomic status—isolating actual school effectiveness rather than raw neighborhood wealth.',
    source: 'Stanford SEDA',
    betterDirection: 'higher',
  },
  violent_crime_per_100k: {
    key: 'violent_crime_per_100k',
    label: 'Violent Crime / 100k',
    pillar: 'civic_floor',
    short: 'Reported violent crime incidents per 100,000 residents per year.',
    detail:
      'Includes homicide, robbery, and aggravated assault rates per 100k population. Log-transformed and inverted when scoring Civic Floor.',
    source: 'FBI UCR / NIBRS',
    betterDirection: 'lower',
  },
  pleasant_days_per_year: {
    key: 'pleasant_days_per_year',
    label: 'Pleasant Days / Yr',
    pillar: 'climate_risk',
    short: 'Annual days with comfortable temperatures (55°F–80°F) and low precipitation.',
    detail:
      'Counts days per year when daily highs fall in the mild outdoor comfort band without heavy rain or snow, capturing everyday weather enjoyment.',
    source: 'NOAA Normals / Open-Meteo',
    betterDirection: 'higher',
  },
  fema_risk_aqi: {
    key: 'fema_risk_aqi',
    label: 'FEMA Risk / US AQI',
    pillar: 'climate_risk',
    short: 'FEMA National Risk Index (0–100, lower = safer) and EPA median daily US AQI (lower = cleaner).',
    detail:
      'Combines county-level expected natural hazard exposure (floods, wildfires, hurricanes, tornadoes, heat) from FEMA with median daily Air Quality Index from the EPA.',
    source: 'FEMA National Risk Index & EPA AQI',
    betterDirection: 'lower',
  },
  osm_independent_ratio: {
    key: 'osm_independent_ratio',
    label: 'OSM Indie Cafe Ratio',
    pillar: 'culinary_craft',
    short: 'Share of cafes & restaurants in the 1-mile core that are independent vs. chains.',
    detail:
      'Computed from OpenStreetMap points of interest within 1 mile of downtown by filtering out national franchise brands. Used as an objective proxy in Culinary & Third-Place dossiers.',
    source: 'OpenStreetMap (Overpass API)',
    betterDirection: 'higher',
  },
  poi_density_spread: {
    key: 'poi_density_spread',
    label: '1-Mi POIs / Spread',
    pillar: 'ambient_energy',
    short: 'Downtown 1-mile POI count (foot-traffic proxy) and P75/P25 home-price spread ratio.',
    detail:
      'First value counts dining, retail, transit, and civic points of interest within 1 mile of the center. Second value is the interquartile home-price ratio (75th ÷ 25th percentile)—higher spread indicates broader socioeconomic housing mix (used in Groundedness).',
    source: 'OpenStreetMap & Census ACS Housing',
    betterDirection: 'contextual',
  },
};
