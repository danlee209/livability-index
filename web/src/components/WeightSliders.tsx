import { BookOpen, RotateCcw } from 'lucide-react';
import { CORE_CONCEPTS, PILLAR_DEFINITIONS } from '../lib/definitions';
import {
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
  onChangeSlider,
  onChangeMortgageRate,
  onReset,
  onOpenFieldGuide,
}: WeightSlidersProps) {
  const renderGroup = (title: string, share: number, pillars: PillarKey[], accentClass: string) => (
    <div className="py-3 border-b border-[#DDD8CE] last:border-b-0">
      <div className="flex items-baseline justify-between mb-2.5">
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#57534E]">
          {title}
        </h3>
        <span className={`num font-mono text-[11px] font-semibold ${accentClass}`}>
          {(share * 100).toFixed(1)}%
        </span>
      </div>
      <div className="space-y-2.5">
        {pillars.map((key) => {
          const val = sliders[key];
          const pct = normalizedWeights[key] * 100;
          const def = PILLAR_DEFINITIONS[key];
          return (
            <div key={key} className="group">
              <div className="flex items-center justify-between text-[11.5px] mb-1 gap-1">
                <div className="flex items-center gap-1 min-w-0">
                  <label
                    htmlFor={`slider-${key}`}
                    className="text-[#141413] font-medium truncate cursor-pointer"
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
                  <span className="text-[#57534E] w-9 text-right">{pct.toFixed(1)}%</span>
                  <span className="inline-flex items-center justify-center w-5 h-4 text-[10px] font-semibold bg-[#E8E3D9] text-[#141413] rounded-[2px]">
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
      className="bg-[#F2EFE8] border-r border-[#DDD8CE] flex flex-col shrink-0 w-full lg:w-[272px] xl:w-[288px]"
    >
      <div className="px-4 py-3 border-b border-[#DDD8CE] flex items-center justify-between">
        <div>
          <div className="flex items-center gap-1.5">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.09em] text-[#141413]">
              Pillar Weights (1–10)
            </h2>
            <InfoTooltip
              title={CORE_CONCEPTS.quality.term}
              meta="Formula"
              body={CORE_CONCEPTS.quality.detail}
              formula={CORE_CONCEPTS.quality.formula}
            />
          </div>
          <p className="text-[10.5px] text-[#57534E] mt-0.5">
            Hover <span className="font-mono">?</span> for field definitions
          </p>
        </div>
        <button
          id="btn-reset-weights"
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium text-[#57534E] hover:text-[#141413] bg-[#F9F7F2] border border-[#D4CEC2] hover:border-[#9E988C] rounded-[2px] transition-colors cursor-pointer"
          title="Reset weights to 50/50 balanced defaults"
        >
          <RotateCcw className="w-3 h-3" />
          Reset
        </button>
      </div>

      {/* Compact Hard vs Vibe Balance Bar */}
      <div className="px-4 py-2 border-b border-[#DDD8CE] bg-[#ECE8DF]">
        <div className="flex justify-between text-[10px] font-mono num mb-1">
          <span className="text-[#1E40AF] font-medium inline-flex items-center gap-1">
            HARD {(hardWeightShare * 100).toFixed(0)}%
            <InfoTooltip
              title={CORE_CONCEPTS.hard_vs_vibe.term}
              meta="50/50 Default"
              body={CORE_CONCEPTS.hard_vs_vibe.detail}
            />
          </span>
          <span className="text-[#0F766E] font-medium">
            VIBE {(vibeWeightShare * 100).toFixed(0)}%
          </span>
        </div>
        <div className="h-1.5 w-full bg-[#D6D1C7] rounded-[1px] overflow-hidden flex">
          <div
            className="h-full bg-[#1E40AF] transition-all duration-150"
            style={{ width: `${hardWeightShare * 100}%` }}
          />
          <div
            className="h-full bg-[#0F766E] transition-all duration-150"
            style={{ width: `${vibeWeightShare * 100}%` }}
          />
        </div>
      </div>

      <div className="px-4 flex-1 overflow-y-auto">
        {renderGroup('Hard Data Pillars', hardWeightShare, HARD_PILLARS, 'text-[#1E40AF]')}
        {renderGroup('Structured Vibe Pillars', vibeWeightShare, VIBE_PILLARS, 'text-[#0F766E]')}

        {/* Configurable Mortgage Rate for Cost Axis */}
        <div className="py-3 border-t border-[#DDD8CE]">
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#57534E] inline-flex items-center gap-1">
              30-Yr Mortgage Rate
              <InfoTooltip
                title={CORE_CONCEPTS.monthly_carry.term}
                meta="Cost Axis C"
                body={CORE_CONCEPTS.monthly_carry.detail}
                formula={CORE_CONCEPTS.monthly_carry.formula}
              />
            </span>
            <span className="num font-mono text-[11px] font-semibold text-[#141413]">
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
                      ? 'bg-[#141413] text-[#F9F7F2] border-[#141413] font-semibold'
                      : 'bg-[#F9F7F2] text-[#57534E] border-[#D4CEC2] hover:border-[#8C867B] hover:text-[#141413]'
                  }`}
                >
                  {(rate * 100).toFixed(1)}%
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-[#57534E] mt-1.5 leading-snug">
            Cost axis = 20% down P&amp;I + effective property tax + state/local income tax carry.
          </p>

          {onOpenFieldGuide && (
            <button
              type="button"
              onClick={onOpenFieldGuide}
              className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-[#141413] bg-[#F9F7F2] hover:bg-white border border-[#C9C3B8] hover:border-[#141413] rounded-[2px] transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#1E40AF]" />
              Open Full Field Guide
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
