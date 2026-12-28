import { useMemo, useState } from 'react';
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
  compareIds: string[];
  onSelectCity: (city: ScoredCity) => void;
}

interface ScatterPoint {
  city_id: string;
  name: string;
  state: string;
  archetype: Archetype;
  cost: number;
  quality: number;
  rank: number;
  valueAlpha: number;
  isPareto: boolean;
  topPillar: string;
  bottomPillar: string;
  raw: ScoredCity;
}

function formatCurrency(v: number): string {
  return `$${v.toLocaleString('en-US')}`;
}

export function FrontierChart({
  visibleCities,
  allCities,
  paretoFrontier,
  regression,
  incomeTier,
  selectedCityId,
  compareIds,
  onSelectCity,
}: FrontierChartProps) {
  const [showLabels, setShowLabels] = useState(true);

  const { minCost, maxCost, minQ, maxQ, olsLinePoints, paretoLinePoints, byArchetype } =
    useMemo(() => {
      const costs = allCities.map((c) => c.cost.monthlyTotal);
      const qualities = allCities.map((c) => c.quality);
      const rawMinC = Math.min(...costs, 2000);
      const rawMaxC = Math.max(...costs, 12000);
      const minC = Math.max(1000, Math.floor((rawMinC - 400) / 1000) * 1000);
      const maxC = Math.ceil((rawMaxC + 800) / 1000) * 1000;

      const rawMinQ = Math.min(...qualities, 45);
      const rawMaxQ = Math.max(...qualities, 90);
      const minQuality = Math.max(0, Math.floor((rawMinQ - 5) / 5) * 5);
      const maxQuality = Math.min(100, Math.ceil((rawMaxQ + 4) / 5) * 5);

      // Build smooth OLS curve Q_hat(C) = b0 + b1 * ln(C)
      const olsPts: Array<{ cost: number; olsQ: number }> = [];
      const steps = 32;
      for (let i = 0; i <= steps; i++) {
        const c = rawMinC + ((rawMaxC - rawMinC) * i) / steps;
        const qHat = regression.intercept + regression.slope * Math.log(Math.max(c, 1));
        olsPts.push({ cost: Math.round(c), olsQ: Number(qHat.toFixed(2)) });
      }

      const pLine = paretoFrontier.map((c) => ({
        cost: c.cost.monthlyTotal,
        paretoQ: c.quality,
        name: c.name,
      }));

      const groups: Record<Archetype, ScatterPoint[]> = {
        rail_suburb: [],
        mid_sized_city: [],
        lifestyle_uni: [],
      };
      for (const c of visibleCities) {
        groups[c.archetype].push({
          city_id: c.city_id,
          name: c.name,
          state: c.state,
          archetype: c.archetype,
          cost: c.cost.monthlyTotal,
          quality: c.quality,
          rank: c.rank,
          valueAlpha: c.valueAlpha,
          isPareto: c.isPareto,
          topPillar: PILLAR_LABELS[c.topPillar].label,
          bottomPillar: PILLAR_LABELS[c.bottomPillar].label,
          raw: c,
        });
      }

      return {
        minCost: minC,
        maxCost: maxC,
        minQ: minQuality,
        maxQ: maxQuality,
        olsLinePoints: olsPts,
        paretoLinePoints: pLine,
        byArchetype: groups,
      };
    }, [allCities, visibleCities, paretoFrontier, regression]);

  const compareSet = useMemo(() => new Set(compareIds), [compareIds]);
  const paretoIndexMap = useMemo(() => {
    const m = new Map<string, number>();
    paretoFrontier.forEach((c, idx) => m.set(c.city_id, idx));
    return m;
  }, [paretoFrontier]);

  const renderDot = (archetype: Archetype) => {
    const color = ARCHETYPE_META[archetype].color;
    return (props: unknown) => {
      const p = props as { cx?: number; cy?: number; payload?: ScatterPoint };
      if (p.cx == null || p.cy == null || !p.payload) return null;
      const d = p.payload;
      const isSelected = d.city_id === selectedCityId;
      const isCompared = compareSet.has(d.city_id);
      const r = isSelected ? 7.5 : d.isPareto || isCompared ? 6 : 4.6;
      const pIdx = paretoIndexMap.get(d.city_id);
      const labelDy = pIdx !== undefined ? (pIdx % 2 === 0 ? -10 : 15) : -8;

      return (
        <g
          key={d.city_id}
          className="cursor-pointer"
          data-city-id={d.city_id}
          onClick={() => onSelectCity(d.raw)}
        >
          {/* Generous invisible hit area */}
          <circle cx={p.cx} cy={p.cy} r={11} fill="transparent" />
          {d.isPareto && (
            <circle
              cx={p.cx}
              cy={p.cy}
              r={r + 3}
              fill="none"
              stroke="#991B1B"
              strokeWidth={1.4}
              strokeOpacity={0.85}
            />
          )}
          {isCompared && (
            <circle
              cx={p.cx}
              cy={p.cy}
              r={r + 4.5}
              fill="none"
              stroke="#141413"
              strokeWidth={1.5}
              strokeDasharray="2 2"
            />
          )}
          <circle
            cx={p.cx}
            cy={p.cy}
            r={r}
            fill={color}
            fillOpacity={isSelected || d.isPareto ? 0.96 : 0.78}
            stroke={isSelected ? '#141413' : '#F9F7F2'}
            strokeWidth={isSelected ? 2 : 1.1}
          />
          {showLabels && (d.isPareto || isSelected || d.rank <= 3) && (
            <text
              x={p.cx + 7}
              y={p.cy + labelDy}
              fontSize={10}
              fontWeight={d.isPareto ? 600 : 500}
              fill={d.isPareto ? '#7F1D1D' : '#141413'}
              style={{
                pointerEvents: 'none',
                userSelect: 'none',
                paintOrder: 'stroke',
                stroke: '#FFFFFF',
                strokeWidth: 3,
                strokeLinejoin: 'round',
              }}
            >
              {d.name}
            </text>
          )}
        </g>
      );
    };
  };

  return (
    <section
      id="frontier-chart-section"
      aria-label="Efficiency Frontier Scatter Plot"
      className="bg-white border border-[#DDD8CE] rounded-[2px] flex flex-col"
    >
      {/* Editorial Chart Header */}
      <div className="px-4 py-3 border-b border-[#EAE5DC] flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-serif text-[17px] font-bold text-[#141413] tracking-[-0.01em]">
              Livability Efficiency Frontier
            </h2>
            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 bg-[#F2EFE8] border border-[#DDD8CE] text-[#57534E] rounded-[2px]">
              N = {visibleCities.length} shown · ${(incomeTier / 1000).toFixed(0)}k tier
            </span>
          </div>
          <p className="text-[11.5px] text-[#57534E] mt-0.5">
            Composite Quality (<span className="font-mono">Q</span>) vs. All-In Monthly Carry (
            <span className="font-mono">C</span>). Click any dot to inspect its full dossier.
          </p>
        </div>

        {/* Live OLS Diagnostics + Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
          <div className="flex items-center gap-3 font-mono text-[10.5px] num bg-[#F9F7F2] border border-[#E4DFD5] px-2.5 py-1 rounded-[2px]">
            <span className="text-[#57534E]">
              OLS <span className="text-[#141413] font-semibold">R² = {regression.rSquared.toFixed(2)}</span>
            </span>
            <span className="text-[#D4CEC2]">|</span>
            <span className="text-[#991B1B] font-semibold">
              {paretoFrontier.length} Pareto Optimal
            </span>
          </div>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-[#57534E] cursor-pointer select-none">
            <input
              id="toggle-frontier-labels"
              type="checkbox"
              checked={showLabels}
              onChange={(e) => setShowLabels(e.target.checked)}
              className="accent-[#141413] rounded-[2px]"
            />
            Label frontier
          </label>
        </div>
      </div>

      {/* Legend Strip */}
      <div className="px-4 py-1.5 border-b border-[#F0ECE3] bg-[#FCFBF8] flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-[#57534E]">
        {(['rail_suburb', 'mid_sized_city', 'lifestyle_uni'] as Archetype[]).map((arch) => (
          <span key={arch} className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full inline-block"
              style={{ backgroundColor: ARCHETYPE_META[arch].color }}
            />
            {ARCHETYPE_META[arch].label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="w-5 border-t-[1.5px] border-dashed border-[#57534E] inline-block" />
          OLS Baseline (α = 0)
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#991B1B] font-medium">
          <span className="w-5 border-t-2 border-[#991B1B] inline-block" />
          Pareto Efficiency Frontier
        </span>
      </div>

      {/* Main Chart Body */}
      <div className="w-full h-[380px] sm:h-[420px] px-2 pt-3 pb-2">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ top: 14, right: 28, bottom: 22, left: 6 }}>
            <CartesianGrid stroke="#ECE7DE" strokeDasharray="2 3" />
            <XAxis
              type="number"
              dataKey="cost"
              name="Monthly Carry"
              domain={[minCost, maxCost]}
              tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`}
              tick={{ fill: '#57534E', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
              stroke="#C9C3B8"
              label={{
                value: 'All-In Monthly Carry ($/mo — Mortgage + Property Tax + Income Tax)',
                position: 'insideBottom',
                offset: -12,
                fill: '#57534E',
                fontSize: 11,
              }}
            />
            <YAxis
              type="number"
              dataKey="quality"
              name="Quality Score"
              domain={[minQ, maxQ]}
              tick={{ fill: '#57534E', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
              stroke="#C9C3B8"
              label={{
                value: 'Composite Quality (Q)',
                angle: -90,
                position: 'insideLeft',
                offset: 12,
                fill: '#57534E',
                fontSize: 11,
              }}
            />
            <ZAxis range={[60, 60]} />

            {/* OLS Regression Baseline (Value Alpha = 0) */}
            <Line
              data={olsLinePoints}
              type="monotone"
              dataKey="olsQ"
              stroke="#57534E"
              strokeWidth={1.5}
              strokeDasharray="5 4"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
              legendType="none"
            />

            {/* Pareto Efficiency Frontier Hull */}
            <Line
              data={paretoLinePoints}
              type="linear"
              dataKey="paretoQ"
              stroke="#991B1B"
              strokeWidth={2}
              strokeOpacity={0.78}
              dot={false}
              activeDot={false}
              isAnimationActive={false}
              legendType="none"
            />

            <Tooltip
              cursor={{ stroke: '#9E988C', strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const scatterItem = payload.find(
                  (entry) => entry.payload && 'city_id' in (entry.payload as object)
                );
                if (!scatterItem) return null;
                const d = scatterItem.payload as ScatterPoint;
                const alphaPositive = d.valueAlpha >= 0;

                return (
                  <div className="bg-[#141413] text-[#F9F7F2] rounded-[2px] shadow-lg border border-[#2C2B29] min-w-[232px] max-w-[260px] overflow-hidden">
                    {d.raw.photo?.thumb_url && (
                      <div className="w-full h-24 bg-[#222120] overflow-hidden relative">
                        <img
                          src={d.raw.photo.thumb_url}
                          alt={`${d.name}, ${d.state}`}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#141413]/85 via-transparent to-transparent" />
                        <div className="absolute bottom-1.5 left-3 right-3 flex items-baseline justify-between gap-2">
                          <div className="truncate">
                            <span className="font-mono text-[10px] text-[#D6D3D1] mr-1.5">
                              #{d.rank}
                            </span>
                            <span className="font-serif font-semibold text-[14px] text-white">
                              {d.name}, {d.state}
                            </span>
                          </div>
                          {d.isPareto && (
                            <span className="text-[9px] font-mono uppercase px-1 py-0.5 bg-[#991B1B] text-white rounded-[2px] shrink-0">
                              Pareto
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="px-3 py-2.5">
                      {!d.raw.photo?.thumb_url && (
                        <div className="flex items-baseline justify-between gap-3 border-b border-[#2F2E2C] pb-1.5 mb-1.5">
                          <div>
                            <span className="font-mono text-[10px] text-[#A8A29E] mr-1.5">
                              #{d.rank}
                            </span>
                            <span className="font-serif font-semibold text-[14px]">
                              {d.name}, {d.state}
                            </span>
                          </div>
                          {d.isPareto && (
                            <span className="text-[9px] font-mono uppercase px-1 py-0.5 bg-[#991B1B] text-white rounded-[2px]">
                              Pareto
                            </span>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2 num font-mono text-[11px] mb-2">
                        <div>
                          <div className="text-[9.5px] uppercase text-[#A8A29E]">Quality Q</div>
                          <div className="font-semibold text-[13px]">{d.quality.toFixed(1)}</div>
                        </div>
                        <div>
                          <div className="text-[9.5px] uppercase text-[#A8A29E]">Carry / mo</div>
                          <div className="font-semibold text-[13px]">{formatCurrency(d.cost)}</div>
                        </div>
                        <div>
                          <div className="text-[9.5px] uppercase text-[#A8A29E]">Alpha α</div>
                          <div
                            className={`font-semibold text-[13px] ${
                              alphaPositive ? 'text-[#4ADE80]' : 'text-[#F87171]'
                            }`}
                          >
                            {alphaPositive ? '+' : ''}
                            {d.valueAlpha.toFixed(1)}
                          </div>
                        </div>
                      </div>

                      <div className="text-[10.5px] space-y-0.5 text-[#D6D3D1] border-t border-[#2F2E2C] pt-1.5">
                        <div className="flex justify-between gap-2">
                          <span className="text-[#A8A29E]">Top Pillar:</span>
                          <span className="font-medium text-white">{d.topPillar}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#A8A29E]">Lagging:</span>
                          <span className="font-medium text-[#FCA5A5]">{d.bottomPillar}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }}
            />

            <Scatter
              name="Rail Suburbs"
              data={byArchetype.rail_suburb}
              fill={ARCHETYPE_META.rail_suburb.color}
              shape={renderDot('rail_suburb')}
              isAnimationActive={false}
            />
            <Scatter
              name="Mid-Sized Cities"
              data={byArchetype.mid_sized_city}
              fill={ARCHETYPE_META.mid_sized_city.color}
              shape={renderDot('mid_sized_city')}
              isAnimationActive={false}
            />
            <Scatter
              name="Lifestyle / Uni"
              data={byArchetype.lifestyle_uni}
              fill={ARCHETYPE_META.lifestyle_uni.color}
              shape={renderDot('lifestyle_uni')}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
