import { useMemo, useRef, useState } from 'react';
import { geoAlbersUsa, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import { LocateFixed, MapPin, Minus, Plus } from 'lucide-react';
import statesAtlas from 'us-atlas/states-10m.json';
import {
  ALL_ARCHETYPES,
  ARCHETYPE_META,
  PILLAR_LABELS,
  type IncomeTier,
  type ScoredCity,
} from '../lib/scoring';

export type MapColorMode = 'archetype' | 'quality' | 'valueAlpha' | 'cost';

interface USMapProps {
  visibleCities: ScoredCity[];
  allCities: ScoredCity[];
  incomeTier: IncomeTier;
  selectedCityId: string | null;
  hoveredCityId: string | null;
  compareIds: string[];
  onSelectCity: (city: ScoredCity) => void;
}

interface RegionPreset {
  id: string;
  label: string;
  scale: number;
  cx: number;
  cy: number;
}

const MAP_W = 975;
const MAP_H = 580;

const REGION_PRESETS: RegionPreset[] = [
  { id: 'us', label: 'All U.S.', scale: 1, cx: MAP_W / 2, cy: MAP_H / 2 },
  { id: 'ne', label: 'Northeast', scale: 4.1, cx: 828, cy: 205 },
  { id: 'mw', label: 'Midwest', scale: 2.4, cx: 615, cy: 225 },
  { id: 'south', label: 'South', scale: 2.2, cx: 685, cy: 385 },
  { id: 'west', label: 'West', scale: 2.1, cx: 230, cy: 255 },
];

function lerpColor(a: [number, number, number], b: [number, number, number], t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * clamped);
  const g = Math.round(a[1] + (b[1] - a[1]) * clamped);
  const bl = Math.round(a[2] + (b[2] - a[2]) * clamped);
  return `rgb(${r}, ${g}, ${bl})`;
}

function getMarkerColor(
  city: ScoredCity,
  mode: MapColorMode,
  bounds: { minQ: number; maxQ: number; minCost: number; maxCost: number; maxAbsAlpha: number }
): string {
  if (mode === 'archetype') {
    return ARCHETYPE_META[city.archetype].color;
  }
  if (mode === 'quality') {
    const t = (city.quality - bounds.minQ) / Math.max(bounds.maxQ - bounds.minQ, 1);
    // Warm amber -> bright emerald -> electric cyan
    return t < 0.5
      ? lerpColor([245, 158, 11], [52, 211, 153], t * 2)
      : lerpColor([52, 211, 153], [56, 189, 248], (t - 0.5) * 2);
  }
  if (mode === 'valueAlpha') {
    const norm = Math.max(-1, Math.min(1, city.valueAlpha / Math.max(bounds.maxAbsAlpha, 1)));
    // Coral-rose (negative alpha) -> cool slate -> emerald (positive alpha)
    return norm < 0
      ? lerpColor([251, 113, 133], [148, 163, 184], norm + 1)
      : lerpColor([148, 163, 184], [52, 211, 153], norm);
  }
  // Monthly Carry cost ramp: emerald -> warm amber -> coral-rose
  const t = (city.cost.monthlyTotal - bounds.minCost) / Math.max(bounds.maxCost - bounds.minCost, 1);
  return t < 0.5
    ? lerpColor([52, 211, 153], [245, 158, 11], t * 2)
    : lerpColor([245, 158, 11], [251, 113, 133], (t - 0.5) * 2);
}

export function USMap({
  visibleCities,
  allCities,
  incomeTier,
  selectedCityId,
  hoveredCityId,
  compareIds,
  onSelectCity,
}: USMapProps) {
  const [colorMode, setColorMode] = useState<MapColorMode>('archetype');
  const [activeRegion, setActiveRegion] = useState<string>('us');
  const [zoom, setZoom] = useState<number>(1);
  const [center, setCenter] = useState<{ x: number; y: number }>({ x: MAP_W / 2, y: MAP_H / 2 });
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [hoveredCity, setHoveredCity] = useState<{
    city: ScoredCity;
    left: number;
    top: number;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origCenterX: number;
    origCenterY: number;
  } | null>(null);

  const handleMarkerHover = (city: ScoredCity, e: React.MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    const cardW = 248;
    const left = relX + 16 + cardW > rect.width ? Math.max(8, relX - cardW - 14) : relX + 16;
    const top = relY > rect.height - 170 ? Math.max(8, relY - 155) : Math.max(8, relY - 14);
    setHoveredCity({ city, left, top });
  };

  const compareSet = useMemo(() => new Set(compareIds), [compareIds]);

  const { statePaths, interiorMeshPath, nationPath, projection } = useMemo(() => {
    const topo = statesAtlas as unknown as Topology<{
      states: GeometryCollection;
      nation: GeometryCollection;
    }>;
    const statesGeo = feature(topo, topo.objects.states);
    const nationGeo = feature(topo, topo.objects.nation);
    const interiorBorders = mesh(topo, topo.objects.states, (a, b) => a !== b);

    const proj = geoAlbersUsa().scale(1240).translate([MAP_W / 2, MAP_H / 2 + 8]);
    const pathGen = geoPath(proj);

    const paths = statesGeo.features.map((f) => ({
      id: String(f.id ?? ''),
      d: pathGen(f) ?? '',
    }));

    return {
      statePaths: paths,
      interiorMeshPath: pathGen(interiorBorders) ?? '',
      nationPath: pathGen(nationGeo) ?? '',
      projection: proj,
    };
  }, []);

  const bounds = useMemo(() => {
    const qualities = allCities.map((c) => c.quality);
    const costs = allCities.map((c) => c.cost.monthlyTotal);
    const alphas = allCities.map((c) => Math.abs(c.valueAlpha));
    return {
      minQ: Math.min(...qualities),
      maxQ: Math.max(...qualities),
      minCost: Math.min(...costs, 2000),
      maxCost: Math.max(...costs, 11000),
      maxAbsAlpha: Math.max(...alphas, 10),
    };
  }, [allCities]);

  const projectedCities = useMemo(() => {
    const out: Array<{ city: ScoredCity; x: number; y: number }> = [];
    for (const city of visibleCities) {
      const pt = projection([city.lon, city.lat]);
      if (!pt) continue;
      out.push({ city, x: pt[0], y: pt[1] });
    }
    out.sort((a, b) => {
      const aPri =
        (a.city.city_id === selectedCityId || a.city.city_id === hoveredCityId ? 1000 : 0) +
        (a.city.isPareto ? 200 : 0) -
        a.city.rank;
      const bPri =
        (b.city.city_id === selectedCityId || b.city.city_id === hoveredCityId ? 1000 : 0) +
        (b.city.isPareto ? 200 : 0) -
        b.city.rank;
      return aPri - bPri;
    });
    return out;
  }, [visibleCities, projection, selectedCityId, hoveredCityId]);

  const clampCenter = (cx: number, cy: number, nextZoom: number) => {
    if (nextZoom <= 1.01) return { x: MAP_W / 2, y: MAP_H / 2 };
    const halfW = MAP_W / (2 * nextZoom);
    const halfH = MAP_H / (2 * nextZoom);
    return {
      x: Math.max(halfW, Math.min(MAP_W - halfW, cx)),
      y: Math.max(halfH, Math.min(MAP_H - halfH, cy)),
    };
  };

  const applyRegion = (preset: RegionPreset) => {
    setActiveRegion(preset.id);
    setZoom(preset.scale);
    setCenter(clampCenter(preset.cx, preset.cy, preset.scale));
  };

  const adjustZoom = (factor: number) => {
    setActiveRegion('custom');
    setZoom((prev) => {
      const next = Math.max(1, Math.min(8, Number((prev * factor).toFixed(2))));
      setCenter((c) => clampCenter(c.x, c.y, next));
      if (next <= 1.01) setActiveRegion('us');
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (zoom <= 1.01) return;
    if ((e.target as HTMLElement).closest('[data-city-marker="true"]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origCenterX: center.x,
      origCenterY: center.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragStateRef.current;
    if (!drag || !drag.dragging) return;
    const svgRect = e.currentTarget.getBoundingClientRect();
    const dxSvg = ((e.clientX - drag.startX) / Math.max(svgRect.width, 1)) * (MAP_W / zoom);
    const dySvg = ((e.clientY - drag.startY) / Math.max(svgRect.height, 1)) * (MAP_H / zoom);
    setActiveRegion('custom');
    setCenter(clampCenter(drag.origCenterX - dxSvg, drag.origCenterY - dySvg, zoom));
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const vbW = MAP_W / zoom;
  const vbH = MAP_H / zoom;
  const vbX = center.x - vbW / 2;
  const vbY = center.y - vbH / 2;
  const invScale = 1 / Math.sqrt(zoom);

  const visibleLabelIds = useMemo(() => {
    const placed = new Set<string>();
    if (!showLabels) return placed;

    const boxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    const padX = 3 * invScale;
    const padY = 2.5 * invScale;
    const charW = 5.4 * invScale;
    const labelH = 11.5 * invScale;

    const ordered = [...projectedCities].sort((a, b) => {
      const score = (c: ScoredCity) =>
        (c.city_id === selectedCityId ? 10000 : 0) +
        (c.city_id === hoveredCity?.city.city_id || c.city_id === hoveredCityId ? 5000 : 0) +
        (c.isPareto ? 500 : 0) -
        c.rank;
      return score(b.city) - score(a.city);
    });

    for (const { city, x, y } of ordered) {
      const isPinned =
        city.city_id === selectedCityId ||
        city.city_id === hoveredCity?.city.city_id ||
        city.city_id === hoveredCityId;
      const eligible = isPinned || (zoom >= 2.2 ? true : city.isPareto || city.rank <= 6);
      if (!eligible) continue;

      const x1 = x + 7 * invScale;
      const x2 = x1 + city.name.length * charW + padX;
      const y1 = y - labelH / 2 - padY;
      const y2 = y + labelH / 2 + padY;

      const overlaps =
        !isPinned &&
        boxes.some((b) => !(x2 < b.x1 || x1 > b.x2 || y2 < b.y1 || y1 > b.y2));

      if (!overlaps) {
        placed.add(city.city_id);
        boxes.push({ x1, y1, x2, y2 });
      }
    }
    return placed;
  }, [projectedCities, showLabels, zoom, invScale, selectedCityId, hoveredCity, hoveredCityId]);

  return (
    <section
      id="us-map-section"
      aria-label="United States Geographic Livability Map"
      className="bg-[#12161C] border border-[#222B37] rounded-[2px] flex flex-col"
    >
      {/* Map Header */}
      <div className="px-4 py-3 border-b border-[#1E2530] flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#38BDF8] shrink-0" />
            <h2 className="font-serif text-[18px] font-semibold text-[#F1F5F9] tracking-[-0.015em]">
              U.S. Geographic Distribution
            </h2>
            <span className="num text-[10px] font-mono uppercase px-1.5 py-0.5 bg-[#181F29] border border-[#283242] text-[#94A3B8] rounded-[2px]">
              {projectedCities.length} cities · ${(incomeTier / 1000).toFixed(0)}k tier
            </span>
          </div>
          <p className="text-[11.5px] text-[#8B98A9] mt-0.5">
            Zoom into dense corridors (e.g. Northeast rail suburbs) or color by Quality, Value Alpha, or Monthly Carry.
          </p>
        </div>

        {/* Color Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#8B98A9]">
            Color by
          </span>
          <div
            role="group"
            aria-label="Map marker color encoding"
            className="inline-flex border border-[#2A3444] rounded-[2px] overflow-hidden bg-[#0E1217]"
          >
            {(
              [
                { id: 'archetype', label: 'Archetype' },
                { id: 'quality', label: 'Quality Q' },
                { id: 'valueAlpha', label: 'Alpha α' },
                { id: 'cost', label: 'Carry / mo' },
              ] as const
            ).map((m) => {
              const active = colorMode === m.id;
              return (
                <button
                  key={m.id}
                  id={`map-color-${m.id}`}
                  type="button"
                  onClick={() => setColorMode(m.id)}
                  className={`px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F1F5F9] text-[#0B0E11] font-semibold'
                      : 'text-[#8B98A9] hover:text-[#F1F5F9] hover:bg-[#1A212C]'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Regional Zoom Strip + Legend */}
      <div className="px-4 py-1.5 border-b border-[#1E2530] bg-[#0F1318] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#64748B] mr-1">
            Focus:
          </span>
          {REGION_PRESETS.map((preset) => {
            const active = activeRegion === preset.id;
            return (
              <button
                key={preset.id}
                id={`map-region-${preset.id}`}
                type="button"
                onClick={() => applyRegion(preset)}
                className={`px-2 py-0.5 text-[10.5px] rounded-[2px] border transition-colors cursor-pointer ${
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

        {/* Dynamic Color Legend + Labels Toggle */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] text-[#94A3B8]">
          {colorMode === 'archetype' && (
            <>
              {ALL_ARCHETYPES.map((arch) => (
                <span key={arch} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full inline-block"
                    style={{ backgroundColor: ARCHETYPE_META[arch].color }}
                  />
                  {ARCHETYPE_META[arch].label}
                </span>
              ))}
            </>
          )}
          {colorMode === 'quality' && (
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px]">
              <span>{bounds.minQ.toFixed(0)}</span>
              <span
                className="w-24 h-2 rounded-[1px] inline-block border border-[#252E3B]"
                style={{ background: 'linear-gradient(90deg, #F59E0B, #34D399, #38BDF8)' }}
              />
              <span>{bounds.maxQ.toFixed(0)} Q</span>
            </div>
          )}
          {colorMode === 'valueAlpha' && (
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px]">
              <span className="text-[#FB7185]">Overpriced (−α)</span>
              <span
                className="w-24 h-2 rounded-[1px] inline-block border border-[#252E3B]"
                style={{ background: 'linear-gradient(90deg, #FB7185, #94A3B8, #34D399)' }}
              />
              <span className="text-[#34D399]">Undervalued (+α)</span>
            </div>
          )}
          {colorMode === 'cost' && (
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px]">
              <span>${(bounds.minCost / 1000).toFixed(1)}k</span>
              <span
                className="w-24 h-2 rounded-[1px] inline-block border border-[#252E3B]"
                style={{ background: 'linear-gradient(90deg, #34D399, #F59E0B, #FB7185)' }}
              />
              <span>${(bounds.maxCost / 1000).toFixed(1)}k/mo</span>
            </div>
          )}

          <label className="inline-flex items-center gap-1.5 text-[10.5px] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer select-none">
            <input
              id="toggle-map-labels"
              type="checkbox"
              checked={showLabels}
              onChange={(e) => setShowLabels(e.target.checked)}
              className="accent-[#38BDF8] rounded-[2px] cursor-pointer"
            />
            Labels
          </label>
        </div>
      </div>

      {/* Dark Cartographic SVG Map Canvas */}
      <div
        ref={containerRef}
        className="relative w-full bg-[#0C1016] overflow-hidden select-none"
        style={{ aspectRatio: '975 / 540', maxHeight: '470px' }}
      >
        <svg
          id="us-choropleth-svg"
          viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
          className={`w-full h-full block ${zoom > 1.01 ? 'cursor-grab active:cursor-grabbing' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onMouseLeave={() => setHoveredCity(null)}
        >
          {/* Obsidian ocean backdrop */}
          <rect x={0} y={0} width={MAP_W} height={MAP_H} fill="#0C1016" />

          {/* US States */}
          <g>
            {statePaths.map((st) => (
              <path
                key={st.id}
                d={st.d}
                fill="#171F2A"
                stroke="none"
              />
            ))}
          </g>

          {/* Interior State Borders */}
          <path
            d={interiorMeshPath}
            fill="none"
            stroke="#283345"
            strokeWidth={0.85 * invScale}
            strokeLinejoin="round"
          />

          {/* Outer National Coastline */}
          <path
            d={nationPath}
            fill="none"
            stroke="#3B4A61"
            strokeWidth={1.1 * invScale}
            strokeLinejoin="round"
          />

          {/* City Markers */}
          <g>
            {projectedCities.map(({ city, x, y }) => {
              const isSelected = city.city_id === selectedCityId;
              const isCompared = compareSet.has(city.city_id);
              const isHovered =
                hoveredCity?.city.city_id === city.city_id || city.city_id === hoveredCityId;
              const baseR = isSelected
                ? 7.8
                : isHovered
                  ? 7.0
                  : city.isPareto || isCompared
                    ? 5.6
                    : 4.3;
              const r = baseR * invScale;
              const fill = getMarkerColor(city, colorMode, bounds);
              const showCityLabel = visibleLabelIds.has(city.city_id);

              return (
                <g
                  key={city.city_id}
                  data-city-marker="true"
                  data-city-id={city.city_id}
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectCity(city);
                  }}
                  onMouseEnter={(e) => handleMarkerHover(city, e)}
                  onMouseMove={(e) => handleMarkerHover(city, e)}
                  onMouseLeave={() => setHoveredCity(null)}
                >
                  <circle cx={x} cy={y} r={Math.max(10 * invScale, r + 4 * invScale)} fill="transparent" />

                  {isHovered && (
                    <circle
                      cx={x}
                      cy={y}
                      r={r + 5.5 * invScale}
                      fill={fill}
                      fillOpacity={0.2}
                      stroke={fill}
                      strokeWidth={1.2 * invScale}
                    />
                  )}

                  {city.isPareto && (
                    <circle
                      cx={x}
                      cy={y}
                      r={r + 2.6 * invScale}
                      fill="none"
                      stroke="#FB7185"
                      strokeWidth={1.3 * invScale}
                      strokeOpacity={0.92}
                    />
                  )}
                  {isCompared && (
                    <circle
                      cx={x}
                      cy={y}
                      r={r + 4.2 * invScale}
                      fill="none"
                      stroke="#F1F5F9"
                      strokeWidth={1.3 * invScale}
                      strokeDasharray={`${2 * invScale} ${2 * invScale}`}
                    />
                  )}
                  <circle
                    cx={x}
                    cy={y}
                    r={r}
                    fill={fill}
                    fillOpacity={isSelected || isHovered || city.isPareto ? 0.98 : 0.85}
                    stroke={isSelected || isHovered ? '#F8FAFC' : '#0C1016'}
                    strokeWidth={(isSelected || isHovered ? 1.8 : 1.05) * invScale}
                  />

                  {showCityLabel && (
                    <text
                      x={x + (r + 3.2 * invScale)}
                      y={y + 3 * invScale}
                      fontSize={9.6 * invScale}
                      fontWeight={city.isPareto || isSelected || isHovered ? 600 : 500}
                      fill={isSelected || isHovered ? '#F8FAFC' : city.isPareto ? '#FDA4AF' : '#CBD5E1'}
                      style={{
                        pointerEvents: 'none',
                        userSelect: 'none',
                        paintOrder: 'stroke',
                        stroke: '#0C1016',
                        strokeWidth: 3 * invScale,
                        strokeLinejoin: 'round',
                      }}
                    >
                      {city.name}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Compact Zoom Controls (Bottom-Right) */}
        <div className="absolute bottom-3 right-3 flex flex-col gap-1 bg-[#12161C]/95 border border-[#2A3444] rounded-[2px] p-1 shadow-lg">
          <button
            id="btn-map-zoom-in"
            type="button"
            onClick={() => adjustZoom(1.45)}
            aria-label="Zoom in map"
            title="Zoom in"
            className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E2633] rounded-[2px] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            id="btn-map-zoom-out"
            type="button"
            onClick={() => adjustZoom(1 / 1.45)}
            disabled={zoom <= 1.01}
            aria-label="Zoom out map"
            title="Zoom out"
            className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E2633] disabled:opacity-30 rounded-[2px] cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            id="btn-map-zoom-reset"
            type="button"
            onClick={() => applyRegion(REGION_PRESETS[0])}
            disabled={zoom <= 1.01}
            aria-label="Reset map view"
            title="Reset to full U.S."
            className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E2633] disabled:opacity-30 rounded-[2px] cursor-pointer border-t border-[#222B37]"
          >
            <LocateFixed className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Zoom hint when zoomed */}
        {zoom > 1.05 && (
          <div className="absolute bottom-3 left-3 px-2 py-0.5 bg-[#12161C]/90 border border-[#2A3444] rounded-[2px] text-[10px] font-mono text-[#94A3B8] pointer-events-none">
            {zoom.toFixed(1)}× · Drag to pan
          </div>
        )}

        {/* Editorial Hover Card with City Photo */}
        {hoveredCity && (
          <div
            style={{ left: hoveredCity.left, top: hoveredCity.top, width: 248 }}
            className="absolute z-20 pointer-events-none bg-[#090C10] text-[#F1F5F9] rounded-[2px] shadow-2xl border border-[#334155] overflow-hidden"
          >
            {hoveredCity.city.photo?.thumb_url && (
              <div className="w-full h-24 bg-[#161B22] overflow-hidden relative">
                <img
                  src={hoveredCity.city.photo.thumb_url}
                  alt={`${hoveredCity.city.name}, ${hoveredCity.city.state}`}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#090C10]/90 via-transparent to-transparent" />
                <div className="absolute bottom-1.5 left-2.5 right-2.5 flex items-baseline justify-between gap-2">
                  <span className="font-serif font-semibold text-[15px] text-white leading-tight truncate">
                    {hoveredCity.city.name}, {hoveredCity.city.state}
                  </span>
                  <span className="font-mono text-[10px] text-[#CBD5E1] shrink-0">
                    #{hoveredCity.city.rank}
                  </span>
                </div>
              </div>
            )}
            <div className="px-2.5 py-2">
              {!hoveredCity.city.photo?.thumb_url && (
                <div className="flex items-baseline justify-between gap-2 border-b border-[#1E2633] pb-1 mb-1.5">
                  <span className="font-serif font-semibold text-[14px]">
                    {hoveredCity.city.name}, {hoveredCity.city.state}
                  </span>
                  <span className="font-mono text-[10px] text-[#8B98A9]">#{hoveredCity.city.rank}</span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5 num font-mono text-[11px] mb-1.5">
                <div>
                  <div className="text-[9px] uppercase text-[#8B98A9]">Quality Q</div>
                  <div className="font-semibold text-[12.5px] text-[#F8FAFC]">
                    {hoveredCity.city.quality.toFixed(1)}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] uppercase text-[#8B98A9]">Carry/mo</div>
                  <div className="font-semibold text-[12.5px] text-[#F8FAFC]">
                    ${hoveredCity.city.cost.monthlyTotal.toLocaleString('en-US')}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] uppercase text-[#8B98A9]">
                    Alpha <span className="normal-case">α</span>
                  </div>
                  <div
                    className={`font-semibold text-[12.5px] ${
                      hoveredCity.city.valueAlpha >= 0 ? 'text-[#34D399]' : 'text-[#FB7185]'
                    }`}
                  >
                    {hoveredCity.city.valueAlpha >= 0 ? '+' : ''}
                    {hoveredCity.city.valueAlpha.toFixed(1)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] text-[#CBD5E1] border-t border-[#1E2633] pt-1">
                <span>{ARCHETYPE_META[hoveredCity.city.archetype].shortLabel}</span>
                <span className="text-[#8B98A9]">
                  Top: <strong className="text-[#F8FAFC]">{PILLAR_LABELS[hoveredCity.city.topPillar].short}</strong>
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
