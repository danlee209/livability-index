# Top 100 U.S. Cities & Suburbs Livability Index (v1)

Quantitative + structured-vibe livability engine evaluating **100 U.S. cities and suburbs** (40 Rail Suburbs, 40 Mid-Sized Cities, 20 Lifestyle/University Towns) via **Weighted Geometric Mean** quality, real-time **OLS Value Alpha ($\alpha$)** against all-in monthly carry, and a **Pareto Efficiency Frontier**.

See [SPEC.md](SPEC.md) for the complete methodology and scoring architecture.

## Quickstart

### 1. Run the Frontend (`web/`)
```bash
cd web
npm install
npm run dev
```

Run tests & production build:
```bash
cd web
npm test
npm run build
```

### 2. Run the Offline Data & Elo Pipeline (`pipeline/`)
```bash
python3 -m venv pipeline/.venv
pipeline/.venv/bin/pip install -r pipeline/requirements.txt

# Refresh cached hard data (Zillow ZHVI, BLS QCEW, OpenFlights, FEMA NRI, Open-Meteo)
pipeline/.venv/bin/python pipeline/fetch_hard_data.py

# Build OSM Overpass vibe dossiers (use --scope all for all 100 cities)
pipeline/.venv/bin/python pipeline/build_dossiers.py --scope benchmark

# Export web/public/data/cities.json
pipeline/.venv/bin/python pipeline/export_json.py
```

### 3. Run the Live Pairwise LLM Elo Tournament (Optional Upgrade from v1 Calibrated Anchors)
Set `GEMINI_API_KEY` (or `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`) in your environment or `pipeline/.env`:
```bash
# Dry-run on 10 benchmark cities first (20 pairs/pillar, position-swapped, disk-cached)
pipeline/.venv/bin/python pipeline/run_elo.py --dry-run

# Full 100-city tournament (~500 pairs/pillar) + re-export
pipeline/.venv/bin/python pipeline/run_elo.py
pipeline/.venv/bin/python pipeline/export_json.py
```
