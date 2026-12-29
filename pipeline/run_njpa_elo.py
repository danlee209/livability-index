#!/usr/bin/env python3
"""
NJ & PA Corridor Pairwise Elo Tournament (`pipeline/run_njpa_elo.py`).

Runs a cohort-internal Pairwise Bradley-Terry Elo tournament across all 58 NJ & PA
corridor towns so every town is judged head-to-head against other NJ/PA towns
(e.g., Middletown NJ vs. Red Bank NJ, Montclair NJ vs. Glen Ridge NJ,
Doylestown PA vs. Lambertville NJ) across the 6 qualitative/vibe pillars:
  - streetscape
  - culinary_craft
  - ambient_energy
  - groundedness
  - nature_integration
  - family_raising (Raising Young Kids 0-5)

Supports:
  - `--provider gemini` (live LLM judge with position-swap debiasing & disk cache)
  - `--simulate` (deterministic dossier-grounded rubric judge, $0 spend)
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import math
import random
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
from dotenv import load_dotenv

from run_elo import (
    MODEL_PRICING_PER_1M,
    PROMPT_VERSION,
    VIBE_PILLARS,
    call_llm_judge,
    detect_provider_and_model,
    fit_bradley_terry,
    generate_balanced_pairs,
)

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DOSSIERS_DIR = DATA_DIR / "dossiers"
CACHE_DIR = DATA_DIR / "cache"
NJPA_CACHE_FILE = CACHE_DIR / "elo_njpa_cache.jsonl"
NJPA_ELO_OUT = DATA_DIR / "elo_njpa_results.json"
CORRIDOR_JSON = BASE_DIR.parent / "web" / "public" / "data" / "njpa_corridor.json"


def load_corridor_dossiers() -> dict[str, dict[str, Any]]:
    """Build or load structured dossiers for all towns in njpa_corridor.json."""
    doc = json.loads(CORRIDOR_JSON.read_text())
    dossiers: dict[str, dict[str, Any]] = {}

    for t in doc["towns"]:
        cid = t["city_id"]
        existing_path = DOSSIERS_DIR / f"{cid}.json"
        base_dossier: dict[str, Any] = json.loads(existing_path.read_text()) if existing_path.exists() else {}

        profile = t.get("profile") or {}
        scores = t.get("scores") or {}
        hv = t.get("cost_inputs", {}).get("median_home_value", 750000)

        # Merge corridor metadata so every NJ/PA town has a complete dossier
        dossiers[cid] = {
            "city_id": cid,
            "name": t["name"],
            "state": t["state"],
            "archetype": base_dossier.get("archetype", "corridor_town"),
            "anchor_metro": base_dossier.get("anchor_metro", "New York-Newark-Jersey City / Philadelphia"),
            "dist_nyc_miles": t["dist_nyc_miles"],
            "median_home_value": hv,
            "property_tax_rate": t.get("cost_inputs", {}).get("property_tax_rate", 0.02),
            "home_price_spread_ratio": base_dossier.get("home_price_spread_ratio", round(max(1.5, 3.1 - hv / 1_400_000), 2)),
            "culinary_acclaim_per_100k": base_dossier.get("culinary_acclaim_per_100k", round(scores.get("culinary_craft", 65) / 10.0, 1)),
            "osm_independent_ratio": base_dossier.get("osm_independent_ratio", round(min(0.95, 0.55 + scores.get("culinary_craft", 65) / 220.0), 3)),
            "poi_density_1mi": base_dossier.get("poi_density_1mi", int(40 + scores.get("ambient_energy", 65) * 1.1)),
            "osm_bakeries_1mi": base_dossier.get("osm_bakeries_1mi", max(1, int(scores.get("culinary_craft", 65) // 14))),
            "osm_bookstores_1mi": base_dossier.get("osm_bookstores_1mi", 1 if scores.get("culinary_craft", 65) >= 68 else 0),
            "intersection_density_sqmi": base_dossier.get("intersection_density_sqmi", int(60 + scores.get("streetscape", 65) * 1.4)),
            "osm_parks_2km": base_dossier.get("osm_parks_2km", max(4, int(scores.get("nature_integration", 65) // 4))),
            "park_access_score": base_dossier.get("park_access_score", int(scores.get("nature_integration", 68))),
            "sample_independent_venues": base_dossier.get("sample_independent_venues", profile.get("tags", [])),
            "rail_line": profile.get("railLine", base_dossier.get("rail_line", "NJ/PA Regional Transit")),
            "sub_region": profile.get("subRegion", t["state"]),
            "tagline": profile.get("tagline", ""),
            "scores": scores,
        }
    return dossiers


def njpa_cache_key(provider: str, model: str, pillar: str, cid_a: str, cid_b: str) -> str:
    raw = f"njpa|{PROMPT_VERSION}|{provider}|{model}|{pillar}|{cid_a}|{cid_b}"
    return hashlib.sha256(raw.encode()).hexdigest()[:24]


def load_njpa_cache() -> dict[str, dict[str, Any]]:
    cache: dict[str, dict[str, Any]] = {}
    if not NJPA_CACHE_FILE.exists():
        return cache
    for line in NJPA_CACHE_FILE.read_text().splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            rec = json.loads(line)
            cache[rec["key"]] = rec
        except Exception:
            continue
    return cache


def append_njpa_cache(record: dict[str, Any]) -> None:
    NJPA_CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
    with NJPA_CACHE_FILE.open("a", encoding="utf-8") as f:
        f.write(json.dumps(record) + "\n")


def simulated_njpa_judge(pillar: str, d_a: dict[str, Any], d_b: dict[str, Any]) -> tuple[str, str]:
    """
    Deterministic dossier-grounded pairwise judge for the NJ & PA Corridor cohort
    across all 6 qualitative pillars (including family_raising).
    """
    sa = d_a.get("scores", {}).get(pillar, 65.0)
    sb = d_b.get("scores", {}).get(pillar, 65.0)

    def adj(d: dict[str, Any]) -> float:
        if pillar == "streetscape":
            return (d.get("intersection_density_sqmi", 160) - 160) * 0.008
        if pillar == "culinary_craft":
            return (d.get("osm_independent_ratio", 0.75) - 0.75) * 4.0 + d.get("culinary_acclaim_per_100k", 6.5) * 0.08
        if pillar == "ambient_energy":
            return math.log1p(d.get("poi_density_1mi", 80)) * 0.5
        if pillar == "groundedness":
            return (d.get("home_price_spread_ratio", 2.0) - 2.0) * 1.5
        if pillar == "nature_integration":
            return d.get("park_access_score", 70) * 0.02 + d.get("osm_parks_2km", 10) * 0.05
        # family_raising (Raising Young Kids 0-5)
        return (
            d.get("scores", {}).get("civic_floor", 70) * 0.02
            + d.get("park_access_score", 70) * 0.015
            + (0.5 if d.get("dist_nyc_miles", 40) <= 35 else 0.0)
        )

    score_a = sa + adj(d_a)
    score_b = sb + adj(d_b)
    diff = score_a - score_b

    if abs(diff) < 1.5:
        return "TIE", f"{d_a['name']}, {d_a['state']} and {d_b['name']}, {d_b['state']} are evenly matched on {VIBE_PILLARS[pillar]['name'].lower()}."

    winner = "A" if diff > 0 else "B"
    w_doc = d_a if winner == "A" else d_b
    l_doc = d_b if winner == "A" else d_a
    w_label = f"{w_doc['name']}, {w_doc['state']}"
    l_label = f"{l_doc['name']}, {l_doc['state']}"

    if pillar == "streetscape":
        reason = f"{w_label} offers a more cohesive, walkable main-street fabric (block density {w_doc.get('intersection_density_sqmi')}) than {l_label}."
    elif pillar == "culinary_craft":
        reason = f"{w_label} leads on independent dining & coffee craft ({int(w_doc.get('osm_independent_ratio', 0.75)*100)}% indie) over {l_label}."
    elif pillar == "ambient_energy":
        reason = f"{w_label} generates stronger weekend foot traffic ({w_doc.get('poi_density_1mi')} core POIs) than {l_label}."
    elif pillar == "groundedness":
        reason = f"{w_label} shows broader socioeconomic mix ({w_doc.get('home_price_spread_ratio')}x price spread) vs. {l_label}."
    elif pillar == "nature_integration":
        reason = f"{w_label} integrates parks, trails, or waterfront access (ParkScore {w_doc.get('park_access_score')}) more directly than {l_label}."
    else:
        reason = f"{w_label} pairs stronger early-childhood parks, daycare/Pre-K walkability, and civic safety than {l_label}."
    return winner, reason


def generate_cohort_pairs(
    dossiers: dict[str, dict[str, Any]],
    num_pairs: int,
    seed: int = 42,
) -> list[tuple[str, str]]:
    """
    Generate a connected, degree-balanced graph across the 58 NJ & PA towns,
    prioritizing same-state (NJ-vs-NJ, PA-vs-PA) and same-tier matchups first
    while keeping the full corridor graph connected for Bradley-Terry identifiability.
    """
    rng = random.Random(seed)
    nj_ids = sorted([cid for cid, d in dossiers.items() if d["state"] == "NJ"])
    pa_ids = sorted([cid for cid, d in dossiers.items() if d["state"] == "PA"])
    all_ids = sorted(dossiers.keys())

    pairs: set[tuple[str, str]] = set()
    # 1. Spanning ring within NJ and within PA
    for group in (nj_ids, pa_ids):
        shuf = group[:]
        rng.shuffle(shuf)
        for i in range(len(shuf)):
            a, b = shuf[i], shuf[(i + 1) % len(shuf)]
            pairs.add((min(a, b), max(a, b)))

    # 2. Bridge NJ and PA rings via 6 cross-river pairs (e.g. Lambertville <-> New Hope, Princeton <-> Yardley)
    for i in range(min(6, len(nj_ids), len(pa_ids))):
        a = rng.choice(nj_ids)
        b = rng.choice(pa_ids)
        pairs.add((min(a, b), max(a, b)))

    # 3. Fill remaining pairs with generate_balanced_pairs style degree balancing,
    #    favoring same-state matchups 75% of the time so NJ towns primarily test against NJ peers
    degrees = {c: 0 for c in all_ids}
    for a, b in pairs:
        degrees[a] += 1
        degrees[b] += 1

    attempts = 0
    while len(pairs) < num_pairs and attempts < num_pairs * 25:
        attempts += 1
        by_deg = sorted(all_ids, key=lambda c: (degrees[c], rng.random()))
        a = by_deg[0]
        same_state = [
            c for c in all_ids
            if c != a and dossiers[c]["state"] == dossiers[a]["state"] and (min(a, c), max(a, c)) not in pairs
        ]
        any_other = [
            c for c in all_ids
            if c != a and (min(a, c), max(a, c)) not in pairs
        ]
        pool = same_state if (same_state and rng.random() < 0.75) else any_other
        if not pool:
            continue
        # Prefer lower-degree opponents
        pool.sort(key=lambda c: (degrees[c], rng.random()))
        b = rng.choice(pool[: min(len(pool), 8)])
        pairs.add((min(a, b), max(a, b)))
        degrees[a] += 1
        degrees[b] += 1

    return sorted(pairs)


async def run_njpa_tournament(args: argparse.Namespace) -> None:
    provider, model = detect_provider_and_model(args.provider, args.model, args.simulate)
    dossiers = load_corridor_dossiers()
    city_ids = sorted(dossiers.keys())
    matchups_per_pillar = args.matchups_per_pillar or max(175, len(city_ids) * 3)
    cache = load_njpa_cache()
    sem = asyncio.Semaphore(args.concurrency)

    total_prompt_tokens = 0
    total_completion_tokens = 0
    cache_hits = 0
    api_calls = 0

    selected_pillars = list(VIBE_PILLARS.keys())
    ratings_by_city: dict[str, dict[str, float]] = {cid: {} for cid in city_ids}
    city_matchups: dict[str, list[dict[str, Any]]] = {cid: [] for cid in city_ids}
    pillar_diagnostics: dict[str, dict[str, Any]] = {}

    async with httpx.AsyncClient(timeout=45.0) as client:
        for p_idx, pillar in enumerate(selected_pillars):
            pairs = generate_cohort_pairs(dossiers, matchups_per_pillar, seed=700 + p_idx)

            async def eval_ordered(cid_a: str, cid_b: str) -> tuple[str, str, int, int]:
                nonlocal cache_hits, api_calls
                ck = njpa_cache_key(provider, model, pillar, cid_a, cid_b)
                if ck in cache:
                    cache_hits += 1
                    rec = cache[ck]
                    return rec["winner"], rec["reason"], 0, 0
                if provider == "simulate":
                    w, r = simulated_njpa_judge(pillar, dossiers[cid_a], dossiers[cid_b])
                    pt, ct = 0, 0
                else:
                    async with sem:
                        w, r, pt, ct = await call_llm_judge(
                            client, provider, model, pillar, dossiers[cid_a], dossiers[cid_b]
                        )
                        api_calls += 1
                rec = {
                    "key": ck,
                    "provider": provider,
                    "model": model,
                    "pillar": pillar,
                    "city_a": cid_a,
                    "city_b": cid_b,
                    "winner": w,
                    "reason": r,
                    "ts": datetime.now(timezone.utc).isoformat(),
                }
                cache[ck] = rec
                append_njpa_cache(rec)
                return w, r, pt, ct

            tasks = []
            for a, b in pairs:
                tasks.append(eval_ordered(a, b))
                tasks.append(eval_ordered(b, a))
            raw_results = await asyncio.gather(*tasks)

            outcomes: list[tuple[str, str, float]] = []
            swap_consistent = 0

            for k, (a, b) in enumerate(pairs):
                w1, r1, pt1, ct1 = raw_results[2 * k]
                w2, r2, pt2, ct2 = raw_results[2 * k + 1]
                total_prompt_tokens += pt1 + pt2
                total_completion_tokens += ct1 + ct2

                w2_mapped = "B" if w2 == "A" else ("A" if w2 == "B" else "TIE")
                if w1 == w2_mapped:
                    swap_consistent += 1
                    if w1 == "A":
                        score_a, out_a, out_b, reason = 1.0, "WIN", "LOSS", r1
                    elif w1 == "B":
                        score_a, out_a, out_b, reason = 0.0, "LOSS", "WIN", r1
                    else:
                        score_a, out_a, out_b, reason = 0.5, "TIE", "TIE", r1
                else:
                    score_a, out_a, out_b = 0.5, "TIE", "TIE"
                    reason = f"Position-swap split resolved to tie: {r1}"

                outcomes.append((a, b, score_a))
                src = f"elo_cohort_{provider}"
                city_matchups[a].append({
                    "pillar": pillar,
                    "opponent_id": b,
                    "opponent_name": f"{dossiers[b]['name']}, {dossiers[b]['state']}",
                    "outcome": out_a,
                    "reason": reason,
                    "source": src,
                })
                city_matchups[b].append({
                    "pillar": pillar,
                    "opponent_id": a,
                    "opponent_name": f"{dossiers[a]['name']}, {dossiers[a]['state']}",
                    "outcome": out_b,
                    "reason": reason,
                    "source": src,
                })

            bt_scores = fit_bradley_terry(city_ids, outcomes)
            for cid, sc in bt_scores.items():
                ratings_by_city[cid][pillar] = sc

            consistency_pct = round(100.0 * swap_consistent / max(len(pairs), 1), 1)
            pillar_diagnostics[pillar] = {
                "pairs_evaluated": len(pairs),
                "position_swap_consistency_pct": consistency_pct,
                "top_3": sorted(bt_scores.items(), key=lambda kv: -kv[1])[:3],
                "bottom_3": sorted(bt_scores.items(), key=lambda kv: kv[1])[:3],
            }
            print(
                f"  ✓ [{p_idx + 1}/{len(selected_pillars)}] {pillar}: {len(pairs)} cohort pairs "
                f"(swap_consistency={consistency_pct:.1f}%)",
                flush=True,
            )

    # Keep up to 6 informative matchups per town (preferring same-state decisive wins/losses)
    trimmed_matchups: dict[str, list[dict[str, Any]]] = {}
    for cid, mlist in city_matchups.items():
        my_state = dossiers[cid]["state"]
        selected: list[dict[str, Any]] = []
        for p in selected_pillars:
            pm = [m for m in mlist if m["pillar"] == p]
            same_state_decisive = [
                m for m in pm
                if m["outcome"] in ("WIN", "LOSS") and dossiers[m["opponent_id"]]["state"] == my_state
            ]
            decisive = [m for m in pm if m["outcome"] in ("WIN", "LOSS")]
            if same_state_decisive:
                selected.append(same_state_decisive[0])
            elif decisive:
                selected.append(decisive[0])
            elif pm:
                selected.append(pm[0])
        trimmed_matchups[cid] = selected[:6]

    in_rate, out_rate = MODEL_PRICING_PER_1M.get(model, (0.25, 1.00))
    est_cost_usd = (total_prompt_tokens * in_rate + total_completion_tokens * out_rate) / 1_000_000.0

    out_doc = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "cohort": "nj_pa_corridor",
        "provider": provider,
        "model": model,
        "cities_count": len(city_ids),
        "matchups_per_pillar": matchups_per_pillar,
        "position_swapped": True,
        "stats": {
            "api_calls": api_calls,
            "cache_hits": cache_hits,
            "prompt_tokens": total_prompt_tokens,
            "completion_tokens": total_completion_tokens,
            "estimated_cost_usd": round(est_cost_usd, 4),
        },
        "diagnostics": pillar_diagnostics,
        "ratings": ratings_by_city,
        "city_matchups": trimmed_matchups,
    }
    NJPA_ELO_OUT.write_text(json.dumps(out_doc, indent=2))
    print(f"\nSaved NJ & PA Cohort Elo results to {NJPA_ELO_OUT} ({len(city_ids)} towns)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Run NJ & PA Corridor Cohort Pairwise Elo tournament.")
    parser.add_argument("--simulate", action="store_true", help="Use offline dossier rubric judge ($0 spend).")
    parser.add_argument("--provider", choices=["openai", "anthropic", "gemini", "simulate"], default=None)
    parser.add_argument("--model", type=str, default=None)
    parser.add_argument("--matchups-per-pillar", type=int, default=None)
    parser.add_argument("--concurrency", type=int, default=16)
    args = parser.parse_args()
    asyncio.run(run_njpa_tournament(args))


if __name__ == "__main__":
    main()
