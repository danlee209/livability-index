import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle } from 'lucide-react';

interface InfoTooltipProps {
  title: string;
  body: string;
  meta?: string;
  formula?: string;
  anchors?: { high: string; mid: string; low: string };
  size?: 'xs' | 'sm';
  ariaLabel?: string;
}

export function InfoTooltip({
  title,
  body,
  meta,
  formula,
  anchors,
  size = 'xs',
  ariaLabel,
}: InfoTooltipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placement: 'top' | 'bottom' } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const tooltipId = useId();

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tooltipWidth = 280;
    const margin = 10;

    const placeAbove = rect.top > 180;
    const top = placeAbove ? rect.top - 8 : rect.bottom + 8;

    let left = rect.left + rect.width / 2 - tooltipWidth / 2;
    if (left < margin) left = margin;
    if (left + tooltipWidth > window.innerWidth - margin) {
      left = window.innerWidth - tooltipWidth - margin;
    }

    setCoords({
      top,
      left,
      placement: placeAbove ? 'top' : 'bottom',
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const handleScrollOrResize = () => updatePosition();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel ?? `Definition of ${title}`}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={() => {
          updatePosition();
          setOpen(true);
        }}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => {
          updatePosition();
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.stopPropagation();
          updatePosition();
          setOpen((prev) => !prev);
        }}
        className="inline-flex items-center justify-center text-[#8C867B] hover:text-[#141413] focus:text-[#141413] focus:outline-none transition-colors cursor-help shrink-0 align-middle"
      >
        <HelpCircle className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-3 h-3'} />
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id={tooltipId}
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: 280,
              transform: coords.placement === 'top' ? 'translateY(-100%)' : 'none',
              zIndex: 9999,
            }}
            className="pointer-events-none bg-[#141413] text-[#F9F7F2] px-3 py-2.5 rounded-[2px] shadow-xl border border-[#2F2E2C] text-left"
          >
            <div className="flex items-baseline justify-between gap-2 border-b border-[#2F2E2C] pb-1 mb-1.5">
              <span className="font-serif font-semibold text-[12.5px] text-white leading-tight">
                {title}
              </span>
              {meta && (
                <span className="font-mono text-[9.5px] uppercase text-[#A8A29E] shrink-0">
                  {meta}
                </span>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-[#E7E5E4]">{body}</p>
            {formula && (
              <div className="mt-1.5 px-2 py-1 bg-[#222120] border border-[#343330] rounded-[2px] font-mono text-[10px] text-[#FDE68A] break-words">
                {formula}
              </div>
            )}
            {anchors && (
              <div className="mt-1.5 pt-1.5 border-t border-[#2F2E2C] text-[10px] space-y-0.5 text-[#D6D3D1]">
                <div className="uppercase font-mono text-[9px] text-[#A8A29E] tracking-wider">
                  Calibration Anchors
                </div>
                <div>
                  <span className="text-[#4ADE80] font-semibold">High:</span> {anchors.high}
                </div>
                <div>
                  <span className="text-[#FDE68A] font-semibold">Mid:</span> {anchors.mid}
                </div>
                <div>
                  <span className="text-[#FCA5A5] font-semibold">Low:</span> {anchors.low}
                </div>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
