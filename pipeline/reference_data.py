"""
Curated reference tables for metrics without a single lightweight unauthenticated
bulk JSON/CSV API endpoint (state/local progressive income taxes, municipal/county
effective property tax rates, weekday commuter/intercity rail departures, and
Civic Floor baselines from Stanford SEDA, FBI UCR/NIBRS, and TPL ParkScore).

Every field sourced here is explicitly tagged as `curated_reference` in
`pipeline/data/data_sources.json`.
"""

from __future__ import annotations

# ---------------------------------------------------------------------------
# 1. State + Local Income Tax Effective Rates at $150k / $300k / $500k (MFJ)
# Approximate effective state income tax rate (fraction of gross income, 0.0-0.13)
# accounting for standard deduction & progressive brackets (2025/2026 schedules).
# ---------------------------------------------------------------------------
STATE_INCOME_TAX_RATES: dict[str, tuple[float, float, float]] = {
    # (eff_rate_150k, eff_rate_300k, eff_rate_500k)
    "AZ": (0.021, 0.023, 0.024),
    "CA": (0.048, 0.072, 0.088),
    "CO": (0.036, 0.039, 0.041),
    "CT": (0.044, 0.053, 0.059),
    "FL": (0.000, 0.000, 0.000),
    "GA": (0.043, 0.048, 0.050),
    "IA": (0.034, 0.036, 0.037),
    "ID": (0.046, 0.052, 0.054),
    "IL": (0.046, 0.048, 0.049),
    "IN": (0.029, 0.030, 0.030),
    "KY": (0.038, 0.039, 0.040),
    "MA": (0.047, 0.049, 0.050),
    "MD": (0.043, 0.048, 0.052),
    "ME": (0.052, 0.062, 0.066),
    "MI": (0.039, 0.041, 0.041),
    "MN": (0.055, 0.068, 0.079),
    "MO": (0.039, 0.044, 0.046),
    "MT": (0.045, 0.052, 0.055),
    "NC": (0.039, 0.041, 0.042),
    "NE": (0.044, 0.050, 0.053),
    "NH": (0.000, 0.000, 0.000),
    "NJ": (0.038, 0.054, 0.066),
    "NM": (0.038, 0.046, 0.050),
    "NY": (0.050, 0.058, 0.066),
    "OH": (0.024, 0.029, 0.032),
    "OR": (0.074, 0.084, 0.091),
    "PA": (0.0307, 0.0307, 0.0307),
    "RI": (0.038, 0.047, 0.052),
    "SC": (0.044, 0.053, 0.057),
    "TN": (0.000, 0.000, 0.000),
    "TX": (0.000, 0.000, 0.000),
    "UT": (0.043, 0.045, 0.045),
    "VA": (0.047, 0.052, 0.054),
    "VT": (0.050, 0.065, 0.074),
    "WA": (0.000, 0.000, 0.000),
    "WI": (0.046, 0.054, 0.061),
}

# Local/municipal/county income tax add-ons (fraction of gross income)
LOCAL_INCOME_TAX_ADDON: dict[str, float] = {
    # Maryland counties & Baltimore City (~3.0%-3.2%)
    "bethesda-md": 0.030,
    "takoma-park-md": 0.030,
    "baltimore-md": 0.032,
    # Pennsylvania local EIT (~1.0% suburbs, ~3.0% Pittsburgh)
    "ardmore-pa": 0.010,
    "media-pa": 0.010,
    "narberth-pa": 0.010,
    "swarthmore-pa": 0.010,
    "pittsburgh-pa": 0.030,
    # Ohio municipal income tax (2.0% - 2.5%)
    "shaker-heights-oh": 0.0225,
    "columbus-oh": 0.025,
    "cincinnati-oh": 0.018,
    "cleveland-oh": 0.025,
    # Indiana county income tax (Marion ~2.02%)
    "indianapolis-in": 0.020,
    # Missouri city earnings tax (1.0%)
    "kansas-city-mo": 0.010,
    "st-louis-mo": 0.010,
    # Kentucky local occupational tax (Jefferson ~2.2%)
    "louisville-ky": 0.022,
    # Michigan local (Grand Rapids 1.5%)
    "grand-rapids-mi": 0.015,
    # Oregon Metro SHS / Multnomah Preschool tax kicks in above $200k MFJ
    "portland-or": 0.012,
}

# ---------------------------------------------------------------------------
# 2. Effective Municipal/County Property Tax Rate (annual % of market value)
# Grounded in Census ACS / Tax Foundation county + NJ/NY/IL/PA municipal rates.
# ---------------------------------------------------------------------------
PROPERTY_TAX_RATE: dict[str, float] = {
    # Rail Suburbs
    "montclair-nj": 0.0245,
    "maplewood-nj": 0.0255,
    "brookline-ma": 0.0098,
    "ardmore-pa": 0.0175,
    "bethesda-md": 0.0102,
    "hinsdale-il": 0.0195,
    "mill-valley-ca": 0.0112,
    "larchmont-ny": 0.0218,
    "madison-nj": 0.0195,
    "metuchen-nj": 0.0235,
    "media-pa": 0.0205,
    "collingswood-nj": 0.0265,
    "evanston-il": 0.0225,
    "kirkwood-mo": 0.0128,
    "decatur-ga": 0.0122,
    "summit-nj": 0.0188,
    "ridgewood-nj": 0.0212,
    "hoboken-nj": 0.0158,
    "bronxville-ny": 0.0205,
    "tarrytown-ny": 0.0238,
    "rye-ny": 0.0182,
    "westport-ct": 0.0145,
    "cambridge-ma": 0.0065,
    "somerville-ma": 0.0096,
    "newton-ma": 0.0104,
    "narberth-pa": 0.0178,
    "swarthmore-pa": 0.0215,
    "takoma-park-md": 0.0132,
    "alexandria-va": 0.0111,
    "arlington-va": 0.0103,
    "oak-park-il": 0.0278,
    "la-grange-il": 0.0220,
    "naperville-il": 0.0210,
    "shaker-heights-oh": 0.0285,
    "royal-oak-mi": 0.0168,
    "berkeley-ca": 0.0122,
    "burlingame-ca": 0.0114,
    "palo-alto-ca": 0.0115,
    "pasadena-ca": 0.0116,
    "edmonds-wa": 0.0094,
    # Mid-Sized Cities
    "raleigh-nc": 0.0096,
    "minneapolis-mn": 0.0132,
    "richmond-va": 0.0118,
    "pittsburgh-pa": 0.0185,
    "denver-co": 0.0062,
    "austin-tx": 0.0182,
    "charlotte-nc": 0.0092,
    "nashville-tn": 0.0068,
    "portland-me": 0.0138,
    "madison-wi": 0.0182,
    "salt-lake-city-ut": 0.0062,
    "columbus-oh": 0.0168,
    "greensboro-nc": 0.0108,
    "tampa-fl": 0.0102,
    "indianapolis-in": 0.0105,
    "cincinnati-oh": 0.0178,
    "portland-or": 0.0112,
    "sacramento-ca": 0.0112,
    "boise-id": 0.0068,
    "baltimore-md": 0.0178,
    "spokane-wa": 0.0102,
    "kansas-city-mo": 0.0125,
    "st-louis-mo": 0.0132,
    "omaha-ne": 0.0188,
    "des-moines-ia": 0.0175,
    "milwaukee-wi": 0.0218,
    "grand-rapids-mi": 0.0135,
    "cleveland-oh": 0.0212,
    "buffalo-ny": 0.0185,
    "rochester-ny": 0.0245,
    "providence-ri": 0.0148,
    "new-haven-ct": 0.0225,
    "durham-nc": 0.0112,
    "charleston-sc": 0.0056,
    "greenville-sc": 0.0062,
    "savannah-ga": 0.0112,
    "st-petersburg-fl": 0.0104,
    "louisville-ky": 0.0106,
    "chattanooga-tn": 0.0072,
    "tucson-az": 0.0086,
    "colorado-springs-co": 0.0052,
    # Lifestyle & University Towns
    "boulder-co": 0.0064,
    "louisville-co": 0.0068,
    "chapel-hill-nc": 0.0128,
    "charlottesville-va": 0.0096,
    "park-city-ut": 0.0054,
    "encinitas-ca": 0.0110,
    "bend-or": 0.0086,
    "ann-arbor-mi": 0.0175,
    "burlington-vt": 0.0195,
    "asheville-nc": 0.0084,
    "bozeman-mt": 0.0078,
    "santa-barbara-ca": 0.0110,
    "portsmouth-nh": 0.0142,
    "saratoga-springs-ny": 0.0148,
    "ithaca-ny": 0.0215,
    "northampton-ma": 0.0142,
    "missoula-mt": 0.0088,
    "santa-fe-nm": 0.0064,
    "san-luis-obispo-ca": 0.0110,
    "bellingham-wa": 0.0088,
}

# ---------------------------------------------------------------------------
# 3. Direct Weekday Rail Departures (Commuter Rail + Rapid Transit + Amtrak)
# Approximate daily weekday departures in both directions from primary local
# rail station(s). 0 = no direct passenger rail.
# ---------------------------------------------------------------------------
DAILY_RAIL_DEPARTURES: dict[str, int] = {
    # Rail Suburbs (strong transit connections)
    "montclair-nj": 68,       # NJT Montclair-Boonton (6 stations)
    "maplewood-nj": 92,       # NJT Morris & Essex Midtown Direct
    "brookline-ma": 340,      # MBTA Green Line C & D branches
    "ardmore-pa": 98,         # SEPTA Paoli/Thorndale + Amtrak Keystone
    "bethesda-md": 290,       # WMATA Red Line
    "hinsdale-il": 88,        # Metra BNSF (3 stations)
    "mill-valley-ca": 18,     # Larkspur Ferry / Golden Gate express transit
    "larchmont-ny": 118,      # Metro-North New Haven Line
    "madison-nj": 78,         # NJT Morris & Essex Midtown Direct
    "metuchen-nj": 106,       # NJT Northeast Corridor
    "media-pa": 72,           # SEPTA Media/Wawa + Route 101 Trolley
    "collingswood-nj": 180,   # PATCO Speedline (24/7 rapid transit)
    "evanston-il": 260,       # CTA Purple Line + Metra UP-N
    "kirkwood-mo": 12,        # Amtrak Missouri River Runner + MetroLink nearby
    "decatur-ga": 190,        # MARTA Blue Line
    "summit-nj": 112,         # NJT Morris & Essex + Gladstone junction
    "ridgewood-nj": 96,       # NJT Main & Bergen County Lines
    "hoboken-nj": 420,        # PATH + NJT Terminal + Hudson-Bergen Light Rail
    "bronxville-ny": 114,     # Metro-North Harlem Line
    "tarrytown-ny": 102,      # Metro-North Hudson Line
    "rye-ny": 108,            # Metro-North New Haven Line
    "westport-ct": 94,        # Metro-North New Haven Line
    "cambridge-ma": 420,      # MBTA Red Line + Green Line + Commuter Rail
    "somerville-ma": 360,     # MBTA Red/Orange/Green Line Extension
    "newton-ma": 220,         # MBTA Green Line D + Framingham/Worcester Rail
    "narberth-pa": 84,        # SEPTA Paoli/Thorndale
    "swarthmore-pa": 56,      # SEPTA Media/Wawa
    "takoma-park-md": 260,    # WMATA Red Line (Takoma)
    "alexandria-va": 320,     # WMATA Blue/Yellow + VRE + Amtrak
    "arlington-va": 410,      # WMATA Orange/Silver/Blue/Yellow
    "oak-park-il": 290,       # CTA Green & Blue Lines + Metra UP-W
    "la-grange-il": 88,       # Metra BNSF + Amtrak
    "naperville-il": 94,      # Metra BNSF + Amtrak
    "shaker-heights-oh": 130, # RTA Blue & Green Light Rail
    "royal-oak-mi": 10,       # Amtrak Wolverine
    "berkeley-ca": 340,       # BART Red/Orange + Amtrak Capitol Corridor
    "burlingame-ca": 92,      # Caltrain + Millbrae BART adjacent
    "palo-alto-ca": 104,      # Caltrain (Baby Bullet)
    "pasadena-ca": 210,       # LA Metro A Line
    "edmonds-wa": 24,         # Sounder North + Amtrak Cascades + Ferry
    # Mid-Sized Cities
    "raleigh-nc": 16,         # Amtrak Piedmont/Carolinian/Silver Star
    "minneapolis-mn": 240,    # Metro Blue/Green Light Rail + Northstar + Amtrak
    "richmond-va": 28,        # Amtrak Northeast Regional (Staples Mill & Main St)
    "pittsburgh-pa": 140,     # PRT Light Rail ("T") + Amtrak
    "denver-co": 280,         # RTD Commuter & Light Rail (Union Station) + Amtrak
    "austin-tx": 46,          # CapMetro Rail Red Line + Amtrak
    "charlotte-nc": 150,      # LYNX Blue Line + CityLYNX + Amtrak
    "nashville-tn": 14,       # WeGo Star Commuter Rail
    "portland-me": 10,        # Amtrak Downeaster
    "madison-wi": 0,          # Bus rapid transit only, no passenger rail
    "salt-lake-city-ut": 210, # TRAX Light Rail + FrontRunner Commuter Rail
    "columbus-oh": 0,         # No passenger rail
    "greensboro-nc": 12,      # Amtrak Piedmont/Carolinian/Crescent
    "tampa-fl": 28,           # TECO Streetcar + Amtrak
    "indianapolis-in": 2,     # Amtrak Cardinal (3x/wk)
    "cincinnati-oh": 32,      # Connector Streetcar + Amtrak Cardinal
    "portland-or": 310,       # MAX Light Rail + WES + Streetcar + Amtrak Cascades
    "sacramento-ca": 170,     # SacRT Light Rail + Amtrak Capitol Corridor
    "boise-id": 0,            # No passenger rail
    "baltimore-md": 265,      # Amtrak NEC/Acela + MARC Penn/Camden + MTA Light Rail & Metro
    "spokane-wa": 4,          # Amtrak Empire Builder
    "kansas-city-mo": 68,     # KC Streetcar + Amtrak
    "st-louis-mo": 180,       # MetroLink Red/Blue + Amtrak Lincoln Service
    "omaha-ne": 2,            # Amtrak California Zephyr
    "des-moines-ia": 0,       # No passenger rail
    "milwaukee-wi": 58,       # Amtrak Hiawatha (14/day) + The Hop Streetcar
    "grand-rapids-mi": 2,     # Amtrak Pere Marquette
    "cleveland-oh": 190,      # RTA Red/Blue/Green Rail + Amtrak
    "buffalo-ny": 120,        # Metro Rail + Amtrak Empire Service
    "rochester-ny": 8,        # Amtrak Empire Service / Maple Leaf
    "providence-ri": 98,      # MBTA Providence/Stoughton + Amtrak Acela/NER
    "new-haven-ct": 148,      # Metro-North + Shore Line East + Hartford Line + Amtrak
    "durham-nc": 14,          # Amtrak Piedmont/Carolinian
    "charleston-sc": 4,       # Amtrak Silver Meteor / Palmetto
    "greenville-sc": 2,       # Amtrak Crescent
    "savannah-ga": 6,         # Amtrak Silver Service / Palmetto
    "st-petersburg-fl": 0,    # SunRunner BRT, no rail
    "louisville-ky": 0,       # No passenger rail
    "chattanooga-tn": 0,      # No passenger rail
    "tucson-az": 42,          # Sun Link Streetcar + Amtrak Sunset Ltd
    "colorado-springs-co": 0, # No passenger rail
    # Lifestyle & University Towns
    "boulder-co": 0,          # Flatiron Flyer BRT (no rail yet)
    "louisville-co": 0,       # Flatiron Flyer BRT
    "chapel-hill-nc": 0,      # Free Chapel Hill Transit bus, no rail
    "charlottesville-va": 10, # Amtrak Northeast Regional / Crescent / Cardinal
    "park-city-ut": 0,        # Free transit buses, no rail
    "encinitas-ca": 32,       # NCTD Coaster Commuter Rail
    "bend-or": 0,             # No passenger rail
    "ann-arbor-mi": 10,       # Amtrak Wolverine
    "burlington-vt": 4,       # Amtrak Ethan Allen Express
    "asheville-nc": 0,        # No passenger rail
    "bozeman-mt": 0,          # No passenger rail
    "santa-barbara-ca": 12,   # Amtrak Pacific Surfliner / Coast Starlight
    "portsmouth-nh": 6,       # C&J Express / Dover Downeaster nearby
    "saratoga-springs-ny": 4, # Amtrak Adirondack / Ethan Allen
    "ithaca-ny": 0,           # No passenger rail
    "northampton-ma": 6,      # Amtrak Valley Flyer / Vermonter
    "missoula-mt": 0,         # No passenger rail
    "santa-fe-nm": 18,        # New Mexico Rail Runner Express
    "san-luis-obispo-ca": 6,  # Amtrak Pacific Surfliner / Coast Starlight
    "bellingham-wa": 8,       # Amtrak Cascades
}

# ---------------------------------------------------------------------------
# 4. Civic Floor Reference Metrics
# Tuple: (school_value_add_seda, violent_crime_per_100k, property_crime_per_100k, park_access_score)
# - school_value_add_seda: Stanford SEDA income-adjusted learning growth index
#   (0.0 = national avg, +0.3 to +1.8 = strong value-add, negative = lagging)
# - violent_crime_per_100k: FBI UCR/NIBRS approximate rate per 100k residents
# - property_crime_per_100k: FBI UCR/NIBRS approximate rate per 100k residents
# - park_access_score: Trust for Public Land / municipal park acreage & 10-min walkability (0-100)
# ---------------------------------------------------------------------------
CIVIC_FLOOR_REF: dict[str, tuple[float, float, float, float]] = {
    # Rail Suburbs
    "montclair-nj":       (0.65, 165, 1150, 78),
    "maplewood-nj":       (0.62, 130, 1280, 76),
    "brookline-ma":       (1.35,  95,  980, 88),
    "ardmore-pa":         (1.20, 115, 1350, 74),
    "bethesda-md":        (1.15, 110, 1420, 82),
    "hinsdale-il":        (1.42,  48,  720, 76),
    "mill-valley-ca":     (1.18, 125, 1650, 95),
    "larchmont-ny":       (1.25,  62,  820, 74),
    "madison-nj":         (1.12,  55,  680, 75),
    "metuchen-nj":        (0.95,  72,  950, 70),
    "media-pa":           (0.88, 145, 1320, 76),
    "collingswood-nj":    (0.55, 195, 1850, 72),
    "evanston-il":        (0.72, 265, 2240, 86),
    "kirkwood-mo":        (0.92, 118, 1780, 74),
    "decatur-ga":         (1.05, 185, 2150, 75),
    "summit-nj":          (1.28,  65,  840, 77),
    "ridgewood-nj":       (1.32,  52,  760, 75),
    "hoboken-nj":         (0.68, 225, 1780, 78),
    "bronxville-ny":      (1.48,  45,  780, 72),
    "tarrytown-ny":       (0.74, 115, 1120, 80),
    "rye-ny":             (1.38,  48,  740, 78),
    "westport-ct":        (1.36,  52,  920, 82),
    "cambridge-ma":       (0.92, 310, 2150, 90),
    "somerville-ma":      (0.75, 235, 1680, 76),
    "newton-ma":          (1.30,  68,  840, 84),
    "narberth-pa":        (1.24,  78,  980, 73),
    "swarthmore-pa":      (1.18,  72,  860, 82),
    "takoma-park-md":     (0.82, 235, 1950, 79),
    "alexandria-va":      (0.58, 195, 1820, 84),
    "arlington-va":       (0.96, 155, 1480, 92),
    "oak-park-il":        (0.78, 245, 2380, 79),
    "la-grange-il":       (1.14,  88, 1120, 74),
    "naperville-il":      (1.26,  82, 1080, 82),
    "shaker-heights-oh":  (0.64, 215, 1720, 80),
    "royal-oak-mi":       (0.74, 165, 1340, 72),
    "berkeley-ca":        (0.85, 490, 4450, 88),
    "burlingame-ca":      (1.16, 165, 2240, 76),
    "palo-alto-ca":       (1.38, 155, 2520, 88),
    "pasadena-ca":        (0.42, 395, 2480, 76),
    "edmonds-wa":         (0.84, 155, 2120, 85),
    # Mid-Sized Cities
    "raleigh-nc":         (0.48, 395, 2350, 74),
    "minneapolis-mn":     (0.32, 820, 4120, 96),
    "richmond-va":        (0.18, 465, 3250, 78),
    "pittsburgh-pa":      (0.35, 485, 2650, 80),
    "denver-co":          (0.28, 795, 4480, 84),
    "austin-tx":          (0.52, 480, 3450, 78),
    "charlotte-nc":       (0.38, 660, 3420, 62),
    "nashville-tn":       (0.22, 920, 3850, 60),
    "portland-me":        (0.62, 235, 2420, 86),
    "madison-wi":         (0.54, 315, 2280, 90),
    "salt-lake-city-ut":  (0.26, 745, 5120, 82),
    "columbus-oh":        (0.14, 545, 3480, 68),
    "greensboro-nc":      (0.12, 720, 3650, 60),
    "tampa-fl":           (0.36, 445, 2240, 66),
    "indianapolis-in":    (0.16, 865, 3540, 56),
    "cincinnati-oh":      (0.24, 685, 3620, 84),
    "portland-or":        (0.34, 640, 4850, 88),
    "sacramento-ca":      (0.18, 620, 3120, 74),
    "boise-id":           (0.58, 285, 1680, 86),
    "baltimore-md":       (0.02,1480, 3950, 74),
    "spokane-wa":         (0.22, 645, 4950, 78),
    "kansas-city-mo":     (0.10,1180, 4350, 72),
    "st-louis-mo":        (0.05,1340, 4820, 80),
    "omaha-ne":           (0.36, 520, 3180, 72),
    "des-moines-ia":      (0.24, 585, 3420, 76),
    "milwaukee-wi":       (0.08,1120, 3380, 74),
    "grand-rapids-mi":    (0.26, 670, 2450, 72),
    "cleveland-oh":       (0.04,1260, 4180, 76),
    "buffalo-ny":         (0.16, 785, 3120, 78),
    "rochester-ny":       (0.08, 720, 3480, 74),
    "providence-ri":      (0.18, 445, 2680, 74),
    "new-haven-ct":       (0.14, 710, 3450, 74),
    "durham-nc":          (0.30, 680, 3320, 70),
    "charleston-sc":      (0.44, 385, 2420, 72),
    "greenville-sc":      (0.46, 515, 3680, 68),
    "savannah-ga":        (0.16, 485, 2940, 72),
    "st-petersburg-fl":   (0.38, 520, 2680, 82),
    "louisville-ky":      (0.22, 685, 3450, 70),
    "chattanooga-tn":     (0.18, 840, 4250, 76),
    "tucson-az":          (0.16, 685, 3680, 68),
    "colorado-springs-co":(0.42, 540, 3180, 80),
    # Lifestyle & University Towns
    "boulder-co":         (0.95, 285, 3120, 96),
    "louisville-co":      (1.12, 115, 1650, 90),
    "chapel-hill-nc":     (1.18, 165, 1980, 82),
    "charlottesville-va": (0.64, 345, 2680, 78),
    "park-city-ut":       (1.08, 155, 2240, 96),
    "encinitas-ca":       (1.14, 165, 1480, 88),
    "bend-or":            (0.76, 195, 2180, 94),
    "ann-arbor-mi":       (1.04, 245, 1960, 90),
    "burlington-vt":      (0.68, 395, 3280, 88),
    "asheville-nc":       (0.56, 645, 4420, 86),
    "bozeman-mt":         (0.84, 265, 2240, 92),
    "santa-barbara-ca":   (0.68, 385, 2450, 90),
    "portsmouth-nh":      (0.92, 165, 1720, 82),
    "saratoga-springs-ny":(0.86, 175, 1820, 84),
    "ithaca-ny":          (0.82, 245, 2860, 88),
    "northampton-ma":     (0.78, 225, 1880, 84),
    "missoula-mt":        (0.64, 385, 3120, 90),
    "santa-fe-nm":        (0.24, 515, 3420, 84),
    "san-luis-obispo-ca": (0.88, 315, 2940, 90),
    "bellingham-wa":      (0.62, 345, 4120, 90),
}

# Fallback median single-family home values ($) ONLY used if a city is missing from Zillow ZHVI CSV
FALLBACK_HOME_VALUE: dict[str, int] = {
    "narberth-pa": 685000,
    "swarthmore-pa": 645000,
    "media-pa": 560000,
    "ardmore-pa": 615000,
    "bronxville-ny": 1650000,
    "larchmont-ny": 1480000,
    "rye-ny": 1820000,
    "montclair-nj": 1080000,
    "maplewood-nj": 920000,
    "park-city-ut": 1680000,
}

# Major regional anchor county FIPS to also fetch from BLS QCEW so 45-min economic
# gravity accurately includes central hub counties (e.g., Manhattan, DC, Boston, SF, Chicago)
ANCHOR_METRO_CORE_COUNTIES: dict[str, list[str]] = {
    "New York-Newark-Jersey City": ["36061", "36047", "36081", "34017", "34013", "34003", "36119"],
    "Boston-Cambridge-Newton": ["25025", "25017", "25021"],
    "Philadelphia-Camden-Wilmington": ["42101", "42091", "42045", "42029", "34007"],
    "Washington-Arlington-Alexandria": ["11001", "51059", "51013", "24031", "51510"],
    "Chicago-Naperville-Elgin": ["17031", "17043", "17097"],
    "San Francisco-Oakland-Berkeley": ["06075", "06001", "06081", "06041", "06085"],
    "San Jose-Sunnyvale-Santa Clara": ["06085", "06081", "06001"],
    "Los Angeles-Long Beach-Anaheim": ["06037", "06059"],
    "Seattle-Tacoma-Bellevue": ["53033", "53061"],
    "Atlanta-Sandy Springs-Alpharetta": ["13121", "13089", "13067", "13135"],
    "Bridgeport-Stamford-Norwalk": ["09001", "36119", "36061"],
    "Detroit-Warren-Dearborn": ["26163", "26125", "26099"],
    "Cleveland-Elyria": ["39035", "39085"],
    "St. Louis": ["29510", "29189"],
    "Minneapolis-St. Paul-Bloomington": ["27053", "27123", "27037"],
    "Denver-Aurora-Lakewood": ["08031", "08005", "08059", "08013"],
    "Boulder": ["08013", "08031", "08059"],
    "Raleigh-Cary": ["37183", "37063"],
    "Durham-Chapel Hill": ["37063", "37135", "37183"],
    "Tampa-St. Petersburg-Clearwater": ["12057", "12103"],
    "San Diego-Chula Vista-Carlsbad": ["06073"],
    "Portland-Vancouver-Hillsboro": ["41051", "41067", "41005"],
    "Austin-Round Rock-Georgetown": ["48453", "48491"],
    "Charlotte-Concord-Gastonia": ["37119", "37025"],
    "Nashville-Davidson-Murfreesboro": ["47037", "47187"],
    "Salt Lake City": ["49035", "49043"],
    "Summit Park": ["49043", "49035"],
    "Ann Arbor": ["26161", "26163"],
    "Providence-Warwick": ["44007", "25025"],
    "New Haven-Milford": ["09009", "09001"],
    "Baltimore-Columbia-Towson": ["24510", "24005", "24003", "24027"],
}

from expansion_200 import (  # noqa: E402
    EXTRA_CIVIC_FLOOR,
    EXTRA_LOCAL_INCOME_TAX,
    EXTRA_METRO_COUNTIES,
    EXTRA_PROPERTY_TAX,
    EXTRA_RAIL_DEPARTURES,
    EXTRA_STATE_INCOME_TAX,
)

STATE_INCOME_TAX_RATES.update(EXTRA_STATE_INCOME_TAX)
LOCAL_INCOME_TAX_ADDON.update(EXTRA_LOCAL_INCOME_TAX)
PROPERTY_TAX_RATE.update(EXTRA_PROPERTY_TAX)
DAILY_RAIL_DEPARTURES.update(EXTRA_RAIL_DEPARTURES)
CIVIC_FLOOR_REF.update(EXTRA_CIVIC_FLOOR)
ANCHOR_METRO_CORE_COUNTIES.update(EXTRA_METRO_COUNTIES)

