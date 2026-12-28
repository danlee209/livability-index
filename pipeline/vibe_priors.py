"""
Calibrated placeholder Structured Vibe scores (1-100) and benchmark matchup
notes for all 100 cities, used until a live paid Elo LLM-judge tournament
overwrites them via `pipeline/run_elo.py`.

Strictly honors SPEC.md calibration anchors:
  - Streetscape:        High = Brookline MA (95) / Montclair NJ (92) | Mid = Richmond VA (74) | Low = Greensboro NC (38)
  - Nature Integration: High = Boulder CO (98) | Mid = Richmond VA (70) | Low = Greensboro NC (42)
  - Groundedness:       High = Richmond VA (89) | Mid = Montclair NJ (58) | Low = Boulder CO (34)
"""

from __future__ import annotations

# Tuple: (streetscape, culinary_craft, ambient_energy, groundedness, nature_integration, acclaim_per_100k)
VIBE_PRIORS: dict[str, tuple[float, float, float, float, float, float]] = {
    # ---------------- 40 Rail Suburbs ----------------
    "montclair-nj":       (92, 88, 84, 58, 62,  9.5),
    "maplewood-nj":       (88, 79, 75, 62, 68,  6.2),
    "brookline-ma":       (95, 86, 88, 52, 74, 11.0),
    "ardmore-pa":         (82, 80, 78, 64, 58,  7.4),
    "bethesda-md":        (78, 82, 81, 44, 66,  8.1),
    "hinsdale-il":        (86, 68, 64, 36, 56,  4.2),
    "mill-valley-ca":     (91, 83, 74, 32, 95, 12.5),
    "larchmont-ny":       (89, 77, 72, 42, 68,  7.8),
    "madison-nj":         (85, 72, 70, 56, 60,  5.0),
    "metuchen-nj":        (77, 73, 71, 74, 50,  5.4),
    "media-pa":           (84, 78, 79, 72, 66,  6.5),
    "collingswood-nj":    (81, 82, 76, 78, 56,  7.6),
    "evanston-il":        (87, 83, 82, 68, 78,  8.2),
    "kirkwood-mo":        (80, 71, 69, 76, 60,  4.8),
    "decatur-ga":         (83, 86, 82, 67, 61, 10.4),
    "summit-nj":          (86, 76, 72, 40, 62,  6.8),
    "ridgewood-nj":       (85, 77, 74, 48, 58,  6.4),
    "hoboken-nj":         (89, 85, 93, 48, 62, 10.8),
    "bronxville-ny":      (91, 74, 70, 28, 58,  7.2),
    "tarrytown-ny":       (84, 76, 73, 66, 78,  6.9),
    "rye-ny":             (88, 74, 68, 34, 72,  6.6),
    "westport-ct":        (84, 78, 71, 31, 74,  8.5),
    "cambridge-ma":       (94, 93, 95, 56, 72, 16.5),
    "somerville-ma":      (84, 89, 91, 69, 58, 12.8),
    "newton-ma":          (87, 76, 71, 46, 70,  6.4),
    "narberth-pa":        (86, 74, 74, 68, 56,  5.8),
    "swarthmore-pa":      (88, 66, 62, 66, 72,  4.5),
    "takoma-park-md":     (83, 76, 74, 76, 68,  6.1),
    "alexandria-va":      (91, 85, 86, 56, 72,  9.8),
    "arlington-va":       (77, 81, 84, 52, 74,  7.5),
    "oak-park-il":        (90, 79, 78, 72, 54,  7.1),
    "la-grange-il":       (83, 74, 73, 64, 54,  5.6),
    "naperville-il":      (72, 71, 72, 54, 64,  4.4),
    "shaker-heights-oh":  (88, 65, 58, 72, 68,  3.9),
    "royal-oak-mi":       (74, 77, 79, 75, 48,  6.0),
    "berkeley-ca":        (88, 92, 88, 60, 86, 15.2),
    "burlingame-ca":      (83, 81, 77, 42, 68,  8.0),
    "palo-alto-ca":       (82, 80, 74, 24, 74,  9.2),
    "pasadena-ca":        (85, 85, 81, 58, 78,  9.4),
    "edmonds-wa":         (80, 74, 71, 62, 88,  6.2),

    # ---------------- 40 Mid-Sized Cities ----------------
    "raleigh-nc":         (60, 75, 72, 71, 64,  6.5),
    "minneapolis-mn":     (81, 88, 83, 82, 84, 11.4),
    "richmond-va":        (74, 86, 80, 89, 70, 10.6),
    "pittsburgh-pa":      (80, 81, 78, 91, 68,  8.8),
    "denver-co":          (71, 84, 83, 64, 76, 10.2),
    "austin-tx":          (64, 91, 89, 58, 72, 13.8),
    "charlotte-nc":       (54, 72, 74, 66, 52,  5.8),
    "nashville-tn":       (58, 84, 86, 61, 56, 10.5),
    "portland-me":        (90, 94, 86, 76, 86, 19.2),
    "madison-wi":         (82, 82, 83, 81, 82,  8.9),
    "salt-lake-city-ut":  (66, 76, 73, 72, 91,  6.8),
    "columbus-oh":        (62, 77, 75, 80, 54,  6.4),
    "greensboro-nc":      (38, 54, 52, 79, 42,  2.8),
    "tampa-fl":           (53, 75, 76, 66, 64,  6.2),
    "indianapolis-in":    (52, 70, 68, 78, 48,  5.2),
    "cincinnati-oh":      (79, 80, 76, 87, 60,  8.1),
    "portland-or":        (83, 94, 85, 74, 88, 16.0),
    "sacramento-ca":      (72, 81, 74, 78, 70,  8.4),
    "boise-id":           (68, 72, 72, 73, 87,  5.6),
    "baltimore-md":       (79, 82, 75, 90, 64,  8.8),
    "spokane-wa":         (64, 67, 65, 82, 80,  4.5),
    "kansas-city-mo":     (65, 78, 73, 84, 54,  7.4),
    "st-louis-mo":        (76, 80, 71, 86, 58,  8.2),
    "omaha-ne":           (61, 73, 68, 83, 50,  5.8),
    "des-moines-ia":      (63, 71, 67, 84, 56,  5.4),
    "milwaukee-wi":       (77, 81, 77, 88, 72,  8.6),
    "grand-rapids-mi":    (69, 76, 73, 82, 62,  6.4),
    "cleveland-oh":       (71, 78, 71, 88, 68,  7.8),
    "buffalo-ny":         (75, 75, 72, 89, 64,  6.8),
    "rochester-ny":       (70, 70, 66, 85, 64,  5.2),
    "providence-ri":      (86, 88, 84, 79, 68, 13.4),
    "new-haven-ct":       (81, 85, 81, 76, 62, 11.8),
    "durham-nc":          (68, 84, 77, 80, 62, 10.2),
    "charleston-sc":      (93, 93, 88, 52, 78, 18.4),
    "greenville-sc":      (74, 76, 77, 74, 72,  6.8),
    "savannah-ga":        (92, 83, 82, 64, 70, 11.5),
    "st-petersburg-fl":   (72, 80, 81, 70, 78,  8.2),
    "louisville-ky":      (72, 80, 74, 85, 58,  8.4),
    "chattanooga-tn":     (68, 73, 72, 79, 86,  6.1),
    "tucson-az":          (58, 81, 71, 81, 84,  8.6),
    "colorado-springs-co":(48, 64, 62, 72, 88,  3.8),

    # ---------------- 20 Lifestyle & University Towns ----------------
    "boulder-co":         (82, 84, 82, 34, 98, 12.2),
    "louisville-co":      (77, 71, 68, 56, 86,  5.8),
    "chapel-hill-nc":     (82, 79, 76, 62, 74,  9.0),
    "charlottesville-va": (84, 85, 80, 68, 82, 11.6),
    "park-city-ut":       (80, 81, 77, 22, 97, 13.0),
    "encinitas-ca":       (78, 82, 79, 44, 92,  9.8),
    "bend-or":            (74, 80, 78, 48, 96,  9.4),
    "ann-arbor-mi":       (86, 86, 85, 72, 76, 11.2),
    "burlington-vt":      (85, 87, 84, 70, 91, 13.6),
    "asheville-nc":       (79, 90, 84, 66, 93, 15.4),
    "bozeman-mt":         (74, 76, 75, 42, 96,  8.4),
    "santa-barbara-ca":   (93, 88, 84, 34, 95, 14.8),
    "portsmouth-nh":      (91, 88, 84, 58, 80, 14.2),
    "saratoga-springs-ny":(87, 81, 80, 60, 76,  9.2),
    "ithaca-ny":          (81, 79, 77, 74, 90,  8.8),
    "northampton-ma":     (87, 83, 81, 75, 82, 10.6),
    "missoula-mt":        (74, 77, 76, 76, 94,  8.0),
    "santa-fe-nm":        (90, 88, 79, 54, 89, 14.5),
    "san-luis-obispo-ca": (84, 80, 79, 60, 92,  9.6),
    "bellingham-wa":      (77, 78, 76, 72, 95,  8.2),
}

from expansion_200 import EXTRA_VIBE_PRIORS  # noqa: E402

VIBE_PRIORS.update(EXTRA_VIBE_PRIORS)

# Representative calibration matchup reasons for immediate UI inspection before live Elo run
BENCHMARK_MATCHUP_TEMPLATES = {
    "streetscape": {
        "high": "Dense mature tree canopies, intact pre-war architectural variety, and narrow pedestrian-scaled blocks beat auto-oriented corridors.",
        "mid": "Historic brick neighborhoods and walkable commercial strips balance out wider suburban arterials.",
        "low": "High-speed multi-lane arterials and strip-center setbacks reduce continuous pedestrian cohesion.",
    },
    "culinary_craft": {
        "high": "High independent-to-chain cafe ratio, acclaimed chef-driven kitchens, and strong bakery/bookstore density.",
        "mid": "Healthy pocket of local roasters and neighborhood bistros alongside standard regional chains.",
        "low": "National chain saturation leaves fewer standout independent culinary third places per capita.",
    },
    "ambient_energy": {
        "high": "Consistent Saturday morning coffee traffic and lively Friday-night sidewalk activity around core nodes.",
        "mid": "Active downtown/village blocks during peak weekend windows with quieter outer residential rings.",
        "low": "Activity concentrates inside private drives and retail lots rather than spontaneous street life.",
    },
    "groundedness": {
        "high": "Broad interquartile home-price spread and durable multi-generational civic institutions resist monoculture.",
        "mid": "Active local civic culture tempered by rising housing barriers that narrow entry-level diversity.",
        "low": "Tight high-end price clustering and resort/tech-enclave dynamics create a narrower socioeconomic bubble.",
    },
    "nature_integration": {
        "high": "Trailheads, waterfronts, or foothills are reachable within a 10-minute walk or bike ride from core blocks.",
        "mid": "Accessible riverfront or greenway corridors woven into neighborhoods without requiring highway travel.",
        "low": "Major natural topography and trail systems require a longer regional drive outside the urban core.",
    },
}
