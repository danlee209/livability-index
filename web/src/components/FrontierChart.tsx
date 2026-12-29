import { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  ALL_ARCHETYPES,
  ARCHETYPE_META,
  PILLAR_LABELS,
  type Archetype,
  type IncomeTier,
  type OlsRegression,
  type ScoredCity,
} from '../lib/scoring';

interface FrontierChartProps {
  visibleCities: ScoredCity[];
  allCities: ScoredCity[];
  paretoFrontier: ScoredCity[];
  regression: OlsRegression;
  incomeTier: IncomeTier;
  selectedCityId: string | null;
  hoveredCityId: string | null;
  compareIds: string[];
  isFiltered: boolean;
  onSelectCity: (city: ScoredCity) => void;
}

interface ScatterPoint {
  city_id: string;
  name: string;
  state: string;
  archetype: Archetype;
  cost: number;
  quality: number;
  hardScore: number;
  vibeScore: number;
  rank: number;
  valueAlpha: number;
  isPareto: boolean;
  isVisible: boolean;
  topPillar: string;
  bottomPillar: string;
  raw: ScoredCity;
}

interface LabelPlacement {
  dx: number;
  dy: number;
  anchor: 'start' | 'middle' | 'end';
  leader: boolean;
}

interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

type CostScale = 'log' | 'linear';

const LOG_TICK_CANDIDATES = [1500, 2000, 3000, 4500, 7000, 10000, 15000, 22000, 30000];

const LABEL_OFFSETS: Array<{ dx: number; dy: number; anchor: 'start' | 'middle' | 'end'; leader: boolean }> = [
  { dx: -9, dy: -9, anchor: 'end', leader: false },
  { dx: 9, dy: -9, anchor: 'start', leader: false },
  { dx: 0, dy: -12, anchor: 'middle', leader: false },
  { dx: 10, dy: 3, anchor: 'start', leader: false },
  { dx: -10, dy: 3, anchor: 'end', leader: false },
  { dx: 9, dy: 15, anchor: 'start', leader: false },
  { dx: -9, dy: 15, anchor: 'end', leader: false },
  { dx: 0, dy: 17, anchor: 'middle', leader: false },
  { dx: -14, dy: -19, anchor: 'end', leader: true },
  { dx: 14, dy: -19, anchor: 'start', leader: true },
  { dx: 14, dy: 23, anchor: 'start', leader: true },
  { dx: -14, dy: 23, anchor: 'end', leader: true },
];

function boxesOverlap(a: Box, b: Box, pad = 2): boolean {
  return !(
    a.x2 + pad < b.x1 ||
    a.x1 - pad > b.x2 ||
    a.y2 + pad < b.y1 ||
    a.y1 - pad > b.y2
  );
}

function formatCurrency(v: number): string {
  return `$${v.toLocaleString('en-US')}`;
}

function formatAxisDollar(v: number): string {
  if (v >= 10000) return `$${Math.round(v / 1000)}k`;
  const k = v / 1000;
  return Number.isInteger(k) ? `$${k}k` : `$${k.toFixed(1)}k`;
}

export function FrontierChart({
  visibleCities,
  allCities,
  paretoFrontier,
  regression,
  incomeTier,
  selectedCityId,
  hoveredCityId,
  compareIds,
  isFiltered,
  onSelectCity,
}: FrontierChartProps) {
  const [showLabels, setShowLabels] = useState(true);
  const [costScale, setCostScale] = useState<CostScale>('log');
  const chartBoxRef = useRef<HTMLDivElement | null>(null);
  const [chartSize, setChartSize] = useState({ width: 920, height: 390 });

  useEffect(() => {
    const el = chartBoxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setChartSize({ width: rect.width, height: rect.height });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const visibleIdSet = useMemo(() => new Set(visibleCities.map((c) => c.city_id)), [visibleCities]);
  const compareSet = useMemo(() => new Set(compareIds), [compareIds]);

  const {
    minCost,
    maxCost,
    xTicks,
    minQ,
    maxQ,
    olsLinePoints,
    paretoLinePoints,
    ghostPoints,
    byArchetype,
  } = useMemo(() => {
    const costs = allCities.map((c) => c.cost.monthlyTotal);
    const qualities = allCities.map((c) => c.quality);
    const rawMinC = Math.min(...costs, 1800);
    const rawMaxC = Math.max(...costs, 12000);

    let minC: number;
    let maxC: number;
    let ticks: number[] | undefined;

    if (costScale === 'log') {
      minC = Math.max(1200, Math.floor((rawMinC * 0.88) / 100) * 100);
      maxC = Math.ceil((rawMaxC * 1.1) / 1000) * 1000;
      ticks = LOG_TICK_CANDIDATES.filter((t) => t >= minC && t <= maxC);
    } else {
      minC = Math.max(1000, Math.floor((rawMinC - 400) / 1000) * 1000);
      maxC = Math.ceil((rawMaxC + 800) / 1000) * 1000;
      ticks = undefined;
    }

    const rawMinQ = Math.min(...qualities);
    const rawMaxQ = Math.max(...qualities);
    const minQuality = Math.max(0, Math.floor((rawMinQ - 4) / 5) * 5);
    const maxQuality = Math.min(100, Math.ceil((rawMaxQ + 4) / 5) * 5);

    const olsPts: Array<{ cost: number; olsQ: number }> = [];
    const steps = 40;
    const logMin = Math.log(Math.max(rawMinC, 1));
    const logMax = Math.log(Math.max(rawMaxC, 1));
    for (let i = 0; i <= steps; i++) {
      const c = Math.exp(logMin + ((logMax - logMin) * i) / steps);
      const qHat = regression.intercept + regression.slope * Math.log(Math.max(c, 1));
      olsPts.push({ cost: Math.round(c), olsQ: Number(qHat.toFixed(2)) });
    }

    const pLine = paretoFrontier.map((c) => ({
      cost: c.cost.monthlyTotal,
      paretoQ: c.quality,
      name: c.name,
    }));

    const ghosts: ScatterPoint[] = [];
    const groups: Record<Archetype, ScatterPoint[]> = {
      major_metro_core: [],
      rail_suburb: [],
      mid_sized_city: [],
      lifestyle_uni: [],
    };

    for (const c of allCities) {
      const isVis = visibleIdSet.has(c.city_id);
      const pt: ScatterPoint = {
        city_id: c.city_id,
        name: c.name,
        state: c.state,
        archetype: c.archetype,
        cost: c.cost.monthlyTotal,
        quality: c.quality,
        hardScore: c.hardScore,
        vibeScore: c.vibeScore,
        rank: c.rank,
        valueAlpha: c.valueAlpha,
        isPareto: c.isPareto,
        isVisible: isVis,
        topPillar: PILLAR_LABELS[c.topPillar].label,
        bottomPillar: PILLAR_LABELS[c.bottomPillar].label,
        raw: c,
      };
      if (isVis) {
        groups[c.archetype].push(pt);
      } else {
        ghosts.push(pt);
      }
    }

    return {
      minCost: minC,
      maxCost: maxC,
      xTicks: ticks,
      minQ: minQuality,
      maxQ: maxQuality,
      olsLinePoints: olsPts,
      paretoLinePoints: pLine,
      ghostPoints: ghosts,
      byArchetype: groups,
    };
  }, [allCities, visibleIdSet, paretoFrontier, regression, costScale]);

  const labelPlacements = useMemo(() => {
    const map = new Map<string, LabelPlacement>();
    if (!showLabels && !selectedCityId && !hoveredCityId) return map;

    const plotLeft = 58;
    const plotRight = Math.max(plotLeft + 120, chartSize.width - 34);
    const plotTop = 18;
    const plotBottom = Math.max(plotTop + 100, chartSize.height - 48);
    const plotW = plotRight - plotLeft;
    const plotH = plotBottom - plotTop;

    const projectX = (cost: number) => {
      if (costScale === 'log') {
        const t =
          (Math.log(Math.max(cost, 1)) - Math.log(minCost)) /
          Math.max(Math.log(maxCost) - Math.log(minCost), 1e-6);
        return plotLeft + t * plotW;
      }
      const t = (cost - minCost) / Math.max(maxCost - minCost, 1);
      return plotLeft + t * plotW;
    };

    const projectY = (q: number) => {
      const t = (q - minQ) / Math.max(maxQ - minQ, 1);
      return plotBottom - t * plotH;
    };

    const candidates: Array<{ city: ScoredCity; priority: number; mandatory: boolean }> = [];
    for (const c of visibleCities) {
      const isHovered = c.city_id === hoveredCityId;
      const isSelected = c.city_id === selectedCityId;
      const isCompared = compareSet.has(c.city_id);
      if (isHovered) {
        candidates.push({ city: c, priority: 100, mandatory: true });
      } else if (isSelected) {
        candidates.push({ city: c, priority: 90, mandatory: true });
      } else if (isCompared) {
        candidates.push({ city: c, priority: 80, mandatory: true });
      } else if (showLabels && c.isPareto) {
        candidates.push({ city: c, priority: 50 + c.quality * 0.2, mandatory: false });
      } else if (showLabels && c.rank <= 2) {
        candidates.push({ city: c, priority: 40 - c.rank, mandatory: false });
      }
    }

    candidates.sort((a, b) => b.priority - a.priority);

    const dotBoxes: Array<{ id: string; box: Box }> = visibleCities.map((c) => {
      const px = projectX(c.cost.monthlyTotal);
      const py = projectY(c.quality);
      const rad = c.isPareto ? 8 : 4.5;
      return {
        id: c.city_id,
        box: { x1: px - rad, y1: py - rad, x2: px + rad, y2: py + rad },
      };
    });

    const placedBoxes: Box[] = [];
    const isNarrow = chartSize.width < 520;
    const charW = isNarrow ? 7.2 : 6.4;
    const labelPad = isNarrow ? 5 : 3;

    for (const item of candidates) {
      const px = projectX(item.city.cost.monthlyTotal);
      const py = projectY(item.city.quality);
      const labelW = item.city.name.length * charW + 8;
      const labelH = 13;

      let bestChoice: { placement: LabelPlacement; box: Box; score: number; labelOverlap: boolean } | null = null;

      for (let idx = 0; idx < LABEL_OFFSETS.length; idx++) {
        const opt = LABEL_OFFSETS[idx];
        const tx = px + opt.dx;
        const ty = py + opt.dy;
        const x1 = opt.anchor === 'start' ? tx : opt.anchor === 'end' ? tx - labelW : tx - labelW / 2;
        const x2 = x1 + labelW;
        const y1 = ty - labelH + 2;
        const y2 = ty + 2;
        const candBox: Box = { x1, y1, x2, y2 };

        let labelOverlap = false;
        let penalty = idx * 1.4 + (opt.leader ? 5 : 0);

        for (const pb of placedBoxes) {
          if (boxesOverlap(candBox, pb, labelPad)) {
            labelOverlap = true;
            penalty += 500;
          }
        }

        if (x1 < plotLeft + 2 || x2 > plotRight - 2 || y1 < plotTop + 2 || y2 > plotBottom - 4) {
          penalty += 220;
        }

        for (const db of dotBoxes) {
          if (db.id !== item.city.city_id && boxesOverlap(candBox, db.box, 1)) {
            penalty += 14;
          }
        }

        if (!bestChoice || penalty < bestChoice.score) {
          bestChoice = { placement: opt, box: candBox, score: penalty, labelOverlap };
        }
      }

      if (bestChoice && (!bestChoice.labelOverlap || item.mandatory)) {
        map.set(item.city.city_id, bestChoice.placement);
        placedBoxes.push(bestChoice.box);
      }
    }

    return map;
  }, [
    visibleCities,
    showLabels,
    selectedCityId,
    hoveredCityId,
    compareSet,
    chartSize,
    minCost,
    maxCost,
    minQ,
    maxQ,
    costScale,
  ]);

  const renderGhostDot = () => {
    return (props: unknown) => {
      const p = props as { cx?: number; cy?: number; payload?: ScatterPoint };
      if (p.cx == null || p.cy == null || !p.payload) return null;
      const d = p.payload;
      return (
        <g
          key={`ghost-${d.city_id}`}
          className="cursor-pointer"
          onClick={() => onSelectCity(d.raw)}
        >
          <circle
            cx={p.cx}
            cy={p.cy}
            r={3.2}
            fill="#475569"
            fillOpacity={0.28}
            stroke="#0B0E11"
            strokeWidth={0.75}
          />
        </g>
      );
    };
  };

  const renderDot = (archetype: Archetype) => {
    const color = ARCHETYPE_META[archetype].color;
    return (props: unknown) => {
      const p = props as { cx?: number; cy?: number; payload?: ScatterPoint };
      if (p.cx == null || p.cy == null || !p.payload) return null;
      const d = p.payload;
      const isSelected = d.city_id === selectedCityId;
      const isHovered = d.city_id === hoveredCityId;
      const isCompared = compareSet.has(d.city_id);
      const isActive = isSelected || isHovered;
      const r = isActive ? 7.2 : d.isPareto || isCompared ? 5.4 : 4.2;
      const placement = labelPlacements.get(d.city_id);

      return (
        <g
          key={d.city_id}
          className="cursor-pointer"
          data-city-id={d.city_id}
          onClick={() => onSelectCity(d.raw)}
        >
          <circle cx={p.cx} cy={p.cy} r={10} fill="transparent" />

          {isHovered && (
            <circle
              cx={p.cx}
              cy={p.cy}
              r={r + 6}
              fill={color}
              fillOpacity={0.18}
              stroke={color}
              strokeWidth={1.3}
            />
          )}

          {d.isPareto && (
            <circle
              cx={p.cx}
              cy={p.cy}
              r={r + 2.7}
              fill="none"
              stroke="#FB7185"
              strokeWidth={1.35}
              strokeOpacity={0.9}
            />
          )}

          {isCompared && (
            <circle
              cx={p.cx}
              cy={p.cy}
              r={r + 4.7}
              fill="none"
              stroke="#F1F5F9"
              strokeWidth={1.4}
              strokeDasharray="2 2"
            />
          )}

          <circle
            cx={p.cx}
            cy={p.cy}
            r={r}
            fill={color}
            fillOpacity={isActive || d.isPareto || isCompared ? 0.98 : 0.82}
            stroke={isActive ? '#F8FAFC' : '#0B0E11'}
            strokeWidth={isActive ? 2 : 1.1}
          />

          {placement && (
            <>
              {placement.leader && (
                <line
                  x1={p.cx}
                  y1={p.cy}
                  x2={p.cx + placement.dx * 0.72}
                  y2={p.cy + placement.dy * 0.72}
                  stroke={d.isPareto ? '#FB7185' : '#64748B'}
                  strokeWidth={0.85}
                  strokeOpacity={0.7}
                  style={{ pointerEvents: 'none' }}
                />
              )}
              <text
                x={p.cx + placement.dx}
                y={p.cy + placement.dy}
                textAnchor={placement.anchor}
                fontSize={isActive ? 11 : 10}
                fontWeight={isActive || d.isPareto ? 600 : 500}
                fill={isActive ? '#F8FAFC' : d.isPareto ? '#FDA4AF' : '#CBD5E1'}
                style={{
                  pointerEvents: 'none',
                  userSelect: 'none',
                  paintOrder: 'stroke',
                  stroke: '#12161C',
                  strokeWidth: 3.5,
                  strokeLinejoin: 'round',
                }}
              >
                {d.name}
              </text>
            </>
          )}
        </g>
      );
    };
  };

  return (
    <section
      id="frontier-chart-section"
      aria-label="Efficiency Frontier Scatter Plot"
      className="bg-[#12161C] border border-[#222B37] rounded-[2px] flex flex-col"
    >
      {/* Editorial Chart Header */}
      <div className="px-4 py-3 border-b border-[#1E2530] flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-[18px] font-semibold text-[#F1F5F9] tracking-[-0.015em]">
              Livability Efficiency Frontier
            </h2>
            <span className="num text-[10px] font-mono uppercase px-1.5 py-0.5 bg-[#181F29] border border-[#283242] text-[#94A3B8] rounded-[2px]">
              {isFiltered ? `${visibleCities.length} of ${allCities.length}` : `N = ${allCities.length}`} · ${(incomeTier / 1000).toFixed(0)}k tier
            </span>
          </div>
          <p className="text-[11.5px] text-[#8B98A9] mt-0.5">
            Composite Quality (<span className="font-mono text-[#CBD5E1]">Q</span>) vs. All-In Monthly Carry (
            <span className="font-mono text-[#CBD5E1]">C</span>). Click any dot to open its full dossier &amp; photos.
          </p>
        </div>

        {/* Scale Toggle + Live OLS Diagnostics + Labels Toggle */}
        <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
          <div
            role="group"
            aria-label="Cost axis scale"
            className="inline-flex border border-[#2A3444] rounded-[2px] overflow-hidden bg-[#0E1217]"
          >
            <button
              id="scale-log"
              type="button"
              onClick={() => setCostScale('log')}
              className={`px-2 py-0.5 text-[10.5px] font-mono transition-colors cursor-pointer ${
                costScale === 'log'
                  ? 'bg-[#F1F5F9] text-[#0B0E11] font-semibold'
                  : 'text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#1A212C]'
              }`}
              title="Logarithmic X-axis: spreads dense $2k–$10k cluster and straightens OLS ln(C) baseline"
            >
              Log X
            </button>
            <button
              id="scale-linear"
              type="button"
              onClick={() => setCostScale('linear')}
              className={`px-2 py-0.5 text-[10.5px] font-mono transition-colors cursor-pointer ${
                costScale === 'linear'
                  ? 'bg-[#F1F5F9] text-[#0B0E11] font-semibold'
                  : 'text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#1A212C]'
              }`}
              title="Linear dollar X-axis"
            >
              Linear X
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2.5 font-mono text-[10.5px] num bg-[#0E1217] border border-[#252E3B] px-2.5 py-0.5 rounded-[2px]">
            <span className="text-[#8B98A9]">
              OLS <span className="text-[#F1F5F9] font-semibold">R² = {regression.rSquared.toFixed(2)}</span>
            </span>
            <span className="text-[#2D3748]">|</span>
            <span className="text-[#FB7185] font-semibold">
              {paretoFrontier.length} Pareto
            </span>
          </div>

          <label className="inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer select-none">
            <input
              id="toggle-frontier-labels"
              type="checkbox"
              checked={showLabels}
              onChange={(e) => setShowLabels(e.target.checked)}
              className="accent-[#38BDF8] rounded-[2px] cursor-pointer"
            />
            Labels
          </label>
        </div>
      </div>

      {/* Legend Strip */}
      <div className="px-4 py-1.5 border-b border-[#1E2530] bg-[#0F1318] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {ALL_ARCHETYPES.map((arch) => (
            <span key={arch} className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: ARCHETYPE_META[arch].color }}
              />
              {ARCHETYPE_META[arch].label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 border-t-[1.5px] border-dashed border-[#94A3B8] inline-block" />
            OLS Baseline (<span className="font-mono text-[#CBD5E1]">α = 0</span>)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#FB7185] font-medium">
            <span className="w-5 border-t-2 border-[#FB7185] inline-block" />
            Pareto Frontier
          </span>
        </div>
        {isFiltered && (
          <span className="text-[10px] font-mono text-[#8B98A9]">
            Faded dots = rest of {allCities.length}-city universe
          </span>
        )}
      </div>

      {/* Main Chart Body */}
      <div ref={chartBoxRef} className="relative w-full h-[360px] sm:h-[405px] px-2 pt-3 pb-2">
        <div
          aria-hidden="true"
          className="pointer-events-none select-none hidden sm:block absolute left-[70px] top-[20px] z-10 text-[9.5px] font-mono uppercase tracking-[0.06em] text-[#34D399]/80 bg-[#12161C]/85 px-1.5 py-0.5 rounded-[2px]"
        >
          ↑ Positive <span className="normal-case">α</span> · Underpriced Quality
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none select-none hidden sm:block absolute right-[36px] bottom-[56px] z-10 text-[9.5px] font-mono uppercase tracking-[0.06em] text-[#FB7185]/80 bg-[#12161C]/85 px-1.5 py-0.5 rounded-[2px]"
        >
          ↓ Negative <span className="normal-case">α</span> · Cost Premium
        </div>

        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ top: 14, right: 26, bottom: 24, left: 6 }}>
            <CartesianGrid stroke="#1E2633" strokeDasharray="2 3" />
            <XAxis
              type="number"
              scale={costScale}
              dataKey="cost"
              name="Monthly Carry"
              domain={[minCost, maxCost]}
              ticks={xTicks}
              allowDataOverflow
              tickFormatter={formatAxisDollar}
              tick={{ fill: '#8B98A9', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
              stroke="#2A3444"
              label={{
                value: `All-In Monthly Carry ($/mo${costScale === 'log' ? ', log scale' : ''} — Mortgage + Property Tax + Income Tax)`,
                position: 'insideBottom',
                offset: -14,
                fill: '#8B98A9',
                fontSize: 11,
              }}
            />
            <YAxis
              type="number"
              dataKey="quality"
              name="Quality Score"
              domain={[minQ, maxQ]}
              tick={{ fill: '#8B98A9', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
              stroke="#2A3444"
              label={{
                value: 'Composite Quality (Q)',
                angle: -90,
                position: 'insideLeft',
                offset: 12,
                fill: '#8B98A9',
                fontSize: 11,
              }}
            />
            <ZAxis range={[60, 60]} />

            <Line
              data={olsLinePoints}
              type="monotone"
              dataKey="olsQ"
              stroke="#94A3B8"
              strokeWidth={1.5}
              strokeOpacity={0.75}
              strokeDasharray="5 4"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
              legendType="none"
            />

            <Line
              data={paretoLinePoints}
              type="linear"
              dataKey="paretoQ"
              stroke="#FB7185"
              strokeWidth={2}
              strokeOpacity={0.85}
              dot={false}
              activeDot={false}
              isAnimationActive={false}
              legendType="none"
            />

            <Tooltip
              cursor={{ stroke: '#475569', strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const scatterItem = payload.find(
                  (entry) => entry.payload && 'city_id' in (entry.payload as object)
                );
                if (!scatterItem) return null;
                const d = scatterItem.payload as ScatterPoint;
                const alphaPositive = d.valueAlpha >= 0;

                return (
                  <div className="bg-[#090C10] text-[#F1F5F9] rounded-[2px] shadow-2xl border border-[#334155] min-w-[238px] max-w-[264px] overflow-hidden">
                    {d.raw.photo?.thumb_url && (
                      <div className="w-full h-24 bg-[#161B22] overflow-hidden relative">
                        <img
                          src={d.raw.photo.thumb_url}
                          alt={`${d.name}, ${d.state}`}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#090C10]/90 via-transparent to-transparent" />
                        <div className="absolute bottom-1.5 left-3 right-3 flex items-baseline justify-between gap-2">
                          <div className="truncate">
                            <span className="font-mono text-[10px] text-[#CBD5E1] mr-1.5">
                              #{d.rank}
                            </span>
                            <span className="font-serif font-semibold text-[15px] text-white">
                              {d.name}, {d.state}
                            </span>
                          </div>
                          {d.isPareto && (
                            <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 bg-[#FB7185]/25 text-[#FDA4AF] border border-[#FB7185]/50 rounded-[2px] shrink-0">
                              Pareto
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="px-3 py-2.5">
                      {!d.raw.photo?.thumb_url && (
                        <div className="flex items-baseline justify-between gap-3 border-b border-[#1E2633] pb-1.5 mb-1.5">
                          <div>
                            <span className="font-mono text-[10px] text-[#8B98A9] mr-1.5">
                              #{d.rank}
                            </span>
                            <span className="font-serif font-semibold text-[15px] text-[#F8FAFC]">
                              {d.name}, {d.state}
                            </span>
                          </div>
                          {d.isPareto && (
                            <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 bg-[#FB7185]/20 text-[#FDA4AF] border border-[#FB7185]/40 rounded-[2px]">
                              Pareto
                            </span>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2 num font-mono text-[11px] mb-2">
                        <div>
                          <div className="text-[9.5px] uppercase text-[#8B98A9]">Quality Q</div>
                          <div className="font-semibold text-[13px] text-[#F8FAFC]">{d.quality.toFixed(1)}</div>
                        </div>
                        <div>
                          <div className="text-[9.5px] uppercase text-[#8B98A9]">Carry / mo</div>
                          <div className="font-semibold text-[13px] text-[#F8FAFC]">{formatCurrency(d.cost)}</div>
                        </div>
                        <div>
                          <div className="text-[9.5px] uppercase text-[#8B98A9]">
                            Alpha <span className="normal-case">α</span>
                          </div>
                          <div
                            className={`font-semibold text-[13px] ${
                              alphaPositive ? 'text-[#34D399]' : 'text-[#FB7185]'
                            }`}
                          >
                            {alphaPositive ? '+' : ''}
                            {d.valueAlpha.toFixed(1)}
                          </div>
                        </div>
                      </div>

                      <div className="text-[10.5px] space-y-0.5 text-[#CBD5E1] border-t border-[#1E2633] pt-1.5">
                        <div className="flex justify-between gap-2">
                          <span className="text-[#8B98A9]">Hard / Vibe:</span>
                          <span className="font-mono">
                            <span className="text-[#38BDF8]">{d.hardScore.toFixed(0)}</span>
                            <span className="text-[#475569]"> / </span>
                            <span className="text-[#34D399]">{d.vibeScore.toFixed(0)}</span>
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#8B98A9]">Top Pillar:</span>
                          <span className="font-medium text-[#F8FAFC]">{d.topPillar}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#8B98A9]">Lagging:</span>
                          <span className="font-medium text-[#FDA4AF]">{d.bottomPillar}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }}
            />

            {ghostPoints.length > 0 && (
              <Scatter
                name="Other Archetypes"
                data={ghostPoints}
                fill="#475569"
                shape={renderGhostDot()}
                isAnimationActive={false}
              />
            )}

            {ALL_ARCHETYPES.map((arch) => (
              <Scatter
                key={arch}
                name={ARCHETYPE_META[arch].label}
                data={byArchetype[arch]}
                fill={ARCHETYPE_META[arch].color}
                shape={renderDot(arch)}
                isAnimationActive={false}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
