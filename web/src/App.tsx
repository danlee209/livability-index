import { useEffect, useMemo, useState } from 'react';
import { BookOpen, LayoutGrid, Map as MapIcon, ScatterChart, Train } from 'lucide-react';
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
  const [dataset, setDataset] = useState<CitiesDataset | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [sectionMode, setSectionMode] = useState<SectionMode>('national');
  const [archetypeFilter, setArchetypeFilter] = useState<ArchetypeFilter>('all');
  const [incomeTier, setIncomeTier] = useState<IncomeTier>(300000);
  const [mortgageRate, setMortgageRate] = useState<number>(0.065);
  const [sliders, setSliders] = useState<WeightSlidersType>({ ...DEFAULT_SLIDERS });
  const [activePresetId, setActivePresetId] = useState<string>('balanced');
  const [vizView, setVizView] = useState<VizView>('both');

  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState<boolean>(false);
  const [fieldGuideOpen, setFieldGuideOpen] = useState<boolean>(false);

  useEffect(() => {
    const embedded = (window as unknown as { __CITIES_DATA__?: CitiesDataset }).__CITIES_DATA__;
    if (embedded) {
      setDataset(embedded);
      return;
    }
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
  }, []);

  const evaluation = useMemo(() => {
    if (!dataset) return null;
    return evaluateUniverse(dataset.cities, sliders, incomeTier, mortgageRate);
  }, [dataset, sliders, incomeTier, mortgageRate]);

  const visibleCities = useMemo(() => {
    if (!evaluation) return [];
    if (archetypeFilter === 'all') return evaluation.cities;
    return evaluation.cities.filter((c) => c.archetype === archetypeFilter);
  }, [evaluation, archetypeFilter]);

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
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="bg-white border border-[#C2BCB0] p-6 max-w-md rounded-[2px]">
          <h1 className="font-serif text-xl font-bold mb-2">Dataset Load Error</h1>
          <p className="text-sm text-[#57534E] font-mono">{error}</p>
        </div>
      </div>
    );
  }

  if (!dataset || !evaluation) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F9F7F2] text-[#57534E] font-mono text-xs">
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

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F7F2] text-[#141413]">
      {/* Editorial Top Masthead & Controls */}
      <header className="bg-white border-b border-[#C9C3B8] sticky top-0 z-30">
        {/* Row 1: Title + Field Guide + Live Universe Status + Income Tier Toggle */}
        <div className="px-4 lg:px-5 py-2.5 border-b border-[#EAE5DC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <h1 className="font-serif text-[20px] sm:text-[22px] font-bold tracking-[-0.02em] text-[#141413]">
              Top {evaluation.cities.length} U.S. Livability Index
            </h1>
            <span className="hidden md:inline-block text-[11px] text-[#57534E] border-l border-[#DDD8CE] pl-3">
              Geometric Quality · OLS Value Alpha · Pareto Frontier
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {/* Section Switcher: National Index vs NJ & PA Corridor Deep-Dive */}
            <div
              role="group"
              aria-label="App section"
              className="inline-flex border border-[#C9C3B8] rounded-[2px] overflow-hidden bg-[#F9F7F2]"
            >
              <button
                id="tab-national-index"
                type="button"
                onClick={() => setSectionMode('national')}
                className={`px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  sectionMode === 'national'
                    ? 'bg-[#141413] text-[#F9F7F2] font-semibold'
                    : 'text-[#57534E] hover:text-[#141413] hover:bg-[#EFECE5]'
                }`}
              >
                Top {evaluation.cities.length} Index
              </button>
              <button
                id="tab-njpa-corridor"
                type="button"
                onClick={() => setSectionMode('njpa')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer border-l border-[#C9C3B8] ${
                  sectionMode === 'njpa'
                    ? 'bg-[#1E40AF] text-white font-semibold'
                    : 'text-[#1E40AF] hover:bg-[#EFF6FF]'
                }`}
              >
                <Train className="w-3 h-3" />
                NJ &amp; PA Corridor
              </button>
            </div>

            <span
              className="hidden xl:inline-flex items-center gap-1.5 text-[10px] font-mono uppercase px-2 py-0.5 bg-[#F2EFE8] border border-[#DDD8CE] text-[#57534E] rounded-[2px]"
              title="Structured Vibe scoring source"
            >
              Vibes:{' '}
              {dataset.metadata.vibe_mode === 'elo_full_tournament'
                ? 'Live Bradley-Terry Elo'
                : 'Calibrated Anchors (Pre-Elo)'}
            </span>

            <button
              id="btn-open-field-guide"
              type="button"
              onClick={() => setFieldGuideOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#141413] bg-[#F9F7F2] hover:bg-[#EFECE5] border border-[#C9C3B8] hover:border-[#141413] rounded-[2px] transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#1E40AF]" />
              Field Guide
            </button>

            {/* Household Income Toggle */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#57534E]">
                HH Income
              </span>
              <div
                role="group"
                aria-label="Household income tier"
                className="inline-flex border border-[#C9C3B8] rounded-[2px] overflow-hidden bg-[#F9F7F2]"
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
                          ? 'bg-[#141413] text-[#F9F7F2] font-semibold'
                          : 'text-[#57534E] hover:text-[#141413] hover:bg-[#EFECE5]'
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
        <div className="px-4 lg:px-5 py-2 bg-[#FCFBF8] flex flex-wrap items-center justify-between gap-2.5">
          {/* Archetype Filters */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Archetype filter">
            <button
              id="filter-all"
              type="button"
              onClick={() => setArchetypeFilter('all')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-[2px] border transition-colors cursor-pointer ${
                archetypeFilter === 'all'
                  ? 'bg-[#141413] text-[#F9F7F2] border-[#141413]'
                  : 'bg-white text-[#57534E] border-[#D4CEC2] hover:border-[#8C867B] hover:text-[#141413]'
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
                      ? 'bg-[#141413] text-[#F9F7F2] border-[#141413]'
                      : 'bg-white text-[#57534E] border-[#D4CEC2] hover:border-[#8C867B] hover:text-[#141413]'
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
            <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#78716C] mr-1">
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
                      ? 'bg-[#E6E0D3] text-[#141413] border-[#9E988C] font-semibold'
                      : 'bg-white text-[#57534E] border-[#DDD8CE] hover:border-[#9E988C] hover:text-[#141413]'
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

      {sectionMode === 'njpa' ? (
        <NjPaCorridorView
          allCities={evaluation.cities}
          incomeTier={incomeTier}
          selectedCityId={selectedCityId}
          onSelectCity={(c) => setSelectedCityId(c.city_id)}
        />
      ) : (
      <div className="flex-1 flex flex-col lg:flex-row">
        <WeightSliders
          sliders={sliders}
          normalizedWeights={evaluation.normalizedWeights}
          hardWeightShare={evaluation.hardWeightShare}
          vibeWeightShare={evaluation.vibeWeightShare}
          mortgageRate={mortgageRate}
          onChangeSlider={handleSliderChange}
          onChangeMortgageRate={setMortgageRate}
          onReset={handleReset}
          onOpenFieldGuide={() => setFieldGuideOpen(true)}
        />

        <main className="flex-1 min-w-0 p-4 lg:p-5 space-y-4">
          {/* Compact Desk Telemetry Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div
              onClick={() => topRanked && setSelectedCityId(topRanked.city_id)}
              className={`bg-white border border-[#DDD8CE] rounded-[2px] px-3.5 py-2.5 ${
                topRanked ? 'cursor-pointer hover:border-[#9E988C] transition-colors' : ''
              }`}
            >
              <div className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#78716C] flex items-center gap-1">
                #1 Composite Quality
                <InfoTooltip
                  title={CORE_CONCEPTS.quality.term}
                  meta="1–100"
                  body={CORE_CONCEPTS.quality.short}
                  formula={CORE_CONCEPTS.quality.formula}
                />
              </div>
              <div className="flex items-baseline justify-between mt-0.5">
                <span className="font-serif font-bold text-[15px] text-[#141413] truncate pr-2">
                  {topRanked ? `${topRanked.name}, ${topRanked.state}` : '—'}
                </span>
                <span className="num font-mono text-[13px] font-bold text-[#1E40AF]">
                  {topRanked ? topRanked.quality.toFixed(1) : '—'}
                </span>
              </div>
            </div>

            <div
              onClick={() => topAlpha && setSelectedCityId(topAlpha.city_id)}
              className={`bg-white border border-[#DDD8CE] rounded-[2px] px-3.5 py-2.5 ${
                topAlpha ? 'cursor-pointer hover:border-[#9E988C] transition-colors' : ''
              }`}
            >
              <div className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#78716C] flex items-center gap-1">
                Top Value Alpha (<span className="normal-case">α</span>)
                <InfoTooltip
                  title={CORE_CONCEPTS.value_alpha.term}
                  meta="OLS Residual"
                  body={CORE_CONCEPTS.value_alpha.detail}
                  formula={CORE_CONCEPTS.value_alpha.formula}
                />
              </div>
              <div className="flex items-baseline justify-between mt-0.5">
                <span className="font-serif font-bold text-[15px] text-[#141413] truncate pr-2">
                  {topAlpha ? `${topAlpha.name}, ${topAlpha.state}` : '—'}
                </span>
                <span className="num font-mono text-[13px] font-bold text-[#15803D]">
                  {topAlpha ? `+${topAlpha.valueAlpha.toFixed(1)}` : '—'}
                </span>
              </div>
            </div>

            <div className="bg-white border border-[#DDD8CE] rounded-[2px] px-3.5 py-2.5">
              <div className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#78716C] flex items-center gap-1">
                Median Monthly Carry
                <InfoTooltip
                  title={CORE_CONCEPTS.monthly_carry.term}
                  meta="$/mo"
                  body={CORE_CONCEPTS.monthly_carry.short}
                />
              </div>
              <div className="flex items-baseline justify-between mt-0.5">
                <span className="num font-mono font-bold text-[16px] text-[#141413]">
                  ${medianCarry.toLocaleString('en-US')}
                </span>
                <span className="text-[10.5px] text-[#78716C] font-mono">
                  @${incomeTier / 1000}k
                </span>
              </div>
            </div>

            <div className="bg-white border border-[#DDD8CE] rounded-[2px] px-3.5 py-2.5">
              <div className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#78716C] flex items-center gap-1">
                Pareto Frontier Hull
                <InfoTooltip
                  title={CORE_CONCEPTS.pareto_frontier.term}
                  meta="Optimal Tradeoffs"
                  body={CORE_CONCEPTS.pareto_frontier.detail}
                />
              </div>
              <div className="flex items-baseline justify-between mt-0.5">
                <span className="num font-mono font-bold text-[16px] text-[#991B1B]">
                  {evaluation.paretoFrontier.length} cities
                </span>
                <span className="text-[10.5px] text-[#78716C] font-mono">
                  R²={evaluation.regression.rSquared.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Visualization View Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Primary visualization layout"
              className="inline-flex border border-[#C9C3B8] rounded-[2px] overflow-hidden bg-white"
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
                        ? 'bg-[#141413] text-[#F9F7F2] font-semibold'
                        : 'text-[#57534E] hover:text-[#141413] hover:bg-[#F2EFE8]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>

            <span className="text-[11px] text-[#78716C] hidden sm:inline">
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
                compareIds={compareIds}
                onSelectCity={(c) => setSelectedCityId(c.city_id)}
              />
            )}

            {(vizView === 'both' || vizView === 'map') && (
              <USMap
                visibleCities={visibleCities}
                allCities={evaluation.cities}
                incomeTier={incomeTier}
                selectedCityId={selectedCityId}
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
            onSelectCity={(c) => setSelectedCityId(c.city_id)}
            onToggleCompare={handleToggleCompare}
            onOpenCompare={() => setCompareOpen(true)}
            onClearCompare={() => setCompareIds([])}
          />
        </main>
      </div>
      )}

      {/* City Dossier Slide-Over Drawer */}
      <CityDrawer
        city={selectedCity}
        allCities={evaluation.cities}
        incomeTier={incomeTier}
        mortgageRate={mortgageRate}
        onClose={() => setSelectedCityId(null)}
      />

      {/* 3-City Comparison Modal */}
      {compareOpen && (
        <CompareModal
          cities={comparedCities}
          incomeTier={incomeTier}
          onClose={() => setCompareOpen(false)}
        />
      )}

      {/* Methodology & Field Definitions Modal */}
      {fieldGuideOpen && <FieldGuideModal onClose={() => setFieldGuideOpen(false)} />}
    </div>
  );
}

export default App;
