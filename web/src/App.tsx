import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowUpRight, BookOpen, LayoutGrid, Map as MapIcon, ScatterChart, Train } from 'lucide-react';
import { CityDrawer } from './components/CityDrawer';
import { CityTable } from './components/CityTable';
import { CompareModal } from './components/CompareModal';
import { FieldGuideModal } from './components/FieldGuideModal';
import { FrontierChart } from './components/FrontierChart';
import { InfoTooltip } from './components/InfoTooltip';
import { NjPaCorridorView } from './components/NjPaCorridorView';
import { USMap } from './components/USMap';
import { WeightSliders } from './components/WeightSliders';
import { CORE_CONCEPTS } from './lib/definitions';
import {
  ALL_ARCHETYPES,
  ARCHETYPE_META,
  DEFAULT_SLIDERS,
  WEIGHT_PRESETS,
  evaluateUniverse,
  type Archetype,
  type CitiesDataset,
  type IncomeTier,
  type PillarKey,
  type ScoredCity,
  type WeightSliders as WeightSlidersType,
} from './lib/scoring';

type ArchetypeFilter = 'all' | Archetype;
type VizView = 'both' | 'frontier' | 'map';
type SectionMode = 'national' | 'njpa';

const INCOME_TIERS: IncomeTier[] = [150000, 300000, 500000];

export function App() {
  const [dataset, setDataset] = useState<CitiesDataset | null>(
    () => (window as unknown as { __CITIES_DATA__?: CitiesDataset }).__CITIES_DATA__ ?? null
  );
  const [error, setError] = useState<string | null>(null);

  const [sectionMode, setSectionMode] = useState<SectionMode>('national');
  const [archetypeFilter, setArchetypeFilter] = useState<ArchetypeFilter>('all');
  const [paretoOnly, setParetoOnly] = useState<boolean>(false);
  const [incomeTier, setIncomeTier] = useState<IncomeTier>(300000);
  const [mortgageRate, setMortgageRate] = useState<number>(0.065);
  const [sliders, setSliders] = useState<WeightSlidersType>({ ...DEFAULT_SLIDERS });
  const [activePresetId, setActivePresetId] = useState<string>('balanced');
  const [vizView, setVizView] = useState<VizView>('both');

  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);
  const [hoveredCityId, setHoveredCityId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState<boolean>(false);
  const [fieldGuideOpen, setFieldGuideOpen] = useState<boolean>(false);

  const headerRef = useRef<HTMLElement | null>(null);
  const [headerHeight, setHeaderHeight] = useState<number>(88);

  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      if (h > 0) setHeaderHeight(h);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [dataset]);

  useEffect(() => {
    if (dataset) return;
    let mounted = true;
    fetch('/data/cities.json')
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load cities.json (${res.status})`);
        return res.json();
      })
      .then((data: CitiesDataset) => {
        if (mounted) setDataset(data);
      })
      .catch((err: unknown) => {
        if (mounted) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      mounted = false;
    };
  }, [dataset]);

  const evaluation = useMemo(() => {
    if (!dataset) return null;
    return evaluateUniverse(dataset.cities, sliders, incomeTier, mortgageRate);
  }, [dataset, sliders, incomeTier, mortgageRate]);

  const visibleCities = useMemo(() => {
    if (!evaluation) return [];
    return evaluation.cities.filter((c) => {
      if (archetypeFilter !== 'all' && c.archetype !== archetypeFilter) return false;
      if (paretoOnly && !c.isPareto) return false;
      return true;
    });
  }, [evaluation, archetypeFilter, paretoOnly]);

  const selectedCity: ScoredCity | null = useMemo(() => {
    if (!evaluation || !selectedCityId) return null;
    return evaluation.cities.find((c) => c.city_id === selectedCityId) ?? null;
  }, [evaluation, selectedCityId]);

  const comparedCities: ScoredCity[] = useMemo(() => {
    if (!evaluation) return [];
    return compareIds
      .map((id) => evaluation.cities.find((c) => c.city_id === id))
      .filter((c): c is ScoredCity => Boolean(c));
  }, [evaluation, compareIds]);

  const activePreset = useMemo(
    () => WEIGHT_PRESETS.find((p) => p.id === activePresetId),
    [activePresetId]
  );

  const handleSliderChange = (pillar: PillarKey, value: number) => {
    setActivePresetId('custom');
    setSliders((prev) => ({ ...prev, [pillar]: value }));
  };

  const handleApplyPreset = (presetId: string) => {
    const found = WEIGHT_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(found.id);
    setSliders({ ...found.sliders });
  };

  const handleReset = () => {
    setActivePresetId('balanced');
    setSliders({ ...DEFAULT_SLIDERS });
    setMortgageRate(0.065);
  };

  const handleToggleCompare = (cityId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(cityId)) return prev.filter((id) => id !== cityId);
      if (prev.length >= 3) return prev;
      return [...prev, cityId];
    });
  };

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#0B0E11] text-[#F1F5F9]">
        <div className="bg-[#12161C] border border-[#2A3444] p-6 max-w-md rounded-[2px]">
          <h1 className="font-serif text-xl font-semibold mb-2">Dataset Load Error</h1>
          <p className="text-sm text-[#8B98A9] font-mono">{error}</p>
        </div>
      </div>
    );
  }

  if (!dataset || !evaluation) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0E11] text-[#8B98A9] font-mono text-xs">
        Loading livability universe...
      </div>
    );
  }

  const topRanked = visibleCities[0];
  const topAlpha = [...visibleCities].sort((a, b) => b.valueAlpha - a.valueAlpha)[0];
  const medianCarry = visibleCities.length
    ? [...visibleCities].sort((a, b) => a.cost.monthlyTotal - b.cost.monthlyTotal)[
        Math.floor(visibleCities.length / 2)
      ].cost.monthlyTotal
    : 0;
  const isFiltered = archetypeFilter !== 'all' || paretoOnly;
  const vibeSourceLabel =
    dataset.metadata.vibe_mode === 'elo_full_tournament'
      ? 'Live Bradley-Terry Elo Tournament'
      : 'Calibrated Anchors (Pre-Elo)';

  return (
    <div
      className="min-h-screen flex flex-col bg-[#0B0E11] text-[#F1F5F9]"
      style={{ '--header-h': `${headerHeight}px` } as CSSProperties}
    >
      {/* Editorial Top Masthead & Controls (sticky on desktop only so mobile preserves viewport) */}
      <header
        ref={headerRef}
        className="bg-[#12161C] border-b border-[#222B37] lg:sticky lg:top-0 z-30"
      >
        {/* Row 1: Title + Field Guide + Income Tier Toggle */}
        <div className="px-4 lg:px-5 py-2 border-b border-[#1E2530] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-baseline gap-3 min-w-0">
            <h1 className="font-serif text-[21px] sm:text-[23px] font-semibold tracking-[-0.02em] text-[#F8FAFC] leading-none">
              Top {evaluation.cities.length} U.S. Livability Index
            </h1>
            <span className="hidden md:inline-block text-[11px] text-[#8B98A9] border-l border-[#252E3B] pl-3">
              Geometric Quality · OLS Value Alpha · Pareto Frontier
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Section Switcher: National Index vs NJ & PA Corridor Deep-Dive */}
            <div
              role="group"
              aria-label="App section"
              className="inline-flex border border-[#2A3444] rounded-[2px] overflow-hidden bg-[#0B0E11]"
            >
              <button
                id="tab-national-index"
                type="button"
                onClick={() => setSectionMode('national')}
                className={`px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  sectionMode === 'national'
                    ? 'bg-[#F1F5F9] text-[#0B0E11] font-semibold'
                    : 'text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#181F29]'
                }`}
              >
                Top {evaluation.cities.length} Index
              </button>
              <button
                id="tab-njpa-corridor"
                type="button"
                onClick={() => setSectionMode('njpa')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer border-l border-[#2A3444] ${
                  sectionMode === 'njpa'
                    ? 'bg-[#38BDF8] text-[#0B0E11] font-semibold'
                    : 'text-[#38BDF8] hover:bg-[#181F29]'
                }`}
              >
                <Train className="w-3 h-3" />
                NJ &amp; PA Corridor
              </button>
            </div>
            <button
              id="btn-open-field-guide"
              type="button"
              onClick={() => setFieldGuideOpen(true)}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 bg-[#161B22] hover:bg-[#1E2633] border border-[#252E3B] text-[#CBD5E1] hover:text-[#F8FAFC] rounded-[2px] transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#38BDF8]" />
              Field Guide
            </button>

            {/* Household Income Toggle */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#8B98A9]">
                HH Income
              </span>
              <div
                role="group"
                aria-label="Household income tier"
                className="inline-flex border border-[#2A3444] rounded-[2px] overflow-hidden bg-[#0B0E11]"
              >
                {INCOME_TIERS.map((tier) => {
                  const active = tier === incomeTier;
                  return (
                    <button
                      key={tier}
                      id={`income-${tier}`}
                      type="button"
                      onClick={() => setIncomeTier(tier)}
                      className={`num font-mono text-[11px] px-2.5 py-1 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#F1F5F9] text-[#0B0E11] font-semibold'
                          : 'text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#181F29]'
                      }`}
                    >
                      ${tier / 1000}k
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Row 2: Archetype Filter Pills + Weight Presets (National Index mode only) */}
        {sectionMode === 'national' && (
        <div className="px-4 lg:px-5 py-1.5 bg-[#0F1318] flex flex-wrap items-center justify-between gap-2">
          {/* Archetype Filters */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Archetype filter">
            <button
              id="filter-all"
              type="button"
              onClick={() => setArchetypeFilter('all')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-[2px] border transition-colors cursor-pointer ${
                archetypeFilter === 'all'
                  ? 'bg-[#F1F5F9] text-[#0B0E11] border-[#F1F5F9] font-semibold'
                  : 'bg-[#161B22] text-[#94A3B8] border-[#252E3B] hover:border-[#3D4B61] hover:text-[#F1F5F9]'
              }`}
            >
              All ({evaluation.cities.length})
            </button>
            {ALL_ARCHETYPES.map((arch) => {
              const active = archetypeFilter === arch;
              const count = evaluation.cities.filter((c) => c.archetype === arch).length;
              return (
                <button
                  key={arch}
                  id={`filter-${arch}`}
                  type="button"
                  onClick={() => setArchetypeFilter(arch)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[2px] border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F1F5F9] text-[#0B0E11] border-[#F1F5F9] font-semibold'
                      : 'bg-[#161B22] text-[#94A3B8] border-[#252E3B] hover:border-[#3D4B61] hover:text-[#F1F5F9]'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: ARCHETYPE_META[arch].color }}
                  />
                  {ARCHETYPE_META[arch].label} ({count})
                </button>
              );
            })}
          </div>

          {/* Weight Presets */}
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#64748B] mr-1">
              Presets:
            </span>
            {WEIGHT_PRESETS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  id={`preset-${preset.id}`}
                  type="button"
                  title={preset.description}
                  onClick={() => handleApplyPreset(preset.id)}
                  className={`px-2 py-1 text-[11px] rounded-[2px] border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#222B37] text-[#F8FAFC] border-[#475569] font-semibold'
                      : 'bg-[#141920] text-[#8B98A9] border-[#222B37] hover:border-[#3D4B61] hover:text-[#F1F5F9]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
        )}
      </header>

      {/* Main Split Workspace: Sticky Left Slider Rail + Right Analytical Desk */}
      {sectionMode === 'njpa' ? (
        <NjPaCorridorView
          allCities={evaluation.cities}
          incomeTier={incomeTier}
          selectedCityId={selectedCityId}
          onSelectCity={(c) => setSelectedCityId(c.city_id)}
        />
      ) : (
      <div className="flex-1 flex flex-col lg:flex-row items-stretch">
        <WeightSliders
          sliders={sliders}
          normalizedWeights={evaluation.normalizedWeights}
          hardWeightShare={evaluation.hardWeightShare}
          vibeWeightShare={evaluation.vibeWeightShare}
          mortgageRate={mortgageRate}
          activePresetLabel={activePreset ? activePreset.label : 'Custom'}
          activePresetDescription={activePreset?.description}
          onChangeSlider={handleSliderChange}
          onChangeMortgageRate={setMortgageRate}
          onReset={handleReset}
          onOpenFieldGuide={() => setFieldGuideOpen(true)}
        />

        <main className="flex-1 min-w-0 p-4 lg:p-5 space-y-4">
          {/* Interactive Desk Telemetry Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div
              role="button"
              tabIndex={topRanked ? 0 : -1}
              onClick={() => topRanked && setSelectedCityId(topRanked.city_id)}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && topRanked) {
                  e.preventDefault();
                  setSelectedCityId(topRanked.city_id);
                }
              }}
              onMouseEnter={() => topRanked && setHoveredCityId(topRanked.city_id)}
              onMouseLeave={() => setHoveredCityId(null)}
              className="group text-left bg-[#12161C] border border-[#222B37] hover:border-[#38BDF8]/70 rounded-[2px] px-3 xl:px-3.5 py-2.5 transition-colors cursor-pointer"
              title="Click to inspect #1 city dossier"
            >
              <div className="flex items-center justify-between gap-1 text-[9.5px] font-semibold uppercase tracking-[0.07em] text-[#8B98A9] whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                  #1 Quality
                  <InfoTooltip
                    title={CORE_CONCEPTS.quality.term}
                    meta="1–100"
                    body={CORE_CONCEPTS.quality.short}
                    formula={CORE_CONCEPTS.quality.formula}
                  />
                </span>
                <ArrowUpRight className="w-3 h-3 text-[#64748B] group-hover:text-[#38BDF8] transition-colors shrink-0" />
              </div>
              <div className="flex items-baseline justify-between mt-0.5 gap-2">
                <span className="font-serif font-semibold text-[16px] text-[#F8FAFC] truncate">
                  {topRanked ? `${topRanked.name}, ${topRanked.state}` : '—'}
                </span>
                <span className="num font-mono text-[13.5px] font-bold text-[#38BDF8] shrink-0">
                  {topRanked ? topRanked.quality.toFixed(1) : '—'}
                </span>
              </div>
              {topRanked && (
                <div className="num font-mono text-[10px] text-[#8B98A9] mt-0.5 truncate">
                  ${topRanked.cost.monthlyTotal.toLocaleString()}/mo · α {topRanked.valueAlpha >= 0 ? '+' : ''}
                  {topRanked.valueAlpha.toFixed(1)}
                </div>
              )}
            </div>

            <div
              role="button"
              tabIndex={topAlpha ? 0 : -1}
              onClick={() => topAlpha && setSelectedCityId(topAlpha.city_id)}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && topAlpha) {
                  e.preventDefault();
                  setSelectedCityId(topAlpha.city_id);
                }
              }}
              onMouseEnter={() => topAlpha && setHoveredCityId(topAlpha.city_id)}
              onMouseLeave={() => setHoveredCityId(null)}
              className="group text-left bg-[#12161C] border border-[#222B37] hover:border-[#34D399]/70 rounded-[2px] px-3 xl:px-3.5 py-2.5 transition-colors cursor-pointer"
              title="Click to inspect top Value Alpha city dossier"
            >
              <div className="flex items-center justify-between gap-1 text-[9.5px] font-semibold uppercase tracking-[0.07em] text-[#8B98A9] whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                  Top Alpha (<span className="normal-case">α</span>)
                  <InfoTooltip
                    title={CORE_CONCEPTS.value_alpha.term}
                    meta="OLS Residual"
                    body={CORE_CONCEPTS.value_alpha.detail}
                    formula={CORE_CONCEPTS.value_alpha.formula}
                  />
                </span>
                <ArrowUpRight className="w-3 h-3 text-[#64748B] group-hover:text-[#34D399] transition-colors shrink-0" />
              </div>
              <div className="flex items-baseline justify-between mt-0.5 gap-2">
                <span className="font-serif font-semibold text-[16px] text-[#F8FAFC] truncate">
                  {topAlpha ? `${topAlpha.name}, ${topAlpha.state}` : '—'}
                </span>
                <span className="num font-mono text-[13.5px] font-bold text-[#34D399] shrink-0">
                  {topAlpha ? `${topAlpha.valueAlpha >= 0 ? '+' : ''}${topAlpha.valueAlpha.toFixed(1)}` : '—'}
                </span>
              </div>
              {topAlpha && (
                <div className="num font-mono text-[10px] text-[#8B98A9] mt-0.5 truncate">
                  Q {topAlpha.quality.toFixed(1)} · ${topAlpha.cost.monthlyTotal.toLocaleString()}/mo
                </div>
              )}
            </div>

            <div className="bg-[#12161C] border border-[#222B37] rounded-[2px] px-3 xl:px-3.5 py-2.5">
              <div className="text-[9.5px] font-semibold uppercase tracking-[0.07em] text-[#8B98A9] whitespace-nowrap flex items-center gap-1">
                Median Carry / Mo
                <InfoTooltip
                  title={CORE_CONCEPTS.monthly_carry.term}
                  meta="$/mo"
                  body={CORE_CONCEPTS.monthly_carry.short}
                />
              </div>
              <div className="flex items-baseline justify-between mt-0.5 gap-2">
                <span className="num font-mono font-bold text-[15.5px] text-[#F8FAFC] whitespace-nowrap">
                  ${medianCarry.toLocaleString('en-US')}
                </span>
                <span className="text-[10.5px] text-[#8B98A9] font-mono shrink-0">
                  @${incomeTier / 1000}k
                </span>
              </div>
              <div className="num font-mono text-[10px] text-[#8B98A9] mt-0.5 truncate">
                20% down · {(mortgageRate * 100).toFixed(2)}% 30yr
              </div>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => setParetoOnly((p) => !p)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setParetoOnly((p) => !p);
                }
              }}
              className={`text-left rounded-[2px] px-3 xl:px-3.5 py-2.5 border transition-colors cursor-pointer ${
                paretoOnly
                  ? 'bg-[#FB7185]/12 border-[#FB7185]/70'
                  : 'bg-[#12161C] border-[#222B37] hover:border-[#FB7185]/70'
              }`}
              title="Click to toggle Pareto Efficiency Frontier filter"
            >
              <div className="flex items-center justify-between gap-1 text-[9.5px] font-semibold uppercase tracking-[0.07em] text-[#8B98A9] whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                  Pareto Hull
                  <InfoTooltip
                    title={CORE_CONCEPTS.pareto_frontier.term}
                    meta="Optimal Tradeoffs"
                    body={CORE_CONCEPTS.pareto_frontier.detail}
                  />
                </span>
                <span className="font-mono text-[9px] text-[#FB7185] shrink-0">
                  {paretoOnly ? 'ON' : 'FILTER'}
                </span>
              </div>
              <div className="flex items-baseline justify-between mt-0.5 gap-2">
                <span className="num font-mono font-bold text-[15.5px] text-[#FB7185] whitespace-nowrap">
                  {evaluation.paretoFrontier.length} cities
                </span>
                <span className="text-[10.5px] text-[#8B98A9] font-mono shrink-0">
                  R²={evaluation.regression.rSquared.toFixed(2)}
                </span>
              </div>
              <div className="num font-mono text-[10px] text-[#8B98A9] mt-0.5 truncate">
                Non-dominated hull
              </div>
            </div>
          </div>

          {/* Visualization View Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Primary visualization layout"
              className="inline-flex border border-[#2A3444] rounded-[2px] overflow-hidden bg-[#12161C]"
            >
              {(
                [
                  { id: 'both', label: 'Frontier + U.S. Map', icon: LayoutGrid },
                  { id: 'frontier', label: 'Efficiency Frontier', icon: ScatterChart },
                  { id: 'map', label: 'U.S. Map', icon: MapIcon },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = vizView === id;
                return (
                  <button
                    key={id}
                    id={`viz-view-${id}`}
                    type="button"
                    onClick={() => setVizView(id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F1F5F9] text-[#0B0E11] font-semibold'
                        : 'text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#1A212C]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>

            <span className="text-[11px] text-[#8B98A9] hidden sm:inline">
              Click any city on the frontier, map, or table to open its dossier &amp; photos.
            </span>
          </div>

          {/* Hero Visualizations: Efficiency Frontier & U.S. Geographic Map */}
          <div className="space-y-4">
            {(vizView === 'both' || vizView === 'frontier') && (
              <FrontierChart
                visibleCities={visibleCities}
                allCities={evaluation.cities}
                paretoFrontier={evaluation.paretoFrontier}
                regression={evaluation.regression}
                incomeTier={incomeTier}
                selectedCityId={selectedCityId}
                hoveredCityId={hoveredCityId}
                compareIds={compareIds}
                isFiltered={isFiltered}
                onSelectCity={(c) => setSelectedCityId(c.city_id)}
              />
            )}

            {(vizView === 'both' || vizView === 'map') && (
              <USMap
                visibleCities={visibleCities}
                allCities={evaluation.cities}
                incomeTier={incomeTier}
                selectedCityId={selectedCityId}
                hoveredCityId={hoveredCityId}
                compareIds={compareIds}
                onSelectCity={(c) => setSelectedCityId(c.city_id)}
              />
            )}
          </div>

          {/* Ranked Sortable Table */}
          <CityTable
            cities={visibleCities}
            selectedCityId={selectedCityId}
            compareIds={compareIds}
            paretoOnly={paretoOnly}
            onToggleParetoOnly={() => setParetoOnly((p) => !p)}
            onSelectCity={(c) => setSelectedCityId(c.city_id)}
            onHoverCity={setHoveredCityId}
            onToggleCompare={handleToggleCompare}
            onOpenCompare={() => setCompareOpen(true)}
            onClearCompare={() => setCompareIds([])}
          />

          {/* Editorial Colophon Footer */}
          <footer className="pt-2.5 pb-4 border-t border-[#1E2530] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7D8A9C]">
            <div>
              <span className="font-semibold text-[#94A3B8]">Data Desk Provenance:</span>{' '}
              Zillow ZHVI · BLS QCEW · OpenFlights · Stanford SEDA · FBI Crime · NOAA / Open-Meteo · FEMA NRI · OSM Overpass
            </div>
            <div className="font-mono text-[10.5px]">
              Vibe Engine: <span className="text-[#CBD5E1] font-medium">{vibeSourceLabel}</span>
            </div>
          </footer>
        </main>
      </div>
      )}

      {/* City Dossier Slide-Over Drawer */}
      <CityDrawer
        city={selectedCity}
        allCities={evaluation.cities}
        navigableCities={visibleCities}
        normalizedWeights={evaluation.normalizedWeights}
        hardWeightShare={evaluation.hardWeightShare}
        vibeWeightShare={evaluation.vibeWeightShare}
        incomeTier={incomeTier}
        mortgageRate={mortgageRate}
        isCompared={selectedCity ? compareIds.includes(selectedCity.city_id) : false}
        compareCount={compareIds.length}
        onToggleCompare={handleToggleCompare}
        onSelectCity={(c) => setSelectedCityId(c.city_id)}
        onClose={() => setSelectedCityId(null)}
      />

      {/* 3-City Comparison Modal */}
      {compareOpen && (
        <CompareModal
          cities={comparedCities}
          incomeTier={incomeTier}
          onRemoveCity={(id) => {
            setCompareIds((prev) => {
              const next = prev.filter((x) => x !== id);
              if (next.length < 2) setCompareOpen(false);
              return next;
            });
          }}
          onClose={() => setCompareOpen(false)}
        />
      )}

      {/* Methodology & Field Definitions Modal */}
      {fieldGuideOpen && <FieldGuideModal onClose={() => setFieldGuideOpen(false)} />}
    </div>
  );
}

export default App;
