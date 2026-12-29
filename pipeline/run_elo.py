#!/usr/bin/env python3
"""
Phase 3b: Async Pairwise LLM Judge & Bradley-Terry Elo Engine (`pipeline/run_elo.py`).

Implements the SPEC.md Pairwise Elo Engine Protocol:
  1. Loads structured JSON dossiers (`pipeline/data/dossiers/{city_id}.json`).
  2. Embeds explicit calibration anchors per pillar:
     - Streetscape: High = Brookline MA / Montclair NJ | Mid = Richmond VA | Low = Greensboro NC
     - Nature Integration: High = Boulder CO | Mid = Richmond VA | Low = Greensboro NC
     - Groundedness: High = Richmond VA | Mid = Montclair NJ | Low = Boulder CO
  3. Schedules balanced sparse-graph / Swiss-style pairings (~500 per pillar full,
     or 20 per pillar on 10 benchmark cities with `--dry-run`).
  4. Position-Swap Debiasing: runs EVERY pair in both `(A, B)` and `(B, A)` order
     and requires concise structured JSON: `{ "winner": "A" | "B" | "TIE", "reason": "..." }`.
  5. Disk Caching (`pipeline/data/cache/elo_cache.jsonl`) keyed by
     (provider, model, pillar, city_a, city_b, prompt_version) so reruns never re-bill.
  6. Bradley-Terry MLE fit via `scipy.optimize.minimize` (L-BFGS-B with light L2
     regularization for graph identifiability), scaled cleanly to 1-100.

Backends:
  - Auto-detects `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `GEMINI_API_KEY` (or `--provider`).
  - Supports `--simulate` (offline rubric judge using dossiers & anchors) to verify
    the full pairing -> position-swap -> cache -> Bradley-Terry pipeline with $0 spend.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import math
import os
import random
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
import numpy as np
from dotenv import load_dotenv
from scipy.optimize import minimize

from vibe_priors import VIBE_PRIORS

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DOSSIERS_DIR = DATA_DIR / "dossiers"
CACHE_DIR = DATA_DIR / "cache"
ELO_CACHE_FILE = CACHE_DIR / "elo_cache.jsonl"
ELO_FULL_OUT = DATA_DIR / "elo_results.json"
ELO_DRY_OUT = DATA_DIR / "elo_results_dry_run.json"

PROMPT_VERSION = "v1.1"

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

VIBE_PILLARS: dict[str, dict[str, str]] = {
    "streetscape": {
        "name": "Streetscape & Cohesion",
        "rubric": (
            "Evaluate mature tree canopies, architectural variety, human-scale sidewalks, "
            "historic/coherent urban fabric, and walkability vs. 6-lane stroads, surface parking lots, "
            "and strip-mall sprawl."
        ),
        "anchors": "High = Brookline, MA / Montclair, NJ | Mid = Richmond, VA | Low = Greensboro, NC",
    },
    "culinary_craft": {
        "name": "Culinary & Third-Place Craft",
        "rubric": (
            "Evaluate density and caliber of independent coffee roasters, chef-driven dining, "
            "bakeries, independent bookstores, bars, and strong local gyms vs. national chain dominance."
        ),
        "anchors": "High = Portland, ME / Cambridge, MA / Austin, TX | Mid = Richmond, VA | Low = Greensboro, NC",
    },
    "ambient_energy": {
        "name": "Ambient Energy & Foot Traffic",
        "rubric": (
            "Evaluate visible everyday street life on a Saturday morning or Friday night, "
            "spontaneous pedestrian activity around neighborhood nodes vs. garage-to-parking-lot living."
        ),
        "anchors": "High = Brookline, MA / Hoboken, NJ / Austin, TX | Mid = Richmond, VA | Low = Greensboro, NC",
    },
    "groundedness": {
        "name": "Groundedness / Anti-Bubble",
        "rubric": (
            "Evaluate lived-in civic identity, multi-generational community roots, and socioeconomic "
            "mix (wider interquartile home-price spread) vs. sterile subdivisions or flashy ultra-wealthy "
            "status/resort/tech enclaves."
        ),
        "anchors": "High = Richmond, VA | Mid = Montclair, NJ | Low = Boulder, CO",
    },
    "nature_integration": {
        "name": "Nature Integration",
        "rubric": (
            "Evaluate whether trails, rivers, coastlines, foothills, or mountains are woven directly "
            "into daily 10-minute neighborhood life rather than requiring a 45-minute highway drive."
        ),
        "anchors": "High = Boulder, CO | Mid = Richmond, VA | Low = Greensboro, NC",
    },
    "family_raising": {
        "name": "Raising Young Kids (Ages 0–5)",
        "rubric": (
            "Evaluate how great a place is for raising young kids (infants, toddlers, preschoolers ages 0–5): "
            "stroller-friendly walkability and car-free errands (coffee, daycare, park on foot vs. buckling into a car seat everywhere), "
            "dense neighborhood playgrounds, splash pads, parks, libraries, children's museums, and zoos/aquariums, "
            "universal Pre-K / 3-K & pediatric access, and lively parent/kid community. "
            "Note: Vibrant walkable cities with strong Pre-K, parks, and stroller culture (like Brooklyn, Boston, San Francisco, Chicago) "
            "are genuinely strong for ages 0–5—unlike high-school-focused rankings."
        ),
        "anchors": "High = Brookline, MA / Brooklyn (NYC), NY / Cambridge, MA / San Francisco, CA | Mid = Minneapolis, MN / Montclair, NJ / Manhattan (NYC), NY | Low = Las Vegas, NV / Phoenix, AZ / Memphis, TN",
    },
}

# Approximate per-1M token pricing (USD) for dry-run cost reporting
MODEL_PRICING_PER_1M = {
    "gpt-4o-mini": (0.15, 0.60),
    "gpt-4.1-mini": (0.40, 1.60),
    "claude-3-5-haiku-latest": (0.80, 4.00),
    "gemini-3.5-flash-lite": (0.10, 0.40),
    "gemini-2.5-flash": (0.15, 0.60),
    "gemini-2.0-flash": (0.10, 0.40),
    "simulated-rubric": (0.0, 0.0),
}


def load_dossiers(city_ids: list[str] | None = None) -> dict[str, dict[str, Any]]:
    dossiers: dict[str, dict[str, Any]] = {}
    for p in sorted(DOSSIERS_DIR.glob("*.json")):
        d = json.loads(p.read_text())
        cid = d["city_id"]
        if city_ids is None or cid in city_ids:
            dossiers[cid] = d
    return dossiers


def cache_key(provider: str, model: str, pillar: str, cid_a: str, cid_b: str) -> str:
    raw = f"{PROMPT_VERSION}|{provider}|{model}|{pillar}|{cid_a}|{cid_b}"
    return hashlib.sha256(raw.encode()).hexdigest()[:24]


def load_cache() -> dict[str, dict[str, Any]]:
    cache: dict[str, dict[str, Any]] = {}
    if not ELO_CACHE_FILE.exists():
        return cache
    for line in ELO_CACHE_FILE.read_text().splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            rec = json.loads(line)
            cache[rec["key"]] = rec
        except Exception:
            continue
    return cache


def append_cache(record: dict[str, Any]) -> None:
    ELO_CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
    with ELO_CACHE_FILE.open("a", encoding="utf-8") as f:
        f.write(json.dumps(record) + "\n")


def format_dossier_brief(d: dict[str, Any]) -> str:
    venues = ", ".join(d.get("sample_independent_venues", [])[:5]) or "n/a"
    return (
        f"{d['name']}, {d['state']} ({d['archetype']}, metro: {d.get('anchor_metro', 'n/a')})\n"
        f"  - OSM 1-mi core POIs: {d.get('poi_density_1mi', 'n/a')} "
        f"(independent ratio: {d.get('osm_independent_ratio', 'n/a')}, "
        f"bakeries: {d.get('osm_bakeries_1mi', 'n/a')}, bookstores: {d.get('osm_bookstores_1mi', 'n/a')})\n"
        f"  - Streetscape/pedestrian proxy: {d.get('intersection_density_sqmi', 'n/a')} | "
        f"Parks within 2km: {d.get('osm_parks_2km', 'n/a')} | ParkScore: {d.get('park_access_score', 'n/a')}\n"
        f"  - Culinary acclaim/100k: {d.get('culinary_acclaim_per_100k', 'n/a')} | "
        f"Home price top/bottom spread: {d.get('home_price_spread_ratio', 'n/a')}x "
        f"(median ${d.get('median_home_value', 0):,})\n"
        f"  - Sample independent venues: {venues}"
    )


def build_judge_prompt(pillar: str, d_a: dict[str, Any], d_b: dict[str, Any]) -> tuple[str, str]:
    pinfo = VIBE_PILLARS[pillar]
    system_prompt = (
        "You are an expert urbanist and quantitative livability judge conducting pairwise "
        "Bradley-Terry comparisons of U.S. cities and suburbs. "
        "Base your decision on both the structured evidence dossier AND real-world urban geography. "
        "Avoid position bias. Always respond with valid JSON ONLY: "
        '{"winner": "A" | "B" | "TIE", "reason": "<one concise sentence <= 25 words>"}.'
    )
    user_prompt = (
        f"PILLAR: {pinfo['name']}\n"
        f"RUBRIC: {pinfo['rubric']}\n"
        f"CALIBRATION ANCHORS: {pinfo['anchors']}\n\n"
        f"CITY A:\n{format_dossier_brief(d_a)}\n\n"
        f"CITY B:\n{format_dossier_brief(d_b)}\n\n"
        'Which place wins on this pillar? Reply ONLY with JSON: {"winner": "A"|"B"|"TIE", "reason": "..."}'
    )
    return system_prompt, user_prompt


def parse_judge_json(text: str) -> tuple[str, str]:
    cleaned = text.strip()
    m = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
    if m:
        cleaned = m.group(0)
    try:
        obj = json.loads(cleaned)
        winner = str(obj.get("winner", "TIE")).strip().upper()
        if winner not in ("A", "B", "TIE"):
            winner = "TIE"
        reason = str(obj.get("reason", "")).strip()[:220]
        return winner, reason
    except Exception:
        return "TIE", "Unparseable judge response defaulted to tie."


def simulated_judge(pillar: str, d_a: dict[str, Any], d_b: dict[str, Any]) -> tuple[str, str]:
    """Deterministic offline rubric judge grounded in dossiers + calibration anchors."""
    idx_map = {
        "streetscape": 0,
        "culinary_craft": 1,
        "ambient_energy": 2,
        "groundedness": 3,
        "nature_integration": 4,
    }
    pidx = idx_map[pillar]
    base_a = VIBE_PRIORS[d_a["city_id"]][pidx]
    base_b = VIBE_PRIORS[d_b["city_id"]][pidx]

    # Blend real OSM/Zillow dossier signals into simulated decision
    def dossier_adj(d: dict[str, Any]) -> float:
        if pillar == "streetscape":
            return (d.get("intersection_density_sqmi", 150) - 150) * 0.03
        if pillar == "culinary_craft":
            return (d.get("osm_independent_ratio", 0.7) - 0.7) * 12.0 + d.get("culinary_acclaim_per_100k", 7) * 0.15
        if pillar == "ambient_energy":
            return math.log1p(d.get("poi_density_1mi", 80)) * 1.4
        if pillar == "groundedness":
            return (d.get("home_price_spread_ratio", 2.0) - 2.0) * 3.0
        return d.get("park_access_score", 75) * 0.05

    score_a = base_a + dossier_adj(d_a)
    score_b = base_b + dossier_adj(d_b)
    diff = score_a - score_b

    if abs(diff) < 1.8:
        return "TIE", f"{d_a['name']} and {d_b['name']} are closely matched on {VIBE_PILLARS[pillar]['name'].lower()} proxies."
    winner = "A" if diff > 0 else "B"
    w_doc = d_a if winner == "A" else d_b
    l_doc = d_b if winner == "A" else d_a

    if pillar == "streetscape":
        reason = f"{w_doc['name']} shows stronger walkable block fabric (proxy {w_doc.get('intersection_density_sqmi')}) and cohesive streetscape than {l_doc['name']}."
    elif pillar == "culinary_craft":
        reason = f"{w_doc['name']} leads on independent venue craft ({int(w_doc.get('osm_independent_ratio', 0.7)*100)}% indie, {w_doc.get('culinary_acclaim_per_100k')}/100k acclaim) over {l_doc['name']}."
    elif pillar == "ambient_energy":
        reason = f"{w_doc['name']} generates denser 1-mi core foot traffic ({w_doc.get('poi_density_1mi')} POIs) and weekend street life than {l_doc['name']}."
    elif pillar == "groundedness":
        reason = f"{w_doc['name']} maintains broader civic groundedness ({w_doc.get('home_price_spread_ratio')}x home-price spread) vs. {l_doc['name']}."
    else:
        reason = f"{w_doc['name']} integrates daily trail/park access (ParkScore {w_doc.get('park_access_score')}) more directly into neighborhood life than {l_doc['name']}."
    return winner, reason


async def call_llm_judge(
    client: httpx.AsyncClient,
    provider: str,
    model: str,
    pillar: str,
    d_a: dict[str, Any],
    d_b: dict[str, Any],
) -> tuple[str, str, int, int]:
    if provider == "simulate":
        w, r = simulated_judge(pillar, d_a, d_b)
        return w, r, 0, 0

    sys_prompt, usr_prompt = build_judge_prompt(pillar, d_a, d_b)

    if provider == "openai":
        api_key = os.environ["OPENAI_API_KEY"]
        resp = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json={
                "model": model,
                "temperature": 0.1,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": sys_prompt},
                    {"role": "user", "content": usr_prompt},
                ],
            },
        )
        resp.raise_for_status()
        data = resp.json()
        text = data["choices"][0]["message"]["content"]
        usage = data.get("usage", {})
        w, r = parse_judge_json(text)
        return w, r, int(usage.get("prompt_tokens", 0)), int(usage.get("completion_tokens", 0))

    if provider == "anthropic":
        api_key = os.environ["ANTHROPIC_API_KEY"]
        resp = await client.post(
            "https://api.anthropic.com/v1/messages",
            headers={
                "x-api-key": api_key,
                "anthropic-version": "2023-06-01",
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "max_tokens": 160,
                "temperature": 0.1,
                "system": sys_prompt,
                "messages": [{"role": "user", "content": usr_prompt}],
            },
        )
        resp.raise_for_status()
        data = resp.json()
        text = data["content"][0]["text"]
        usage = data.get("usage", {})
        w, r = parse_judge_json(text)
        return w, r, int(usage.get("input_tokens", 0)), int(usage.get("output_tokens", 0))

    if provider == "gemini":
        api_key = os.environ["GEMINI_API_KEY"]
        url = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"

        last_err: Exception | None = None
        for attempt in range(6):
            try:
                resp = await client.post(
                    url,
                    headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                    json={
                        "model": model,
                        "temperature": 0.1,
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {"role": "system", "content": sys_prompt},
                            {"role": "user", "content": usr_prompt},
                        ],
                    },
                )
            except (httpx.TimeoutException, httpx.TransportError) as exc:
                last_err = exc
                await asyncio.sleep(min(30.0, (2.0**attempt) + random.uniform(0.3, 1.2)))
                continue
            if resp.status_code in (429, 500, 502, 503):
                wait = min(35.0, (2.0**attempt) + random.uniform(0.3, 1.2))
                await asyncio.sleep(wait)
                last_err = httpx.HTTPStatusError(
                    f"HTTP {resp.status_code}", request=resp.request, response=resp
                )
                continue
            resp.raise_for_status()
            data = resp.json()
            text = data["choices"][0]["message"]["content"]
            usage = data.get("usage", {})
            w, r = parse_judge_json(text)
            return (
                w,
                r,
                int(usage.get("prompt_tokens", 0)),
                int(usage.get("completion_tokens", 0)),
            )
        raise last_err or RuntimeError("Gemini judge call failed after retries")

    raise ValueError(f"Unsupported provider: {provider}")


def generate_balanced_pairs(city_ids: list[str], num_pairs: int, seed: int = 42) -> list[tuple[str, str]]:
    """
    Generate a connected, degree-balanced sparse random graph of `num_pairs`
    unordered city matchups (always ensuring a connected spanning ring first).
    """
    rng = random.Random(seed)
    n = len(city_ids)
    max_possible = n * (n - 1) // 2
    target = min(num_pairs, max_possible)

    pairs: set[tuple[str, str]] = set()
    shuffled = city_ids[:]
    rng.shuffle(shuffled)

    # Spanning ring guarantees single connected component for Bradley-Terry identifiability
    for i in range(n):
        a, b = shuffled[i], shuffled[(i + 1) % n]
        pair = (a, b) if a < b else (b, a)
        pairs.add(pair)
        if len(pairs) >= target:
            break

    # Fill remaining pairs prioritizing lower-degree nodes for balanced Swiss coverage
    degrees = {c: 0 for c in city_ids}
    for a, b in pairs:
        degrees[a] += 1
        degrees[b] += 1

    attempts = 0
    while len(pairs) < target and attempts < target * 20:
        attempts += 1
        by_deg = sorted(city_ids, key=lambda c: (degrees[c], rng.random()))
        a = by_deg[0]
        candidates = [c for c in by_deg[1 : min(n, 20)] if (min(a, c), max(a, c)) not in pairs]
        if not candidates:
            candidates = [c for c in city_ids if c != a and (min(a, c), max(a, c)) not in pairs]
        if not candidates:
            break
        b = rng.choice(candidates)
        pair = (a, b) if a < b else (b, a)
        pairs.add(pair)
        degrees[a] += 1
        degrees[b] += 1

    return sorted(pairs)


def fit_bradley_terry(
    city_ids: list[str],
    outcomes: list[tuple[str, str, float]],
    l2_reg: float = 0.02,
) -> dict[str, float]:
    """
    Fit a Bradley-Terry model via `scipy.optimize.minimize` (L-BFGS-B) to
    pairwise outcome tuples `(cid_i, cid_j, score_i)` where `score_i` in {1.0, 0.5, 0.0}.
    Returns ratings scaled smoothly to 1-100.
    """
    idx = {cid: i for i, cid in enumerate(city_ids)}
    n = len(city_ids)

    edges = [(idx[a], idx[b], s) for a, b, s in outcomes]

    def neg_log_lik_and_grad(theta: np.ndarray) -> tuple[float, np.ndarray]:
        nll = 0.5 * l2_reg * float(np.dot(theta, theta))
        grad = l2_reg * theta.copy()
        for i, j, s_i in edges:
            diff = theta[i] - theta[j]
            # Numerically stable log(1 + exp(-diff)) and sigmoid(diff)
            if diff >= 0:
                z = math.exp(-diff)
                p = 1.0 / (1.0 + z)
                log_p = -math.log1p(z)
                log_1mp = -diff - math.log1p(z)
            else:
                z = math.exp(diff)
                p = z / (1.0 + z)
                log_p = diff - math.log1p(z)
                log_1mp = -math.log1p(z)

            nll -= s_i * log_p + (1.0 - s_i) * log_1mp
            d = p - s_i
            grad[i] += d
            grad[j] -= d
        return nll, grad

    res = minimize(
        neg_log_lik_and_grad,
        x0=np.zeros(n, dtype=float),
        jac=True,
        method="L-BFGS-B",
    )
    theta = res.x - np.mean(res.x)

    # Scale theta -> [15, 96] via logistic/min-max hybrid so spread is readable and avoids 0 collapse
    if n <= 1 or np.std(theta) < 1e-8:
        return {cid: 50.0 for cid in city_ids}
    # Normalize z-score then logistic map to 1-100 (preserves exact rank & relative odds)
    z = (theta - np.mean(theta)) / (np.std(theta) + 1e-9)
    # Map z in [-2.2, +2.2] smoothly into [10, 96], clamped [1, 100]
    scaled = 1.0 + 99.0 * (1.0 / (1.0 + np.exp(-0.95 * z)))
    return {cid: round(float(np.clip(scaled[i], 1.0, 100.0)), 1) for i, cid in enumerate(city_ids)}


def detect_provider_and_model(requested_provider: str | None, requested_model: str | None, simulate: bool) -> tuple[str, str]:
    if simulate:
        return "simulate", "simulated-rubric"
    if requested_provider:
        prov = requested_provider
    elif os.environ.get("OPENAI_API_KEY"):
        prov = "openai"
    elif os.environ.get("ANTHROPIC_API_KEY"):
        prov = "anthropic"
    elif os.environ.get("GEMINI_API_KEY"):
        prov = "gemini"
    else:
        print("No LLM API key detected (OPENAI_API_KEY / ANTHROPIC_API_KEY / GEMINI_API_KEY). Falling back to --simulate mode.")
        return "simulate", "simulated-rubric"

    default_models = {
        "openai": "gpt-4o-mini",
        "anthropic": "claude-3-5-haiku-latest",
        "gemini": "gemini-3.5-flash-lite",
        "simulate": "simulated-rubric",
    }
    return prov, requested_model or default_models[prov]


async def run_tournament(args: argparse.Namespace) -> None:
    provider, model = detect_provider_and_model(args.provider, args.model, args.simulate)
    target_cities = BENCHMARK_10 if args.dry_run else None
    dossiers = load_dossiers(target_cities)
    city_ids = sorted(dossiers.keys())
    if len(city_ids) < 2:
        raise RuntimeError("No dossiers found! Run `pipeline/build_dossiers.py` first.")

    matchups_per_pillar = args.matchups_per_pillar or (20 if args.dry_run else max(500, len(city_ids) * 5))
    cache = load_cache()
    sem = asyncio.Semaphore(args.concurrency)

    total_prompt_tokens = 0
    total_completion_tokens = 0
    cache_hits = 0
    api_calls = 0

    out_path = ELO_DRY_OUT if args.dry_run else ELO_FULL_OUT
    existing_doc: dict[str, Any] = (
        json.loads(out_path.read_text()) if args.pillars and out_path.exists() else {}
    )

    ratings_by_city: dict[str, dict[str, float]] = {
        cid: dict(existing_doc.get("ratings", {}).get(cid, {})) for cid in city_ids
    }
    city_matchups: dict[str, list[dict[str, Any]]] = {cid: [] for cid in city_ids}
    pillar_diagnostics: dict[str, dict[str, Any]] = dict(existing_doc.get("diagnostics", {}))

    selected_pillars = (
        [p.strip() for p in args.pillars.split(",") if p.strip() in VIBE_PILLARS]
        if args.pillars
        else list(VIBE_PILLARS.keys())
    )

    async with httpx.AsyncClient(timeout=45.0) as client:
        for p_idx, pillar in enumerate(selected_pillars):
            all_pillar_idx = list(VIBE_PILLARS.keys()).index(pillar)
            pairs = generate_balanced_pairs(city_ids, matchups_per_pillar, seed=100 + all_pillar_idx)

            async def eval_ordered(cid_a: str, cid_b: str) -> tuple[str, str, bool, int, int]:
                nonlocal cache_hits, api_calls
                ck = cache_key(provider, model, pillar, cid_a, cid_b)
                if ck in cache:
                    cache_hits += 1
                    rec = cache[ck]
                    return rec["winner"], rec["reason"], True, 0, 0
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
                    append_cache(rec)
                    return w, r, False, pt, ct

            # Position-swap debiasing: run both (A, B) and (B, A)
            tasks = []
            for a, b in pairs:
                tasks.append(eval_ordered(a, b))
                tasks.append(eval_ordered(b, a))
            raw_results = await asyncio.gather(*tasks)

            outcomes: list[tuple[str, str, float]] = []
            swap_consistent = 0

            for k, (a, b) in enumerate(pairs):
                w1, r1, _, pt1, ct1 = raw_results[2 * k]
                w2, r2, _, pt2, ct2 = raw_results[2 * k + 1]
                total_prompt_tokens += pt1 + pt2
                total_completion_tokens += ct1 + ct2

                # Map w2 (where city_a=b, city_b=a) back into (a, b) frame
                w2_mapped = "B" if w2 == "A" else ("A" if w2 == "B" else "TIE")

                if w1 == w2_mapped:
                    swap_consistent += 1
                    if w1 == "A":
                        score_a = 1.0
                        out_a, out_b = "WIN", "LOSS"
                        reason = r1
                    elif w1 == "B":
                        score_a = 0.0
                        out_a, out_b = "LOSS", "WIN"
                        reason = r1
                    else:
                        score_a = 0.5
                        out_a, out_b = "TIE", "TIE"
                        reason = r1
                else:
                    # Position disagreement -> debiased tie
                    score_a = 0.5
                    out_a, out_b = "TIE", "TIE"
                    reason = f"Position-swap split resolved to tie: {r1}"

                outcomes.append((a, b, score_a))
                city_matchups[a].append(
                    {
                        "pillar": pillar,
                        "opponent_id": b,
                        "opponent_name": f"{dossiers[b]['name']}, {dossiers[b]['state']}",
                        "outcome": out_a,
                        "reason": reason,
                        "source": f"elo_{provider}",
                    }
                )
                city_matchups[b].append(
                    {
                        "pillar": pillar,
                        "opponent_id": a,
                        "opponent_name": f"{dossiers[a]['name']}, {dossiers[a]['state']}",
                        "outcome": out_b,
                        "reason": reason,
                        "source": f"elo_{provider}",
                    }
                )

            bt_scores = fit_bradley_terry(city_ids, outcomes)
            for cid, sc in bt_scores.items():
                ratings_by_city[cid][pillar] = sc

            consistency_pct = round(100.0 * swap_consistent / max(len(pairs), 1), 1)
            pillar_diagnostics[pillar] = {
                "pairs_evaluated": len(pairs),
                "judge_calls": len(pairs) * 2,
                "position_swap_consistency_pct": consistency_pct,
                "top_3": sorted(bt_scores.items(), key=lambda kv: -kv[1])[:3],
                "bottom_3": sorted(bt_scores.items(), key=lambda kv: kv[1])[:3],
            }
            print(
                f"  ✓ [{p_idx + 1}/5] {pillar}: {len(pairs)} pairs "
                f"(swap_consistency={consistency_pct:.1f}%, api={api_calls}, cache={cache_hits})",
                flush=True,
            )

    # Trim matchup list per city to top informative wins/losses across pillars
    trimmed_matchups: dict[str, list[dict[str, Any]]] = {}
    existing_matchups: dict[str, list[dict[str, Any]]] = existing_doc.get("city_matchups", {})
    for cid, mlist in city_matchups.items():
        # Start with existing matchups for untouched pillars when merging
        prior = [m for m in existing_matchups.get(cid, []) if m.get("pillar") not in selected_pillars]
        selected: list[dict[str, Any]] = list(prior)
        for p in selected_pillars:
            pm = [m for m in mlist if m["pillar"] == p]
            decisive = [m for m in pm if m["outcome"] in ("WIN", "LOSS")]
            if decisive:
                selected.append(decisive[0])
            elif pm:
                selected.append(pm[0])
        trimmed_matchups[cid] = selected

    in_rate, out_rate = MODEL_PRICING_PER_1M.get(model, (0.25, 1.00))
    est_cost_usd = (total_prompt_tokens * in_rate + total_completion_tokens * out_rate) / 1_000_000.0

    output_doc = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "mode": "dry_run" if args.dry_run else "full",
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

    out_path.write_text(json.dumps(output_doc, indent=2))

    print(f"\n=== Pairwise Elo Tournament Complete ({output_doc['mode']} | {provider}:{model}) ===")
    print(f"Cities: {len(city_ids)} | Pairs/pillar: {matchups_per_pillar} | API calls: {api_calls} | Cache hits: {cache_hits}")
    print(f"Tokens: {total_prompt_tokens:,} in / {total_completion_tokens:,} out | Est. Cost: ${est_cost_usd:.4f}")
    print(f"Saved: {out_path}\n")
    for pillar in selected_pillars:
        diag = pillar_diagnostics[pillar]
        top_str = ", ".join(f"{c} ({s})" for c, s in diag["top_3"])
        bot_str = ", ".join(f"{c} ({s})" for c, s in diag["bottom_3"])
        print(f"  [{pillar:18s}] swap_consistency={diag['position_swap_consistency_pct']:5.1f}% | Top: {top_str} | Low: {bot_str}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Run async Pairwise Elo tournament with Bradley-Terry fit.")
    parser.add_argument("--dry-run", action="store_true", help="Run on 10 benchmark cities (20 pairs/pillar).")
    parser.add_argument("--simulate", action="store_true", help="Use offline dossier rubric judge ($0 spend).")
    parser.add_argument("--provider", choices=["openai", "anthropic", "gemini", "simulate"], default=None)
    parser.add_argument("--model", type=str, default=None)
    parser.add_argument("--pillars", type=str, default=None, help="Comma-separated subset of pillars to run and merge.")
    parser.add_argument("--matchups-per-pillar", type=int, default=None)
    parser.add_argument("--concurrency", type=int, default=12)
    args = parser.parse_args()
    asyncio.run(run_tournament(args))


if __name__ == "__main__":
    main()
