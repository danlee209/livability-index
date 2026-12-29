#!/usr/bin/env python3
"""
Fetch verified, landscape-oriented city photographs from Wikipedia & Wikimedia Commons
for all cities in `pipeline/data/seed_cities.csv`.

Outputs:
  - `pipeline/data/city_photos.json`    (primary hero photo per city, backward-compatible)
  - `pipeline/data/city_galleries.json` (list of up to 10 distinct photos per city)

Each photo record contains:
  - url: high-res (~960px) Wikimedia thumbnail URL for City Dossier hero & Lightbox
  - thumb_url: compact (~320px) Wikimedia thumbnail URL for contact-sheet thumbnails & tooltips
  - width / height: original image dimensions
  - file_title: Wikimedia file title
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
HERO_JSON = BASE_DIR / "data" / "city_photos.json"
GALLERY_JSON = BASE_DIR / "data" / "city_galleries.json"

TARGET_PER_CITY = 10

USER_AGENT = "LivabilityIndexPhotoFetcher/2.0 (https://github.com/danlee209/livability-index; educational data project)"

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
    r"red_pog|blue_pog|locator_dot|usa_location|relief_location|"
    r"postcard|engraving|lithograph|oil_on_canvas|newspaper|front_page|"
    r"gravestone|headstone|tombstone|cemetery_gate|obituary|mugshot|"
    r"plaque_for|historical_marker|sign_for|welcome_sign|city_limit_sign|"
    r"sanborn|bird.?s-eye|18\d\d|19[0-3]\d|loc_\d+|habs_|haer_)",
    re.IGNORECASE,
)

BAD_DESC_PATTERNS = re.compile(
    r"(postcard|painting|oil on canvas|engraving|lithograph|woodcut|"
    r"bird's-eye-view|perspective map|sanborn|gravestone|headstone|tombstone|"
    r"mugshot|portrait of|official portrait|seal of|flag of|coat of arms)",
    re.IGNORECASE,
)

GOOD_NAME_PATTERNS = re.compile(
    r"(skyline|downtown|main_st|main_street|village|square|center|centre|"
    r"historic|district|avenue|street|harbor|harbour|waterfront|riverfront|"
    r"aerial|panorama|view|park|plaza|commons|station|college|university|"
    r"bay|beach|mountain|foothills|bridge|promenade|row|neighborhood|market|"
    r"trail|river|lake|theater|theatre|library|city_hall|town_hall|campus)",
    re.IGNORECASE,
)

PENALTY_NAME_PATTERNS = re.compile(
    r"(cemetery|grave|plaque|marker|interior|inside|classroom|gymnasium|"
    r"prison|jail|police_car|fire_truck|parking_lot|freeway|interchange|"
    r"construction|demolition|flood|tornado|hurricane|snowstorm|damage|"
    r"collage|montage|sign\.|sign_|billboard|graveyard)",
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
            time.sleep(0.28)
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


def score_candidate(title: str, info: dict[str, Any], city_name: str, from_wikipedia: bool) -> float:
    clean_title = title.replace("File:", "").replace(" ", "_")
    width = int(info.get("width") or 0)
    height = int(info.get("height") or 0)
    ratio = width / max(height, 1)

    score = 0.0
    if from_wikipedia:
        score += 22.0
    ratio_diff = abs(ratio - 1.5)
    score += max(0.0, 20.0 - ratio_diff * 16.0)

    if width >= 1400:
        score += 12.0
    elif width >= 900:
        score += 7.0

    city_slug = re.sub(r"[^a-z0-9]+", "_", city_name.lower().split("(")[0]).strip("_")
    if city_slug and city_slug in clean_title.lower():
        score += 12.0
    if GOOD_NAME_PATTERNS.search(clean_title):
        score += 16.0
    if PENALTY_NAME_PATTERNS.search(clean_title):
        score -= 18.0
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
    # Derive a clean caption fallback from filename if ImageDescription is missing or generic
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


def fetch_gallery_for_city(
    row: dict[str, str],
    existing_hero: dict[str, Any] | None,
) -> list[dict[str, Any]]:
    cid = row["city_id"]
    raw_name = row["name"]
    clean_name = raw_name.split("(")[0].strip()
    state = row["state"]
    state_full = STATE_NAMES.get(state, state)

    article_title = (
        (existing_hero or {}).get("wikipedia_article")
        or TITLE_OVERRIDES.get(cid)
        or f"{clean_name}, {state_full}"
    )

    # 1. Fetch up to 50 images directly from the city's Wikipedia article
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
    wiki_pages = q_wiki.get("query", {}).get("pages", {})

    scored: list[tuple[float, str, dict[str, Any]]] = []
    for p in wiki_pages.values():
        ft = p.get("title") or ""
        infos = p.get("imageinfo") or []
        if not infos:
            continue
        info = infos[0]
        if is_valid_photo_candidate(ft, info, min_width=500, min_ratio=1.0):
            sc = score_candidate(ft, info, clean_name, from_wikipedia=True)
            scored.append((sc, ft, info))

    # Build deduplicated list starting with existing verified hero photo
    gallery: list[dict[str, Any]] = []
    seen_titles: set[str] = set()
    seen_stems: set[str] = set()

    if existing_hero and existing_hero.get("url"):
        hero_copy = {
            "url": existing_hero["url"],
            "thumb_url": existing_hero.get("thumb_url", existing_hero["url"]),
            "width": existing_hero.get("width", 0),
            "height": existing_hero.get("height", 0),
            "file_title": existing_hero.get("file_title", ""),
            "caption": existing_hero.get("caption", f"{raw_name}, {state}"),
            "attribution": existing_hero.get("attribution", "Wikimedia Commons contributor"),
            "license": existing_hero.get("license", "Wikimedia Commons"),
            "source_url": existing_hero.get("source_url", ""),
        }
        gallery.append(hero_copy)
        if hero_copy["file_title"]:
            seen_titles.add(hero_copy["file_title"].lower())
            seen_stems.add(dedupe_stem(hero_copy["file_title"]))

    scored.sort(key=lambda item: item[0], reverse=True)
    for _, ft, info in scored:
        if len(gallery) >= TARGET_PER_CITY:
            break
        stem = dedupe_stem(ft)
        if ft.lower() in seen_titles or stem in seen_stems:
            continue
        seen_titles.add(ft.lower())
        seen_stems.add(stem)
        gallery.append(info_to_record(ft, info, raw_name, state, article_title))

    # 2. If we still have fewer than TARGET_PER_CITY, top up from Wikimedia Commons search!
    if len(gallery) < TARGET_PER_CITY:
        search_query = f'filetype:bitmap "{clean_name}" "{state_full}"'
        if cid in ("manhattan-ny", "brooklyn-ny", "queens-ny"):
            search_query = f'filetype:bitmap "{clean_name}" "New York"'
        elif cid == "washington-dc":
            search_query = 'filetype:bitmap "Washington, D.C." street OR skyline OR park'

        q_commons = api_get(
            "https://commons.wikimedia.org/w/api.php",
            {
                "action": "query",
                "generator": "search",
                "gsrnamespace": "6",
                "gsrsearch": search_query,
                "gsrlimit": "35",
                "prop": "imageinfo",
                "iiprop": "url|size|mime|extmetadata",
                "iiurlwidth": "960",
                "format": "json",
            },
        )
        c_pages = q_commons.get("query", {}).get("pages", {})
        c_scored: list[tuple[float, str, dict[str, Any]]] = []
        for p in c_pages.values():
            ft = p.get("title") or ""
            infos = p.get("imageinfo") or []
            if not infos:
                continue
            info = infos[0]
            if is_valid_photo_candidate(ft, info, min_width=500, min_ratio=1.0):
                sc = score_candidate(ft, info, clean_name, from_wikipedia=False)
                c_scored.append((sc, ft, info))
        c_scored.sort(key=lambda item: item[0], reverse=True)
        for _, ft, info in c_scored:
            if len(gallery) >= TARGET_PER_CITY:
                break
            stem = dedupe_stem(ft)
            if ft.lower() in seen_titles or stem in seen_stems:
                continue
            seen_titles.add(ft.lower())
            seen_stems.add(stem)
            gallery.append(info_to_record(ft, info, raw_name, state, article_title))

    # 3. Secondary Commons search with state abbreviation if still short (common for small suburbs)
    if len(gallery) < TARGET_PER_CITY:
        q_commons2 = api_get(
            "https://commons.wikimedia.org/w/api.php",
            {
                "action": "query",
                "generator": "search",
                "gsrnamespace": "6",
                "gsrsearch": f'filetype:bitmap "{clean_name}, {state}"',
                "gsrlimit": "30",
                "prop": "imageinfo",
                "iiprop": "url|size|mime|extmetadata",
                "iiurlwidth": "960",
                "format": "json",
            },
        )
        c2_pages = q_commons2.get("query", {}).get("pages", {})
        c2_scored: list[tuple[float, str, dict[str, Any]]] = []
        for p in c2_pages.values():
            ft = p.get("title") or ""
            infos = p.get("imageinfo") or []
            if not infos:
                continue
            info = infos[0]
            if is_valid_photo_candidate(ft, info, min_width=450, min_ratio=0.9):
                sc = score_candidate(ft, info, clean_name, from_wikipedia=False)
                c2_scored.append((sc, ft, info))
        c2_scored.sort(key=lambda item: item[0], reverse=True)
        for _, ft, info in c2_scored:
            if len(gallery) >= TARGET_PER_CITY:
                break
            stem = dedupe_stem(ft)
            if ft.lower() in seen_titles or stem in seen_stems:
                continue
            seen_titles.add(ft.lower())
            seen_stems.add(stem)
            gallery.append(info_to_record(ft, info, raw_name, state, article_title))

    return gallery


def main() -> None:
    with SEED_CSV.open(newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))

    heroes: dict[str, dict[str, Any]] = (
        json.loads(HERO_JSON.read_text(encoding="utf-8")) if HERO_JSON.exists() else {}
    )
    galleries: dict[str, list[dict[str, Any]]] = (
        json.loads(GALLERY_JSON.read_text(encoding="utf-8")) if GALLERY_JSON.exists() else {}
    )

    to_fetch = [r for r in rows if len(galleries.get(r["city_id"], [])) < TARGET_PER_CITY]
    print(
        f"Loaded {len(galleries)} existing galleries; fetching up to {TARGET_PER_CITY} photos for {len(to_fetch)} cities..."
    )

    for idx, row in enumerate(to_fetch, start=1):
        cid = row["city_id"]
        try:
            gal = fetch_gallery_for_city(row, heroes.get(cid))
            galleries[cid] = gal
            if idx % 10 == 0 or idx == len(to_fetch) or len(gal) < TARGET_PER_CITY:
                print(f"  [{idx:3d}/{len(to_fetch)}] {cid:24s} -> {len(gal)} photos")
        except Exception as exc:
            print(f"  [{idx:3d}/{len(to_fetch)}] ERR {cid}: {exc}")

        if idx % 15 == 0:
            ordered_g = {r["city_id"]: galleries[r["city_id"]] for r in rows if r["city_id"] in galleries}
            GALLERY_JSON.write_text(json.dumps(ordered_g, indent=2, ensure_ascii=False))

    # Batch-fetch canonical 320px thumbnails from Wikimedia Commons API for all gallery images that lack one
    need_thumbs = [
        rec["file_title"]
        for gal in galleries.values()
        for rec in gal
        if rec.get("thumb_url") == rec.get("url") and rec.get("file_title")
    ]
    if need_thumbs:
        print(f"\nBatch-fetching 320px thumbnails for {len(need_thumbs)} gallery photos...")
        thumb_map = batch_fetch_thumb_urls("https://commons.wikimedia.org/w/api.php", need_thumbs, 320)
        # Fallback on en.wikipedia.org for any locally uploaded Wikipedia files
        still_missing = [t for t in need_thumbs if t not in thumb_map]
        if still_missing:
            thumb_map.update(batch_fetch_thumb_urls("https://en.wikipedia.org/w/api.php", still_missing, 320))
        for gal in galleries.values():
            for rec in gal:
                ft = rec.get("file_title")
                if ft in thumb_map:
                    rec["thumb_url"] = thumb_map[ft]

    ordered_g = {r["city_id"]: galleries[r["city_id"]] for r in rows if r["city_id"] in galleries}
    GALLERY_JSON.write_text(json.dumps(ordered_g, indent=2, ensure_ascii=False))

    counts = [len(v) for v in ordered_g.values()]
    under = [(cid, len(v)) for cid, v in ordered_g.items() if len(v) < TARGET_PER_CITY]
    print(
        f"\nSaved galleries for {len(ordered_g)}/{len(rows)} cities to {GALLERY_JSON} "
        f"(total={sum(counts)} photos, min={min(counts) if counts else 0}, avg={sum(counts)/max(len(counts),1):.2f})."
    )
    if under:
        print(f"Cities under {TARGET_PER_CITY}: {under}")


if __name__ == "__main__":
    main()
