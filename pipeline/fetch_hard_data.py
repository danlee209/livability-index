#!/usr/bin/env python3
"""
Phase 2: Hard Data Pipeline for Top 100 U.S. Cities & Suburbs Livability Index.

Pulls real public datasets with aggressive local caching in `pipeline/data/cache/`:
  1. Zillow Research ZHVI CSVs (Single-Family median home value + top/bottom tier spread)
  2. BLS QCEW Annual County CSVs (2019 & 2023: high-wage 45-min jobs, NAICS HHI, 5-yr growth)
  3. OpenFlights Airport & Route Dataset (nonstop destinations & frequency within 45-min drive)
  4. FEMA National Risk Index via ArcGIS FeatureServer (county composite & hazard risk scores)
  5. Open-Meteo Archive & Air Quality APIs (2023-2024 daily pleasant days & US AQI)
  6. Curated Reference Tables (state/local income tax, property tax, commuter rail, SEDA/FBI/TPL)

Outputs:
  - pipeline/data/hard_data.json
  - pipeline/data/data_sources.json
"""

from __future__ import annotations

import asyncio
import csv
import io
import json
import math
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
import numpy as np
import pandas as pd

from reference_data import (
    ANCHOR_METRO_CORE_COUNTIES,
    CIVIC_FLOOR_REF,
    DAILY_RAIL_DEPARTURES,
    FALLBACK_HOME_VALUE,
    LOCAL_INCOME_TAX_ADDON,
    PROPERTY_TAX_RATE,
    STATE_INCOME_TAX_RATES,
)

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
CACHE_DIR = DATA_DIR / "cache"
SEED_CSV = DATA_DIR / "seed_cities.csv"
HARD_DATA_OUT = DATA_DIR / "hard_data.json"
MANIFEST_OUT = DATA_DIR / "data_sources.json"

ZILLOW_SFR_URL = "https://files.zillowstatic.com/research/public_csvs/zhvi/City_zhvi_uc_sfr_tier_0.33_0.67_sm_sa_month.csv"
ZILLOW_TOP_URL = "https://files.zillowstatic.com/research/public_csvs/zhvi/City_zhvi_uc_sfrcondo_tier_0.67_1.0_sm_sa_month.csv"
ZILLOW_BOT_URL = "https://files.zillowstatic.com/research/public_csvs/zhvi/City_zhvi_uc_sfrcondo_tier_0.0_0.33_sm_sa_month.csv"
ZILLOW_COUNTY_MID_URL = "https://files.zillowstatic.com/research/public_csvs/zhvi/County_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv"
ZILLOW_COUNTY_TOP_URL = "https://files.zillowstatic.com/research/public_csvs/zhvi/County_zhvi_uc_sfrcondo_tier_0.67_1.0_sm_sa_month.csv"
ZILLOW_COUNTY_BOT_URL = "https://files.zillowstatic.com/research/public_csvs/zhvi/County_zhvi_uc_sfrcondo_tier_0.0_0.33_sm_sa_month.csv"
OPENFLIGHTS_AIRPORTS_URL = "https://raw.githubusercontent.com/jpatokal/openflights/master/data/airports.dat"
OPENFLIGHTS_ROUTES_URL = "https://raw.githubusercontent.com/jpatokal/openflights/master/data/routes.dat"
FEMA_ARCGIS_URL = "https://services.arcgis.com/XG15cJAlne2vxtgt/arcgis/rest/services/National_Risk_Index_Counties/FeatureServer/0/query"
BLS_QCEW_URL_TMPL = "https://data.bls.gov/cew/data/api/{year}/a/area/{fips}.csv"
OPEN_METEO_ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
OPEN_METEO_AQ_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"

HEADERS = {"User-Agent": "livability-index-pipeline/1.0 (research)"}


def haversine_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 3958.7613
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def download_cached(url: str, cache_path: Path, timeout: float = 45.0) -> Path:
    if cache_path.exists() and cache_path.stat().st_size > 0:
        return cache_path
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    with httpx.Client(timeout=timeout, follow_redirects=True, headers=HEADERS) as client:
        resp = client.get(url)
        resp.raise_for_status()
        cache_path.write_bytes(resp.content)
    return cache_path


# ---------------------------------------------------------------------------
# 1. Zillow ZHVI (Home Value + Interquartile Spread)
# ---------------------------------------------------------------------------
def load_zillow_data(seed_df: pd.DataFrame) -> tuple[dict[str, dict[str, Any]], dict[str, Any]]:
    print("[1/5] Loading Zillow ZHVI home values (City SFR + County SFR/Condo fallback)...")
    sfr_path = download_cached(ZILLOW_SFR_URL, CACHE_DIR / "zillow_sfr.csv")
    top_path = download_cached(ZILLOW_TOP_URL, CACHE_DIR / "zillow_top.csv")
    bot_path = download_cached(ZILLOW_BOT_URL, CACHE_DIR / "zillow_bot.csv")
    cmid_path = download_cached(ZILLOW_COUNTY_MID_URL, CACHE_DIR / "zillow_county_mid.csv")
    ctop_path = download_cached(ZILLOW_COUNTY_TOP_URL, CACHE_DIR / "zillow_county_top.csv")
    cbot_path = download_cached(ZILLOW_COUNTY_BOT_URL, CACHE_DIR / "zillow_county_bot.csv")

    def latest_city_map(path: Path) -> dict[tuple[str, str], float]:
        df = pd.read_csv(path, low_memory=False)
        date_cols = [c for c in df.columns if len(c) == 10 and c[4] == "-" and c[7] == "-"]
        recent_cols = date_cols[-6:]
        vals = df[recent_cols].ffill(axis=1).iloc[:, -1]
        out: dict[tuple[str, str], float] = {}
        for name, state, val in zip(df["RegionName"], df["State"], vals):
            if pd.notna(val) and isinstance(name, str) and isinstance(state, str):
                key = (name.strip().lower(), state.strip().upper())
                if key not in out:
                    out[key] = float(val)
        return out

    def latest_county_map(path: Path) -> dict[str, float]:
        df = pd.read_csv(path, low_memory=False)
        date_cols = [c for c in df.columns if len(c) == 10 and c[4] == "-" and c[7] == "-"]
        recent_cols = date_cols[-6:]
        vals = df[recent_cols].ffill(axis=1).iloc[:, -1]
        out: dict[str, float] = {}
        for sf, cf, val in zip(df["StateCodeFIPS"], df["MunicipalCodeFIPS"], vals):
            if pd.notna(val) and pd.notna(sf) and pd.notna(cf):
                fips = f"{int(sf):02d}{int(cf):03d}"
                out[fips] = float(val)
        return out

    sfr_map = latest_city_map(sfr_path)
    top_map = latest_city_map(top_path)
    bot_map = latest_city_map(bot_path)
    cmid_map = latest_county_map(cmid_path)
    ctop_map = latest_county_map(ctop_path)
    cbot_map = latest_county_map(cbot_path)

    # Known naming aliases between seed CSV and Zillow RegionName
    aliases = {
        ("st. louis", "MO"): ("saint louis", "MO"),
        ("st. petersburg", "FL"): ("saint petersburg", "FL"),
        ("st. paul", "MN"): ("saint paul", "MN"),
        ("st. louis park", "MN"): ("saint louis park", "MN"),
    }
    # Boroughs whose real-world market is represented by Zillow County SFR+Condo ZHVI
    county_preferred_ids = {"manhattan-ny", "brooklyn-ny", "queens-ny"}

    results: dict[str, dict[str, Any]] = {}
    live_count = 0
    spread_live_count = 0

    for row in seed_df.itertuples():
        key = (row.name.strip().lower(), row.state.strip().upper())
        alt = aliases.get(key)
        cfips = str(row.fips_county).zfill(5)

        if row.city_id in county_preferred_ids:
            val = cmid_map.get(cfips)
            top_v = ctop_map.get(cfips)
            bot_v = cbot_map.get(cfips)
            src = "live_zillow_county_sfrcondo" if val is not None else "curated_fallback_home_value"
        else:
            val = sfr_map.get(key) or (sfr_map.get(alt) if alt else None)
            top_v = top_map.get(key) or (top_map.get(alt) if alt else None)
            bot_v = bot_map.get(key) or (bot_map.get(alt) if alt else None)
            if val is not None:
                src = "live_zillow_zhvi_sfr"
            elif top_v is not None and bot_v is not None:
                val = 0.5 * (top_v + bot_v)
                src = "live_zillow_zhvi_tier_midpoint"
            elif cfips in cmid_map:
                val = cmid_map[cfips]
                top_v = top_v or ctop_map.get(cfips)
                bot_v = bot_v or cbot_map.get(cfips)
                src = "live_zillow_county_fallback"
            else:
                val = float(FALLBACK_HOME_VALUE.get(row.city_id, 520000))
                src = "curated_fallback_home_value"

        if src != "curated_fallback_home_value":
            live_count += 1
        else:
            val = float(FALLBACK_HOME_VALUE.get(row.city_id, 520000))

        if top_v is not None and bot_v is not None and bot_v > 0:
            spread_ratio = round(top_v / bot_v, 3)
            spread_live_count += 1
        else:
            spread_ratio = 2.05

        results[row.city_id] = {
            "median_home_value": round(val),
            "top_tier_home_value": round(top_v) if top_v else round(val * 1.45),
            "bottom_tier_home_value": round(bot_v) if bot_v else round(val * 0.70),
            "home_price_spread_ratio": spread_ratio,
            "home_value_source": src,
        }

    meta = {
        "source": "Zillow Research Public ZHVI CSVs (City SFR + County SFR/Condo for NYC boroughs)",
        "urls": [ZILLOW_SFR_URL, ZILLOW_TOP_URL, ZILLOW_BOT_URL, ZILLOW_COUNTY_MID_URL],
        "status": "live_api",
        "live_matched_cities": live_count,
        "spread_matched_cities": spread_live_count,
        "fallback_cities": len(seed_df) - live_count,
    }
    print(f"    Matched {live_count}/{len(seed_df)} cities from live Zillow ZHVI ({spread_live_count}/{len(seed_df)} with top/bottom spread).")
    return results, meta


# ---------------------------------------------------------------------------
# 2. BLS QCEW (Economic Gravity: Jobs, High-Wage Share, HHI, 5-Yr Growth)
# ---------------------------------------------------------------------------
async def fetch_one_qcew(
    client: httpx.AsyncClient, sem: asyncio.Semaphore, year: int, fips: str
) -> tuple[str, int, Path | None]:
    cache_path = CACHE_DIR / "bls_qcew" / f"{year}_{fips}.csv"
    if cache_path.exists() and cache_path.stat().st_size > 100:
        return fips, year, cache_path
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    url = BLS_QCEW_URL_TMPL.format(year=year, fips=fips)
    async with sem:
        for attempt in range(3):
            try:
                resp = await client.get(url)
                if resp.status_code == 200 and len(resp.content) > 100:
                    cache_path.write_bytes(resp.content)
                    return fips, year, cache_path
                if resp.status_code == 404:
                    return fips, year, None
            except Exception:
                await asyncio.sleep(0.5 * (attempt + 1))
    return fips, year, None


def parse_qcew_county(path: Path | None) -> dict[str, Any] | None:
    if path is None or not path.exists():
        return None
    try:
        df = pd.read_csv(path, dtype={"own_code": str, "industry_code": str, "agglvl_code": str})
    except Exception:
        return None

    # Private sector total: own_code == '5', industry_code == '10' (Total, all industries)
    priv_tot = df[(df["own_code"] == "5") & (df["industry_code"] == "10")]
    if priv_tot.empty:
        return None
    row_tot = priv_tot.iloc[0]
    total_emp = float(row_tot.get("annual_avg_emplvl", 0) or 0)
    avg_pay = float(row_tot.get("avg_annual_pay", 0) or 0)

    # NAICS supersectors (private, agglvl_code == '73' or 4-char codes 1011..1027)
    super_codes = ["1011", "1012", "1013", "1021", "1022", "1023", "1024", "1025", "1026"]
    high_wage_codes = {"1013", "1021", "1022", "1023", "1024"}
    sup = df[(df["own_code"] == "5") & (df["industry_code"].isin(super_codes))]

    sector_emps: dict[str, float] = {}
    high_wage_emp = 0.0
    for r in sup.itertuples():
        code = str(r.industry_code)
        emp = float(getattr(r, "annual_avg_emplvl", 0) or 0)
        if emp > 0:
            sector_emps[code] = emp
            if code in high_wage_codes:
                high_wage_emp += emp

    if high_wage_emp == 0 and total_emp > 0:
        high_wage_emp = total_emp * 0.45

    return {
        "total_emp": total_emp,
        "avg_pay": avg_pay,
        "high_wage_emp": high_wage_emp,
        "sector_emps": sector_emps,
    }


async def load_bls_qcew_data(seed_df: pd.DataFrame) -> tuple[dict[str, dict[str, Any]], dict[str, Any]]:
    print("[2/5] Fetching BLS QCEW county employment, industry HHI & 5-yr wage growth (2019 & 2023)...")
    needed_fips: set[str] = set(seed_df["fips_county"].astype(str).tolist())
    for counties in ANCHOR_METRO_CORE_COUNTIES.values():
        needed_fips.update(counties)

    sem = asyncio.Semaphore(10)
    async with httpx.AsyncClient(timeout=30.0, follow_redirects=True, headers=HEADERS) as client:
        tasks = []
        for fips in sorted(needed_fips):
            tasks.append(fetch_one_qcew(client, sem, 2023, fips))
            tasks.append(fetch_one_qcew(client, sem, 2019, fips))
        fetched = await asyncio.gather(*tasks)

    parsed: dict[tuple[str, int], dict[str, Any]] = {}
    for fips, year, path in fetched:
        p = parse_qcew_county(path)
        if p is not None:
            parsed[(fips, year)] = p

    results: dict[str, dict[str, Any]] = {}
    live_count = 0

    for row in seed_df.itertuples():
        own_fips = str(row.fips_county)
        metro_counties = list(
            dict.fromkeys([own_fips] + ANCHOR_METRO_CORE_COUNTIES.get(row.anchor_metro, []))
        )

        tot_emp_23 = 0.0
        hw_emp_23 = 0.0
        weighted_pay_23 = 0.0
        tot_emp_19 = 0.0
        weighted_pay_19 = 0.0
        agg_sectors: dict[str, float] = {}
        counties_found = 0

        for cf in metro_counties:
            d23 = parsed.get((cf, 2023))
            d19 = parsed.get((cf, 2019))
            if d23:
                counties_found += 1
                tot_emp_23 += d23["total_emp"]
                hw_emp_23 += d23["high_wage_emp"]
                weighted_pay_23 += d23["total_emp"] * d23["avg_pay"]
                for k, v in d23["sector_emps"].items():
                    agg_sectors[k] = agg_sectors.get(k, 0.0) + v
            if d19:
                tot_emp_19 += d19["total_emp"]
                weighted_pay_19 += d19["total_emp"] * d19["avg_pay"]

        if counties_found > 0 and tot_emp_23 > 0:
            live_count += 1
            avg_pay_23 = weighted_pay_23 / tot_emp_23
            # Weight high-wage jobs slightly by regional wage premium relative to $68k US avg
            wage_factor = max(0.75, min(1.55, avg_pay_23 / 68000.0))
            high_wage_jobs_45m = round(hw_emp_23 * wage_factor)

            # Industry diversification: 1 - HHI across NAICS supersectors
            sec_sum = sum(agg_sectors.values())
            if sec_sum > 0:
                shares = [v / sec_sum for v in agg_sectors.values()]
                hhi = sum(s * s for s in shares)
            else:
                hhi = 0.18
            diversification = round(1.0 - hhi, 4)

            if tot_emp_19 > 0:
                avg_pay_19 = weighted_pay_19 / tot_emp_19
                emp_growth = (tot_emp_23 - tot_emp_19) / tot_emp_19
                wage_growth = (avg_pay_23 - avg_pay_19) / avg_pay_19
                combined_5yr_growth = round((emp_growth * 0.55 + wage_growth * 0.45) * 100.0, 2)
            else:
                combined_5yr_growth = 18.0
            src = "live_bls_qcew_2019_2023"
        else:
            high_wage_jobs_45m = 180000
            diversification = 0.81
            combined_5yr_growth = 15.0
            avg_pay_23 = 68000.0
            src = "fallback_economic_estimate"

        results[row.city_id] = {
            "high_wage_jobs_45m": high_wage_jobs_45m,
            "avg_annual_pay_regional": round(avg_pay_23),
            "industry_diversification": diversification,
            "wage_emp_growth_5yr_pct": combined_5yr_growth,
            "economic_source": src,
        }

    meta = {
        "source": "Bureau of Labor Statistics QCEW Annual County CSV API (2019 & 2023)",
        "url_template": BLS_QCEW_URL_TMPL,
        "status": "live_api",
        "counties_fetched": len(needed_fips),
        "live_matched_cities": live_count,
        "fallback_cities": len(seed_df) - live_count,
    }
    print(f"    Matched {live_count}/100 cities from live BLS QCEW across {len(needed_fips)} counties.")
    return results, meta


# ---------------------------------------------------------------------------
# 3. OpenFlights Airport & Route Connectivity (45-min Drive Reach)
# ---------------------------------------------------------------------------
def load_flight_connectivity(seed_df: pd.DataFrame) -> tuple[dict[str, dict[str, Any]], dict[str, Any]]:
    print("[3/5] Loading OpenFlights airport & nonstop route data (45-min radius reach)...")
    airports_path = download_cached(OPENFLIGHTS_AIRPORTS_URL, CACHE_DIR / "openflights_airports.dat")
    routes_path = download_cached(OPENFLIGHTS_ROUTES_URL, CACHE_DIR / "openflights_routes.dat")

    us_airports: dict[str, tuple[float, float, str]] = {}
    with airports_path.open("r", encoding="utf-8", errors="replace") as f:
        for row in csv.reader(f):
            if len(row) < 8:
                continue
            country = row[3]
            iata = row[4].strip()
            if country == "United States" and len(iata) == 3 and iata != "\\N":
                try:
                    us_airports[iata] = (float(row[6]), float(row[7]), row[1])
                except ValueError:
                    pass

    # Map airport IATA -> set of unique destinations & total carrier-route frequencies
    dests_by_ap: dict[str, set[str]] = {}
    routes_by_ap: dict[str, int] = {}
    with routes_path.open("r", encoding="utf-8", errors="replace") as f:
        for row in csv.reader(f):
            if len(row) < 6:
                continue
            src_ap = row[2].strip()
            dst_ap = row[4].strip()
            if src_ap in us_airports and len(dst_ap) == 3 and dst_ap != "\\N":
                dests_by_ap.setdefault(src_ap, set()).add(dst_ap)
                routes_by_ap[src_ap] = routes_by_ap.get(src_ap, 0) + 1

    results: dict[str, dict[str, Any]] = {}
    for row in seed_df.itertuples():
        # Include all commercial airports within 40 miles (~45-min drive) + designated nearest_hub_airport
        nearby_dests: set[str] = set()
        total_route_freq = 0
        nearby_hubs: list[str] = []

        for iata, (alat, alon, _aname) in us_airports.items():
            if iata not in dests_by_ap:
                continue
            dist = haversine_miles(row.lat, row.lon, alat, alon)
            if dist <= 40.0 or iata == row.nearest_hub_airport:
                weight = 1.0 if dist <= 32.0 else 0.72
                if iata == row.nearest_hub_airport and dist > 40.0:
                    weight = 0.55
                nearby_dests.update(dests_by_ap[iata])
                total_route_freq += int(routes_by_ap[iata] * weight)
                if len(dests_by_ap[iata]) >= 15:
                    nearby_hubs.append(iata)

        rail_deps = DAILY_RAIL_DEPARTURES.get(row.city_id, 0)
        results[row.city_id] = {
            "nonstop_destinations_45m": len(nearby_dests),
            "flight_route_frequency_45m": total_route_freq,
            "airports_in_45m": sorted(set(nearby_hubs))[:4],
            "daily_rail_departures": rail_deps,
            "flight_source": "live_openflights_routes",
            "rail_source": "curated_reference_gtfs_amtrak",
        }

    meta = {
        "source": "OpenFlights Commercial Airport & Nonstop Route Dataset + Curated Rail Frequency",
        "urls": [OPENFLIGHTS_AIRPORTS_URL, OPENFLIGHTS_ROUTES_URL],
        "status": "live_api_plus_curated_rail",
        "live_matched_cities": len(seed_df),
    }
    print(f"    Computed 45-min nonstop flight reach for {len(results)}/100 cities.")
    return results, meta


# ---------------------------------------------------------------------------
# 4. FEMA National Risk Index (ArcGIS FeatureServer Batch Query)
# ---------------------------------------------------------------------------
def load_fema_nri(seed_df: pd.DataFrame) -> tuple[dict[str, dict[str, Any]], dict[str, Any]]:
    print("[4/5] Fetching FEMA National Risk Index county hazard scores...")
    cache_path = CACHE_DIR / "fema_nri_counties.json"
    unique_fips = sorted(set(seed_df["fips_county"].astype(str).tolist()))

    fema_by_fips: dict[str, Any] = (
        json.loads(cache_path.read_text())
        if cache_path.exists() and cache_path.stat().st_size > 10
        else {}
    )
    missing_fips = [f for f in unique_fips if f not in fema_by_fips]
    if missing_fips:
        with httpx.Client(timeout=30.0, follow_redirects=True, headers=HEADERS) as client:
            for i in range(0, len(missing_fips), 60):
                chunk = missing_fips[i : i + 60]
                in_clause = ",".join(f"'{f}'" for f in chunk)
                params = {
                    "where": f"STCOFIPS IN ({in_clause})",
                    "outFields": "STCOFIPS,RISK_SCORE,RISK_RATNG,IFLD_RISKS,CFLD_RISKS,WFIR_RISKS,HRCN_RISKS,HWAV_RISKS",
                    "returnGeometry": "false",
                    "f": "json",
                }
                resp = client.get(FEMA_ARCGIS_URL, params=params)
                resp.raise_for_status()
                data = resp.json()
                for feat in data.get("features", []):
                    attrs = feat.get("attributes", {})
                    fips = str(attrs.get("STCOFIPS", "")).zfill(5)
                    fema_by_fips[fips] = attrs
        if fema_by_fips:
            cache_path.write_text(json.dumps(fema_by_fips, indent=2))

    results: dict[str, dict[str, Any]] = {}
    live_count = 0
    for row in seed_df.itertuples():
        fips = str(row.fips_county).zfill(5)
        attrs = fema_by_fips.get(fips)
        if attrs and attrs.get("RISK_SCORE") is not None:
            live_count += 1
            results[row.city_id] = {
                "fema_risk_score": round(float(attrs["RISK_SCORE"]), 2),
                "fema_risk_rating": attrs.get("RISK_RATNG", "Moderate"),
                "fema_hazards": {
                    "river_flood": round(float(attrs.get("IFLD_RISKS") or 0), 1),
                    "coastal_flood": round(float(attrs.get("CFLD_RISKS") or 0), 1),
                    "wildfire": round(float(attrs.get("WFIR_RISKS") or 0), 1),
                    "hurricane": round(float(attrs.get("HRCN_RISKS") or 0), 1),
                    "heat_wave": round(float(attrs.get("HWAV_RISKS") or 0), 1),
                },
                "fema_source": "live_fema_nri_arcgis",
            }
        else:
            results[row.city_id] = {
                "fema_risk_score": 55.0,
                "fema_risk_rating": "Relatively Moderate",
                "fema_hazards": {
                    "river_flood": 45.0,
                    "coastal_flood": 0.0,
                    "wildfire": 25.0,
                    "hurricane": 15.0,
                    "heat_wave": 40.0,
                },
                "fema_source": "fallback_fema_estimate",
            }

    meta = {
        "source": "FEMA National Risk Index (Official ArcGIS FeatureServer)",
        "url": FEMA_ARCGIS_URL,
        "status": "live_api",
        "live_matched_cities": live_count,
        "fallback_cities": len(seed_df) - live_count,
    }
    print(f"    Matched {live_count}/100 cities from live FEMA National Risk Index.")
    return results, meta


# ---------------------------------------------------------------------------
# 5. Open-Meteo Historical Weather (Pleasant Days) & US AQI
# ---------------------------------------------------------------------------
def load_climate_and_aqi(seed_df: pd.DataFrame) -> tuple[dict[str, dict[str, Any]], dict[str, Any]]:
    print("[5/5] Fetching Open-Meteo 2023-2024 daily weather (pleasant outdoor days) & US AQI...")
    climate_cache = CACHE_DIR / "open_meteo_climate.json"
    aqi_cache = CACHE_DIR / "open_meteo_aqi.json"

    climate_data: dict[str, dict[str, Any]] = (
        json.loads(climate_cache.read_text()) if climate_cache.exists() else {}
    )
    aqi_data: dict[str, dict[str, Any]] = (
        json.loads(aqi_cache.read_text()) if aqi_cache.exists() else {}
    )

    rows = list(seed_df.itertuples())
    batch_size = 10

    with httpx.Client(timeout=45.0, follow_redirects=True, headers=HEADERS) as client:
        # 5a. Historical Daily Weather (2023-01-01 to 2024-12-31 -> 2 full years averaged)
        missing_clim = [r for r in rows if r.city_id not in climate_data]
        for i in range(0, len(missing_clim), batch_size):
            batch = missing_clim[i : i + batch_size]
            lats = ",".join(f"{r.lat:.4f}" for r in batch)
            lons = ",".join(f"{r.lon:.4f}" for r in batch)
            params = {
                "latitude": lats,
                "longitude": lons,
                "start_date": "2023-01-01",
                "end_date": "2024-12-31",
                "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum",
                "temperature_unit": "fahrenheit",
                "precipitation_unit": "inch",
                "timezone": "UTC",
            }
            for attempt in range(4):
                try:
                    resp = client.get(OPEN_METEO_ARCHIVE_URL, params=params)
                    if resp.status_code == 429:
                        time.sleep(2.5 * (attempt + 1))
                        continue
                    resp.raise_for_status()
                    payload = resp.json()
                    items = payload if isinstance(payload, list) else [payload]
                    for r, item in zip(batch, items):
                        daily = item.get("daily", {})
                        tmax = daily.get("temperature_2m_max", [])
                        tmin = daily.get("temperature_2m_min", [])
                        prec = daily.get("precipitation_sum", [])
                        n_days = max(len(tmax), 1)
                        pleasant = 0
                        extreme_heat = 0
                        for hi, lo, pr in zip(tmax, tmin, prec):
                            if hi is None or lo is None or pr is None:
                                continue
                            # Pleasant outdoor day: high 55-80F, low >= 36F, precip <= 0.10 in
                            if 55.0 <= hi <= 80.0 and lo >= 36.0 and pr <= 0.10:
                                pleasant += 1
                            if hi >= 95.0:
                                extreme_heat += 1
                        # Scale to annual days (365.25)
                        scale = 365.25 / n_days
                        climate_data[r.city_id] = {
                            "pleasant_days_per_year": round(pleasant * scale, 1),
                            "extreme_heat_days_per_year": round(extreme_heat * scale, 1),
                            "avg_annual_precip_in": round(
                                sum(p for p in prec if p is not None) * scale, 1
                            ),
                            "climate_source": "live_open_meteo_2023_2024",
                        }
                    break
                except Exception as e:
                    if attempt == 3:
                        print(f"    Warning: climate batch {i} failed: {e}")
                    time.sleep(1.5 * (attempt + 1))
            time.sleep(0.35)
        climate_cache.write_text(json.dumps(climate_data, indent=2))

        # 5b. Air Quality (past 90 days hourly US AQI -> median & unhealthy hours %)
        missing_aqi = [r for r in rows if r.city_id not in aqi_data]
        for i in range(0, len(missing_aqi), batch_size):
            batch = missing_aqi[i : i + batch_size]
            lats = ",".join(f"{r.lat:.4f}" for r in batch)
            lons = ",".join(f"{r.lon:.4f}" for r in batch)
            params = {
                "latitude": lats,
                "longitude": lons,
                "hourly": "us_aqi",
                "past_days": 90,
                "forecast_days": 1,
            }
            for attempt in range(4):
                try:
                    resp = client.get(OPEN_METEO_AQ_URL, params=params)
                    if resp.status_code == 429:
                        time.sleep(2.5 * (attempt + 1))
                        continue
                    resp.raise_for_status()
                    payload = resp.json()
                    items = payload if isinstance(payload, list) else [payload]
                    for r, item in zip(batch, items):
                        vals = [v for v in item.get("hourly", {}).get("us_aqi", []) if v is not None]
                        if vals:
                            arr = np.array(vals, dtype=float)
                            med_aqi = float(np.median(arr))
                            unhealthy_pct = float(np.mean(arr >= 100.0) * 100.0)
                            aqi_data[r.city_id] = {
                                "median_us_aqi": round(med_aqi, 1),
                                "unhealthy_aqi_pct": round(unhealthy_pct, 2),
                                "aqi_source": "live_open_meteo_aqi_90d",
                            }
                    break
                except Exception as e:
                    if attempt == 3:
                        print(f"    Warning: AQI batch {i} failed: {e}")
                    time.sleep(1.5 * (attempt + 1))
            time.sleep(0.35)
        aqi_cache.write_text(json.dumps(aqi_data, indent=2))

    results: dict[str, dict[str, Any]] = {}
    clim_live = 0
    aqi_live = 0
    for r in rows:
        c = climate_data.get(r.city_id)
        a = aqi_data.get(r.city_id)
        if c:
            clim_live += 1
        else:
            c = {
                "pleasant_days_per_year": 135.0,
                "extreme_heat_days_per_year": 12.0,
                "avg_annual_precip_in": 38.0,
                "climate_source": "fallback_climate_estimate",
            }
        if a:
            aqi_live += 1
        else:
            a = {
                "median_us_aqi": 36.0,
                "unhealthy_aqi_pct": 0.5,
                "aqi_source": "fallback_aqi_estimate",
            }
        results[r.city_id] = {**c, **a}

    meta = {
        "source": "Open-Meteo ERA5 Historical Weather (2023-2024) & CAMS Air Quality API",
        "urls": [OPEN_METEO_ARCHIVE_URL, OPEN_METEO_AQ_URL],
        "status": "live_api",
        "climate_live_cities": clim_live,
        "aqi_live_cities": aqi_live,
    }
    print(f"    Fetched live climate ({clim_live}/100) and US AQI ({aqi_live}/100) from Open-Meteo.")
    return results, meta


# ---------------------------------------------------------------------------
# Main Assembly
# ---------------------------------------------------------------------------
async def main() -> None:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    seed_df = pd.read_csv(SEED_CSV, dtype={"fips_place": str, "fips_county": str})
    assert len(seed_df) >= 100, f"Expected >= 100 cities, found {len(seed_df)}"

    zillow_data, zillow_meta = load_zillow_data(seed_df)
    bls_data, bls_meta = await load_bls_qcew_data(seed_df)
    flight_data, flight_meta = load_flight_connectivity(seed_df)
    fema_data, fema_meta = load_fema_nri(seed_df)
    climate_data, climate_meta = load_climate_and_aqi(seed_df)

    assembled: dict[str, dict[str, Any]] = {}
    for row in seed_df.itertuples():
        cid = row.city_id
        seda, violent_crime, prop_crime, park_score = CIVIC_FLOOR_REF[cid]
        st_150, st_300, st_500 = STATE_INCOME_TAX_RATES[row.state]
        local_inc = LOCAL_INCOME_TAX_ADDON.get(cid, 0.0)
        prop_tax = PROPERTY_TAX_RATE[cid]

        assembled[cid] = {
            "city_id": cid,
            "name": row.name,
            "state": row.state,
            "archetype": row.archetype,
            "fips_place": row.fips_place,
            "fips_county": row.fips_county,
            "lat": float(row.lat),
            "lon": float(row.lon),
            "nearest_hub_airport": row.nearest_hub_airport,
            "anchor_metro": row.anchor_metro,
            "housing_and_tax": {
                **zillow_data[cid],
                "property_tax_rate": prop_tax,
                "income_tax_eff_150k": round(st_150 + local_inc, 4),
                "income_tax_eff_300k": round(st_300 + local_inc, 4),
                "income_tax_eff_500k": round(st_500 + local_inc, 4),
                "local_income_tax_addon": local_inc,
            },
            "economic": bls_data[cid],
            "connectivity": flight_data[cid],
            "civic": {
                "school_value_add_seda": seda,
                "violent_crime_per_100k": violent_crime,
                "property_crime_per_100k": prop_crime,
                "park_access_score": park_score,
                "civic_source": "curated_reference_seda_fbi_tpl",
            },
            "climate_risk": {
                **climate_data[cid],
                **fema_data[cid],
            },
        }

    HARD_DATA_OUT.write_text(json.dumps(assembled, indent=2))

    manifest = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "universe_size": len(assembled),
        "datasets": {
            "housing_zhvi": zillow_meta,
            "economic_bls_qcew": bls_meta,
            "connectivity_flights_rail": flight_meta,
            "physical_risk_fema_nri": fema_meta,
            "climate_aqi_open_meteo": climate_meta,
            "civic_floor_reference": {
                "source": "Curated Reference Table (Stanford SEDA, FBI UCR/NIBRS, Trust for Public Land ParkScore)",
                "status": "curated_reference",
                "cities": len(assembled),
                "note": "Flagged fallback/reference proxy until bulk SEDA/FBI/TPL parquet extracts are wired.",
            },
            "tax_schedules_reference": {
                "source": "Curated 2025/2026 State+Local Effective Income Tax & Municipal Property Tax Tables",
                "status": "curated_reference",
                "cities": len(assembled),
                "note": "Effective MFJ income tax rates at $150k/$300k/$500k plus municipal EIT/county property tax rates.",
            },
        },
    }
    MANIFEST_OUT.write_text(json.dumps(manifest, indent=2))
    print(f"\nWrote {HARD_DATA_OUT} and {MANIFEST_OUT} successfully.")


if __name__ == "__main__":
    asyncio.run(main())
