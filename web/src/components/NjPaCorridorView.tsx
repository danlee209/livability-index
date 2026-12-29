import { useEffect, useMemo, useRef, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import {
  ArrowDown,
  ArrowUp,
  LayoutGrid,
  LocateFixed,
  Map as MapIcon,
  Minus,
  Plus,
  RotateCcw,
  ScatterChart as ScatterIcon,
  Search,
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

const NYC_WEIGHT_MAP: Record<NycWeightLevel, number> = {
  light: 0.15,
  moderate: 0.30,
  heavy: 0.48,
};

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
  const [vizMode, setVizMode] = useState<CorridorViz>('both');
  const [colorMode, setColorMode] = useState<MapColorMode>('state');
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [query, setQuery] = useState<string>('');
  const [sortKey, setSortKey] = useState<SortKey>('fit');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showAllPillars, setShowAllPillars] = useState<boolean>(false);
  const [corridorDrawerTown, setCorridorDrawerTown] = useState<EnrichedCorridorTown | null>(null);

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

  const visibleTowns = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = enrichedAll
      .filter((t) => t.dist_nyc_miles <= maxDistance)
      .filter((t) => stateFilter === 'ALL' || t.state === stateFilter)
      .filter((t) => {
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.state.toLowerCase().includes(q) ||
          (t.resolvedProfile?.subRegion.toLowerCase().includes(q) ?? false) ||
          (t.resolvedProfile?.railLine.toLowerCase().includes(q) ?? false) ||
          (t.resolvedProfile?.tagline.toLowerCase().includes(q) ?? false)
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
  }, [enrichedAll, maxDistance, stateFilter, query, sortKey, sortDir]);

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
    if (colorMode === 'state') return t.state === 'NJ' ? '#1E40AF' : '#0F766E';
    if (colorMode === 'fit') {
      const k = (t.corridorFit - bounds.minFit) / Math.max(bounds.maxFit - bounds.minFit, 1);
      return k < 0.5 ? lerpColor([217, 119, 6], [15, 118, 110], k * 2) : lerpColor([15, 118, 110], [30, 64, 175], (k - 0.5) * 2);
    }
    if (colorMode === 'quality') {
      const k = (t.quality - bounds.minQ) / Math.max(bounds.maxQ - bounds.minQ, 1);
      return k < 0.5 ? lerpColor([217, 119, 6], [15, 118, 110], k * 2) : lerpColor([15, 118, 110], [30, 64, 175], (k - 0.5) * 2);
    }
    if (colorMode === 'youngKids') {
      const k = (t.scores.family_raising - bounds.minYK) / Math.max(bounds.maxYK - bounds.minYK, 1);
      return k < 0.5 ? lerpColor([217, 119, 6], [15, 118, 110], k * 2) : lerpColor([15, 118, 110], [30, 64, 175], (k - 0.5) * 2);
    }
    const k = (t.cost.monthlyTotal - bounds.minCost) / Math.max(bounds.maxCost - bounds.minCost, 1);
    return k < 0.5 ? lerpColor([15, 118, 110], [217, 119, 6], k * 2) : lerpColor([217, 119, 6], [153, 27, 27], (k - 0.5) * 2);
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

  const topFit = visibleTowns[0];
  const topKids = [...visibleTowns].sort((a, b) => b.scores.family_raising - a.scores.family_raising)[0];
  const lowestCost = [...visibleTowns].sort((a, b) => a.cost.monthlyTotal - b.cost.monthlyTotal)[0];
  const medianCarry = visibleTowns.length
    ? [...visibleTowns].sort((a, b) => a.cost.monthlyTotal - b.cost.monthlyTotal)[
        Math.floor(visibleTowns.length / 2)
      ].cost.monthlyTotal
    : 0;

  const SortHeader = ({
    colKey,
    label,
    align = 'right',
  }: {
    colKey: SortKey;
    label: string;
    align?: 'left' | 'right';
  }) => {
    const active = sortKey === colKey;
    return (
      <th
        scope="col"
        onClick={() => handleSort(colKey)}
        className={`py-2 px-2 text-[10px] font-semibold uppercase tracking-[0.06em] cursor-pointer select-none whitespace-nowrap transition-colors ${
          align === 'right' ? 'text-right' : 'text-left'
        } ${active ? 'text-[#141413] bg-[#EAE5DC]' : 'text-[#57534E] hover:text-[#141413]'}`}
      >
        <span className={`inline-flex items-center gap-0.5 ${align === 'right' ? 'justify-end' : ''}`}>
          {label}
          {active &&
            (sortDir === 'asc' ? <ArrowUp className="w-2.5 h-2.5" /> : <ArrowDown className="w-2.5 h-2.5" />)}
        </span>
      </th>
    );
  };

  return (
    <div id="nj-pa-corridor-view" className="flex-1 flex flex-col lg:flex-row">
      {/* Left Control Rail (Matching WeightSliders Rail) */}
      <aside
        aria-label="NJ & PA Corridor Controls"
        className="bg-[#F2EFE8] border-r border-[#DDD8CE] flex flex-col shrink-0 w-full lg:w-[272px] xl:w-[288px]"
      >
        <div className="px-4 py-3 border-b border-[#DDD8CE] flex items-center justify-between">
          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.09em] text-[#141413]">
              NJ &amp; PA Corridor
            </h2>
            <p className="text-[10.5px] text-[#57534E] mt-0.5">
              {visibleTowns.length} of {enrichedAll.length} towns · NYC radius
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setStateFilter('ALL');
              setMaxDistance(95);
              setNycWeight('moderate');
              setQuery('');
              setZoom(1);
              setCenter({ x: MAP_W / 2, y: MAP_H / 2 });
            }}
            className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium text-[#57534E] hover:text-[#141413] bg-[#F9F7F2] border border-[#D4CEC2] rounded-[2px] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>

        <div className="px-4 py-3.5 space-y-4 text-[11.5px]">
          {/* State Filter */}
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#57534E] mb-1.5">
              State Filter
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
                      ? 'bg-[#141413] text-[#F9F7F2] border-[#141413] font-semibold'
                      : 'bg-[#F9F7F2] text-[#57534E] border-[#D4CEC2] hover:text-[#141413]'
                  }`}
                >
                  {st === 'ALL' ? `All (${enrichedAll.length})` : st}
                </button>
              ))}
            </div>
          </div>

          {/* Max Distance to Midtown NYC */}
          <div className="pt-2 border-t border-[#DDD8CE]">
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="njp-max-dist-slider" className="font-medium text-[#141413]">
                Max Distance to NYC
              </label>
              <span className="num font-mono font-semibold text-[#1E40AF]">≤ {maxDistance} mi</span>
            </div>
            <input
              id="njp-max-dist-slider"
              type="range"
              min={10}
              max={95}
              step={5}
              value={maxDistance}
              onChange={(e) => setMaxDistance(Number(e.target.value))}
              className="desk-slider"
            />
            <div className="grid grid-cols-4 gap-1 mt-2">
              {[15, 30, 50, 95].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setMaxDistance(d)}
                  className={`num font-mono text-[10px] py-1 rounded-[2px] border cursor-pointer ${
                    maxDistance === d
                      ? 'bg-[#1E40AF] text-white border-[#1E40AF] font-semibold'
                      : 'bg-[#F9F7F2] text-[#57534E] border-[#D4CEC2] hover:text-[#141413]'
                  }`}
                >
                  ≤{d}m
                </button>
              ))}
            </div>
          </div>

          {/* NYC Proximity Weight */}
          <div className="pt-2 border-t border-[#DDD8CE]">
            <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#57534E] mb-1.5">
              NYC Proximity Weight
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(['light', 'moderate', 'heavy'] as NycWeightLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  id={`njp-nyc-weight-${lvl}`}
                  type="button"
                  onClick={() => setNycWeight(lvl)}
                  className={`py-1 text-[10.5px] capitalize rounded-[2px] border cursor-pointer ${
                    nycWeight === lvl
                      ? 'bg-[#1E40AF] text-white border-[#1E40AF] font-semibold'
                      : 'bg-[#F9F7F2] text-[#57534E] border-[#D4CEC2] hover:text-[#141413]'
                  }`}
                >
                  {lvl} ({Math.round(NYC_WEIGHT_MAP[lvl] * 100)}%)
                </button>
              ))}
            </div>
            <p className="text-[10px] text-[#57534E] mt-1.5 leading-snug">
              Corridor Fit geometrically blends Quality (<span className="font-mono">Q</span>) with exponential proximity to Midtown Manhattan.
            </p>
          </div>

          {/* Quick Sub-Region Search Pills */}
          <div className="pt-2 border-t border-[#DDD8CE]">
            <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#57534E] mb-1.5">
              Quick Filter
            </div>
            <div className="flex flex-wrap gap-1">
              {['Essex', 'Bergen', 'Morris', 'Monmouth', 'Bucks', 'Main Line', 'Ferry'].map((kw) => {
                const active = query.toLowerCase() === kw.toLowerCase();
                return (
                  <button
                    key={kw}
                    type="button"
                    onClick={() => setQuery(active ? '' : kw)}
                    className={`px-2 py-0.5 text-[10.5px] rounded-[2px] border cursor-pointer ${
                      active
                        ? 'bg-[#141413] text-[#F9F7F2] border-[#141413]'
                        : 'bg-[#F9F7F2] text-[#57534E] border-[#D4CEC2] hover:text-[#141413]'
                    }`}
                  >
                    {kw}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Analytical Desk (Matching App.tsx) */}
      <main className="flex-1 min-w-0 p-4 lg:p-5 space-y-4">
        {/* 4-Card KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div
            onClick={() => topFit && handleSelectTown(topFit)}
            className="bg-white border border-[#DDD8CE] hover:border-[#9E988C] rounded-[2px] px-3.5 py-2.5 cursor-pointer"
          >
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#78716C]">
              #1 Corridor Fit
            </div>
            <div className="flex items-baseline justify-between mt-0.5">
              <span className="font-serif font-bold text-[15px] text-[#141413] truncate pr-2">
                {topFit ? `${topFit.name}, ${topFit.state}` : '—'}
              </span>
              <span className="num font-mono text-[13px] font-bold text-[#1E40AF]">
                {topFit ? topFit.corridorFit.toFixed(1) : '—'}
              </span>
            </div>
          </div>

          <div
            onClick={() => topKids && handleSelectTown(topKids)}
            className="bg-white border border-[#DDD8CE] hover:border-[#9E988C] rounded-[2px] px-3.5 py-2.5 cursor-pointer"
          >
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#78716C]">
              #1 Young Kids (0–5)
            </div>
            <div className="flex items-baseline justify-between mt-0.5">
              <span className="font-serif font-bold text-[15px] text-[#141413] truncate pr-2">
                {topKids ? `${topKids.name}, ${topKids.state}` : '—'}
              </span>
              <span className="num font-mono text-[13px] font-bold text-[#0F766E]">
                {topKids ? topKids.scores.family_raising.toFixed(0) : '—'}
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#DDD8CE] rounded-[2px] px-3.5 py-2.5">
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#78716C]">
              Median Monthly Carry
            </div>
            <div className="flex items-baseline justify-between mt-0.5">
              <span className="num font-mono font-bold text-[16px] text-[#141413]">
                ${medianCarry.toLocaleString()}
              </span>
              <span className="text-[10.5px] text-[#78716C] font-mono">@${incomeTier / 1000}k</span>
            </div>
          </div>

          <div
            onClick={() => lowestCost && handleSelectTown(lowestCost)}
            className="bg-white border border-[#DDD8CE] hover:border-[#9E988C] rounded-[2px] px-3.5 py-2.5 cursor-pointer"
          >
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#78716C]">
              Lowest Carry Town
            </div>
            <div className="flex items-baseline justify-between mt-0.5">
              <span className="font-serif font-bold text-[15px] text-[#141413] truncate pr-2">
                {lowestCost ? `${lowestCost.name}, ${lowestCost.state}` : '—'}
              </span>
              <span className="num font-mono text-[13px] font-bold text-[#15803D]">
                {lowestCost ? `$${lowestCost.cost.monthlyTotal.toLocaleString()}` : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Visualization Mode Bar (Matching App.tsx) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex border border-[#C9C3B8] rounded-[2px] overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => setVizMode('both')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                vizMode === 'both' ? 'bg-[#141413] text-[#F9F7F2]' : 'text-[#57534E] hover:text-[#141413]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Both
            </button>
            <button
              type="button"
              onClick={() => setVizMode('map')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium border-l border-[#DDD8CE] cursor-pointer ${
                vizMode === 'map' ? 'bg-[#141413] text-[#F9F7F2]' : 'text-[#57534E] hover:text-[#141413]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              Corridor Map
            </button>
            <button
              type="button"
              onClick={() => setVizMode('frontier')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium border-l border-[#DDD8CE] cursor-pointer ${
                vizMode === 'frontier' ? 'bg-[#141413] text-[#F9F7F2]' : 'text-[#57534E] hover:text-[#141413]'
              }`}
            >
              <ScatterIcon className="w-3.5 h-3.5" />
              Frontier
            </button>
          </div>
          <span className="text-[11px] text-[#78716C] font-mono">
            Click any map dot or table row to inspect scores, carry &amp; qualitative notes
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
            <section className="bg-white border border-[#DDD8CE] rounded-[2px] flex flex-col">
              <div className="px-4 py-2.5 border-b border-[#EAE5DC] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-[17px] font-bold text-[#141413]">
                    NJ &amp; PA — NYC Corridor Map
                  </h2>
                  <p className="text-[11px] text-[#57534E]">
                    Concentric 15 / 30 / 50 mi rings from Midtown NYC · drag to pan
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={colorMode}
                    onChange={(e) => setColorMode(e.target.value as MapColorMode)}
                    className="text-[11px] bg-[#F9F7F2] border border-[#D4CEC2] rounded-[2px] px-2 py-1 text-[#141413] cursor-pointer"
                  >
                    <option value="state">Color: State (NJ / PA)</option>
                    <option value="fit">Color: Corridor Fit</option>
                    <option value="quality">Color: Quality Q</option>
                    <option value="youngKids">Color: Young Kids (0–5)</option>
                    <option value="cost">Color: Monthly Carry</option>
                  </select>
                  <label className="inline-flex items-center gap-1 text-[11px] text-[#57534E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showLabels}
                      onChange={(e) => setShowLabels(e.target.checked)}
                      className="accent-[#141413]"
                    />
                    Labels
                  </label>
                </div>
              </div>

              <div
                ref={mapRef}
                className="relative w-full h-[380px] sm:h-[420px] bg-[#EEF2F6] overflow-hidden select-none"
                onWheel={(e) => {
                  e.preventDefault();
                  setZoom((z) => Math.max(1, Math.min(6, z * (e.deltaY < 0 ? 1.2 : 0.85))));
                }}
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
                        fill="#F9F7F2"
                        stroke="#D4CEC2"
                        strokeWidth={0.9 / zoom}
                      />
                    ))}
                    <path
                      d={borderMeshPath}
                      fill="none"
                      stroke="#BDB6A7"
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
                        stroke="#94A3B8"
                        strokeWidth={1 / zoom}
                        strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                      />
                      <text
                        x={nycXY.x + milesToPx(mi) + 3 / zoom}
                        y={nycXY.y + 3 / zoom}
                        fontSize={9 / zoom}
                        fontFamily="JetBrains Mono, monospace"
                        fill="#64748B"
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
                      fill="#141413"
                      stroke="#FFFFFF"
                      strokeWidth={1.5 / zoom}
                    />
                    <text
                      x={nycXY.x + 8 / zoom}
                      y={nycXY.y + 3 / zoom}
                      fontSize={10 / zoom}
                      fontWeight={700}
                      fill="#141413"
                      style={{ paintOrder: 'stroke', stroke: '#FFFFFF', strokeWidth: 3 / zoom }}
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
                          fillOpacity={0.9}
                          stroke={isSel ? '#141413' : '#FFFFFF'}
                          strokeWidth={(isSel ? 2 : 1.1) / Math.sqrt(zoom)}
                        />
                        {showLabels && (town.rank <= 10 || isSel || zoom >= 2.2) && (
                          <text
                            x={x + 6 / Math.sqrt(zoom)}
                            y={y - 5 / Math.sqrt(zoom)}
                            fontSize={9.5 / Math.sqrt(zoom)}
                            fontWeight={town.rank <= 5 ? 700 : 500}
                            fill="#141413"
                            style={{
                              pointerEvents: 'none',
                              paintOrder: 'stroke',
                              stroke: '#FFFFFF',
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
                <div className="absolute bottom-3 right-3 flex flex-col bg-white border border-[#C9C3B8] rounded-[2px] shadow-sm">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(6, z * 1.35))}
                    className="p-1.5 hover:bg-[#F2EFE8] border-b border-[#EAE5DC] cursor-pointer"
                    aria-label="Zoom in"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(1, z / 1.35))}
                    className="p-1.5 hover:bg-[#F2EFE8] border-b border-[#EAE5DC] cursor-pointer"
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
                    className="p-1.5 hover:bg-[#F2EFE8] cursor-pointer"
                    aria-label="Reset map zoom"
                  >
                    <LocateFixed className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Hover Tooltip */}
                {hoveredTown && (
                  <div
                    className="absolute z-20 pointer-events-none bg-[#141413] text-[#F9F7F2] px-3 py-2 rounded-[2px] shadow-xl border border-[#2C2B29] w-[245px]"
                    style={{ left: hoveredTown.left, top: hoveredTown.top }}
                  >
                    <div className="flex items-baseline justify-between border-b border-[#2F2E2C] pb-1 mb-1">
                      <span className="font-serif font-semibold text-[13.5px]">
                        #{hoveredTown.town.rank} {hoveredTown.town.name}, {hoveredTown.town.state}
                      </span>
                      <span className="font-mono text-[10px] text-[#93C5FD]">
                        {hoveredTown.town.dist_nyc_miles}m
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 font-mono text-[10.5px] num mb-1.5">
                      <div>
                        <span className="text-[#A8A29E] block text-[9px]">FIT</span>
                        <b>{hoveredTown.town.corridorFit.toFixed(1)}</b>
                      </div>
                      <div>
                        <span className="text-[#A8A29E] block text-[9px]">CARRY</span>
                        <b>${hoveredTown.town.cost.monthlyTotal.toLocaleString()}</b>
                      </div>
                      <div>
                        <span className="text-[#A8A29E] block text-[9px]">KIDS</span>
                        <b>{hoveredTown.town.scores.family_raising.toFixed(0)}</b>
                      </div>
                    </div>
                    {hoveredTown.town.resolvedProfile && (
                      <p className="text-[10.5px] text-[#D6D3D1] leading-snug">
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
            <section className="bg-white border border-[#DDD8CE] rounded-[2px] flex flex-col">
              <div className="px-4 py-2.5 border-b border-[#EAE5DC] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-[17px] font-bold text-[#141413]">
                    Corridor Fit vs. Monthly Carry
                  </h2>
                  <p className="text-[11px] text-[#57534E]">
                    NJ (<span className="text-[#1E40AF] font-semibold">blue</span>) vs. PA (
                    <span className="text-[#0F766E] font-semibold">teal</span>) · dashed OLS baseline
                  </p>
                </div>
                <span className="font-mono text-[10.5px] bg-[#F2EFE8] border border-[#DDD8CE] px-2 py-0.5 rounded-[2px] text-[#57534E]">
                  N = {visibleTowns.length} towns
                </span>
              </div>

              <div className="w-full h-[380px] sm:h-[420px] px-2 pt-3 pb-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart margin={{ top: 14, right: 24, bottom: 22, left: 6 }}>
                    <CartesianGrid stroke="#ECE7DE" strokeDasharray="2 3" />
                    <XAxis
                      type="number"
                      dataKey="cost"
                      domain={[minC, maxC]}
                      tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`}
                      tick={{ fill: '#57534E', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                      stroke="#C9C3B8"
                      label={{
                        value: 'All-In Monthly Carry ($/mo)',
                        position: 'insideBottom',
                        offset: -12,
                        fill: '#57534E',
                        fontSize: 11,
                      }}
                    />
                    <YAxis
                      type="number"
                      dataKey="fit"
                      domain={[minF, maxF]}
                      tick={{ fill: '#57534E', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                      stroke="#C9C3B8"
                      label={{
                        value: 'Corridor Fit (Q + NYC Dist)',
                        angle: -90,
                        position: 'insideLeft',
                        offset: 12,
                        fill: '#57534E',
                        fontSize: 11,
                      }}
                    />
                    <ZAxis range={[55, 55]} />
                    <Line
                      data={olsLine}
                      type="monotone"
                      dataKey="ols"
                      stroke="#57534E"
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
                          <div className="bg-[#141413] text-[#F9F7F2] px-3 py-2 rounded-[2px] border border-[#2C2B29] text-[11px] num">
                            <div className="font-serif font-semibold text-[13.5px] mb-1">
                              #{t.rank} {t.name}, {t.state}
                            </div>
                            <div className="font-mono space-y-0.5">
                              <div>Fit: <b>{t.corridorFit.toFixed(1)}</b> · Quality: <b>{t.quality.toFixed(1)}</b></div>
                              <div>Carry: <b>${t.cost.monthlyTotal.toLocaleString()}/mo</b> · {t.dist_nyc_miles} mi</div>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Scatter
                      name="NJ"
                      data={njPts}
                      fill="#1E40AF"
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
                      fill="#0F766E"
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
        <section className="bg-white border border-[#DDD8CE] rounded-[2px] flex flex-col">
          <div className="px-4 py-2.5 border-b border-[#DDD8CE] flex flex-wrap items-center justify-between gap-2 bg-[#FCFBF8]">
            <div className="flex items-center gap-3">
              <h2 className="font-serif text-[16px] font-bold text-[#141413]">
                NJ &amp; PA Corridor Ranking ({visibleTowns.length} towns)
              </h2>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#78716C] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="njp-search-input"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter town, county, rail..."
                  className="pl-8 pr-3 py-1 text-[12px] bg-white border border-[#D4CEC2] focus:border-[#141413] rounded-[2px] outline-none w-52 sm:w-64"
                />
              </div>
            </div>
            <button
              id="btn-njp-toggle-pillars"
              type="button"
              onClick={() => setShowAllPillars((s) => !s)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-[2px] border cursor-pointer ${
                showAllPillars
                  ? 'bg-[#141413] text-[#F9F7F2] border-[#141413]'
                  : 'bg-white text-[#57534E] border-[#D4CEC2] hover:border-[#141413] hover:text-[#141413]'
              }`}
            >
              {showAllPillars ? 'Compact View' : 'Show All 11 Pillars'}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead className="bg-[#F2EFE8] border-b border-[#DDD8CE] sticky top-0 z-10">
                <tr>
                  <SortHeader colKey="rank" label="Rk" align="right" />
                  <SortHeader colKey="name" label="Town / State" align="left" />
                  <SortHeader colKey="dist" label="NYC Dist" align="right" />
                  <SortHeader colKey="fit" label="Fit" align="right" />
                  <SortHeader colKey="quality" label="Quality Q" align="right" />
                  <SortHeader colKey="cost" label="Carry / mo" align="right" />
                  <SortHeader colKey="family_raising" label="Yng Kids" align="right" />
                  <SortHeader colKey="streetscape" label="Street" align="right" />
                  <SortHeader colKey="beach_access" label="Beach" align="right" />
                  <th className="py-2 px-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.06em] text-[#57534E]">
                    Transit &amp; Qualitative Snapshot
                  </th>
                  {showAllPillars &&
                    ALL_PILLARS.map((pk) => (
                      <SortHeader key={pk} colKey={pk} label={PILLAR_LABELS[pk].short} align="right" />
                    ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5] num">
                {visibleTowns.map((t) => {
                  const isSel = t.city_id === selectedCityId || t.city_id === corridorDrawerTown?.city_id;
                  return (
                    <tr
                      key={t.city_id}
                      onClick={() => handleSelectTown(t)}
                      className={`cursor-pointer transition-colors ${
                        isSel ? 'bg-[#EFF6FF]' : 'hover:bg-[#F9F7F2]'
                      }`}
                    >
                      <td className="py-2 px-2 text-right font-mono text-[11.5px] font-semibold text-[#57534E]">
                        {t.rank}
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: t.state === 'NJ' ? '#1E40AF' : '#0F766E' }}
                          />
                          <span className="font-semibold text-[#141413]">
                            {t.name}, <span className="font-normal text-[#57534E]">{t.state}</span>
                          </span>
                          {t.in_top_200 && (
                            <span title="In Top 200 National Index">
                              <Star className="w-3 h-3 text-[#B45309] fill-[#F59E0B]/40" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-[#1E40AF]">
                        {t.dist_nyc_miles} mi
                      </td>
                      <td className="py-2 px-2 text-right font-mono font-bold text-[#141413]">
                        {t.corridorFit.toFixed(1)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-[#44403C]">
                        {t.quality.toFixed(1)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-[#141413]">
                        ${t.cost.monthlyTotal.toLocaleString()}
                      </td>
                      <td className="py-2 px-2 text-right font-mono font-semibold text-[#0F766E]">
                        {t.scores.family_raising.toFixed(0)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-[#44403C]">
                        {t.scores.streetscape.toFixed(0)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-[#44403C]">
                        {t.scores.beach_access.toFixed(0)}
                      </td>
                      <td className="py-2 px-2.5 max-w-[360px]">
                        <div className="text-[11px] font-medium text-[#141413] truncate">
                          {t.resolvedProfile?.tagline ?? t.resolvedProfile?.subRegion ?? ''}
                        </div>
                        <div className="text-[10px] text-[#78716C] truncate">
                          {t.resolvedProfile?.commuteLabel} · {t.resolvedProfile?.railLine}
                        </div>
                      </td>
                      {showAllPillars &&
                        ALL_PILLARS.map((pk) => (
                          <td key={pk} className="py-2 px-2 text-right font-mono text-[11px] text-[#57534E]">
                            {t.scores[pk].toFixed(0)}
                          </td>
                        ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Slide-Over Dossier Drawer for Corridor-Only Towns (Top 200 towns open main CityDrawer) */}
      {corridorDrawerTown && (
        <div
          role="dialog"
          aria-label={`${corridorDrawerTown.name}, ${corridorDrawerTown.state} Dossier`}
          className="fixed inset-0 z-50 flex justify-end bg-[#141413]/35"
          onClick={() => setCorridorDrawerTown(null)}
        >
          <div
            className="w-full max-w-[500px] bg-[#F9F7F2] h-full shadow-2xl border-l border-[#C2BCB0] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-white border-b border-[#DDD8CE] flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-[11px] font-semibold bg-[#1E40AF] text-white px-1.5 py-0.5 rounded-[2px] num">
                    CORRIDOR #{corridorDrawerTown.rank}
                  </span>
                  <span className="text-[10.5px] font-mono text-[#57534E]">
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
                      className="text-[10px] font-mono font-semibold text-[#B45309] hover:underline cursor-pointer"
                    >
                      Top-200 Dossier →
                    </button>
                  )}
                </div>
                <h2 className="font-serif text-[24px] font-bold text-[#141413] leading-tight">
                  {corridorDrawerTown.name}, {corridorDrawerTown.state}
                </h2>
                <p className="text-[11.5px] text-[#57534E] mt-0.5 inline-flex items-center gap-1.5">
                  <Train className="w-3.5 h-3.5 text-[#0F766E]" />
                  {corridorDrawerTown.dist_nyc_miles} mi to Midtown ·{' '}
                  {corridorDrawerTown.resolvedProfile?.commuteLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCorridorDrawerTown(null)}
                className="p-1.5 text-[#57534E] hover:text-[#141413] hover:bg-[#F2EFE8] rounded-[2px] cursor-pointer"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 border-b border-[#DDD8CE] bg-[#F2EFE8] divide-x divide-[#DDD8CE] num font-mono">
              <div className="px-3 py-2.5">
                <div className="text-[9.5px] uppercase text-[#57534E]">Corridor Fit</div>
                <div className="text-[18px] font-bold text-[#1E40AF]">
                  {corridorDrawerTown.corridorFit.toFixed(1)}
                </div>
              </div>
              <div className="px-3 py-2.5">
                <div className="text-[9.5px] uppercase text-[#57534E]">Quality Q</div>
                <div className="text-[18px] font-bold text-[#141413]">
                  {corridorDrawerTown.quality.toFixed(1)}
                </div>
              </div>
              <div className="px-3 py-2.5">
                <div className="text-[9.5px] uppercase text-[#57534E]">Carry / mo</div>
                <div className="text-[16px] font-bold text-[#141413]">
                  ${corridorDrawerTown.cost.monthlyTotal.toLocaleString()}
                </div>
              </div>
              <div className="px-3 py-2.5">
                <div className="text-[9.5px] uppercase text-[#57534E]">Young Kids</div>
                <div className="text-[18px] font-bold text-[#0F766E]">
                  {corridorDrawerTown.scores.family_raising.toFixed(0)}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {corridorDrawerTown.resolvedProfile && (
                <div className="bg-white border border-[#DDD8CE] rounded-[2px] p-4 space-y-2">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#57534E]">
                    Qualitative Deep-Dive
                  </div>
                  <p className="text-[13px] font-semibold text-[#141413]">
                    {corridorDrawerTown.resolvedProfile.tagline}
                  </p>
                  <p className="text-[12px] text-[#44403C] leading-relaxed">
                    {corridorDrawerTown.resolvedProfile.summary}
                  </p>
                  <p className="text-[11.5px] text-[#78716C] pt-1 border-t border-[#F0ECE3]">
                    <span className="font-semibold text-[#991B1B]">Tradeoff:</span>{' '}
                    {corridorDrawerTown.resolvedProfile.tradeoff}
                  </p>
                  <div className="text-[11px] font-mono text-[#57534E] pt-1">
                    Transit: {corridorDrawerTown.resolvedProfile.railLine}
                  </div>
                </div>
              )}

              <div className="bg-white border border-[#DDD8CE] rounded-[2px] p-4 space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#57534E] mb-2">
                  All 11 Pillar Scores (Cohort-Calibrated)
                </div>
                {ALL_PILLARS.map((pk) => {
                  const val = corridorDrawerTown.scores[pk];
                  return (
                    <div key={pk}>
                      <div className="flex justify-between text-[11.5px] mb-0.5">
                        <span className="font-medium text-[#141413]">{PILLAR_LABELS[pk].label}</span>
                        <span className="num font-mono font-semibold">{val.toFixed(1)}</span>
                      </div>
                      <div className="h-1.5 bg-[#EAE5DC] rounded-[1px] overflow-hidden">
                        <div
                          className="h-full bg-[#1E40AF]"
                          style={{ width: `${Math.min(100, Math.max(2, val))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {corridorDrawerTown.elo_matchups && corridorDrawerTown.elo_matchups.length > 0 && (
                <div className="bg-white border border-[#DDD8CE] rounded-[2px] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#57534E]">
                      Pairwise Elo Matchups (NJ &amp; PA Cohort)
                    </div>
                    <span className="font-mono text-[9.5px] uppercase text-[#78716C]">
                      Bradley-Terry Cohort
                    </span>
                  </div>
                  <div className="space-y-2">
                    {corridorDrawerTown.elo_matchups.map((m, idx) => (
                      <div
                        key={`${m.pillar}-${m.opponent_id}-${idx}`}
                        className="p-2.5 bg-[#F9F7F2] border border-[#E5E0D5] rounded-[2px]"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-mono text-[9.5px] font-bold px-1.5 py-0.5 rounded-[2px] ${
                                m.outcome === 'WIN'
                                  ? 'bg-[#DCFCE7] text-[#166534]'
                                  : m.outcome === 'LOSS'
                                    ? 'bg-[#FEE2E2] text-[#991B1B]'
                                    : 'bg-[#E7E5E4] text-[#44403C]'
                              }`}
                            >
                              {m.outcome}
                            </span>
                            <span className="text-[11px] font-semibold text-[#141413]">
                              vs. {m.opponent_name}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-[#57534E]">
                            {PILLAR_LABELS[m.pillar]?.short ?? m.pillar}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#44403C] leading-snug">{m.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white border border-[#DDD8CE] rounded-[2px] p-4 text-[12px] num space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#57534E] mb-1">
                  Monthly Carry Breakdown (${incomeTier / 1000}k HH · 6.5% 30yr)
                </div>
                <div className="flex justify-between">
                  <span>Mortgage (20% down on ${corridorDrawerTown.cost_inputs.median_home_value.toLocaleString()})</span>
                  <span className="font-mono font-semibold">${corridorDrawerTown.cost.monthlyMortgage.toLocaleString()}/mo</span>
                </div>
                <div className="flex justify-between">
                  <span>Property Tax ({(corridorDrawerTown.cost_inputs.property_tax_rate * 100).toFixed(2)}%)</span>
                  <span className="font-mono font-semibold">${corridorDrawerTown.cost.monthlyPropertyTax.toLocaleString()}/mo</span>
                </div>
                <div className="flex justify-between">
                  <span>State + Local Income Tax</span>
                  <span className="font-mono font-semibold">${corridorDrawerTown.cost.monthlyIncomeTax.toLocaleString()}/mo</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#EAE5DC] font-semibold">
                  <span>All-In Monthly Carry</span>
                  <span className="font-mono">${corridorDrawerTown.cost.monthlyTotal.toLocaleString()}/mo</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
