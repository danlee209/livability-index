"""
Expansion pack adding 100 additional U.S. cities, iconic boroughs, Tier-1 rail
suburbs, regional hubs, and lifestyle/university towns to grow the Livability
Index universe from N = 100 to N = 200.
"""

from __future__ import annotations

# Columns: (city_id, name, state, archetype, fips_place, fips_county, lat, lon, airport, anchor_metro)
NEW_100_SEED_ROWS: list[tuple[str, str, str, str, str, str, float, float, str, str]] = [
    # ---------------- 22 Major Cities & Iconic Boroughs ----------------
    ("manhattan-ny", "Manhattan (NYC)", "NY", "major_metro_core", "3651000", "36061", 40.7831, -73.9712, "LGA", "New York-Newark-Jersey City"),
    ("brooklyn-ny", "Brooklyn (NYC)", "NY", "major_metro_core", "3651000", "36047", 40.6782, -73.9442, "JFK", "New York-Newark-Jersey City"),
    ("queens-ny", "Queens (NYC)", "NY", "major_metro_core", "3651000", "36081", 40.7282, -73.7949, "LGA", "New York-Newark-Jersey City"),
    ("san-francisco-ca", "San Francisco", "CA", "major_metro_core", "0667000", "06075", 37.7749, -122.4194, "SFO", "San Francisco-Oakland-Berkeley"),
    ("boston-ma", "Boston", "MA", "major_metro_core", "2507000", "25025", 42.3601, -71.0589, "BOS", "Boston-Cambridge-Newton"),
    ("chicago-il", "Chicago", "IL", "major_metro_core", "1714000", "17031", 41.8781, -87.6298, "ORD", "Chicago-Naperville-Elgin"),
    ("washington-dc", "Washington", "DC", "major_metro_core", "1150000", "11001", 38.9072, -77.0369, "DCA", "Washington-Arlington-Alexandria"),
    ("seattle-wa", "Seattle", "WA", "major_metro_core", "5363000", "53033", 47.6062, -122.3321, "SEA", "Seattle-Tacoma-Bellevue"),
    ("philadelphia-pa", "Philadelphia", "PA", "major_metro_core", "4260000", "42101", 39.9526, -75.1652, "PHL", "Philadelphia-Camden-Wilmington"),
    ("los-angeles-ca", "Los Angeles", "CA", "major_metro_core", "0644000", "06037", 34.0522, -118.2437, "LAX", "Los Angeles-Long Beach-Anaheim"),
    ("san-diego-ca", "San Diego", "CA", "major_metro_core", "0666000", "06073", 32.7157, -117.1611, "SAN", "San Diego-Chula Vista-Carlsbad"),
    ("miami-fl", "Miami", "FL", "major_metro_core", "1245000", "12086", 25.7617, -80.1918, "MIA", "Miami-Fort Lauderdale-Pompano Beach"),
    ("atlanta-ga", "Atlanta", "GA", "major_metro_core", "1304000", "13121", 33.7490, -84.3880, "ATL", "Atlanta-Sandy Springs-Alpharetta"),
    ("oakland-ca", "Oakland", "CA", "major_metro_core", "0653000", "06001", 37.8044, -122.2712, "OAK", "San Francisco-Oakland-Berkeley"),
    ("san-jose-ca", "San Jose", "CA", "major_metro_core", "0668000", "06085", 37.3382, -121.8863, "SJC", "San Jose-Sunnyvale-Santa Clara"),
    ("dallas-tx", "Dallas", "TX", "major_metro_core", "4819000", "48113", 32.7767, -96.7970, "DFW", "Dallas-Fort Worth-Arlington"),
    ("houston-tx", "Houston", "TX", "major_metro_core", "4835000", "48201", 29.7604, -95.3698, "IAH", "Houston-The Woodlands-Sugar Land"),
    ("phoenix-az", "Phoenix", "AZ", "major_metro_core", "0455000", "04013", 33.4484, -112.0740, "PHX", "Phoenix-Mesa-Chandler"),
    ("detroit-mi", "Detroit", "MI", "major_metro_core", "2622000", "26163", 42.3314, -83.0458, "DTW", "Detroit-Warren-Dearborn"),
    ("new-orleans-la", "New Orleans", "LA", "major_metro_core", "2255000", "22071", 29.9511, -90.0715, "MSY", "New Orleans-Metairie"),
    ("honolulu-hi", "Honolulu", "HI", "major_metro_core", "1517000", "15003", 21.3069, -157.8583, "HNL", "Urban Honolulu"),
    ("jersey-city-nj", "Jersey City", "NJ", "major_metro_core", "3436000", "34017", 40.7178, -74.0431, "EWR", "New York-Newark-Jersey City"),

    # ---------------- 32 Additional Tier-1 Rail & Inner-Ring Suburbs ----------------
    ("princeton-nj", "Princeton", "NJ", "rail_suburb", "3460900", "34021", 40.3573, -74.6672, "EWR", "Trenton-Princeton"),
    ("westfield-nj", "Westfield", "NJ", "rail_suburb", "3479040", "34039", 40.6590, -74.3474, "EWR", "New York-Newark-Jersey City"),
    ("morristown-nj", "Morristown", "NJ", "rail_suburb", "3448300", "34027", 40.7968, -74.4815, "EWR", "New York-Newark-Jersey City"),
    ("south-orange-nj", "South Orange", "NJ", "rail_suburb", "3469274", "34013", 40.7490, -74.2613, "EWR", "New York-Newark-Jersey City"),
    ("millburn-nj", "Millburn", "NJ", "rail_suburb", "3446380", "34013", 40.7259, -74.3038, "EWR", "New York-Newark-Jersey City"),
    ("scarsdale-ny", "Scarsdale", "NY", "rail_suburb", "3665431", "36119", 41.0051, -73.7846, "LGA", "New York-Newark-Jersey City"),
    ("pelham-ny", "Pelham", "NY", "rail_suburb", "3657001", "36119", 40.9098, -73.8079, "LGA", "New York-Newark-Jersey City"),
    ("stamford-ct", "Stamford", "CT", "rail_suburb", "0973000", "09001", 41.0534, -73.5387, "LGA", "Bridgeport-Stamford-Norwalk"),
    ("greenwich-ct", "Greenwich", "CT", "rail_suburb", "0933620", "09001", 41.0262, -73.6282, "LGA", "Bridgeport-Stamford-Norwalk"),
    ("fairfield-ct", "Fairfield", "CT", "rail_suburb", "0926620", "09001", 41.1408, -73.2613, "LGA", "Bridgeport-Stamford-Norwalk"),
    ("lexington-ma", "Lexington", "MA", "rail_suburb", "2535215", "25017", 42.4473, -71.2245, "BOS", "Boston-Cambridge-Newton"),
    ("wellesley-ma", "Wellesley", "MA", "rail_suburb", "2574175", "25021", 42.2968, -71.2924, "BOS", "Boston-Cambridge-Newton"),
    ("arlington-ma", "Arlington", "MA", "rail_suburb", "2501605", "25017", 42.4154, -71.1564, "BOS", "Boston-Cambridge-Newton"),
    ("salem-ma", "Salem", "MA", "rail_suburb", "2559105", "25009", 42.5195, -70.8967, "BOS", "Boston-Cambridge-Newton"),
    ("concord-ma", "Concord", "MA", "rail_suburb", "2515060", "25017", 42.4604, -71.3489, "BOS", "Boston-Cambridge-Newton"),
    ("bryn-mawr-pa", "Bryn Mawr", "PA", "rail_suburb", "4209728", "42091", 40.0209, -75.3135, "PHL", "Philadelphia-Camden-Wilmington"),
    ("wayne-pa", "Wayne", "PA", "rail_suburb", "4281832", "42045", 40.0440, -75.3877, "PHL", "Philadelphia-Camden-Wilmington"),
    ("haddonfield-nj", "Haddonfield", "NJ", "rail_suburb", "3428770", "34007", 39.8915, -75.0377, "PHL", "Philadelphia-Camden-Wilmington"),
    ("falls-church-va", "Falls Church", "VA", "rail_suburb", "5127200", "51610", 38.8823, -77.1711, "DCA", "Washington-Arlington-Alexandria"),
    ("silver-spring-md", "Silver Spring", "MD", "rail_suburb", "2472450", "24031", 38.9907, -77.0261, "DCA", "Washington-Arlington-Alexandria"),
    ("annapolis-md", "Annapolis", "MD", "rail_suburb", "2401600", "24003", 38.9784, -76.4922, "BWI", "Baltimore-Columbia-Towson"),
    ("winnetka-il", "Winnetka", "IL", "rail_suburb", "1782530", "17031", 42.1081, -87.7359, "ORD", "Chicago-Naperville-Elgin"),
    ("wilmette-il", "Wilmette", "IL", "rail_suburb", "1782075", "17031", 42.0723, -87.7228, "ORD", "Chicago-Naperville-Elgin"),
    ("highland-park-il", "Highland Park", "IL", "rail_suburb", "1734722", "17097", 42.1817, -87.8003, "ORD", "Chicago-Naperville-Elgin"),
    ("lakewood-oh", "Lakewood", "OH", "rail_suburb", "3941664", "39035", 41.4820, -81.7982, "CLE", "Cleveland-Elyria"),
    ("st-louis-park-mn", "St. Louis Park", "MN", "rail_suburb", "2757220", "27053", 44.9483, -93.3480, "MSP", "Minneapolis-St. Paul-Bloomington"),
    ("ferndale-mi", "Ferndale", "MI", "rail_suburb", "2627880", "26125", 42.4606, -83.1346, "DTW", "Detroit-Warren-Dearborn"),
    ("santa-monica-ca", "Santa Monica", "CA", "rail_suburb", "0670000", "06037", 34.0195, -118.4912, "LAX", "Los Angeles-Long Beach-Anaheim"),
    ("culver-city-ca", "Culver City", "CA", "rail_suburb", "0617568", "06037", 34.0211, -118.3965, "LAX", "Los Angeles-Long Beach-Anaheim"),
    ("menlo-park-ca", "Menlo Park", "CA", "rail_suburb", "0646870", "06081", 37.4530, -122.1817, "SFO", "San Francisco-Oakland-Berkeley"),
    ("san-mateo-ca", "San Mateo", "CA", "rail_suburb", "0668252", "06081", 37.5630, -122.3255, "SFO", "San Francisco-Oakland-Berkeley"),
    ("bellevue-wa", "Bellevue", "WA", "rail_suburb", "5305210", "53033", 47.6101, -122.2015, "SEA", "Seattle-Tacoma-Bellevue"),

    # ---------------- 26 Additional Mid-Sized Cities ----------------
    ("st-paul-mn", "St. Paul", "MN", "mid_sized_city", "2758000", "27123", 44.9537, -93.0900, "MSP", "Minneapolis-St. Paul-Bloomington"),
    ("tacoma-wa", "Tacoma", "WA", "mid_sized_city", "5370000", "53053", 47.2529, -122.4443, "SEA", "Seattle-Tacoma-Bellevue"),
    ("spokane-wa", "Spokane", "WA", "mid_sized_city", "5367000", "53063", 47.6588, -117.4260, "GEG", "Spokane-Spokane Valley"),
    ("eugene-or", "Eugene", "OR", "mid_sized_city", "4123850", "41039", 44.0521, -123.0868, "EUG", "Eugene-Springfield"),
    ("reno-nv", "Reno", "NV", "mid_sized_city", "3260600", "32031", 39.5296, -119.8138, "RNO", "Reno"),
    ("las-vegas-nv", "Las Vegas", "NV", "mid_sized_city", "3240000", "32003", 36.1699, -115.1398, "LAS", "Las Vegas-Henderson-Paradise"),
    ("albuquerque-nm", "Albuquerque", "NM", "mid_sized_city", "3502000", "35001", 35.0844, -106.6504, "ABQ", "Albuquerque"),
    ("san-antonio-tx", "San Antonio", "TX", "mid_sized_city", "4865000", "48029", 29.4241, -98.4936, "SAT", "San Antonio-New Braunfels"),
    ("fort-worth-tx", "Fort Worth", "TX", "mid_sized_city", "4827000", "48439", 32.7555, -97.3308, "DFW", "Dallas-Fort Worth-Arlington"),
    ("oklahoma-city-ok", "Oklahoma City", "OK", "mid_sized_city", "4055000", "40109", 35.4676, -97.5164, "OKC", "Oklahoma City"),
    ("tulsa-ok", "Tulsa", "OK", "mid_sized_city", "4075000", "40143", 36.1540, -95.9928, "TUL", "Tulsa"),
    ("memphis-tn", "Memphis", "TN", "mid_sized_city", "4748000", "47157", 35.1495, -90.0490, "MEM", "Memphis"),
    ("knoxville-tn", "Knoxville", "TN", "mid_sized_city", "4740000", "47093", 35.9606, -83.9207, "TYS", "Knoxville"),
    ("lexington-ky", "Lexington", "KY", "mid_sized_city", "2146027", "21067", 38.0406, -84.5037, "LEX", "Lexington-Fayette"),
    ("birmingham-al", "Birmingham", "AL", "mid_sized_city", "0107000", "01073", 33.5186, -86.8104, "BHM", "Birmingham-Hoover"),
    ("orlando-fl", "Orlando", "FL", "mid_sized_city", "1253000", "12095", 28.5383, -81.3792, "MCO", "Orlando-Kissimmee-Sanford"),
    ("jacksonville-fl", "Jacksonville", "FL", "mid_sized_city", "1235000", "12031", 30.3322, -81.6557, "JAX", "Jacksonville"),
    ("sarasota-fl", "Sarasota", "FL", "mid_sized_city", "1264175", "12115", 27.3364, -82.5307, "SRQ", "North Port-Sarasota-Bradenton"),
    ("fort-lauderdale-fl", "Fort Lauderdale", "FL", "mid_sized_city", "1224000", "12011", 26.1224, -80.1373, "FLL", "Miami-Fort Lauderdale-Pompano Beach"),
    ("norfolk-va", "Norfolk", "VA", "mid_sized_city", "5157000", "51710", 36.8508, -76.2859, "ORF", "Virginia Beach-Norfolk-Newport News"),
    ("hartford-ct", "Hartford", "CT", "mid_sized_city", "0937000", "09003", 41.7658, -72.6734, "BDL", "Hartford-East Hartford-Middletown"),
    ("worcester-ma", "Worcester", "MA", "mid_sized_city", "2582000", "25027", 42.2626, -71.8023, "BOS", "Worcester"),
    ("albany-ny", "Albany", "NY", "mid_sized_city", "3601000", "36001", 42.6526, -73.7562, "ALB", "Albany-Schenectady-Troy"),
    ("syracuse-ny", "Syracuse", "NY", "mid_sized_city", "3673000", "36067", 43.0481, -76.1474, "SYR", "Syracuse"),
    ("sioux-falls-sd", "Sioux Falls", "SD", "mid_sized_city", "4659020", "46099", 43.5446, -96.7311, "FSD", "Sioux Falls"),
    ("anchorage-ak", "Anchorage", "AK", "mid_sized_city", "0203000", "02020", 61.2181, -149.9003, "ANC", "Anchorage"),

    # ---------------- 20 Additional Lifestyle, Outdoor & University Towns ----------------
    ("fort-collins-co", "Fort Collins", "CO", "lifestyle_uni", "0827425", "08069", 40.5853, -105.0844, "DEN", "Fort Collins"),
    ("durango-co", "Durango", "CO", "lifestyle_uni", "0822035", "08067", 37.2753, -107.8801, "DRO", "Durango"),
    ("steamboat-springs-co", "Steamboat Springs", "CO", "lifestyle_uni", "0873825", "08107", 40.4850, -106.8317, "HDN", "Steamboat Springs"),
    ("flagstaff-az", "Flagstaff", "AZ", "lifestyle_uni", "0423620", "04005", 35.1983, -111.6513, "FLG", "Flagstaff"),
    ("jackson-wy", "Jackson", "WY", "lifestyle_uni", "5640120", "56039", 43.4799, -110.7624, "JAC", "Jackson"),
    ("whitefish-mt", "Whitefish", "MT", "lifestyle_uni", "3079900", "30029", 48.4111, -114.3376, "FCA", "Kalispell"),
    ("ashland-or", "Ashland", "OR", "lifestyle_uni", "4103050", "41029", 42.1946, -122.7095, "MFR", "Medford"),
    ("olympia-wa", "Olympia", "WA", "lifestyle_uni", "5351300", "53067", 47.0379, -122.9007, "SEA", "Olympia-Lacey-Tumwater"),
    ("santa-cruz-ca", "Santa Cruz", "CA", "lifestyle_uni", "0669112", "06087", 36.9741, -122.0308, "SJC", "Santa Cruz-Watsonville"),
    ("monterey-ca", "Monterey", "CA", "lifestyle_uni", "0648872", "06053", 36.6002, -121.8947, "MRY", "Salinas"),
    ("davis-ca", "Davis", "CA", "lifestyle_uni", "0618100", "06113", 38.5449, -121.7405, "SMF", "Sacramento-Roseville-Folsom"),
    ("laguna-beach-ca", "Laguna Beach", "CA", "lifestyle_uni", "0639178", "06059", 33.5427, -117.7854, "SNA", "Los Angeles-Long Beach-Anaheim"),
    ("athens-ga", "Athens", "GA", "lifestyle_uni", "1303440", "13059", 33.9519, -83.3576, "ATL", "Athens-Clarke County"),
    ("gainesville-fl", "Gainesville", "FL", "lifestyle_uni", "1225175", "12001", 29.6516, -82.3248, "GNV", "Gainesville"),
    ("bloomington-in", "Bloomington", "IN", "lifestyle_uni", "1805860", "18105", 39.1653, -86.5264, "IND", "Bloomington"),
    ("iowa-city-ia", "Iowa City", "IA", "lifestyle_uni", "1938595", "19103", 41.6611, -91.5302, "CID", "Iowa City"),
    ("lawrence-ks", "Lawrence", "KS", "lifestyle_uni", "2038900", "20045", 38.9717, -95.2353, "MCI", "Lawrence"),
    ("state-college-pa", "State College", "PA", "lifestyle_uni", "4273808", "42027", 40.7934, -77.8600, "SCE", "State College"),
    ("newport-ri", "Newport", "RI", "lifestyle_uni", "4449960", "44005", 41.4901, -71.3128, "PVD", "Providence-Warwick"),
    ("traverse-city-mi", "Traverse City", "MI", "lifestyle_uni", "2680340", "26055", 44.7631, -85.6206, "TVC", "Traverse City"),
]

# Additional State Income Tax Rates (MFJ eff at 150k / 300k / 500k)
EXTRA_STATE_INCOME_TAX: dict[str, tuple[float, float, float]] = {
    "AK": (0.000, 0.000, 0.000),
    "AL": (0.040, 0.044, 0.046),
    "DC": (0.068, 0.079, 0.089),
    "HI": (0.062, 0.076, 0.088),
    "KS": (0.046, 0.051, 0.053),
    "LA": (0.028, 0.029, 0.030),
    "NV": (0.000, 0.000, 0.000),
    "OK": (0.041, 0.044, 0.046),
    "SD": (0.000, 0.000, 0.000),
    "WY": (0.000, 0.000, 0.000),
}

EXTRA_LOCAL_INCOME_TAX: dict[str, float] = {
    "manhattan-ny": 0.038,
    "brooklyn-ny": 0.038,
    "queens-ny": 0.038,
    "philadelphia-pa": 0.0375,
    "detroit-mi": 0.024,
    "bryn-mawr-pa": 0.010,
    "wayne-pa": 0.010,
    "state-college-pa": 0.0185,
    "silver-spring-md": 0.030,
    "annapolis-md": 0.028,
    "lakewood-oh": 0.015,
    "lexington-ky": 0.0225,
    "birmingham-al": 0.010,
    "bloomington-in": 0.020,
}

EXTRA_PROPERTY_TAX: dict[str, float] = {
    # Major Cities
    "manhattan-ny": 0.0095,
    "brooklyn-ny": 0.0085,
    "queens-ny": 0.0088,
    "san-francisco-ca": 0.0118,
    "boston-ma": 0.0068,
    "chicago-il": 0.0205,
    "washington-dc": 0.0062,
    "seattle-wa": 0.0092,
    "philadelphia-pa": 0.0135,
    "los-angeles-ca": 0.0116,
    "san-diego-ca": 0.0112,
    "miami-fl": 0.0108,
    "atlanta-ga": 0.0104,
    "oakland-ca": 0.0132,
    "san-jose-ca": 0.0115,
    "dallas-tx": 0.0185,
    "houston-tx": 0.0195,
    "phoenix-az": 0.0062,
    "detroit-mi": 0.0245,
    "new-orleans-la": 0.0102,
    "honolulu-hi": 0.0034,
    "jersey-city-nj": 0.0182,
    # Rail Suburbs
    "princeton-nj": 0.0192,
    "westfield-nj": 0.0218,
    "morristown-nj": 0.0198,
    "south-orange-nj": 0.0268,
    "millburn-nj": 0.0186,
    "scarsdale-ny": 0.0212,
    "pelham-ny": 0.0242,
    "stamford-ct": 0.0158,
    "greenwich-ct": 0.0086,
    "fairfield-ct": 0.0168,
    "lexington-ma": 0.0118,
    "wellesley-ma": 0.0104,
    "arlington-ma": 0.0102,
    "salem-ma": 0.0118,
    "concord-ma": 0.0124,
    "bryn-mawr-pa": 0.0172,
    "wayne-pa": 0.0168,
    "haddonfield-nj": 0.0245,
    "falls-church-va": 0.0122,
    "silver-spring-md": 0.0105,
    "annapolis-md": 0.0108,
    "winnetka-il": 0.0218,
    "wilmette-il": 0.0228,
    "highland-park-il": 0.0242,
    "lakewood-oh": 0.0245,
    "st-louis-park-mn": 0.0128,
    "ferndale-mi": 0.0205,
    "santa-monica-ca": 0.0114,
    "culver-city-ca": 0.0116,
    "menlo-park-ca": 0.0114,
    "san-mateo-ca": 0.0114,
    "bellevue-wa": 0.0086,
    # Mid-Sized Cities
    "st-paul-mn": 0.0138,
    "tacoma-wa": 0.0108,
    "spokane-wa": 0.0102,
    "eugene-or": 0.0108,
    "reno-nv": 0.0062,
    "las-vegas-nv": 0.0060,
    "albuquerque-nm": 0.0104,
    "san-antonio-tx": 0.0188,
    "fort-worth-tx": 0.0192,
    "oklahoma-city-ok": 0.0096,
    "tulsa-ok": 0.0102,
    "memphis-tn": 0.0118,
    "knoxville-tn": 0.0068,
    "lexington-ky": 0.0092,
    "birmingham-al": 0.0074,
    "orlando-fl": 0.0102,
    "jacksonville-fl": 0.0096,
    "sarasota-fl": 0.0094,
    "fort-lauderdale-fl": 0.0112,
    "norfolk-va": 0.0118,
    "hartford-ct": 0.0265,
    "worcester-ma": 0.0132,
    "albany-ny": 0.0218,
    "syracuse-ny": 0.0242,
    "sioux-falls-sd": 0.0128,
    "anchorage-ak": 0.0138,
    # Lifestyle & University
    "fort-collins-co": 0.0058,
    "durango-co": 0.0046,
    "steamboat-springs-co": 0.0048,
    "flagstaff-az": 0.0058,
    "jackson-wy": 0.0052,
    "whitefish-mt": 0.0072,
    "ashland-or": 0.0092,
    "olympia-wa": 0.0104,
    "santa-cruz-ca": 0.0112,
    "monterey-ca": 0.0110,
    "davis-ca": 0.0114,
    "laguna-beach-ca": 0.0108,
    "athens-ga": 0.0108,
    "gainesville-fl": 0.0112,
    "bloomington-in": 0.0098,
    "iowa-city-ia": 0.0168,
    "lawrence-ks": 0.0138,
    "state-college-pa": 0.0145,
    "newport-ri": 0.0084,
    "traverse-city-mi": 0.0122,
}

EXTRA_RAIL_DEPARTURES: dict[str, int] = {
    # Major Cities
    "manhattan-ny": 950,      # MTA Subway + LIRR + Metro-North + NJT + PATH + Amtrak NEC
    "brooklyn-ny": 820,       # MTA Subway (18 lines) + LIRR Atlantic Terminal
    "queens-ny": 740,         # MTA Subway + LIRR Jamaica Hub
    "san-francisco-ca": 620,  # BART + Muni Metro + Caltrain
    "boston-ma": 680,         # MBTA Subway + Commuter Rail + Amtrak NEC
    "chicago-il": 780,        # CTA 'L' + Metra + Amtrak
    "washington-dc": 640,     # WMATA Metro + MARC + VRE + Amtrak NEC
    "seattle-wa": 340,        # Link Light Rail + Sounder + Amtrak Cascades
    "philadelphia-pa": 540,   # SEPTA Subway/Regional Rail + PATCO + Amtrak NEC
    "los-angeles-ca": 410,    # LA Metro Rail + Metrolink + Amtrak Surfliner
    "san-diego-ca": 260,      # MTS Trolley + Coaster + Amtrak Surfliner
    "miami-fl": 220,          # Metrorail + Metromover + Tri-Rail + Brightline
    "atlanta-ga": 310,        # MARTA Rail (4 lines)
    "oakland-ca": 440,        # BART Hub + Amtrak Capitol Corridor
    "san-jose-ca": 210,       # Caltrain + VTA Light Rail + ACE + Amtrak
    "dallas-tx": 240,         # DART Light Rail + TRE Commuter Rail + Amtrak
    "houston-tx": 180,        # METRORail (3 lines)
    "phoenix-az": 160,        # Valley Metro Light Rail
    "detroit-mi": 42,         # QLINE + People Mover + Amtrak Wolverine
    "new-orleans-la": 140,    # Historic Streetcars (4 lines) + Amtrak
    "honolulu-hi": 110,       # Skyline Elevated Rail
    "jersey-city-nj": 480,    # PATH (24/7) + Hudson-Bergen Light Rail
    # Rail Suburbs
    "princeton-nj": 96,       # NJT Dinky + Princeton Junction NEC
    "westfield-nj": 82,       # NJT Raritan Valley Line
    "morristown-nj": 84,      # NJT Morris & Essex Midtown Direct
    "south-orange-nj": 94,    # NJT Morris & Essex Midtown Direct
    "millburn-nj": 92,        # NJT Morris & Essex Midtown Direct
    "scarsdale-ny": 124,      # Metro-North Harlem Line
    "pelham-ny": 118,         # Metro-North New Haven Line
    "stamford-ct": 195,       # Metro-North + CTrail + Amtrak NEC
    "greenwich-ct": 126,      # Metro-North New Haven Line
    "fairfield-ct": 92,       # Metro-North New Haven Line
    "lexington-ma": 24,       # Express MBTA Bus to Alewife Red Line
    "wellesley-ma": 68,       # MBTA Framingham/Worcester Line (3 stations)
    "arlington-ma": 60,       # Adjacent Alewife Red Line + high-freq MBTA trunk
    "salem-ma": 74,           # MBTA Newburyport/Rockport Commuter Rail
    "concord-ma": 42,         # MBTA Fitchburg Commuter Rail
    "bryn-mawr-pa": 102,      # SEPTA Paoli/Thorndale + Norristown High Speed
    "wayne-pa": 84,           # SEPTA Paoli/Thorndale
    "haddonfield-nj": 180,    # PATCO Speedline (24/7)
    "falls-church-va": 240,   # WMATA Orange & Silver Lines
    "silver-spring-md": 280,  # WMATA Red Line + MARC Brunswick
    "annapolis-md": 0,        # Commuter bus to DC/BWI, no rail
    "winnetka-il": 78,        # Metra UP-N (3 stations)
    "wilmette-il": 185,       # CTA Purple Line Linden + Metra UP-N
    "highland-park-il": 76,   # Metra UP-N (4 stations)
    "lakewood-oh": 95,        # Adjacent RTA Red Line rapid transit
    "st-louis-park-mn": 32,   # Metro Green Line Extension
    "ferndale-mi": 6,         # Adjacent Royal Oak Amtrak + Woodward BRT
    "santa-monica-ca": 210,   # LA Metro E Line
    "culver-city-ca": 210,    # LA Metro E Line
    "menlo-park-ca": 92,      # Caltrain Electrified
    "san-mateo-ca": 102,      # Caltrain Electrified (3 stations)
    "bellevue-wa": 165,       # Link Light Rail 2 Line
    # Mid-Sized Cities
    "st-paul-mn": 220,        # Metro Green Line + Amtrak Borealis/Empire Builder
    "tacoma-wa": 110,         # T Line Light Rail + Sounder + Amtrak Cascades
    "spokane-wa": 4,
    "eugene-or": 6,           # Amtrak Cascades / Coast Starlight
    "reno-nv": 2,             # Amtrak California Zephyr
    "las-vegas-nv": 0,        # Monorail (tourist only), Brightline West pending
    "albuquerque-nm": 28,     # New Mexico Rail Runner + Amtrak Southwest Chief
    "san-antonio-tx": 4,      # Amtrak Texas Eagle / Sunset Limited
    "fort-worth-tx": 86,      # TEXRail + TRE + Amtrak Heartland Flyer
    "oklahoma-city-ok": 52,   # OKC Streetcar + Amtrak Heartland Flyer
    "tulsa-ok": 0,
    "memphis-tn": 24,         # MATA Trolley + Amtrak City of New Orleans
    "knoxville-tn": 0,
    "lexington-ky": 0,
    "birmingham-al": 2,       # Amtrak Crescent
    "orlando-fl": 64,         # SunRail + Brightline + Amtrak
    "jacksonville-fl": 24,    # Skyway + Amtrak
    "sarasota-fl": 0,
    "fort-lauderdale-fl": 82, # Brightline + Tri-Rail
    "norfolk-va": 115,        # The Tide Light Rail + Amtrak Northeast Regional
    "hartford-ct": 44,        # CTrail Hartford Line + Amtrak
    "worcester-ma": 42,       # MBTA Framingham/Worcester + Amtrak
    "albany-ny": 26,          # Amtrak Empire Service (Rensselaer)
    "syracuse-ny": 8,         # Amtrak Empire Service / Lake Shore Ltd
    "sioux-falls-sd": 0,
    "anchorage-ak": 4,        # Alaska Railroad (seasonal)
    # Lifestyle & University
    "fort-collins-co": 0,
    "durango-co": 0,
    "steamboat-springs-co": 0,
    "flagstaff-az": 2,        # Amtrak Southwest Chief
    "jackson-wy": 0,
    "whitefish-mt": 2,        # Amtrak Empire Builder
    "ashland-or": 0,
    "olympia-wa": 8,          # Amtrak Cascades (Lacey)
    "santa-cruz-ca": 0,
    "monterey-ca": 0,
    "davis-ca": 32,           # Amtrak Capitol Corridor
    "laguna-beach-ca": 0,
    "athens-ga": 0,
    "gainesville-fl": 0,
    "bloomington-in": 0,
    "iowa-city-ia": 0,
    "lawrence-ks": 2,         # Amtrak Southwest Chief
    "state-college-pa": 0,
    "newport-ri": 0,
    "traverse-city-mi": 0,
}

# Tuple: (school_value_add_seda, violent_crime_per_100k, property_crime_per_100k, park_access_score)
EXTRA_CIVIC_FLOOR: dict[str, tuple[float, float, float, float]] = {
    # Major Cities
    "manhattan-ny":       (0.45, 580, 2650, 92),
    "brooklyn-ny":        (0.48, 560, 2150, 88),
    "queens-ny":          (0.62, 410, 1780, 82),
    "san-francisco-ca":   (0.54, 595, 4850, 94),
    "boston-ma":          (0.46, 610, 2240, 90),
    "chicago-il":         (0.32, 920, 3150, 84),
    "washington-dc":      (0.28, 960, 4120, 96),
    "seattle-wa":         (0.64, 685, 5120, 92),
    "philadelphia-pa":    (0.08, 910, 3340, 78),
    "los-angeles-ca":     (0.26, 735, 2950, 70),
    "san-diego-ca":       (0.58, 395, 2050, 82),
    "miami-fl":           (0.44, 565, 3120, 72),
    "atlanta-ga":         (0.22, 845, 4150, 74),
    "oakland-ca":         (0.14, 1420, 6250, 84),
    "san-jose-ca":        (0.68, 445, 2680, 80),
    "dallas-tx":          (0.28, 765, 3650, 66),
    "houston-tx":         (0.26, 1080, 4250, 64),
    "phoenix-az":         (0.24, 785, 3380, 64),
    "detroit-mi":         (0.02, 1890, 4450, 72),
    "new-orleans-la":     (0.12, 1340, 4950, 76),
    "honolulu-hi":        (0.48, 255, 2480, 84),
    "jersey-city-nj":     (0.42, 495, 1920, 74),
    # Rail Suburbs
    "princeton-nj":       (1.44,  68,  980, 86),
    "westfield-nj":       (1.34,  46,  740, 76),
    "morristown-nj":      (0.76, 225, 1520, 78),
    "south-orange-nj":    (0.68, 160, 1420, 76),
    "millburn-nj":        (1.48,  54, 1680, 84),
    "scarsdale-ny":       (1.52,  32,  620, 78),
    "pelham-ny":          (1.26,  58,  840, 74),
    "stamford-ct":        (0.58, 215, 1480, 78),
    "greenwich-ct":       (1.38,  48,  880, 84),
    "fairfield-ct":       (1.18,  72, 1280, 80),
    "lexington-ma":       (1.48,  42,  640, 86),
    "wellesley-ma":       (1.46,  45,  680, 84),
    "arlington-ma":       (1.12,  82,  860, 82),
    "salem-ma":           (0.48, 265, 1420, 78),
    "concord-ma":         (1.38,  52,  680, 92),
    "bryn-mawr-pa":       (1.28,  95, 1220, 76),
    "wayne-pa":           (1.32,  64, 1080, 78),
    "haddonfield-nj":     (1.26,  62,  920, 76),
    "falls-church-va":    (1.24, 115, 1540, 80),
    "silver-spring-md":   (0.72, 265, 2240, 80),
    "annapolis-md":       (0.46, 365, 2180, 82),
    "winnetka-il":        (1.50,  34,  760, 84),
    "wilmette-il":        (1.36,  48,  980, 82),
    "highland-park-il":   (1.28,  65, 1120, 84),
    "lakewood-oh":        (0.68, 215, 1780, 80),
    "st-louis-park-mn":   (0.78, 215, 2580, 88),
    "ferndale-mi":        (0.58, 245, 1680, 72),
    "santa-monica-ca":    (0.96, 585, 4250, 88),
    "culver-city-ca":     (0.84, 385, 3680, 78),
    "menlo-park-ca":      (1.24, 165, 2120, 84),
    "san-mateo-ca":       (0.92, 235, 2420, 80),
    "bellevue-wa":        (1.18, 165, 3120, 88),
    # Mid-Sized Cities
    "st-paul-mn":         (0.30, 645, 3680, 94),
    "tacoma-wa":          (0.24, 965, 6120, 82),
    "spokane-wa":         (0.22, 645, 4950, 78),
    "eugene-or":          (0.46, 395, 3980, 88),
    "reno-nv":            (0.28, 565, 2850, 76),
    "las-vegas-nv":       (0.24, 545, 2950, 64),
    "albuquerque-nm":     (0.08, 1280, 5120, 78),
    "san-antonio-tx":     (0.26, 745, 4350, 64),
    "fort-worth-tx":      (0.28, 545, 3120, 62),
    "oklahoma-city-ok":   (0.20, 685, 3680, 60),
    "tulsa-ok":           (0.14, 965, 4450, 68),
    "memphis-tn":         (0.04, 2120, 6150, 64),
    "knoxville-tn":       (0.24, 715, 3950, 72),
    "lexington-ky":       (0.36, 365, 2680, 72),
    "birmingham-al":      (0.06, 1540, 5120, 68),
    "orlando-fl":         (0.34, 745, 4250, 70),
    "jacksonville-fl":    (0.30, 645, 3120, 66),
    "sarasota-fl":        (0.52, 465, 2850, 78),
    "fort-lauderdale-fl": (0.38, 565, 4120, 72),
    "norfolk-va":         (0.18, 625, 3680, 70),
    "hartford-ct":        (0.04, 865, 3540, 74),
    "worcester-ma":       (0.24, 585, 2120, 74),
    "albany-ny":          (0.14, 785, 3240, 76),
    "syracuse-ny":        (0.08, 845, 3180, 72),
    "sioux-falls-sd":     (0.48, 445, 2850, 80),
    "anchorage-ak":       (0.26, 1080, 4120, 92),
    # Lifestyle & University
    "fort-collins-co":    (0.84, 295, 2680, 90),
    "durango-co":         (0.76, 265, 2950, 94),
    "steamboat-springs-co":(0.92, 185, 2120, 96),
    "flagstaff-az":       (0.56, 485, 3420, 92),
    "jackson-wy":         (0.88, 195, 1980, 97),
    "whitefish-mt":       (0.78, 185, 2120, 95),
    "ashland-or":         (0.84, 195, 2680, 92),
    "olympia-wa":         (0.62, 445, 4120, 88),
    "santa-cruz-ca":      (0.72, 545, 4250, 92),
    "monterey-ca":        (0.68, 345, 2850, 90),
    "davis-ca":           (1.12, 165, 2420, 90),
    "laguna-beach-ca":    (1.18, 185, 1920, 92),
    "athens-ga":          (0.28, 465, 3120, 74),
    "gainesville-fl":     (0.42, 685, 3450, 78),
    "bloomington-in":     (0.62, 345, 2850, 82),
    "iowa-city-ia":       (0.78, 285, 2120, 86),
    "lawrence-ks":        (0.66, 365, 2950, 80),
    "state-college-pa":   (0.96, 125, 1380, 84),
    "newport-ri":         (0.58, 245, 2240, 84),
    "traverse-city-mi":   (0.74, 245, 2120, 90),
}

# Initial vibe priors (used ONLY for dossier culinary acclaim + pre-Elo fallback;
# overwritten by live Gemini 3.5 Flash-Lite Bradley-Terry Elo!)
# Tuple: (streetscape, culinary_craft, ambient_energy, groundedness, nature_integration, acclaim_per_100k)
EXTRA_VIBE_PRIORS: dict[str, tuple[float, float, float, float, float, float]] = {
    # Major Cities
    "manhattan-ny":       (96, 98, 99, 44, 72, 24.0),
    "brooklyn-ny":        (95, 97, 97, 68, 70, 18.5),
    "queens-ny":          (80, 95, 92, 86, 62, 11.2),
    "san-francisco-ca":   (94, 96, 92, 48, 94, 21.5),
    "boston-ma":          (95, 90, 92, 62, 78, 14.8),
    "chicago-il":         (91, 94, 92, 82, 80, 13.5),
    "washington-dc":      (92, 91, 90, 56, 82, 15.2),
    "seattle-wa":         (82, 91, 88, 62, 95, 14.0),
    "philadelphia-pa":    (89, 92, 89, 88, 70, 12.6),
    "los-angeles-ca":     (68, 95, 88, 64, 86, 13.2),
    "san-diego-ca":       (74, 86, 84, 62, 93, 10.4),
    "miami-fl":           (72, 89, 90, 54, 84, 12.2),
    "atlanta-ga":         (64, 86, 84, 72, 68, 10.8),
    "oakland-ca":         (78, 90, 84, 78, 86, 12.4),
    "san-jose-ca":        (56, 78, 72, 54, 72,  6.4),
    "dallas-tx":          (54, 82, 78, 62, 52,  8.2),
    "houston-tx":         (48, 90, 78, 78, 52,  9.8),
    "phoenix-az":         (44, 76, 72, 68, 78,  6.8),
    "detroit-mi":         (66, 82, 74, 92, 62,  8.8),
    "new-orleans-la":     (94, 96, 93, 86, 72, 18.0),
    "honolulu-hi":        (76, 88, 86, 66, 96, 11.6),
    "jersey-city-nj":     (82, 84, 88, 74, 66,  9.2),
    # Rail Suburbs
    "princeton-nj":       (94, 82, 81, 44, 76,  9.8),
    "westfield-nj":       (86, 75, 73, 46, 58,  6.2),
    "morristown-nj":      (81, 79, 80, 62, 68,  7.4),
    "south-orange-nj":    (86, 76, 73, 62, 68,  6.0),
    "millburn-nj":        (85, 76, 71, 34, 70,  6.6),
    "scarsdale-ny":       (88, 68, 62, 24, 64,  5.4),
    "pelham-ny":          (86, 72, 70, 54, 60,  5.8),
    "stamford-ct":        (68, 76, 78, 64, 66,  6.8),
    "greenwich-ct":       (89, 80, 74, 22, 78,  9.2),
    "fairfield-ct":       (80, 76, 72, 52, 74,  6.6),
    "lexington-ma":       (88, 70, 66, 40, 76,  5.8),
    "wellesley-ma":       (89, 72, 66, 26, 74,  6.2),
    "arlington-ma":       (84, 76, 76, 64, 72,  6.8),
    "salem-ma":           (90, 82, 84, 76, 78,  9.4),
    "concord-ma":         (92, 74, 68, 38, 86,  7.0),
    "bryn-mawr-pa":       (86, 78, 76, 52, 62,  7.2),
    "wayne-pa":           (85, 76, 74, 46, 64,  6.8),
    "haddonfield-nj":     (89, 77, 74, 56, 62,  6.8),
    "falls-church-va":    (76, 80, 75, 58, 66,  7.8),
    "silver-spring-md":   (72, 81, 80, 72, 68,  7.4),
    "annapolis-md":       (91, 82, 82, 62, 82, 10.2),
    "winnetka-il":        (90, 68, 60, 22, 74,  5.6),
    "wilmette-il":        (88, 72, 66, 42, 76,  6.0),
    "highland-park-il":   (84, 73, 68, 40, 78,  6.2),
    "lakewood-oh":        (84, 81, 80, 84, 74,  8.0),
    "st-louis-park-mn":   (72, 73, 70, 76, 78,  5.8),
    "ferndale-mi":        (76, 80, 81, 80, 52,  7.4),
    "santa-monica-ca":    (86, 90, 90, 38, 92, 14.5),
    "culver-city-ca":     (76, 85, 82, 54, 70, 10.4),
    "menlo-park-ca":      (80, 76, 70, 24, 72,  7.8),
    "san-mateo-ca":       (78, 82, 78, 52, 74,  8.4),
    "bellevue-wa":        (68, 77, 74, 38, 84,  6.8),
    # Mid-Sized Cities
    "st-paul-mn":         (82, 81, 75, 86, 82,  8.4),
    "tacoma-wa":          (74, 77, 72, 84, 88,  6.8),
    "spokane-wa":         (64, 67, 65, 82, 80,  4.5),
    "eugene-or":          (74, 78, 76, 80, 90,  7.4),
    "reno-nv":            (58, 71, 72, 76, 88,  5.4),
    "las-vegas-nv":       (42, 84, 82, 66, 70,  9.2),
    "albuquerque-nm":     (58, 78, 68, 84, 86,  7.2),
    "san-antonio-tx":     (64, 81, 76, 82, 58,  7.8),
    "fort-worth-tx":      (62, 74, 72, 76, 56,  5.8),
    "oklahoma-city-ok":   (52, 72, 68, 82, 48,  5.4),
    "tulsa-ok":           (62, 73, 68, 84, 62,  5.8),
    "memphis-tn":         (60, 79, 72, 88, 58,  7.6),
    "knoxville-tn":       (66, 73, 72, 81, 80,  5.8),
    "lexington-ky":       (68, 74, 71, 80, 66,  6.2),
    "birmingham-al":      (64, 80, 70, 84, 64,  8.2),
    "orlando-fl":         (54, 76, 76, 68, 60,  6.6),
    "jacksonville-fl":    (46, 66, 64, 74, 72,  4.4),
    "sarasota-fl":        (74, 78, 76, 54, 84,  7.8),
    "fort-lauderdale-fl": (64, 78, 80, 56, 80,  7.4),
    "norfolk-va":         (70, 74, 72, 82, 72,  6.2),
    "hartford-ct":        (68, 70, 65, 84, 58,  5.2),
    "worcester-ma":       (68, 74, 70, 86, 62,  6.0),
    "albany-ny":          (74, 71, 68, 84, 66,  5.4),
    "syracuse-ny":        (68, 69, 66, 86, 64,  5.0),
    "sioux-falls-sd":     (58, 66, 65, 82, 62,  4.4),
    "anchorage-ak":       (52, 70, 64, 80, 96,  5.6),
    # Lifestyle & University
    "fort-collins-co":    (78, 79, 78, 70, 88,  7.8),
    "durango-co":         (80, 76, 76, 62, 97,  8.0),
    "steamboat-springs-co":(78, 74, 74, 42, 98,  8.4),
    "flagstaff-az":       (74, 74, 75, 72, 95,  6.8),
    "jackson-wy":         (80, 80, 78, 18, 99, 12.8),
    "whitefish-mt":       (78, 73, 73, 46, 97,  7.6),
    "ashland-or":         (86, 80, 76, 64, 94,  9.8),
    "olympia-wa":         (74, 74, 72, 78, 91,  6.4),
    "santa-cruz-ca":      (80, 82, 82, 52, 96,  9.6),
    "monterey-ca":        (84, 80, 78, 56, 95,  9.2),
    "davis-ca":           (82, 76, 78, 68, 74,  7.2),
    "laguna-beach-ca":    (88, 84, 82, 24, 95, 11.4),
    "athens-ga":          (78, 82, 82, 78, 66,  9.2),
    "gainesville-fl":     (66, 74, 76, 76, 74,  6.2),
    "bloomington-in":     (78, 77, 79, 78, 74,  7.4),
    "iowa-city-ia":       (80, 78, 80, 80, 70,  8.0),
    "lawrence-ks":        (80, 77, 79, 82, 66,  7.4),
    "state-college-pa":   (74, 71, 78, 74, 78,  5.6),
    "newport-ri":         (94, 85, 84, 46, 88, 13.8),
    "traverse-city-mi":   (82, 82, 79, 68, 93, 10.2),
}

EXTRA_METRO_COUNTIES: dict[str, list[str]] = {
    "Miami-Fort Lauderdale-Pompano Beach": ["12086", "12011", "12099"],
    "Dallas-Fort Worth-Arlington": ["48113", "48439", "48085", "48121"],
    "Houston-The Woodlands-Sugar Land": ["48201", "48157", "48339"],
    "Phoenix-Mesa-Chandler": ["04013"],
    "Trenton-Princeton": ["34021", "34023", "34035"],
    "San Antonio-New Braunfels": ["48029"],
    "Orlando-Kissimmee-Sanford": ["12095", "12117"],
    "Virginia Beach-Norfolk-Newport News": ["51710", "51810", "51550"],
    "Hartford-East Hartford-Middletown": ["09003"],
    "Albany-Schenectady-Troy": ["36001", "36091", "36083"],
    "Sacramento-Roseville-Folsom": ["06067", "06113", "06061"],
    "New Orleans-Metairie": ["22071", "22051"],
    "Urban Honolulu": ["15003"],
    "Oklahoma City": ["40109", "40027"],
    "Memphis": ["47157"],
    "Birmingham-Hoover": ["01073", "01117"],
    "Jacksonville": ["12031"],
}
