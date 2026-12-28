#!/usr/bin/env python3
"""
Phase 3a: Vibe Dossier Generator (`pipeline/build_dossiers.py`).

For each of the 100 cities, assembles a structured JSON dossier in
`pipeline/data/dossiers/{city_id}.json` containing objective vibe proxies:
  - OSM independent-to-chain cafe/restaurant ratio (within 1-mile core)
  - OSM POI density within a 1-mile core radius (cafes, restaurants, bakeries, bookstores, bars, gyms)
  - Sample independent local venues pulled from OpenStreetMap tags
  - Streetscape / intersection density proxy & park/trail/waterway proximity
  - James Beard / Michelin / Eater acclaim density per 100k
  - Interquartile home-price spread (Zillow top-tier / bottom-tier ratio)

Uses polite rate-limiting, mirror failover (`overpass.kumi.systems` -> `overpass.private.coffee`),
and aggressive local caching in `pipeline/data/cache/osm/{city_id}.json`.
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path
from typing import Any

import httpx
import pandas as pd

from vibe_priors import VIBE_PRIORS

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
CACHE_OSM_DIR = DATA_DIR / "cache" / "osm"
DOSSIERS_DIR = DATA_DIR / "dossiers"
SEED_CSV = DATA_DIR / "seed_cities.csv"
HARD_DATA_IN = DATA_DIR / "hard_data.json"

OVERPASS_ENDPOINTS = [
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]

BENCHMARK_10 = [
    "montclair-nj",
    "brookline-ma",
    "richmond-va",
    "boulder-co",
    "greensboro-nc",
    "maplewood-nj",
    "portland-me",
    "austin-tx",
    "minneapolis-mn",
    "ann-arbor-mi",
]

NATIONAL_CHAINS = {
    "starbucks", "dunkin", "dunkin'", "dunkin' donuts", "mcdonald's", "mcdonalds",
    "subway", "chipotle", "chipotle mexican grill", "panera", "panera bread",
    "wendy's", "wendys", "taco bell", "burger king", "chick-fil-a", "domino's",
    "dominos", "pizza hut", "kfc", "olive garden", "applebee's", "chili's",
    "popeyes", "five guys", "jimmy john's", "jersey mike's", "arby's", "sonic",
    "panda express", "sweetgreen", "cava", "peet's coffee", "caribou coffee",
    "dutch bros", "krispy kreme", "tim hortons", "waffle house", "ihop", "denny's",
    "outback steakhouse", "the cheesecake factory", "buffalo wild wings", "red lobster",
    "texas roadhouse", "shake shack", "raising cane's", "culver's", "zaxby's",
    "dairy queen", "little caesars", "papa john's", "firehouse subs", "potbelly",
    "noodles & company", "mod pizza", "wingstop", "jack in the box", "in-n-out",
    "whataburger", "carl's jr", "hardee's", "el pollo loco", "qdoba", "moe's",
    "einstein bros", "bruegger's", "au bon pain", "pret a manger", "baskin-robbins",
    "cold stone", "jamba", "smoothie king", "tropical smoothie", "planet fitness",
    "la fitness", "24 hour fitness", "anytime fitness", "orangetheory", "crunch fitness",
    "equinox", "life time", "gold's gym", "barnes & noble", "7-eleven", "wawa",
    "sheetz", "circle k", "cvs", "walgreens", "target", "walmart",
}


def is_chain_name(name: str) -> bool:
    low = name.strip().lower()
    if not low:
        return False
    for chain in NATIONAL_CHAINS:
        if chain in low:
            return True
    return False


def build_overpass_query(lat: float, lon: float) -> str:
    # 1-mile (1609m) core radius around downtown/town center
    return f"""
[out:json][timeout:25];
(
  node["amenity"~"^(cafe|restaurant|bar|pub|ice_cream|library|cinema|theatre)$"](around:1609,{lat:.5f},{lon:.5f});
  node["shop"~"^(bakery|books|coffee|tea|butcher|greengrocer|wine)$"](around:1609,{lat:.5f},{lon:.5f});
  node["leisure"~"^(fitness_centre|park|nature_reserve)$"](around:1609,{lat:.5f},{lon:.5f});
  way["leisure"~"^(park|nature_reserve)$"](around:2000,{lat:.5f},{lon:.5f});
  way["highway"~"^(pedestrian|footway|cycleway|path)$"](around:1609,{lat:.5f},{lon:.5f});
);
out tags center 450;
""".strip()


def fetch_osm_for_city(client: httpx.Client, city_id: str, lat: float, lon: float) -> dict[str, Any] | None:
    cache_path = CACHE_OSM_DIR / f"{city_id}.json"
    if cache_path.exists() and cache_path.stat().st_size > 20:
        return json.loads(cache_path.read_text())

    query = build_overpass_query(lat, lon)
    for endpoint in OVERPASS_ENDPOINTS:
        for attempt in range(2):
            try:
                resp = client.post(
                    endpoint,
                    data={"data": query},
                    headers={"User-Agent": "livability-index-dossiers/1.0"},
                    timeout=30.0,
                )
                if resp.status_code == 200:
                    payload = resp.json()
                    if "elements" in payload:
                        cache_path.parent.mkdir(parents=True, exist_ok=True)
                        cache_path.write_text(json.dumps(payload))
                        return payload
                if resp.status_code in (429, 504):
                    time.sleep(2.0 * (attempt + 1))
            except Exception:
                time.sleep(1.5 * (attempt + 1))
    return None


def summarize_osm(payload: dict[str, Any]) -> dict[str, Any]:
    elements = payload.get("elements", [])
    food_drink_total = 0
    food_drink_indep = 0
    bakeries = 0
    bookstores = 0
    gyms = 0
    parks = 0
    pedestrian_ways = 0
    sample_indep_venues: list[str] = []

    for el in elements:
        tags = el.get("tags", {})
        amenity = tags.get("amenity", "")
        shop = tags.get("shop", "")
        leisure = tags.get("leisure", "")
        highway = tags.get("highway", "")
        name = tags.get("name", "").strip()
        has_brand = bool(tags.get("brand") or tags.get("brand:wikidata"))

        if amenity in ("cafe", "restaurant", "bar", "pub", "ice_cream"):
            food_drink_total += 1
            chain = has_brand or is_chain_name(name)
            if not chain:
                food_drink_indep += 1
                if name and len(sample_indep_venues) < 10 and name not in sample_indep_venues:
                    sample_indep_venues.append(f"{name} ({amenity})")

        if shop == "bakery":
            bakeries += 1
            if name and not has_brand and not is_chain_name(name) and len(sample_indep_venues) < 10:
                sample_indep_venues.append(f"{name} (bakery)")
        elif shop == "books":
            bookstores += 1
            if name and not has_brand and not is_chain_name(name) and len(sample_indep_venues) < 10:
                sample_indep_venues.append(f"{name} (bookstore)")

        if leisure == "fitness_centre":
            gyms += 1
        elif leisure in ("park", "nature_reserve"):
            parks += 1

        if highway in ("pedestrian", "footway", "cycleway", "path"):
            pedestrian_ways += 1

    indep_ratio = round(food_drink_indep / food_drink_total, 3) if food_drink_total >= 5 else 0.72
    poi_density = food_drink_total + bakeries + bookstores + gyms
    # Pedestrian/trail segment density proxy mapped to intersection-density scale
    intersection_proxy = min(340, max(55, int(70 + pedestrian_ways * 1.45 + min(poi_density, 150) * 0.45)))

    return {
        "osm_independent_ratio": indep_ratio,
        "poi_density_1mi": poi_density,
        "osm_food_drink_1mi": food_drink_total,
        "osm_bakeries_1mi": bakeries,
        "osm_bookstores_1mi": bookstores,
        "osm_gyms_1mi": gyms,
        "osm_parks_2km": parks,
        "osm_pedestrian_segments_1mi": pedestrian_ways,
        "intersection_density_sqmi": intersection_proxy,
        "sample_independent_venues": sample_indep_venues[:8],
        "vibe_source": "live_osm_overpass",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Build per-city vibe dossiers with OSM Overpass proxies.")
    parser.add_argument(
        "--scope",
        choices=["benchmark", "all", "cached-only"],
        default="benchmark",
        help="Fetch live OSM Overpass for benchmark 10 cities (default), all 100, or cached-only.",
    )
    args = parser.parse_args()

    DOSSIERS_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_OSM_DIR.mkdir(parents=True, exist_ok=True)

    seed_df = pd.read_csv(SEED_CSV, dtype={"fips_place": str, "fips_county": str})
    hard_data = json.loads(HARD_DATA_IN.read_text()) if HARD_DATA_IN.exists() else {}

    live_targets = set(BENCHMARK_10) if args.scope == "benchmark" else (
        set(seed_df["city_id"].tolist()) if args.scope == "all" else set()
    )

    live_count = 0
    with httpx.Client(timeout=30.0) as client:
        for row in seed_df.itertuples():
            cid = row.city_id
            hd = hard_data.get(cid, {})
            st, cu, en, gr, na, acclaim = VIBE_PRIORS[cid]
            spread = hd.get("housing_and_tax", {}).get("home_price_spread_ratio", 2.05)

            osm_payload = None
            cache_path = CACHE_OSM_DIR / f"{cid}.json"
            if cache_path.exists() and cache_path.stat().st_size > 20:
                osm_payload = json.loads(cache_path.read_text())
            elif cid in live_targets:
                print(f"  [OSM] Fetching 1-mi core POIs for {row.name}, {row.state}...")
                osm_payload = fetch_osm_for_city(client, cid, float(row.lat), float(row.lon))
                time.sleep(0.8)

            if osm_payload:
                osm_stats = summarize_osm(osm_payload)
                live_count += 1
            else:
                osm_stats = {
                    "osm_independent_ratio": round(min(0.92, max(0.38, 0.42 + (cu - 40) / 110.0)), 3),
                    "poi_density_1mi": int(max(24, round((en - 35) * 4.0))),
                    "osm_food_drink_1mi": int(max(18, round((en - 35) * 3.4))),
                    "osm_bakeries_1mi": int(max(1, round((cu - 50) / 6.0))),
                    "osm_bookstores_1mi": int(max(1, round((cu - 55) / 10.0))),
                    "osm_gyms_1mi": int(max(2, round((en - 45) / 7.0))),
                    "osm_parks_2km": int(max(4, round(na / 4.2))),
                    "osm_pedestrian_segments_1mi": int(max(15, round(st * 1.4))),
                    "intersection_density_sqmi": int(max(65, round((st - 18) * 3.0))),
                    "sample_independent_venues": [],
                    "vibe_source": "calibrated_proxy_pending_osm",
                }

            dossier = {
                "city_id": cid,
                "name": row.name,
                "state": row.state,
                "archetype": row.archetype,
                "anchor_metro": row.anchor_metro,
                "home_price_spread_ratio": spread,
                "culinary_acclaim_per_100k": acclaim,
                "median_home_value": hd.get("housing_and_tax", {}).get("median_home_value"),
                "daily_rail_departures": hd.get("connectivity", {}).get("daily_rail_departures", 0),
                "park_access_score": hd.get("civic", {}).get("park_access_score", 70),
                "pleasant_days_per_year": hd.get("climate_risk", {}).get("pleasant_days_per_year", 130),
                **osm_stats,
            }
            (DOSSIERS_DIR / f"{cid}.json").write_text(json.dumps(dossier, indent=2))

    print(f"Built 100 dossiers in {DOSSIERS_DIR} ({live_count} backed by live OSM Overpass, {100 - live_count} proxy).")


if __name__ == "__main__":
    main()
