import { useMemo, useRef, useState } from 'react';
import { geoAlbersUsa, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import { LocateFixed, MapPin, Minus, Plus } from 'lucide-react';
import statesAtlas from 'us-atlas/states-10m.json';
import {
  ARCHETYPE_META,
  PILLAR_LABELS,
  type Archetype,
  type IncomeTier,
  type ScoredCity,
} from '../lib/scoring';

export type MapColorMode = 'archetype' | 'quality' | 'valueAlpha' | 'cost';

interface USMapProps {
  visibleCities: ScoredCity[];
  allCities: ScoredCity[];
  incomeTier: IncomeTier;
  selectedCityId: string | null;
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

// View presets in projected 975x580 SVG coordinates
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
    // Warm sand -> teal -> deep cobalt
    return t < 0.5
      ? lerpColor([217, 119, 6], [15, 118, 110], t * 2)
      : lerpColor([15, 118, 110], [30, 64, 175], (t - 0.5) * 2);
  }
  if (mode === 'valueAlpha') {
    const norm = Math.max(-1, Math.min(1, city.valueAlpha / Math.max(bounds.maxAbsAlpha, 1)));
    // Crimson (negative alpha) -> neutral stone -> emerald green (positive alpha)
    return norm < 0
      ? lerpColor([185, 28, 28], [168, 162, 158], norm + 1)
      : lerpColor([168, 162, 158], [21, 128, 61], norm);
  }
  // Monthly Carry cost ramp: sage -> amber -> deep crimson
  const t = (city.cost.monthlyTotal - bounds.minCost) / Math.max(bounds.maxCost - bounds.minCost, 1);
  return t < 0.5
    ? lerpColor([15, 118, 110], [217, 119, 6], t * 2)
    : lerpColor([217, 119, 6], [153, 27, 27], (t - 0.5) * 2);
}

export function USMap({
  visibleCities,
  allCities,
  incomeTier,
  selectedCityId,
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
      minQ: Math.min(...qualities, 45),
      maxQ: Math.max(...qualities, 90),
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
    // Draw lower-ranked first so top-ranked, Pareto, and selected cities sit on top
    out.sort((a, b) => {
      const aPri = (a.city.city_id === selectedCityId ? 1000 : 0) + (a.city.isPareto ? 200 : 0) - a.city.rank;
      const bPri = (b.city.city_id === selectedCityId ? 1000 : 0) + (b.city.isPareto ? 200 : 0) - b.city.rank;
      return aPri - bPri;
    });
    return out;
  }, [visibleCities, projection, selectedCityId]);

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

  // Greedy bounding-box label decluttering so dense metro corridors never overlap
  const visibleLabelIds = useMemo(() => {
    const placed = new Set<string>();
    if (!showLabels) return placed;

    const boxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    const padX = 3 * invScale;
    const padY = 2.5 * invScale;
    const charW = 5.4 * invScale;
    const labelH = 11.5 * invScale;

    // Higher-priority cities get label placement first
    const ordered = [...projectedCities].sort((a, b) => {
      const score = (c: ScoredCity) =>
        (c.city_id === selectedCityId ? 10000 : 0) +
        (c.city_id === hoveredCity?.city.city_id ? 5000 : 0) +
        (c.isPareto ? 500 : 0) -
        c.rank;
      return score(b.city) - score(a.city);
    });

    for (const { city, x, y } of ordered) {
      const isPinned =
        city.city_id === selectedCityId || city.city_id === hoveredCity?.city.city_id;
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
  }, [projectedCities, showLabels, zoom, invScale, selectedCityId, hoveredCity]);

  return (
    <section
      id="us-map-section"
      aria-label="United States Geographic Livability Map"
      className="bg-white border border-[#DDD8CE] rounded-[2px] flex flex-col"
    >
      {/* Map Header */}
      <div className="px-4 py-3 border-b border-[#EAE5DC] flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#1E40AF] shrink-0" />
            <h2 className="font-serif text-[17px] font-bold text-[#141413] tracking-[-0.01em]">
              U.S. Geographic Distribution
            </h2>
            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 bg-[#F2EFE8] border border-[#DDD8CE] text-[#57534E] rounded-[2px]">
              {projectedCities.length} cities · ${(incomeTier / 1000).toFixed(0)}k tier
            </span>
          </div>
          <p className="text-[11.5px] text-[#57534E] mt-0.5">
            Zoom into dense corridors (e.g. Northeast rail suburbs) or color by Quality, Value Alpha, or Monthly Carry.
          </p>
        </div>

        {/* Color Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#78716C]">
            Color by
          </span>
          <div
            role="group"
            aria-label="Map marker color encoding"
            className="inline-flex border border-[#C9C3B8] rounded-[2px] overflow-hidden bg-[#F9F7F2]"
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
                      ? 'bg-[#141413] text-[#F9F7F2] font-semibold'
                      : 'text-[#57534E] hover:text-[#141413] hover:bg-[#EFECE5]'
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
      <div className="px-4 py-1.5 border-b border-[#F0ECE3] bg-[#FCFBF8] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#78716C] mr-1">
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
                    ? 'bg-[#E6E0D3] text-[#141413] border-[#9E988C] font-semibold'
                    : 'bg-white text-[#57534E] border-[#DDD8CE] hover:border-[#9E988C] hover:text-[#141413]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Dynamic Color Legend + Labels Toggle */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] text-[#57534E]">
          {colorMode === 'archetype' && (
            <>
              {(['rail_suburb', 'mid_sized_city', 'lifestyle_uni'] as Archetype[]).map((arch) => (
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
                className="w-24 h-2 rounded-[1px] inline-block border border-[#DDD8CE]"
                style={{ background: 'linear-gradient(90deg, #D97706, #0F766E, #1E40AF)' }}
              />
              <span>{bounds.maxQ.toFixed(0)} Q</span>
            </div>
          )}
          {colorMode === 'valueAlpha' && (
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px]">
              <span className="text-[#B91C1C]">Overpriced (−α)</span>
              <span
                className="w-24 h-2 rounded-[1px] inline-block border border-[#DDD8CE]"
                style={{ background: 'linear-gradient(90deg, #B91C1C, #A8A29E, #15803D)' }}
              />
              <span className="text-[#15803D]">Undervalued (+α)</span>
            </div>
          )}
          {colorMode === 'cost' && (
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px]">
              <span>${(bounds.minCost / 1000).toFixed(1)}k</span>
              <span
                className="w-24 h-2 rounded-[1px] inline-block border border-[#DDD8CE]"
                style={{ background: 'linear-gradient(90deg, #0F766E, #D97706, #991B1B)' }}
              />
              <span>${(bounds.maxCost / 1000).toFixed(1)}k/mo</span>
            </div>
          )}

          <label className="inline-flex items-center gap-1.5 text-[10.5px] text-[#57534E] cursor-pointer select-none">
            <input
              id="toggle-map-labels"
              type="checkbox"
              checked={showLabels}
              onChange={(e) => setShowLabels(e.target.checked)}
              className="accent-[#141413] rounded-[2px]"
            />
            Labels
          </label>
        </div>
      </div>

      {/* SVG Map Canvas */}
      <div
        ref={containerRef}
        className="relative w-full bg-[#FAF8F4] overflow-hidden select-none"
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
          {/* Subtle ocean/paper backdrop */}
          <rect x={0} y={0} width={MAP_W} height={MAP_H} fill="#FAF8F4" />

          {/* US States */}
          <g>
            {statePaths.map((st) => (
              <path
                key={st.id}
                d={st.d}
                fill="#EFECE4"
                stroke="none"
              />
            ))}
          </g>

          {/* Interior State Borders */}
          <path
            d={interiorMeshPath}
            fill="none"
            stroke="#D2CCC0"
            strokeWidth={0.85 * invScale}
            strokeLinejoin="round"
          />

          {/* Outer National Coastline */}
          <path
            d={nationPath}
            fill="none"
            stroke="#B3ACA0"
            strokeWidth={1.1 * invScale}
            strokeLinejoin="round"
          />

          {/* City Markers */}
          <g>
            {projectedCities.map(({ city, x, y }) => {
              const isSelected = city.city_id === selectedCityId;
              const isCompared = compareSet.has(city.city_id);
              const isHovered = hoveredCity?.city.city_id === city.city_id;
              const baseR = isSelected
                ? 7.8
                : isHovered
                  ? 7.0
                  : city.isPareto || isCompared
                    ? 5.8
                    : 4.5;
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
                  {/* Generous hit target */}
                  <circle cx={x} cy={y} r={Math.max(10 * invScale, r + 4 * invScale)} fill="transparent" />

                  {city.isPareto && (
                    <circle
                      cx={x}
                      cy={y}
                      r={r + 2.6 * invScale}
                      fill="none"
                      stroke="#991B1B"
                      strokeWidth={1.3 * invScale}
                      strokeOpacity={0.9}
                    />
                  )}
                  {isCompared && (
                    <circle
                      cx={x}
                      cy={y}
                      r={r + 4.2 * invScale}
                      fill="none"
                      stroke="#141413"
                      strokeWidth={1.3 * invScale}
                      strokeDasharray={`${2 * invScale} ${2 * invScale}`}
                    />
                  )}
                  <circle
                    cx={x}
                    cy={y}
                    r={r}
                    fill={fill}
                    fillOpacity={isSelected || isHovered || city.isPareto ? 0.96 : 0.84}
                    stroke={isSelected || isHovered ? '#141413' : '#FAF8F4'}
                    strokeWidth={(isSelected || isHovered ? 1.8 : 1.05) * invScale}
                  />

                  {showCityLabel && (
                    <text
                      x={x + (r + 3.2 * invScale)}
                      y={y + 3 * invScale}
                      fontSize={9.6 * invScale}
                      fontWeight={city.isPareto || isSelected ? 600 : 500}
                      fill={city.isPareto ? '#7F1D1D' : '#141413'}
                      style={{
                        pointerEvents: 'none',
                        userSelect: 'none',
                        paintOrder: 'stroke',
                        stroke: '#FAF8F4',
                        strokeWidth: 2.8 * invScale,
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
        <div className="absolute bottom-3 right-3 flex flex-col gap-1 bg-white/95 border border-[#C9C3B8] rounded-[2px] p-1 shadow-sm">
          <button
            id="btn-map-zoom-in"
            type="button"
            onClick={() => adjustZoom(1.45)}
            aria-label="Zoom in map"
            title="Zoom in"
            className="p-1 text-[#57534E] hover:text-[#141413] hover:bg-[#F2EFE8] rounded-[2px] cursor-pointer"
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
            className="p-1 text-[#57534E] hover:text-[#141413] hover:bg-[#F2EFE8] disabled:opacity-35 rounded-[2px] cursor-pointer"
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
            className="p-1 text-[#57534E] hover:text-[#141413] hover:bg-[#F2EFE8] disabled:opacity-35 rounded-[2px] cursor-pointer border-t border-[#EAE5DC]"
          >
            <LocateFixed className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Zoom hint when zoomed */}
        {zoom > 1.05 && (
          <div className="absolute bottom-3 left-3 px-2 py-0.5 bg-white/90 border border-[#DDD8CE] rounded-[2px] text-[10px] font-mono text-[#57534E] pointer-events-none">
            {zoom.toFixed(1)}× · Drag to pan
          </div>
        )}

        {/* Editorial Hover Card with City Photo */}
        {hoveredCity && (
          <div
            style={{ left: hoveredCity.left, top: hoveredCity.top, width: 248 }}
            className="absolute z-20 pointer-events-none bg-[#141413] text-[#F9F7F2] rounded-[2px] shadow-xl border border-[#2F2E2C] overflow-hidden"
          >
            {hoveredCity.city.photo?.thumb_url && (
              <div className="w-full h-24 bg-[#222120] overflow-hidden relative">
                <img
                  src={hoveredCity.city.photo.thumb_url}
                  alt={`${hoveredCity.city.name}, ${hoveredCity.city.state}`}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#141413]/85 via-transparent to-transparent" />
                <div className="absolute bottom-1.5 left-2.5 right-2.5 flex items-baseline justify-between gap-2">
                  <span className="font-serif font-bold text-[14px] text-white leading-tight truncate">
                    {hoveredCity.city.name}, {hoveredCity.city.state}
                  </span>
                  <span className="font-mono text-[10px] text-[#E7E5E4] shrink-0">
                    #{hoveredCity.city.rank}
                  </span>
                </div>
              </div>
            )}
            <div className="px-2.5 py-2">
              {!hoveredCity.city.photo?.thumb_url && (
                <div className="flex items-baseline justify-between gap-2 border-b border-[#2F2E2C] pb-1 mb-1.5">
                  <span className="font-serif font-bold text-[13.5px]">
                    {hoveredCity.city.name}, {hoveredCity.city.state}
                  </span>
                  <span className="font-mono text-[10px] text-[#A8A29E]">#{hoveredCity.city.rank}</span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5 num font-mono text-[11px] mb-1.5">
                <div>
                  <div className="text-[9px] uppercase text-[#A8A29E]">Quality Q</div>
                  <div className="font-semibold text-[12.5px]">
                    {hoveredCity.city.quality.toFixed(1)}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] uppercase text-[#A8A29E]">Carry/mo</div>
                  <div className="font-semibold text-[12.5px]">
                    ${hoveredCity.city.cost.monthlyTotal.toLocaleString('en-US')}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] uppercase text-[#A8A29E]">Alpha α</div>
                  <div
                    className={`font-semibold text-[12.5px] ${
                      hoveredCity.city.valueAlpha >= 0 ? 'text-[#4ADE80]' : 'text-[#F87171]'
                    }`}
                  >
                    {hoveredCity.city.valueAlpha >= 0 ? '+' : ''}
                    {hoveredCity.city.valueAlpha.toFixed(1)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] text-[#D6D3D1] border-t border-[#2F2E2C] pt-1">
                <span>{ARCHETYPE_META[hoveredCity.city.archetype].shortLabel}</span>
                <span className="text-[#A8A29E]">
                  Top: <strong className="text-white">{PILLAR_LABELS[hoveredCity.city.topPillar].short}</strong>
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
