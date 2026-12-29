#!/usr/bin/env python3
"""
Fetch verified, vibe-rich, landscape-oriented city photographs from Wikipedia & Wikimedia Commons
for all cities in `pipeline/data/seed_cities.csv`.

Prioritizes lived-in urban/town vibes: downtown corridors, main streets, cafes/dining/markets,
parks/trails/waterfronts, transit stations, streetscapes, and skylines — while penalizing
isolated historic houses, government office buildings, plaques, and generic stock photos.

Outputs:
  - `pipeline/data/city_photos.json`    (primary #1 vibe hero photo per city)
  - `pipeline/data/city_galleries.json` (up to 10 diverse vibe-curated photos per city)
"""

from __future__ import annotations

import argparse
import csv
import html
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
SEED_CSV = BASE_DIR / "data" / "seed_cities.csv"
HERO_JSON = BASE_DIR / "data" / "city_photos.json"
GALLERY_JSON = BASE_DIR / "data" / "city_galleries.json"

TARGET_PER_CITY = 10

USER_AGENT = "LivabilityIndexPhotoFetcher/3.0 (https://github.com/danlee209/livability-index; educational data project)"

STATE_NAMES: dict[str, str] = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas",
    "CA": "California", "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware",
    "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho",
    "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas",
    "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland",
    "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi",
    "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada",
    "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York",
    "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma",
    "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina",
    "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas", "UT": "Utah",
    "VT": "Vermont", "VA": "Virginia", "WA": "Washington", "WV": "West Virginia",
    "WI": "Wisconsin", "WY": "Wyoming", "DC": "District of Columbia",
}

TITLE_OVERRIDES: dict[str, str] = {
    "st-louis-mo": "St. Louis",
    "minneapolis-mn": "Minneapolis",
    "pittsburgh-pa": "Pittsburgh",
    "denver-co": "Denver",
    "salt-lake-city-ut": "Salt Lake City",
    "baltimore-md": "Baltimore",
    "indianapolis-in": "Indianapolis",
    "cincinnati-oh": "Cincinnati",
    "milwaukee-wi": "Milwaukee",
    "cleveland-oh": "Cleveland",
    "omaha-ne": "Omaha, Nebraska",
    "arlington-va": "Arlington County, Virginia",
    "bethesda-md": "Bethesda, Maryland",
    "montclair-nj": "Montclair, New Jersey",
    "maplewood-nj": "Maplewood, New Jersey",
    "brookline-ma": "Brookline, Massachusetts",
    "ardmore-pa": "Ardmore, Pennsylvania",
    "narberth-pa": "Narberth, Pennsylvania",
    "swarthmore-pa": "Swarthmore, Pennsylvania",
    "media-pa": "Media, Pennsylvania",
    "westport-ct": "Westport, Connecticut",
    "rye-ny": "Rye, New York",
    "tarrytown-ny": "Tarrytown, New York",
    "bronxville-ny": "Bronxville, New York",
    "larchmont-ny": "Larchmont, New York",
    "manhattan-ny": "Manhattan",
    "brooklyn-ny": "Brooklyn",
    "queens-ny": "Queens",
    "san-francisco-ca": "San Francisco",
    "boston-ma": "Boston",
    "chicago-il": "Chicago",
    "washington-dc": "Washington, D.C.",
    "seattle-wa": "Seattle",
    "philadelphia-pa": "Philadelphia",
    "los-angeles-ca": "Los Angeles",
    "san-diego-ca": "San Diego",
    "miami-fl": "Miami",
    "atlanta-ga": "Atlanta",
    "oakland-ca": "Oakland, California",
    "san-jose-ca": "San Jose, California",
    "dallas-tx": "Dallas",
    "houston-tx": "Houston",
    "phoenix-az": "Phoenix, Arizona",
    "detroit-mi": "Detroit",
    "new-orleans-la": "New Orleans",
    "honolulu-hi": "Honolulu",
    "las-vegas-nv": "Las Vegas",
    "st-paul-mn": "Saint Paul, Minnesota",
    "san-antonio-tx": "San Antonio",
    "oklahoma-city-ok": "Oklahoma City",
    "anchorage-ak": "Anchorage, Alaska",
    "pelham-ny": "Pelham (village), New York",
    "wayne-pa": "Wayne, Pennsylvania",
    "bryn-mawr-pa": "Bryn Mawr, Pennsylvania",
    "south-orange-nj": "South Orange, New Jersey",
    "millburn-nj": "Millburn, New Jersey",
}

BAD_NAME_PATTERNS = re.compile(
    r"(flag_of|flag\.|seal_of|seal\.|city_seal|town_seal|coat_of_arms|\bcoa\b|"
    r"locator|location_map|map_of|_map\b|\bmap\.|highlighted|incorporated|"
    r"county_map|state_map|metro_map|region_map|census|diagram|chart|graph|"
    r"logo|emblem|crest|shield|insignia|signature|blank|icon|commons-logo|"
    r"wikivoyage|wikinews|wikiquote|wiktionary|question_book|ambox|padlock|"
    r"portrait_of|headshot|mayor_|senator_|governor_|congressman_|"
    r"climate_chart|koppen|population_graph|interstate_|us_route|highway_shield|"
    r"i-\d+|sr-\d+|route_\d+|turnpike_shield|mbta_icon|mta_nyc|njt_logo|"
    r"red_pog|blue_pog|locator_dot|usa_location|relief_location|"
    r"postcard|engraving|lithograph|oil_on_canvas|newspaper|front_page|"
    r"gravestone|headstone|tombstone|cemetery_gate|obituary|mugshot|"
    r"plaque_for|historical_marker|sign_for|welcome_sign|city_limit_sign|"
    r"sanborn|bird.?s-eye|18\d\d|19[0-4]\d|loc_\d+|habs_|haer_|dpla_|"
    r"_-_dpla_-|art_museum|paper_snowflakes|unsplash\)\.|dishes_jeh|board_of_ed|water_tower)",
    re.IGNORECASE,
)

BAD_DESC_PATTERNS = re.compile(
    r"(postcard|painting|oil on canvas|engraving|lithograph|woodcut|"
    r"bird's-eye-view|perspective map|sanborn|gravestone|headstone|tombstone|"
    r"mugshot|portrait of|official portrait|seal of|flag of|coat of arms|"
    r"paper snowflakes|television transmitter|radio tower|print in album|"
    r"original collection:|dpla|digital public library|water main|pipe lines|"
    r"maps\.bpl\.org|zoom into this map)",
    re.IGNORECASE,
)

# Strong positive vibe indicators (street life, dining, commerce, parks, trails, waterfront, transit)
VIBE_STREET_PATTERNS = re.compile(
    r"(downtown|main_st|main_street|village|square|plaza|commons|marketplace|"
    r"farmers_market|market\b|cafe|coffee|bakery|restaurant|bistro|dining|patio|"
    r"bookstore|shops|retail|pedestrian|sidewalk|streetscape|festival|crowd|"
    r"nightlife|dusk|evening|neon|promenade|boardwalk|commercial|_row\b|"
    r"chinatown|little_|broadway|coolidge_corner|pearl_street|church_st|bloomfield_ave)",
    re.IGNORECASE,
)

VIBE_NATURE_PATTERNS = re.compile(
    r"(park\b|_park\b|trail|greenway|riverwalk|waterfront|harbor|harbour|marina|"
    r"beach|coast|bay\b|lake\b|pond|river|falls|waterfall|mountain|flatirons|"
    r"foothills|canyon|botanical|arboretum|garden|bike|bicycle|kayak|pier)",
    re.IGNORECASE,
)

VIBE_TRANSIT_URBAN_PATTERNS = re.compile(
    r"(skyline|aerial|panorama|station|train|streetcar|trolley|metro|subway|"
    r"avenue|street|bridge|neighborhood|district|campus|quad|theater|theatre|"
    r"cinema|arts_center|overlook|brownstone|rowhouse)",
    re.IGNORECASE,
)

# Isolated houses, government offices, and institutional buildings we want to push down
HOUSE_OR_INSTITUTION_PATTERNS = re.compile(
    r"(\bhouse\b|_house|mansion|residence|homestead|cottage|villa|manor|"
    r"parsonage|rectory|farmhouse|carriage_house|anchorage|"
    r"board_of_ed|post_office|courthouse|fire_station|police_station|"
    r"high_school|middle_school|elementary_school|park_school|school_building|"
    r"hospital|medical_center|nursing_home|funeral|"
    r"nrhp|national_register|historic_place|"
    r"cemetery|grave|plaque|marker|monument|statue|interior|classroom|"
    r"gymnasium|prison|jail|parking_lot|freeway|interchange|turnpike|"
    r"construction|demolition|flood|tornado|hurricane|snowstorm|damage|"
    r"collage|montage|deteriorating|deteoriating)",
    re.IGNORECASE,
)

HOUSE_DESC_PATTERNS = re.compile(
    r"(single-family|private residence|historic house|built in 1[789]\d\d|"
    r"national register of historic places|board of education|post office|"
    r"high school|elementary school|courthouse|fire station|hospital)",
    re.IGNORECASE,
)


def strip_html(raw: str | None) -> str:
    if not raw:
        return ""
    text = re.sub(r"<[^>]+>", " ", raw)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def api_get(endpoint: str, params: dict[str, Any], retries: int = 5) -> dict[str, Any]:
    url = endpoint + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    for attempt in range(retries):
        try:
            time.sleep(0.24)
            with urllib.request.urlopen(req, timeout=25) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code == 429 and attempt < retries - 1:
                retry_after = exc.headers.get("Retry-After")
                wait_s = float(retry_after) if (retry_after and retry_after.isdigit()) else 3.0 * (attempt + 1)
                time.sleep(min(wait_s, 15.0))
                continue
            if attempt == retries - 1:
                raise
            time.sleep(1.5 * (attempt + 1))
        except Exception:
            if attempt == retries - 1:
                raise
            time.sleep(1.5 * (attempt + 1))
    return {}


def is_valid_photo_candidate(
    title: str,
    info: dict[str, Any],
    *,
    min_width: int = 500,
    min_ratio: float = 1.0,
) -> bool:
    mime = (info.get("mime") or "").lower()
    if mime not in ("image/jpeg", "image/webp"):
        return False
    clean_title = title.replace("File:", "").replace(" ", "_")
    if clean_title.lower().endswith((".svg", ".tif", ".tiff", ".gif", ".ogv", ".webm", ".pdf", ".png")):
        return False
    if BAD_NAME_PATTERNS.search(clean_title):
        return False
    width = int(info.get("width") or 0)
    height = int(info.get("height") or 0)
    if width < min_width or height < 280:
        return False
    ratio = width / max(height, 1)
    if ratio < min_ratio or ratio > 3.3:
        return False
    if not info.get("thumburl"):
        return False
    ext = info.get("extmetadata") or {}
    desc = strip_html((ext.get("ImageDescription") or {}).get("value"))
    if desc and BAD_DESC_PATTERNS.search(desc):
        return False
    return True


def classify_vibe_bucket(title: str, desc: str) -> str:
    blob = f"{title} {desc}"
    if VIBE_STREET_PATTERNS.search(blob):
        return "street_life"
    if VIBE_NATURE_PATTERNS.search(blob):
        return "nature"
    if re.search(r"station|train|metro|subway|streetcar|trolley|transit", blob, re.I):
        return "transit"
    if re.search(r"skyline|aerial|panorama|overlook", blob, re.I):
        return "skyline"
    if HOUSE_OR_INSTITUTION_PATTERNS.search(blob) or HOUSE_DESC_PATTERNS.search(blob):
        return "house_inst"
    return "urban_scene"


def score_candidate(title: str, info: dict[str, Any], city_name: str, from_vibe_query: bool) -> float:
    clean_title = title.replace("File:", "").replace(" ", "_")
    ext = info.get("extmetadata") or {}
    desc = strip_html((ext.get("ImageDescription") or {}).get("value"))
    blob = f"{clean_title} {desc}"

    width = int(info.get("width") or 0)
    height = int(info.get("height") or 0)
    ratio = width / max(height, 1)

    score = 0.0
    if from_vibe_query:
        score += 14.0

    # Landscape quality
    ratio_diff = abs(ratio - 1.52)
    score += max(0.0, 18.0 - ratio_diff * 15.0)
    if width >= 1400:
        score += 10.0
    elif width >= 900:
        score += 6.0

    # City relevance
    city_slug = re.sub(r"[^a-z0-9]+", "_", city_name.lower().split("(")[0]).strip("_")
    if city_slug and (city_slug in clean_title.lower() or city_name.lower().split("(")[0].strip() in desc.lower()):
        score += 12.0

    # Strong vibe boosts
    if VIBE_STREET_PATTERNS.search(blob):
        score += 38.0
    if VIBE_NATURE_PATTERNS.search(blob):
        score += 30.0
    if VIBE_TRANSIT_URBAN_PATTERNS.search(blob):
        score += 18.0

    # Heavy penalty for isolated houses, schools, offices, plaques, montages
    if HOUSE_OR_INSTITUTION_PATTERNS.search(clean_title):
        score -= 42.0
    if desc and HOUSE_DESC_PATTERNS.search(desc):
        score -= 28.0

    return score


def dedupe_stem(file_title: str) -> str:
    stem = file_title.replace("File:", "").rsplit(".", 1)[0].lower()
    stem = re.sub(r"\(cropped[^)]*\)", "", stem)
    stem = re.sub(r"[^a-z0-9]+", "", stem)
    return stem[:32]


def info_to_record(
    file_title: str,
    info: dict[str, Any],
    city_name: str,
    state: str,
    resolved_article: str,
) -> dict[str, Any]:
    ext = info.get("extmetadata") or {}
    artist = strip_html((ext.get("Artist") or {}).get("value"))
    if len(artist) > 70:
        artist = artist[:67].rstrip() + "..."
    license_short = strip_html((ext.get("LicenseShortName") or {}).get("value")) or "Wikimedia Commons"
    desc = strip_html((ext.get("ImageDescription") or {}).get("value"))
    if len(desc) > 140:
        desc = desc[:137].rstrip() + "..."
    if not desc or desc.lower() == city_name.lower():
        nice_name = file_title.replace("File:", "").rsplit(".", 1)[0].replace("_", " ").strip()
        desc = nice_name[:140] or f"{city_name}, {state}"

    return {
        "url": info["thumburl"],
        "thumb_url": info["thumburl"],
        "width": int(info.get("width") or 0),
        "height": int(info.get("height") or 0),
        "file_title": file_title,
        "caption": desc,
        "attribution": artist or "Wikimedia Commons contributor",
        "license": license_short,
        "source_url": info.get("descriptionurl")
        or f"https://en.wikipedia.org/wiki/{urllib.parse.quote(resolved_article.replace(' ', '_'))}",
    }


def batch_fetch_thumb_urls(endpoint: str, file_titles: list[str], width: int) -> dict[str, str]:
    out: dict[str, str] = {}
    unique_titles = list(dict.fromkeys(file_titles))
    for i in range(0, len(unique_titles), 45):
        chunk = unique_titles[i : i + 45]
        data = api_get(
            endpoint,
            {
                "action": "query",
                "titles": "|".join(chunk),
                "prop": "imageinfo",
                "iiprop": "url",
                "iiurlwidth": str(width),
                "format": "json",
            },
        )
        pages = data.get("query", {}).get("pages", {})
        for page in pages.values():
            title = page.get("title")
            infos = page.get("imageinfo") or []
            if title and infos and infos[0].get("thumburl"):
                out[title] = infos[0]["thumburl"]
    return out


def fetch_vibe_gallery_for_city(row: dict[str, str]) -> list[dict[str, Any]]:
    cid = row["city_id"]
    raw_name = row["name"]
    clean_name = raw_name.split("(")[0].strip()
    state = row["state"]
    st_full = STATE_NAMES.get(state, state)
    article_title = TITLE_OVERRIDES.get(cid, f"{clean_name}, {st_full}")

    pool: list[tuple[float, str, str, dict[str, Any]]] = []

    city_re = re.compile(rf"\b{re.escape(clean_name)}\b(?!\s*[-–]\s*[A-Za-z])", re.IGNORECASE)

    def ingest_pages(pages: dict[str, Any], from_vibe: bool, min_w: int = 500, min_r: float = 1.0) -> None:
        for p in pages.values():
            ft = p.get("title") or ""
            infos = p.get("imageinfo") or []
            if not infos:
                continue
            info = infos[0]
            if not is_valid_photo_candidate(ft, info, min_width=min_w, min_ratio=min_r):
                continue
            ext = info.get("extmetadata") or {}
            desc = strip_html((ext.get("ImageDescription") or {}).get("value"))
            if from_vibe:
                haystack = f"{ft.replace('_', ' ')} {desc}"
                if not city_re.search(haystack):
                    continue
            bucket = classify_vibe_bucket(ft, desc)
            sc = score_candidate(ft, info, clean_name, from_vibe_query=from_vibe)
            pool.append((sc, bucket, ft, info))

    # 1. Wikipedia article images
    q_wiki = api_get(
        "https://en.wikipedia.org/w/api.php",
        {
            "action": "query",
            "titles": article_title,
            "redirects": "1",
            "generator": "images",
            "gimlimit": "50",
            "prop": "imageinfo",
            "iiprop": "url|size|mime|extmetadata",
            "iiurlwidth": "960",
            "format": "json",
        },
    )
    ingest_pages(q_wiki.get("query", {}).get("pages", {}), from_vibe=False)

    # 2. Targeted Commons vibe query: downtown, main street, cafes, markets, plazas
    loc_term = f'"{clean_name}" "New York"' if cid in ("manhattan-ny", "brooklyn-ny", "queens-ny") else (
        '"Washington, D.C."' if cid == "washington-dc" else f'"{clean_name}" "{st_full}"'
    )
    q_street = api_get(
        "https://commons.wikimedia.org/w/api.php",
        {
            "action": "query",
            "generator": "search",
            "gsrnamespace": "6",
            "gsrsearch": f'filetype:bitmap {loc_term} (downtown OR "Main Street" OR square OR plaza OR cafe OR coffee OR market OR restaurant OR street OR avenue)',
            "gsrlimit": "35",
            "prop": "imageinfo",
            "iiprop": "url|size|mime|extmetadata",
            "iiurlwidth": "960",
            "format": "json",
        },
    )
    ingest_pages(q_street.get("query", {}).get("pages", {}), from_vibe=True)

    # 3. Targeted Commons nature/park/waterfront/transit query
    q_nature = api_get(
        "https://commons.wikimedia.org/w/api.php",
        {
            "action": "query",
            "generator": "search",
            "gsrnamespace": "6",
            "gsrsearch": f'filetype:bitmap {loc_term} (park OR trail OR waterfront OR harbor OR beach OR river OR skyline OR station)',
            "gsrlimit": "30",
            "prop": "imageinfo",
            "iiprop": "url|size|mime|extmetadata",
            "iiurlwidth": "960",
            "format": "json",
        },
    )
    ingest_pages(q_nature.get("query", {}).get("pages", {}), from_vibe=True)

    # 4. If pool has fewer than 12 non-house candidates, check Commons category + broader search
    non_house_count = len({ft for _, b, ft, _ in pool if b != "house_inst"})
    if non_house_count < 12:
        cat_name = f"Category:{article_title}" if "," in article_title else f"Category:{clean_name}, {st_full}"
        q_cat = api_get(
            "https://commons.wikimedia.org/w/api.php",
            {
                "action": "query",
                "generator": "categorymembers",
                "gcmtitle": cat_name,
                "gcmtype": "file",
                "gcmlimit": "40",
                "prop": "imageinfo",
                "iiprop": "url|size|mime|extmetadata",
                "iiurlwidth": "960",
                "format": "json",
            },
        )
        ingest_pages(q_cat.get("query", {}).get("pages", {}), from_vibe=False, min_w=450, min_r=0.88)

        q_broad = api_get(
            "https://commons.wikimedia.org/w/api.php",
            {
                "action": "query",
                "generator": "search",
                "gsrnamespace": "6",
                "gsrsearch": f'filetype:bitmap "{clean_name}" "{state}" -house -mansion -map -seal -flag',
                "gsrlimit": "30",
                "prop": "imageinfo",
                "iiprop": "url|size|mime|extmetadata",
                "iiurlwidth": "960",
                "format": "json",
            },
        )
        ingest_pages(q_broad.get("query", {}).get("pages", {}), from_vibe=True, min_w=450, min_r=0.88)

    # Deduplicate by title/stem keeping highest score
    best_by_stem: dict[str, tuple[float, str, str, dict[str, Any]]] = {}
    for sc, bucket, ft, info in pool:
        stem = dedupe_stem(ft)
        if stem not in best_by_stem or sc > best_by_stem[stem][0]:
            best_by_stem[stem] = (sc, bucket, ft, info)

    ranked = sorted(best_by_stem.values(), key=lambda x: x[0], reverse=True)

    # Curate 10 diverse vibe photos with bucket caps (so galleries aren't 8 houses or 6 train stations)
    bucket_caps = {
        "street_life": 5,
        "nature": 3,
        "urban_scene": 3,
        "transit": 2,
        "skyline": 2,
        "house_inst": 1,  # Max 1 historic house/building unless needed to reach 10
    }
    bucket_counts: dict[str, int] = {}
    selected: list[tuple[str, dict[str, Any]]] = []
    used_titles: set[str] = set()

    for sc, bucket, ft, info in ranked:
        if len(selected) >= TARGET_PER_CITY:
            break
        if bucket_counts.get(bucket, 0) >= bucket_caps.get(bucket, 2):
            continue
        selected.append((ft, info))
        used_titles.add(ft.lower())
        bucket_counts[bucket] = bucket_counts.get(bucket, 0) + 1

    # Second pass if still under 10: relax bucket caps (still preferring non-house_inst first)
    if len(selected) < TARGET_PER_CITY:
        for sc, bucket, ft, info in ranked:
            if len(selected) >= TARGET_PER_CITY:
                break
            if ft.lower() in used_titles or bucket == "house_inst":
                continue
            selected.append((ft, info))
            used_titles.add(ft.lower())

    if len(selected) < TARGET_PER_CITY:
        for sc, bucket, ft, info in ranked:
            if len(selected) >= TARGET_PER_CITY:
                break
            if ft.lower() in used_titles:
                continue
            selected.append((ft, info))
            used_titles.add(ft.lower())

    return [info_to_record(ft, info, raw_name, state, article_title) for ft, info in selected]


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch vibe-curated 10-photo galleries for cities.")
    parser.add_argument("--cities", nargs="*", help="Optional subset of city_ids to refresh.")
    parser.add_argument("--offset", type=int, default=0, help="Start index in seed_cities.csv.")
    parser.add_argument("--limit", type=int, default=0, help="Optional limit on number of cities.")
    args = parser.parse_args()

    with SEED_CSV.open(newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))

    if args.cities:
        target_set = set(args.cities)
        target_rows = [r for r in rows if r["city_id"] in target_set]
    else:
        target_rows = rows[args.offset :]
    if args.limit > 0:
        target_rows = target_rows[: args.limit]

    heroes: dict[str, dict[str, Any]] = (
        json.loads(HERO_JSON.read_text(encoding="utf-8")) if HERO_JSON.exists() else {}
    )
    galleries: dict[str, list[dict[str, Any]]] = (
        json.loads(GALLERY_JSON.read_text(encoding="utf-8")) if GALLERY_JSON.exists() else {}
    )

    print(f"Fetching vibe-curated 10-photo galleries for {len(target_rows)} cities...")
    new_titles: list[str] = []

    for idx, row in enumerate(target_rows, start=1):
        cid = row["city_id"]
        try:
            gal = fetch_vibe_gallery_for_city(row)
            if gal:
                galleries[cid] = gal
                # Update #1 hero photo to the top-ranked vibe photo
                heroes[cid] = {
                    **gal[0],
                    "wikipedia_article": TITLE_OVERRIDES.get(
                        cid, f"{row['name'].split('(')[0].strip()}, {STATE_NAMES.get(row['state'], row['state'])}"
                    ),
                }
                for item in gal:
                    if item.get("file_title"):
                        new_titles.append(item["file_title"])
            if idx % 10 == 0 or idx == len(target_rows) or len(gal) < TARGET_PER_CITY:
                print(f"  [{idx:3d}/{len(target_rows)}] {cid:24s} -> {len(gal)} photos (hero: {gal[0]['file_title'] if gal else 'NONE'})")
        except Exception as exc:
            print(f"  [{idx:3d}/{len(target_rows)}] ERR {cid}: {exc}")

        if idx % 15 == 0:
            ordered_g = {r["city_id"]: galleries[r["city_id"]] for r in rows if r["city_id"] in galleries}
            GALLERY_JSON.write_text(json.dumps(ordered_g, indent=2, ensure_ascii=False))
            ordered_h = {r["city_id"]: heroes[r["city_id"]] for r in rows if r["city_id"] in heroes}
            HERO_JSON.write_text(json.dumps(ordered_h, indent=2, ensure_ascii=False))

    if new_titles:
        print(f"\nBatch-fetching 320px thumbnails for {len(set(new_titles))} photos...")
        tmap = batch_fetch_thumb_urls("https://commons.wikimedia.org/w/api.php", new_titles, 320)
        still_missing = [t for t in set(new_titles) if t not in tmap]
        if still_missing:
            tmap.update(batch_fetch_thumb_urls("https://en.wikipedia.org/w/api.php", still_missing, 320))
        for gal in galleries.values():
            for rec in gal:
                ft = rec.get("file_title")
                if ft in tmap:
                    rec["thumb_url"] = tmap[ft]
        for rec in heroes.values():
            ft = rec.get("file_title")
            if ft in tmap:
                rec["thumb_url"] = tmap[ft]

    ordered_g = {r["city_id"]: galleries[r["city_id"]] for r in rows if r["city_id"] in galleries}
    GALLERY_JSON.write_text(json.dumps(ordered_g, indent=2, ensure_ascii=False))
    ordered_h = {r["city_id"]: heroes[r["city_id"]] for r in rows if r["city_id"] in heroes}
    HERO_JSON.write_text(json.dumps(ordered_h, indent=2, ensure_ascii=False))

    counts = [len(v) for v in ordered_g.values()]
    under = [(cid, len(v)) for cid, v in ordered_g.items() if len(v) < TARGET_PER_CITY]
    print(
        f"\nSaved vibe-curated galleries for {len(ordered_g)}/{len(rows)} cities "
        f"(total={sum(counts)} photos, min={min(counts) if counts else 0}, avg={sum(counts)/max(len(counts),1):.2f})."
    )
    if under:
        print(f"Cities under {TARGET_PER_CITY}: {under}")


if __name__ == "__main__":
    main()
