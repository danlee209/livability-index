import { useEffect, useMemo, useRef, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  LocateFixed,
  Map as MapIcon,
  Minus,
  Plus,
  RotateCcw,
  ScatterChart as ScatterIcon,
  Search,
  SlidersHorizontal,
  Star,
  Train,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import statesAtlas from 'us-atlas/states-10m.json';
import {
  ALL_PILLARS,
  PILLAR_LABELS,
  calculateMonthlyCost,
  fitOlsLogCost,
  type CostBreakdown,
  type EloMatchup,
  type IncomeTier,
  type PillarKey,
  type ScoredCity,
} from '../lib/scoring';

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
  scores: Record<PillarKey, number>;
  cost_inputs: ScoredCity['cost_inputs'];
  elo_matchups?: EloMatchup[];
  profile?: TownProfile;
}

interface EnrichedCorridorTown extends CorridorRawTown {
  liveCity: ScoredCity | null;
  cost: CostBreakdown;
  nycProximity: number;
  corridorFit: number;
  resolvedProfile?: TownProfile;
  rank: number;
}

const TOWN_PROFILES: Record<string, TownProfile> = {
  'hoboken-nj': {
    railLine: 'PATH · NJT Terminal · Ferry',
    commuteLabel: '~12–18m to Midtown / WTC',
    subRegion: 'Hudson Gold Coast',
    tagline: 'Dense brownstone-and-highrise mile-square city with Manhattan skyline parks.',
    summary:
      'Unmatched car-free convenience right across the Hudson: Washington Street cafes, waterfront piers, and 24/7 PATH access make it feel like a cleaner, slightly quieter 6th borough.',
    tradeoff: 'Street parking is tight, flood-zone awareness matters in low-lying blocks, and larger 3BR brownstones command steep prices.',
    tags: ['Car-Free', '24/7 PATH', 'Young Kids 0–5'],
  },
  'jersey-city-nj': {
    railLine: 'PATH · HBLR Light Rail',
    commuteLabel: '~15–22m to WTC / 33rd',
    subRegion: 'Hudson Gold Coast',
    tagline: 'Historic brownstone downtown (Paulus Hook / Van Vorst) meets high-rise waterfront.',
    summary:
      'Offers more neighborhood variety and space per dollar than Hoboken while keeping a 15-minute PATH hop into Manhattan. Strong independent dining along Newark Ave and Liberty State Park.',
    tradeoff: 'Property taxes jumped after recent revaluations and local public school quality varies sharply by neighborhood.',
    tags: ['Value vs NYC', '24/7 PATH', 'Indie Dining'],
  },
  'montclair-nj': {
    railLine: 'NJT Montclair-Boonton (6 stops)',
    commuteLabel: '~38–48m to Penn Station',
    subRegion: 'Essex County',
    tagline: 'Brooklyn-adjacent arts, indie bookshops, and grand Victorians on First Mountain.',
    summary:
      'The cultural heavyweight of northern NJ suburbs: six train stations, Watchung Plaza & Upper Montclair village nodes, serious independent restaurants, and a creative parent community.',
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
    tradeoff: 'Requires a Secaucus transfer for Penn Station (or bus/Hoboken route), and Route 17 traffic can snarl.',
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

type CorridorViz = 'both' | 'map' | 'frontier';
type MapColorMode = 'state' | 'fit' | 'quality' | 'youngKids' | 'cost';
type NycWeightLevel = 'light' | 'moderate' | 'heavy';
type SortKey = 'rank' | 'name' | 'dist' | 'fit' | 'quality' | 'cost' | 'family_raising' | 'streetscape' | 'beach_access' | PillarKey;
type RegionBucket =
  | 'all'
  | 'gold_coast'
  | 'north_nj'
  | 'shore_monmouth'
  | 'central_nj'
  | 'south_nj'
  | 'pa_main_line'
  | 'bucks_chester_montco'
  | 'lehigh_brandywine';
type TransitFilter = 'all' | 'direct_nyc' | 'philly_rail' | 'amtrak_bus';
type BudgetCap = 0 | 5000 | 6500 | 8000 | 10000;

const NYC_WEIGHT_MAP: Record<NycWeightLevel, number> = {
  light: 0.15,
  moderate: 0.30,
  heavy: 0.48,
};

const REGION_OPTIONS: { id: RegionBucket; label: string }[] = [
  { id: 'all', label: 'All Regions' },
  { id: 'gold_coast', label: 'Hudson Gold Coast' },
  { id: 'north_nj', label: 'North NJ Rail (Essex/Bergen/Union/Morris)' },
  { id: 'shore_monmouth', label: 'Jersey Shore & Monmouth' },
  { id: 'central_nj', label: 'Central NJ & Princeton' },
  { id: 'south_nj', label: 'South Jersey (PATCO)' },
  { id: 'pa_main_line', label: 'PA Main Line & Delco' },
  { id: 'bucks_chester_montco', label: 'Bucks, Chester & Montco' },
  { id: 'lehigh_brandywine', label: 'Lehigh Valley & Brandywine' },
];

const BUDGET_OPTIONS: { cap: BudgetCap; label: string }[] = [
  { cap: 0, label: 'Any' },
  { cap: 5000, label: '≤$5k' },
  { cap: 6500, label: '≤$6.5k' },
  { cap: 8000, label: '≤$8k' },
  { cap: 10000, label: '≤$10k' },
];

function classifyRegion(subRegion: string): RegionBucket {
  const s = subRegion.toLowerCase();
  if (s.includes('gold coast')) return 'gold_coast';
  if (s.includes('shore') || s.includes('monmouth')) return 'shore_monmouth';
  if (s.includes('essex') || s.includes('bergen') || s.includes('union') || s.includes('morris')) {
    return 'north_nj';
  }
  if (s.includes('middlesex') || s.includes('somerset') || s.includes('mercer') || s.includes('central') || s.includes('hunterdon')) {
    return 'central_nj';
  }
  if (s.includes('patco') || s.includes('south jersey')) return 'south_nj';
  if (s.includes('main line') || s.includes('delco') || s.includes('philadelphia')) return 'pa_main_line';
  if (s.includes('lehigh') || s.includes('brandywine')) return 'lehigh_brandywine';
  return 'bucks_chester_montco';
}

function classifyTransit(railLine: string): TransitFilter {
  const r = railLine.toLowerCase();
  if (
    r.includes('path') ||
    r.includes('midtown direct') ||
    r.includes('northeast corridor') ||
    r.includes('nec') ||
    r.includes('ferry') ||
    r.includes('seastreak') ||
    r.includes('njt')
  ) {
    if (!r.includes('amtrak') || r.includes('njt')) return 'direct_nyc';
  }
  if (r.includes('septa') || r.includes('patco') || r.includes('trolley') || r.includes('norristown')) {
    return 'philly_rail';
  }
  return 'amtrak_bus';
}

const MAP_W = 860;
const MAP_H = 520;
const MIDTOWN_NYC: [number, number] = [-73.9855, 40.758];

function lerpColor(a: [number, number, number], b: [number, number, number], t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * clamped);
  const g = Math.round(a[1] + (b[1] - a[1]) * clamped);
  const bl = Math.round(a[2] + (b[2] - a[2]) * clamped);
  return `rgb(${r}, ${g}, ${bl})`;
}

interface SortHeaderProps {
  colKey: SortKey;
  label: string;
  align?: 'left' | 'right';
  sortKey: SortKey;
  sortDir: 'asc' | 'desc';
  onSort: (key: SortKey) => void;
}

function SortHeader({
  colKey,
  label,
  align = 'right',
  sortKey,
  sortDir,
  onSort,
}: SortHeaderProps) {
  const active = sortKey === colKey;
  return (
    <th
      scope="col"
      onClick={() => onSort(colKey)}
      className={`py-2 px-2 text-[10px] font-semibold uppercase tracking-[0.06em] cursor-pointer select-none whitespace-nowrap transition-colors ${
        align === 'right' ? 'text-right' : 'text-left'
      } ${active ? 'text-[#F8FAFC] bg-[#1D2430]' : 'text-[#8B98A9] hover:text-[#F1F5F9]'}`}
    >
      <span className={`inline-flex items-center gap-0.5 ${align === 'right' ? 'justify-end' : ''}`}>
        {label}
        {active &&
          (sortDir === 'asc' ? <ArrowUp className="w-2.5 h-2.5 text-[#38BDF8]" /> : <ArrowDown className="w-2.5 h-2.5 text-[#38BDF8]" />)}
      </span>
    </th>
  );
}

export function NjPaCorridorView({
  allCities,
  incomeTier,
  selectedCityId,
  onSelectCity,
}: NjPaCorridorViewProps) {
  const [rawTowns, setRawTowns] = useState<CorridorRawTown[] | null>(null);
  const [stateFilter, setStateFilter] = useState<'ALL' | 'NJ' | 'PA'>('ALL');
  const [regionFilter, setRegionFilter] = useState<RegionBucket>('all');
  const [transitFilter, setTransitFilter] = useState<TransitFilter>('all');
  const [budgetCap, setBudgetCap] = useState<BudgetCap>(0);
  const [minKids, setMinKids] = useState<number>(0);
  const [minBeach, setMinBeach] = useState<number>(0);
  const [top200Only, setTop200Only] = useState<boolean>(false);
  const [maxDistance, setMaxDistance] = useState<number>(115);
  const [nycWeight, setNycWeight] = useState<NycWeightLevel>('moderate');
  const [vizMode, setVizMode] = useState<CorridorViz>('both');
  const [colorMode, setColorMode] = useState<MapColorMode>('state');
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [query, setQuery] = useState<string>('');
  const [sortKey, setSortKey] = useState<SortKey>('fit');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showAllPillars, setShowAllPillars] = useState<boolean>(false);
  const [corridorDrawerTown, setCorridorDrawerTown] = useState<EnrichedCorridorTown | null>(null);
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);

  // Map zoom/pan state
  const [zoom, setZoom] = useState<number>(1);
  const [center, setCenter] = useState<{ x: number; y: number }>({ x: MAP_W / 2, y: MAP_H / 2 });
  const [hoveredTown, setHoveredTown] = useState<{
    town: EnrichedCorridorTown;
    left: number;
    top: number;
  } | null>(null);
  const mapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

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

  // Project regional NJ/PA/NYC map
  const { statePaths, borderMeshPath, projection, nycXY, milesToPx } = useMemo(() => {
    const topo = statesAtlas as unknown as Topology<{
      states: GeometryCollection;
      nation: GeometryCollection;
    }>;
    const statesGeo = feature(topo, topo.objects.states);
    const borders = mesh(topo, topo.objects.states, (a, b) => a !== b);
    const proj = geoMercator()
      .center([-74.75, 40.38])
      .scale(13200)
      .translate([MAP_W / 2, MAP_H / 2]);
    const pathGen = geoPath(proj);

    const nycPt = proj(MIDTOWN_NYC) ?? [MAP_W / 2, MAP_H / 2];
    // 1 degree lat ~= 69.05 miles; compute pixel-per-mile at NYC latitude
    const pt15 = proj([MIDTOWN_NYC[0], MIDTOWN_NYC[1] - 15 / 69.05]) ?? nycPt;
    const pxPer15Mi = Math.hypot(pt15[0] - nycPt[0], pt15[1] - nycPt[1]);

    return {
      statePaths: statesGeo.features.map((f) => ({
        id: String(f.id ?? ''),
        d: pathGen(f) ?? '',
      })),
      borderMeshPath: pathGen(borders) ?? '',
      projection: proj,
      nycXY: { x: nycPt[0], y: nycPt[1] },
      milesToPx: (mi: number) => (mi / 15) * pxPer15Mi,
    };
  }, []);

  const enrichedAll = useMemo(() => {
    const wNyc = NYC_WEIGHT_MAP[nycWeight];
    const list = rawTowns ?? [];
    const base = list.map((t) => {
      const live = top200Map.get(t.city_id) ?? null;
      const quality = live ? live.quality : t.quality;
      const scores = live ? live.scores : t.scores;
      const cost = live ? live.cost : calculateMonthlyCost(t.cost_inputs, incomeTier);
      const nycProximity = Math.max(8, Math.min(100, 100 * Math.exp(-t.dist_nyc_miles / 52)));
      const corridorFit = Math.pow(Math.max(quality, 1), 1 - wNyc) * Math.pow(nycProximity, wNyc);
      const resolvedProfile = t.profile ?? TOWN_PROFILES[t.city_id];

      return {
        ...t,
        liveCity: live,
        quality,
        scores,
        cost,
        nycProximity: Number(nycProximity.toFixed(1)),
        corridorFit: Number(corridorFit.toFixed(1)),
        resolvedProfile,
        rank: 0,
      };
    });

    const ranked = [...base].sort((a, b) => b.corridorFit - a.corridorFit);
    ranked.forEach((item, idx) => {
      item.rank = idx + 1;
    });
    return ranked;
  }, [rawTowns, top200Map, incomeTier, nycWeight]);

  useEffect(() => {
    if (!corridorDrawerTown) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCorridorDrawerTown(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [corridorDrawerTown]);

  const activeFilterCount =
    (stateFilter !== 'ALL' ? 1 : 0) +
    (regionFilter !== 'all' ? 1 : 0) +
    (transitFilter !== 'all' ? 1 : 0) +
    (budgetCap !== 0 ? 1 : 0) +
    (minKids > 0 ? 1 : 0) +
    (minBeach > 0 ? 1 : 0) +
    (top200Only ? 1 : 0) +
    (maxDistance < 115 ? 1 : 0) +
    (query.trim() !== '' ? 1 : 0);

  const resetAllFilters = () => {
    setStateFilter('ALL');
    setRegionFilter('all');
    setTransitFilter('all');
    setBudgetCap(0);
    setMinKids(0);
    setMinBeach(0);
    setTop200Only(false);
    setMaxDistance(115);
    setNycWeight('moderate');
    setQuery('');
    setSortKey('fit');
    setSortDir('desc');
    setZoom(1);
    setCenter({ x: MAP_W / 2, y: MAP_H / 2 });
  };

  const visibleTowns = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = enrichedAll
      .filter((t) => t.dist_nyc_miles <= maxDistance)
      .filter((t) => stateFilter === 'ALL' || t.state === stateFilter)
      .filter((t) => regionFilter === 'all' || classifyRegion(t.resolvedProfile?.subRegion ?? '') === regionFilter)
      .filter((t) => transitFilter === 'all' || classifyTransit(t.resolvedProfile?.railLine ?? '') === transitFilter)
      .filter((t) => budgetCap === 0 || t.cost.monthlyTotal <= budgetCap)
      .filter((t) => minKids === 0 || t.scores.family_raising >= minKids)
      .filter((t) => minBeach === 0 || t.scores.beach_access >= minBeach)
      .filter((t) => !top200Only || t.in_top_200)
      .filter((t) => {
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.state.toLowerCase().includes(q) ||
          (t.resolvedProfile?.subRegion.toLowerCase().includes(q) ?? false) ||
          (t.resolvedProfile?.railLine.toLowerCase().includes(q) ?? false) ||
          (t.resolvedProfile?.tagline.toLowerCase().includes(q) ?? false) ||
          (t.resolvedProfile?.tags.some((tg) => tg.toLowerCase().includes(q)) ?? false)
        );
      });

    const copy = [...filtered];
    copy.sort((a, b) => {
      let va: number | string;
      let vb: number | string;
      if (sortKey === 'rank') {
        va = a.rank;
        vb = b.rank;
      } else if (sortKey === 'name') {
        va = a.name;
        vb = b.name;
      } else if (sortKey === 'dist') {
        va = a.dist_nyc_miles;
        vb = b.dist_nyc_miles;
      } else if (sortKey === 'fit') {
        va = a.corridorFit;
        vb = b.corridorFit;
      } else if (sortKey === 'quality') {
        va = a.quality;
        vb = b.quality;
      } else if (sortKey === 'cost') {
        va = a.cost.monthlyTotal;
        vb = b.cost.monthlyTotal;
      } else {
        va = a.scores[sortKey];
        vb = b.scores[sortKey];
      }
      if (typeof va === 'string' && typeof vb === 'string') {
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      return sortDir === 'asc' ? Number(va) - Number(vb) : Number(vb) - Number(va);
    });
    return copy;
  }, [
    enrichedAll,
    maxDistance,
    stateFilter,
    regionFilter,
    transitFilter,
    budgetCap,
    minKids,
    minBeach,
    top200Only,
    query,
    sortKey,
    sortDir,
  ]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'rank' || key === 'dist' || key === 'cost' || key === 'name' ? 'asc' : 'desc');
    }
  };

  const handleSelectTown = (town: EnrichedCorridorTown) => {
    setCorridorDrawerTown(town);
  };

  const bounds = useMemo(() => {
    const fits = enrichedAll.map((t) => t.corridorFit);
    const qs = enrichedAll.map((t) => t.quality);
    const yks = enrichedAll.map((t) => t.scores.family_raising);
    const costs = enrichedAll.map((t) => t.cost.monthlyTotal);
    return {
      minFit: Math.min(...fits, 35),
      maxFit: Math.max(...fits, 75),
      minQ: Math.min(...qs, 45),
      maxQ: Math.max(...qs, 75),
      minYK: Math.min(...yks, 55),
      maxYK: Math.max(...yks, 95),
      minCost: Math.min(...costs, 2000),
      maxCost: Math.max(...costs, 13000),
    };
  }, [enrichedAll]);

  const getTownColor = (t: EnrichedCorridorTown): string => {
    if (colorMode === 'state') return t.state === 'NJ' ? '#38BDF8' : '#34D399';
    if (colorMode === 'fit') {
      const k = (t.corridorFit - bounds.minFit) / Math.max(bounds.maxFit - bounds.minFit, 1);
      return k < 0.5 ? lerpColor([245, 158, 11], [52, 211, 153], k * 2) : lerpColor([52, 211, 153], [56, 189, 248], (k - 0.5) * 2);
    }
    if (colorMode === 'quality') {
      const k = (t.quality - bounds.minQ) / Math.max(bounds.maxQ - bounds.minQ, 1);
      return k < 0.5 ? lerpColor([245, 158, 11], [52, 211, 153], k * 2) : lerpColor([52, 211, 153], [56, 189, 248], (k - 0.5) * 2);
    }
    if (colorMode === 'youngKids') {
      const k = (t.scores.family_raising - bounds.minYK) / Math.max(bounds.maxYK - bounds.minYK, 1);
      return k < 0.5 ? lerpColor([245, 158, 11], [52, 211, 153], k * 2) : lerpColor([52, 211, 153], [56, 189, 248], (k - 0.5) * 2);
    }
    const k = (t.cost.monthlyTotal - bounds.minCost) / Math.max(bounds.maxCost - bounds.minCost, 1);
    return k < 0.5 ? lerpColor([52, 211, 153], [245, 158, 11], k * 2) : lerpColor([245, 158, 11], [251, 113, 133], (k - 0.5) * 2);
  };

  // Scatter plot OLS baseline
  const { olsLine, minC, maxC, minF, maxF, njPts, paPts } = useMemo(() => {
    const costs = visibleTowns.map((t) => t.cost.monthlyTotal);
    const fits = visibleTowns.map((t) => t.corridorFit);
    const rMinC = Math.min(...costs, 2000);
    const rMaxC = Math.max(...costs, 12000);
    const cLo = Math.max(1000, Math.floor((rMinC - 400) / 1000) * 1000);
    const cHi = Math.ceil((rMaxC + 800) / 1000) * 1000;
    const fLo = Math.max(20, Math.floor((Math.min(...fits, 40) - 4) / 5) * 5);
    const fHi = Math.min(100, Math.ceil((Math.max(...fits, 75) + 4) / 5) * 5);
    const reg = fitOlsLogCost(visibleTowns.map((t) => ({ cost: t.cost.monthlyTotal, quality: t.corridorFit })));
    const line = [];
    for (let i = 0; i <= 24; i++) {
      const c = rMinC + ((rMaxC - rMinC) * i) / 24;
      line.push({ cost: Math.round(c), ols: Number((reg.intercept + reg.slope * Math.log(Math.max(c, 1))).toFixed(2)) });
    }
    const toPt = (t: EnrichedCorridorTown) => ({
      city_id: t.city_id,
      name: t.name,
      state: t.state,
      cost: t.cost.monthlyTotal,
      fit: t.corridorFit,
      quality: t.quality,
      dist: t.dist_nyc_miles,
      raw: t,
    });
    return {
      olsLine: line,
      minC: cLo,
      maxC: cHi,
      minF: fLo,
      maxF: fHi,
      njPts: visibleTowns.filter((t) => t.state === 'NJ').map(toPt),
      paPts: visibleTowns.filter((t) => t.state === 'PA').map(toPt),
    };
  }, [visibleTowns]);

  // Map viewBox calculation
  const viewW = MAP_W / zoom;
  const viewH = MAP_H / zoom;
  const viewX = Math.max(0, Math.min(MAP_W - viewW, center.x - viewW / 2));
  const viewY = Math.max(0, Math.min(MAP_H - viewH, center.y - viewH / 2));

  const projectedMarkers = useMemo(() => {
    return visibleTowns
      .map((t) => {
        const pt = projection([t.lon, t.lat]);
        if (!pt) return null;
        return { town: t, x: pt[0], y: pt[1] };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [visibleTowns, projection]);

  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setZoom((z) => Math.max(1, Math.min(6, z * (e.deltaY < 0 ? 1.2 : 0.85))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [vizMode]);

  const visibleLabelIds = useMemo(() => {
    const out = new Set<string>();
    if (!showLabels) return out;

    const invZ = 1 / Math.sqrt(zoom);
    const charW = 5.4 * invZ;
    const boxH = 12 * invZ;
    // Reserve Midtown NYC anchor box
    const boxes: { x1: number; y1: number; x2: number; y2: number }[] = [
      {
        x1: nycXY.x - 4 * invZ,
        y1: nycXY.y - 10 * invZ,
        x2: nycXY.x + 80 * invZ,
        y2: nycXY.y + 8 * invZ,
      },
    ];

    const sorted = [...projectedMarkers].sort((a, b) => a.town.rank - b.town.rank);
    for (const { town, x, y } of sorted) {
      const isSel = town.city_id === selectedCityId || town.city_id === corridorDrawerTown?.city_id;
      if (!isSel && zoom < 2.2 && town.rank > 18) continue;

      const w = town.name.length * charW + 6 * invZ;
      const x1 = x + 5 * invZ;
      const y1 = y - 14 * invZ;
      const x2 = x1 + w;
      const y2 = y1 + boxH;

      const collides = boxes.some(
        (b) => x1 < b.x2 && x2 > b.x1 && y1 < b.y2 && y2 > b.y1
      );
      if (!collides || isSel) {
        out.add(town.city_id);
        boxes.push({ x1, y1, x2, y2 });
      }
    }
    return out;
  }, [showLabels, projectedMarkers, zoom, nycXY, selectedCityId, corridorDrawerTown]);

  const topFit = visibleTowns[0];
  const topKids = [...visibleTowns].sort((a, b) => b.scores.family_raising - a.scores.family_raising)[0];
  const lowestCost = [...visibleTowns].sort((a, b) => a.cost.monthlyTotal - b.cost.monthlyTotal)[0];
  const medianCarry = visibleTowns.length
    ? [...visibleTowns].sort((a, b) => a.cost.monthlyTotal - b.cost.monthlyTotal)[
        Math.floor(visibleTowns.length / 2)
      ].cost.monthlyTotal
    : 0;

  const distFillPct = ((maxDistance - 10) / 105) * 100;

  return (
    <div id="nj-pa-corridor-view" className="flex-1 flex flex-col lg:flex-row items-stretch">
      {/* Left Control Rail (Matching WeightSliders Rail) */}
      <aside
        aria-label="NJ & PA Corridor Controls"
        className="bg-[#12161C] border-b lg:border-b-0 lg:border-r border-[#1E2530] flex flex-col shrink-0 w-full lg:w-[272px] xl:w-[288px] lg:sticky lg:top-[var(--header-h,88px)] lg:h-[calc(100vh-var(--header-h,88px))]"
      >
        {/* Mobile Compact Collapsible Bar */}
        <div className="lg:hidden px-4 py-2.5 flex items-center justify-between gap-2 bg-[#161B22] border-b border-[#1E2530]">
          <button
            id="btn-toggle-mobile-corridor-filters"
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-expanded={mobileOpen}
            className="flex-1 flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#F1F5F9]">
                Corridor Filters
              </span>
              <span className="text-[11px] font-mono text-[#8B98A9] truncate num">
                {visibleTowns.length}/{enrichedAll.length}
                {activeFilterCount > 0 ? ` · ${activeFilterCount} active` : ''}
              </span>
            </div>
            <div className="flex items-center gap-1 text-[10.5px] font-mono text-[#38BDF8] shrink-0">
              <span>{mobileOpen ? 'Hide' : 'Filter'}</span>
              {mobileOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          </button>
        </div>

        <div className={`${mobileOpen ? 'flex' : 'hidden'} lg:flex flex-col flex-1 min-h-0`}>
          <div className="px-4 py-2.5 border-b border-[#1E2530] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#F1F5F9] whitespace-nowrap">
                NJ &amp; PA Corridor
              </h2>
              <p className="text-[10.5px] text-[#8B98A9] mt-0.5 num">
                {visibleTowns.length} of {enrichedAll.length} towns · ${incomeTier / 1000}k tier
              </p>
            </div>
            <button
              id="njp-reset-filters"
              type="button"
              onClick={resetAllFilters}
              disabled={activeFilterCount === 0 && nycWeight === 'moderate'}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded-[2px] border transition-colors shrink-0 ${
                activeFilterCount > 0 || nycWeight !== 'moderate'
                  ? 'bg-[#F1F5F9] text-[#0B0E11] border-[#F1F5F9] hover:bg-white cursor-pointer'
                  : 'bg-[#161B22] text-[#64748B] border-[#252E3B] cursor-default'
              }`}
            >
              <RotateCcw className="w-3 h-3" />
              Reset{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3.5 text-[11.5px]">
            {/* State Filter */}
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8B98A9] mb-1.5">
                State
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['ALL', 'NJ', 'PA'] as const).map((st) => (
                  <button
                    key={st}
                    id={`njp-state-${st}`}
                    type="button"
                    onClick={() => setStateFilter(st)}
                    className={`py-1 font-mono text-[11px] rounded-[2px] border cursor-pointer transition-colors ${
                      stateFilter === st
                        ? 'bg-[#F1F5F9] text-[#0B0E11] border-[#F1F5F9] font-semibold'
                        : 'bg-[#161B22] text-[#94A3B8] border-[#252E3B] hover:border-[#3D4B61] hover:text-[#F1F5F9]'
                    }`}
                  >
                    {st === 'ALL' ? `All (${enrichedAll.length})` : st}
                  </button>
                ))}
              </div>
            </div>

            {/* Max Monthly Carry Budget */}
            <div className="pt-2.5 border-t border-[#1E2530]">
              <div className="flex items-baseline justify-between mb-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8B98A9]">
                  Max Monthly Carry
                </span>
                <span className="num font-mono text-[10px] text-[#34D399]">
                  ${incomeTier / 1000}k HH
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {BUDGET_OPTIONS.map((b) => (
                  <button
                    key={b.cap}
                    id={`njp-budget-${b.cap}`}
                    type="button"
                    onClick={() => setBudgetCap(b.cap)}
                    className={`num font-mono text-[10px] py-1 rounded-[2px] border cursor-pointer transition-colors ${
                      budgetCap === b.cap
                        ? 'bg-[#34D399] text-[#0B0E11] border-[#34D399] font-semibold'
                        : 'bg-[#161B22] text-[#94A3B8] border-[#252E3B] hover:border-[#3D4B61] hover:text-[#F1F5F9]'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sub-Region / Corridor */}
            <div className="pt-2.5 border-t border-[#1E2530]">
              <label htmlFor="njp-region-select" className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8B98A9] mb-1.5">
                Sub-Region / Corridor
              </label>
              <select
                id="njp-region-select"
                value={regionFilter}
                onChange={(e) => setRegionFilter(e.target.value as RegionBucket)}
                className="w-full text-[11px] bg-[#0B0E11] border border-[#2A3444] focus:border-[#38BDF8] rounded-[2px] px-2 py-1.5 text-[#F1F5F9] cursor-pointer outline-none"
              >
                {REGION_OPTIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Commute / Rail Line */}
            <div className="pt-2.5 border-t border-[#1E2530]">
              <label htmlFor="njp-transit-select" className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8B98A9] mb-1.5">
                Commute / Rail Line
              </label>
              <select
                id="njp-transit-select"
                value={transitFilter}
                onChange={(e) => setTransitFilter(e.target.value as TransitFilter)}
                className="w-full text-[11px] bg-[#0B0E11] border border-[#2A3444] focus:border-[#38BDF8] rounded-[2px] px-2 py-1.5 text-[#F1F5F9] cursor-pointer outline-none"
              >
                <option value="all">All Transit Modes</option>
                <option value="direct_nyc">Direct NYC Rail / PATH / Ferry</option>
                <option value="philly_rail">Philly SEPTA / PATCO</option>
                <option value="amtrak_bus">Amtrak / Express Bus / Car</option>
              </select>
            </div>

            {/* Lifestyle Floors */}
            <div className="pt-2.5 border-t border-[#1E2530]">
              <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8B98A9] mb-1.5">
                Lifestyle Floors
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  id="njp-floor-kids"
                  type="button"
                  onClick={() => setMinKids((v) => (v === 75 ? 0 : 75))}
                  className={`px-2 py-1 text-[10.5px] rounded-[2px] border cursor-pointer transition-colors ${
                    minKids === 75
                      ? 'bg-[#34D399] text-[#0B0E11] border-[#34D399] font-semibold'
                      : 'bg-[#161B22] text-[#CBD5E1] border-[#252E3B] hover:border-[#3D4B61]'
                  }`}
                >
                  Kids 0–5 (75+)
                </button>
                <button
                  id="njp-floor-beach"
                  type="button"
                  onClick={() => setMinBeach((v) => (v === 60 ? 0 : 60))}
                  className={`px-2 py-1 text-[10.5px] rounded-[2px] border cursor-pointer transition-colors ${
                    minBeach === 60
                      ? 'bg-[#38BDF8] text-[#0B0E11] border-[#38BDF8] font-semibold'
                      : 'bg-[#161B22] text-[#CBD5E1] border-[#252E3B] hover:border-[#3D4B61]'
                  }`}
                >
                  Beach (60+)
                </button>
                <button
                  id="njp-floor-top200"
                  type="button"
                  onClick={() => setTop200Only((v) => !v)}
                  className={`px-2 py-1 text-[10.5px] rounded-[2px] border cursor-pointer transition-colors ${
                    top200Only
                      ? 'bg-[#F59E0B] text-[#0B0E11] border-[#F59E0B] font-semibold'
                      : 'bg-[#161B22] text-[#CBD5E1] border-[#252E3B] hover:border-[#3D4B61]'
                  }`}
                >
                  ★ Top 200 Only
                </button>
              </div>
            </div>

            {/* Max Distance to Midtown NYC */}
            <div className="pt-2.5 border-t border-[#1E2530]">
              <div className="flex items-baseline justify-between mb-1.5">
                <label htmlFor="njp-max-dist-slider" className="font-medium text-[#CBD5E1]">
                  Max Distance to NYC
                </label>
                <span className="num font-mono font-semibold text-[#38BDF8]">
                  {maxDistance >= 115 ? 'All (≤115m)' : `≤ ${maxDistance} mi`}
                </span>
              </div>
              <input
                id="njp-max-dist-slider"
                type="range"
                min={10}
                max={115}
                step={5}
                value={maxDistance}
                onChange={(e) => setMaxDistance(Number(e.target.value))}
                style={{
                  background: `linear-gradient(to right, #38BDF8 0%, #38BDF8 ${distFillPct}%, #252E3B ${distFillPct}%, #252E3B 100%)`,
                }}
                className="desk-slider"
              />
              <div className="grid grid-cols-4 gap-1 mt-2">
                {[15, 30, 50, 115].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setMaxDistance(d)}
                    className={`num font-mono text-[10px] py-1 rounded-[2px] border cursor-pointer transition-colors ${
                      maxDistance === d
                        ? 'bg-[#38BDF8] text-[#0B0E11] border-[#38BDF8] font-semibold'
                        : 'bg-[#161B22] text-[#94A3B8] border-[#252E3B] hover:border-[#3D4B61] hover:text-[#F1F5F9]'
                    }`}
                  >
                    {d === 115 ? 'All' : `≤${d}m`}
                  </button>
                ))}
              </div>
            </div>

            {/* NYC Proximity Weight */}
            <div className="pt-2.5 border-t border-[#1E2530]">
              <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8B98A9] mb-1.5">
                NYC Proximity Weight
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['light', 'moderate', 'heavy'] as NycWeightLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    id={`njp-nyc-weight-${lvl}`}
                    type="button"
                    onClick={() => setNycWeight(lvl)}
                    className={`py-1 text-[10.5px] capitalize rounded-[2px] border cursor-pointer transition-colors ${
                      nycWeight === lvl
                        ? 'bg-[#38BDF8] text-[#0B0E11] border-[#38BDF8] font-semibold'
                        : 'bg-[#161B22] text-[#94A3B8] border-[#252E3B] hover:border-[#3D4B61] hover:text-[#F1F5F9]'
                    }`}
                  >
                    {lvl} ({Math.round(NYC_WEIGHT_MAP[lvl] * 100)}%)
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-[#8B98A9] mt-1.5 leading-snug">
                Corridor Fit geometrically blends Quality (<span className="font-mono text-[#CBD5E1]">Q</span>) with exponential proximity to Midtown Manhattan.
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Analytical Desk (Matching App.tsx) */}
      <main className="flex-1 min-w-0 p-4 lg:p-5 space-y-4">
        {/* 4-Card KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => topFit && handleSelectTown(topFit)}
            className="text-left bg-[#12161C] border border-[#222B37] hover:border-[#3D4B61] rounded-[2px] px-3.5 py-2.5 cursor-pointer transition-colors"
          >
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#8B98A9]">
              #1 Corridor Fit
            </div>
            <div className="flex items-baseline justify-between mt-0.5">
              <span className="font-serif font-bold text-[15px] text-[#F8FAFC] truncate pr-2">
                {topFit ? `${topFit.name}, ${topFit.state}` : '—'}
              </span>
              <span className="num font-mono text-[13px] font-bold text-[#38BDF8]">
                {topFit ? topFit.corridorFit.toFixed(1) : '—'}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => topKids && handleSelectTown(topKids)}
            className="text-left bg-[#12161C] border border-[#222B37] hover:border-[#3D4B61] rounded-[2px] px-3.5 py-2.5 cursor-pointer transition-colors"
          >
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#8B98A9]">
              #1 Young Kids (0–5)
            </div>
            <div className="flex items-baseline justify-between mt-0.5">
              <span className="font-serif font-bold text-[15px] text-[#F8FAFC] truncate pr-2">
                {topKids ? `${topKids.name}, ${topKids.state}` : '—'}
              </span>
              <span className="num font-mono text-[13px] font-bold text-[#34D399]">
                {topKids ? topKids.scores.family_raising.toFixed(0) : '—'}
              </span>
            </div>
          </button>

          <div className="bg-[#12161C] border border-[#222B37] rounded-[2px] px-3.5 py-2.5">
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#8B98A9]">
              Median Monthly Carry
            </div>
            <div className="flex items-baseline justify-between mt-0.5">
              <span className="num font-mono font-bold text-[16px] text-[#F8FAFC]">
                ${medianCarry.toLocaleString()}
              </span>
              <span className="text-[10.5px] text-[#8B98A9] font-mono">@${incomeTier / 1000}k</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => lowestCost && handleSelectTown(lowestCost)}
            className="text-left bg-[#12161C] border border-[#222B37] hover:border-[#3D4B61] rounded-[2px] px-3.5 py-2.5 cursor-pointer transition-colors"
          >
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#8B98A9]">
              Lowest Carry Town
            </div>
            <div className="flex items-baseline justify-between mt-0.5">
              <span className="font-serif font-bold text-[15px] text-[#F8FAFC] truncate pr-2">
                {lowestCost ? `${lowestCost.name}, ${lowestCost.state}` : '—'}
              </span>
              <span className="num font-mono text-[13px] font-bold text-[#34D399]">
                {lowestCost ? `$${lowestCost.cost.monthlyTotal.toLocaleString()}` : '—'}
              </span>
            </div>
          </button>
        </div>

        {/* Visualization Mode Bar (Matching App.tsx) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex border border-[#2A3444] rounded-[2px] overflow-hidden bg-[#12161C]">
            <button
              type="button"
              onClick={() => setVizMode('both')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                vizMode === 'both'
                  ? 'bg-[#F1F5F9] text-[#0B0E11] font-semibold'
                  : 'text-[#8B98A9] hover:text-[#F1F5F9]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Both
            </button>
            <button
              type="button"
              onClick={() => setVizMode('map')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium border-l border-[#2A3444] cursor-pointer transition-colors ${
                vizMode === 'map'
                  ? 'bg-[#F1F5F9] text-[#0B0E11] font-semibold'
                  : 'text-[#8B98A9] hover:text-[#F1F5F9]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              Corridor Map
            </button>
            <button
              type="button"
              onClick={() => setVizMode('frontier')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium border-l border-[#2A3444] cursor-pointer transition-colors ${
                vizMode === 'frontier'
                  ? 'bg-[#F1F5F9] text-[#0B0E11] font-semibold'
                  : 'text-[#8B98A9] hover:text-[#F1F5F9]'
              }`}
            >
              <ScatterIcon className="w-3.5 h-3.5" />
              Frontier
            </button>
          </div>
          <span className="text-[11px] text-[#8B98A9] font-mono">
            Click any map dot or table row to inspect scores, Elo matchups &amp; carry
          </span>
        </div>

        {/* Side-by-Side Map + Efficiency Frontier */}
        <div
          className={`grid gap-4 items-stretch ${
            vizMode === 'both' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {/* Regional NJ & PA Map */}
          {(vizMode === 'both' || vizMode === 'map') && (
            <section className="bg-[#12161C] border border-[#222B37] rounded-[2px] flex flex-col">
              <div className="px-4 py-2.5 border-b border-[#1E2530] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-[17px] font-bold text-[#F8FAFC]">
                    NJ &amp; PA — NYC Corridor Map
                  </h2>
                  <p className="text-[11px] text-[#8B98A9]">
                    Concentric 15 / 30 / 50 mi rings from Midtown NYC · drag to pan
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Corridor map color mode"
                    value={colorMode}
                    onChange={(e) => setColorMode(e.target.value as MapColorMode)}
                    className="text-[11px] bg-[#0B0E11] border border-[#2A3444] focus:border-[#38BDF8] rounded-[2px] px-2 py-1 text-[#F1F5F9] cursor-pointer outline-none"
                  >
                    <option value="state">Color: State (NJ / PA)</option>
                    <option value="fit">Color: Corridor Fit</option>
                    <option value="quality">Color: Quality Q</option>
                    <option value="youngKids">Color: Young Kids (0–5)</option>
                    <option value="cost">Color: Monthly Carry</option>
                  </select>
                  <label className="inline-flex items-center gap-1 text-[11px] text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showLabels}
                      onChange={(e) => setShowLabels(e.target.checked)}
                      className="accent-[#38BDF8]"
                    />
                    Labels
                  </label>
                </div>
              </div>

              <div
                ref={mapRef}
                className="relative w-full h-[380px] sm:h-[420px] bg-[#0B0E11] overflow-hidden select-none"
                onMouseDown={(e) => {
                  dragRef.current = {
                    dragging: true,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: center.x,
                    origY: center.y,
                  };
                }}
                onMouseMove={(e) => {
                  if (!dragRef.current?.dragging || !mapRef.current) return;
                  const rect = mapRef.current.getBoundingClientRect();
                  const dx = ((e.clientX - dragRef.current.startX) / rect.width) * viewW;
                  const dy = ((e.clientY - dragRef.current.startY) / rect.height) * viewH;
                  setCenter({
                    x: Math.max(0, Math.min(MAP_W, dragRef.current.origX - dx)),
                    y: Math.max(0, Math.min(MAP_H, dragRef.current.origY - dy)),
                  });
                }}
                onMouseUp={() => {
                  if (dragRef.current) dragRef.current.dragging = false;
                }}
                onMouseLeave={() => {
                  if (dragRef.current) dragRef.current.dragging = false;
                  setHoveredTown(null);
                }}
              >
                <svg
                  viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
                  className="w-full h-full cursor-grab active:cursor-grabbing"
                >
                  <g>
                    {statePaths.map((sp) => (
                      <path
                        key={sp.id}
                        d={sp.d}
                        fill="#161B22"
                        stroke="#252E3B"
                        strokeWidth={0.9 / zoom}
                      />
                    ))}
                    <path
                      d={borderMeshPath}
                      fill="none"
                      stroke="#334155"
                      strokeWidth={1.1 / zoom}
                    />
                  </g>

                  {/* 15, 30, 50-mile NYC distance rings */}
                  {[15, 30, 50].map((mi) => (
                    <g key={mi} pointerEvents="none">
                      <circle
                        cx={nycXY.x}
                        cy={nycXY.y}
                        r={milesToPx(mi)}
                        fill="none"
                        stroke="#334155"
                        strokeWidth={1 / zoom}
                        strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                      />
                      <text
                        x={nycXY.x + milesToPx(mi) + 3 / zoom}
                        y={nycXY.y + 3 / zoom}
                        fontSize={9 / zoom}
                        fontFamily="JetBrains Mono, monospace"
                        fill="#8B98A9"
                      >
                        {mi}m
                      </text>
                    </g>
                  ))}

                  {/* Midtown NYC Star Anchor */}
                  <g pointerEvents="none">
                    <circle
                      cx={nycXY.x}
                      cy={nycXY.y}
                      r={6 / zoom}
                      fill="#F8FAFC"
                      stroke="#0B0E11"
                      strokeWidth={1.5 / zoom}
                    />
                    <text
                      x={nycXY.x + 8 / zoom}
                      y={nycXY.y + 3 / zoom}
                      fontSize={10 / zoom}
                      fontWeight={700}
                      fill="#F8FAFC"
                      style={{ paintOrder: 'stroke', stroke: '#0B0E11', strokeWidth: 3 / zoom }}
                    >
                      Midtown NYC
                    </text>
                  </g>

                  {/* Town Dots */}
                  {projectedMarkers.map(({ town, x, y }) => {
                    const isSel = town.city_id === selectedCityId || town.city_id === corridorDrawerTown?.city_id;
                    const r = (isSel ? 7 : town.rank <= 8 ? 5.6 : 4.5) / Math.sqrt(zoom);
                    const fill = getTownColor(town);
                    return (
                      <g
                        key={town.city_id}
                        className="cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectTown(town);
                        }}
                        onMouseMove={(e) => {
                          const rect = mapRef.current?.getBoundingClientRect();
                          if (!rect) return;
                          const rx = e.clientX - rect.left;
                          const ry = e.clientY - rect.top;
                          setHoveredTown({
                            town,
                            left: rx + 250 > rect.width ? Math.max(8, rx - 255) : rx + 14,
                            top: ry > rect.height - 155 ? Math.max(8, ry - 145) : Math.max(8, ry - 12),
                          });
                        }}
                        onMouseLeave={() => setHoveredTown(null)}
                      >
                        <circle cx={x} cy={y} r={10 / Math.sqrt(zoom)} fill="transparent" />
                        <circle
                          cx={x}
                          cy={y}
                          r={r}
                          fill={fill}
                          fillOpacity={0.92}
                          stroke={isSel ? '#F8FAFC' : '#0B0E11'}
                          strokeWidth={(isSel ? 2 : 1.1) / Math.sqrt(zoom)}
                        />
                        {visibleLabelIds.has(town.city_id) && (
                          <text
                            x={x + 6 / Math.sqrt(zoom)}
                            y={y - 5 / Math.sqrt(zoom)}
                            fontSize={9.5 / Math.sqrt(zoom)}
                            fontWeight={town.rank <= 5 ? 700 : 500}
                            fill="#E2E8F0"
                            style={{
                              pointerEvents: 'none',
                              paintOrder: 'stroke',
                              stroke: '#0B0E11',
                              strokeWidth: 2.5 / Math.sqrt(zoom),
                            }}
                          >
                            {town.name}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {/* Zoom Controls */}
                <div className="absolute bottom-3 right-3 flex flex-col bg-[#12161C] border border-[#2A3444] rounded-[2px] shadow-lg text-[#CBD5E1]">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(6, z * 1.35))}
                    className="p-1.5 hover:bg-[#1E2633] hover:text-[#F8FAFC] border-b border-[#222B37] cursor-pointer"
                    aria-label="Zoom in"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(1, z / 1.35))}
                    className="p-1.5 hover:bg-[#1E2633] hover:text-[#F8FAFC] border-b border-[#222B37] cursor-pointer"
                    aria-label="Zoom out"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1);
                      setCenter({ x: MAP_W / 2, y: MAP_H / 2 });
                    }}
                    className="p-1.5 hover:bg-[#1E2633] hover:text-[#F8FAFC] cursor-pointer"
                    aria-label="Reset map zoom"
                  >
                    <LocateFixed className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Hover Tooltip */}
                {hoveredTown && (
                  <div
                    className="absolute z-20 pointer-events-none bg-[#12161C] text-[#F1F5F9] px-3 py-2 rounded-[2px] shadow-xl border border-[#2A3444] w-[245px]"
                    style={{ left: hoveredTown.left, top: hoveredTown.top }}
                  >
                    <div className="flex items-baseline justify-between border-b border-[#222B37] pb-1 mb-1">
                      <span className="font-serif font-semibold text-[13.5px] text-[#F8FAFC]">
                        #{hoveredTown.town.rank} {hoveredTown.town.name}, {hoveredTown.town.state}
                      </span>
                      <span className="font-mono text-[10px] text-[#38BDF8]">
                        {hoveredTown.town.dist_nyc_miles}m
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 font-mono text-[10.5px] num mb-1.5">
                      <div>
                        <span className="text-[#8B98A9] block text-[9px]">FIT</span>
                        <b>{hoveredTown.town.corridorFit.toFixed(1)}</b>
                      </div>
                      <div>
                        <span className="text-[#8B98A9] block text-[9px]">CARRY</span>
                        <b>${hoveredTown.town.cost.monthlyTotal.toLocaleString()}</b>
                      </div>
                      <div>
                        <span className="text-[#8B98A9] block text-[9px]">KIDS</span>
                        <b className="text-[#34D399]">{hoveredTown.town.scores.family_raising.toFixed(0)}</b>
                      </div>
                    </div>
                    {hoveredTown.town.resolvedProfile && (
                      <p className="text-[10.5px] text-[#94A3B8] leading-snug">
                        {hoveredTown.town.resolvedProfile.tagline}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Corridor Efficiency Frontier Scatter Plot */}
          {(vizMode === 'both' || vizMode === 'frontier') && (
            <section className="bg-[#12161C] border border-[#222B37] rounded-[2px] flex flex-col">
              <div className="px-4 py-2.5 border-b border-[#1E2530] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-[17px] font-bold text-[#F8FAFC]">
                    Corridor Fit vs. Monthly Carry
                  </h2>
                  <p className="text-[11px] text-[#8B98A9]">
                    NJ (<span className="text-[#38BDF8] font-semibold">cyan</span>) vs. PA (
                    <span className="text-[#34D399] font-semibold">emerald</span>) · dashed OLS baseline
                  </p>
                </div>
                <span className="font-mono text-[10.5px] bg-[#0F1318] border border-[#252E3B] px-2 py-0.5 rounded-[2px] text-[#CBD5E1] num">
                  N = {visibleTowns.length} towns
                </span>
              </div>

              <div className="w-full h-[380px] sm:h-[420px] px-2 pt-3 pb-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart margin={{ top: 14, right: 24, bottom: 22, left: 6 }}>
                    <CartesianGrid stroke="#1E2530" strokeDasharray="2 3" />
                    <XAxis
                      type="number"
                      dataKey="cost"
                      domain={[minC, maxC]}
                      tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`}
                      tick={{ fill: '#8B98A9', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                      stroke="#2A3444"
                      label={{
                        value: 'All-In Monthly Carry ($/mo)',
                        position: 'insideBottom',
                        offset: -12,
                        fill: '#8B98A9',
                        fontSize: 11,
                      }}
                    />
                    <YAxis
                      type="number"
                      dataKey="fit"
                      domain={[minF, maxF]}
                      tick={{ fill: '#8B98A9', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                      stroke="#2A3444"
                      label={{
                        value: 'Corridor Fit (Q + NYC Dist)',
                        angle: -90,
                        position: 'insideLeft',
                        offset: 12,
                        fill: '#8B98A9',
                        fontSize: 11,
                      }}
                    />
                    <ZAxis range={[55, 55]} />
                    <Line
                      data={olsLine}
                      type="monotone"
                      dataKey="ols"
                      stroke="#94A3B8"
                      strokeWidth={1.5}
                      strokeDasharray="5 4"
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const item = payload.find((p) => p.payload && 'city_id' in (p.payload as object));
                        if (!item) return null;
                        const d = item.payload as { raw: EnrichedCorridorTown };
                        const t = d.raw;
                        return (
                          <div className="bg-[#12161C] text-[#F1F5F9] px-3 py-2 rounded-[2px] border border-[#2A3444] shadow-xl text-[11px] num">
                            <div className="font-serif font-semibold text-[13.5px] text-[#F8FAFC] mb-1">
                              #{t.rank} {t.name}, {t.state}
                            </div>
                            <div className="font-mono space-y-0.5 text-[#CBD5E1]">
                              <div>Fit: <b className="text-[#38BDF8]">{t.corridorFit.toFixed(1)}</b> · Quality: <b>{t.quality.toFixed(1)}</b></div>
                              <div>Carry: <b>${t.cost.monthlyTotal.toLocaleString()}/mo</b> · {t.dist_nyc_miles} mi</div>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Scatter
                      name="NJ"
                      data={njPts}
                      fill="#38BDF8"
                      isAnimationActive={false}
                      onClick={(e) => {
                        const raw = (e as unknown as { raw?: EnrichedCorridorTown })?.raw;
                        if (raw) handleSelectTown(raw);
                      }}
                      className="cursor-pointer"
                    />
                    <Scatter
                      name="PA"
                      data={paPts}
                      fill="#34D399"
                      isAnimationActive={false}
                      onClick={(e) => {
                        const raw = (e as unknown as { raw?: EnrichedCorridorTown })?.raw;
                        if (raw) handleSelectTown(raw);
                      }}
                      className="cursor-pointer"
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}
        </div>

        {/* Dense Quantitative Table with Qualitative Notes & All Scores */}
        <section className="bg-[#12161C] border border-[#222B37] rounded-[2px] flex flex-col">
          <div className="px-4 py-2.5 border-b border-[#1E2530] flex flex-wrap items-center justify-between gap-2 bg-[#161B22]">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-serif text-[16px] font-bold text-[#F8FAFC]">
                NJ &amp; PA Corridor Ranking ({visibleTowns.length} towns)
              </h2>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#8B98A9] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="njp-search-input"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search town, county, rail, tag..."
                  className="pl-8 pr-3 py-1 text-[12px] bg-[#0B0E11] border border-[#2A3444] focus:border-[#38BDF8] text-[#F1F5F9] placeholder-[#64748B] rounded-[2px] outline-none w-52 sm:w-64"
                />
              </div>
            </div>
            <button
              id="btn-njp-toggle-pillars"
              type="button"
              onClick={() => setShowAllPillars((s) => !s)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-[2px] border cursor-pointer transition-colors ${
                showAllPillars
                  ? 'bg-[#F1F5F9] text-[#0B0E11] border-[#F1F5F9] font-semibold'
                  : 'bg-[#12161C] text-[#94A3B8] border-[#252E3B] hover:border-[#3D4B61] hover:text-[#F1F5F9]'
              }`}
            >
              {showAllPillars ? 'Compact View' : 'Show All 11 Pillars'}
            </button>
          </div>

          {visibleTowns.length === 0 ? (
            <div className="p-8 text-center space-y-2.5">
              <p className="font-serif text-[17px] text-[#F8FAFC]">No corridor towns match those filters.</p>
              <p className="text-[12px] text-[#8B98A9]">
                Try widening your monthly carry budget, increasing max distance, or clearing filters.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-semibold bg-[#38BDF8] text-[#0B0E11] hover:bg-[#7DD3FC] rounded-[2px] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[12px]">
                <thead className="bg-[#161B22] border-b border-[#252E3B] sticky top-0 z-10">
                  <tr>
                    <SortHeader colKey="rank" label="Rk" align="right" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                    <SortHeader colKey="name" label="Town / State" align="left" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                    <SortHeader colKey="dist" label="NYC Dist" align="right" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                    <SortHeader colKey="fit" label="Fit" align="right" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                    <SortHeader colKey="quality" label="Quality Q" align="right" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                    <SortHeader colKey="cost" label="Carry / mo" align="right" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                    {!showAllPillars ? (
                      <>
                        <SortHeader colKey="family_raising" label="Yng Kids" align="right" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                        <SortHeader colKey="streetscape" label="Street" align="right" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                        <SortHeader colKey="beach_access" label="Beach" align="right" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                        <th className="py-2 px-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.06em] text-[#8B98A9]">
                          Transit &amp; Qualitative Snapshot
                        </th>
                      </>
                    ) : (
                      ALL_PILLARS.map((pk) => (
                        <SortHeader
                          key={pk}
                          colKey={pk}
                          label={PILLAR_LABELS[pk].short}
                          align="right"
                          sortKey={sortKey}
                          sortDir={sortDir}
                          onSort={handleSort}
                        />
                      ))
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2530] num">
                  {visibleTowns.map((t) => {
                    const isSel = t.city_id === selectedCityId || t.city_id === corridorDrawerTown?.city_id;
                    return (
                      <tr
                        key={t.city_id}
                        onClick={() => handleSelectTown(t)}
                        className={`cursor-pointer transition-colors ${
                          isSel ? 'bg-[#1D2430]' : 'hover:bg-[#161B22]'
                        }`}
                      >
                        <td className="py-2 px-2 text-right font-mono text-[11.5px] font-semibold text-[#8B98A9]">
                          {t.rank}
                        </td>
                        <td className="py-2 px-2 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: t.state === 'NJ' ? '#38BDF8' : '#34D399' }}
                            />
                            <span className="font-semibold text-[#F1F5F9]">
                              {t.name}, <span className="font-normal text-[#8B98A9]">{t.state}</span>
                            </span>
                            {t.in_top_200 && (
                              <span title="In Top 200 National Index">
                                <Star className="w-3 h-3 text-[#F59E0B] fill-[#F59E0B]/40" />
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-[#38BDF8] whitespace-nowrap">
                          {t.dist_nyc_miles} mi
                        </td>
                        <td className="py-2 px-2 text-right font-mono font-bold text-[#F8FAFC]">
                          {t.corridorFit.toFixed(1)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-[#CBD5E1]">
                          {t.quality.toFixed(1)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-[#F1F5F9]">
                          ${t.cost.monthlyTotal.toLocaleString()}
                        </td>
                        {!showAllPillars ? (
                          <>
                            <td className="py-2 px-2 text-right font-mono font-semibold text-[#34D399]">
                              {t.scores.family_raising.toFixed(0)}
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-[#CBD5E1]">
                              {t.scores.streetscape.toFixed(0)}
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-[#CBD5E1]">
                              {t.scores.beach_access.toFixed(0)}
                            </td>
                            <td className="py-2 px-2.5 max-w-[360px]">
                              <div className="text-[11px] font-medium text-[#E2E8F0] truncate">
                                {t.resolvedProfile?.tagline ?? t.resolvedProfile?.subRegion ?? ''}
                              </div>
                              <div className="text-[10px] text-[#8B98A9] truncate">
                                {t.resolvedProfile?.commuteLabel} · {t.resolvedProfile?.railLine}
                              </div>
                            </td>
                          </>
                        ) : (
                          ALL_PILLARS.map((pk) => (
                            <td key={pk} className="py-2 px-1.5 text-right font-mono text-[11px] text-[#94A3B8]">
                              {t.scores[pk].toFixed(0)}
                            </td>
                          ))
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Slide-Over Dossier Drawer for Corridor Towns */}
      {corridorDrawerTown && (
        <div
          role="dialog"
          aria-label={`${corridorDrawerTown.name}, ${corridorDrawerTown.state} Dossier`}
          className="fixed inset-0 z-50 flex justify-end bg-[#0B0E11]/75 backdrop-blur-[2px]"
          onClick={() => setCorridorDrawerTown(null)}
        >
          <div
            className="w-full max-w-[500px] bg-[#0F1318] h-full shadow-2xl border-l border-[#222B37] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#12161C] border-b border-[#1E2530] flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-[11px] font-semibold bg-[#38BDF8] text-[#0B0E11] px-1.5 py-0.5 rounded-[2px] num">
                    CORRIDOR #{corridorDrawerTown.rank}
                  </span>
                  <span className="text-[10.5px] font-mono text-[#8B98A9]">
                    {corridorDrawerTown.resolvedProfile?.subRegion}
                  </span>
                  {corridorDrawerTown.liveCity && (
                    <button
                      type="button"
                      onClick={() => {
                        const lc = corridorDrawerTown.liveCity;
                        setCorridorDrawerTown(null);
                        if (lc) onSelectCity(lc);
                      }}
                      className="text-[10px] font-mono font-semibold text-[#F59E0B] hover:underline cursor-pointer"
                    >
                      Top-200 Dossier →
                    </button>
                  )}
                </div>
                <h2 className="font-serif text-[24px] font-bold text-[#F8FAFC] leading-tight">
                  {corridorDrawerTown.name}, {corridorDrawerTown.state}
                </h2>
                <p className="text-[11.5px] text-[#94A3B8] mt-0.5 inline-flex items-center gap-1.5">
                  <Train className="w-3.5 h-3.5 text-[#34D399]" />
                  {corridorDrawerTown.dist_nyc_miles} mi to Midtown ·{' '}
                  {corridorDrawerTown.resolvedProfile?.commuteLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCorridorDrawerTown(null)}
                className="p-1.5 text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#1C232D] rounded-[2px] cursor-pointer"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 border-b border-[#1E2530] bg-[#12161C] divide-x divide-[#1E2530] num font-mono">
              <div className="px-3 py-2.5">
                <div className="text-[9.5px] uppercase text-[#8B98A9]">Corridor Fit</div>
                <div className="text-[18px] font-bold text-[#38BDF8]">
                  {corridorDrawerTown.corridorFit.toFixed(1)}
                </div>
              </div>
              <div className="px-3 py-2.5">
                <div className="text-[9.5px] uppercase text-[#8B98A9]">Quality Q</div>
                <div className="text-[18px] font-bold text-[#F8FAFC]">
                  {corridorDrawerTown.quality.toFixed(1)}
                </div>
              </div>
              <div className="px-3 py-2.5">
                <div className="text-[9.5px] uppercase text-[#8B98A9]">Carry / mo</div>
                <div className="text-[16px] font-bold text-[#F1F5F9]">
                  ${corridorDrawerTown.cost.monthlyTotal.toLocaleString()}
                </div>
              </div>
              <div className="px-3 py-2.5">
                <div className="text-[9.5px] uppercase text-[#8B98A9]">Young Kids</div>
                <div className="text-[18px] font-bold text-[#34D399]">
                  {corridorDrawerTown.scores.family_raising.toFixed(0)}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
              {corridorDrawerTown.resolvedProfile && (
                <div className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-4 space-y-2">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8B98A9]">
                    Qualitative Deep-Dive
                  </div>
                  <p className="text-[13px] font-semibold text-[#F1F5F9]">
                    {corridorDrawerTown.resolvedProfile.tagline}
                  </p>
                  <p className="text-[12px] text-[#CBD5E1] leading-relaxed">
                    {corridorDrawerTown.resolvedProfile.summary}
                  </p>
                  <p className="text-[11.5px] text-[#94A3B8] pt-1.5 border-t border-[#1E2530]">
                    <span className="font-semibold text-[#FB7185]">Tradeoff:</span>{' '}
                    {corridorDrawerTown.resolvedProfile.tradeoff}
                  </p>
                  <div className="text-[11px] font-mono text-[#8B98A9] pt-1">
                    Transit: {corridorDrawerTown.resolvedProfile.railLine}
                  </div>
                </div>
              )}

              <div className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-4 space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8B98A9] mb-2">
                  All 11 Pillar Scores (Cohort-Calibrated)
                </div>
                {ALL_PILLARS.map((pk) => {
                  const val = corridorDrawerTown.scores[pk];
                  return (
                    <div key={pk}>
                      <div className="flex justify-between text-[11.5px] mb-0.5">
                        <span className="font-medium text-[#CBD5E1]">{PILLAR_LABELS[pk].label}</span>
                        <span className="num font-mono font-semibold text-[#F1F5F9]">{val.toFixed(1)}</span>
                      </div>
                      <div className="h-1.5 bg-[#1D2430] rounded-[1px] overflow-hidden">
                        <div
                          className="h-full bg-[#38BDF8]"
                          style={{ width: `${Math.min(100, Math.max(2, val))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {corridorDrawerTown.elo_matchups && corridorDrawerTown.elo_matchups.length > 0 && (
                <div className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8B98A9]">
                      Pairwise Elo Matchups (NJ &amp; PA Cohort)
                    </div>
                    <span className="font-mono text-[9.5px] uppercase text-[#8B98A9]">
                      Bradley-Terry Cohort
                    </span>
                  </div>
                  <div className="space-y-2">
                    {corridorDrawerTown.elo_matchups.map((m, idx) => (
                      <div
                        key={`${m.pillar}-${m.opponent_id}-${idx}`}
                        className="p-2.5 bg-[#0F1318] border border-[#1E2530] rounded-[2px]"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-mono text-[9.5px] font-bold px-1.5 py-0.5 rounded-[2px] ${
                                m.outcome === 'WIN'
                                  ? 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30'
                                  : m.outcome === 'LOSS'
                                    ? 'bg-[#FB7185]/15 text-[#FB7185] border border-[#FB7185]/30'
                                    : 'bg-[#1D2430] text-[#94A3B8] border border-[#2B3545]'
                              }`}
                            >
                              {m.outcome}
                            </span>
                            <span className="text-[11px] font-semibold text-[#F1F5F9]">
                              vs. {m.opponent_name}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-[#8B98A9]">
                            {PILLAR_LABELS[m.pillar]?.short ?? m.pillar}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#94A3B8] leading-snug">{m.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-4 text-[12px] num space-y-1.5 text-[#CBD5E1]">
                <div className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8B98A9] mb-1">
                  Monthly Carry Breakdown (${incomeTier / 1000}k HH · 6.5% 30yr)
                </div>
                <div className="flex justify-between">
                  <span>Mortgage (20% down on ${corridorDrawerTown.cost_inputs.median_home_value.toLocaleString()})</span>
                  <span className="font-mono font-semibold text-[#F1F5F9]">${corridorDrawerTown.cost.monthlyMortgage.toLocaleString()}/mo</span>
                </div>
                <div className="flex justify-between">
                  <span>Property Tax ({(corridorDrawerTown.cost_inputs.property_tax_rate * 100).toFixed(2)}%)</span>
                  <span className="font-mono font-semibold text-[#F1F5F9]">${corridorDrawerTown.cost.monthlyPropertyTax.toLocaleString()}/mo</span>
                </div>
                <div className="flex justify-between">
                  <span>State + Local Income Tax</span>
                  <span className="font-mono font-semibold text-[#F1F5F9]">${corridorDrawerTown.cost.monthlyIncomeTax.toLocaleString()}/mo</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#1E2530] font-semibold text-[#F8FAFC]">
                  <span>All-In Monthly Carry</span>
                  <span className="font-mono text-[#38BDF8]">${corridorDrawerTown.cost.monthlyTotal.toLocaleString()}/mo</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
