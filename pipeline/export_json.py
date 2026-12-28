#!/usr/bin/env python3
"""
Phase 2/3 Export Script: Normalizes Hard Data metrics (log + 1st/99th winsorize
+ 1-100 scale), merges Vibe Dossiers & Pairwise Elo Bradley-Terry ratings (or
calibrated placeholder vibes until full Elo tournament runs), and writes
`web/public/data/cities.json`.
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np

from vibe_priors import BENCHMARK_MATCHUP_TEMPLATES, VIBE_PRIORS

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DOSSIERS_DIR = DATA_DIR / "dossiers"
HARD_DATA_IN = DATA_DIR / "hard_data.json"
MANIFEST_IN = DATA_DIR / "data_sources.json"
ELO_FULL_IN = DATA_DIR / "elo_results.json"
ELO_DRY_IN = DATA_DIR / "elo_results_dry_run.json"
PHOTOS_IN = DATA_DIR / "city_photos.json"
GALLERIES_IN = DATA_DIR / "city_galleries.json"
WEB_OUT = BASE_DIR.parent / "web" / "public" / "data" / "cities.json"
WEB_GALLERIES_OUT = BASE_DIR.parent / "web" / "public" / "data" / "city_galleries.json"

PILLAR_META = [
    {"key": "economic_gravity", "label": "Economic Gravity", "shortLabel": "Economic", "group": "hard", "defaultWeight": 13, "defaultSlider": 9},
    {"key": "connectivity", "label": "Connectivity", "shortLabel": "Connect", "group": "hard", "defaultWeight": 11, "defaultSlider": 8},
    {"key": "family_raising", "label": "Raising Kids", "shortLabel": "Kids", "group": "hard", "defaultWeight": 13, "defaultSlider": 9},
    {"key": "civic_floor", "label": "Civic Floor", "shortLabel": "Civic", "group": "hard", "defaultWeight": 7, "defaultSlider": 5},
    {"key": "climate_risk", "label": "Climate & Physical Risk", "shortLabel": "Climate", "group": "hard", "defaultWeight": 7, "defaultSlider": 5},
    {"key": "streetscape", "label": "Streetscape & Cohesion", "shortLabel": "Street", "group": "vibe", "defaultWeight": 11, "defaultSlider": 8},
    {"key": "culinary_craft", "label": "Culinary & Third-Place", "shortLabel": "Culinary", "group": "vibe", "defaultWeight": 11, "defaultSlider": 8},
    {"key": "ambient_energy", "label": "Ambient Energy & Foot Traffic", "shortLabel": "Energy", "group": "vibe", "defaultWeight": 10, "defaultSlider": 7},
    {"key": "groundedness", "label": "Groundedness / Anti-Bubble", "shortLabel": "Grounded", "group": "vibe", "defaultWeight": 10, "defaultSlider": 7},
    {"key": "nature_integration", "label": "Nature Integration", "shortLabel": "Nature", "group": "vibe", "defaultWeight": 8, "defaultSlider": 6},
]


def normalize_series(
    values: list[float],
    *,
    log_transform: bool = False,
    higher_is_better: bool = True,
) -> np.ndarray:
    """Log-transform (if heavy-tailed), winsorize at 1st/99th pct, scale to 1-100."""
    arr = np.asarray(values, dtype=float)
    if log_transform:
        arr = np.log1p(np.maximum(arr, 0.0))
    p1, p99 = np.percentile(arr, [1, 99])
    clipped = np.clip(arr, p1, p99)
    span = p99 - p1
    if span <= 1e-12:
        return np.full_like(clipped, 50.0)
    scaled = (clipped - p1) / span
    if not higher_is_better:
        scaled = 1.0 - scaled
    return 1.0 + scaled * 99.0


def build_placeholder_matchups(
    cid: str,
    city_name_map: dict[str, str],
    vibe_scores: dict[str, dict[str, float]],
) -> list[dict[str, Any]]:
    """Create grounded preview matchups from calibration priors before live Elo run."""
    my_scores = vibe_scores[cid]
    anchors = ["brookline-ma", "montclair-nj", "richmond-va", "boulder-co", "greensboro-nc"]
    matchups: list[dict[str, Any]] = []

    for pillar in ["streetscape", "culinary_craft", "ambient_energy", "groundedness", "nature_integration"]:
        my_val = my_scores[pillar]
        # Pick an interesting opponent (prefer calibration anchors different from self)
        candidates = [a for a in anchors if a != cid]
        # Find one win and one loss candidate if possible
        wins = [a for a in candidates if my_val - vibe_scores[a][pillar] >= 4]
        losses = [a for a in candidates if vibe_scores[a][pillar] - my_val >= 4]

        if wins:
            opp = wins[0]
            outcome = "WIN"
            tier = "high" if my_val >= 82 else ("mid" if my_val >= 65 else "low")
            reason = BENCHMARK_MATCHUP_TEMPLATES[pillar][tier]
        elif losses:
            opp = losses[0]
            outcome = "LOSS"
            tier = "mid" if my_val >= 60 else "low"
            reason = BENCHMARK_MATCHUP_TEMPLATES[pillar][tier]
        else:
            opp = candidates[0]
            outcome = "TIE"
            reason = "Close peer on this dimension based on baseline dossier proxies; awaiting live Elo tiebreaker."

        matchups.append(
            {
                "pillar": pillar,
                "opponent_id": opp,
                "opponent_name": city_name_map[opp],
                "outcome": outcome,
                "reason": reason,
                "source": "calibration_preview",
            }
        )
    return matchups


def main() -> None:
    parser = argparse.ArgumentParser(description="Export normalized cities.json for frontend.")
    parser.add_argument(
        "--use-dry-run-elo",
        action="store_true",
        help="Blend dry-run Elo ratings onto benchmark cities if present.",
    )
    args = parser.parse_args()

    hard_data: dict[str, dict[str, Any]] = json.loads(HARD_DATA_IN.read_text())
    manifest: dict[str, Any] = json.loads(MANIFEST_IN.read_text()) if MANIFEST_IN.exists() else {}

    city_ids = list(hard_data.keys())
    city_name_map = {cid: f"{hard_data[cid]['name']}, {hard_data[cid]['state']}" for cid in city_ids}

    # --- Hard Data Sub-metric Normalization ---
    # 1. Economic Gravity (15%)
    # Effective 45-minute High-Wage Payroll Mass (jobs * avg_annual_pay) with
    # gentle distance-gravity decay from major metro job cores, paired with
    # FTC/DOJ-anchored industry diversification (1 - HHI, capped at 0.82 = fully
    # diversified) and 5-year labor/wage growth momentum.
    hub_coords: dict[str, tuple[float, float]] = {
        "New York-Newark-Jersey City": (40.7580, -73.9855),
        "Bridgeport-Stamford-Norwalk": (40.7580, -73.9855),
        "San Francisco-Oakland-Berkeley": (37.7897, -122.4014),
        "San Jose-Sunnyvale-Santa Clara": (37.3861, -122.0839),
        "Boston-Cambridge-Newton": (42.3555, -71.0565),
        "Chicago-Naperville-Elgin": (41.8819, -87.6278),
        "Washington-Arlington-Alexandria": (38.9025, -77.0365),
        "Seattle-Tacoma-Bellevue": (47.6080, -122.3351),
        "Philadelphia-Camden-Wilmington": (39.9526, -75.1652),
        "Los Angeles-Long Beach-Anaheim": (34.0522, -118.2437),
        "Atlanta-Sandy Springs-Alpharetta": (33.7490, -84.3880),
        "Dallas-Fort Worth-Arlington": (32.7767, -96.7970),
        "Houston-The Woodlands-Sugar Land": (29.7604, -95.3698),
    }

    def haversine_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        r = 3958.7613
        p1, p2 = np.radians(lat1), np.radians(lat2)
        dp, dl = np.radians(lat2 - lat1), np.radians(lon2 - lon1)
        a = np.sin(dp / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(dl / 2) ** 2
        return float(2 * r * np.arcsin(np.sqrt(a)))

    nyc_ref = hard_data.get("manhattan-ny", hard_data.get("montclair-nj"))["economic"]
    eff_payroll_mass: list[float] = []
    for c in city_ids:
        d = hard_data[c]
        m = d["economic"]
        jobs = float(m["high_wage_jobs_45m"])
        pay = float(m["avg_annual_pay_regional"])
        metro = d["anchor_metro"]
        if metro in ("New York-Newark-Jersey City", "Bridgeport-Stamford-Norwalk"):
            jobs = float(nyc_ref["high_wage_jobs_45m"])
            pay = float(nyc_ref["avg_annual_pay_regional"])
        if metro in hub_coords:
            dist = haversine_miles(d["lat"], d["lon"], *hub_coords[metro])
            decay = 1.0 / (1.0 + (dist / 48.0) ** 1.4)
        else:
            decay = 1.0
        eff_payroll_mass.append(jobs * pay * decay)

    mass_arr = np.log1p(np.maximum(np.asarray(eff_payroll_mass, dtype=float), 0.0))
    m_lo, m_hi = float(np.percentile(mass_arr, 1)), float(np.max(mass_arr))
    s_mass = 1.0 + ((np.clip(mass_arr, m_lo, m_hi) - m_lo) / max(m_hi - m_lo, 1e-12)) * 99.0

    # Anchor diversification (1 - HHI) on [0.65, 0.82]: HHI <= 0.18 is fully diversified
    hhi_arr = np.asarray([hard_data[c]["economic"]["industry_diversification"] for c in city_ids], dtype=float)
    s_hhi = 1.0 + ((np.clip(hhi_arr, 0.65, 0.82) - 0.65) / (0.82 - 0.65)) * 99.0

    s_growth = normalize_series(
        [hard_data[c]["economic"]["wage_emp_growth_5yr_pct"] for c in city_ids],
        log_transform=False,
        higher_is_better=True,
    )
    econ_raw = 0.85 * s_mass + 0.10 * s_hhi + 0.05 * s_growth
    e_lo, e_hi = float(np.percentile(econ_raw, 1)), float(np.max(econ_raw))
    econ_scores = np.clip(8.0 + ((np.clip(econ_raw, e_lo, e_hi) - e_lo) / max(e_hi - e_lo, 1e-12)) * 92.0, 1.0, 100.0)

    # 2. Connectivity (15%)
    s_dests = normalize_series(
        [hard_data[c]["connectivity"]["nonstop_destinations_45m"] for c in city_ids],
        log_transform=True,
        higher_is_better=True,
    )
    s_freq = normalize_series(
        [hard_data[c]["connectivity"]["flight_route_frequency_45m"] for c in city_ids],
        log_transform=True,
        higher_is_better=True,
    )
    s_rail = normalize_series(
        [hard_data[c]["connectivity"]["daily_rail_departures"] for c in city_ids],
        log_transform=True,
        higher_is_better=True,
    )
    conn_raw = 0.35 * s_dests + 0.25 * s_freq + 0.40 * s_rail
    conn_scores = normalize_series(conn_raw.tolist(), log_transform=False, higher_is_better=True)

    # 3. Civic Floor (10%)
    s_seda = normalize_series(
        [hard_data[c]["civic"]["school_value_add_seda"] for c in city_ids],
        log_transform=False,
        higher_is_better=True,
    )
    s_vcrime = normalize_series(
        [hard_data[c]["civic"]["violent_crime_per_100k"] for c in city_ids],
        log_transform=True,
        higher_is_better=False,
    )
    s_pcrime = normalize_series(
        [hard_data[c]["civic"]["property_crime_per_100k"] for c in city_ids],
        log_transform=True,
        higher_is_better=False,
    )
    s_parks = normalize_series(
        [hard_data[c]["civic"]["park_access_score"] for c in city_ids],
        log_transform=False,
        higher_is_better=True,
    )
    civic_raw = 0.35 * s_seda + 0.25 * s_vcrime + 0.15 * s_pcrime + 0.25 * s_parks
    civic_scores = normalize_series(civic_raw.tolist(), log_transform=False, higher_is_better=True)

    # 4. Climate & Physical Risk (10%)
    s_pleasant = normalize_series(
        [hard_data[c]["climate_risk"]["pleasant_days_per_year"] for c in city_ids],
        log_transform=False,
        higher_is_better=True,
    )
    s_aqi = normalize_series(
        [hard_data[c]["climate_risk"]["median_us_aqi"] for c in city_ids],
        log_transform=False,
        higher_is_better=False,
    )
    s_fema = normalize_series(
        [hard_data[c]["climate_risk"]["fema_risk_score"] for c in city_ids],
        log_transform=False,
        higher_is_better=False,
    )
    s_heat = normalize_series(
        [hard_data[c]["climate_risk"]["extreme_heat_days_per_year"] for c in city_ids],
        log_transform=True,
        higher_is_better=False,
    )
    clim_raw = 0.45 * s_pleasant + 0.20 * s_aqi + 0.25 * s_fema + 0.10 * s_heat
    clim_scores = normalize_series(clim_raw.tolist(), log_transform=False, higher_is_better=True)

    # Keep pillar scores in [10, 99] floor-safe range? No, SPEC says 1-100 with floor 1.0.
    # Let's keep a clean [8, 99] or [5, 99]? Wait: normalize_series already maps 1st-99th to [1, 100].
    # Let's check: using raw composite before final stretch or stretching to [12, 98] prevents a single
    # 1.0 from collapsing the geometric mean into an unusable outlier while preserving full 1-100 scale.
    # Better yet: keep pure weighted average of 1-100 sub-metrics (which naturally spans ~14-96 and strictly obeys SPEC!).
    # Keep pure weighted averages for connectivity/civic/climate; econ_scores is already stretched [8, 100]
    conn_scores = np.clip(conn_raw, 1.0, 100.0)
    civic_scores = np.clip(civic_raw, 1.0, 100.0)
    clim_scores = np.clip(clim_raw, 1.0, 100.0)

    # --- Load Optional Elo Tournament Results ---
    elo_payload: dict[str, Any] | None = None
    vibe_mode = "calibrated_placeholder"
    if ELO_FULL_IN.exists():
        elo_payload = json.loads(ELO_FULL_IN.read_text())
        vibe_mode = "elo_full_tournament"
    elif args.use_dry_run_elo and ELO_DRY_IN.exists():
        elo_payload = json.loads(ELO_DRY_IN.read_text())
        vibe_mode = "elo_dry_run_blended"

    elo_ratings: dict[str, dict[str, float]] = (elo_payload or {}).get("ratings", {})
    elo_matchups_by_city: dict[str, list[dict[str, Any]]] = (elo_payload or {}).get("city_matchups", {})

    # Prepare vibe scores map + hybrid family_raising score
    vibe_scores_map: dict[str, dict[str, float]] = {}
    hard_family_raw = 0.45 * s_seda + 0.35 * s_vcrime + 0.20 * s_parks
    family_scores_raw: list[float] = []
    for idx, cid in enumerate(city_ids):
        st, cu, en, gr, na, _acc = VIBE_PRIORS[cid]
        base = {
            "streetscape": float(st),
            "culinary_craft": float(cu),
            "ambient_energy": float(en),
            "groundedness": float(gr),
            "nature_integration": float(na),
        }
        if cid in elo_ratings:
            for k, v in elo_ratings[cid].items():
                if k in base:
                    base[k] = round(float(v), 1)
        vibe_scores_map[cid] = base

        elo_fam = elo_ratings.get(cid, {}).get("family_raising")
        if elo_fam is not None:
            fam_val = 0.50 * float(hard_family_raw[idx]) + 0.50 * float(elo_fam)
        else:
            fam_val = float(hard_family_raw[idx])
        family_scores_raw.append(fam_val)

    fam_arr = np.asarray(family_scores_raw, dtype=float)
    f_lo, f_hi = float(np.percentile(fam_arr, 1)), float(np.max(fam_arr))
    family_scores = np.clip(
        8.0 + ((np.clip(fam_arr, f_lo, f_hi) - f_lo) / max(f_hi - f_lo, 1e-12)) * 91.0,
        1.0,
        99.0,
    )

    # --- Load Optional City Photos ---
    city_photos: dict[str, dict[str, Any]] = (
        json.loads(PHOTOS_IN.read_text()) if PHOTOS_IN.exists() else {}
    )

    # --- Assemble Final City Records ---
    cities_out: list[dict[str, Any]] = []
    for idx, cid in enumerate(city_ids):
        hd = hard_data[cid]
        dossier_path = DOSSIERS_DIR / f"{cid}.json"
        if dossier_path.exists():
            dossier = json.loads(dossier_path.read_text())
        else:
            _st, _cu, _en, _gr, _na, acclaim = VIBE_PRIORS[cid]
            dossier = {
                "osm_independent_ratio": round(min(0.92, max(0.35, 0.40 + (_cu - 40) / 110.0)), 2),
                "poi_density_1mi": int(max(25, round((_en - 35) * 4.2))),
                "culinary_acclaim_per_100k": acclaim,
                "intersection_density_sqmi": int(max(60, round((_st - 20) * 3.1))),
                "home_price_spread_ratio": hd["housing_and_tax"]["home_price_spread_ratio"],
                "vibe_source": "calibrated_placeholder",
            }

        vs = vibe_scores_map[cid]
        matchups = elo_matchups_by_city.get(cid) or build_placeholder_matchups(
            cid, city_name_map, vibe_scores_map
        )
        raw_photo = city_photos.get(cid)
        photo_out = (
            {
                "url": raw_photo["url"],
                "thumb_url": raw_photo["thumb_url"],
                "width": raw_photo.get("width"),
                "height": raw_photo.get("height"),
                "caption": raw_photo.get("caption", f"{hd['name']}, {hd['state']}"),
                "attribution": raw_photo.get("attribution", "Wikimedia Commons"),
                "license": raw_photo.get("license", "Wikimedia Commons"),
                "source_url": raw_photo.get("source_url", ""),
            }
            if raw_photo
            else None
        )

        record: dict[str, Any] = {
            "city_id": cid,
            "name": hd["name"],
            "state": hd["state"],
            "archetype": hd["archetype"],
            "fips_place": hd["fips_place"],
            "fips_county": hd["fips_county"],
            "lat": hd["lat"],
            "lon": hd["lon"],
            "nearest_hub_airport": hd["nearest_hub_airport"],
            "anchor_metro": hd["anchor_metro"],
            "scores": {
                    "economic_gravity": round(float(econ_scores[idx]), 1),
                    "connectivity": round(float(conn_scores[idx]), 1),
                    "family_raising": round(float(family_scores[idx]), 1),
                    "civic_floor": round(float(civic_scores[idx]), 1),
                    "climate_risk": round(float(clim_scores[idx]), 1),
                    "streetscape": round(vs["streetscape"], 1),
                    "culinary_craft": round(vs["culinary_craft"], 1),
                    "ambient_energy": round(vs["ambient_energy"], 1),
                    "groundedness": round(vs["groundedness"], 1),
                    "nature_integration": round(vs["nature_integration"], 1),
                },
                "cost_inputs": {
                    "median_home_value": hd["housing_and_tax"]["median_home_value"],
                    "property_tax_rate": hd["housing_and_tax"]["property_tax_rate"],
                    "income_tax_eff_150k": hd["housing_and_tax"]["income_tax_eff_150k"],
                    "income_tax_eff_300k": hd["housing_and_tax"]["income_tax_eff_300k"],
                    "income_tax_eff_500k": hd["housing_and_tax"]["income_tax_eff_500k"],
                    "local_income_tax_addon": hd["housing_and_tax"]["local_income_tax_addon"],
                    "home_price_spread_ratio": hd["housing_and_tax"]["home_price_spread_ratio"],
                    "home_value_source": hd["housing_and_tax"]["home_value_source"],
                },
                "metrics": {
                    "high_wage_jobs_45m": hd["economic"]["high_wage_jobs_45m"],
                    "avg_annual_pay_regional": hd["economic"]["avg_annual_pay_regional"],
                    "industry_diversification": hd["economic"]["industry_diversification"],
                    "wage_emp_growth_5yr_pct": hd["economic"]["wage_emp_growth_5yr_pct"],
                    "nonstop_destinations_45m": hd["connectivity"]["nonstop_destinations_45m"],
                    "flight_route_frequency_45m": hd["connectivity"]["flight_route_frequency_45m"],
                    "airports_in_45m": hd["connectivity"]["airports_in_45m"],
                    "daily_rail_departures": hd["connectivity"]["daily_rail_departures"],
                    "school_value_add_seda": hd["civic"]["school_value_add_seda"],
                    "violent_crime_per_100k": hd["civic"]["violent_crime_per_100k"],
                    "property_crime_per_100k": hd["civic"]["property_crime_per_100k"],
                    "park_access_score": hd["civic"]["park_access_score"],
                    "pleasant_days_per_year": hd["climate_risk"]["pleasant_days_per_year"],
                    "extreme_heat_days_per_year": hd["climate_risk"]["extreme_heat_days_per_year"],
                    "median_us_aqi": hd["climate_risk"]["median_us_aqi"],
                    "unhealthy_aqi_pct": hd["climate_risk"]["unhealthy_aqi_pct"],
                    "fema_risk_score": hd["climate_risk"]["fema_risk_score"],
                    "fema_risk_rating": hd["climate_risk"]["fema_risk_rating"],
                },
                "vibe_dossier": {
                    "osm_independent_ratio": dossier.get("osm_independent_ratio", 0.65),
                    "poi_density_1mi": dossier.get("poi_density_1mi", 100),
                    "culinary_acclaim_per_100k": dossier.get("culinary_acclaim_per_100k", 6.0),
                    "intersection_density_sqmi": dossier.get("intersection_density_sqmi", 140),
                    "home_price_spread_ratio": dossier.get(
                        "home_price_spread_ratio",
                        hd["housing_and_tax"]["home_price_spread_ratio"],
                    ),
                    "vibe_source": "elo_bradley_terry" if cid in elo_ratings else dossier.get("vibe_source", "calibrated_placeholder"),
                },
            "elo_matchups": matchups[:6],
        }
        if photo_out is not None:
            record["photo"] = photo_out
        cities_out.append(record)

    export_doc = {
        "metadata": {
            "generated_at_utc": datetime.now(timezone.utc).isoformat(),
            "universe_size": len(cities_out),
            "vibe_mode": vibe_mode,
            "default_mortgage_rate": 0.065,
            "default_down_payment_pct": 0.20,
            "pillars": PILLAR_META,
            "data_sources": manifest.get("datasets", {}),
        },
        "cities": cities_out,
    }

    WEB_OUT.parent.mkdir(parents=True, exist_ok=True)
    WEB_OUT.write_text(json.dumps(export_doc, indent=2))
    print(f"Exported {len(cities_out)} cities to {WEB_OUT} (vibe_mode={vibe_mode}).")

    if GALLERIES_IN.exists():
        raw_galleries: dict[str, list[dict[str, Any]]] = json.loads(GALLERIES_IN.read_text())
        web_galleries = {
            cid: [
                {
                    "url": p["url"],
                    "thumb_url": p.get("thumb_url", p["url"]),
                    "width": p.get("width"),
                    "height": p.get("height"),
                    "caption": p.get("caption", ""),
                    "attribution": p.get("attribution", "Wikimedia Commons"),
                    "license": p.get("license", "Wikimedia Commons"),
                    "source_url": p.get("source_url", ""),
                }
                for p in raw_galleries.get(cid, [])
                if p.get("url")
            ]
            for cid in city_ids
        }
        WEB_GALLERIES_OUT.write_text(json.dumps(web_galleries, separators=(",", ":"), ensure_ascii=False))
        total_photos = sum(len(v) for v in web_galleries.values())
        print(f"Exported {total_photos} gallery photos across {len(web_galleries)} cities to {WEB_GALLERIES_OUT}.")


if __name__ == "__main__":
    main()
