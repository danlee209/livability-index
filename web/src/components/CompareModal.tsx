import { useEffect } from 'react';
import { X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PILLAR_DEFINITIONS } from '../lib/definitions';
import {
  ALL_PILLARS,
  PILLAR_LABELS,
  type IncomeTier,
  type ScoredCity,
} from '../lib/scoring';
import { InfoTooltip } from './InfoTooltip';

interface CompareModalProps {
  cities: ScoredCity[];
  incomeTier: IncomeTier;
  onRemoveCity?: (cityId: string) => void;
  onClose: () => void;
}

const SERIES_COLORS = ['#38BDF8', '#34D399', '#F59E0B'];

const COST_SERIES = [
  { key: 'Mortgage', color: '#94A3B8' },
  { key: 'Property Tax', color: '#F59E0B' },
  { key: 'Income Tax', color: '#34D399' },
] as const;

export function CompareModal({ cities, incomeTier, onRemoveCity, onClose }: CompareModalProps) {
  useEffect(() => {
    if (cities.length < 2) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [cities.length, onClose]);

  if (cities.length < 2) return null;

  const radarData = ALL_PILLARS.map((pk) => {
    const row: Record<string, string | number> = {
      pillar: PILLAR_LABELS[pk].short,
      fullLabel: PILLAR_LABELS[pk].label,
    };
    cities.forEach((c, idx) => {
      row[`city_${idx}`] = c.scores[pk];
    });
    return row;
  });

  const costBarData = cities.map((c) => ({
    name: `${c.name}, ${c.state}`,
    Mortgage: c.cost.monthlyMortgage,
    'Property Tax': c.cost.monthlyPropertyTax,
    'Income Tax': c.cost.monthlyIncomeTax,
    total: c.cost.monthlyTotal,
  }));

  const bestQuality = Math.max(...cities.map((c) => c.quality));
  const lowestCost = Math.min(...cities.map((c) => c.cost.monthlyTotal));
  const bestAlpha = Math.max(...cities.map((c) => c.valueAlpha));

  return (
    <div
      id="compare-cities-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="animate-modal-in w-full max-w-[940px] max-h-[88vh] bg-[#0B0E11] border border-[#2A3444] rounded-[2px] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-[#12161C] border-b border-[#1E2530] flex items-center justify-between gap-3">
          <div>
            <h2
              id="compare-modal-title"
              className="font-serif text-[21px] font-semibold text-[#F8FAFC] tracking-[-0.015em]"
            >
              Head-to-Head Comparison
            </h2>
            <p className="text-[11.5px] text-[#8B98A9]">
              11-Pillar Radar Profile &amp; All-In Monthly Carry at ${(incomeTier / 1000).toFixed(0)}k household tier
            </p>
          </div>
          <button
            id="btn-close-compare"
            type="button"
            onClick={onClose}
            aria-label="Close comparison modal"
            className="p-1.5 text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#1C232D] rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-4">
          {/* Summary KPI Columns with City Photos */}
          <div
            className={`grid gap-3 ${
              cities.length === 3 ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'
            }`}
          >
            {cities.map((c, idx) => (
              <div
                key={c.city_id}
                className="bg-[#12161C] border border-[#222B37] rounded-[2px] overflow-hidden"
                style={{ borderTopWidth: '3px', borderTopColor: SERIES_COLORS[idx] }}
              >
                {c.photo?.url && (
                  <div className="w-full h-24 bg-[#181F29] overflow-hidden relative">
                    <img
                      src={c.photo.url}
                      alt={`${c.name}, ${c.state}`}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#12161C]/75 via-transparent to-transparent pointer-events-none" />
                  </div>
                )}
                <div className="p-3.5">
                  <div className="flex items-baseline justify-between gap-2 mb-1">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <h3 className="font-serif text-[17px] font-semibold text-[#F8FAFC] truncate">
                        {c.name}, {c.state}
                      </h3>
                      <span className="font-mono text-[11px] font-semibold text-[#8B98A9] num shrink-0">
                        #{c.rank}
                      </span>
                    </div>
                    {onRemoveCity && cities.length > 2 && (
                      <button
                        type="button"
                        onClick={() => onRemoveCity(c.city_id)}
                        aria-label={`Remove ${c.name} from comparison`}
                        className="p-0.5 text-[#64748B] hover:text-[#F1F5F9] cursor-pointer"
                        title="Remove from comparison"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#1E2530] num font-mono">
                    <div>
                      <div className="text-[9.5px] uppercase text-[#8B98A9]">Quality</div>
                      <div className="text-[15px] font-bold text-[#F8FAFC]">{c.quality.toFixed(1)}</div>
                    </div>
                    <div>
                      <div className="text-[9.5px] uppercase text-[#8B98A9]">Carry/mo</div>
                      <div className="text-[15px] font-bold text-[#F8FAFC]">
                        ${c.cost.monthlyTotal.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9.5px] uppercase text-[#8B98A9]">
                        Alpha <span className="normal-case">α</span>
                      </div>
                      <div
                        className={`text-[15px] font-bold ${
                          c.valueAlpha >= 0 ? 'text-[#34D399]' : 'text-[#FB7185]'
                        }`}
                      >
                        {c.valueAlpha >= 0 ? '+' : ''}
                        {c.valueAlpha.toFixed(1)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Radar + Stacked Cost Bar */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-4 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#8B98A9]">
                  11-Pillar Shape Overlay
                </h3>
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  {cities.map((c, idx) => (
                    <span key={c.city_id} className="inline-flex items-center gap-1.5 font-medium text-[#E2E8F0]">
                      <span
                        className="w-2.5 h-2.5 rounded-[1px] inline-block"
                        style={{ backgroundColor: SERIES_COLORS[idx] }}
                      />
                      {c.name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="h-[245px]">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData} outerRadius="73%">
                    <PolarGrid stroke="#252E3B" />
                    <PolarAngleAxis
                      dataKey="pillar"
                      tick={{ fill: '#CBD5E1', fontSize: 10.5, fontFamily: 'Inter, sans-serif' }}
                    />
                    <PolarRadiusAxis
                      angle={70}
                      domain={[0, 100]}
                      tickCount={5}
                      axisLine={false}
                      tick={{ fill: '#94A3B8', fontSize: 9, fontFamily: 'JetBrains Mono, monospace' }}
                    />
                    {cities.map((c, idx) => (
                      <Radar
                        key={c.city_id}
                        name={`${c.name}, ${c.state}`}
                        dataKey={`city_${idx}`}
                        stroke={SERIES_COLORS[idx]}
                        fill={SERIES_COLORS[idx]}
                        fillOpacity={0.16}
                        strokeWidth={2}
                        isAnimationActive={false}
                      />
                    ))}
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const row = payload[0]?.payload as { fullLabel?: string; pillar?: string };
                        return (
                          <div className="bg-[#090C10] text-[#F1F5F9] px-3 py-2 rounded-[2px] shadow-xl border border-[#334155] text-[11px] num">
                            <div className="font-semibold border-b border-[#1E2633] pb-1 mb-1">
                              {row.fullLabel ?? row.pillar}
                            </div>
                            <div className="space-y-0.5 font-mono">
                              {cities.map((c, idx) => {
                                const val = (payload.find((p) => p.dataKey === `city_${idx}`)?.value ?? 0) as number;
                                return (
                                  <div key={c.city_id} className="flex items-center justify-between gap-4">
                                    <span className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
                                      <span
                                        className="w-2 h-2 rounded-[1px]"
                                        style={{ backgroundColor: SERIES_COLORS[idx] }}
                                      />
                                      {c.name}
                                    </span>
                                    <span className="font-semibold text-[#F8FAFC]">{Number(val).toFixed(1)}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-4 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#8B98A9]">
                  Monthly Carry ($/mo)
                </h3>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#94A3B8]">
                  {COST_SERIES.map((s) => (
                    <span key={s.key} className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-[1px] inline-block"
                        style={{ backgroundColor: s.color }}
                      />
                      {s.key}
                    </span>
                  ))}
                </div>
              </div>

              <div className="h-[245px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={costBarData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                    <CartesianGrid stroke="#1E2633" strokeDasharray="2 3" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#CBD5E1', fontSize: 11 }}
                      stroke="#2A3444"
                    />
                    <YAxis
                      tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`}
                      tick={{ fill: '#8B98A9', fontSize: 10.5, fontFamily: 'JetBrains Mono, monospace' }}
                      stroke="#2A3444"
                    />
                    <Tooltip
                      cursor={{ fill: '#1C232D', fillOpacity: 0.65 }}
                      content={({ active, payload, label }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const row = payload[0]?.payload as {
                          Mortgage: number;
                          'Property Tax': number;
                          'Income Tax': number;
                          total: number;
                        };
                        return (
                          <div className="bg-[#090C10] text-[#F1F5F9] px-3 py-2 rounded-[2px] shadow-xl border border-[#334155] text-[11px] num">
                            <div className="font-serif font-semibold text-[14px] border-b border-[#1E2633] pb-1 mb-1.5">
                              {label}
                            </div>
                            <div className="space-y-0.5 font-mono">
                              {COST_SERIES.map((s) => (
                                <div key={s.key} className="flex items-center justify-between gap-4">
                                  <span className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
                                    <span
                                      className="w-2 h-2 rounded-[1px]"
                                      style={{ backgroundColor: s.color }}
                                    />
                                    {s.key}
                                  </span>
                                  <span>${row[s.key].toLocaleString('en-US')}/mo</span>
                                </div>
                              ))}
                              <div className="flex items-center justify-between gap-4 pt-1 mt-1 border-t border-[#1E2633] font-semibold text-[#F8FAFC]">
                                <span>Total Carry</span>
                                <span>${row.total.toLocaleString('en-US')}/mo</span>
                              </div>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="Mortgage" stackId="cost" fill="#94A3B8" isAnimationActive={false} />
                    <Bar dataKey="Property Tax" stackId="cost" fill="#F59E0B" isAnimationActive={false} />
                    <Bar dataKey="Income Tax" stackId="cost" fill="#34D399" isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Pillar-by-Pillar Comparison Matrix */}
          <div className="bg-[#12161C] border border-[#222B37] rounded-[2px] overflow-x-auto">
            <table className="w-full text-[12px] border-collapse num">
              <thead className="bg-[#161B22] border-b border-[#252E3B]">
                <tr>
                  <th className="py-2 px-3 text-left text-[10px] uppercase tracking-[0.06em] text-[#8B98A9]">
                    Pillar / Metric
                  </th>
                  {cities.map((c, idx) => (
                    <th
                      key={c.city_id}
                      className="py-2 px-3 text-right text-[11px] font-semibold"
                      style={{ color: SERIES_COLORS[idx] }}
                    >
                      {c.name}, {c.state}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A212C]">
                <tr className="bg-[#0F1318]">
                  <td className="py-1.5 px-3 font-semibold text-[#F1F5F9]">Composite Quality (Q)</td>
                  {cities.map((c) => (
                    <td
                      key={c.city_id}
                      className={`py-1.5 px-3 text-right font-mono ${
                        c.quality === bestQuality ? 'font-bold text-[#F8FAFC]' : 'text-[#8B98A9]'
                      }`}
                    >
                      {c.quality.toFixed(1)}
                    </td>
                  ))}
                </tr>
                <tr className="bg-[#0F1318]">
                  <td className="py-1.5 px-3 font-semibold text-[#F1F5F9]">All-In Monthly Carry (C)</td>
                  {cities.map((c) => (
                    <td
                      key={c.city_id}
                      className={`py-1.5 px-3 text-right font-mono ${
                        c.cost.monthlyTotal === lowestCost ? 'font-bold text-[#34D399]' : 'text-[#CBD5E1]'
                      }`}
                    >
                      ${c.cost.monthlyTotal.toLocaleString()}/mo
                    </td>
                  ))}
                </tr>
                <tr className="bg-[#0F1318] border-b border-[#252E3B]">
                  <td className="py-1.5 px-3 font-semibold text-[#F1F5F9]">Value Alpha (α)</td>
                  {cities.map((c) => (
                    <td
                      key={c.city_id}
                      className={`py-1.5 px-3 text-right font-mono ${
                        c.valueAlpha === bestAlpha
                          ? 'font-bold text-[#34D399]'
                          : c.valueAlpha >= 0
                            ? 'text-[#34D399]/80'
                            : 'text-[#FB7185]'
                      }`}
                    >
                      {c.valueAlpha >= 0 ? '+' : ''}
                      {c.valueAlpha.toFixed(1)}
                    </td>
                  ))}
                </tr>
                {ALL_PILLARS.map((pk) => {
                  const maxVal = Math.max(...cities.map((c) => c.scores[pk]));
                  const def = PILLAR_DEFINITIONS[pk];
                  return (
                    <tr key={pk}>
                      <td className="py-1.5 px-3 font-medium text-[#CBD5E1]">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="w-1.5 h-1.5 rounded-[1px]"
                            style={{
                              backgroundColor:
                                PILLAR_LABELS[pk].group === 'hard' ? '#38BDF8' : '#34D399',
                            }}
                          />
                          {PILLAR_LABELS[pk].label}
                          <InfoTooltip
                            title={def.title}
                            meta={`${def.defaultWeightPct}% default`}
                            body={def.oneLiner}
                            anchors={def.calibrationAnchors}
                          />
                        </span>
                      </td>
                      {cities.map((c) => {
                        const v = c.scores[pk];
                        const isBest = v === maxVal;
                        return (
                          <td
                            key={c.city_id}
                            className={`py-1.5 px-3 text-right font-mono ${
                              isBest ? 'font-bold text-[#F8FAFC] bg-[#171E28]' : 'text-[#8B98A9]'
                            }`}
                          >
                            {v.toFixed(1)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
                <tr>
                  <td className="py-1.5 px-3 font-medium text-[#CBD5E1]">Median Home Value</td>
                  {cities.map((c) => (
                    <td key={c.city_id} className="py-1.5 px-3 text-right font-mono text-[#E2E8F0]">
                      ${c.cost_inputs.median_home_value.toLocaleString()}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-medium text-[#CBD5E1]">Pleasant Outdoor Days/Yr</td>
                  {cities.map((c) => (
                    <td key={c.city_id} className="py-1.5 px-3 text-right font-mono text-[#E2E8F0]">
                      {c.metrics.pleasant_days_per_year.toFixed(0)}d
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
