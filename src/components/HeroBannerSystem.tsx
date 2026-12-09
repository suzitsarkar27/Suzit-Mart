import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns,
  Edit3,
  Eye,
  EyeOff,
  Gift,
  Image as ImageIcon,
  LayoutGrid,
  Minus,
  Plus,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import type { Banner } from '../types';

export interface HeroGridConfig {
  layoutMode: 'slider' | 'split_grid' | 'grid';
  gridColumns: 1 | 2 | 3 | 4;
  maxGridItems: number;
  gridGap: 'compact' | 'normal' | 'wide';
  cardRatio: '16/9' | '4/3' | '21/9';
  showOverlayText: boolean;
  autoPlayMs: number;
}

export interface ExtendedBanner extends Banner {
  badgeText?: string;
  colSpan?: 1 | 2;
  placement?: 'slider' | 'grid' | 'auto';
}

export interface HeroBannerShowcaseProps {
  section?: any;
  banners: ExtendedBanner[];
  onSelectProduct?: (slugOrId: string) => void;
  onSelectCategory?: (categorySlug: string) => void;
  setCurrentView: (view: string) => void;
}

export interface HeroBannerManagerProps {
  sections: any[];
  banners: ExtendedBanner[];
  actorName?: string;
  onRefresh: () => void;
  notify?: (message: string) => void;
  openAddSignal?: number;
}

const DEFAULT_HERO_GRID_CONFIG: HeroGridConfig = {
  layoutMode: 'split_grid',
  gridColumns: 2,
  maxGridItems: 4,
  gridGap: 'normal',
  cardRatio: '16/9',
  showOverlayText: true,
  autoPlayMs: 5500,
};

const ROUTE_PRESETS = [
  { label: 'All Products (/shop)', value: '/shop' },
  { label: 'Free Gift Center (/gifts)', value: '/gifts' },
  { label: 'Tech Journal / Blog (/blog)', value: '/blog' },
  { label: 'Track Order (/tracking)', value: '/tracking' },
  { label: 'Smartphones (/shop?category=smartphones)', value: '/shop?category=smartphones' },
  { label: 'Audio Gear (/shop?category=audio)', value: '/shop?category=audio' },
  { label: 'Chargers & Accessories (/shop?category=accessories)', value: '/shop?category=accessories' },
  { label: 'Smart Lifestyle (/shop?category=lifestyle)', value: '/shop?category=lifestyle' },
];

export function resolveHeroGridConfig(section: any, activeBannerCount: number): HeroGridConfig {
  const saved = section?.config?.heroGrid;
  if (saved && typeof saved === 'object') {
    const layoutMode =
      saved.layoutMode === 'slider' || saved.layoutMode === 'grid' || saved.layoutMode === 'split_grid'
        ? saved.layoutMode
        : activeBannerCount > 1
        ? 'split_grid'
        : 'slider';
    const rawCols = Number(saved.gridColumns);
    const gridColumns = (rawCols >= 1 && rawCols <= 4 ? rawCols : 2) as 1 | 2 | 3 | 4;
    const rawMax = Number(saved.maxGridItems);
    const maxGridItems = Number.isFinite(rawMax) && rawMax >= 1 ? Math.min(16, Math.round(rawMax)) : 4;
    const gridGap =
      saved.gridGap === 'compact' || saved.gridGap === 'wide' ? saved.gridGap : 'normal';
    const cardRatio =
      saved.cardRatio === '4/3' || saved.cardRatio === '21/9' ? saved.cardRatio : '16/9';
    const showOverlayText = saved.showOverlayText !== false;
    const rawAuto = Number(saved.autoPlayMs);
    const autoPlayMs = Number.isFinite(rawAuto) && rawAuto >= 0 ? rawAuto : 5500;
    return {
      layoutMode,
      gridColumns,
      maxGridItems,
      gridGap,
      cardRatio,
      showOverlayText,
      autoPlayMs,
    };
  }
  return {
    ...DEFAULT_HERO_GRID_CONFIG,
    layoutMode: activeBannerCount > 1 ? 'split_grid' : 'slider',
  };
}

function navigateBannerTarget(
  rawUrl: string | undefined,
  onSelectProduct?: (slugOrId: string) => void,
  onSelectCategory?: (slug: string) => void,
  setCurrentView?: (view: string) => void
) {
  const url = String(rawUrl || '/shop').trim();
  if (!url) {
    setCurrentView?.('shop');
    return;
  }
  if (/^https?:\/\//i.test(url)) {
    window.location.assign(url);
    return;
  }
  if (url.includes('/product/')) {
    const slug = decodeURIComponent(url.split('/product/')[1].split(/[?#]/)[0] || '');
    if (slug && onSelectProduct) {
      onSelectProduct(slug);
      return;
    }
  }
  if (url.includes('category=')) {
    const cat = decodeURIComponent(url.split('category=')[1].split('&')[0] || '');
    if (cat && onSelectCategory) {
      onSelectCategory(cat);
      return;
    }
  }
  if (url.includes('gifts')) {
    setCurrentView?.('gifts');
    return;
  }
  if (url.includes('blog')) {
    setCurrentView?.('blog');
    return;
  }
  if (url.includes('tracking')) {
    setCurrentView?.('tracking');
    return;
  }
  if (url.startsWith('/lp/')) {
    setCurrentView?.(url.slice(1));
    return;
  }
  const clean = url.replace(/^\/+/, '');
  setCurrentView?.(clean || 'shop');
}

const BannerMediaSurface: React.FC<{
  desktopSrc: string;
  mobileSrc?: string;
  alt: string;
  className?: string;
}> = ({ desktopSrc, mobileSrc, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [desktopSrc, mobileSrc]);

  if (!desktopSrc || failed) {
    return (
      <div
        className={`w-full h-full bg-zinc-900 flex flex-col items-center justify-center text-zinc-400 p-4 ${className}`}
      >
        <ImageIcon className="w-8 h-8 mb-2 text-zinc-500" />
        <span className="text-xs font-medium text-zinc-300 text-center line-clamp-1">{alt}</span>
      </div>
    );
  }

  return (
    <picture className="block w-full h-full">
      {mobileSrc && mobileSrc !== desktopSrc && (
        <source media="(max-width: 767px)" srcSet={mobileSrc} />
      )}
      <img
        src={desktopSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={className}
      />
    </picture>
  );
};

export const HeroBannerShowcase: React.FC<HeroBannerShowcaseProps> = ({
  section,
  banners,
  onSelectProduct,
  onSelectCategory,
  setCurrentView,
}) => {
  const activeBanners = (Array.isArray(banners) ? banners : [])
    .filter((b) => b && b.isActive !== false)
    .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));

  const [slideIdx, setSlideIdx] = useState(0);
  const config = resolveHeroGridConfig(section, activeBanners.length);

  useEffect(() => {
    if (slideIdx >= activeBanners.length && activeBanners.length > 0) {
      setSlideIdx(0);
    }
  }, [activeBanners.length, slideIdx]);

  useEffect(() => {
    if (activeBanners.length <= 1 || config.autoPlayMs <= 0 || config.layoutMode === 'grid') {
      return;
    }
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % activeBanners.length);
    }, config.autoPlayMs);
    return () => clearInterval(timer);
  }, [activeBanners.length, config.autoPlayMs, config.layoutMode]);

  if (activeBanners.length === 0) return null;

  const gapCls =
    config.gridGap === 'compact'
      ? 'gap-3'
      : config.gridGap === 'wide'
      ? 'gap-6 lg:gap-8'
      : 'gap-4 lg:gap-5';

  const ratioCls =
    config.cardRatio === '4/3'
      ? 'aspect-4/3'
      : config.cardRatio === '21/9'
      ? 'aspect-21/9'
      : 'aspect-video';

  const colGridCls =
    config.gridColumns === 1
      ? 'grid-cols-1'
      : config.gridColumns === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : config.gridColumns === 3
      ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
      : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4';

  const onBannerAction = (url?: string) =>
    navigateBannerTarget(url, onSelectProduct, onSelectCategory, setCurrentView);

  if (config.layoutMode === 'slider') {
    const current = activeBanners[slideIdx % activeBanners.length] || activeBanners[0];
    return (
      <section data-hero-banner="true" className="relative bg-zinc-950 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center min-h-[420px]">
            <div className="lg:col-span-7 space-y-5 text-white z-10 sz-hero-copy">
              {current.badgeText && (
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 tracking-wide">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{current.badgeText}</span>
                </div>
              )}
              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-tight max-w-2xl">
                {current.title}
              </h1>
              {current.subtitle && (
                <p className="text-sm sm:text-base text-zinc-300 max-w-xl leading-relaxed">
                  {current.subtitle}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => onBannerAction(current.buttonUrl)}
                  className="px-6 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-sm transition-colors shadow-lg flex items-center gap-2 cursor-pointer"
                >
                  <span>{current.buttonText || 'Explore Catalog'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentView('gifts')}
                  className="px-5 py-3 rounded-lg bg-zinc-800/80 hover:bg-zinc-800 text-white font-medium text-sm border border-zinc-700 transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <Gift className="w-4 h-4 text-amber-400" />
                  <span>Loyalty Gift Center</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 relative flex justify-center sz-hero-media">
              <div
                onClick={() => onBannerAction(current.buttonUrl)}
                className={`relative w-full max-w-md ${ratioCls} rounded-2xl overflow-hidden shadow-2xl border border-zinc-800 cursor-pointer`}
              >
                <BannerMediaSurface
                  desktopSrc={current.desktopImage}
                  mobileSrc={current.mobileImage}
                  alt={current.title}
                  className="w-full h-full object-cover transition-transform duration-700 hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/60 via-transparent to-transparent pointer-events-none" />
              </div>
            </div>
          </div>

          {activeBanners.length > 1 && (
            <div className="flex items-center justify-between pt-6 border-t border-zinc-900 mt-6">
              <div className="flex items-center gap-2">
                {activeBanners.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setSlideIdx(i)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      i === slideIdx % activeBanners.length
                        ? 'w-8 bg-emerald-500'
                        : 'w-2 bg-zinc-700 hover:bg-zinc-600'
                    }`}
                    aria-label={`Slide ${i + 1}`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2 text-zinc-400">
                <button
                  type="button"
                  onClick={() =>
                    setSlideIdx((prev) => (prev - 1 + activeBanners.length) % activeBanners.length)
                  }
                  className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white transition-colors cursor-pointer"
                  aria-label="Previous Banner"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSlideIdx((prev) => (prev + 1) % activeBanners.length)}
                  className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white transition-colors cursor-pointer"
                  aria-label="Next Banner"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    );
  }

  if (config.layoutMode === 'grid') {
    const visibleBanners = activeBanners.slice(0, config.maxGridItems);
    return (
      <section data-hero-banner="true" className="relative bg-zinc-950 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className={`grid ${colGridCls} ${gapCls} items-stretch`}>
            {visibleBanners.map((banner, idx) => {
              const spanCls =
                banner.colSpan === 2 && config.gridColumns >= 2 ? 'lg:col-span-2' : '';
              return (
                <div
                  key={banner.id || idx}
                  onClick={() => onBannerAction(banner.buttonUrl)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onBannerAction(banner.buttonUrl);
                    }
                  }}
                  className={`group relative ${ratioCls} rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-900 cursor-pointer shadow-xl ${spanCls}`}
                >
                  <BannerMediaSurface
                    desktopSrc={banner.desktopImage}
                    mobileSrc={banner.mobileImage}
                    alt={banner.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  {config.showOverlayText && (
                    <>
                      <div className="sz-hero-scrim absolute inset-0 pointer-events-none" />
                      <div className="sz-hero-overlay-bottom p-4 sm:p-6 text-white flex flex-col justify-end gap-1.5">
                        {banner.badgeText && (
                          <span className="text-[11px] font-semibold text-emerald-400 tracking-wide">
                            {banner.badgeText}
                          </span>
                        )}
                        <h2
                          className={`font-bold leading-snug tracking-tight ${
                            banner.colSpan === 2 || config.gridColumns <= 2
                              ? 'text-lg sm:text-2xl'
                              : 'text-sm sm:text-base'
                          }`}
                        >
                          {banner.title}
                        </h2>
                        {banner.subtitle &&
                          (banner.colSpan === 2 || config.gridColumns <= 2) && (
                            <p className="text-xs text-zinc-200 line-clamp-2 max-w-lg">
                              {banner.subtitle}
                            </p>
                          )}
                        <div className="pt-1 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                          <span>{banner.buttonText || 'Shop Now'}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  // Default: 'split_grid' -> Featured Slider on Left + Dynamic Promo Banner Grid on Right (plus overflow grid strip when maxGridItems increases)
  const visiblePool = activeBanners.slice(0, Math.max(2, config.maxGridItems + 1));
  const currentSlider = visiblePool[slideIdx % visiblePool.length] || activeBanners[0];
  const sideCandidates = activeBanners.filter((b) => b.id !== currentSlider.id);
  const sideGridCards = (sideCandidates.length > 0 ? sideCandidates : activeBanners).slice(
    0,
    Math.min(config.maxGridItems, config.gridColumns >= 3 ? 4 : 2)
  );
  const overflowCards = sideCandidates.slice(
    sideGridCards.length,
    Math.max(sideGridCards.length, config.maxGridItems)
  );
  const sideGridColsCls =
    config.gridColumns >= 2 && sideGridCards.length >= 2
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-1'
      : 'grid-cols-1';

  return (
    <section data-hero-banner="true" className="relative bg-zinc-950 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
        <div className={`grid grid-cols-1 lg:grid-cols-12 ${gapCls} items-stretch`}>
          {/* Featured Interactive Hero Carousel */}
          <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-900 sz-hero-featured flex flex-col justify-between shadow-2xl">
            <div className="absolute inset-0">
              <BannerMediaSurface
                desktopSrc={currentSlider.desktopImage}
                mobileSrc={currentSlider.mobileImage}
                alt={currentSlider.title}
                className="w-full h-full object-cover"
              />
              <div className="sz-hero-scrim-strong absolute inset-0 pointer-events-none" />
            </div>

            <div className="relative z-10 p-6 sm:p-8 flex-1 flex flex-col justify-end space-y-3.5 text-white">
              {currentSlider.badgeText && (
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 tracking-wide">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{currentSlider.badgeText}</span>
                </div>
              )}
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight max-w-xl">
                {currentSlider.title}
              </h1>
              {currentSlider.subtitle && (
                <p className="text-xs sm:text-sm text-zinc-200 max-w-lg leading-relaxed line-clamp-2">
                  {currentSlider.subtitle}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onBannerAction(currentSlider.buttonUrl)}
                    className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs sm:text-sm transition-colors shadow-lg flex items-center gap-2 cursor-pointer"
                  >
                    <span>{currentSlider.buttonText || 'Explore Catalog'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentView('gifts')}
                    className="px-4 py-2.5 rounded-lg bg-zinc-900/80 hover:bg-zinc-800 text-white font-medium text-xs sm:text-sm border border-zinc-700 transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <Gift className="w-4 h-4 text-amber-400" />
                    <span>Gift Center</span>
                  </button>
                </div>

                {activeBanners.length > 1 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSlideIdx(
                          (prev) => (prev - 1 + activeBanners.length) % activeBanners.length
                        )
                      }
                      className="p-2 rounded-lg bg-zinc-900/80 hover:bg-zinc-800 text-white border border-zinc-700 transition-colors cursor-pointer"
                      aria-label="Previous Slide"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSlideIdx((prev) => (prev + 1) % activeBanners.length)}
                      className="p-2 rounded-lg bg-zinc-900/80 hover:bg-zinc-800 text-white border border-zinc-700 transition-colors cursor-pointer"
                      aria-label="Next Slide"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {activeBanners.length > 1 && (
                <div className="flex items-center gap-1.5 pt-1">
                  {activeBanners.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSlideIdx(i)}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        i === slideIdx % activeBanners.length
                          ? 'w-7 bg-emerald-400'
                          : 'w-2 bg-zinc-600 hover:bg-zinc-400'
                      }`}
                      aria-label={`Go to slide ${i + 1}`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Dynamic Right Promo Banner Grid */}
          {sideGridCards.length > 0 && (
            <div className={`lg:col-span-5 grid ${sideGridColsCls} ${gapCls} items-stretch`}>
              {sideGridCards.map((card, i) => (
                <div
                  key={card.id || i}
                  onClick={() => onBannerAction(card.buttonUrl)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onBannerAction(card.buttonUrl);
                    }
                  }}
                  className="group relative rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-900 sz-hero-side-card flex flex-col justify-end cursor-pointer shadow-lg"
                >
                  <div className="absolute inset-0">
                    <BannerMediaSurface
                      desktopSrc={card.desktopImage}
                      mobileSrc={card.mobileImage}
                      alt={card.title}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    {config.showOverlayText && (
                      <div className="sz-hero-scrim absolute inset-0 pointer-events-none" />
                    )}
                  </div>
                  {config.showOverlayText && (
                    <div className="relative z-10 p-4 text-white space-y-1">
                      {card.badgeText && (
                        <span className="block text-[10px] font-semibold text-emerald-400 tracking-wide">
                          {card.badgeText}
                        </span>
                      )}
                      <h3 className="text-sm sm:text-base font-bold leading-snug line-clamp-2">
                        {card.title}
                      </h3>
                      <div className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                        <span>{card.buttonText || 'Shop Now'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Dynamic Extra Banner Grid Row when visible slot count > side slots */}
        {overflowCards.length > 0 && (
          <div className={`grid ${colGridCls} ${gapCls} items-stretch`}>
            {overflowCards.map((card, idx) => (
              <div
                key={card.id || idx}
                onClick={() => onBannerAction(card.buttonUrl)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onBannerAction(card.buttonUrl);
                  }
                }}
                className={`group relative ${ratioCls} rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-900 cursor-pointer shadow-lg ${
                  card.colSpan === 2 && config.gridColumns >= 2 ? 'lg:col-span-2' : ''
                }`}
              >
                <BannerMediaSurface
                  desktopSrc={card.desktopImage}
                  mobileSrc={card.mobileImage}
                  alt={card.title}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                {config.showOverlayText && (
                  <>
                    <div className="sz-hero-scrim absolute inset-0 pointer-events-none" />
                    <div className="sz-hero-overlay-bottom p-4 text-white space-y-1">
                      <h3 className="text-sm font-bold line-clamp-1">{card.title}</h3>
                      <div className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                        <span>{card.buttonText || 'Explore'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

// Optimize image on client canvas before uploading to /api/upload/image
async function compressImageFileToDataUrl(file: File, maxDimension = 1600): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error(`File "${file.name}" is not a supported image.`);
  }
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });

  if (file.type === 'image/gif' || file.size <= 180 * 1024) {
    return rawUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      let w = img.width;
      let h = img.height;
      if (w > maxDimension || h > maxDimension) {
        if (w >= h) {
          h = Math.round((h * maxDimension) / w);
          w = maxDimension;
        } else {
          w = Math.round((w * maxDimension) / h);
          h = maxDimension;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      resolve(canvas.toDataURL(outMime, 0.86));
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

export const HeroBannerManager: React.FC<HeroBannerManagerProps> = ({
  sections,
  banners,
  actorName = 'Admin',
  onRefresh,
  notify,
  openAddSignal = 0,
}) => {
  const heroSection = (Array.isArray(sections) ? sections : []).find(
    (s) => s && s.type === 'hero_banner'
  );

  const [draftBanners, setDraftBanners] = useState<ExtendedBanner[]>(() =>
    (Array.isArray(banners) ? banners : [])
      .map((b, i) => ({
        ...b,
        displayOrder: Number(b.displayOrder || i + 1),
        isActive: b.isActive !== false,
        colSpan: Number(b.colSpan) === 2 ? 2 : 1,
      }))
      .sort((a, b) => a.displayOrder - b.displayOrder)
  );

  const [gridConfig, setGridConfig] = useState<HeroGridConfig>(() =>
    resolveHeroGridConfig(heroSection, Array.isArray(banners) ? banners.length : 0)
  );

  const [dirty, setDirty] = useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<ExtendedBanner | null>(null);

  // Modal fields
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [desktopImage, setDesktopImage] = useState('');
  const [mobileImage, setMobileImage] = useState('');
  const [buttonText, setButtonText] = useState('Shop Now');
  const [buttonUrl, setButtonUrl] = useState('/shop');
  const [badgeText, setBadgeText] = useState('');
  const [displayOrder, setDisplayOrder] = useState(1);
  const [colSpan, setColSpan] = useState<1 | 2>(1);
  const [isActive, setIsActive] = useState(true);

  const [uploadingDesktop, setUploadingDesktop] = useState(false);
  const [uploadingMobile, setUploadingMobile] = useState(false);
  const [savingModal, setSavingModal] = useState(false);
  const [formError, setFormError] = useState('');

  const desktopInputRef = useRef<HTMLInputElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (dirty) return;
    setDraftBanners(
      (Array.isArray(banners) ? banners : [])
        .map((b, i) => ({
          ...b,
          displayOrder: Number(b.displayOrder || i + 1),
          isActive: b.isActive !== false,
          colSpan: Number(b.colSpan) === 2 ? 2 : 1,
        }))
        .sort((a, b) => a.displayOrder - b.displayOrder)
    );
  }, [banners, dirty]);

  useEffect(() => {
    if (dirty) return;
    setGridConfig(resolveHeroGridConfig(heroSection, Array.isArray(banners) ? banners.length : 0));
  }, [heroSection, banners, dirty]);

  const prevSignalRef = useRef(openAddSignal);
  useEffect(() => {
    if (openAddSignal > prevSignalRef.current) {
      prevSignalRef.current = openAddSignal;
      openAddModal();
    }
  });

  const openAddModal = () => {
    setEditingBanner(null);
    setTitle('');
    setSubtitle('');
    setDesktopImage('');
    setMobileImage('');
    setButtonText('Shop Now');
    setButtonUrl('/shop');
    setBadgeText('NEW ARRIVAL');
    setDisplayOrder(draftBanners.length + 1);
    setColSpan(1);
    setIsActive(true);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (banner: ExtendedBanner) => {
    setEditingBanner(banner);
    setTitle(banner.title || '');
    setSubtitle(banner.subtitle || '');
    setDesktopImage(banner.desktopImage || '');
    setMobileImage(banner.mobileImage || '');
    setButtonText(banner.buttonText || 'Shop Now');
    setButtonUrl(banner.buttonUrl || '/shop');
    setBadgeText(banner.badgeText || '');
    setDisplayOrder(Number(banner.displayOrder) || 1);
    setColSpan(Number(banner.colSpan) === 2 ? 2 : 1);
    setIsActive(banner.isActive !== false);
    setFormError('');
    setModalOpen(true);
  };

  const handleDirectUpload = async (file: File, target: 'desktop' | 'mobile') => {
    setFormError('');
    if (target === 'desktop') setUploadingDesktop(true);
    else setUploadingMobile(true);

    try {
      const dataUrl = await compressImageFileToDataUrl(file, target === 'desktop' ? 1600 : 960);
      const res = await api.uploadImageFile(dataUrl, file.name);
      const uploadedUrl = res?.url || dataUrl;
      if (target === 'desktop') {
        setDesktopImage(uploadedUrl);
        if (!mobileImage) setMobileImage(uploadedUrl);
      } else {
        setMobileImage(uploadedUrl);
      }
      notify?.(`✓ ${target === 'desktop' ? 'Desktop' : 'Mobile'} banner image uploaded.`);
    } catch (err: any) {
      setFormError(err?.message || 'Failed to upload image.');
    } finally {
      if (target === 'desktop') setUploadingDesktop(false);
      else setUploadingMobile(false);
    }
  };

  const updateGridConfig = (patch: Partial<HeroGridConfig>) => {
    setDirty(true);
    setGridConfig((prev) => ({ ...prev, ...patch }));
  };

  const moveBanner = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= draftBanners.length) return;
    setDirty(true);
    setDraftBanners((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next.map((item, idx) => ({ ...item, displayOrder: idx + 1 }));
    });
  };

  const toggleBannerActive = (id: string) => {
    setDirty(true);
    setDraftBanners((prev) =>
      prev.map((b) => (b.id === id ? { ...b, isActive: b.isActive === false } : b))
    );
  };

  const toggleBannerColSpan = (id: string) => {
    setDirty(true);
    setDraftBanners((prev) =>
      prev.map((b) =>
        b.id === id ? { ...b, colSpan: Number(b.colSpan) === 2 ? 1 : 2 } : b
      )
    );
  };

  const handleDeleteBanner = async (banner: ExtendedBanner) => {
    try {
      await api.deleteBanner(banner.id, actorName);
      setDraftBanners((prev) =>
        prev
          .filter((b) => b.id !== banner.id)
          .map((b, idx) => ({ ...b, displayOrder: idx + 1 }))
      );
      setConfirmDeleteId(null);
      notify?.(`✓ Banner "${banner.title}" deleted.`);
      onRefresh();
    } catch (err: any) {
      notify?.(`✕ ${err?.message || 'Failed to delete banner'}`);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!title.trim()) {
      setFormError('Banner headline title is required.');
      return;
    }
    if (!desktopImage.trim()) {
      setFormError('Please upload a banner image or enter an image URL.');
      return;
    }

    setSavingModal(true);
    try {
      const payload: Partial<ExtendedBanner> & { actor?: string } = {
        title: title.trim(),
        subtitle: subtitle.trim(),
        desktopImage: desktopImage.trim(),
        mobileImage: mobileImage.trim() || desktopImage.trim(),
        buttonText: buttonText.trim() || 'Shop Now',
        buttonUrl: buttonUrl.trim() || '/shop',
        badgeText: badgeText.trim(),
        displayOrder: Number(displayOrder) || draftBanners.length + 1,
        colSpan,
        isActive,
        actor: actorName,
      };

      if (editingBanner) {
        const updated = await api.updateBanner(editingBanner.id, payload);
        setDraftBanners((prev) =>
          prev
            .map((b) => (b.id === editingBanner.id ? { ...b, ...payload, ...(updated || {}) } : b))
            .sort((a, b) => a.displayOrder - b.displayOrder)
        );
        notify?.(`✓ Banner "${payload.title}" updated.`);
      } else {
        const created = await api.createBanner(payload);
        if (created && created.id) {
          setDraftBanners((prev) =>
            [...prev, created].sort((a, b) => a.displayOrder - b.displayOrder)
          );
        }
        notify?.(`✓ New Hero Banner "${payload.title}" created.`);
      }

      setModalOpen(false);
      onRefresh();
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save banner.');
    } finally {
      setSavingModal(false);
    }
  };

  const handleSaveAll = async () => {
    setSavingAll(true);
    try {
      // 1. Save all banner order / span / active changes atomically
      const orderedBanners = draftBanners.map((b, idx) => ({
        ...b,
        displayOrder: idx + 1,
        colSpan: (Number(b.colSpan) === 2 ? 2 : 1) as 1 | 2,
      }));
      await api.saveBannersBatch(orderedBanners, actorName);

      // 2. Save dynamic grid configuration inside hero_banner section config
      if (heroSection && heroSection.id) {
        await api.updateHomepageSection(heroSection.id, {
          config: {
            ...(heroSection.config || {}),
            heroGrid: gridConfig,
          },
          actor: actorName,
        });
      }

      setDirty(false);
      notify?.('✓ Hero Banner Grid layout & all banner changes saved live!');
      onRefresh();
    } catch (err: any) {
      notify?.(`✕ ${err?.message || 'Failed to save Hero Banner changes.'}`);
    } finally {
      setSavingAll(false);
    }
  };

  const activeCount = draftBanners.filter((b) => b.isActive !== false).length;
  const previewGridCls =
    gridConfig.gridColumns === 1
      ? 'grid-cols-1'
      : gridConfig.gridColumns === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : gridConfig.gridColumns === 3
      ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
      : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4';

  return (
    <div className="space-y-5">
      {/* Top Dynamic Grid Controls & Explicit Save Bar */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-100">
          <div>
            <h3 className="text-base font-bold text-zinc-900 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-600" />
              <span>Dynamic Hero Banner &amp; Grid System</span>
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Increase or decrease grid columns and visible banner slots, upload images directly, edit, delete, and save.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Banner Card</span>
            </button>

            <button
              type="button"
              disabled={savingAll}
              onClick={handleSaveAll}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer shadow-xs transition-colors disabled:opacity-50 ${
                dirty
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              <Save className="w-4 h-4" />
              <span>{savingAll ? 'Saving...' : dirty ? 'Save Changes *' : 'Save Changes'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {/* Layout Mode */}
          <div className="space-y-1.5">
            <label className="block font-bold text-zinc-700">Banner Layout Mode</label>
            <select
              value={gridConfig.layoutMode}
              onChange={(e) =>
                updateGridConfig({
                  layoutMode: e.target.value as HeroGridConfig['layoutMode'],
                })
              }
              className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900"
            >
              <option value="split_grid">Featured Slider + Side Grid</option>
              <option value="grid">Dynamic Multi-Column Grid</option>
              <option value="slider">Full Carousel Slider (1 Col)</option>
            </select>
          </div>

          {/* Dynamic Grid Columns Stepper */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 font-bold text-zinc-700">
              <Columns className="w-3.5 h-3.5 text-emerald-600" />
              <span>Grid Columns (Desktop)</span>
            </label>
            <div className="flex items-center justify-between bg-zinc-50 border border-zinc-200 rounded-xl p-1">
              <button
                type="button"
                disabled={gridConfig.gridColumns <= 1}
                onClick={() =>
                  updateGridConfig({
                    gridColumns: Math.max(1, gridConfig.gridColumns - 1) as 1 | 2 | 3 | 4,
                  })
                }
                className="p-1.5 rounded-lg bg-white border border-zinc-200 hover:bg-zinc-100 disabled:opacity-40 cursor-pointer"
                title="Decrease Columns"
              >
                <Minus className="w-3.5 h-3.5 text-zinc-700" />
              </button>
              <span className="font-bold text-zinc-900 tabular-nums">
                {gridConfig.gridColumns} {gridConfig.gridColumns === 1 ? 'Column' : 'Columns'}
              </span>
              <button
                type="button"
                disabled={gridConfig.gridColumns >= 4}
                onClick={() =>
                  updateGridConfig({
                    gridColumns: Math.min(4, gridConfig.gridColumns + 1) as 1 | 2 | 3 | 4,
                  })
                }
                className="p-1.5 rounded-lg bg-white border border-zinc-200 hover:bg-zinc-100 disabled:opacity-40 cursor-pointer"
                title="Increase Columns"
              >
                <Plus className="w-3.5 h-3.5 text-zinc-700" />
              </button>
            </div>
          </div>

          {/* Dynamic Visible Grid Slots Stepper */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 font-bold text-zinc-700">
              <LayoutGrid className="w-3.5 h-3.5 text-emerald-600" />
              <span>Visible Banner Grid Slots</span>
            </label>
            <div className="flex items-center justify-between bg-zinc-50 border border-zinc-200 rounded-xl p-1">
              <button
                type="button"
                disabled={gridConfig.maxGridItems <= 1}
                onClick={() =>
                  updateGridConfig({
                    maxGridItems: Math.max(1, gridConfig.maxGridItems - 1),
                  })
                }
                className="p-1.5 rounded-lg bg-white border border-zinc-200 hover:bg-zinc-100 disabled:opacity-40 cursor-pointer"
                title="Decrease Grid Slots"
              >
                <Minus className="w-3.5 h-3.5 text-zinc-700" />
              </button>
              <span className="font-bold text-zinc-900 tabular-nums">
                {gridConfig.maxGridItems} {gridConfig.maxGridItems === 1 ? 'Slot' : 'Slots'}
              </span>
              <button
                type="button"
                disabled={gridConfig.maxGridItems >= 12}
                onClick={() =>
                  updateGridConfig({
                    maxGridItems: Math.min(12, gridConfig.maxGridItems + 1),
                  })
                }
                className="p-1.5 rounded-lg bg-white border border-zinc-200 hover:bg-zinc-100 disabled:opacity-40 cursor-pointer"
                title="Increase Grid Slots"
              >
                <Plus className="w-3.5 h-3.5 text-zinc-700" />
              </button>
            </div>
          </div>

          {/* Card Ratio & Gap */}
          <div className="space-y-1.5">
            <label className="block font-bold text-zinc-700">Aspect Ratio &amp; Spacing</label>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={gridConfig.cardRatio}
                onChange={(e) =>
                  updateGridConfig({
                    cardRatio: e.target.value as HeroGridConfig['cardRatio'],
                  })
                }
                className="px-2.5 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-semibold text-zinc-900 focus:outline-none"
              >
                <option value="16/9">16:9 Wide</option>
                <option value="4/3">4:3 Classic</option>
                <option value="21/9">21:9 Cinema</option>
              </select>
              <select
                value={gridConfig.gridGap}
                onChange={(e) =>
                  updateGridConfig({
                    gridGap: e.target.value as HeroGridConfig['gridGap'],
                  })
                }
                className="px-2.5 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-semibold text-zinc-900 focus:outline-none"
              >
                <option value="compact">Gap: Compact</option>
                <option value="normal">Gap: Normal</option>
                <option value="wide">Gap: Wide</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 font-semibold text-zinc-700 cursor-pointer">
              <input
                type="checkbox"
                checked={gridConfig.showOverlayText}
                onChange={(e) => updateGridConfig({ showOverlayText: e.target.checked })}
                className="rounded border-zinc-300 text-emerald-600"
              />
              <span>Show Headline &amp; CTA Overlay on Grid Cards</span>
            </label>

            <div className="flex items-center gap-2">
              <span className="font-semibold text-zinc-600">Auto-Slide:</span>
              <button
                type="button"
                onClick={() =>
                  updateGridConfig({
                    autoPlayMs: gridConfig.autoPlayMs > 0 ? 0 : 5500,
                  })
                }
                className={`px-3 py-1 rounded-lg font-bold text-xs cursor-pointer transition-colors ${
                  gridConfig.autoPlayMs > 0
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-zinc-200 text-zinc-700 hover:bg-zinc-300'
                }`}
              >
                {gridConfig.autoPlayMs > 0 ? 'ON' : 'OFF'}
              </button>
              <select
                value={gridConfig.autoPlayMs}
                onChange={(e) => updateGridConfig({ autoPlayMs: Number(e.target.value) })}
                className="px-2.5 py-1 bg-zinc-50 border border-zinc-200 rounded-lg font-semibold text-zinc-800"
              >
                <option value={0}>Off</option>
                <option value={4000}>Fast (4s)</option>
                <option value={5500}>Normal (5.5s)</option>
                <option value={8000}>Slow (8s)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 text-zinc-500 font-medium tabular-nums">
            <span>{activeCount} active</span>
            <span aria-hidden="true">·</span>
            <span>{draftBanners.length} total banners</span>
          </div>
        </div>
      </div>

      {dirty && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
          <span className="font-semibold">
            You have unsaved Hero Banner grid or order changes. Click Save Changes to publish live.
          </span>
          <button
            type="button"
            disabled={savingAll}
            onClick={handleSaveAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{savingAll ? 'Saving...' : 'Save Changes Now'}</span>
          </button>
        </div>
      )}

      {/* Dynamic Live Preview Grid of Banner Cards */}
      <div className={`grid ${previewGridCls} gap-4`}>
        {draftBanners.map((banner, idx) => (
          <div
            key={banner.id}
            className={`bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-xs flex flex-col justify-between transition-opacity ${
              banner.isActive === false ? 'opacity-60' : ''
            } ${banner.colSpan === 2 && gridConfig.gridColumns >= 2 ? 'lg:col-span-2' : ''}`}
          >
            <div className="relative aspect-video bg-zinc-100 overflow-hidden">
              <BannerMediaSurface
                desktopSrc={banner.desktopImage}
                mobileSrc={banner.mobileImage}
                alt={banner.title}
                className="w-full h-full object-cover"
              />
              <div className="sz-hero-scrim absolute inset-0 pointer-events-none" />

              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 text-[11px] font-bold text-white">
                <span className="px-2 py-0.5 rounded bg-zinc-950/80 tabular-nums">
                  #{idx + 1} {banner.badgeText ? `· ${banner.badgeText}` : ''}
                </span>
                <span className="px-2 py-0.5 rounded bg-zinc-950/80 tabular-nums">
                  {banner.colSpan === 2 ? '2x Wide' : '1x Col'}
                </span>
              </div>

              <div className="sz-hero-overlay-bottom p-3 text-white">
                <h4 className="font-bold text-sm line-clamp-1">{banner.title}</h4>
                {banner.subtitle && (
                  <p className="text-[11px] text-zinc-200 line-clamp-1 mt-0.5">{banner.subtitle}</p>
                )}
              </div>
            </div>

            <div className="p-3.5 space-y-3 bg-white">
              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span className="font-mono truncate">
                  {banner.buttonText || 'Shop'} → {banner.buttonUrl || '/shop'}
                </span>
                <span className="shrink-0 font-semibold text-zinc-700">
                  {banner.isActive !== false ? 'Visible' : 'Hidden'}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-zinc-100">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveBanner(idx, -1)}
                    className="p-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 disabled:opacity-40 cursor-pointer"
                    title="Move Up"
                  >
                    <ArrowUp className="w-3.5 h-3.5 text-zinc-700" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draftBanners.length - 1}
                    onClick={() => moveBanner(idx, 1)}
                    className="p-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 disabled:opacity-40 cursor-pointer"
                    title="Move Down"
                  >
                    <ArrowDown className="w-3.5 h-3.5 text-zinc-700" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleBannerColSpan(banner.id)}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      banner.colSpan === 2
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                    }`}
                    title="Toggle Column Span (1x / 2x Wide)"
                  >
                    {banner.colSpan === 2 ? '2x' : '1x'}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleBannerActive(banner.id)}
                    className="p-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 cursor-pointer"
                    title={banner.isActive !== false ? 'Hide Banner' : 'Show Banner'}
                  >
                    {banner.isActive !== false ? (
                      <Eye className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-zinc-400" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(banner)}
                    className="px-2.5 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>

                  {confirmDeleteId === banner.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeleteBanner(banner)}
                        className="px-2 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(banner.id)}
                      className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                      title="Delete Banner"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}

        {/* Quick Add Card right inside the grid */}
        <button
          type="button"
          onClick={openAddModal}
          className="sz-hero-add-card rounded-2xl border-2 border-dashed border-zinc-300 hover:border-emerald-500 hover:bg-emerald-50 flex flex-col items-center justify-center gap-2 text-zinc-500 hover:text-emerald-700 transition-colors cursor-pointer p-6"
        >
          <Plus className="w-7 h-7" />
          <span className="text-xs font-bold">Add New Banner to Grid</span>
          <span className="text-[11px] text-zinc-400">Direct image upload or URL</span>
        </button>
      </div>

      {/* Add / Edit Banner Modal with Direct Image Upload */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-zinc-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="text-base font-bold text-zinc-900">
                {editingBanner ? `Edit Hero Banner: ${editingBanner.title}` : 'Add New Hero Banner'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveModal} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-zinc-800 mb-1">
                    Banner Headline Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. iPhone 16 Pro Max Now Available"
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-lg font-medium focus:bg-white outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-800 mb-1">Badge / Highlight Text</label>
                  <input
                    type="text"
                    value={badgeText}
                    onChange={(e) => setBadgeText(e.target.value)}
                    placeholder="e.g. FLASH OFFER"
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-lg font-semibold focus:bg-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-zinc-800 mb-1">Subtitle / Description</label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="e.g. Official warranty, 0% EMI and express delivery"
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-lg focus:bg-white outline-none"
                />
              </div>

              {/* Direct Desktop Image Upload + URL */}
              <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-bold text-zinc-900">
                    Desktop Banner Image <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    disabled={uploadingDesktop}
                    onClick={() => desktopInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingDesktop ? 'Uploading...' : 'Direct Upload Image'}</span>
                  </button>
                  <input
                    ref={desktopInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleDirectUpload(f, 'desktop');
                      e.target.value = '';
                    }}
                  />
                </div>

                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0];
                    if (f) handleDirectUpload(f, 'desktop');
                  }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
                >
                  <div className="lg:col-span-5 aspect-video rounded-lg overflow-hidden bg-zinc-200 border border-zinc-300 flex items-center justify-center">
                    {desktopImage ? (
                      <BannerMediaSurface
                        desktopSrc={desktopImage}
                        alt="Desktop banner preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[11px] text-zinc-500 text-center px-2">
                        Drop image here or click upload
                      </span>
                    )}
                  </div>
                  <div className="lg:col-span-7 space-y-2">
                    <input
                      type="text"
                      value={desktopImage}
                      onChange={(e) => setDesktopImage(e.target.value)}
                      placeholder="Uploaded URL or paste https://..."
                      className="w-full px-3 py-2 bg-white border border-zinc-300 rounded-lg font-mono focus:outline-none focus:border-zinc-900"
                    />
                    <p className="text-[11px] text-zinc-500">
                      Supports JPG, PNG, WebP. Images are automatically optimized and saved to server storage.
                    </p>
                  </div>
                </div>
              </div>

              {/* Direct Mobile Image Upload + URL */}
              <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-bold text-zinc-900">Mobile Banner Image (Optional)</label>
                  <div className="flex items-center gap-2">
                    {desktopImage && (
                      <button
                        type="button"
                        onClick={() => setMobileImage(desktopImage)}
                        className="px-2.5 py-1.5 bg-white border border-zinc-300 hover:bg-zinc-100 text-zinc-700 rounded-lg font-semibold cursor-pointer"
                      >
                        Same as Desktop
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={uploadingMobile}
                      onClick={() => mobileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingMobile ? 'Uploading...' : 'Upload Mobile Image'}</span>
                    </button>
                    <input
                      ref={mobileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleDirectUpload(f, 'mobile');
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>

                <input
                  type="text"
                  value={mobileImage}
                  onChange={(e) => setMobileImage(e.target.value)}
                  placeholder="Optional mobile-specific image URL (defaults to desktop image)"
                  className="w-full px-3 py-2 bg-white border border-zinc-300 rounded-lg font-mono focus:outline-none focus:border-zinc-900"
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-zinc-800 mb-1">Button Call To Action</label>
                  <input
                    type="text"
                    value={buttonText}
                    onChange={(e) => setButtonText(e.target.value)}
                    placeholder="Shop Now"
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-lg font-bold focus:bg-white outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-800 mb-1">Quick Link Preset</label>
                  <select
                    value={ROUTE_PRESETS.some((r) => r.value === buttonUrl) ? buttonUrl : ''}
                    onChange={(e) => {
                      if (e.target.value) setButtonUrl(e.target.value);
                    }}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-lg focus:bg-white outline-none"
                  >
                    <option value="">Custom link...</option>
                    {ROUTE_PRESETS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-zinc-800 mb-1">Button Link URL</label>
                  <input
                    type="text"
                    value={buttonUrl}
                    onChange={(e) => setButtonUrl(e.target.value)}
                    placeholder="/shop or /product/..."
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-lg font-mono focus:bg-white outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-center">
                <div>
                  <label className="block font-bold text-zinc-800 mb-1">Display Order</label>
                  <input
                    type="number"
                    min={1}
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-lg font-bold focus:bg-white outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-800 mb-1">Grid Width</label>
                  <select
                    value={colSpan}
                    onChange={(e) => setColSpan(Number(e.target.value) === 2 ? 2 : 1)}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-lg font-bold focus:bg-white outline-none"
                  >
                    <option value={1}>1x Standard Column</option>
                    <option value={2}>2x Wide Featured</option>
                  </select>
                </div>
                <div className="pt-4">
                  <label className="inline-flex items-center gap-2 font-bold text-zinc-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="rounded border-zinc-300 text-emerald-600"
                    />
                    <span>Active / Visible on Storefront</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-3 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 border border-zinc-200 rounded-xl font-bold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingModal}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl font-bold cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingModal ? 'Saving...' : editingBanner ? 'Save Banner' : 'Create Banner'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
