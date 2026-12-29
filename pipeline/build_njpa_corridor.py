#!/usr/bin/env python3
"""
Builds `web/public/data/njpa_corridor.json` containing ALL 57 notable NJ & PA
towns within ~95 miles of Midtown Manhattan (22 from the Top 200 Index + 35
additional regional rail, shore, river, Bucks/Chester/Montco, and Lehigh Valley
towns worth exploring).

Uses live cached Zillow ZHVI (`zillow_sfr.csv`) for real single-family home
prices, real NJ/PA state + local income tax schedules, municipal property tax
rates, exact distance to Midtown NYC, and curated qualitative profiles.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import pandas as pd

from export_json import compute_beach_access_score

BASE_DIR = Path(__file__).resolve().parent
CACHE_DIR = BASE_DIR / "data" / "cache"
CITIES_JSON = BASE_DIR.parent / "web" / "public" / "data" / "cities.json"
NJPA_ELO_JSON = BASE_DIR / "data" / "elo_njpa_results.json"
OUT_JSON = BASE_DIR.parent / "web" / "public" / "data" / "njpa_corridor.json"

MIDTOWN_LAT, MIDTOWN_LON = 40.7580, -73.9855

# NJ & PA effective state income tax at 150k / 300k / 500k (MFJ)
STATE_TAX = {
    "NJ": (0.038, 0.054, 0.066),
    "PA": (0.0307, 0.0307, 0.0307),
}


def haversine_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 3958.7613
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


# 35 additional NJ & PA towns (beyond the 22 already in cities.json)
EXTRA_NJPA_TOWNS: list[dict[str, Any]] = [
    # --- Essex / Union / Morris NJ ---
    {
        "city_id": "glen-ridge-nj", "name": "Glen Ridge", "state": "NJ",
        "lat": 40.8054, "lon": -74.2038, "prop_tax": 0.0258, "local_tax": 0.0,
        "sub_region": "Essex County", "rail_line": "NJT Montclair-Boonton",
        "commute_label": "~36m to Penn Station", "est_quality": 69.2, "est_young_kids": 86.0, "est_streetscape": 84.0,
        "tagline": "Gas-lit historic avenues tucked right between Montclair and Bloomfield.",
        "summary": "Tiny, architecturally cohesive 1.3-sq-mi borough with original gas streetlamps, top schools, and instant walkability to Montclair's dining.",
        "tradeoff": "Minimal commercial strip of its own and high Essex County property taxes (~2.58%).",
        "tags": ["Gas-Lit Streets", "Top Schools", "Next to Montclair"],
    },
    {
        "city_id": "chatham-nj", "name": "Chatham", "state": "NJ",
        "lat": 40.7409, "lon": -74.3838, "prop_tax": 0.0185, "local_tax": 0.0,
        "sub_region": "Morris County", "rail_line": "NJT Morris & Essex (Midtown Direct)",
        "commute_label": "~44m to Penn Station", "est_quality": 67.5, "est_young_kids": 89.0, "est_streetscape": 80.0,
        "tagline": "Polished Morris County rail town with elite schools and a tidy brick Main Street.",
        "summary": "Sits right between Summit and Madison on the Midtown Direct line, offering Morris County tax rates (~1.85%) and top-decile public schools.",
        "tradeoff": "Quiet evening scene and median single-family homes near $1.4M.",
        "tags": ["Top Schools", "Midtown Direct", "Lower Tax vs Essex"],
    },
    {
        "city_id": "cranford-nj", "name": "Cranford", "state": "NJ",
        "lat": 40.6584, "lon": -74.2996, "prop_tax": 0.0225, "local_tax": 0.0,
        "sub_region": "Union County", "rail_line": "NJT Raritan Valley Line",
        "commute_label": "~45m (via Newark Penn)", "est_quality": 63.8, "est_young_kids": 81.0, "est_streetscape": 78.0,
        "tagline": "Rahway River canoeing, brick clock-tower downtown, and approachable Union County prices.",
        "summary": "One of the most charming, down-to-earth walkable downtowns in central-north NJ—lined with cafes, Nomahegan Park, and strong neighborhood spirit.",
        "tradeoff": "Most Manhattan trains require a Newark Penn transfer, and flood-zone checks near the Rahway River are essential.",
        "tags": ["River Town", "Value vs Summit", "Walkable Core"],
    },
    {
        "city_id": "denville-nj", "name": "Denville", "state": "NJ",
        "lat": 40.8923, "lon": -74.4774, "prop_tax": 0.0205, "local_tax": 0.0,
        "sub_region": "Morris County", "rail_line": "NJT Montclair-Boonton & M&E",
        "commute_label": "~62m to Penn Station", "est_quality": 59.5, "est_young_kids": 77.0, "est_streetscape": 72.0,
        "tagline": "\"Hub of Morris County\" with lake communities and a surprisingly lively Broadway strip.",
        "summary": "Offers lake-club living (Indian Lake, Cedar Lake), dual rail lines, and an active small-town main street at roughly half the price of Summit or Millburn.",
        "tradeoff": "Over an hour to Penn Station by rail and heavier reliance on Route 46/80.",
        "tags": ["Lake Living", "Dual Rail", "Value Play"],
    },
    {
        "city_id": "boonton-nj", "name": "Boonton", "state": "NJ",
        "lat": 40.9026, "lon": -74.4071, "prop_tax": 0.0228, "local_tax": 0.0,
        "sub_region": "Morris County", "rail_line": "NJT Montclair-Boonton",
        "commute_label": "~58m to Penn Station", "est_quality": 57.0, "est_young_kids": 71.0, "est_streetscape": 76.0,
        "tagline": "Hillside Victorian main street with antiques, indie coffee, and gorge waterfalls.",
        "summary": "Quirky, unpretentious 19th-century canal town overlooking Grace Lord Park and the Rockaway River gorge, attracting artists and young families.",
        "tradeoff": "Steep hilly terrain and fewer express trains to Midtown.",
        "tags": ["Indie Main St", "Waterfall Gorge", "Artsy"],
    },
    # --- Bergen County NJ ---
    {
        "city_id": "glen-rock-nj", "name": "Glen Rock", "state": "NJ",
        "lat": 40.9629, "lon": -74.1329, "prop_tax": 0.0228, "local_tax": 0.0,
        "sub_region": "Bergen County", "rail_line": "NJT Main & Bergen Lines (2 stations)",
        "commute_label": "~42–48m via Secaucus", "est_quality": 64.5, "est_young_kids": 86.0, "est_streetscape": 76.0,
        "tagline": "Neighbor to Ridgewood with two rail lines, a glacial boulder, and elite schools.",
        "summary": "Slightly quieter and more residential than Ridgewood next door, with two separate NJT stations, a beloved town pool, and strong K–12 schools.",
        "tradeoff": "Smaller downtown commercial strip and Secaucus transfer required for Penn Station.",
        "tags": ["Two Rail Lines", "Top Schools", "Family Suburb"],
    },
    {
        "city_id": "tenafly-nj", "name": "Tenafly", "state": "NJ",
        "lat": 40.9254, "lon": -73.9629, "prop_tax": 0.0205, "local_tax": 0.0,
        "sub_region": "Bergen County", "rail_line": "NJ Transit Bus (GW Bridge / Port Auth)",
        "commute_label": "~30–40m via GWB / Bus", "est_quality": 63.0, "est_young_kids": 85.0, "est_streetscape": 78.0,
        "tagline": "Leafy East Bergen enclave minutes from the GWB with Tenafly Nature Center trails.",
        "summary": "Close-in Bergen town with top public schools, a 400-acre nature center, and a compact downtown just 15 minutes from Upper Manhattan.",
        "tradeoff": "No passenger rail station (relies on NJT buses or driving across the GWB).",
        "tags": ["Close to GWB", "Nature Center", "Top Schools"],
    },
    {
        "city_id": "englewood-nj", "name": "Englewood", "state": "NJ",
        "lat": 40.8929, "lon": -73.9726, "prop_tax": 0.0225, "local_tax": 0.0,
        "sub_region": "Bergen County", "rail_line": "NJ Transit Bus (Port Authority / GWB)",
        "commute_label": "~28–38m via GWB / Bus", "est_quality": 58.0, "est_young_kids": 70.0, "est_streetscape": 75.0,
        "tagline": "Lively Palisade Ave dining & performing arts center just across the George Washington Bridge.",
        "summary": "More socioeconomically diverse and urban-feeling than neighboring Tenafly, anchored by BergenPAC, Flat Rock Brook Nature Center, and lower entry prices.",
        "tradeoff": "No train station and public school ratings trail nearby Bergen peers.",
        "tags": ["Diverse", "BergenPAC", "GWB Proximity"],
    },
    {
        "city_id": "rutherford-nj", "name": "Rutherford", "state": "NJ",
        "lat": 40.8265, "lon": -74.1068, "prop_tax": 0.0225, "local_tax": 0.0,
        "sub_region": "Bergen County", "rail_line": "NJT Bergen County Line",
        "commute_label": "~26–32m via Secaucus", "est_quality": 61.5, "est_young_kids": 77.0, "est_streetscape": 79.0,
        "tagline": "\"Borough of Trees\"—just 10 miles from Midtown with a lively Park Ave strip.",
        "summary": "A surprisingly affordable inner-ring rail town just one stop past Secaucus Junction, featuring Victorian homes, BYOB restaurants, and Felician University.",
        "tradeoff": "Near Route 3/17 highway corridors and lacks a one-seat Penn Station ride.",
        "tags": ["10 mi to NYC", "Value Play", "Victorian Streets"],
    },
    # --- Monmouth Shore & Ferry Corridor NJ ---
    {
        "city_id": "red-bank-nj", "name": "Red Bank", "state": "NJ",
        "lat": 40.3471, "lon": -74.0643, "prop_tax": 0.0192, "local_tax": 0.0,
        "sub_region": "Monmouth County", "rail_line": "NJT North Jersey Coast + Seastreak Ferry",
        "commute_label": "~45m Ferry / ~70m NJCL", "est_quality": 64.0, "est_young_kids": 76.0, "est_streetscape": 84.0,
        "tagline": "Navesink River arts & dining capital—15 minutes from ocean beaches and ferry to Wall St.",
        "summary": "Count Basie Center, indie record shops, Broad Street cafes, and riverfront parks make Red Bank the cultural anchor of Monmouth County.",
        "tradeoff": "70+ min by train to Penn Station (though Seastreak ferry from Highlands is ~45 min to Manhattan).",
        "tags": ["Shore Gateway", "Arts & Dining", "Ferry + Rail"],
    },
    {
        "city_id": "middletown-nj", "name": "Middletown", "state": "NJ",
        "lat": 40.3943, "lon": -74.1157, "prop_tax": 0.0178, "local_tax": 0.0,
        "sub_region": "Monmouth County", "rail_line": "NJT North Jersey Coast + Belford Seastreak Ferry",
        "commute_label": "~40m Belford Ferry / ~62m NJCL", "est_quality": 62.5, "est_young_kids": 83.0, "est_streetscape": 68.0,
        "tagline": "Belford NY Waterway ferry hub with Sandy Hook beaches, Deep Cut Gardens, and room to spread out.",
        "summary": "Sprawling Monmouth County bayshore township offering direct Belford high-speed ferry service to Midtown/Wall St, Sandy Hook ocean beaches 10 minutes east, and lower taxes (~1.78%) than North Jersey.",
        "tradeoff": "Auto-oriented township layout outside the train/ferry nodes rather than a single walkable Victorian main street.",
        "tags": ["Belford Ferry", "Sandy Hook", "Young Kids 0–5"],
    },
    {
        "city_id": "fair-haven-nj", "name": "Fair Haven", "state": "NJ",
        "lat": 40.3601, "lon": -74.0340, "prop_tax": 0.0165, "local_tax": 0.0,
        "sub_region": "Monmouth Peninsula", "rail_line": "Seastreak Ferry (Highlands) + Red Bank NJCL",
        "commute_label": "~45m Ferry / ~70m Rail", "est_quality": 63.0, "est_young_kids": 86.0, "est_streetscape": 80.0,
        "tagline": "Bike-to-school riverfront peninsula town 10 minutes from Sea Bright beaches.",
        "summary": "Tight-knit Navesink River community where kids bike to elementary school, River Road cafes, and boat docks, with lower property tax (~1.65%) than North Jersey.",
        "tradeoff": "High home prices (~$1.68M) and relies on Red Bank station or Highlands ferry.",
        "tags": ["Bikeable Kids", "River + Beach", "Low-Tax NJ"],
    },
    {
        "city_id": "rumson-nj", "name": "Rumson", "state": "NJ",
        "lat": 40.3718, "lon": -73.9987, "prop_tax": 0.0145, "local_tax": 0.0,
        "sub_region": "Monmouth Peninsula", "rail_line": "Seastreak Ferry (Atlantic Highlands)",
        "commute_label": "~42m Ferry to Wall St / E 35th", "est_quality": 61.5, "est_young_kids": 84.0, "est_streetscape": 82.0,
        "tagline": "Estate-lined peninsula between two rivers and the ocean, served by Manhattan ferry.",
        "summary": "Premier coastal luxury enclave with top Rumson-Fair Haven schools, beach clubs at Sea Bright, and a scenic 42-minute Seastreak catamaran commute.",
        "tradeoff": "Median homes exceed $2.5M and limited socioeconomic diversity.",
        "tags": ["Manhattan Ferry", "Beach Peninsula", "Top Schools"],
    },
    {
        "city_id": "asbury-park-nj", "name": "Asbury Park", "state": "NJ",
        "lat": 40.2204, "lon": -74.0121, "prop_tax": 0.0188, "local_tax": 0.0,
        "sub_region": "Jersey Shore", "rail_line": "NJT North Jersey Coast Line",
        "commute_label": "~85–95m to Penn Station", "est_quality": 58.5, "est_young_kids": 63.0, "est_streetscape": 82.0,
        "tagline": "Iconic boardwalk music town with Cookman Ave dining, indie shops, and sandy beaches.",
        "summary": "The most vibrant urban beach town on the Jersey Shore—historic Stone Pony music scene, great restaurants, wide boardwalk, and a walkable grid.",
        "tradeoff": "Long train ride for daily Midtown commuters and public school ratings lag nearby Monmouth suburbs.",
        "tags": ["Beachfront", "Music & Food", "Walkable Grid"],
    },
    {
        "city_id": "spring-lake-nj", "name": "Spring Lake", "state": "NJ",
        "lat": 40.1534, "lon": -74.0282, "prop_tax": 0.0115, "local_tax": 0.0,
        "sub_region": "Jersey Shore", "rail_line": "NJT North Jersey Coast Line",
        "commute_label": "~90–100m to Penn Station", "est_quality": 60.0, "est_young_kids": 81.0, "est_streetscape": 88.0,
        "tagline": "Pristine Victorian seaside village with a non-commercial boardwalk and low shore taxes.",
        "summary": "Gilded-Age coastal charm around Spring Lake's namesake lake, uncrowded beaches, Third Ave boutiques, and remarkably low property taxes (~1.15%).",
        "tradeoff": "Near-$2M home prices and too far for a 5-day Midtown rail commute.",
        "tags": ["Coastal Jewel", "Low Tax Rate", "Boardwalk"],
    },
    # --- Central NJ & Delaware River ---
    {
        "city_id": "lambertville-nj", "name": "Lambertville", "state": "NJ",
        "lat": 40.3659, "lon": -74.9429, "prop_tax": 0.0188, "local_tax": 0.0,
        "sub_region": "Delaware River (Hunterdon)", "rail_line": "Delaware Canal Towpath (Car to Trenton/Princeton Jct)",
        "commute_label": "~75–85m via Princeton Jct", "est_quality": 59.0, "est_young_kids": 74.0, "est_streetscape": 90.0,
        "tagline": "Antiques, galleries, and brick rowhouses along the Delaware River & D&R Canal.",
        "summary": "Walk across the free bridge straight into New Hope, PA; unbeatable river-town aesthetics, bikeable towpaths, and strong creative community.",
        "tradeoff": "No direct train station—requires driving 20–25 minutes to Trenton or Princeton Junction for NYC.",
        "tags": ["River Town", "D&R Towpath", "Arts & Antiques"],
    },
    {
        "city_id": "somerville-nj", "name": "Somerville", "state": "NJ",
        "lat": 40.5743, "lon": -74.6099, "prop_tax": 0.0245, "local_tax": 0.0,
        "sub_region": "Somerset County", "rail_line": "NJT Raritan Valley Line",
        "commute_label": "~65–75m via Newark Penn", "est_quality": 58.0, "est_young_kids": 72.0, "est_streetscape": 78.0,
        "tagline": "Somerset County seat with a buzzing Division Street pedestrian plaza and value pricing.",
        "summary": "Main Street's dining scene and Friday-night street closures punch far above its $529k median home price, with direct Raritan Valley rail access.",
        "tradeoff": "Longer commute to Manhattan with a Newark transfer and higher municipal tax rate (~2.45%).",
        "tags": ["Value Alpha", "Pedestrian Plaza", "Dining Hub"],
    },
    {
        "city_id": "highland-park-nj", "name": "Highland Park", "state": "NJ",
        "lat": 40.4998, "lon": -74.4271, "prop_tax": 0.0255, "local_tax": 0.0,
        "sub_region": "Middlesex County", "rail_line": "NJT Northeast Corridor (New Brunswick walk/bike)",
        "commute_label": "~50–58m Express to Penn", "est_quality": 60.5, "est_young_kids": 76.0, "est_streetscape": 77.0,
        "tagline": "Walkable, progressive Rutgers-adjacent town across the bridge from New Brunswick NEC.",
        "summary": "Tree-lined streets, Donaldson Park on the Raritan River, lively farmers market, and express NEC trains to Manhattan right across the Albany St bridge.",
        "tradeoff": "Walk/bike to New Brunswick station (no station inside borough limits) and ~2.55% property tax.",
        "tags": ["NEC Express", "College Adjacent", "Value Play"],
    },
    {
        "city_id": "hopewell-nj", "name": "Hopewell", "state": "NJ",
        "lat": 40.3890, "lon": -74.7618, "prop_tax": 0.0215, "local_tax": 0.0,
        "sub_region": "Mercer / Sourlands", "rail_line": "NJT NEC (Hamilton / Princeton Jct nearby)",
        "commute_label": "~70m via Princeton Jct", "est_quality": 60.0, "est_young_kids": 82.0, "est_streetscape": 83.0,
        "tagline": "Storybook Broad Street village surrounded by Sourland Mountain trails and farms.",
        "summary": "Historic 19th-century storefronts, indie cafes, Hopewell Valley schools, and sweeping pastoral hills 15 minutes northwest of Princeton.",
        "tradeoff": "Requires a 15–20 minute drive to Princeton Junction or Hamilton station for NYC rail.",
        "tags": ["Pastoral Village", "Top Schools", "Sourland Trails"],
    },
    {
        "city_id": "pennington-nj", "name": "Pennington", "state": "NJ",
        "lat": 40.3282, "lon": -74.7907, "prop_tax": 0.0218, "local_tax": 0.0,
        "sub_region": "Mercer County", "rail_line": "NJT NEC (Hamilton / Trenton) + SEPTA West Trenton",
        "commute_label": "~68m to NYC / ~50m Philly", "est_quality": 60.5, "est_young_kids": 84.0, "est_streetscape": 82.0,
        "tagline": "Quiet, walkable Mercer County borough bridging Princeton and Bucks County.",
        "summary": "Brick sidewalks, Hopewell Valley regional schools, Rosedale Park trails, and easy access to both NEC NYC trains and SEPTA's West Trenton Philly line.",
        "tradeoff": "Very quiet small-town commercial core and car needed to reach NEC express stations.",
        "tags": ["NYC + Philly Pivot", "Top Schools", "Quiet Village"],
    },
    # --- Bucks County & Delaware River PA ---
    {
        "city_id": "new-hope-pa", "name": "New Hope", "state": "PA",
        "lat": 40.3643, "lon": -74.9513, "prop_tax": 0.0145, "local_tax": 0.01,
        "sub_region": "Bucks County", "rail_line": "Walk to Lambertville / Car to Trenton or Yardley",
        "commute_label": "~75–85m via Trenton / PJ", "est_quality": 58.0, "est_young_kids": 74.0, "est_streetscape": 90.0,
        "tagline": "Historic Delaware River arts & theater town in Bucks County with PA-level taxes.",
        "summary": "Bucks County Playhouse, canal-side stone cottages, New Hope-Solebury schools, and lower PA property/income taxes right across the bridge from Lambertville.",
        "tradeoff": "Busy weekend tourist traffic and ~20-min drive to the nearest NYC rail hub.",
        "tags": ["Bucks County", "Arts & Theater", "Lower PA Tax"],
    },
    {
        "city_id": "doylestown-pa", "name": "Doylestown", "state": "PA",
        "lat": 40.3101, "lon": -75.1299, "prop_tax": 0.0148, "local_tax": 0.01,
        "sub_region": "Bucks County", "rail_line": "SEPTA Lansdale/Doylestown Line",
        "commute_label": "~65m to Philly / ~1h45m NYC", "est_quality": 60.5, "est_young_kids": 83.0, "est_streetscape": 88.0,
        "tagline": "Mercer Museum castles, Central Bucks schools, and one of PA's finest main streets.",
        "summary": "Bucks County seat blending Victorian brick streets, County Theater indie cinema, acclaimed museums, and Central Bucks schools with direct SEPTA rail.",
        "tradeoff": "Far from Manhattan for daily commuting (~1h45m via Philly or ~1h20m drive).",
        "tags": ["Museums & Cinema", "Top Schools", "Walkable Seat"],
    },
    {
        "city_id": "yardley-pa", "name": "Yardley", "state": "PA",
        "lat": 40.2457, "lon": -74.8454, "prop_tax": 0.0155, "local_tax": 0.01,
        "sub_region": "Lower Bucks", "rail_line": "SEPTA West Trenton + 10m to Trenton NEC",
        "commute_label": "~65–75m via Trenton / Hamilton", "est_quality": 59.5, "est_young_kids": 81.0, "est_streetscape": 78.0,
        "tagline": "Canal-side Bucks County borough just 10 minutes from Trenton/Hamilton NYC express trains.",
        "summary": "One of the best PA bases for hybrid NYC commuters: Delaware Canal towpath, Pennsbury schools, walkable Main Street, and PA's 3.07% flat income tax.",
        "tradeoff": "Smaller downtown dining scene than New Hope or Doylestown.",
        "tags": ["PA-to-NYC Hybrid", "Delaware Canal", "Lower PA Tax"],
    },
    {
        "city_id": "newtown-pa", "name": "Newtown", "state": "PA",
        "lat": 40.2293, "lon": -74.9368, "prop_tax": 0.0145, "local_tax": 0.01,
        "sub_region": "Lower Bucks", "rail_line": "Car to Yardley SEPTA / Hamilton NJT",
        "commute_label": "~75m via Hamilton NJT", "est_quality": 58.5, "est_young_kids": 82.0, "est_streetscape": 81.0,
        "tagline": "1684 William Penn town with brick State Street cafes and Tyler State Park.",
        "summary": "Council Rock schools, colonial State Street dining, and 1,700-acre Tyler State Park trails just 15 minutes from I-95 and Hamilton NJT.",
        "tradeoff": "No direct rail station in town.",
        "tags": ["Historic Borough", "Tyler State Park", "Council Rock"],
    },
    # --- PA Main Line, Montco, Chester & Delco ---
    {
        "city_id": "haverford-pa", "name": "Haverford", "state": "PA",
        "lat": 40.0129, "lon": -75.2974, "prop_tax": 0.0172, "local_tax": 0.01,
        "sub_region": "PA Main Line", "rail_line": "SEPTA Paoli/Thorndale + NHSL",
        "commute_label": "~20m to 30th St / ~1h42m NYC", "est_quality": 64.5, "est_young_kids": 87.0, "est_streetscape": 85.0,
        "tagline": "Haverford College arboretum trails and stately stone homes in Lower Merion.",
        "summary": "Quieter, greener sister to Ardmore right next door—walkable to Haverford College's 2-mile nature loop, two rail lines, and Lower Merion schools.",
        "tradeoff": "High median home prices (~$1.31M) and small commercial strip compared to Ardmore.",
        "tags": ["Main Line", "Campus Arboretum", "Top Schools"],
    },
    {
        "city_id": "villanova-pa", "name": "Villanova", "state": "PA",
        "lat": 40.0365, "lon": -75.3446, "prop_tax": 0.0165, "local_tax": 0.01,
        "sub_region": "PA Main Line", "rail_line": "SEPTA Paoli/Thorndale + NHSL",
        "commute_label": "~25m to 30th St / ~1h48m NYC", "est_quality": 63.0, "est_young_kids": 86.0, "est_streetscape": 80.0,
        "tagline": "Leafy Radnor/Lower Merion estates anchored by Villanova University's Gothic campus.",
        "summary": "Elite Radnor & Lower Merion schools, dual rail stations, and sprawling estate architecture minutes from Chanticleer Garden.",
        "tradeoff": "Very estate-oriented (less sidewalk commercial life) and ~$1.59M median home value.",
        "tags": ["Main Line", "Radnor Schools", "Estate Living"],
    },
    {
        "city_id": "havertown-pa", "name": "Havertown", "state": "PA",
        "lat": 39.9809, "lon": -75.3088, "prop_tax": 0.0185, "local_tax": 0.01,
        "sub_region": "Delco / Inner Suburb", "rail_line": "Norristown High Speed Line + SEPTA Bus",
        "commute_label": "~22m to 69th St / ~1h50m NYC", "est_quality": 58.0, "est_young_kids": 79.0, "est_streetscape": 74.0,
        "tagline": "Practical, family-packed inner suburb right below the Main Line at half the price.",
        "summary": "Haverford Township delivers walkable Brookline Blvd restaurants, Haverford Reserve trails, and solid schools around $532k—a huge value vs. Ardmore.",
        "tradeoff": "Relies on the Norristown High Speed Line rather than direct Regional Rail to 30th St.",
        "tags": ["Main Line Value", "Family Suburb", "NHSL Rail"],
    },
    {
        "city_id": "jenkintown-pa", "name": "Jenkintown", "state": "PA",
        "lat": 40.0959, "lon": -75.1252, "prop_tax": 0.0195, "local_tax": 0.01,
        "sub_region": "Montco (North Philly Rail)", "rail_line": "SEPTA Main Line Hub (3 lines)",
        "commute_label": "~20m to Center City / ~1h40m NYC", "est_quality": 58.5, "est_young_kids": 78.0, "est_streetscape": 80.0,
        "tagline": "Hiway Theater art-deco gem and major SEPTA rail junction just north of Philly.",
        "summary": "Compact, walkable borough with an independent movie palace, strong Jenkintown schools, and high-frequency SEPTA trains converging at Jenkintown-Wyncote.",
        "tradeoff": "Old York Road is busy and Montco/Jenkintown school taxes are higher than outer Chester County.",
        "tags": ["Rail Hub", "Indie Cinema", "Walkable Core"],
    },
    {
        "city_id": "ambler-pa", "name": "Ambler", "state": "PA",
        "lat": 40.1546, "lon": -75.2216, "prop_tax": 0.0168, "local_tax": 0.01,
        "sub_region": "Montco", "rail_line": "SEPTA Lansdale/Doylestown Line",
        "commute_label": "~35m to Center City / ~1h55m NYC", "est_quality": 59.5, "est_young_kids": 81.0, "est_streetscape": 83.0,
        "tagline": "Butler Ave dining boom, Ambler Theater, and Wissahickon trails with Wissahickon schools.",
        "summary": "One of Montgomery County's best small-town revivals—packed with breweries, indie cinema, Wissahickon Valley greenway, and strong public schools.",
        "tradeoff": "Further north in Montco, making NYC commutes an occasional Amtrak/drive trip.",
        "tags": ["Butler Ave Dining", "Top Schools", "Indie Cinema"],
    },
    {
        "city_id": "conshohocken-pa", "name": "Conshohocken", "state": "PA",
        "lat": 40.0793, "lon": -75.3016, "prop_tax": 0.0142, "local_tax": 0.01,
        "sub_region": "Montco / Schuylkill", "rail_line": "SEPTA Manayunk/Norristown Line",
        "commute_label": "~26m to Center City / ~1h50m NYC", "est_quality": 58.0, "est_young_kids": 74.0, "est_streetscape": 74.0,
        "tagline": "Schuylkill River Trail hub with Fayette St restaurants and lower Montco taxes.",
        "summary": "Sits directly on the 120-mile Schuylkill River Trail bike path and SEPTA rail, offering Colonial schools and strong value ($496k) near Philly & King of Prussia.",
        "tradeoff": "Steep hillside streets and busy I-76/I-476 interchange traffic.",
        "tags": ["Bike Trail Hub", "Value Play", "Schuylkill River"],
    },
    {
        "city_id": "malvern-pa", "name": "Malvern", "state": "PA",
        "lat": 40.0362, "lon": -75.5138, "prop_tax": 0.0138, "local_tax": 0.01,
        "sub_region": "Chester County", "rail_line": "SEPTA Paoli/Thorndale Line",
        "commute_label": "~42m to 30th St / ~2h NYC", "est_quality": 59.0, "est_young_kids": 83.0, "est_streetscape": 76.0,
        "tagline": "Great Valley schools, King Street boutiques, and low Chester County property taxes.",
        "summary": "Outer Main Line charm with Chester County's notably lower property taxes (~1.38%), Great Valley schools, and proximity to Chester Valley Trail.",
        "tradeoff": "Longer ~42-min SEPTA ride to Philly and ~2-hr trip to NYC.",
        "tags": ["Low Tax PA", "Top Schools", "Chester Valley"],
    },
    {
        "city_id": "west-chester-pa", "name": "West Chester", "state": "PA",
        "lat": 39.9607, "lon": -75.6055, "prop_tax": 0.0138, "local_tax": 0.01,
        "sub_region": "Chester County", "rail_line": "Car to Exton/Paoli SEPTA & Amtrak",
        "commute_label": "~50m drive / ~2h NYC", "est_quality": 59.5, "est_young_kids": 79.0, "est_streetscape": 86.0,
        "tagline": "Vibrant brick university seat with 60+ Gay Street restaurants and low Chester County taxes.",
        "summary": "One of the liveliest walkable historic downtowns in southeastern PA—brick alleyways, West Chester University energy, and Brandywine Valley countryside.",
        "tradeoff": "No active passenger rail station in the borough itself (drive ~15 min to Exton).",
        "tags": ["Lively Downtown", "Low Tax PA", "College Town"],
    },
    {
        "city_id": "phoenixville-pa", "name": "Phoenixville", "state": "PA",
        "lat": 40.1304, "lon": -75.5149, "prop_tax": 0.0148, "local_tax": 0.01,
        "sub_region": "Chester County", "rail_line": "Schuylkill River Trail (Car to Paoli/Exton)",
        "commute_label": "~45m drive to Philly / ~2h NYC", "est_quality": 56.5, "est_young_kids": 74.0, "est_streetscape": 81.0,
        "tagline": "Booming Bridge Street brewery & indie-cinema town along the Schuylkill River Trail.",
        "summary": "Historic steel-mill town turned walkable dining hotspot with the Colonial Theatre, Valley Forge Park minutes away, and $533k median homes.",
        "tradeoff": "No passenger rail yet (rail restoration to Philly is proposed, currently car-reliant).",
        "tags": ["Bridge St Dining", "Valley Forge", "Value Alpha"],
    },
    {
        "city_id": "kennett-square-pa", "name": "Kennett Square", "state": "PA",
        "lat": 39.8468, "lon": -75.7116, "prop_tax": 0.0145, "local_tax": 0.01,
        "sub_region": "Brandywine Valley", "rail_line": "Car to Wilmington Amtrak NEC",
        "commute_label": "~25m to Wilmington Acela / ~2h NYC", "est_quality": 56.0, "est_young_kids": 78.0, "est_streetscape": 82.0,
        "tagline": "Brandywine Valley jewel next to Longwood Gardens with a brick State Street core.",
        "summary": "Walkable small borough surrounded by rolling Brandywine horse country, Longwood Gardens, Creamery beer garden, and Unionville/Kennett schools.",
        "tradeoff": "On the edge of the 95-mi corridor (~94 mi from NYC; relies on Wilmington Amtrak).",
        "tags": ["Longwood Gardens", "Brandywine", "Small-Town Core"],
    },
    # --- Lehigh Valley PA ---
    {
        "city_id": "bethlehem-pa", "name": "Bethlehem", "state": "PA",
        "lat": 40.6259, "lon": -75.3705, "prop_tax": 0.0195, "local_tax": 0.01,
        "sub_region": "Lehigh Valley", "rail_line": "Trans-Bridge Bus to Port Authority (~1h45m)",
        "commute_label": "~1h40m Bus/I-78 to Midtown", "est_quality": 55.5, "est_young_kids": 73.0, "est_streetscape": 83.0,
        "tagline": "Moravian historic stone quarter, Lehigh University, and SteelStacks arts at $358k.",
        "summary": "Two distinct walkable downtowns (historic Main St + SouthSide arts/Lehigh), Musikfest culture, and D&L Canal trails at roughly one-third of NJ prices.",
        "tradeoff": "No NYC passenger rail (bus/I-78 only) and ~75 miles west of Manhattan.",
        "tags": ["High Value", "Historic Main St", "College Town"],
    },
    {
        "city_id": "easton-pa", "name": "Easton", "state": "PA",
        "lat": 40.6884, "lon": -75.2207, "prop_tax": 0.0205, "local_tax": 0.01,
        "sub_region": "Lehigh Valley / Delaware River", "rail_line": "Trans-Bridge Bus to Port Authority (~1h30m)",
        "commute_label": "~1h30m Bus/I-78 to Midtown", "est_quality": 54.5, "est_young_kids": 70.0, "est_streetscape": 80.0,
        "tagline": "Delaware-Lehigh confluence town with Lafayette College and the Easton Public Market.",
        "summary": "Just across the river from NJ on I-78, offering America's oldest continuous farmers market, vibrant Centre Square dining, and $380k median homes.",
        "tradeoff": "Relies on commuter bus or driving into NJ (High Bridge/Somerville) for rail.",
        "tags": ["Delaware River", "Public Market", "Value Play"],
    },
]


def main() -> None:
    cities_doc = json.loads(CITIES_JSON.read_text())
    existing_njpa = [
        c for c in cities_doc["cities"]
        if c["state"] in ("NJ", "PA")
        and haversine_miles(c["lat"], c["lon"], MIDTOWN_LAT, MIDTOWN_LON) <= 98.0
    ]

    # Load live Zillow SFR ZHVI
    zdf = pd.read_csv(CACHE_DIR / "zillow_sfr.csv", low_memory=False)
    date_cols = [col for col in zdf.columns if len(col) == 10 and col[4] == "-" and col[7] == "-"]
    recent_cols = date_cols[-6:]
    vals = zdf[recent_cols].ffill(axis=1).iloc[:, -1]
    zmap: dict[tuple[str, str], float] = {}
    for name, st, val in zip(zdf["RegionName"], zdf["State"], vals):
        if pd.notna(val) and isinstance(name, str) and isinstance(st, str):
            key = (name.strip().lower(), st.strip().upper())
            if key not in zmap:
                zmap[key] = float(val)

    # Default Balanced weights to compute Quality Q for existing 22
    sl = {
        "economic_gravity": 9, "connectivity": 8, "family_raising": 9, "civic_floor": 5, "climate_risk": 5,
        "streetscape": 7, "culinary_craft": 7, "ambient_energy": 7, "groundedness": 7, "nature_integration": 6, "beach_access": 2,
    }
    wtot = sum(sl.values())
    w = {k: v / wtot for k, v in sl.items()}

    elo_doc = json.loads(NJPA_ELO_JSON.read_text()) if NJPA_ELO_JSON.exists() else {}
    elo_ratings: dict[str, dict[str, float]] = elo_doc.get("ratings", {})
    elo_matchups: dict[str, list[dict[str, Any]]] = elo_doc.get("city_matchups", {})

    out_towns: list[dict[str, Any]] = []
    for c in existing_njpa:
        cid = c["city_id"]
        scores = dict(c["scores"])
        if cid in elo_ratings:
            for k, v in elo_ratings[cid].items():
                scores[k] = v
        q = math.exp(sum(w[k] * math.log(max(scores[k], 1.0)) for k in w))
        dist = haversine_miles(c["lat"], c["lon"], MIDTOWN_LAT, MIDTOWN_LON)
        out_towns.append({
            "city_id": cid,
            "name": c["name"],
            "state": c["state"],
            "lat": c["lat"],
            "lon": c["lon"],
            "dist_nyc_miles": round(dist, 1),
            "in_top_200": True,
            "quality": round(q, 1),
            "scores": scores,
            "cost_inputs": c["cost_inputs"],
            "elo_matchups": elo_matchups.get(cid, []),
        })

    for t in EXTRA_NJPA_TOWNS:
        cid = t["city_id"]
        hv = zmap.get((t["name"].lower(), t["state"]))
        assert hv is not None, f"Missing Zillow ZHVI for {t['name']}, {t['state']}"
        st150, st300, st500 = STATE_TAX[t["state"]]
        loc = t["local_tax"]
        dist = haversine_miles(t["lat"], t["lon"], MIDTOWN_LAT, MIDTOWN_LON)
        beach = compute_beach_access_score(t["lat"], t["lon"])
        # Derive clean sub-pillar estimates anchored around est_quality/est_young_kids/est_streetscape
        yk_est = float(t["est_young_kids"])
        st_est = float(t["est_streetscape"])
        econ_est = round(max(35.0, min(98.0, 98.0 - (dist * 0.45))), 1)
        conn_est = round(max(25.0, min(92.0, 88.0 - (dist * 0.52))), 1)
        civic_est = round(max(35.0, min(94.0, yk_est * 0.92)), 1)
        clim_est = round(max(35.0, min(68.0, 44.0 + (beach - 20.0) * 0.14)), 1)
        cul_est = round(max(40.0, min(90.0, st_est * 0.90)), 1)
        eng_est = round(max(35.0, min(88.0, st_est * 0.85)), 1)
        grd_est = round(max(24.0, min(86.0, 84.0 - max(0.0, (hv - 650000) / 35000.0))), 1)
        nat_est = round(max(45.0, min(86.0, 54.0 + (beach - 20.0) * 0.22)), 1)

        scores = {
            "economic_gravity": econ_est,
            "connectivity": conn_est,
            "family_raising": yk_est,
            "civic_floor": civic_est,
            "climate_risk": clim_est,
            "streetscape": st_est,
            "culinary_craft": cul_est,
            "ambient_energy": eng_est,
            "groundedness": grd_est,
            "nature_integration": nat_est,
            "beach_access": beach,
        }
        if cid in elo_ratings:
            for k, v in elo_ratings[cid].items():
                scores[k] = v
        q_val = math.exp(sum(w[k] * math.log(max(scores[k], 1.0)) for k in w))

        out_towns.append({
            "city_id": cid,
            "name": t["name"],
            "state": t["state"],
            "lat": t["lat"],
            "lon": t["lon"],
            "dist_nyc_miles": round(dist, 1),
            "in_top_200": False,
            "quality": round(q_val, 1),
            "scores": scores,
            "cost_inputs": {
                "median_home_value": round(hv),
                "property_tax_rate": t["prop_tax"],
                "income_tax_eff_150k": round(st150 + loc, 4),
                "income_tax_eff_300k": round(st300 + loc, 4),
                "income_tax_eff_500k": round(st500 + loc, 4),
                "local_income_tax_addon": loc,
                "home_value_source": "live_zillow_zhvi_sfr",
            },
            "elo_matchups": elo_matchups.get(cid, []),
            "profile": {
                "railLine": t["rail_line"],
                "commuteLabel": t["commute_label"],
                "subRegion": t["sub_region"],
                "tagline": t["tagline"],
                "summary": t["summary"],
                "tradeoff": t["tradeoff"],
                "tags": t["tags"],
            },
        })

    out_towns.sort(key=lambda x: x["dist_nyc_miles"])
    OUT_JSON.write_text(json.dumps({"count": len(out_towns), "towns": out_towns}, indent=2))
    print(f"Exported {len(out_towns)} NJ & PA corridor towns to {OUT_JSON}")


if __name__ == "__main__":
    main()
