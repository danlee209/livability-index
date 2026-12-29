import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import {
  ARCHETYPE_DEFINITIONS,
  CORE_CONCEPTS,
  PILLAR_DEFINITIONS,
  TELEMETRY_DEFINITIONS,
} from '../lib/definitions';
import { ALL_ARCHETYPES, ARCHETYPE_META, HARD_PILLARS, VIBE_PILLARS } from '../lib/scoring';

interface FieldGuideModalProps {
  onClose: () => void;
  initialTab?: 'concepts' | 'pillars' | 'telemetry';
}

export function FieldGuideModal({ onClose, initialTab = 'pillars' }: FieldGuideModalProps) {
  const [tab, setTab] = useState<'concepts' | 'pillars' | 'telemetry'>(initialTab);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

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
      aria-modal="true"
      aria-labelledby="field-guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="animate-modal-in w-full max-w-[880px] max-h-[88vh] bg-[#0B0E11] border border-[#2A3444] rounded-[2px] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#12161C] border-b border-[#1E2530] flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#38BDF8]" />
              <h2 id="field-guide-title" className="font-serif text-[21px] font-semibold text-[#F8FAFC]">
                Methodology &amp; Field Guide
              </h2>
            </div>
            <p className="text-[11.5px] text-[#8B98A9] mt-0.5">
              Definitions for every pillar, quantitative metric, structured vibe dimension, and index formula.
            </p>
          </div>
          <button
            id="btn-close-field-guide"
            type="button"
            onClick={onClose}
            aria-label="Close field guide"
            className="p-1.5 text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#1C232D] rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs + Quick Search */}
        <div className="px-5 py-2.5 bg-[#0F1318] border-b border-[#1E2530] flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex border border-[#2A3444] rounded-[2px] overflow-hidden bg-[#0B0E11]">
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
                      ? 'bg-[#F1F5F9] text-[#0B0E11] font-semibold'
                      : 'text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#181F29]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="field-guide-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search fields (e.g. groundedness, SEDA, alpha)..."
              className="pl-8 pr-7 py-1 text-[11.5px] bg-[#0B0E11] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#252E3B] focus:border-[#38BDF8] rounded-[2px] outline-none w-64 sm:w-72"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[#64748B] hover:text-[#F1F5F9] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5">
          {(tab === 'pillars' || q.length > 0) && (
            <>
              {hardPillars.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-baseline justify-between border-b border-[#1E2530] pb-1">
                    <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#38BDF8]">
                      Hard Data Pillars — 50% Default Weight
                    </h3>
                    <span className="font-mono text-[10px] text-[#8B98A9]">
                      Log-transformed · 1st/99th winsorized · 1–100 scale
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {hardPillars.map((p) => (
                      <article
                        key={p.key}
                        className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-3.5 border-t-[3px] border-t-[#38BDF8]"
                      >
                        <div className="flex items-baseline justify-between gap-2 mb-1">
                          <h4 className="font-serif text-[16px] font-semibold text-[#F8FAFC]">
                            {p.title}
                          </h4>
                          <span className="font-mono text-[10.5px] font-semibold px-1.5 py-0.5 bg-[#38BDF8]/15 text-[#7DD3FC] rounded-[2px] num">
                            {p.defaultWeightPct}% default
                          </span>
                        </div>
                        <p className="text-[12px] text-[#CBD5E1] leading-relaxed mb-2">
                          {p.description}
                        </p>
                        <ul className="text-[11px] text-[#94A3B8] space-y-0.5 list-disc pl-4 mb-2">
                          {p.inputs.map((inp) => (
                            <li key={inp}>{inp}</li>
                          ))}
                        </ul>
                        <p className="text-[10.5px] text-[#94A3B8] bg-[#0F1318] border border-[#1E2530] px-2.5 py-1.5 rounded-[2px]">
                          {p.highVsLow}
                        </p>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {vibePillars.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-baseline justify-between border-b border-[#1E2530] pb-1">
                    <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#34D399]">
                      Structured Vibe Pillars — 50% Default Weight
                    </h3>
                    <span className="font-mono text-[10px] text-[#8B98A9]">
                      Pairwise Elo Tournament · Bradley-Terry Fit · 1–100 scale
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {vibePillars.map((p) => (
                      <article
                        key={p.key}
                        className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-3.5 border-t-[3px] border-t-[#34D399]"
                      >
                        <div className="flex items-baseline justify-between gap-2 mb-1">
                          <h4 className="font-serif text-[16px] font-semibold text-[#F8FAFC]">
                            {p.title}
                          </h4>
                          <span className="font-mono text-[10.5px] font-semibold px-1.5 py-0.5 bg-[#34D399]/15 text-[#6EE7B7] rounded-[2px] num">
                            {p.defaultWeightPct}% default
                          </span>
                        </div>
                        <p className="text-[12px] text-[#CBD5E1] leading-relaxed mb-2">
                          {p.description}
                        </p>
                        <ul className="text-[11px] text-[#94A3B8] space-y-0.5 list-disc pl-4 mb-2">
                          {p.inputs.map((inp) => (
                            <li key={inp}>{inp}</li>
                          ))}
                        </ul>
                        <p className="text-[10.5px] text-[#94A3B8] bg-[#0F1318] border border-[#1E2530] px-2.5 py-1.5 rounded-[2px]">
                          {p.highVsLow}
                        </p>
                        {p.calibrationAnchors && (
                          <div className="mt-2 pt-2 border-t border-[#1E2530] flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] font-mono">
                            <span className="text-[#34D399]">
                              <strong>High:</strong> {p.calibrationAnchors.high}
                            </span>
                            <span className="text-[#FCD34D]">
                              <strong>Mid:</strong> {p.calibrationAnchors.mid}
                            </span>
                            <span className="text-[#FDA4AF]">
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
              <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#8B98A9] border-b border-[#1E2530] pb-1">
                Core Scoring Concepts &amp; Formulas
              </h3>
              <div className="space-y-2.5">
                {conceptsList.map((c) => (
                  <article
                    key={c.id}
                    className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-3.5"
                  >
                    <div className="flex items-baseline gap-2 mb-1">
                      <h4 className="font-serif text-[16px] font-semibold text-[#F8FAFC]">{c.term}</h4>
                      {c.symbol && (
                        <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 bg-[#181F29] border border-[#2A3444] text-[#38BDF8] rounded-[2px]">
                          {c.symbol}
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-[#CBD5E1] leading-relaxed">{c.detail}</p>
                    {c.formula && (
                      <div className="mt-2 px-3 py-1.5 bg-[#0F1318] border border-[#222B37] font-mono text-[11px] text-[#FCD34D] rounded-[2px]">
                        {c.formula}
                      </div>
                    )}
                    {c.interpretation && (
                      <p className="mt-1.5 text-[11px] text-[#94A3B8]">
                        <strong className="text-[#E2E8F0]">How to read:</strong> {c.interpretation}
                      </p>
                    )}
                  </article>
                ))}
              </div>

              {!q && (
                <div className="pt-2">
                  <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#8B98A9] border-b border-[#1E2530] pb-1 mb-2.5">
                    The Four City Archetypes
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {ALL_ARCHETYPES.map((arch) => {
                      const def = ARCHETYPE_DEFINITIONS[arch];
                      const meta = ARCHETYPE_META[arch];
                      return (
                        <div
                          key={arch}
                          className="bg-[#12161C] border border-[#222B37] rounded-[2px] p-3"
                          style={{ borderTopWidth: '3px', borderTopColor: meta.color }}
                        >
                          <div className="flex items-baseline justify-between mb-1">
                            <span className="font-serif font-semibold text-[15px] text-[#F8FAFC]">
                              {def.label}
                            </span>
                          </div>
                          <p className="text-[11.5px] text-[#94A3B8] leading-relaxed">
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
              <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#8B98A9] border-b border-[#1E2530] pb-1">
                Raw Dossier &amp; Telemetry Fields
              </h3>
              <div className="bg-[#12161C] border border-[#222B37] rounded-[2px] divide-y divide-[#1A212C]">
                {telemetryList.map((t) => (
                  <div key={t.key} className="p-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                      <span className="font-semibold text-[13px] text-[#F8FAFC]">{t.label}</span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-[9.5px] uppercase px-1.5 py-0.5 rounded-[2px] ${
                            t.betterDirection === 'higher'
                              ? 'bg-[#34D399]/15 text-[#6EE7B7]'
                              : t.betterDirection === 'lower'
                                ? 'bg-[#38BDF8]/15 text-[#7DD3FC]'
                                : 'bg-[#1E2633] text-[#94A3B8]'
                          }`}
                        >
                          {t.betterDirection === 'higher'
                            ? 'Higher is better'
                            : t.betterDirection === 'lower'
                              ? 'Lower is better'
                              : 'Context proxy'}
                        </span>
                        <span className="font-mono text-[10px] text-[#8B98A9]">{t.source}</span>
                      </div>
                    </div>
                    <p className="text-[12px] text-[#CBD5E1] leading-relaxed">{t.detail}</p>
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
              <div className="text-center py-10 text-[13px] text-[#8B98A9]">
                No field definitions matched <span className="font-mono font-semibold text-[#F1F5F9]">"{search}"</span>.
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
