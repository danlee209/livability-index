import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check, ChevronLeft, ChevronRight, Columns3, ExternalLink, X } from 'lucide-react';
import { CORE_CONCEPTS, PILLAR_DEFINITIONS, TELEMETRY_DEFINITIONS } from '../lib/definitions';
import {
  ALL_PILLARS,
  ARCHETYPE_META,
  HARD_PILLARS,
  PILLAR_LABELS,
  VIBE_PILLARS,
  type IncomeTier,
  type PillarKey,
  type ScoredCity,
} from '../lib/scoring';
import { InfoTooltip } from './InfoTooltip';

interface CityDrawerProps {
  city: ScoredCity | null;
  allCities: ScoredCity[];
  navigableCities: ScoredCity[];
  normalizedWeights: Record<PillarKey, number>;
  hardWeightShare: number;
  vibeWeightShare: number;
  incomeTier: IncomeTier;
  mortgageRate: number;
  isCompared: boolean;
  compareCount: number;
  onToggleCompare: (cityId: string) => void;
  onSelectCity: (city: ScoredCity) => void;
  onClose: () => void;
}

function computePercentile(value: number, series: number[]): number {
  const below = series.filter((v) => v <= value).length;
  return Math.round((below / Math.max(series.length, 1)) * 100);
}

function computeMedian(series: number[]): number {
  if (series.length === 0) return 50;
  const sorted = [...series].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function CityDrawer({
  city,
  allCities,
  navigableCities,
  normalizedWeights,
  hardWeightShare,
  vibeWeightShare,
  incomeTier,
  mortgageRate,
  isCompared,
  compareCount,
  onToggleCompare,
  onSelectCity,
  onClose,
}: CityDrawerProps) {
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);

  const currentIndex = useMemo(() => {
    if (!city) return -1;
    return navigableCities.findIndex((c) => c.city_id === city.city_id);
  }, [city, navigableCities]);

  const prevCity = currentIndex > 0 ? navigableCities[currentIndex - 1] : null;
  const nextCity =
    currentIndex >= 0 && currentIndex < navigableCities.length - 1
      ? navigableCities[currentIndex + 1]
      : null;

  useEffect(() => {
    if (!city) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && prevCity) {
        onSelectCity(prevCity);
      } else if (e.key === 'ArrowRight' && nextCity) {
        onSelectCity(nextCity);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [city, prevCity, nextCity, onSelectCity, onClose]);

  const pillarMedians = useMemo(() => {
    const out = {} as Record<PillarKey, number>;
    for (const pk of ALL_PILLARS) {
      out[pk] = computeMedian(allCities.map((c) => c.scores[pk]));
    }
    return out;
  }, [allCities]);

  if (!city) return null;

  const arch = ARCHETYPE_META[city.archetype];
  const { monthlyMortgage, monthlyPropertyTax, monthlyIncomeTax, monthlyTotal } = city.cost;
  const mortPct = (monthlyMortgage / Math.max(monthlyTotal, 1)) * 100;
  const propPct = (monthlyPropertyTax / Math.max(monthlyTotal, 1)) * 100;
  const incPct = (monthlyIncomeTax / Math.max(monthlyTotal, 1)) * 100;
  const compareDisabled = !isCompared && compareCount >= 3;
  const photo = city.photo;
  const showPhoto = Boolean(photo?.url && failedPhotoUrl !== photo.url);

  const renderPillarSection = (
    title: string,
    share: number,
    pillars: PillarKey[],
    barColor: string
  ) => (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8B98A9]">
          {title}
        </h3>
        <span className="num font-mono text-[10px] text-[#7D8A9C]">
          {(share * 100).toFixed(0)}% active share · <span className="text-[#F1F5F9]">|</span> = universe median
        </span>
      </div>
      <div className="space-y-2.5">
        {pillars.map((key) => {
          const score = city.scores[key];
          const pctile = computePercentile(
            score,
            allCities.map((c) => c.scores[key])
          );
          const median = pillarMedians[key];
          const weightPct = normalizedWeights[key] * 100;
          const def = PILLAR_DEFINITIONS[key];

          return (
            <div key={key}>
              <div className="flex items-baseline justify-between text-[11.5px] mb-1">
                <span className="font-medium text-[#E2E8F0] inline-flex items-center gap-1">
                  {PILLAR_LABELS[key].label}
                  <InfoTooltip
                    title={def.title}
                    meta={`${def.defaultWeightPct}% default`}
                    body={def.description}
                    anchors={def.calibrationAnchors}
                  />
                </span>
                <div className="num font-mono text-[11px] flex items-center gap-2">
                  <span className="text-[#7D8A9C] text-[9.5px]" title="Current slider weight">
                    {weightPct.toFixed(0)}% wt
                  </span>
                  <span
                    className={`text-[10px] px-1 rounded-[2px] ${
                      pctile >= 80
                        ? 'bg-[#34D399]/15 text-[#6EE7B7]'
                        : pctile <= 25
                          ? 'bg-[#FB7185]/15 text-[#FDA4AF]'
                          : 'text-[#8B98A9]'
                    }`}
                  >
                    P{pctile}
                  </span>
                  <span className="font-semibold text-[#F8FAFC] w-8 text-right">
                    {score.toFixed(1)}
                  </span>
                </div>
              </div>
              <div className="relative h-2 bg-[#1E2633] rounded-[1px]">
                <div
                  className="h-full rounded-[1px] transition-all duration-150"
                  style={{ width: `${Math.min(100, Math.max(2, score))}%`, backgroundColor: barColor }}
                />
                <div
                  className="absolute top-[-2px] bottom-[-2px] w-[1.5px] bg-[#F1F5F9]/80 pointer-events-none"
                  style={{ left: `${Math.min(99, Math.max(1, median))}%` }}
                  title={`Universe median: ${median.toFixed(1)}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderTelemetryRow = (
    defKey: keyof typeof TELEMETRY_DEFINITIONS,
    value: ReactNode
  ) => {
    const def = TELEMETRY_DEFINITIONS[defKey];
    return (
      <div className="flex justify-between items-center gap-1 border-b border-[#1A212C] pb-1">
        <span className="text-[#8B98A9] inline-flex items-center gap-1 min-w-0">
          <span className="truncate">{def.label}</span>
          <InfoTooltip title={def.label} meta={def.source} body={def.detail} />
        </span>
        <span className="font-mono font-medium text-[#E2E8F0] shrink-0">{value}</span>
      </div>
    );
  };

  return (
    <div
      id="city-dossier-drawer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-city-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="animate-drawer-in w-full max-w-[540px] bg-[#0B0E11] h-full shadow-2xl border-l border-[#2A3444] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Masthead */}
        <div className="px-5 py-4 bg-[#12161C] border-b border-[#1E2530] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              <span className="font-mono text-[11px] font-semibold bg-[#F1F5F9] text-[#0B0E11] px-1.5 py-0.5 rounded-[2px] num">
                RANK #{city.rank}
              </span>
              <span
                className="text-[10.5px] font-medium px-1.5 py-0.5 rounded-[2px] border"
                style={{
                  color: arch.color,
                  backgroundColor: arch.bgTint,
                  borderColor: `${arch.color}44`,
                }}
              >
                {arch.shortLabel}
              </span>
              {city.isPareto && (
                <span className="text-[10px] font-mono uppercase font-semibold px-1.5 py-0.5 bg-[#FB7185]/20 text-[#FDA4AF] border border-[#FB7185]/40 rounded-[2px]">
                  Pareto Frontier
                </span>
              )}
            </div>
            <h2
              id="drawer-city-title"
              className="font-serif text-[26px] font-semibold text-[#F8FAFC] leading-tight tracking-[-0.02em]"
            >
              {city.name}, {city.state}
            </h2>
            <p className="text-[11.5px] text-[#8B98A9] mt-0.5">
              {city.anchor_metro} · Hub: <span className="font-mono text-[#CBD5E1]">{city.nearest_hub_airport}</span> ·
              FIPS <span className="font-mono text-[#CBD5E1]">{city.fips_place}</span>
            </p>
          </div>

          <div className="flex flex-col items-end gap-2 shrink-0">
            <div className="flex items-center gap-1">
              <button
                id="btn-drawer-prev"
                type="button"
                disabled={!prevCity}
                onClick={() => prevCity && onSelectCity(prevCity)}
                aria-label="Previous ranked city"
                title={prevCity ? `Previous: #${prevCity.rank} ${prevCity.name}` : 'First city'}
                className="p-1 text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#1C232D] disabled:opacity-25 rounded-[2px] border border-[#252E3B] cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                id="btn-drawer-next"
                type="button"
                disabled={!nextCity}
                onClick={() => nextCity && onSelectCity(nextCity)}
                aria-label="Next ranked city"
                title={nextCity ? `Next: #${nextCity.rank} ${nextCity.name}` : 'Last city'}
                className="p-1 text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#1C232D] disabled:opacity-25 rounded-[2px] border border-[#252E3B] cursor-pointer disabled:cursor-default"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                id="btn-close-drawer"
                type="button"
                onClick={onClose}
                aria-label="Close city dossier"
                className="p-1 ml-1 text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#1C232D] rounded-[2px] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              id="btn-drawer-compare"
              type="button"
              disabled={compareDisabled}
              onClick={() => onToggleCompare(city.city_id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[10.5px] font-medium rounded-[2px] border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                isCompared
                  ? 'bg-[#38BDF8] text-[#0B0E11] border-[#38BDF8] font-semibold'
                  : 'bg-[#161B22] text-[#CBD5E1] border-[#2A3444] hover:border-[#38BDF8] hover:text-[#38BDF8]'
              }`}
              title={
                compareDisabled
                  ? 'Maximum 3 cities selected for comparison'
                  : isCompared
                    ? 'Remove from comparison tray'
                    : 'Add to side-by-side comparison'
              }
            >
              {isCompared ? <Check className="w-3 h-3" /> : <Columns3 className="w-3 h-3" />}
              {isCompared ? `Comparing (${compareCount}/3)` : 'Add to Compare'}
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-4 border-b border-[#1E2530] bg-[#161B22] divide-x divide-[#1E2530] num font-mono">
          <div className="px-3 py-2.5">
            <div className="text-[9.5px] uppercase text-[#8B98A9] flex items-center gap-1">
              Quality Q
              <InfoTooltip
                title={CORE_CONCEPTS.quality.term}
                meta="1–100"
                body={CORE_CONCEPTS.quality.short}
                formula={CORE_CONCEPTS.quality.formula}
              />
            </div>
            <div className="text-[18px] font-bold text-[#F8FAFC]">{city.quality.toFixed(1)}</div>
          </div>
          <div className="px-3 py-2.5">
            <div className="text-[9.5px] uppercase text-[#8B98A9] flex items-center gap-1">
              Monthly Carry
              <InfoTooltip
                title={CORE_CONCEPTS.monthly_carry.term}
                meta="$/mo"
                body={CORE_CONCEPTS.monthly_carry.short}
              />
            </div>
            <div className="text-[18px] font-bold text-[#F8FAFC]">
              ${monthlyTotal.toLocaleString('en-US')}
            </div>
          </div>
          <div className="px-3 py-2.5">
            <div className="text-[9.5px] uppercase text-[#8B98A9] flex items-center gap-1">
              Value Alpha <span className="normal-case">α</span>
              <InfoTooltip
                title={CORE_CONCEPTS.value_alpha.term}
                meta="OLS Residual"
                body={CORE_CONCEPTS.value_alpha.detail}
                formula={CORE_CONCEPTS.value_alpha.formula}
              />
            </div>
            <div
              className={`text-[18px] font-bold ${
                city.valueAlpha >= 0 ? 'text-[#34D399]' : 'text-[#FB7185]'
              }`}
            >
              {city.valueAlpha >= 0 ? '+' : ''}
              {city.valueAlpha.toFixed(1)}
            </div>
          </div>
          <div className="px-3 py-2.5">
            <div className="text-[9.5px] uppercase text-[#8B98A9] flex items-center gap-1">
              Hard / Vibe
              <InfoTooltip
                title={CORE_CONCEPTS.hard_vs_vibe.term}
                body={CORE_CONCEPTS.hard_vs_vibe.short}
              />
            </div>
            <div className="text-[14px] font-semibold text-[#F8FAFC] mt-0.5">
              <span className="text-[#38BDF8]">{city.hardScore.toFixed(0)}</span>
              <span className="text-[#475569] mx-0.5">/</span>
              <span className="text-[#34D399]">{city.vibeScore.toFixed(0)}</span>
            </div>
          </div>
        </div>

        {/* Scrollable Dossier Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
          {/* City Editorial Photograph */}
          {showPhoto && photo && (
            <figure className="bg-[#12161C] border border-[#222B37] rounded-[2px] overflow-hidden">
              <div className="relative w-full h-48 bg-[#181F29] overflow-hidden">
                <img
                  src={photo.url}
                  alt={photo.caption || `${city.name}, ${city.state}`}
                  onError={() => setFailedPhotoUrl(photo.url)}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0B0E11]/85 to-transparent pointer-events-none" />
                <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between gap-2 text-[#F8FAFC]">
                  <span className="text-[11px] leading-tight line-clamp-1 drop-shadow-sm">
                    {photo.caption}
                  </span>
                </div>
              </div>
              <figcaption className="px-3 py-1.5 bg-[#0F1318] border-t border-[#1E2530] flex items-center justify-between gap-2 text-[10px] text-[#8B98A9]">
                <span className="truncate">
                  Photo: {photo.attribution} ({photo.license})
                </span>
                {photo.source_url && (
                  <a
                    href={photo.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#94A3B8] hover:text-[#38BDF8] shrink-0 font-mono"
                  >
                    Wikimedia
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </figcaption>
            </figure>
          )}

          {/* 1. 9-Pillar Breakdown */}
          <div className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-4 space-y-4">
            {renderPillarSection('Hard Data Pillars', hardWeightShare, HARD_PILLARS, '#38BDF8')}
            <div className="border-t border-[#1E2530] pt-3.5">
              {renderPillarSection('Structured Vibe Pillars', vibeWeightShare, VIBE_PILLARS, '#34D399')}
            </div>
          </div>

          {/* 2. Monthly Cost Breakdown */}
          <div className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-4">
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8B98A9] inline-flex items-center gap-1">
                All-In Monthly Carry Breakdown
                <InfoTooltip
                  title={CORE_CONCEPTS.monthly_carry.term}
                  meta="Excluded from Q"
                  body={CORE_CONCEPTS.monthly_carry.detail}
                  formula={CORE_CONCEPTS.monthly_carry.formula}
                />
              </h3>
              <span className="font-mono text-[10.5px] text-[#8B98A9] num">
                ${(incomeTier / 1000).toFixed(0)}k HH · {(mortgageRate * 100).toFixed(2)}% 30yr
              </span>
            </div>

            <div className="h-3 w-full rounded-[2px] overflow-hidden flex mb-3 bg-[#1E2633]">
              <div
                style={{ width: `${mortPct}%` }}
                className="bg-[#94A3B8]"
                title={`Mortgage: $${monthlyMortgage}/mo (${mortPct.toFixed(0)}%)`}
              />
              <div
                style={{ width: `${propPct}%` }}
                className="bg-[#F59E0B]"
                title={`Property Tax: $${monthlyPropertyTax}/mo (${propPct.toFixed(0)}%)`}
              />
              <div
                style={{ width: `${incPct}%` }}
                className="bg-[#34D399]"
                title={`Income Tax: $${monthlyIncomeTax}/mo (${incPct.toFixed(0)}%)`}
              />
            </div>

            <div className="space-y-1.5 text-[12px] num">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[#CBD5E1]">
                  <span className="w-2.5 h-2.5 bg-[#94A3B8] inline-block rounded-[1px] shrink-0" />
                  Mortgage P&amp;I (20% down on ${city.cost_inputs.median_home_value.toLocaleString()})
                </span>
                <span className="font-mono font-semibold text-[#F1F5F9] shrink-0">
                  ${monthlyMortgage.toLocaleString()}/mo
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[#CBD5E1]">
                  <span className="w-2.5 h-2.5 bg-[#F59E0B] inline-block rounded-[1px] shrink-0" />
                  Property Tax ({(city.cost_inputs.property_tax_rate * 100).toFixed(2)}% eff.)
                </span>
                <span className="font-mono font-semibold text-[#F1F5F9] shrink-0">
                  ${monthlyPropertyTax.toLocaleString()}/mo
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[#CBD5E1]">
                  <span className="w-2.5 h-2.5 bg-[#34D399] inline-block rounded-[1px] shrink-0" />
                  State + Local Income Tax Carry
                </span>
                <span className="font-mono font-semibold text-[#F1F5F9] shrink-0">
                  ${monthlyIncomeTax.toLocaleString()}/mo
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 mt-1 border-t border-[#1E2530] font-semibold text-[#F8FAFC]">
                <span>All-In Monthly Carry (C)</span>
                <span className="font-mono text-[13px]">${monthlyTotal.toLocaleString()}/mo</span>
              </div>
            </div>
          </div>

          {/* 3. Raw Underlying Evidence Grid */}
          <div className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8B98A9] mb-2.5">
              Hard Data &amp; Vibe Dossier Telemetry
            </h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11.5px] num">
              {renderTelemetryRow(
                'high_wage_jobs_45m',
                `${(city.metrics.high_wage_jobs_45m / 1000).toFixed(0)}k`
              )}
              {renderTelemetryRow(
                'wage_emp_growth_5yr_pct',
                `+${city.metrics.wage_emp_growth_5yr_pct.toFixed(1)}%`
              )}
              {renderTelemetryRow('nonstop_destinations_45m', city.metrics.nonstop_destinations_45m)}
              {renderTelemetryRow('daily_rail_departures', city.metrics.daily_rail_departures)}
              {renderTelemetryRow(
                'school_value_add_seda',
                `${city.metrics.school_value_add_seda >= 0 ? '+' : ''}${city.metrics.school_value_add_seda.toFixed(2)}`
              )}
              {renderTelemetryRow('violent_crime_per_100k', city.metrics.violent_crime_per_100k)}
              {renderTelemetryRow(
                'pleasant_days_per_year',
                `${city.metrics.pleasant_days_per_year.toFixed(0)}d`
              )}
              {renderTelemetryRow(
                'fema_risk_aqi',
                `${city.metrics.fema_risk_score.toFixed(0)} / ${city.metrics.median_us_aqi.toFixed(0)}`
              )}
              {renderTelemetryRow(
                'osm_independent_ratio',
                `${Math.round(city.vibe_dossier.osm_independent_ratio * 100)}%`
              )}
              {renderTelemetryRow(
                'poi_density_spread',
                `${city.vibe_dossier.poi_density_1mi} / ${city.vibe_dossier.home_price_spread_ratio}x`
              )}
            </div>
          </div>

          {/* 4. Top Elo Matchup Wins / Losses */}
          <div className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-4">
            <div className="flex items-baseline justify-between mb-2.5">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8B98A9] inline-flex items-center gap-1">
                Pairwise Elo Matchup Evidence
                <InfoTooltip
                  title={CORE_CONCEPTS.elo_tournament.term}
                  meta="Vibe Scoring"
                  body={CORE_CONCEPTS.elo_tournament.detail}
                />
              </h3>
              <span className="font-mono text-[9.5px] uppercase text-[#7D8A9C]">
                {city.elo_matchups[0]?.source === 'calibration_preview'
                  ? 'Calibration Preview'
                  : 'Bradley-Terry Judge'}
              </span>
            </div>
            <div className="space-y-2.5">
              {city.elo_matchups.map((m, idx) => (
                <div
                  key={`${m.pillar}-${m.opponent_id}-${idx}`}
                  className="p-2.5 bg-[#0F1318] border border-[#1E2530] rounded-[2px]"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-mono text-[9.5px] font-bold px-1.5 py-0.5 rounded-[2px] ${
                          m.outcome === 'WIN'
                            ? 'bg-[#34D399]/15 text-[#6EE7B7]'
                            : m.outcome === 'LOSS'
                              ? 'bg-[#FB7185]/15 text-[#FDA4AF]'
                              : 'bg-[#334155]/40 text-[#CBD5E1]'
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
                  <p className="text-[11.5px] text-[#CBD5E1] leading-snug">{m.reason}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
