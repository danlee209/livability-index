# Top 100 U.S. Cities & Suburbs Livability Index

## 1. Objective
Build an objective, quantitative + structured-vibe scoring engine and interactive web app that evaluates 100 U.S. cities and suburbs. Unlike linear "Best Places" listicles, this system:
1. Scores every place on **two spatial horizons** (local 15-minute built environment + 45-minute regional economic/transit gravity).
2. Combines **50% hard public data** with **50% Elo-rated qualitative vibes** (derived from pairwise LLM-judge tournaments grounded in evidence dossiers).
3. Uses a **Weighted Geometric Mean** to penalize lopsided places.
4. Keeps **All-In Monthly Cost** strictly separate from Quality to compute **Value Alpha** and plot an **Efficiency Frontier**.

---

## 2. Universe Definition (N = 100)
Curate a balanced `data/seed_cities.csv` with `city_id`, `name`, `state`, `archetype`, `fips_place`, `fips_county`, `lat`, `lon`, `nearest_hub_airport`, and `anchor_metro`:
- **40 Tier-1 Rail & Inner-Ring Suburbs:** Walkable, transit-connected towns orbiting major hubs (e.g., Montclair NJ, Maplewood NJ, Brookline MA, Ardmore PA, Bethesda MD, Hinsdale IL, Mill Valley CA, Larchmont NY, Madison NJ, Metuchen NJ, Media PA, Collingswood NJ, Evanston IL, Kirkwood MO, Decatur GA).
- **40 Self-Sustaining Mid-Sized Cities:** Regional hubs with independent job markets, airports, and distinct neighborhoods (e.g., Raleigh NC, Minneapolis MN, Richmond VA, Pittsburgh PA, Denver CO, Austin TX, Charlotte NC, Nashville TN, Portland ME, Madison WI, Salt Lake City UT, Columbus OH, Greensboro NC, Tampa FL, Indianapolis IN, Cincinnati OH).
- **20 Lifestyle, Outdoor & University Towns:** High-amenity destinations anchored by nature or research universities (e.g., Boulder CO, Louisville CO, Chapel Hill NC, Charlottesville VA, Park City UT, Encinitas CA, Bend OR, Ann Arbor MI, Burlington VT, Asheville NC, Bozeman MT, Santa Barbara CA, Portsmouth NH, Saratoga Springs NY).

---

## 3. Scoring Architecture

### A. Hard Data Pillars (50% Default Weight)
All raw metrics are log-transformed (if heavy-tailed), winsorized at the 1st/99th percentile, and converted to a **1–100 score**.

1. **Economic Gravity (15%)**
   - High-wage jobs reachable within 45 min (Census LEHD / LODES + BLS QCEW).
   - Industry diversification (inverted Herfindahl-Hirschman Index to penalize single-industry towns).
   - 5-year prime-age labor & wage growth (Census ACS).
2. **Connectivity (15%)**
   - Nonstop flight reach within a 45-min drive (BTS T-100 route data weighted by unique destinations + daily frequency).
   - Direct commuter/intercity rail frequency (GTFS / Amtrak / commuter rail schedules).
3. **Civic Floor (10%)**
   - Public school *value-add* (test-score growth controlling for income via Stanford SEDA, avoiding raw wealth bias).
   - Violent & property crime per capita (FBI NIBRS / UCR).
   - Park & trail acreage per capita (Trust for Public Land / OpenStreetMap).
4. **Climate & Physical Risk (10%)**
   - Annual "pleasant outdoor days" (NOAA normals: 55°F–80°F, low precipitation).
   - EPA Air Quality Index (median + unhealthy days).
   - FEMA National Risk Index (flood, wildfire, hurricane, extreme heat).

### B. Structured Vibe Pillars (50% Default Weight)
Scored via a **Pairwise Elo Tournament** (never raw 1–10 ratings in isolation) to prevent grade inflation and clustering.

5. **Streetscape & Cohesion (12%):** Mature tree canopies, varied architecture, human-scale sidewalks vs. 6-lane stroads and strip malls.
6. **Culinary & Third-Place Craft (12%):** Independent coffee roasters, chef-driven dining, bakeries, bookstores, and legit gyms vs. chain dominance.
7. **Ambient Energy & Foot Traffic (10%):** Visible street life on a Saturday morning or Friday night vs. garage-to-parking-lot living.
8. **Groundedness / Anti-Bubble (8%):** Lived-in civic identity and socioeconomic mix (interquartile home price spread) vs. sterile subdivisions or flashy status enclaves.
9. **Nature Integration (8%):** Trails, rivers, coastlines, or mountains woven into daily life rather than requiring a 45-min highway drive.

#### Pairwise Elo Engine Protocol
1. **Dossier Generation (`pipeline/build_dossiers.py`):** For each of the 100 cities, assemble a structured JSON dossier containing objective vibe proxies: OSM independent-to-chain cafe/restaurant ratio, POI density within a 1-mile core radius, James Beard / Michelin / Eater mentions per capita, intersection density, and interquartile home-price spread.
2. **Calibration Anchors:** Lock explicit reference points in the judge prompt so scoring stays grounded:
   - *Streetscape:* High = Brookline MA / Montclair NJ | Mid = Richmond VA | Low = Greensboro NC
   - *Nature Integration:* High = Boulder CO | Mid = Richmond VA | Low = Greensboro NC
   - *Groundedness:* High = Richmond VA | Mid = Montclair NJ | Low = Boulder CO
3. **Async Tournament (`pipeline/run_elo.py`):**
   - Run ~500 randomized Swiss-system or sparse-graph head-to-head matchups per vibe pillar (~2,500 total calls).
   - **Position-Swap Debiasing:** Run each pair in both `(A, B)` and `(B, A)` order (or randomize order across balanced pairings) and require concise structured JSON reasoning (`{ "winner": "A" | "B" | "TIE", "reason": "..." }`).
   - Fit a **Bradley-Terry model** (via `scipy.optimize`) to the win/loss matrix and scale ratings to **1–100**.
   - Support `--dry-run` (runs 10 cities / 20 matchups) and local disk caching so reruns don't re-bill API calls.

### C. Composite Math & Cost Axis (Computed Client-Side Live)
- **Normalized Weights:** User exposes 1–10 sliders for each of the 9 pillars ($r_i \in [1, 10]$). Normalized weight $w_i = r_i / \sum r_j$.
- **Composite Quality Score ($Q$):** Weighted Geometric Mean (with a floor of 1.0 to avoid zeroing):
  $$Q = \prod_{i=1}^{9} \max(s_i, 1)^{w_i}$$
- **All-In Monthly Cost ($C$):** Strictly excluded from $Q$. Calculated at a user-selectable household income tier ($150k / $300k / $500k):
  - Monthly mortgage (Zillow ZHVI / Redfin median single-family home, 20% down, configurable rate)
  - Monthly property tax (effective county/municipal rate)
  - Monthly state + local income tax delta (vs. 0% baseline)
- **Value Alpha ($\alpha$):** Run OLS regression of $Q$ on $\ln(C)$ across all 100 cities in real time whenever weights change:
  $$\alpha = Q_{\text{actual}} - \hat{Q}(C)$$
  Positive $\alpha$ = undervalued relative to cost; Negative $\alpha$ = paying a hype/scarcity premium.
- **Pareto Efficiency Frontier:** Identify the non-dominated upper-left hull (no other city has both higher $Q$ and lower $C$).

---

## 4. Frontend & UX Specification
Design aesthetic: **High-density, editorial quantitative tool** (think Bloomberg / Financial Times / Stratechery data desk). Crisp typography, tabular numbers, neutral palette, zero generic SaaS gradients or "AI slop" cards.

### Core Views
1. **Top Bar & Presets:**
   - Archetype filter pills (`All`, `Rail Suburbs`, `Mid-Sized Cities`, `Lifestyle/Uni`).
   - Household Income toggle (`$150k`, `$300k`, `$500k`) that dynamically updates state/local income tax carry on the X-axis.
   - Weight Presets: `Balanced (50/50)`, `Tethered Commuter`, `Full Remote`, `Vibes First`, `Pure Hard Data`.
2. **Left Control Rail (1–10 Weight Sliders):**
   - Clean 1–10 integer sliders for all 9 pillars grouped under `Hard Data` and `Structured Vibes`, displaying live normalized `%` weight and a `Reset` button.
3. **Hero Visualization — Efficiency Frontier Scatter Plot:**
   - **Y-Axis:** Quality Score ($Q$, 0–100)
   - **X-Axis:** All-In Monthly Carry ($C$, $/mo)
   - Color-coded by archetype, with a dashed OLS regression line (Value Alpha = 0 baseline) and a subtle highlighted **Pareto Frontier** path connecting optimal cities.
   - Hover tooltips show Rank, $Q$, $C$, $\alpha$, and top/bottom pillar. Clicking any dot opens the City Dossier Drawer.
4. **Ranked Table:**
   - Sortable by Rank, Quality ($Q$), Monthly Cost ($C$), Value Alpha ($\alpha$), or any individual pillar.
   - Compact inline sparkbars for Hard Data vs. Vibe sub-scores.
   - Multi-select checkboxes (up to 3 cities) for a side-by-side radar/bar comparison modal.
5. **City Dossier Slide-Over Drawer:**
   - Full 9-pillar breakdown with percentile bars.
   - Monthly cost breakdown (Mortgage vs. Property Tax vs. Income Tax).
   - Top Elo matchup wins/losses with the judge's 1-sentence reasoning.

---

## 5. Tech Stack & Directory Structure
```text
livability-index/
├── SPEC.md
├── pipeline/                  # Python 3.11+ offline data & Elo engine
│   ├── requirements.txt
│   ├── data/
│   │   ├── seed_cities.csv    # 100-city universe
│   │   ├── cache/             # Cached API/CSV downloads & Elo logs
│   │   └── dossiers/          # Per-city vibe dossiers
│   ├── fetch_hard_data.py     # Census, BLS, BTS, NOAA, FEMA, Zillow/Redfin
│   ├── build_dossiers.py      # OSM POI density + vibe proxy dossiers
│   ├── run_elo.py             # Async pairwise LLM judge + Bradley-Terry fit
│   └── export_json.py         # Normalizes scores & writes web/public/data/cities.json
└── web/                       # Next.js (App Router) or Vite + React + TS
    ├── public/data/cities.json
    ├── src/
    │   ├── lib/scoring.ts     # Geometric mean, OLS Value Alpha, Pareto hull
    │   ├── components/
    │   │   ├── FrontierChart.tsx
    │   │   ├── WeightSliders.tsx
    │   │   ├── CityTable.tsx
    │   │   └── CityDrawer.tsx
    │   └── App.tsx
```
