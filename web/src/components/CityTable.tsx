import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronRight, Columns3, Search, Sparkles, X } from 'lucide-react';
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
  paretoOnly: boolean;
  onToggleParetoOnly: () => void;
  onSelectCity: (city: ScoredCity) => void;
  onHoverCity: (cityId: string | null) => void;
  onToggleCompare: (cityId: string) => void;
  onOpenCompare: () => void;
  onClearCompare: () => void;
}

interface SortHeaderProps {
  colKey: SortKey;
  label: string;
  align?: 'left' | 'right';
  title?: string;
  sortKey: SortKey;
  sortDir: 'asc' | 'desc';
  cellPx: string;
  onSort: (key: SortKey) => void;
  tooltip?: {
    title: string;
    body: string;
    meta?: string;
    formula?: string;
    anchors?: { high: string; mid: string; low: string };
  };
}

function SortHeader({
  colKey,
  label,
  align = 'right',
  title,
  sortKey,
  sortDir,
  cellPx,
  onSort,
  tooltip,
}: SortHeaderProps) {
  const active = sortKey === colKey;
  return (
    <th
      scope="col"
      title={title}
      onClick={() => onSort(colKey)}
      aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`py-2 ${cellPx} text-[10px] font-semibold uppercase tracking-[0.05em] cursor-pointer select-none whitespace-nowrap transition-colors ${
        align === 'right' ? 'text-right' : 'text-left'
      } ${active ? 'text-[#F8FAFC] bg-[#1E2633]' : 'text-[#8B98A9] hover:text-[#F1F5F9]'}`}
    >
      <span className={`inline-flex items-center gap-0.5 ${align === 'right' ? 'justify-end' : ''}`}>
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
            <ArrowUp className="w-2.5 h-2.5 shrink-0 text-[#38BDF8]" />
          ) : (
            <ArrowDown className="w-2.5 h-2.5 shrink-0 text-[#38BDF8]" />
          ))}
      </span>
    </th>
  );
}

export function CityTable({
  cities,
  selectedCityId,
  compareIds,
  paretoOnly,
  onToggleParetoOnly,
  onSelectCity,
  onHoverCity,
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
            c.anchor_metro.toLowerCase().includes(q) ||
            `${c.name.toLowerCase()}, ${c.state.toLowerCase()}`.includes(q)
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

  const cellPx = showAllPillars ? 'px-1.5' : 'px-2.5';

  return (
    <section
      id="ranked-city-table"
      aria-label="Ranked Livability Table"
      className="bg-[#12161C] border border-[#222B37] rounded-[2px] flex flex-col"
    >
      {/* Table Control Header */}
      <div className="px-4 py-2.5 border-b border-[#1E2530] flex flex-wrap items-center justify-between gap-2.5 bg-[#0F1318]">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-serif text-[17px] font-semibold text-[#F1F5F9] tracking-[-0.01em]">
            Ranked Universe
          </h2>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="search-cities-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter city, state, metro..."
              className="pl-8 pr-7 py-1 text-[12px] bg-[#0B0E11] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#252E3B] focus:border-[#38BDF8] rounded-[2px] outline-none w-48 sm:w-60 transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search filter"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[#64748B] hover:text-[#F1F5F9] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <span className="num font-mono text-[11px] text-[#8B98A9]">
            {sortedCities.length} {sortedCities.length === 1 ? 'city' : 'cities'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="btn-pareto-only"
            type="button"
            onClick={onToggleParetoOnly}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[2px] border transition-colors cursor-pointer ${
              paretoOnly
                ? 'bg-[#FB7185]/20 text-[#FDA4AF] border-[#FB7185]/60'
                : 'bg-[#161B22] text-[#94A3B8] border-[#252E3B] hover:border-[#FB7185]/60 hover:text-[#FDA4AF]'
            }`}
            title="Show only non-dominated Pareto Efficiency Frontier cities"
          >
            <Sparkles className="w-3 h-3" />
            Pareto Only
          </button>

          <button
            id="btn-toggle-pillars"
            type="button"
            onClick={() => setShowAllPillars((s) => !s)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-[2px] border transition-colors cursor-pointer ${
              showAllPillars
                ? 'bg-[#F1F5F9] text-[#0B0E11] border-[#F1F5F9] font-semibold'
                : 'bg-[#161B22] text-[#94A3B8] border-[#252E3B] hover:border-[#3D4B61] hover:text-[#F1F5F9]'
            }`}
          >
            {showAllPillars ? 'Compact View' : 'Show All 11 Pillars'}
          </button>

          {compareIds.length > 0 && (
            <div className="flex items-center gap-1.5 pl-1 border-l border-[#252E3B]">
              <button
                id="btn-open-compare"
                type="button"
                disabled={compareIds.length < 2}
                onClick={onOpenCompare}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-[2px] bg-[#38BDF8] text-[#0B0E11] hover:bg-[#7DD3FC] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Columns3 className="w-3.5 h-3.5" />
                Compare ({compareIds.length}/3)
              </button>
              <button
                type="button"
                onClick={onClearCompare}
                className="px-1.5 py-1 text-[11px] text-[#8B98A9] hover:text-[#F1F5F9] cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Dense Quantitative Data Grid */}
      <div className={showAllPillars ? 'overflow-x-auto xl:overflow-x-visible' : 'overflow-x-auto lg:overflow-x-visible'}>
        <table className={`w-full border-collapse ${showAllPillars ? 'text-[11.5px]' : 'text-[12px]'}`}>
          <thead
            className={`bg-[#161B22] border-b border-[#252E3B] ${
              showAllPillars ? 'xl:sticky xl:top-[var(--header-h,88px)] xl:z-20' : 'lg:sticky lg:top-[var(--header-h,88px)] lg:z-20'
            }`}
          >
            <tr>
              <th
                scope="col"
                className="py-2 pl-3 pr-1 w-8 text-center text-[10px] font-semibold uppercase tracking-[0.05em] text-[#8B98A9]"
                title="Select up to 3 cities for side-by-side comparison"
              >
                Cmp
              </th>
              <SortHeader colKey="rank" label="Rk" align="right" title="Global Composite Quality Rank" sortKey={sortKey} sortDir={sortDir} cellPx={cellPx} onSort={handleSort} />
              <SortHeader colKey="name" label="City / Suburb" align="left" sortKey={sortKey} sortDir={sortDir} cellPx={cellPx} onSort={handleSort} />
              <SortHeader
                colKey="quality"
                label={showAllPillars ? 'Q' : 'Quality Q'}
                align="right"
                sortKey={sortKey}
                sortDir={sortDir}
                cellPx={cellPx}
                onSort={handleSort}
                tooltip={
                  showAllPillars
                    ? undefined
                    : {
                        title: CORE_CONCEPTS.quality.term,
                        meta: '1–100',
                        body: CORE_CONCEPTS.quality.short,
                        formula: CORE_CONCEPTS.quality.formula,
                      }
                }
              />
              <SortHeader
                colKey="cost"
                label={showAllPillars ? 'Carry' : 'Carry / mo'}
                align="right"
                sortKey={sortKey}
                sortDir={sortDir}
                cellPx={cellPx}
                onSort={handleSort}
                tooltip={
                  showAllPillars
                    ? undefined
                    : {
                        title: CORE_CONCEPTS.monthly_carry.term,
                        meta: '$/mo',
                        body: CORE_CONCEPTS.monthly_carry.short,
                      }
                }
              />
              <SortHeader
                colKey="valueAlpha"
                label="Alpha"
                align="right"
                sortKey={sortKey}
                sortDir={sortDir}
                cellPx={cellPx}
                onSort={handleSort}
                tooltip={
                  showAllPillars
                    ? undefined
                    : {
                        title: CORE_CONCEPTS.value_alpha.term,
                        meta: 'OLS Residual',
                        body: CORE_CONCEPTS.value_alpha.detail,
                        formula: CORE_CONCEPTS.value_alpha.formula,
                      }
                }
              />
              <th
                scope="col"
                className={`py-2 ${cellPx} text-left text-[10px] font-semibold uppercase tracking-[0.05em] text-[#8B98A9] whitespace-nowrap`}
              >
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSort('hardScore')}
                    className={`inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      sortKey === 'hardScore' ? 'text-[#38BDF8] underline underline-offset-2' : 'hover:text-[#38BDF8]'
                    }`}
                    title="Sort by Hard Data sub-score"
                  >
                    <span className="w-1.5 h-1.5 rounded-[1px] bg-[#38BDF8] inline-block" />
                    {showAllPillars ? 'H' : 'Hard'}
                    {sortKey === 'hardScore' &&
                      (sortDir === 'asc' ? <ArrowUp className="w-2.5 h-2.5" /> : <ArrowDown className="w-2.5 h-2.5" />)}
                  </button>
                  <span className="text-[#364254]">/</span>
                  <button
                    type="button"
                    onClick={() => handleSort('vibeScore')}
                    className={`inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      sortKey === 'vibeScore' ? 'text-[#34D399] underline underline-offset-2' : 'hover:text-[#34D399]'
                    }`}
                    title="Sort by Structured Vibe sub-score"
                  >
                    <span className="w-1.5 h-1.5 rounded-[1px] bg-[#34D399] inline-block" />
                    {showAllPillars ? 'V' : 'Vibe'}
                    {sortKey === 'vibeScore' &&
                      (sortDir === 'asc' ? <ArrowUp className="w-2.5 h-2.5" /> : <ArrowDown className="w-2.5 h-2.5" />)}
                  </button>
                  {!showAllPillars && (
                    <InfoTooltip
                      title={CORE_CONCEPTS.hard_vs_vibe.term}
                      meta="Sub-Scores"
                      body={CORE_CONCEPTS.hard_vs_vibe.short}
                    />
                  )}
                </div>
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
                      title={`${def.title}: ${def.oneLiner}`}
                      sortKey={sortKey}
                      sortDir={sortDir}
                      cellPx={cellPx}
                      onSort={handleSort}
                    />
                  );
                })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1A212C] num">
            {sortedCities.length === 0 ? (
              <tr>
                <td colSpan={showAllPillars ? 16 : 7} className="py-10 px-4 text-center">
                  <p className="text-[13px] text-[#8B98A9]">
                    No cities match your current filters{query ? ` (“${query}”)` : ''}.
                  </p>
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="mt-2 px-3 py-1 text-[11px] font-medium bg-[#F1F5F9] text-[#0B0E11] rounded-[2px] cursor-pointer"
                    >
                      Clear search
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              sortedCities.map((city) => {
                const arch = ARCHETYPE_META[city.archetype];
                const isSelected = city.city_id === selectedCityId;
                const isCompared = compareSet.has(city.city_id);
                const compareDisabled = !isCompared && compareIds.length >= 3;

                return (
                  <tr
                    key={city.city_id}
                    onClick={() => onSelectCity(city)}
                    onMouseEnter={() => onHoverCity(city.city_id)}
                    onMouseLeave={() => onHoverCity(null)}
                    className={`group cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#38BDF8]/12'
                        : isCompared
                          ? 'bg-[#F59E0B]/10'
                          : 'hover:bg-[#19202B]'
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
                        className="accent-[#38BDF8] cursor-pointer disabled:opacity-25"
                      />
                    </td>

                    <td className={`py-1.5 ${cellPx} text-right font-mono text-[11px] font-semibold text-[#8B98A9]`}>
                      {city.rank}
                    </td>

                    <td className={`py-1.5 ${cellPx} whitespace-nowrap`}>
                      <div className="flex items-center gap-2">
                        {!showAllPillars &&
                          (city.photo?.thumb_url ? (
                            <img
                              src={city.photo.thumb_url}
                              alt={`${city.name}, ${city.state}`}
                              loading="lazy"
                              className="w-10 h-[26px] object-cover rounded-[2px] border border-[#252E3B] bg-[#181F29] shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-[26px] rounded-[2px] border border-[#252E3B] bg-[#181F29] shrink-0" />
                          ))}
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: arch.color }}
                          title={arch.label}
                        />
                        <span className="font-semibold text-[#F1F5F9]">
                          {city.name}, <span className="font-normal text-[#94A3B8]">{city.state}</span>
                        </span>
                        {!showAllPillars && (
                          <span className="hidden xl:inline text-[10.5px] text-[#7D8A9C] truncate max-w-[170px]">
                            · {city.anchor_metro}
                          </span>
                        )}
                        {city.isPareto && (
                          <span className="text-[8.5px] font-mono uppercase font-semibold px-1 py-0.2 bg-[#FB7185]/15 text-[#FDA4AF] border border-[#FB7185]/35 rounded-[2px]">
                            Pareto
                          </span>
                        )}
                        {!showAllPillars && (
                          <ChevronRight className="w-3 h-3 text-[#64748B] opacity-0 group-hover:opacity-100 transition-opacity ml-auto shrink-0" />
                        )}
                      </div>
                    </td>

                    <td className={`py-1.5 ${cellPx} text-right font-mono font-bold text-[#F8FAFC]`}>
                      {city.quality.toFixed(1)}
                    </td>

                    <td className={`py-1.5 ${cellPx} text-right font-mono text-[#CBD5E1]`}>
                      ${city.cost.monthlyTotal.toLocaleString('en-US')}
                    </td>

                    <td
                      className={`py-1.5 ${cellPx} text-right font-mono font-semibold ${
                        city.valueAlpha >= 0 ? 'text-[#34D399]' : 'text-[#FB7185]'
                      }`}
                    >
                      {city.valueAlpha >= 0 ? '+' : ''}
                      {city.valueAlpha.toFixed(1)}
                    </td>

                    <td className={`py-1.5 ${cellPx} ${showAllPillars ? 'w-[82px] min-w-[78px]' : 'min-w-[165px]'}`}>
                      <div className="space-y-1">
                        <div className="flex items-center gap-1">
                          {!showAllPillars && (
                            <span className="font-mono text-[8.5px] font-semibold text-[#38BDF8]/75 w-2.5">
                              H
                            </span>
                          )}
                          <span className="font-mono text-[9.5px] text-[#38BDF8] w-5 text-right">
                            {city.hardScore.toFixed(0)}
                          </span>
                          <div className="flex-1 h-1.5 bg-[#1F2733] rounded-[1px] overflow-hidden">
                            <div
                              className="h-full bg-[#38BDF8]"
                              style={{ width: `${Math.min(100, city.hardScore)}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {!showAllPillars && (
                            <span className="font-mono text-[8.5px] font-semibold text-[#34D399]/75 w-2.5">
                              V
                            </span>
                          )}
                          <span className="font-mono text-[9.5px] text-[#34D399] w-5 text-right">
                            {city.vibeScore.toFixed(0)}
                          </span>
                          <div className="flex-1 h-1.5 bg-[#1F2733] rounded-[1px] overflow-hidden">
                            <div
                              className="h-full bg-[#34D399]"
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
                            className={`py-1.5 px-1.5 text-right font-mono text-[11px] ${
                              val >= 85
                                ? 'text-[#F8FAFC] font-semibold'
                                : val < 45
                                  ? 'text-[#FB7185]'
                                  : 'text-[#8B98A9]'
                            }`}
                          >
                            {val.toFixed(0)}
                          </td>
                        );
                      })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
