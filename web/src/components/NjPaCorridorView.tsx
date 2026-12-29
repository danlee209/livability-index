import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, MapPin, Search, Train } from 'lucide-react';
import { calculateMonthlyCost, type IncomeTier, type ScoredCity } from '../lib/scoring';

interface NjPaCorridorViewProps {
  allCities: ScoredCity[];
  incomeTier: IncomeTier;
  selectedCityId: string | null;
  onSelectCity: (city: ScoredCity) => void;
}

interface TownProfile {
  railLine: string;
  commuteLabel: string;
  subRegion: string;
  tagline: string;
  summary: string;
  tradeoff: string;
  tags: string[];
}

interface CorridorRawTown {
  city_id: string;
  name: string;
  state: 'NJ' | 'PA';
  lat: number;
  lon: number;
  dist_nyc_miles: number;
  in_top_200: boolean;
  quality: number;
  young_kids: number;
  streetscape: number;
  beach_access: number;
  cost_inputs: ScoredCity['cost_inputs'];
  profile?: TownProfile;
}

const TOWN_PROFILES: Record<string, TownProfile> = {
  'hoboken-nj': {
    railLine: 'PATH · NJT Terminal · Ferry',
    commuteLabel: '~12–18m to Midtown / WTC',
    subRegion: 'Hudson Gold Coast',
    tagline: 'Dense brownstone-and-highrise mile-square city with Manhattan skyline parks.',
    summary:
      'Unmatched car-free convenience right across the Hudson: Washington Street cafes, waterfront piers, and 24/7 PATH access make it feel like a cleaner, slightly quieter 6th borough for young professionals and stroller-pushing parents.',
    tradeoff: 'Street parking is tight, flood-zone awareness matters in low-lying blocks, and larger 3BR brownstones command steep prices.',
    tags: ['Car-Free', '24/7 PATH', 'Young Kids 0–5'],
  },
  'jersey-city-nj': {
    railLine: 'PATH · HBLR Light Rail',
    commuteLabel: '~15–22m to WTC / 33rd',
    subRegion: 'Hudson Gold Coast',
    tagline: 'Historic brownstone downtown (Paulus Hook / Van Vorst) meets high-rise waterfront.',
    summary:
      'Offers more neighborhood variety and space per dollar than Hoboken while keeping a 15-minute PATH hop into Manhattan. Strong independent dining along Newark Ave and Liberty State Park right at the edge.',
    tradeoff: 'Property taxes jumped after recent revaluations and local public school quality varies sharply by neighborhood.',
    tags: ['Value vs NYC', '24/7 PATH', 'Indie Dining'],
  },
  'montclair-nj': {
    railLine: 'NJT Montclair-Boonton (6 stops)',
    commuteLabel: '~38–48m to Penn Station',
    subRegion: 'Essex County',
    tagline: 'Brooklyn-adjacent arts, indie bookshops, and grand Victorians on First Mountain.',
    summary:
      'The cultural heavyweight of northern NJ suburbs: six train stations, Watchung Plaza & Upper Montclair village nodes, serious independent restaurants, and a diverse, creative parent community.',
    tradeoff: 'Effective property tax rates (~2.45%) are among the highest in the corridor, and weekend train service is sparser than Morris & Essex.',
    tags: ['Arts & Dining', 'Walkable Village', 'Top Quality'],
  },
  'south-orange-nj': {
    railLine: 'NJT Morris & Essex (Midtown Direct)',
    commuteLabel: '~33–40m to Penn Station',
    subRegion: 'Essex County',
    tagline: 'Leafy, civic-minded Seton Hall town with gas-lit streets and fast Midtown Direct rail.',
    summary:
      'Shares the integrated South Orange-Maplewood school district while offering slightly larger lots, a compact walkable village center, and a sub-40-minute one-seat ride into Penn Station.',
    tradeoff: 'High Essex County property taxes (~2.68%) keep monthly carry elevated despite slightly lower purchase prices than Summit/Millburn.',
    tags: ['Midtown Direct', 'Historic Fabric', 'Civic Mix'],
  },
  'maplewood-nj': {
    railLine: 'NJT Morris & Essex (Midtown Direct)',
    commuteLabel: '~35–42m to Penn Station',
    subRegion: 'Essex County',
    tagline: 'Beloved "Brooklyn West" village square with bakeries, porch culture, and Olmsted parks.',
    summary:
      'Maplewood Village is one of the most cohesive, stroller-friendly downtowns in New Jersey—packed with independent coffee, bookstores, Memorial Park, and South Mountain Reservation trails.',
    tradeoff: 'Bidding wars on walkable Tudors near the station are fierce and property taxes (~2.55%) add substantial monthly carry.',
    tags: ['Village Square', 'Midtown Direct', 'Stroller Hub'],
  },
  'ridgewood-nj': {
    railLine: 'NJT Main / Bergen Line',
    commuteLabel: '~45–55m via Secaucus',
    subRegion: 'Bergen County',
    tagline: 'Polished Bergen County hub with a sprawling walkable downtown and top-tier schools.',
    summary:
      'Combines an unusually lively, restaurant-heavy East Ridgewood Ave commercial district with manicured residential streets and consistently elite K–12 public schools.',
    tradeoff: 'Requires a Secaucus transfer for Penn Station (or bus/Hoboken route), and Bergen County traffic on Route 17 can snarl.',
    tags: ['Top Schools', 'Dining Hub', 'Classic Suburb'],
  },
  'millburn-nj': {
    railLine: 'NJT Morris & Essex (Midtown Direct)',
    commuteLabel: '~36–44m to Penn Station',
    subRegion: 'Essex County',
    tagline: 'Blue-ribbon schools, Paper Mill Playhouse, and South Mountain Reservation trails.',
    summary:
      'Anchored by Short Hills & Millburn’s top-ranked public school system, direct Midtown trains, and immediate trail access into 2,100 acres of South Mountain woods.',
    tradeoff: 'Less socioeconomic diversity and higher price-per-square-foot entry barrier than neighboring Maplewood or Madison.',
    tags: ['Elite Schools', 'Midtown Direct', 'Trail Access'],
  },
  'summit-nj': {
    railLine: 'NJT Gladstone & M&E Junction',
    commuteLabel: '~38–46m to Penn Station',
    subRegion: 'Union County',
    tagline: 'Affluent rail-junction town with an express train hub and classic brick Main Street.',
    summary:
      'Two NJ Transit lines converge in Summit, giving commuters more frequent express options into Manhattan alongside an intact walkable downtown and Reeves-Reed Arboretum.',
    tradeoff: 'Median single-family homes sit above $1.5M, making it one of the highest-carry towns in New Jersey.',
    tags: ['Express Rail', 'Brick Downtown', 'Top Schools'],
  },
  'westfield-nj': {
    railLine: 'NJT Raritan Valley Line',
    commuteLabel: '~48–55m (mostly 1-transfer)',
    subRegion: 'Union County',
    tagline: 'Grand tree-lined avenues, bustling brick downtown, and strong K–12 family appeal.',
    summary:
      'One of New Jersey’s best-executed traditional town centers—wide sidewalks, Mindowaskin Park, strong youth sports, and gorgeous Colonial/Victorian housing stock.',
    tradeoff: 'Raritan Valley Line mostly requires a Newark Penn transfer to reach Manhattan outside select off-peak one-seat trains.',
    tags: ['Family Classic', 'Walkable Core', 'Top Schools'],
  },
  'madison-nj': {
    railLine: 'NJT Morris & Essex (Midtown Direct)',
    commuteLabel: '~48–56m to Penn Station',
    subRegion: 'Morris County',
    tagline: 'The "Rose City" college town with a stone-castle library, Drew Forest, and Main Street.',
    summary:
      'Drew University and Fairleigh Dickinson lend a subtle academic calm to a classic Morris County rail town with lower property taxes (~1.95%) than Essex County peers.',
    tradeoff: 'Longer ~50-minute train ride to Midtown and a quieter evening scene than Montclair or Morristown.',
    tags: ['Lower NJ Tax', 'Midtown Direct', 'College Town'],
  },
  'metuchen-nj': {
    railLine: 'NJT Northeast Corridor',
    commuteLabel: '~38–46m Express to Penn',
    subRegion: 'Middlesex County',
    tagline: 'The "Brainy Borough": high-value NEC express commute with a compact walkable core.',
    summary:
      'Sitting directly on the Northeast Corridor main line, Metuchen delivers fast, frequent trains to Manhattan and New Brunswick at roughly half the home price of Essex/Union luxury towns.',
    tradeoff: 'Smaller town footprint with fewer expansive parks/reservations than Morris or Essex County.',
    tags: ['Value Alpha', 'NEC Express', 'Walkable Core'],
  },
  'morristown-nj': {
    railLine: 'NJT Morris & Essex (Midtown Direct)',
    commuteLabel: '~58–68m to Penn Station',
    subRegion: 'Morris County',
    tagline: 'Historic Revolutionary War county seat with the liveliest downtown in Morris County.',
    summary:
      'The Morristown Green anchors a genuine mini-city downtown with strong dining, Mayo Performing Arts Center, Loantaka Brook trails, and varied housing from condos to Victorians.',
    tradeoff: 'At ~1 hour by train to Penn Station, it stretches the daily NYC commute compared to inner Essex/Union towns.',
    tags: ['Lively Downtown', 'Historic Green', 'Varied Housing'],
  },
  'princeton-nj': {
    railLine: 'NJT Dinky + NEC Express',
    commuteLabel: '~55–70m via Princeton Jct',
    subRegion: 'Central Jersey',
    tagline: 'Ivy League walkability, stone Gothic architecture, art museum, and Institute Woods.',
    summary:
      'Unmatched small-town intellectual and architectural gravitas in the corridor—Nassau Street cafes, Carnegie Lake, top public schools, and direct NEC express access (plus ~45m to Philly).',
    tradeoff: 'Requires the Dinky transfer at Princeton Junction for NYC, and in-town homes carry a steep scarcity premium.',
    tags: ['University Town', 'Top Schools', 'NYC + Philly Pivot'],
  },
  'collingswood-nj': {
    railLine: 'PATCO Speedline (24/7) + Amtrak 30th St',
    commuteLabel: '~15m to Philly / ~1h40m NYC',
    subRegion: 'South Jersey (PATCO)',
    tagline: 'Vibrant Haddon Ave restaurant row with 24/7 rapid transit into Center City.',
    summary:
      'One of the best urban-value plays in the Mid-Atlantic: Victorian twins, a famous BYOB dining corridor, farmers market, and 24/7 PATCO trains—connected to NYC via 30th Street Amtrak.',
    tradeoff: 'High Camden County property taxes (~2.65%) and too far from Manhattan for a daily 5-day NYC commute.',
    tags: ['24/7 PATCO', 'BYOB Dining', 'High Value'],
  },
  'haddonfield-nj': {
    railLine: 'PATCO Speedline (24/7)',
    commuteLabel: '~18m to Philly / ~1h45m NYC',
    subRegion: 'South Jersey (PATCO)',
    tagline: 'Brick-paved historic Main Street with elite schools and 24/7 rail into Philly.',
    summary:
      'Kings Highway’s 18th-century storefronts, top South Jersey public schools, and quiet tree-canopied streets make it the Main Line equivalent across the Delaware.',
    tradeoff: 'Steep property taxes (~2.45%) and long ~90+ min rail transfer to Manhattan.',
    tags: ['Historic Brick', 'Top Schools', 'PATCO Rail'],
  },
  'philadelphia-pa': {
    railLine: 'Amtrak NEC / Acela + SEPTA',
    commuteLabel: '~1h15–1h25m Amtrak to Penn',
    subRegion: 'Greater Philadelphia',
    tagline: 'Walkable brick rowhouse neighborhoods, world-class food, and 80-min Acela to NYC.',
    summary:
      'Center City, Fairmount, and Chestnut Hill offer genuine big-city architecture, museums, and dining at a fraction of NYC or Boston housing costs, with fast Amtrak access to Manhattan.',
    tradeoff: '3.75% city wage tax, uneven neighborhood safety, and public school quality varies dramatically by catchment.',
    tags: ['Major City Value', 'Acela Corridor', 'Rowhouse Urbanism'],
  },
  'narberth-pa': {
    railLine: 'SEPTA Paoli/Thorndale + Amtrak',
    commuteLabel: '~14m to 30th St / ~1h40m NYC',
    subRegion: 'PA Main Line',
    tagline: 'Tiny, tight-knit Main Line "Mayberry" borough wrapped in Lower Merion schools.',
    summary:
      'Just over half a square mile, Narberth lets families walk to the train, indie bookstore, movie theater, and playground while tapping into top-ranked Lower Merion public schools.',
    tradeoff: 'Very small housing inventory drives fierce competition, and NYC is a hybrid/occasional Amtrak commute.',
    tags: ['Walkable Village', 'Lower Merion Schools', 'Main Line'],
  },
  'ardmore-pa': {
    railLine: 'SEPTA + Direct Amtrak Keystone',
    commuteLabel: '~18m to 30th St / ~1h35m NYC',
    subRegion: 'PA Main Line',
    tagline: 'Lively Suburban Square hub with direct Amtrak service and Lower Merion schools.',
    summary:
      'The commercial heart of the inner Main Line: Suburban Square farmers market, Trader Joe’s, Tired Hands, and direct Amtrak Keystone trains linking Philly, Harrisburg, and NYC.',
    tradeoff: 'Lancaster Ave traffic is busy and home prices vary sharply between north and south of the tracks.',
    tags: ['Amtrak Direct', 'Suburban Square', 'Main Line'],
  },
  'bryn-mawr-pa': {
    railLine: 'SEPTA Paoli/Thorndale + NHSL',
    commuteLabel: '~22m to 30th St / ~1h45m NYC',
    subRegion: 'PA Main Line',
    tagline: 'Collegiate Gothic stone architecture, indie cinema, and leafy Main Line estates.',
    summary:
      'Anchored by Bryn Mawr College’s stone campus, Bryn Mawr Film Institute, and dual rail lines (Regional Rail + Norristown High Speed Line), with top-tier schools.',
    tradeoff: 'Single-family homes average over $1M and NYC requires transferring at 30th Street Station.',
    tags: ['College Town', 'Indie Cinema', 'Main Line'],
  },
  'wayne-pa': {
    railLine: 'SEPTA Paoli/Thorndale',
    commuteLabel: '~30m to 30th St / ~1h55m NYC',
    subRegion: 'PA Main Line',
    tagline: 'Classic Radnor Township Main Line center with stone Tudors and Valley Forge access.',
    summary:
      'North Wayne Ave and Lancaster Ave offer an exceptionally polished Main Line downtown paired with Radnor schools and quick bike/drive access to Valley Forge National Park.',
    tradeoff: 'Further west on the Main Line, making regular NYC trips noticeably longer than Ardmore or Princeton.',
    tags: ['Radnor Schools', 'Village Dining', 'Main Line'],
  },
  'swarthmore-pa': {
    railLine: 'SEPTA Media/Wawa',
    commuteLabel: '~24m to 30th St / ~1h50m NYC',
    subRegion: 'Delco / Crum Creek',
    tagline: 'Arboretum-campus college town with stone Victorians and quiet wooded trails.',
    summary:
      'Swarthmore College’s Scott Arboretum turns the entire town into a botanical garden, paired with a compact co-op town center and strong Wallingford-Swarthmore schools.',
    tradeoff: 'Small commercial strip with limited nightlife and higher Delaware County property taxes (~2.15%).',
    tags: ['Arboretum Town', 'Strong Schools', 'Quiet Woods'],
  },
  'media-pa': {
    railLine: 'SEPTA Media/Wawa + Route 101 Trolley',
    commuteLabel: '~28m to 30th St / ~1h55m NYC',
    subRegion: 'Delco County Seat',
    tagline: '"Everybody’s Hometown": street-running trolley, State Street Dining Under the Stars.',
    summary:
      'The rare American suburb with a historic street-running trolley down the middle of State Street, lively Wednesday-night pedestrian closures, Ridley Creek State Park nearby, and fair prices.',
    tradeoff: 'Further from NYC (~94 mi) and Delaware County property taxes (~2.05%) sit above Chester/Montgomery averages.',
    tags: ['Trolley Main St', 'Value Alpha', 'Ridley Creek'],
  },
};

type CorridorSort = 'fit' | 'distance' | 'quality' | 'cost' | 'family' | 'beach';
type NycWeightLevel = 'light' | 'moderate' | 'heavy';

const NYC_WEIGHT_MAP: Record<NycWeightLevel, number> = {
  light: 0.15,
  moderate: 0.30,
  heavy: 0.48,
};

export function NjPaCorridorView({
  allCities,
  incomeTier,
  selectedCityId,
  onSelectCity,
}: NjPaCorridorViewProps) {
  const [rawTowns, setRawTowns] = useState<CorridorRawTown[] | null>(null);
  const [stateFilter, setStateFilter] = useState<'ALL' | 'NJ' | 'PA'>('ALL');
  const [maxDistance, setMaxDistance] = useState<number>(95);
  const [nycWeight, setNycWeight] = useState<NycWeightLevel>('moderate');
  const [sortBy, setSortBy] = useState<CorridorSort>('fit');
  const [query, setQuery] = useState<string>('');

  useEffect(() => {
    let mounted = true;
    fetch('/data/njpa_corridor.json')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed to load njpa_corridor.json'))))
      .then((data: { towns: CorridorRawTown[] }) => {
        if (mounted) setRawTowns(data.towns);
      })
      .catch(() => {
        if (mounted) setRawTowns([]);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const top200Map = useMemo(() => {
    const m = new Map<string, ScoredCity>();
    for (const c of allCities) m.set(c.city_id, c);
    return m;
  }, [allCities]);

  const corridorTowns = useMemo(() => {
    const wNyc = NYC_WEIGHT_MAP[nycWeight];
    const q = query.trim().toLowerCase();
    const list = rawTowns ?? [];

    return list
      .map((t) => {
        const live = top200Map.get(t.city_id);
        const quality = live ? live.quality : t.quality;
        const youngKids = live ? live.scores.family_raising : t.young_kids;
        const beach = live ? live.scores.beach_access : t.beach_access;
        const cost = live ? live.cost : calculateMonthlyCost(t.cost_inputs, incomeTier);
        const profile = t.profile ?? TOWN_PROFILES[t.city_id];

        // NYC proximity score: 100 at 0 mi -> ~75 at 15 mi -> ~55 at 30 mi -> ~20 at 85 mi
        const nycProximity = Math.max(8, Math.min(100, 100 * Math.exp(-t.dist_nyc_miles / 52)));
        const corridorFit = Math.pow(Math.max(quality, 1), 1 - wNyc) * Math.pow(nycProximity, wNyc);

        return {
          ...t,
          liveCity: live ?? null,
          quality,
          youngKids,
          beach,
          cost,
          nycProximity: Number(nycProximity.toFixed(1)),
          corridorFit: Number(corridorFit.toFixed(1)),
          profile,
        };
      })
      .filter((item) => item.dist_nyc_miles <= maxDistance)
      .filter((item) => stateFilter === 'ALL' || item.state === stateFilter)
      .filter((item) => {
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.state.toLowerCase().includes(q) ||
          (item.profile?.subRegion.toLowerCase().includes(q) ?? false) ||
          (item.profile?.railLine.toLowerCase().includes(q) ?? false) ||
          (item.profile?.tagline.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'fit') return b.corridorFit - a.corridorFit;
        if (sortBy === 'distance') return a.dist_nyc_miles - b.dist_nyc_miles;
        if (sortBy === 'quality') return b.quality - a.quality;
        if (sortBy === 'cost') return a.cost.monthlyTotal - b.cost.monthlyTotal;
        if (sortBy === 'family') return b.youngKids - a.youngKids;
        return b.beach - a.beach;
      });
  }, [rawTowns, top200Map, incomeTier, maxDistance, stateFilter, nycWeight, sortBy, query]);

  const distFillPct = ((maxDistance - 10) / 85) * 100;

  return (
    <div id="nj-pa-corridor-view" className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto space-y-4">
      {/* Editorial Section Masthead & Lightweight Controls */}
      <section className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-4 lg:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#1E2530]">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-mono uppercase tracking-[0.08em] px-1.5 py-0.5 bg-[#38BDF8] text-[#0B0E11] font-semibold rounded-[2px]">
                Regional Deep-Dive
              </span>
              <span className="text-[11px] font-mono text-[#8B98A9]">
                {corridorTowns.length} of {rawTowns?.length ?? 57} NJ &amp; PA towns shown (≤ {maxDistance} mi from Midtown)
              </span>
            </div>
            <h2 className="font-serif text-[22px] font-bold text-[#F8FAFC] tracking-[-0.01em]">
              NJ &amp; PA — NYC Corridor Field Guide
            </h2>
            <p className="text-[12.5px] text-[#8B98A9] mt-0.5 max-w-3xl">
              Comprehensive explorer of <span className="text-[#F1F5F9] font-medium">57 NJ &amp; PA towns</span> worth
              considering—spanning Hudson Gold Coast, Essex/Bergen/Union/Morris rail suburbs, Monmouth Shore &amp; ferry
              towns, Princeton/Delaware River, Bucks/Chester/Montco, Main Line PA, and Lehigh Valley—with live Zillow
              carry (${incomeTier / 1000}k tier) and <span className="text-[#F1F5F9] font-medium">distance to Midtown NYC</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8B98A9] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="njp-search-input"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search town, county, rail..."
                className="pl-8 pr-3 py-1 text-[11.5px] bg-[#0B0E11] border border-[#2A3444] focus:border-[#38BDF8] text-[#F1F5F9] placeholder-[#64748B] rounded-[2px] outline-none w-48 sm:w-56"
              />
            </div>

            {/* State Toggle */}
            <div className="inline-flex border border-[#2A3444] rounded-[2px] overflow-hidden bg-[#0B0E11]">
              {(['ALL', 'NJ', 'PA'] as const).map((st) => (
                <button
                  key={st}
                  id={`njp-state-${st}`}
                  type="button"
                  onClick={() => setStateFilter(st)}
                  className={`px-2.5 py-1 text-[11px] font-mono font-medium cursor-pointer transition-colors ${
                    stateFilter === st
                      ? 'bg-[#F1F5F9] text-[#0B0E11] font-semibold'
                      : 'text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#181F29]'
                  }`}
                >
                  {st === 'ALL' ? 'All (NJ+PA)' : st}
                </button>
              ))}
            </div>

            {/* Sort Select */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#8B98A9]">
                Sort:
              </span>
              <select
                id="njp-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as CorridorSort)}
                className="text-[11.5px] bg-[#0B0E11] border border-[#2A3444] focus:border-[#38BDF8] rounded-[2px] px-2 py-1 text-[#F1F5F9] font-medium cursor-pointer outline-none"
              >
                <option value="fit">Corridor Fit (Quality + NYC Dist)</option>
                <option value="distance">Closest to Midtown NYC</option>
                <option value="quality">Overall Quality (Q)</option>
                <option value="cost">Lowest Monthly Carry</option>
                <option value="family">Raising Young Kids (0–5)</option>
                <option value="beach">Beach Access</option>
              </select>
            </div>
          </div>
        </div>

        {/* Distance Slider + NYC Proximity Weight Controls */}
        <div className="pt-3.5 grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
          <div>
            <div className="flex items-baseline justify-between text-[11.5px] mb-1.5">
              <span className="font-medium text-[#E2E8F0]">
                Max Distance to Midtown Manhattan
              </span>
              <span className="num font-mono font-semibold text-[#38BDF8]">
                ≤ {maxDistance} miles
              </span>
            </div>
            <input
              id="njp-max-dist-slider"
              type="range"
              min={10}
              max={95}
              step={5}
              value={maxDistance}
              onChange={(e) => setMaxDistance(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, #38BDF8 0%, #38BDF8 ${distFillPct}%, #252E3B ${distFillPct}%, #252E3B 100%)`,
              }}
              className="desk-slider"
            />
            <div className="flex justify-between text-[10px] font-mono text-[#8B98A9] mt-1">
              <span>10 mi (Gold Coast)</span>
              <span>30 mi (Direct NJT)</span>
              <span>50 mi (Princeton / Shore)</span>
              <span>95 mi (+ Bucks / Main Line)</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between md:justify-end gap-3">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#CBD5E1]">
                NYC Proximity Weight in Fit Score
              </div>
              <div className="text-[11px] text-[#8B98A9]">
                How heavily distance to NYC pulls Corridor Fit
              </div>
            </div>
            <div className="inline-flex border border-[#2A3444] rounded-[2px] overflow-hidden bg-[#0B0E11]">
              {(['light', 'moderate', 'heavy'] as NycWeightLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  id={`njp-nyc-weight-${lvl}`}
                  type="button"
                  onClick={() => setNycWeight(lvl)}
                  className={`px-2.5 py-1 text-[11px] capitalize cursor-pointer transition-colors ${
                    nycWeight === lvl
                      ? 'bg-[#38BDF8] text-[#0B0E11] font-semibold'
                      : 'text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#181F29]'
                  }`}
                >
                  {lvl} ({Math.round(NYC_WEIGHT_MAP[lvl] * 100)}%)
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Lightweight Editorial Town Deep-Dive Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {corridorTowns.map((item, idx) => {
          const isSelected = item.city_id === selectedCityId;
          const profile = item.profile;
          return (
            <article
              key={item.city_id}
              onClick={() => item.liveCity && onSelectCity(item.liveCity)}
              className={`bg-[#12161C] border rounded-[2px] p-4 flex flex-col justify-between transition-all ${
                item.liveCity ? 'cursor-pointer hover:border-[#3D4B61] hover:bg-[#161B22]' : ''
              } ${
                isSelected ? 'border-[#38BDF8] ring-1 ring-[#38BDF8]' : 'border-[#222B37]'
              }`}
            >
              <div>
                {/* Card Header */}
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#1E2530]">
                  <div>
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 bg-[#1D2430] border border-[#2B3545] text-[#F1F5F9] rounded-[2px] num">
                        #{idx + 1}
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#8B98A9]">
                        {profile?.subRegion ?? item.state}
                      </span>
                    </div>
                    <h3 className="font-serif text-[18px] font-bold text-[#F8FAFC] leading-snug">
                      {item.name}, {item.state}
                    </h3>
                  </div>

                  <div className="text-right shrink-0 num">
                    <div className="text-[9.5px] font-semibold uppercase tracking-[0.07em] text-[#8B98A9]">
                      Corridor Fit
                    </div>
                    <div className="font-mono text-[19px] font-bold text-[#38BDF8] leading-none mt-0.5">
                      {item.corridorFit.toFixed(1)}
                    </div>
                  </div>
                </div>

                {/* Distance & Transit Line Strip */}
                <div className="py-2 border-b border-[#1E2530] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#CBD5E1]">
                  <span className="inline-flex items-center gap-1 font-mono font-medium num text-[#E2E8F0]">
                    <MapPin className="w-3 h-3 text-[#38BDF8]" />
                    {item.dist_nyc_miles} mi to Midtown
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10.5px] text-[#8B98A9]">
                    <Train className="w-3 h-3 text-[#34D399]" />
                    {profile?.commuteLabel ?? 'Regional Rail'}
                  </span>
                </div>

                {/* Compact KPI Grid */}
                <div className="grid grid-cols-4 gap-2 py-2.5 border-b border-[#1E2530] num font-mono">
                  <div>
                    <div className="text-[9px] uppercase text-[#8B98A9]">Quality</div>
                    <div className="text-[13px] font-bold text-[#F8FAFC]">{item.quality.toFixed(1)}</div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase text-[#8B98A9]">Carry/mo</div>
                    <div className="text-[13px] font-semibold text-[#F1F5F9]">
                      ${item.cost.monthlyTotal.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase text-[#8B98A9]">Yng Kids</div>
                    <div className="text-[13px] font-semibold text-[#34D399]">
                      {item.youngKids.toFixed(0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase text-[#8B98A9]">Home Med</div>
                    <div className="text-[12px] font-semibold text-[#CBD5E1]">
                      ${Math.round(item.cost_inputs.median_home_value / 1000)}k
                    </div>
                  </div>
                </div>

                {/* Qualitative Descriptors */}
                {profile && (
                  <div className="pt-2.5 space-y-1.5">
                    <p className="text-[12px] font-semibold text-[#F1F5F9] leading-snug">
                      {profile.tagline}
                    </p>
                    <p className="text-[11.5px] text-[#94A3B8] leading-relaxed">
                      {profile.summary}
                    </p>
                    <p className="text-[11px] text-[#8B98A9] leading-snug">
                      <span className="font-semibold text-[#FB7185]">Tradeoff:</span>{' '}
                      {profile.tradeoff}
                    </p>
                  </div>
                )}
              </div>

              {/* Footer Tags & Drawer Cue */}
              <div className="pt-3 mt-3 border-t border-[#1E2530] flex items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1">
                  {(profile?.tags ?? []).map((t) => (
                    <span
                      key={t}
                      className="text-[9.5px] font-mono px-1.5 py-0.5 bg-[#0F1318] border border-[#252E3B] text-[#CBD5E1] rounded-[2px]"
                    >
                      {t}
                    </span>
                  ))}
                </div>
                {item.liveCity ? (
                  <span className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-[#38BDF8] shrink-0">
                    Full Dossier <ArrowUpRight className="w-3 h-3" />
                  </span>
                ) : (
                  <span className="text-[10px] font-mono text-[#64748B] shrink-0">
                    Corridor Town
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
