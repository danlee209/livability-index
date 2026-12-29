import { useState, type CSSProperties } from 'react';
import { BookOpen, ChevronDown, ChevronUp, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { CORE_CONCEPTS, PILLAR_DEFINITIONS } from '../lib/definitions';
import {
  DEFAULT_SLIDERS,
  HARD_PILLARS,
  PILLAR_LABELS,
  VIBE_PILLARS,
  type PillarKey,
  type WeightSliders as WeightSlidersType,
} from '../lib/scoring';
import { InfoTooltip } from './InfoTooltip';

interface WeightSlidersProps {
  sliders: WeightSlidersType;
  normalizedWeights: Record<PillarKey, number>;
  hardWeightShare: number;
  vibeWeightShare: number;
  mortgageRate: number;
  activePresetLabel: string;
  activePresetDescription?: string;
  onChangeSlider: (pillar: PillarKey, value: number) => void;
  onChangeMortgageRate: (rate: number) => void;
  onReset: () => void;
  onOpenFieldGuide?: () => void;
}

const MORTGAGE_RATES = [0.055, 0.06, 0.065, 0.07, 0.075];

export function WeightSliders({
  sliders,
  normalizedWeights,
  hardWeightShare,
  vibeWeightShare,
  mortgageRate,
  activePresetLabel,
  activePresetDescription,
  onChangeSlider,
  onChangeMortgageRate,
  onReset,
  onOpenFieldGuide,
}: WeightSlidersProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isModified =
    Math.abs(mortgageRate - 0.065) > 0.0005 ||
    (Object.keys(DEFAULT_SLIDERS) as PillarKey[]).some((k) => sliders[k] !== DEFAULT_SLIDERS[k]);

  const renderGroup = (
    title: string,
    share: number,
    pillars: PillarKey[],
    accentClass: string,
    accentHex: string
  ) => (
    <div className="py-2.5 border-b border-[#1E2530] last:border-b-0">
      <div className="flex items-baseline justify-between mb-2">
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8B98A9]">
          {title}
        </h3>
        <span className={`num font-mono text-[11px] font-semibold ${accentClass}`}>
          {(share * 100).toFixed(1)}%
        </span>
      </div>
      <div className="space-y-2">
        {pillars.map((key) => {
          const val = sliders[key];
          const pct = normalizedWeights[key] * 100;
          const fillPct = ((val - 1) / 9) * 100;
          const def = PILLAR_DEFINITIONS[key];
          const sliderStyle = {
            background: `linear-gradient(to right, ${accentHex} 0%, ${accentHex} ${fillPct}%, #252E3B ${fillPct}%, #252E3B 100%)`,
            '--slider-accent': accentHex,
          } as CSSProperties;

          return (
            <div key={key} className="group">
              <div className="flex items-center justify-between text-[11.5px] mb-1 gap-1">
                <div className="flex items-center gap-1 min-w-0">
                  <label
                    htmlFor={`slider-${key}`}
                    className="text-[#CBD5E1] font-medium truncate cursor-pointer group-hover:text-[#F8FAFC] transition-colors"
                  >
                    {PILLAR_LABELS[key].label}
                  </label>
                  <InfoTooltip
                    title={def.title}
                    meta={`${def.group === 'hard' ? 'Hard Data' : 'Elo Vibe'} · ${def.defaultWeightPct}%`}
                    body={def.description}
                    anchors={def.calibrationAnchors}
                  />
                </div>
                <div className="flex items-center gap-1.5 shrink-0 num font-mono text-[11px]">
                  <span className="text-[#8B98A9] w-9 text-right">{pct.toFixed(1)}%</span>
                  <span
                    className={`inline-flex items-center justify-center w-5 h-4 text-[10px] font-semibold rounded-[2px] transition-colors ${
                      val !== DEFAULT_SLIDERS[key]
                        ? 'bg-[#F1F5F9] text-[#0B0E11]'
                        : 'bg-[#1D2430] text-[#E2E8F0] border border-[#2B3545]'
                    }`}
                  >
                    {val}
                  </span>
                </div>
              </div>
              <input
                id={`slider-${key}`}
                type="range"
                min={1}
                max={10}
                step={1}
                value={val}
                aria-label={`${PILLAR_LABELS[key].label} weight`}
                onChange={(e) => onChangeSlider(key, Number(e.target.value))}
                style={sliderStyle}
                className="desk-slider"
              />
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <aside
      aria-label="Pillar weight controls"
      className="bg-[#12161C] border-b lg:border-b-0 lg:border-r border-[#1E2530] flex flex-col shrink-0 w-full lg:w-[272px] xl:w-[288px] lg:sticky lg:top-[var(--header-h,88px)] lg:h-[calc(100vh-var(--header-h,88px))]"
    >
      {/* Mobile Compact Collapsible Bar */}
      <div className="lg:hidden px-4 py-2.5 flex items-center justify-between gap-2 bg-[#161B22] border-b border-[#1E2530]">
        <button
          id="btn-toggle-mobile-weights"
          type="button"
          onClick={() => setMobileOpen((o) => !o)}
          aria-expanded={mobileOpen}
          className="flex-1 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#F1F5F9] truncate">
              Weights: {activePresetLabel}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0 num font-mono text-[10.5px] text-[#8B98A9]">
            <span>
              <strong className="text-[#38BDF8]">H{(hardWeightShare * 100).toFixed(0)}</strong>/
              <strong className="text-[#34D399]">V{(vibeWeightShare * 100).toFixed(0)}</strong>
            </span>
            <span>·</span>
            <span>{(mortgageRate * 100).toFixed(1)}%</span>
            {mobileOpen ? (
              <ChevronUp className="w-4 h-4 text-[#CBD5E1]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#CBD5E1]" />
            )}
          </div>
        </button>
      </div>

      {/* Collapsible body on mobile, always visible on desktop */}
      <div className={`${mobileOpen ? 'flex' : 'hidden'} lg:flex flex-col flex-1 min-h-0`}>
        <div className="px-4 py-2.5 border-b border-[#1E2530] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#F1F5F9] whitespace-nowrap">
                Pillar Weights (1–10)
              </h2>
              <InfoTooltip
                title={CORE_CONCEPTS.quality.term}
                meta="Formula"
                body={CORE_CONCEPTS.quality.detail}
                formula={CORE_CONCEPTS.quality.formula}
              />
            </div>
            <p className="text-[10.5px] text-[#8B98A9] mt-0.5" title={activePresetDescription}>
              Preset: <span className="font-medium text-[#E2E8F0]">{activePresetLabel}</span>
            </p>
          </div>
          <button
            id="btn-reset-weights"
            type="button"
            onClick={onReset}
            disabled={!isModified}
            className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded-[2px] border transition-colors shrink-0 ${
              isModified
                ? 'bg-[#F1F5F9] text-[#0B0E11] border-[#F1F5F9] hover:bg-white cursor-pointer'
                : 'bg-[#161B22] text-[#64748B] border-[#252E3B] cursor-default'
            }`}
            title="Reset weights and mortgage rate to 50/50 balanced defaults"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>

        {/* Compact Hard vs Vibe Balance Bar */}
        <div className="px-4 py-2 border-b border-[#1E2530] bg-[#0F1318]">
          <div className="flex justify-between text-[10px] font-mono num mb-1">
            <span className="text-[#38BDF8] font-semibold inline-flex items-center gap-1">
              HARD {(hardWeightShare * 100).toFixed(0)}%
              <InfoTooltip
                title={CORE_CONCEPTS.hard_vs_vibe.term}
                meta="50/50 Default"
                body={CORE_CONCEPTS.hard_vs_vibe.detail}
              />
            </span>
            <span className="text-[#34D399] font-semibold">
              VIBE {(vibeWeightShare * 100).toFixed(0)}%
            </span>
          </div>
          <div className="h-1.5 w-full bg-[#1E2530] rounded-[1px] overflow-hidden flex">
            <div
              className="h-full bg-[#38BDF8] transition-all duration-150"
              style={{ width: `${hardWeightShare * 100}%` }}
            />
            <div
              className="h-full bg-[#34D399] transition-all duration-150"
              style={{ width: `${vibeWeightShare * 100}%` }}
            />
          </div>
        </div>

        <div className="px-4 flex-1 overflow-y-auto">
          {renderGroup('Hard Data Pillars', hardWeightShare, HARD_PILLARS, 'text-[#38BDF8]', '#38BDF8')}
          {renderGroup('Structured Vibe Pillars', vibeWeightShare, VIBE_PILLARS, 'text-[#34D399]', '#34D399')}

          {/* Configurable Mortgage Rate for Cost Axis */}
          <div className="py-3 border-t border-[#1E2530]">
            <div className="flex items-baseline justify-between mb-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8B98A9] inline-flex items-center gap-1">
                30-Yr Mortgage Rate
                <InfoTooltip
                  title={CORE_CONCEPTS.monthly_carry.term}
                  meta="Cost Axis C"
                  body={CORE_CONCEPTS.monthly_carry.detail}
                  formula={CORE_CONCEPTS.monthly_carry.formula}
                />
              </span>
              <span className="num font-mono text-[11px] font-semibold text-[#F1F5F9]">
                {(mortgageRate * 100).toFixed(2)}%
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {MORTGAGE_RATES.map((rate) => {
                const active = Math.abs(rate - mortgageRate) < 0.0005;
                return (
                  <button
                    key={rate}
                    id={`rate-${Math.round(rate * 1000)}`}
                    type="button"
                    onClick={() => onChangeMortgageRate(rate)}
                    className={`num font-mono text-[10.5px] py-1 rounded-[2px] border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F1F5F9] text-[#0B0E11] border-[#F1F5F9] font-semibold'
                        : 'bg-[#0E1217] text-[#8B98A9] border-[#252E3B] hover:border-[#3D4B61] hover:text-[#F1F5F9]'
                    }`}
                  >
                    {(rate * 100).toFixed(1)}%
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-[#7D8A9C] mt-1.5 leading-snug">
              Cost axis = 20% down P&amp;I + effective property tax + state/local income tax carry.
            </p>

            {onOpenFieldGuide && (
              <button
                type="button"
                onClick={onOpenFieldGuide}
                className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-[#E2E8F0] bg-[#161B22] hover:bg-[#1E2633] border border-[#252E3B] hover:border-[#3D4B61] rounded-[2px] transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#38BDF8]" />
                Open Full Field Guide
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
