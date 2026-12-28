import { useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { CORE_CONCEPTS, PILLAR_DEFINITIONS, TELEMETRY_DEFINITIONS } from '../lib/definitions';
import {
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
  incomeTier: IncomeTier;
  mortgageRate: number;
  onClose: () => void;
}

function computePercentile(value: number, series: number[]): number {
  const below = series.filter((v) => v <= value).length;
  return Math.round((below / Math.max(series.length, 1)) * 100);
}

export function CityDrawer({
  city,
  allCities,
  incomeTier,
  mortgageRate,
  onClose,
}: CityDrawerProps) {
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);

  if (!city) return null;

  const arch = ARCHETYPE_META[city.archetype];
  const { monthlyMortgage, monthlyPropertyTax, monthlyIncomeTax, monthlyTotal } = city.cost;
  const mortPct = (monthlyMortgage / Math.max(monthlyTotal, 1)) * 100;
  const propPct = (monthlyPropertyTax / Math.max(monthlyTotal, 1)) * 100;
  const incPct = (monthlyIncomeTax / Math.max(monthlyTotal, 1)) * 100;
  const photo = city.photo;
  const showPhoto = Boolean(photo?.url && failedPhotoUrl !== photo.url);

  const renderPillarSection = (title: string, pillars: PillarKey[], barColor: string) => (
    <div>
      <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#57534E] mb-2">
        {title}
      </h3>
      <div className="space-y-2">
        {pillars.map((key) => {
          const score = city.scores[key];
          const pctile = computePercentile(
            score,
            allCities.map((c) => c.scores[key])
          );
          const def = PILLAR_DEFINITIONS[key];
          return (
            <div key={key}>
              <div className="flex items-baseline justify-between text-[11.5px] mb-0.5">
                <span className="font-medium text-[#141413] inline-flex items-center gap-1">
                  {PILLAR_LABELS[key].label}
                  <InfoTooltip
                    title={def.title}
                    meta={`${def.defaultWeightPct}% default`}
                    body={def.description}
                    anchors={def.calibrationAnchors}
                  />
                </span>
                <div className="num font-mono text-[11px] flex items-center gap-2">
                  <span className="text-[#78716C] text-[10px]" title="Percentile within the full city universe">
                    P{pctile}
                  </span>
                  <span className="font-semibold text-[#141413] w-8 text-right">
                    {score.toFixed(1)}
                  </span>
                </div>
              </div>
              <div className="h-1.5 bg-[#EAE5DC] rounded-[1px] overflow-hidden">
                <div
                  className="h-full rounded-[1px]"
                  style={{ width: `${Math.min(100, Math.max(2, score))}%`, backgroundColor: barColor }}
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
    value: React.ReactNode
  ) => {
    const def = TELEMETRY_DEFINITIONS[defKey];
    return (
      <div className="flex justify-between items-center gap-1 border-b border-[#F2EFE8] pb-1">
        <span className="text-[#57534E] inline-flex items-center gap-1 min-w-0">
          <span className="truncate">{def.label}</span>
          <InfoTooltip title={def.label} meta={def.source} body={def.detail} />
        </span>
        <span className="font-mono font-medium shrink-0">{value}</span>
      </div>
    );
  };

  return (
    <div
      id="city-dossier-drawer"
      role="dialog"
      aria-label={`${city.name}, ${city.state} Dossier`}
      className="fixed inset-0 z-50 flex justify-end bg-[#141413]/35"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[540px] bg-[#F9F7F2] h-full shadow-2xl border-l border-[#C2BCB0] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Masthead */}
        <div className="px-5 py-3.5 bg-white border-b border-[#DDD8CE] flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-[11px] font-semibold bg-[#141413] text-[#F9F7F2] px-1.5 py-0.5 rounded-[2px] num">
                RANK #{city.rank}
              </span>
              <span
                className="text-[10.5px] font-medium px-1.5 py-0.5 rounded-[2px] border"
                style={{
                  color: arch.color,
                  backgroundColor: arch.bgTint,
                  borderColor: `${arch.color}33`,
                }}
              >
                {arch.shortLabel}
              </span>
              {city.isPareto && (
                <span className="text-[10px] font-mono uppercase font-semibold px-1.5 py-0.5 bg-[#991B1B] text-white rounded-[2px]">
                  Pareto Frontier
                </span>
              )}
            </div>
            <h2 className="font-serif text-[23px] font-bold text-[#141413] leading-tight">
              {city.name}, {city.state}
            </h2>
            <p className="text-[11.5px] text-[#57534E] mt-0.5">
              {city.anchor_metro} · Hub: <span className="font-mono">{city.nearest_hub_airport}</span> ·
              FIPS <span className="font-mono">{city.fips_place}</span>
            </p>
          </div>
          <button
            id="btn-close-drawer"
            type="button"
            onClick={onClose}
            aria-label="Close city dossier"
            className="p-1.5 text-[#57534E] hover:text-[#141413] hover:bg-[#F2EFE8] rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-4 border-b border-[#DDD8CE] bg-[#F2EFE8] divide-x divide-[#DDD8CE] num font-mono">
          <div className="px-3 py-2.5">
            <div className="text-[9.5px] uppercase text-[#57534E] flex items-center gap-1">
              Quality Q
              <InfoTooltip
                title={CORE_CONCEPTS.quality.term}
                meta="1–100"
                body={CORE_CONCEPTS.quality.short}
                formula={CORE_CONCEPTS.quality.formula}
              />
            </div>
            <div className="text-[18px] font-bold text-[#141413]">{city.quality.toFixed(1)}</div>
          </div>
          <div className="px-3 py-2.5">
            <div className="text-[9.5px] uppercase text-[#57534E] flex items-center gap-1">
              Monthly Carry
              <InfoTooltip
                title={CORE_CONCEPTS.monthly_carry.term}
                meta="$/mo"
                body={CORE_CONCEPTS.monthly_carry.short}
              />
            </div>
            <div className="text-[18px] font-bold text-[#141413]">
              ${monthlyTotal.toLocaleString('en-US')}
            </div>
          </div>
          <div className="px-3 py-2.5">
            <div className="text-[9.5px] uppercase text-[#57534E] flex items-center gap-1">
              Value Alpha α
              <InfoTooltip
                title={CORE_CONCEPTS.value_alpha.term}
                meta="OLS Residual"
                body={CORE_CONCEPTS.value_alpha.detail}
                formula={CORE_CONCEPTS.value_alpha.formula}
              />
            </div>
            <div
              className={`text-[18px] font-bold ${
                city.valueAlpha >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
              }`}
            >
              {city.valueAlpha >= 0 ? '+' : ''}
              {city.valueAlpha.toFixed(1)}
            </div>
          </div>
          <div className="px-3 py-2.5">
            <div className="text-[9.5px] uppercase text-[#57534E] flex items-center gap-1">
              Hard / Vibe
              <InfoTooltip
                title={CORE_CONCEPTS.hard_vs_vibe.term}
                body={CORE_CONCEPTS.hard_vs_vibe.short}
              />
            </div>
            <div className="text-[13px] font-semibold text-[#141413] mt-1">
              <span className="text-[#1E40AF]">{city.hardScore.toFixed(0)}</span>
              <span className="text-[#A8A29E] mx-0.5">/</span>
              <span className="text-[#0F766E]">{city.vibeScore.toFixed(0)}</span>
            </div>
          </div>
        </div>

        {/* Scrollable Dossier Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* City Editorial Photograph */}
          {showPhoto && photo && (
            <figure className="bg-white border border-[#DDD8CE] rounded-[2px] overflow-hidden">
              <div className="relative w-full h-48 bg-[#EAE5DC] overflow-hidden">
                <img
                  src={photo.url}
                  alt={photo.caption || `${city.name}, ${city.state}`}
                  onError={() => setFailedPhotoUrl(photo.url)}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#141413]/75 to-transparent pointer-events-none" />
                <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between gap-2 text-white">
                  <span className="text-[11px] leading-tight line-clamp-1 drop-shadow-sm">
                    {photo.caption}
                  </span>
                </div>
              </div>
              <figcaption className="px-3 py-1.5 bg-[#FCFBF8] border-t border-[#EAE5DC] flex items-center justify-between gap-2 text-[10px] text-[#78716C]">
                <span className="truncate">
                  Photo: {photo.attribution} ({photo.license})
                </span>
                {photo.source_url && (
                  <a
                    href={photo.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#57534E] hover:text-[#141413] shrink-0 font-mono"
                  >
                    Wikimedia
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </figcaption>
            </figure>
          )}

          {/* 1. 9-Pillar Breakdown */}
          <div className="bg-white border border-[#DDD8CE] rounded-[2px] p-4 space-y-4">
            {renderPillarSection('Hard Data Pillars (50% Default)', HARD_PILLARS, '#1E40AF')}
            <div className="border-t border-[#EAE5DC] pt-3">
              {renderPillarSection('Structured Vibe Pillars (50% Default)', VIBE_PILLARS, '#0F766E')}
            </div>
          </div>

          {/* 2. Monthly Cost Breakdown */}
          <div className="bg-white border border-[#DDD8CE] rounded-[2px] p-4">
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#57534E] inline-flex items-center gap-1">
                All-In Monthly Carry Breakdown
                <InfoTooltip
                  title={CORE_CONCEPTS.monthly_carry.term}
                  meta="Excluded from Q"
                  body={CORE_CONCEPTS.monthly_carry.detail}
                  formula={CORE_CONCEPTS.monthly_carry.formula}
                />
              </h3>
              <span className="font-mono text-[10.5px] text-[#57534E] num">
                ${(incomeTier / 1000).toFixed(0)}k HH · {(mortgageRate * 100).toFixed(2)}% 30yr
              </span>
            </div>

            <div className="h-3 w-full rounded-[2px] overflow-hidden flex mb-3 bg-[#EAE5DC]">
              <div
                style={{ width: `${mortPct}%` }}
                className="bg-[#141413]"
                title={`Mortgage: $${monthlyMortgage}/mo`}
              />
              <div
                style={{ width: `${propPct}%` }}
                className="bg-[#B45309]"
                title={`Property Tax: $${monthlyPropertyTax}/mo`}
              />
              <div
                style={{ width: `${incPct}%` }}
                className="bg-[#0F766E]"
                title={`Income Tax: $${monthlyIncomeTax}/mo`}
              />
            </div>

            <div className="space-y-1.5 text-[12px] num">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#141413]">
                  <span className="w-2.5 h-2.5 bg-[#141413] inline-block rounded-[1px]" />
                  Mortgage P&amp;I (20% down on ${city.cost_inputs.median_home_value.toLocaleString()})
                </span>
                <span className="font-mono font-semibold">
                  ${monthlyMortgage.toLocaleString()}/mo
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#141413]">
                  <span className="w-2.5 h-2.5 bg-[#B45309] inline-block rounded-[1px]" />
                  Property Tax ({(city.cost_inputs.property_tax_rate * 100).toFixed(2)}% eff.)
                </span>
                <span className="font-mono font-semibold">
                  ${monthlyPropertyTax.toLocaleString()}/mo
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#141413]">
                  <span className="w-2.5 h-2.5 bg-[#0F766E] inline-block rounded-[1px]" />
                  State + Local Income Tax Carry
                </span>
                <span className="font-mono font-semibold">
                  ${monthlyIncomeTax.toLocaleString()}/mo
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 mt-1 border-t border-[#EAE5DC] font-semibold">
                <span>All-In Monthly Carry (C)</span>
                <span className="font-mono text-[13px]">${monthlyTotal.toLocaleString()}/mo</span>
              </div>
            </div>
          </div>

          {/* 3. Raw Underlying Evidence Grid */}
          <div className="bg-white border border-[#DDD8CE] rounded-[2px] p-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#57534E] mb-2.5">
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
          <div className="bg-white border border-[#DDD8CE] rounded-[2px] p-4">
            <div className="flex items-baseline justify-between mb-2.5">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#57534E] inline-flex items-center gap-1">
                Pairwise Elo Matchup Evidence
                <InfoTooltip
                  title={CORE_CONCEPTS.elo_tournament.term}
                  meta="Vibe Scoring"
                  body={CORE_CONCEPTS.elo_tournament.detail}
                />
              </h3>
              <span className="font-mono text-[9.5px] uppercase text-[#78716C]">
                {city.elo_matchups[0]?.source === 'calibration_preview'
                  ? 'Calibration Preview'
                  : 'Bradley-Terry Judge'}
              </span>
            </div>
            <div className="space-y-2.5">
              {city.elo_matchups.map((m, idx) => (
                <div
                  key={`${m.pillar}-${m.opponent_id}-${idx}`}
                  className="p-2.5 bg-[#FAF8F4] border border-[#EAE5DC] rounded-[2px]"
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
                  <p className="text-[11.5px] text-[#44403C] leading-snug">{m.reason}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
