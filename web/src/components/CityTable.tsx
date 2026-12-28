import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Columns3, Search } from 'lucide-react';
import { CORE_CONCEPTS, PILLAR_DEFINITIONS } from '../lib/definitions';
import {
  ALL_PILLARS,
  ARCHETYPE_META,
  PILLAR_LABELS,
  type PillarKey,
  type ScoredCity,
} from '../lib/scoring';
import { InfoTooltip } from './InfoTooltip';

type SortKey = 'rank' | 'name' | 'quality' | 'cost' | 'valueAlpha' | 'hardScore' | 'vibeScore' | PillarKey;

interface CityTableProps {
  cities: ScoredCity[];
  selectedCityId: string | null;
  compareIds: string[];
  onSelectCity: (city: ScoredCity) => void;
  onToggleCompare: (cityId: string) => void;
  onOpenCompare: () => void;
  onClearCompare: () => void;
}

export function CityTable({
  cities,
  selectedCityId,
  compareIds,
  onSelectCity,
  onToggleCompare,
  onOpenCompare,
  onClearCompare,
}: CityTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('rank');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [query, setQuery] = useState('');
  const [showAllPillars, setShowAllPillars] = useState(false);

  const compareSet = useMemo(() => new Set(compareIds), [compareIds]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'rank' || key === 'cost' || key === 'name' ? 'asc' : 'desc');
    }
  };

  const sortedCities = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? cities.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.state.toLowerCase().includes(q) ||
            c.anchor_metro.toLowerCase().includes(q)
        )
      : cities;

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
      } else if (sortKey === 'quality') {
        va = a.quality;
        vb = b.quality;
      } else if (sortKey === 'cost') {
        va = a.cost.monthlyTotal;
        vb = b.cost.monthlyTotal;
      } else if (sortKey === 'valueAlpha') {
        va = a.valueAlpha;
        vb = b.valueAlpha;
      } else if (sortKey === 'hardScore') {
        va = a.hardScore;
        vb = b.hardScore;
      } else if (sortKey === 'vibeScore') {
        va = a.vibeScore;
        vb = b.vibeScore;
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
  }, [cities, query, sortKey, sortDir]);

  const SortHeader = ({
    colKey,
    label,
    align = 'right',
    tooltip,
  }: {
    colKey: SortKey;
    label: string;
    align?: 'left' | 'right';
    tooltip?: {
      title: string;
      body: string;
      meta?: string;
      formula?: string;
      anchors?: { high: string; mid: string; low: string };
    };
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
        <span className={`inline-flex items-center gap-1 ${align === 'right' ? 'justify-end' : ''}`}>
          <span>{label}</span>
          {tooltip && (
            <InfoTooltip
              title={tooltip.title}
              meta={tooltip.meta}
              body={tooltip.body}
              formula={tooltip.formula}
              anchors={tooltip.anchors}
            />
          )}
          {active &&
            (sortDir === 'asc' ? (
              <ArrowUp className="w-2.5 h-2.5" />
            ) : (
              <ArrowDown className="w-2.5 h-2.5" />
            ))}
        </span>
      </th>
    );
  };

  return (
    <section
      id="ranked-city-table"
      aria-label="Ranked Livability Table"
      className="bg-white border border-[#DDD8CE] rounded-[2px] flex flex-col"
    >
      {/* Table Control Header */}
      <div className="px-4 py-2.5 border-b border-[#DDD8CE] flex flex-wrap items-center justify-between gap-2 bg-[#FCFBF8]">
        <div className="flex items-center gap-3">
          <h2 className="font-serif text-[16px] font-bold text-[#141413]">
            Ranked Universe
          </h2>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#78716C] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="search-cities-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter city, state, metro..."
              className="pl-8 pr-3 py-1 text-[12px] bg-white border border-[#D4CEC2] focus:border-[#141413] rounded-[2px] outline-none w-52 sm:w-64"
            />
          </div>
          <span className="num font-mono text-[11px] text-[#78716C] hidden sm:inline">
            {sortedCities.length} rows
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            id="btn-toggle-pillars"
            type="button"
            onClick={() => setShowAllPillars((s) => !s)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-[2px] border transition-colors cursor-pointer ${
              showAllPillars
                ? 'bg-[#141413] text-[#F9F7F2] border-[#141413]'
                : 'bg-white text-[#57534E] border-[#D4CEC2] hover:border-[#141413] hover:text-[#141413]'
            }`}
          >
            {showAllPillars ? 'Compact View' : 'Show All 10 Pillars'}
          </button>

          {compareIds.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                id="btn-open-compare"
                type="button"
                disabled={compareIds.length < 2}
                onClick={onOpenCompare}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-[2px] bg-[#1E40AF] text-white hover:bg-[#1E3A8A] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Columns3 className="w-3.5 h-3.5" />
                Compare ({compareIds.length}/3)
              </button>
              <button
                type="button"
                onClick={onClearCompare}
                className="px-2 py-1 text-[11px] text-[#57534E] hover:text-[#141413] cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Dense Quantitative Data Grid */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12px]">
          <thead className="bg-[#F2EFE8] border-b border-[#DDD8CE] sticky top-0 z-10">
            <tr>
              <th scope="col" className="py-2 pl-3 pr-1 w-8 text-center text-[10px] text-[#78716C]">
                Cmp
              </th>
              <SortHeader colKey="rank" label="Rk" align="right" />
              <SortHeader colKey="name" label="City / Suburb" align="left" />
              <SortHeader
                colKey="quality"
                label="Quality Q"
                align="right"
                tooltip={{
                  title: CORE_CONCEPTS.quality.term,
                  meta: '1–100',
                  body: CORE_CONCEPTS.quality.short,
                  formula: CORE_CONCEPTS.quality.formula,
                }}
              />
              <SortHeader
                colKey="cost"
                label="Carry / mo"
                align="right"
                tooltip={{
                  title: CORE_CONCEPTS.monthly_carry.term,
                  meta: '$/mo',
                  body: CORE_CONCEPTS.monthly_carry.short,
                }}
              />
              <SortHeader
                colKey="valueAlpha"
                label="Alpha"
                align="right"
                tooltip={{
                  title: CORE_CONCEPTS.value_alpha.term,
                  meta: 'OLS Residual',
                  body: CORE_CONCEPTS.value_alpha.detail,
                  formula: CORE_CONCEPTS.value_alpha.formula,
                }}
              />
              <th
                scope="col"
                className="py-2 px-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.06em] text-[#57534E] whitespace-nowrap"
              >
                <span className="inline-flex items-center gap-1">
                  Hard vs. Vibe
                  <InfoTooltip
                    title={CORE_CONCEPTS.hard_vs_vibe.term}
                    meta="Sub-Scores"
                    body={CORE_CONCEPTS.hard_vs_vibe.short}
                  />
                </span>
              </th>
              {showAllPillars &&
                ALL_PILLARS.map((pk) => {
                  const def = PILLAR_DEFINITIONS[pk];
                  return (
                    <SortHeader
                      key={pk}
                      colKey={pk}
                      label={PILLAR_LABELS[pk].short}
                      align="right"
                      tooltip={{
                        title: def.title,
                        meta: `${def.group === 'hard' ? 'Hard' : 'Vibe'} · ${def.defaultWeightPct}%`,
                        body: def.oneLiner,
                        anchors: def.calibrationAnchors,
                      }}
                    />
                  );
                })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFECE5] num">
            {sortedCities.map((city) => {
              const arch = ARCHETYPE_META[city.archetype];
              const isSelected = city.city_id === selectedCityId;
              const isCompared = compareSet.has(city.city_id);
              const compareDisabled = !isCompared && compareIds.length >= 3;

              return (
                <tr
                  key={city.city_id}
                  onClick={() => onSelectCity(city)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#EFF6FF]'
                      : isCompared
                        ? 'bg-[#FAF6ED]'
                        : 'hover:bg-[#F9F7F2]'
                  }`}
                >
                  <td
                    className="py-1.5 pl-3 pr-1 text-center"
                    onClick={(e) => {
                      e.stopPropagation();
                    }}
                  >
                    <input
                      id={`compare-${city.city_id}`}
                      type="checkbox"
                      checked={isCompared}
                      disabled={compareDisabled}
                      aria-label={`Select ${city.name}, ${city.state} for comparison`}
                      onChange={() => onToggleCompare(city.city_id)}
                      className="accent-[#1E40AF] cursor-pointer disabled:opacity-30"
                    />
                  </td>

                  <td className="py-1.5 px-2 text-right font-mono text-[11.5px] font-semibold text-[#57534E]">
                    {city.rank}
                  </td>

                  <td className="py-1.5 px-2 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      {city.photo?.thumb_url ? (
                        <img
                          src={city.photo.thumb_url}
                          alt={`${city.name}, ${city.state}`}
                          loading="lazy"
                          className="w-10 h-[26px] object-cover rounded-[2px] border border-[#DDD8CE] bg-[#EAE5DC] shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-[26px] rounded-[2px] border border-[#DDD8CE] bg-[#EAE5DC] shrink-0" />
                      )}
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: arch.color }}
                        title={arch.label}
                      />
                      <span className="font-semibold text-[#141413]">
                        {city.name}, <span className="font-normal text-[#57534E]">{city.state}</span>
                      </span>
                      {city.isPareto && (
                        <span className="text-[9px] font-mono uppercase font-semibold px-1 py-0.2 bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] rounded-[2px]">
                          Pareto
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="py-1.5 px-2 text-right font-mono font-bold text-[#141413]">
                    {city.quality.toFixed(1)}
                  </td>

                  <td className="py-1.5 px-2 text-right font-mono text-[#141413]">
                    ${city.cost.monthlyTotal.toLocaleString('en-US')}
                  </td>

                  <td
                    className={`py-1.5 px-2 text-right font-mono font-semibold ${
                      city.valueAlpha >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {city.valueAlpha >= 0 ? '+' : ''}
                    {city.valueAlpha.toFixed(1)}
                  </td>

                  {/* Compact Inline Sparkbars for Hard Data vs Vibe Sub-Scores */}
                  <td className="py-2 px-2.5 min-w-[165px]">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[9.5px] text-[#1E40AF] w-7 text-right">
                          {city.hardScore.toFixed(0)}
                        </span>
                        <div className="flex-1 h-1.5 bg-[#EAE5DC] rounded-[1px] overflow-hidden">
                          <div
                            className="h-full bg-[#1E40AF]"
                            style={{ width: `${Math.min(100, city.hardScore)}%` }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[9.5px] text-[#0F766E] w-7 text-right">
                          {city.vibeScore.toFixed(0)}
                        </span>
                        <div className="flex-1 h-1.5 bg-[#EAE5DC] rounded-[1px] overflow-hidden">
                          <div
                            className="h-full bg-[#0F766E]"
                            style={{ width: `${Math.min(100, city.vibeScore)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </td>

                  {showAllPillars &&
                    ALL_PILLARS.map((pk) => {
                      const val = city.scores[pk];
                      return (
                        <td
                          key={pk}
                          className={`py-2 px-2 text-right font-mono text-[11px] ${
                            val >= 85
                              ? 'text-[#141413] font-semibold'
                              : val < 45
                                ? 'text-[#991B1B]'
                                : 'text-[#57534E]'
                          }`}
                        >
                          {val.toFixed(0)}
                        </td>
                      );
                    })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
