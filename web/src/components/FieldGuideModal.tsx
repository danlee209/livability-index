import { useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import {
  ARCHETYPE_DEFINITIONS,
  CORE_CONCEPTS,
  PILLAR_DEFINITIONS,
  TELEMETRY_DEFINITIONS,
} from '../lib/definitions';
import { ARCHETYPE_META, HARD_PILLARS, VIBE_PILLARS, type Archetype } from '../lib/scoring';

interface FieldGuideModalProps {
  onClose: () => void;
  initialTab?: 'concepts' | 'pillars' | 'telemetry';
}

export function FieldGuideModal({ onClose, initialTab = 'pillars' }: FieldGuideModalProps) {
  const [tab, setTab] = useState<'concepts' | 'pillars' | 'telemetry'>(initialTab);
  const [search, setSearch] = useState('');

  const q = search.trim().toLowerCase();

  const conceptsList = useMemo(() => {
    const all = Object.values(CORE_CONCEPTS);
    if (!q) return all;
    return all.filter(
      (c) =>
        c.term.toLowerCase().includes(q) ||
        c.short.toLowerCase().includes(q) ||
        c.detail.toLowerCase().includes(q)
    );
  }, [q]);

  const hardPillars = useMemo(() => {
    const all = HARD_PILLARS.map((k) => PILLAR_DEFINITIONS[k]);
    if (!q) return all;
    return all.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.oneLiner.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.inputs.some((i) => i.toLowerCase().includes(q))
    );
  }, [q]);

  const vibePillars = useMemo(() => {
    const all = VIBE_PILLARS.map((k) => PILLAR_DEFINITIONS[k]);
    if (!q) return all;
    return all.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.oneLiner.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.inputs.some((i) => i.toLowerCase().includes(q))
    );
  }, [q]);

  const telemetryList = useMemo(() => {
    const all = Object.values(TELEMETRY_DEFINITIONS);
    if (!q) return all;
    return all.filter(
      (t) =>
        t.label.toLowerCase().includes(q) ||
        t.short.toLowerCase().includes(q) ||
        t.detail.toLowerCase().includes(q) ||
        t.source.toLowerCase().includes(q)
    );
  }, [q]);

  return (
    <div
      id="field-guide-modal"
      role="dialog"
      aria-label="Methodology and Field Definitions"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/45 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[860px] max-h-[88vh] bg-[#F9F7F2] border border-[#C2BCB0] rounded-[2px] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-white border-b border-[#DDD8CE] flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#1E40AF]" />
              <h2 className="font-serif text-[20px] font-bold text-[#141413]">
                Methodology &amp; Field Guide
              </h2>
            </div>
            <p className="text-[11.5px] text-[#57534E] mt-0.5">
              Definitions for every pillar, quantitative metric, structured vibe dimension, and index formula.
            </p>
          </div>
          <button
            id="btn-close-field-guide"
            type="button"
            onClick={onClose}
            aria-label="Close field guide"
            className="p-1.5 text-[#57534E] hover:text-[#141413] hover:bg-[#F2EFE8] rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs + Quick Search */}
        <div className="px-5 py-2.5 bg-[#FCFBF8] border-b border-[#DDD8CE] flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex border border-[#C9C3B8] rounded-[2px] overflow-hidden bg-white">
            {(
              [
                { id: 'pillars', label: '9 Scoring Pillars' },
                { id: 'concepts', label: 'Core Math & Archetypes' },
                { id: 'telemetry', label: 'Raw Dossier Fields' },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  id={`guide-tab-${item.id}`}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-3 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#141413] text-[#F9F7F2] font-semibold'
                      : 'text-[#57534E] hover:text-[#141413] hover:bg-[#F2EFE8]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#78716C] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="field-guide-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search fields (e.g. groundedness, SEDA, alpha)..."
              className="pl-8 pr-3 py-1 text-[11.5px] bg-white border border-[#D4CEC2] focus:border-[#141413] rounded-[2px] outline-none w-64 sm:w-72"
            />
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {(tab === 'pillars' || q.length > 0) && (
            <>
              {hardPillars.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-baseline justify-between border-b border-[#DDD8CE] pb-1">
                    <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#1E40AF]">
                      Hard Data Pillars — 50% Default Weight
                    </h3>
                    <span className="font-mono text-[10px] text-[#78716C]">
                      Log-transformed · 1st/99th winsorized · 1–100 scale
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {hardPillars.map((p) => (
                      <article
                        key={p.key}
                        className="bg-white border border-[#DDD8CE] rounded-[2px] p-3.5 border-t-[3px] border-t-[#1E40AF]"
                      >
                        <div className="flex items-baseline justify-between gap-2 mb-1">
                          <h4 className="font-serif text-[15px] font-bold text-[#141413]">
                            {p.title}
                          </h4>
                          <span className="font-mono text-[10.5px] font-semibold px-1.5 py-0.5 bg-[#EFF6FF] text-[#1E40AF] rounded-[2px] num">
                            {p.defaultWeightPct}% default
                          </span>
                        </div>
                        <p className="text-[12px] text-[#44403C] leading-relaxed mb-2">
                          {p.description}
                        </p>
                        <ul className="text-[11px] text-[#57534E] space-y-0.5 list-disc pl-4 mb-2">
                          {p.inputs.map((inp) => (
                            <li key={inp}>{inp}</li>
                          ))}
                        </ul>
                        <p className="text-[10.5px] text-[#57534E] bg-[#FAF8F4] border border-[#EAE5DC] px-2.5 py-1.5 rounded-[2px]">
                          {p.highVsLow}
                        </p>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {vibePillars.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-baseline justify-between border-b border-[#DDD8CE] pb-1">
                    <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#0F766E]">
                      Structured Vibe Pillars — 50% Default Weight
                    </h3>
                    <span className="font-mono text-[10px] text-[#78716C]">
                      Pairwise Elo Tournament · Bradley-Terry Fit · 1–100 scale
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {vibePillars.map((p) => (
                      <article
                        key={p.key}
                        className="bg-white border border-[#DDD8CE] rounded-[2px] p-3.5 border-t-[3px] border-t-[#0F766E]"
                      >
                        <div className="flex items-baseline justify-between gap-2 mb-1">
                          <h4 className="font-serif text-[15px] font-bold text-[#141413]">
                            {p.title}
                          </h4>
                          <span className="font-mono text-[10.5px] font-semibold px-1.5 py-0.5 bg-[#F0FDFA] text-[#0F766E] rounded-[2px] num">
                            {p.defaultWeightPct}% default
                          </span>
                        </div>
                        <p className="text-[12px] text-[#44403C] leading-relaxed mb-2">
                          {p.description}
                        </p>
                        <ul className="text-[11px] text-[#57534E] space-y-0.5 list-disc pl-4 mb-2">
                          {p.inputs.map((inp) => (
                            <li key={inp}>{inp}</li>
                          ))}
                        </ul>
                        <p className="text-[10.5px] text-[#57534E] bg-[#FAF8F4] border border-[#EAE5DC] px-2.5 py-1.5 rounded-[2px]">
                          {p.highVsLow}
                        </p>
                        {p.calibrationAnchors && (
                          <div className="mt-2 pt-2 border-t border-[#F0ECE3] flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] font-mono">
                            <span className="text-[#15803D]">
                              <strong>High:</strong> {p.calibrationAnchors.high}
                            </span>
                            <span className="text-[#92400E]">
                              <strong>Mid:</strong> {p.calibrationAnchors.mid}
                            </span>
                            <span className="text-[#991B1B]">
                              <strong>Low:</strong> {p.calibrationAnchors.low}
                            </span>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {(tab === 'concepts' || q.length > 0) && conceptsList.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#57534E] border-b border-[#DDD8CE] pb-1">
                Core Scoring Concepts &amp; Formulas
              </h3>
              <div className="space-y-2.5">
                {conceptsList.map((c) => (
                  <article
                    key={c.id}
                    className="bg-white border border-[#DDD8CE] rounded-[2px] p-3.5"
                  >
                    <div className="flex items-baseline gap-2 mb-1">
                      <h4 className="font-serif text-[15px] font-bold text-[#141413]">{c.term}</h4>
                      {c.symbol && (
                        <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 bg-[#F2EFE8] border border-[#DDD8CE] text-[#141413] rounded-[2px]">
                          {c.symbol}
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-[#44403C] leading-relaxed">{c.detail}</p>
                    {c.formula && (
                      <div className="mt-2 px-3 py-1.5 bg-[#FAF8F4] border border-[#E4DFD5] font-mono text-[11px] text-[#141413] rounded-[2px]">
                        {c.formula}
                      </div>
                    )}
                    {c.interpretation && (
                      <p className="mt-1.5 text-[11px] text-[#57534E]">
                        <strong className="text-[#141413]">How to read:</strong> {c.interpretation}
                      </p>
                    )}
                  </article>
                ))}
              </div>

              {!q && (
                <div className="pt-2">
                  <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#57534E] border-b border-[#DDD8CE] pb-1 mb-2.5">
                    The Three City Archetypes (N = 100)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {(['rail_suburb', 'mid_sized_city', 'lifestyle_uni'] as Archetype[]).map((arch) => {
                      const def = ARCHETYPE_DEFINITIONS[arch];
                      const meta = ARCHETYPE_META[arch];
                      return (
                        <div
                          key={arch}
                          className="bg-white border border-[#DDD8CE] rounded-[2px] p-3"
                          style={{ borderTopWidth: '3px', borderTopColor: meta.color }}
                        >
                          <div className="flex items-baseline justify-between mb-1">
                            <span className="font-serif font-bold text-[14px] text-[#141413]">
                              {def.label}
                            </span>
                            <span className="font-mono text-[10.5px] text-[#57534E] num">
                              N={def.count}
                            </span>
                          </div>
                          <p className="text-[11.5px] text-[#57534E] leading-relaxed">
                            {def.description}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {(tab === 'telemetry' || q.length > 0) && telemetryList.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#57534E] border-b border-[#DDD8CE] pb-1">
                Raw Dossier &amp; Telemetry Fields
              </h3>
              <div className="bg-white border border-[#DDD8CE] rounded-[2px] divide-y divide-[#EFECE5]">
                {telemetryList.map((t) => (
                  <div key={t.key} className="p-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                      <span className="font-semibold text-[13px] text-[#141413]">{t.label}</span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-[9.5px] uppercase px-1.5 py-0.5 rounded-[2px] ${
                            t.betterDirection === 'higher'
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : t.betterDirection === 'lower'
                                ? 'bg-[#EFF6FF] text-[#1E40AF]'
                                : 'bg-[#F2EFE8] text-[#57534E]'
                          }`}
                        >
                          {t.betterDirection === 'higher'
                            ? 'Higher is better'
                            : t.betterDirection === 'lower'
                              ? 'Lower is better'
                              : 'Context proxy'}
                        </span>
                        <span className="font-mono text-[10px] text-[#78716C]">{t.source}</span>
                      </div>
                    </div>
                    <p className="text-[12px] text-[#44403C] leading-relaxed">{t.detail}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {q &&
            conceptsList.length === 0 &&
            hardPillars.length === 0 &&
            vibePillars.length === 0 &&
            telemetryList.length === 0 && (
              <div className="text-center py-10 text-[13px] text-[#57534E]">
                No field definitions matched <span className="font-mono font-semibold">"{search}"</span>.
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
