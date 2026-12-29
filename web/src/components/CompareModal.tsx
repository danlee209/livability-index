import { X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
  onClose: () => void;
}

const SERIES_COLORS = ['#1E40AF', '#0F766E', '#C2410C'];

export function CompareModal({ cities, incomeTier, onClose }: CompareModalProps) {
  if (cities.length < 2) return null;

  const radarData = ALL_PILLARS.map((pk) => {
    const row: Record<string, string | number> = {
      pillar: PILLAR_LABELS[pk].short,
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
  }));

  return (
    <div
      id="compare-cities-modal"
      role="dialog"
      aria-label="Side-by-side city comparison"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/45 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[920px] max-h-[90vh] bg-[#F9F7F2] border border-[#C2BCB0] rounded-[2px] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-white border-b border-[#DDD8CE] flex items-center justify-between">
          <div>
            <h2 className="font-serif text-[20px] font-bold text-[#141413]">
              Head-to-Head Comparison
            </h2>
            <p className="text-[11.5px] text-[#57534E]">
              11-Pillar Radar Profile &amp; All-In Monthly Carry at ${(incomeTier / 1000).toFixed(0)}k household tier
            </p>
          </div>
          <button
            id="btn-close-compare"
            type="button"
            onClick={onClose}
            aria-label="Close comparison modal"
            className="p-1.5 text-[#57534E] hover:text-[#141413] hover:bg-[#F2EFE8] rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Summary KPI Columns with City Photos */}
          <div className={`grid gap-3 ${cities.length === 3 ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'}`}>
            {cities.map((c, idx) => (
              <div
                key={c.city_id}
                className="bg-white border border-[#DDD8CE] rounded-[2px] overflow-hidden"
                style={{ borderTopWidth: '3px', borderTopColor: SERIES_COLORS[idx] }}
              >
                {c.photo?.url && (
                  <div className="w-full h-24 bg-[#EAE5DC] overflow-hidden relative">
                    <img
                      src={c.photo.url}
                      alt={`${c.name}, ${c.state}`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="p-3.5">
                  <div className="flex items-baseline justify-between mb-1">
                    <h3 className="font-serif text-[16px] font-bold text-[#141413]">
                      {c.name}, {c.state}
                    </h3>
                    <span className="font-mono text-[11px] font-semibold text-[#57534E] num">
                      #{c.rank}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#F0ECE3] num font-mono">
                    <div>
                      <div className="text-[9.5px] uppercase text-[#78716C]">Quality</div>
                      <div className="text-[15px] font-bold">{c.quality.toFixed(1)}</div>
                    </div>
                    <div>
                      <div className="text-[9.5px] uppercase text-[#78716C]">Carry/mo</div>
                      <div className="text-[15px] font-bold">
                        ${c.cost.monthlyTotal.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9.5px] uppercase text-[#78716C]">Alpha</div>
                      <div
                        className={`text-[15px] font-bold ${
                          c.valueAlpha >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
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
            <div className="bg-white border border-[#DDD8CE] rounded-[2px] p-4">
              <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#57534E] mb-2">
                11-Pillar Shape Overlay
              </h3>
              <div className="h-[290px]">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="#E4DFD5" />
                    <PolarAngleAxis
                      dataKey="pillar"
                      tick={{ fill: '#141413', fontSize: 10.5, fontFamily: 'Inter, sans-serif' }}
                    />
                    <PolarRadiusAxis
                      angle={30}
                      domain={[0, 100]}
                      tick={{ fill: '#78716C', fontSize: 9 }}
                    />
                    {cities.map((c, idx) => (
                      <Radar
                        key={c.city_id}
                        name={`${c.name}, ${c.state}`}
                        dataKey={`city_${idx}`}
                        stroke={SERIES_COLORS[idx]}
                        fill={SERIES_COLORS[idx]}
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                    ))}
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Tooltip />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-[#DDD8CE] rounded-[2px] p-4">
              <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#57534E] mb-2">
                Monthly Carry Decomposition ($/mo)
              </h3>
              <div className="h-[290px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={costBarData} margin={{ top: 10, right: 16, left: 4, bottom: 10 }}>
                    <CartesianGrid stroke="#EFECE5" strokeDasharray="2 3" />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#141413', fontSize: 11 }}
                      stroke="#C9C3B8"
                    />
                    <YAxis
                      tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`}
                      tick={{ fill: '#57534E', fontSize: 10.5, fontFamily: 'JetBrains Mono' }}
                      stroke="#C9C3B8"
                    />
                    <Tooltip
                      formatter={(val) => `$${Number(val ?? 0).toLocaleString('en-US')}/mo`}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Mortgage" stackId="cost" fill="#141413" />
                    <Bar dataKey="Property Tax" stackId="cost" fill="#B45309" />
                    <Bar dataKey="Income Tax" stackId="cost" fill="#0F766E" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Pillar-by-Pillar Comparison Matrix */}
          <div className="bg-white border border-[#DDD8CE] rounded-[2px] overflow-x-auto">
            <table className="w-full text-[12px] border-collapse num">
              <thead className="bg-[#F2EFE8] border-b border-[#DDD8CE]">
                <tr>
                  <th className="py-2 px-3 text-left text-[10px] uppercase tracking-[0.06em] text-[#57534E]">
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
              <tbody className="divide-y divide-[#EFECE5]">
                {ALL_PILLARS.map((pk) => {
                  const maxVal = Math.max(...cities.map((c) => c.scores[pk]));
                  const def = PILLAR_DEFINITIONS[pk];
                  return (
                    <tr key={pk}>
                      <td className="py-1.5 px-3 font-medium text-[#141413]">
                        <span className="inline-flex items-center gap-1">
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
                              isBest ? 'font-bold text-[#141413] bg-[#FAF8F4]' : 'text-[#57534E]'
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
                  <td className="py-1.5 px-3 font-medium text-[#141413]">Median Home Value</td>
                  {cities.map((c) => (
                    <td key={c.city_id} className="py-1.5 px-3 text-right font-mono text-[#141413]">
                      ${c.cost_inputs.median_home_value.toLocaleString()}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-medium text-[#141413]">Pleasant Outdoor Days/Yr</td>
                  {cities.map((c) => (
                    <td key={c.city_id} className="py-1.5 px-3 text-right font-mono text-[#141413]">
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
