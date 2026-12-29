import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geoAlbersUsa, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import { LocateFixed, MapPin, Minus, Mouse, Plus, Sparkles } from 'lucide-react';
import statesAtlas from 'us-atlas/states-10m.json';
import {
  ALL_ARCHETYPES,
  ARCHETYPE_META,
  PILLAR_LABELS,
  type IncomeTier,
  type ScoredCity,
} from '../lib/scoring';

export type MapColorMode = 'archetype' | 'quality' | 'valueAlpha' | 'cost';
export type MapSizeMode = 'quality' | 'valueAlpha' | 'cost' | 'uniform';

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

interface StateShape {
  id: string;
  name: string;
  d: string;
  bounds: [[number, number], [number, number]];
}

const MAP_W = 975;
const MAP_H = 580;

const REGION_PRESETS: RegionPreset[] = [
  { id: 'us', label: 'All U.S.', scale: 1, cx: MAP_W / 2, cy: MAP_H / 2 },
  { id: 'ne', label: 'Northeast', scale: 4.1, cx: 828, cy: 205 },
  { id: 'nycnj', label: 'NYC–NJ', scale: 7.2, cx: 816, cy: 214 },
  { id: 'bay', label: 'Bay Area', scale: 7.2, cx: 120, cy: 252 },
  { id: 'mw', label: 'Midwest', scale: 2.5, cx: 615, cy: 225 },
  { id: 'south', label: 'South', scale: 2.3, cx: 685, cy: 385 },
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
    return t < 0.5
      ? lerpColor([245, 158, 11], [52, 211, 153], t * 2)
      : lerpColor([52, 211, 153], [56, 189, 248], (t - 0.5) * 2);
  }
  if (mode === 'valueAlpha') {
    const norm = Math.max(-1, Math.min(1, city.valueAlpha / Math.max(bounds.maxAbsAlpha, 1)));
    return norm < 0
      ? lerpColor([251, 113, 133], [148, 163, 184], norm + 1)
      : lerpColor([148, 163, 184], [52, 211, 153], norm);
  }
  const t = (city.cost.monthlyTotal - bounds.minCost) / Math.max(bounds.maxCost - bounds.minCost, 1);
  return t < 0.5
    ? lerpColor([52, 211, 153], [245, 158, 11], t * 2)
    : lerpColor([245, 158, 11], [251, 113, 133], (t - 0.5) * 2);
}

function getBaseRadius(
  city: ScoredCity,
  sizeMode: MapSizeMode,
  bounds: { minQ: number; maxQ: number; minCost: number; maxCost: number; maxAbsAlpha: number }
): number {
  if (sizeMode === 'uniform') {
    return city.isPareto ? 5.6 : 4.3;
  }
  let t = 0.5;
  if (sizeMode === 'quality') {
    t = (city.quality - bounds.minQ) / Math.max(bounds.maxQ - bounds.minQ, 1);
  } else if (sizeMode === 'valueAlpha') {
    t = Math.max(0, city.valueAlpha) / Math.max(bounds.maxAbsAlpha, 1);
  } else {
    t = (city.cost.monthlyTotal - bounds.minCost) / Math.max(bounds.maxCost - bounds.minCost, 1);
  }
  const clamped = Math.max(0, Math.min(1, t));
  return 3.2 + Math.pow(clamped, 1.15) * 5.8;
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
  const [sizeMode, setSizeMode] = useState<MapSizeMode>('quality');
  const [activeRegion, setActiveRegion] = useState<string>('us');
  const [focusedState, setFocusedState] = useState<string | null>(null);
  const [hoveredStateId, setHoveredStateId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [center, setCenter] = useState<{ x: number; y: number }>({ x: MAP_W / 2, y: MAP_H / 2 });
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [showArcs, setShowArcs] = useState<boolean>(true);
  const [scrollZoomEnabled, setScrollZoomEnabled] = useState<boolean>(false);
  const [hoveredCity, setHoveredCity] = useState<{
    city: ScoredCity;
    left: number;
    top: number;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const cameraRef = useRef<{ zoom: number; cx: number; cy: number }>({
    zoom: 1,
    cx: MAP_W / 2,
    cy: MAP_H / 2,
  });
  const dragStateRef = useRef<{
    dragging: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origCenterX: number;
    origCenterY: number;
  } | null>(null);

  const clampCenter = useCallback((cx: number, cy: number, nextZoom: number) => {
    if (nextZoom <= 1.01) return { x: MAP_W / 2, y: MAP_H / 2 };
    const halfW = MAP_W / (2 * nextZoom);
    const halfH = MAP_H / (2 * nextZoom);
    return {
      x: Math.max(halfW, Math.min(MAP_W - halfW, cx)),
      y: Math.max(halfH, Math.min(MAP_H - halfH, cy)),
    };
  }, []);

  const setCameraImmediate = useCallback(
    (nextZoom: number, nextCx: number, nextCy: number) => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      const clampedZoom = Math.max(1, Math.min(10, nextZoom));
      const clamped = clampCenter(nextCx, nextCy, clampedZoom);
      cameraRef.current = { zoom: clampedZoom, cx: clamped.x, cy: clamped.y };
      setZoom(clampedZoom);
      setCenter(clamped);
    },
    [clampCenter]
  );

  const animateCameraTo = useCallback(
    (targetZoom: number, targetCx: number, targetCy: number, durationMs = 300) => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
      const clampedZoom = Math.max(1, Math.min(10, targetZoom));
      const target = clampCenter(targetCx, targetCy, clampedZoom);
      const start = { ...cameraRef.current };
      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        // Smooth cubic-out easing
        const ease = 1 - Math.pow(1 - t, 3);
        const curZoom = start.zoom + (clampedZoom - start.zoom) * ease;
        const curCx = start.cx + (target.x - start.cx) * ease;
        const curCy = start.cy + (target.y - start.cy) * ease;
        cameraRef.current = { zoom: curZoom, cx: curCx, cy: curCy };
        setZoom(curZoom);
        setCenter({ x: curCx, y: curCy });
        if (t < 1) {
          animFrameRef.current = requestAnimationFrame(step);
        } else {
          animFrameRef.current = null;
        }
      };
      animFrameRef.current = requestAnimationFrame(step);
    },
    [clampCenter]
  );

  useEffect(() => {
    return () => {
      if (animFrameRef.current !== null) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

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
      states: GeometryCollection<{ name?: string }>;
      nation: GeometryCollection;
    }>;
    const statesGeo = feature(topo, topo.objects.states);
    const nationGeo = feature(topo, topo.objects.nation);
    const interiorBorders = mesh(topo, topo.objects.states, (a, b) => a !== b);

    const proj = geoAlbersUsa().scale(1240).translate([MAP_W / 2, MAP_H / 2 + 8]);
    const pathGen = geoPath(proj);

    const paths: StateShape[] = statesGeo.features
      .map((f) => {
        const d = pathGen(f) ?? '';
        const bounds = pathGen.bounds(f);
        return {
          id: String(f.id ?? ''),
          name: String(f.properties?.name ?? ''),
          d,
          bounds,
        };
      })
      .filter((s) => s.d.length > 0 && Number.isFinite(s.bounds[0][0]));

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

  // Subtle curved geodesic constellation arcs connecting Pareto Frontier cities west-to-east
  const paretoArcPaths = useMemo(() => {
    if (!showArcs) return [];
    const paretoPts = projectedCities
      .filter((p) => p.city.isPareto)
      .sort((a, b) => a.x - b.x);
    if (paretoPts.length < 2) return [];

    const paths: Array<{ key: string; d: string }> = [];
    for (let i = 0; i < paretoPts.length - 1; i++) {
      const p1 = paretoPts[i];
      const p2 = paretoPts[i + 1];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 4) continue;
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2 - Math.min(48, dist * 0.18);
      paths.push({
        key: `${p1.city.city_id}-${p2.city.city_id}`,
        d: `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
      });
    }
    return paths;
  }, [projectedCities, showArcs]);

  const applyRegion = useCallback(
    (preset: RegionPreset) => {
      setActiveRegion(preset.id);
      setFocusedState(null);
      animateCameraTo(preset.scale, preset.cx, preset.cy);
    },
    [animateCameraTo]
  );

  // Allow Esc key to reset map zoom when zoomed in
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && cameraRef.current.zoom > 1.05) {
        applyRegion(REGION_PRESETS[0]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [applyRegion]);

  // Native wheel listener (non-passive) for smooth zoom-to-cursor when enabled or already zoomed / Ctrl-held
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      const shouldZoom = scrollZoomEnabled || e.ctrlKey || e.metaKey || cameraRef.current.zoom > 1.05;
      if (!shouldZoom) return;
      e.preventDefault();

      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const cur = cameraRef.current;
      const curVbW = MAP_W / cur.zoom;
      const curVbH = MAP_H / cur.zoom;
      const curVbX = cur.cx - curVbW / 2;
      const curVbY = cur.cy - curVbH / 2;

      const fx = (e.clientX - rect.left) / rect.width;
      const fy = (e.clientY - rect.top) / rect.height;
      const svgX = curVbX + fx * curVbW;
      const svgY = curVbY + fy * curVbH;

      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      const nextZoom = Math.max(1, Math.min(10, cur.zoom * factor));

      const nextVbW = MAP_W / nextZoom;
      const nextVbH = MAP_H / nextZoom;
      const nextCx = svgX - (fx - 0.5) * nextVbW;
      const nextCy = svgY - (fy - 0.5) * nextVbH;

      setActiveRegion(nextZoom <= 1.02 ? 'us' : 'custom');
      if (nextZoom <= 1.02) setFocusedState(null);
      setCameraImmediate(nextZoom, nextCx, nextCy);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [scrollZoomEnabled, setCameraImmediate]);

  const adjustZoom = (factor: number) => {
    const nextZoom = Math.max(1, Math.min(10, cameraRef.current.zoom * factor));
    setActiveRegion(nextZoom <= 1.02 ? 'us' : 'custom');
    if (nextZoom <= 1.02) setFocusedState(null);
    animateCameraTo(nextZoom, cameraRef.current.cx, cameraRef.current.cy, 220);
  };

  const handleStateClick = (st: StateShape) => {
    if (focusedState === st.name) {
      applyRegion(REGION_PRESETS[0]);
      return;
    }
    const [[x0, y0], [x1, y1]] = st.bounds;
    const w = Math.max(x1 - x0, 18);
    const h = Math.max(y1 - y0, 18);
    const scaleX = (MAP_W * 0.72) / w;
    const scaleY = (MAP_H * 0.72) / h;
    const targetZoom = Math.max(1.8, Math.min(8.5, Math.min(scaleX, scaleY)));
    setActiveRegion('state');
    setFocusedState(st.name);
    animateCameraTo(targetZoom, (x0 + x1) / 2, (y0 + y1) / 2, 320);
  };

  const handleDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-city-marker="true"]')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const cur = cameraRef.current;
    const curVbW = MAP_W / cur.zoom;
    const curVbH = MAP_H / cur.zoom;
    const curVbX = cur.cx - curVbW / 2;
    const curVbY = cur.cy - curVbH / 2;

    const svgX = curVbX + ((e.clientX - rect.left) / rect.width) * curVbW;
    const svgY = curVbY + ((e.clientY - rect.top) / rect.height) * curVbH;
    const nextZoom = Math.min(9, cur.zoom * 2);

    setActiveRegion('custom');
    setFocusedState(null);
    animateCameraTo(nextZoom, svgX, svgY, 280);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (zoom <= 1.01) return;
    if ((e.target as HTMLElement).closest('[data-city-marker="true"]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origCenterX: cameraRef.current.cx,
      origCenterY: cameraRef.current.cy,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragStateRef.current;
    if (!drag || !drag.dragging) return;
    const dxPx = e.clientX - drag.startX;
    const dyPx = e.clientY - drag.startY;
    if (Math.hypot(dxPx, dyPx) > 4) {
      drag.moved = true;
    }
    const svgRect = e.currentTarget.getBoundingClientRect();
    const dxSvg = (dxPx / Math.max(svgRect.width, 1)) * (MAP_W / cameraRef.current.zoom);
    const dySvg = (dyPx / Math.max(svgRect.height, 1)) * (MAP_H / cameraRef.current.zoom);
    if (drag.moved) {
      setActiveRegion('custom');
      setCameraImmediate(
        cameraRef.current.zoom,
        drag.origCenterX - dxSvg,
        drag.origCenterY - dySvg
      );
    }
  };

  const handlePointerUp = () => {
    if (dragStateRef.current) {
      // Keep moved flag readable for click handler in same tick, then clear
      setTimeout(() => {
        dragStateRef.current = null;
      }, 0);
    }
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
            Click any state or double-click to glide in · Resize &amp; color bubbles by Quality, Alpha, or Cost.
          </p>
        </div>

        {/* Color & Size Encodings */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#8B98A9]">
              Color
            </span>
            <div
              role="group"
              aria-label="Map marker color encoding"
              className="inline-flex border border-[#2A3444] rounded-[2px] overflow-hidden bg-[#0E1217]"
            >
              {(
                [
                  { id: 'archetype', label: 'Type' },
                  { id: 'quality', label: 'Quality Q' },
                  { id: 'valueAlpha', label: 'Alpha α' },
                  { id: 'cost', label: 'Carry' },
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

          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#8B98A9]">
              Size
            </span>
            <div
              role="group"
              aria-label="Map marker size encoding"
              className="inline-flex border border-[#2A3444] rounded-[2px] overflow-hidden bg-[#0E1217]"
            >
              {(
                [
                  { id: 'quality', label: 'Quality' },
                  { id: 'valueAlpha', label: '+Alpha' },
                  { id: 'cost', label: 'Cost' },
                  { id: 'uniform', label: 'Flat' },
                ] as const
              ).map((m) => {
                const active = sizeMode === m.id;
                return (
                  <button
                    key={m.id}
                    id={`map-size-${m.id}`}
                    type="button"
                    onClick={() => setSizeMode(m.id)}
                    className={`px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#38BDF8] text-[#0B0E11] font-semibold'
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
          {focusedState && (
            <button
              type="button"
              onClick={() => applyRegion(REGION_PRESETS[0])}
              title="Click to reset to full U.S."
              className="px-2 py-0.5 text-[10.5px] rounded-[2px] border bg-[#1E293B] text-[#38BDF8] border-[#38BDF8]/40 font-semibold cursor-pointer"
            >
              {focusedState} ×
            </button>
          )}
        </div>

        {/* Dynamic Color Legend + Toggles */}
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
              id="toggle-map-arcs"
              type="checkbox"
              checked={showArcs}
              onChange={(e) => setShowArcs(e.target.checked)}
              className="accent-[#FB7185] rounded-[2px] cursor-pointer"
            />
            <Sparkles className="w-3 h-3 text-[#FB7185]" />
            Pareto Arcs
          </label>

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
          ref={svgRef}
          id="us-choropleth-svg"
          viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
          className={`w-full h-full block ${zoom > 1.01 ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
          onDoubleClick={handleDoubleClick}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onMouseLeave={() => {
            setHoveredCity(null);
            setHoveredStateId(null);
          }}
        >
          <defs>
            <filter id="city-glow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="2.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <radialGradient id="ocean-vignette" cx="50%" cy="48%" r="65%">
              <stop offset="0%" stopColor="#111822" />
              <stop offset="100%" stopColor="#090C11" />
            </radialGradient>
          </defs>

          {/* Subtle radial ocean backdrop */}
          <rect x={0} y={0} width={MAP_W} height={MAP_H} fill="url(#ocean-vignette)" />

          {/* Interactive US States */}
          <g>
            {statePaths.map((st) => {
              const isStateHovered = hoveredStateId === st.id;
              const isStateFocused = focusedState === st.name;
              return (
                <path
                  key={st.id}
                  d={st.d}
                  fill={isStateFocused ? '#1D2736' : isStateHovered ? '#1B2432' : '#151C26'}
                  stroke="none"
                  className="transition-colors duration-150"
                  onMouseEnter={() => setHoveredStateId(st.id)}
                  onMouseLeave={() => setHoveredStateId((prev) => (prev === st.id ? null : prev))}
                  onClick={() => {
                    if (dragStateRef.current?.moved) return;
                    handleStateClick(st);
                  }}
                />
              );
            })}
          </g>

          {/* Interior State Borders */}
          <path
            d={interiorMeshPath}
            fill="none"
            stroke="#2B374B"
            strokeWidth={0.85 * invScale}
            strokeLinejoin="round"
            className="pointer-events-none"
          />

          {/* Outer National Coastline */}
          <path
            d={nationPath}
            fill="none"
            stroke="#42536C"
            strokeWidth={1.15 * invScale}
            strokeLinejoin="round"
            className="pointer-events-none"
          />

          {/* Pareto Frontier Geodesic Arcs */}
          {paretoArcPaths.length > 0 && (
            <g className="pointer-events-none">
              {paretoArcPaths.map((arc) => (
                <path
                  key={arc.key}
                  d={arc.d}
                  fill="none"
                  stroke="#FB7185"
                  strokeWidth={1.15 * invScale}
                  strokeOpacity={0.34}
                  strokeDasharray={`${3.5 * invScale} ${3.5 * invScale}`}
                />
              ))}
            </g>
          )}

          {/* City Markers */}
          <g>
            {projectedCities.map(({ city, x, y }) => {
              const isSelected = city.city_id === selectedCityId;
              const isCompared = compareSet.has(city.city_id);
              const isHovered =
                hoveredCity?.city.city_id === city.city_id || city.city_id === hoveredCityId;
              const isTop10 = city.rank <= 10;

              const dynamicBase = getBaseRadius(city, sizeMode, bounds);
              const baseR = isSelected
                ? Math.max(8.2, dynamicBase + 2.2)
                : isHovered
                  ? Math.max(7.4, dynamicBase + 1.8)
                  : dynamicBase;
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
                  <circle cx={x} cy={y} r={Math.max(10.5 * invScale, r + 4 * invScale)} fill="transparent" />

                  {/* Luminous ambient halo for Pareto & Top 10 cities */}
                  {(city.isPareto || isTop10 || isSelected || isHovered) && (
                    <circle
                      cx={x}
                      cy={y}
                      r={r + (isSelected || isHovered ? 6.5 : 4.2) * invScale}
                      fill={city.isPareto ? '#FB7185' : fill}
                      fillOpacity={isSelected || isHovered ? 0.24 : 0.14}
                    />
                  )}

                  {/* Animated radar pulse ring on Pareto Frontier & Selected cities */}
                  {(city.isPareto || isSelected) && (
                    <circle
                      cx={x}
                      cy={y}
                      r={r + 1.5 * invScale}
                      fill="none"
                      stroke={isSelected ? '#38BDF8' : '#FB7185'}
                      strokeWidth={1.2 * invScale}
                      className="map-pulse-ring pointer-events-none"
                    />
                  )}

                  {city.isPareto && (
                    <circle
                      cx={x}
                      cy={y}
                      r={r + 2.4 * invScale}
                      fill="none"
                      stroke="#FB7185"
                      strokeWidth={1.3 * invScale}
                      strokeOpacity={0.95}
                    />
                  )}

                  {isTop10 && !city.isPareto && (
                    <circle
                      cx={x}
                      cy={y}
                      r={r + 2.1 * invScale}
                      fill="none"
                      stroke="#F1F5F9"
                      strokeWidth={0.9 * invScale}
                      strokeOpacity={0.55}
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
                    fillOpacity={isSelected || isHovered || city.isPareto || isTop10 ? 0.96 : 0.82}
                    stroke={isSelected || isHovered ? '#F8FAFC' : '#0C1016'}
                    strokeWidth={(isSelected || isHovered ? 1.8 : 1.0) * invScale}
                    filter={isSelected || isHovered || city.isPareto ? 'url(#city-glow)' : undefined}
                  />

                  {showCityLabel && (
                    <text
                      x={x + (r + 3.4 * invScale)}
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

        {/* Compact Zoom & Scroll-Zoom Controls (Bottom-Right) */}
        <div className="absolute bottom-3 right-3 flex flex-col gap-1 bg-[#12161C]/95 border border-[#2A3444] rounded-[2px] p-1 shadow-lg">
          <button
            id="btn-map-zoom-in"
            type="button"
            onClick={() => adjustZoom(1.5)}
            aria-label="Zoom in map"
            title="Zoom in (+)"
            className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E2633] rounded-[2px] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            id="btn-map-zoom-out"
            type="button"
            onClick={() => adjustZoom(1 / 1.5)}
            disabled={zoom <= 1.01}
            aria-label="Zoom out map"
            title="Zoom out (−)"
            className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E2633] disabled:opacity-30 rounded-[2px] cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            id="btn-map-scroll-zoom"
            type="button"
            onClick={() => setScrollZoomEnabled((v) => !v)}
            aria-label="Toggle scroll wheel zoom"
            aria-pressed={scrollZoomEnabled}
            title={scrollZoomEnabled ? 'Scroll-wheel zoom ON' : 'Enable scroll-wheel zoom'}
            className={`p-1 rounded-[2px] cursor-pointer border-t border-[#222B37] transition-colors ${
              scrollZoomEnabled
                ? 'text-[#38BDF8] bg-[#1E293B]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E2633]'
            }`}
          >
            <Mouse className="w-3.5 h-3.5" />
          </button>
          <button
            id="btn-map-zoom-reset"
            type="button"
            onClick={() => applyRegion(REGION_PRESETS[0])}
            disabled={zoom <= 1.01}
            aria-label="Reset map view"
            title="Reset to full U.S. (Esc)"
            className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E2633] disabled:opacity-30 rounded-[2px] cursor-pointer border-t border-[#222B37]"
          >
            <LocateFixed className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Bottom-Left Navigation Telemetry Hint */}
        <div className="absolute bottom-3 left-3 px-2 py-0.5 bg-[#12161C]/90 border border-[#2A3444] rounded-[2px] text-[10px] font-mono text-[#94A3B8] pointer-events-none">
          {zoom > 1.05
            ? `${zoom.toFixed(1)}× · Drag to pan · Scroll to zoom · Esc reset`
            : 'Click any state or double-click to zoom'}
        </div>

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
