#!/usr/bin/env python3
"""
Fetch verified, landscape-oriented city photographs from Wikipedia / Wikimedia Commons
for all 100 cities in `pipeline/data/seed_cities.csv`.

Outputs `pipeline/data/city_photos.json` with:
  - url: high-res (~960px) Wikimedia thumbnail URL for City Dossier hero & Compare cards
  - thumb_url: compact (~320px) Wikimedia thumbnail URL for Table rows & Map/Chart tooltips
  - width / height: original image dimensions
  - title: Wikimedia file title
  - caption: clean editorial alt/caption string
  - attribution: photographer / source credit
  - license: short license label (e.g., CC BY-SA 4.0, Public domain)
  - source_url: Wikimedia Commons file description page
"""

from __future__ import annotations

import csv
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
SEED_CSV = BASE_DIR / "data" / "seed_cities.csv"
OUT_JSON = BASE_DIR / "data" / "city_photos.json"

USER_AGENT = "LivabilityIndexPhotoFetcher/1.0 (https://github.com/danlee209/livability-index; educational data project)"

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

# Explicit Wikipedia article overrides where the standard "City, State" might disambiguate poorly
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
    # v2.0.0 Major Metro Cores & NYC Boroughs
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
    r"red_pog|blue_pog|locator_dot|usa_location|relief_location)",
    re.IGNORECASE,
)

GOOD_NAME_PATTERNS = re.compile(
    r"(skyline|downtown|main_st|main_street|village|square|center|centre|"
    r"historic|district|avenue|street|harbor|harbour|waterfront|riverfront|"
    r"aerial|panorama|view|park|plaza|commons|station|college|university|"
    r"montage|collage|bay|beach|mountain|foothills|bridge|promenade|row)",
    re.IGNORECASE,
)

PENALTY_NAME_PATTERNS = re.compile(
    r"(cemetery|grave|plaque|marker|monument|statue|interior|inside|"
    r"library_room|classroom|gymnasium|hospital|prison|jail|police|fire_dept|"
    r"fire_station|post_office|school_bus|parking_lot|mall_interior|freeway|"
    r"construction|demolition|flood|tornado|hurricane|snowstorm|damage|"
    r"collage|montage)",
    re.IGNORECASE,
)


def strip_html(raw: str | None) -> str:
    if not raw:
        return ""
    text = re.sub(r"<[^>]+>", " ", raw)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def api_get(params: dict[str, Any], retries: int = 5) -> dict[str, Any]:
    url = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    for attempt in range(retries):
        try:
            time.sleep(0.35)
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


def is_valid_photo_candidate(title: str, info: dict[str, Any], min_width: int = 500) -> bool:
    mime = (info.get("mime") or "").lower()
    if mime not in ("image/jpeg", "image/webp", "image/png"):
        return False
    clean_title = title.replace("File:", "").replace(" ", "_")
    if clean_title.lower().endswith((".svg", ".tif", ".tiff", ".gif", ".ogv", ".webm", ".pdf")):
        return False
    if BAD_NAME_PATTERNS.search(clean_title):
        return False
    width = int(info.get("width") or 0)
    height = int(info.get("height") or 0)
    if width < min_width or height < 300:
        return False
    ratio = width / max(height, 1)
    # Require landscape-ish aspect ratio for crisp banners/thumbnails
    if ratio < 1.05 or ratio > 3.2:
        return False
    if not info.get("thumburl"):
        return False
    return True


def score_candidate(title: str, info: dict[str, Any], city_name: str, is_pageimage: bool) -> float:
    clean_title = title.replace("File:", "").replace(" ", "_")
    width = int(info.get("width") or 0)
    height = int(info.get("height") or 0)
    ratio = width / max(height, 1)
    mime = (info.get("mime") or "").lower()

    score = 0.0
    if is_pageimage:
        score += 35.0
    if mime == "image/jpeg":
        score += 18.0
    elif mime == "image/webp":
        score += 12.0
    else:
        score -= 8.0  # PNGs on Wikipedia are often diagrams/screenshots

    # Ideal editorial landscape ratio ~1.5 (3:2 or 16:9)
    ratio_diff = abs(ratio - 1.55)
    score += max(0.0, 20.0 - ratio_diff * 18.0)

    # Prefer reasonably high resolution photos
    if width >= 1200:
        score += 12.0
    elif width >= 800:
        score += 6.0

    # Boost if city name or scenic keywords appear
    city_slug = re.sub(r"[^a-z0-9]+", "_", city_name.lower()).strip("_")
    if city_slug and city_slug in clean_title.lower():
        score += 10.0
    if GOOD_NAME_PATTERNS.search(clean_title):
        score += 16.0
    if PENALTY_NAME_PATTERNS.search(clean_title):
        # Penalize collages slightly so single clean photographs beat busy montages
        if re.search(r"collage|montage", clean_title, re.IGNORECASE):
            score -= 14.0
        else:
            score -= 18.0

    return score


def batch_fetch_thumb_urls(file_titles: list[str], width: int) -> dict[str, str]:
    """Fetch canonical Wikimedia thumbnail URLs in batches of 40."""
    out: dict[str, str] = {}
    for i in range(0, len(file_titles), 40):
        chunk = file_titles[i : i + 40]
        data = api_get({
            "action": "query",
            "titles": "|".join(chunk),
            "prop": "imageinfo",
            "iiprop": "url",
            "iiurlwidth": str(width),
            "format": "json",
        })
        pages = data.get("query", {}).get("pages", {})
        for page in pages.values():
            title = page.get("title")
            infos = page.get("imageinfo") or []
            if title and infos and infos[0].get("thumburl"):
                out[title] = infos[0]["thumburl"]
    return out


def fetch_city_photo(row: dict[str, str]) -> tuple[str, dict[str, Any] | None]:
    cid = row["city_id"]
    name = row["name"]
    state = row["state"]
    state_full = STATE_NAMES.get(state, state)

    article_title = TITLE_OVERRIDES.get(cid, f"{name}, {state_full}")

    # Step 1: Resolve article + get pageimage + first batch of article images
    q1 = api_get({
        "action": "query",
        "titles": article_title,
        "redirects": "1",
        "prop": "pageimages",
        "piprop": "name",
        "format": "json",
    })
    pages = q1.get("query", {}).get("pages", {})
    page = next(iter(pages.values()), {})
    resolved_title = page.get("title")
    if not resolved_title or page.get("missing") is not None:
        sq = api_get({
            "action": "query",
            "list": "search",
            "srsearch": f'"{name}" "{state_full}"',
            "srlimit": "3",
            "format": "json",
        })
        hits = sq.get("query", {}).get("search", [])
        if not hits:
            return cid, None
        resolved_title = hits[0]["title"]
        pageimage_name = None
    else:
        pageimage_name = page.get("pageimage")

    # Step 2: Gather candidate images from the article
    q2 = api_get({
        "action": "query",
        "titles": resolved_title,
        "generator": "images",
        "gimlimit": "50",
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
        "iiurlwidth": "960",
        "format": "json",
    })
    img_pages = q2.get("query", {}).get("pages", {})

    pageimage_title = f"File:{pageimage_name}" if pageimage_name else None
    if pageimage_title and not any(
        p.get("title", "").replace(" ", "_") == pageimage_title.replace(" ", "_")
        for p in img_pages.values()
    ):
        qp = api_get({
            "action": "query",
            "titles": pageimage_title,
            "prop": "imageinfo",
            "iiprop": "url|size|mime|extmetadata",
            "iiurlwidth": "960",
            "format": "json",
        })
        for k, v in qp.get("query", {}).get("pages", {}).items():
            img_pages[f"pi_{k}"] = v

    candidates: list[tuple[float, str, dict[str, Any]]] = []
    for img_page in img_pages.values():
        file_title = img_page.get("title") or ""
        infos = img_page.get("imageinfo") or []
        if not infos:
            continue
        info = infos[0]
        if not is_valid_photo_candidate(file_title, info, min_width=500):
            continue
        is_pi = bool(
            pageimage_title
            and file_title.replace(" ", "_").lower() == pageimage_title.replace(" ", "_").lower()
        )
        sc = score_candidate(file_title, info, name, is_pi)
        candidates.append((sc, file_title, info))

    if not candidates:
        for img_page in img_pages.values():
            file_title = img_page.get("title") or ""
            infos = img_page.get("imageinfo") or []
            if not infos:
                continue
            info = infos[0]
            mime = (info.get("mime") or "").lower()
            clean_title = file_title.replace("File:", "").replace(" ", "_")
            if mime not in ("image/jpeg", "image/webp"):
                continue
            if BAD_NAME_PATTERNS.search(clean_title):
                continue
            w, h = int(info.get("width") or 0), int(info.get("height") or 0)
            if w >= 400 and h >= 300 and (w / max(h, 1)) >= 0.85 and info.get("thumburl"):
                sc = score_candidate(file_title, info, name, False)
                candidates.append((sc, file_title, info))

    if not candidates:
        return cid, None

    candidates.sort(key=lambda item: item[0], reverse=True)
    _, best_title, best_info = candidates[0]

    ext = best_info.get("extmetadata") or {}
    artist = strip_html((ext.get("Artist") or {}).get("value"))
    if len(artist) > 70:
        artist = artist[:67].rstrip() + "..."
    license_short = strip_html((ext.get("LicenseShortName") or {}).get("value")) or "Wikimedia Commons"
    desc = strip_html((ext.get("ImageDescription") or {}).get("value"))
    if len(desc) > 140:
        desc = desc[:137].rstrip() + "..."

    record = {
        "url": best_info["thumburl"],
        "thumb_url": best_info["thumburl"],
        "width": int(best_info.get("width") or 0),
        "height": int(best_info.get("height") or 0),
        "file_title": best_title,
        "caption": desc or f"{name}, {state}",
        "attribution": artist or "Wikimedia Commons contributor",
        "license": license_short,
        "source_url": best_info.get("descriptionurl")
        or f"https://en.wikipedia.org/wiki/{urllib.parse.quote(resolved_title.replace(' ', '_'))}",
        "wikipedia_article": resolved_title,
    }
    return cid, record


def main() -> None:
    with SEED_CSV.open(newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))

    existing: dict[str, dict[str, Any]] = {}
    if OUT_JSON.exists():
        existing = json.loads(OUT_JSON.read_text(encoding="utf-8"))

    to_fetch = [r for r in rows if r["city_id"] not in existing]
    print(f"Loaded {len(existing)} cached photos; fetching {len(to_fetch)} remaining cities politely...")

    results = dict(existing)
    missing: list[str] = []

    for idx, row in enumerate(to_fetch, start=1):
        cid = row["city_id"]
        try:
            _, photo = fetch_city_photo(row)
            if photo:
                results[cid] = photo
                print(f"  [{idx}/{len(to_fetch)}] OK   {cid} -> {photo['file_title']}")
            else:
                missing.append(cid)
                print(f"  [{idx}/{len(to_fetch)}] MISS {cid}")
        except Exception as exc:
            missing.append(cid)
            print(f"  [{idx}/{len(to_fetch)}] ERR  {cid}: {exc}")

        # Checkpoint periodically
        if idx % 10 == 0:
            ordered = {r["city_id"]: results[r["city_id"]] for r in rows if r["city_id"] in results}
            OUT_JSON.write_text(json.dumps(ordered, indent=2, ensure_ascii=False))

    # Batch-fetch crisp 320px thumbnail URLs for any newly added entries
    need_thumbs = [
        rec["file_title"]
        for rec in results.values()
        if rec.get("thumb_url") == rec.get("url") and rec.get("file_title")
    ]
    if need_thumbs:
        print(f"Batch-fetching 320px thumbnails for {len(need_thumbs)} files...")
        thumb_map = batch_fetch_thumb_urls(need_thumbs, 320)
        for rec in results.values():
            ft = rec.get("file_title")
            if ft in thumb_map:
                rec["thumb_url"] = thumb_map[ft]

    ordered = {r["city_id"]: results[r["city_id"]] for r in rows if r["city_id"] in results}
    OUT_JSON.write_text(json.dumps(ordered, indent=2, ensure_ascii=False))
    print(f"\nSaved {len(ordered)}/{len(rows)} city photos to {OUT_JSON}.")
    if missing:
        print("Missing cities:", ", ".join(missing))
        sys.exit(1)


if __name__ == "__main__":
    main()
