import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, ExternalLink, Images, Maximize2, X } from 'lucide-react';
import type { CityPhoto } from '../lib/scoring';

type GalleriesMap = Record<string, CityPhoto[]>;

let cachedGalleries: GalleriesMap | null = null;
let pendingGalleriesPromise: Promise<GalleriesMap> | null = null;

function fetchCityGalleries(): Promise<GalleriesMap> {
  if (cachedGalleries) return Promise.resolve(cachedGalleries);
  if (pendingGalleriesPromise) return pendingGalleriesPromise;

  pendingGalleriesPromise = fetch('/data/city_galleries.json')
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<GalleriesMap>;
    })
    .then((data) => {
      cachedGalleries = data;
      return data;
    })
    .catch(() => {
      pendingGalleriesPromise = null;
      return {} as GalleriesMap;
    });

  return pendingGalleriesPromise;
}

interface CityPhotoGalleryProps {
  cityId: string;
  cityName: string;
  state: string;
  heroPhoto?: CityPhoto;
}

export function CityPhotoGallery({
  cityId,
  cityName,
  state,
  heroPhoto,
}: CityPhotoGalleryProps) {
  const [galleries, setGalleries] = useState<GalleriesMap | null>(cachedGalleries);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [failedUrls, setFailedUrls] = useState<Set<string>>(() => new Set());
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);

  // Reset active index when switching cities
  const [trackedCityId, setTrackedCityId] = useState<string>(cityId);
  if (trackedCityId !== cityId) {
    setTrackedCityId(cityId);
    setActiveIndex(0);
    setLightboxOpen(false);
  }

  useEffect(() => {
    if (galleries) return;
    let mounted = true;
    fetchCityGalleries().then((data) => {
      if (mounted) setGalleries(data);
    });
    return () => {
      mounted = false;
    };
  }, [galleries]);

  const photos = useMemo(() => {
    const rawList = galleries?.[cityId];
    const base: CityPhoto[] =
      rawList && rawList.length > 0 ? rawList : heroPhoto ? [heroPhoto] : [];
    return base.filter((p) => p?.url && !failedUrls.has(p.url));
  }, [galleries, cityId, heroPhoto, failedUrls]);

  const safeIndex = photos.length > 0 ? Math.min(activeIndex, photos.length - 1) : 0;
  const current = photos[safeIndex];

  const handleMarkFailed = useCallback((url: string) => {
    setFailedUrls((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }, []);

  const stepPrev = useCallback(() => {
    if (photos.length <= 1) return;
    setActiveIndex((idx) => (idx - 1 + photos.length) % photos.length);
  }, [photos.length]);

  const stepNext = useCallback(() => {
    if (photos.length <= 1) return;
    setActiveIndex((idx) => (idx + 1) % photos.length);
  }, [photos.length]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setLightboxOpen(false);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, stepPrev, stepNext]);

  if (!current) return null;

  return (
    <>
      <figure
        id="city-photo-gallery"
        className="bg-[#12161C] border border-[#222B37] rounded-[2px] overflow-hidden"
      >
        {/* Main Editorial Hero Frame */}
        <div className="relative w-full h-52 bg-[#181F29] overflow-hidden group">
          <img
            key={current.url}
            src={current.url}
            alt={current.caption || `${cityName}, ${state}`}
            onError={() => handleMarkFailed(current.url)}
            onClick={() => setLightboxOpen(true)}
            className="w-full h-full object-cover cursor-zoom-in transition-opacity duration-150"
          />

          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0B0E11]/85 via-[#0B0E11]/30 to-transparent pointer-events-none" />

          {/* Top-right Counter + Lightbox Expand */}
          <div className="absolute top-2 right-2 flex items-center gap-1">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#0B0E11]/85 border border-[#252E3B] text-[#F1F5F9] font-mono text-[10px] rounded-[2px] num">
              <Images className="w-3 h-3 text-[#38BDF8]" />
              {safeIndex + 1} / {photos.length}
            </span>
            <button
              id="btn-open-lightbox"
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Open full-screen photo gallery"
              title="Inspect full-screen"
              className="p-1 bg-[#0B0E11]/85 border border-[#252E3B] hover:bg-[#161B22] text-[#F1F5F9] rounded-[2px] cursor-pointer transition-colors"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          </div>

          {/* Prev / Next Overlay Controls */}
          {photos.length > 1 && (
            <>
              <button
                id="btn-gallery-prev"
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  stepPrev();
                }}
                aria-label="Previous photo"
                className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 bg-[#0B0E11]/80 hover:bg-[#161B22] border border-[#252E3B] text-[#F8FAFC] rounded-[2px] opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                id="btn-gallery-next"
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  stepNext();
                }}
                aria-label="Next photo"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-[#0B0E11]/80 hover:bg-[#161B22] border border-[#252E3B] text-[#F8FAFC] rounded-[2px] opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}

          {/* Bottom Caption Overlay */}
          <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between gap-2 text-[#F8FAFC] pointer-events-none">
            <span className="text-[11px] leading-snug line-clamp-1 drop-shadow-sm">
              {current.caption}
            </span>
          </div>
        </div>

        {/* Attribution Strip */}
        <figcaption className="px-3 py-1.5 bg-[#0F1318] border-t border-[#1E2530] flex items-center justify-between gap-2 text-[10px] text-[#8B98A9]">
          <span className="truncate">
            Photo: {current.attribution} ({current.license})
          </span>
          {current.source_url && (
            <a
              href={current.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[#94A3B8] hover:text-[#38BDF8] shrink-0 font-mono"
            >
              Wikimedia
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          )}
        </figcaption>

        {/* 10-Photo Contact Sheet Thumbnail Strip (2 rows of 5) */}
        {photos.length > 1 && (
          <div
            id="city-photo-contact-sheet"
            aria-label={`Photo gallery thumbnails for ${cityName}, ${state}`}
            className="p-2 bg-[#0B0E11] border-t border-[#1E2530] grid grid-cols-5 gap-1.5"
          >
            {photos.map((photo, idx) => {
              const active = idx === safeIndex;
              return (
                <button
                  key={photo.url}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`View photo ${idx + 1} of ${photos.length}: ${photo.caption}`}
                  aria-pressed={active}
                  className={`relative aspect-[16/10] overflow-hidden rounded-[2px] bg-[#181F29] cursor-pointer transition-all ${
                    active
                      ? 'ring-2 ring-[#38BDF8] ring-offset-1 ring-offset-[#0B0E11] opacity-100'
                      : 'opacity-70 hover:opacity-100 border border-[#252E3B]'
                  }`}
                >
                  <img
                    src={photo.thumb_url || photo.url}
                    alt={photo.caption || `${cityName} photo ${idx + 1}`}
                    loading="lazy"
                    onError={() => handleMarkFailed(photo.url)}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute bottom-0.5 right-0.5 px-1 bg-[#0B0E11]/85 text-[#F1F5F9] font-mono text-[8.5px] leading-tight rounded-[1px] num">
                    {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </figure>

      {/* Full-Screen Editorial Lightbox */}
      {lightboxOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id="city-photo-lightbox"
            role="dialog"
            aria-label={`${cityName}, ${state} full-screen photo gallery`}
            className="fixed inset-0 z-[100] bg-[#0B0E11]/95 backdrop-blur-sm flex flex-col justify-between p-4 sm:p-6"
            onClick={() => setLightboxOpen(false)}
          >
            {/* Top Bar */}
            <div
              className="flex items-center justify-between text-[#F8FAFC] max-w-5xl w-full mx-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <h3 className="font-serif text-[18px] font-bold leading-tight">
                  {cityName}, {state}
                </h3>
                <span className="font-mono text-[11px] text-[#A8A29E] num">
                  Photo {safeIndex + 1} of {photos.length} · Use ← / → arrow keys
                </span>
              </div>
              <button
                id="btn-close-lightbox"
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close full-screen gallery"
                className="p-2 text-[#D6D3D1] hover:text-white hover:bg-white/10 rounded-[2px] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Center Image + Arrows */}
            <div
              className="flex-1 flex items-center justify-center relative my-4 max-w-5xl w-full mx-auto min-h-0"
              onClick={(e) => e.stopPropagation()}
            >
              {photos.length > 1 && (
                <button
                  type="button"
                  onClick={stepPrev}
                  aria-label="Previous photo"
                  className="absolute left-0 sm:left-2 z-10 p-2.5 bg-[#141413]/80 hover:bg-[#292826] border border-[#3F3E3B] text-white rounded-[2px] cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              <img
                src={current.url}
                alt={current.caption || `${cityName}, ${state}`}
                className="max-h-[68vh] max-w-full object-contain rounded-[2px] shadow-2xl border border-[#2F2E2C]"
              />

              {photos.length > 1 && (
                <button
                  type="button"
                  onClick={stepNext}
                  aria-label="Next photo"
                  className="absolute right-0 sm:right-2 z-10 p-2.5 bg-[#141413]/80 hover:bg-[#292826] border border-[#3F3E3B] text-white rounded-[2px] cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Bottom Caption + 10-Thumb Filmstrip */}
            <div
              className="max-w-5xl w-full mx-auto space-y-2.5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-[12px] text-[#E7E5E4]">
                <p className="leading-snug">{current.caption}</p>
                <div className="flex items-center gap-2 text-[10.5px] text-[#A8A29E] font-mono">
                  <span>
                    {current.attribution} ({current.license})
                  </span>
                  {current.source_url && (
                    <a
                      href={current.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#F9F7F2] hover:underline"
                    >
                      Source
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {photos.length > 1 && (
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                  {photos.map((photo, idx) => {
                    const active = idx === safeIndex;
                    return (
                      <button
                        key={photo.url}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        className={`aspect-[16/10] overflow-hidden rounded-[2px] cursor-pointer transition-all ${
                          active
                            ? 'ring-2 ring-white opacity-100'
                            : 'opacity-55 hover:opacity-90 border border-[#3F3E3B]'
                        }`}
                      >
                        <img
                          src={photo.thumb_url || photo.url}
                          alt={photo.caption || `Photo ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
