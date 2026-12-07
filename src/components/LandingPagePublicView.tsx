import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Maximize2,
  Minus,
  PackageCheck,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Star,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import {
  LandingPage,
  LandingPageHeroSlide,
  LandingPagePricingTier,
  LandingPageTheme,
  Order,
} from '../types';

interface LandingPagePublicViewProps {
  slug?: string;
  previewData?: LandingPage | null;
  isAdminPreview?: boolean;
  onNavigate?: (view: string, param?: string) => void;
  onTrackConversion?: (order: Order, page: LandingPage) => void;
}

const THEME_CONFIG: Record<
  LandingPageTheme,
  {
    rootBg: string;
    rootText: string;
    surfaceBg: string;
    surfaceBorder: string;
    mutedText: string;
    accentBtn: string;
    accentText: string;
    accentSoftBg: string;
    heroRightBg: string;
    tableHeadBg: string;
    flashStripBg: string;
  }
> = {
  daraz: {
    rootBg: 'bg-zinc-50',
    rootText: 'text-zinc-900',
    surfaceBg: 'bg-white',
    surfaceBorder: 'border-zinc-200',
    mutedText: 'text-zinc-600',
    accentBtn: 'bg-orange-600 hover:bg-orange-700 text-white',
    accentText: 'text-orange-600',
    accentSoftBg: 'bg-orange-50 text-orange-700 border-orange-200',
    heroRightBg: 'bg-zinc-100',
    tableHeadBg: 'bg-orange-50',
    flashStripBg: 'bg-zinc-900 text-white',
  },
  obsidian: {
    rootBg: 'bg-zinc-950',
    rootText: 'text-zinc-100',
    surfaceBg: 'bg-zinc-900',
    surfaceBorder: 'border-zinc-800',
    mutedText: 'text-zinc-400',
    accentBtn: 'bg-amber-500 hover:bg-amber-400 text-zinc-950',
    accentText: 'text-amber-400',
    accentSoftBg: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
    heroRightBg: 'bg-zinc-900',
    tableHeadBg: 'bg-zinc-900',
    flashStripBg: 'bg-zinc-900 text-amber-300',
  },
  editorial: {
    rootBg: 'bg-white',
    rootText: 'text-zinc-900',
    surfaceBg: 'bg-zinc-50',
    surfaceBorder: 'border-zinc-200',
    mutedText: 'text-zinc-500',
    accentBtn: 'bg-zinc-900 hover:bg-zinc-800 text-white',
    accentText: 'text-zinc-900',
    accentSoftBg: 'bg-zinc-100 text-zinc-800 border-zinc-300',
    heroRightBg: 'bg-zinc-100',
    tableHeadBg: 'bg-zinc-100',
    flashStripBg: 'bg-zinc-900 text-white',
  },
  cobalt: {
    rootBg: 'bg-slate-50',
    rootText: 'text-slate-900',
    surfaceBg: 'bg-white',
    surfaceBorder: 'border-slate-200',
    mutedText: 'text-slate-500',
    accentBtn: 'bg-blue-700 hover:bg-blue-800 text-white',
    accentText: 'text-blue-700',
    accentSoftBg: 'bg-blue-50 text-blue-700 border-blue-200',
    heroRightBg: 'bg-slate-100',
    tableHeadBg: 'bg-slate-100',
    flashStripBg: 'bg-slate-900 text-white',
  },
  emerald: {
    rootBg: 'bg-white',
    rootText: 'text-zinc-900',
    surfaceBg: 'bg-zinc-50',
    surfaceBorder: 'border-zinc-200',
    mutedText: 'text-zinc-600',
    accentBtn: 'bg-emerald-700 hover:bg-emerald-800 text-white',
    accentText: 'text-emerald-700',
    accentSoftBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    heroRightBg: 'bg-zinc-100',
    tableHeadBg: 'bg-zinc-100',
    flashStripBg: 'bg-emerald-900 text-white',
  },
};

function formatBdt(amount: number): string {
  return `৳${Math.round(Number(amount) || 0).toLocaleString('en-US')}`;
}

export const LandingPagePublicView: React.FC<LandingPagePublicViewProps> = ({
  slug,
  previewData,
  isAdminPreview = false,
  onNavigate,
  onTrackConversion,
}) => {
  const [page, setPage] = useState<LandingPage | null>(previewData || null);
  const [loading, setLoading] = useState<boolean>(!previewData && Boolean(slug));
  const [loadError, setLoadError] = useState<string | null>(null);

  // Sliders & Animations State
  const [heroIdx, setHeroIdx] = useState<number>(0);
  const [heroPaused, setHeroPaused] = useState<boolean>(false);
  const [galleryIdx, setGalleryIdx] = useState<number>(0);
  const [galleryAutoPlay, setGalleryAutoPlay] = useState<boolean>(true);
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [countdownSeconds, setCountdownSeconds] = useState<number>(14 * 3600 + 28 * 60);

  // Express Checkout & Package Selection State
  const [selectedTierId, setSelectedTierId] = useState<string>('');
  const [qty, setQty] = useState<number>(1);
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [city, setCity] = useState<'Dhaka' | 'Outside Dhaka'>('Dhaka');
  const [address, setAddress] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'bkash' | 'nagad' | 'card'>('cod');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  // Touch Swipe Tracking & Sandboxed Custom Code Iframe
  const heroTouchX = useRef<number | null>(null);
  const galleryTouchX = useRef<number | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [iframeHeight, setIframeHeight] = useState<number>(860);

  useEffect(() => {
    setIframeHeight(860);
  }, [page?.customHtml]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) return;
      const data = e.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'SZ_LP_HEIGHT') {
        const h = Number(data.height);
        if (Number.isFinite(h) && h > 200) {
          setIframeHeight(Math.max(420, Math.min(20000, Math.round(h))));
        }
      } else if (data.type === 'SZ_LP_SCROLL_ORDER') {
        const el = document.getElementById('lp-order-form');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (previewData) {
      setPage(previewData);
      setHeroIdx(0);
      setGalleryIdx(0);
      setFailedImages({});
      setLoading(false);
      setLoadError(null);
      if (previewData.flashCountdownHours) {
        setCountdownSeconds(previewData.flashCountdownHours * 3600 + 18 * 60);
      }
      return;
    }
    if (!slug) return;
    let active = true;
    setLoading(true);
    setLoadError(null);
    api
      .getPublicLandingPage(slug, isAdminPreview)
      .then((res) => {
        if (!active) return;
        if (res.landingPage) {
          setPage(res.landingPage);
          setHeroIdx(0);
          setGalleryIdx(0);
          setFailedImages({});
          if (res.landingPage.flashCountdownHours) {
            setCountdownSeconds(res.landingPage.flashCountdownHours * 3600 + 18 * 60);
          }
          if (typeof document !== 'undefined' && res.landingPage.seo?.title) {
            document.title = res.landingPage.seo.title;
          }
        } else {
          setLoadError('Landing page could not be found.');
        }
      })
      .catch((err: any) => {
        if (!active) return;
        setLoadError(err?.message || 'Landing page not found or still in draft.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, previewData, isAdminPreview]);

  // Derived Slides & Gallery
  const gallery = useMemo(() => {
    if (!page) return [];
    const list =
      Array.isArray(page.galleryImages) && page.galleryImages.length > 0
        ? page.galleryImages
        : page.productImage
        ? [page.productImage]
        : ['/assets/images/lp_studio_flagship_hero.jpg'];
    return Array.from(new Set(list.filter(Boolean)));
  }, [page]);

  const heroSlides: LandingPageHeroSlide[] = useMemo(() => {
    if (!page) return [];
    if (Array.isArray(page.heroSlides) && page.heroSlides.length > 0) {
      return page.heroSlides;
    }
    const baseImg = gallery[0] || page.productImage || '/assets/images/lp_studio_flagship_hero.jpg';
    const altImg = gallery[1] || baseImg;
    return [
      {
        badgeText: page.heroEyebrow || 'Official Offer',
        headline: page.heroHeadline || page.productName,
        subheadline: page.heroSubheadline || '',
        imageUrl: baseImg,
        ctaLabel: page.primaryCtaLabel || 'Order Now with COD',
        highlightNote: 'Dhaka 24h Express · Open-Box Check Available',
      },
      {
        badgeText: '7-Day Replacement Guarantee',
        headline: `${page.productName} · Verified Authentic Box`,
        subheadline: page.offerNotice || 'Delivered directly via SuzitMart nationwide express courier.',
        imageUrl: altImg,
        ctaLabel: page.primaryCtaLabel || 'Claim Offer Now',
        highlightNote: 'Cash on Delivery · bKash · Nagad · Card',
      },
    ];
  }, [page, gallery]);

  const pricingTiers: LandingPagePricingTier[] = useMemo(() => {
    if (!page) return [];
    if (Array.isArray(page.pricingTiers) && page.pricingTiers.length > 0) {
      return page.pricingTiers;
    }
    const base = Number(page.price || 0);
    const reg = Number(page.compareAtPrice || base);
    return [
      {
        id: 'auto-tier-1',
        name: 'Single Pack',
        quantity: 1,
        price: base,
        compareAtPrice: reg > base ? reg : undefined,
        badgeText: 'Standard Offer',
        shippingLabel: 'Dhaka ৳80 · Nationwide ৳130',
        features: ['1x Official Sealed Unit', '7-Day Replacement Warranty', 'Inspect Parcel Before Payment'],
        isPopular: false,
      },
      {
        id: 'auto-tier-2',
        name: 'Duo Value Combo',
        quantity: 2,
        price: Math.round(base * 2 * 0.92),
        compareAtPrice: Math.round(reg * 2),
        badgeText: 'Most Popular',
        shippingLabel: 'Free Express Delivery',
        features: ['2x Official Sealed Units', '8% Instant Combo Discount', 'Priority Dispatch'],
        isPopular: true,
      },
      {
        id: 'auto-tier-3',
        name: 'Family 3-Pack',
        quantity: 3,
        price: Math.round(base * 3 * 0.86),
        compareAtPrice: Math.round(reg * 3),
        badgeText: 'Best Value',
        shippingLabel: 'Free VIP Courier',
        features: ['3x Official Sealed Units', '14% Bundle Savings', 'Dedicated Warranty Support'],
        isPopular: false,
      },
    ];
  }, [page]);

  // Keep selected tier synced on initial load
  useEffect(() => {
    if (pricingTiers.length > 0 && !selectedTierId) {
      setSelectedTierId(pricingTiers[0].id);
      setQty(pricingTiers[0].quantity || 1);
    }
  }, [pricingTiers, selectedTierId]);

  // Hero Slider Auto-Advance
  useEffect(() => {
    if (heroPaused || heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % heroSlides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [heroPaused, heroSlides.length]);

  // Gallery Slider Auto-Advance
  useEffect(() => {
    if (!galleryAutoPlay || lightboxOpen || gallery.length <= 1) return;
    const timer = window.setInterval(() => {
      setGalleryIdx((prev) => (prev + 1) % gallery.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [galleryAutoPlay, lightboxOpen, gallery.length]);

  // Live Flash Countdown
  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdownSeconds((s) => (s > 1 ? s - 1 : 12 * 3600));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-white text-zinc-600 text-sm">
        Loading campaign page...
      </div>
    );
  }

  if (loadError || !page) {
    return (
      <div className="max-w-xl mx-auto px-6 py-20 text-center space-y-4">
        <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
        <h1 className="text-xl font-bold text-zinc-900">Landing Page Unavailable</h1>
        <p className="text-sm text-zinc-500">{loadError || 'This campaign page does not exist.'}</p>
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className="px-5 py-2.5 bg-zinc-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Browse SuzitMart Catalog
          </button>
        )}
      </div>
    );
  }

  const theme = THEME_CONFIG[page.theme || 'daraz'] || THEME_CONFIG.daraz;
  const isDark = page.theme === 'obsidian';

  const unitPrice = Number(page.price || 0);
  const activeTier = pricingTiers.find((t) => t.id === selectedTierId);
  const matchesTierExact = activeTier && qty === activeTier.quantity;
  const subtotal = matchesTierExact ? activeTier.price : unitPrice * qty;
  const hasFreeTierShipping =
    matchesTierExact && activeTier.shippingLabel.toLowerCase().includes('free');
  const shippingFee = subtotal >= 50000 || hasFreeTierShipping ? 0 : city === 'Dhaka' ? 80 : 130;
  const grandTotal = subtotal + shippingFee;
  const savings =
    page.compareAtPrice && page.compareAtPrice > unitPrice ? page.compareAtPrice - unitPrice : 0;
  const discountPct =
    page.compareAtPrice && page.compareAtPrice > unitPrice
      ? Math.round(((page.compareAtPrice - unitPrice) / page.compareAtPrice) * 100)
      : 0;

  const hh = String(Math.floor(countdownSeconds / 3600)).padStart(2, '0');
  const mm = String(Math.floor((countdownSeconds % 3600) / 60)).padStart(2, '0');
  const ss = String(countdownSeconds % 60).padStart(2, '0');

  const scrollToOrder = () => {
    const el = document.getElementById('lp-order-form');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSelectPackage = (tier: LandingPagePricingTier) => {
    setSelectedTierId(tier.id);
    setQty(Math.max(1, tier.quantity || 1));
    scrollToOrder();
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (previewData) {
      setOrderError('Preview Mode: Save & publish this page to accept live customer orders.');
      return;
    }
    if (!customerName.trim() || !customerPhone.trim() || !address.trim()) {
      setOrderError('Please fill in your full name, mobile number, and delivery address.');
      return;
    }
    if (!/^01\d{9}$/.test(customerPhone.replace(/\D/g, '').slice(-11))) {
      setOrderError('Enter a valid 11-digit Bangladeshi mobile number (e.g. 017XXXXXXXX).');
      return;
    }

    setSubmitting(true);
    setOrderError(null);
    try {
      const cleanPhone = customerPhone.replace(/\D/g, '').slice(-11);
      const effectiveUnitPrice = qty > 0 ? Math.round(subtotal / qty) : unitPrice;
      const res: any = await api.checkout({
        customerName: customerName.trim(),
        customerPhone: cleanPhone,
        address: address.trim(),
        area: city === 'Dhaka' ? 'Dhaka City' : 'Outside Dhaka',
        city,
        isDhaka: city === 'Dhaka',
        notes:
          notes.trim() ||
          `Ordered from Landing Page /lp/${page.slug}${activeTier ? ` (${activeTier.name})` : ''}`,
        paymentMethod,
        landingPageSlug: page.slug,
        items: [
          {
            productId: page.linkedProductId || page.id,
            productName: activeTier && matchesTierExact ? `${page.productName} (${activeTier.name})` : page.productName,
            image: page.productImage,
            price: effectiveUnitPrice,
            quantity: qty,
            sku: page.sku || `LP-${page.slug.toUpperCase()}`,
          },
        ],
        attribution: {
          landingPage: `/lp/${page.slug}`,
          utmSource: 'landing_page',
          utmCampaign: page.slug,
        },
      } as any);

      if (res?.success && res?.order) {
        setPlacedOrder(res.order);
        onTrackConversion?.(res.order, page);
      } else {
        setOrderError(res?.error || 'Could not place order. Please check your details.');
      }
    } catch (err: any) {
      setOrderError(err?.message || 'Failed to submit order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const isCustomCodeMode = page.renderMode === 'custom_code' && Boolean(page.customHtml?.trim());
  const showNativeOrderSection = !isCustomCodeMode || page.showNativeOrderForm !== false;

  return (
    <div className={`${theme.rootBg} ${theme.rootText} min-h-screen antialiased overflow-x-clip pb-20 md:pb-0`}>
      {isCustomCodeMode ? (
        <div className="w-full bg-white">
          <iframe
            ref={iframeRef}
            title={page.title || page.productName || 'Landing Page'}
            srcDoc={page.customHtml}
            sandbox="allow-scripts allow-forms"
            className="w-full border-0 block bg-white"
            style={{ height: `${iframeHeight}px`, minHeight: '520px' }}
          />
        </div>
      ) : (
        <>
          <style>{`
            @keyframes lpKenBurns {
              0% { transform: scale(1); }
              100% { transform: scale(1.06); }
            }
            .lp-ken-burns {
              animation: lpKenBurns 7s ease-out infinite alternate;
            }
            @media (prefers-reduced-motion: reduce) {
              .lp-ken-burns { animation: none !important; }
            }
          `}</style>

          {/* 3-Zone Clean Sticky Top Bar */}
          <header
            className={`border-b ${theme.surfaceBorder} sticky top-0 z-30 backdrop-blur-md ${
              isDark ? 'bg-zinc-950/90' : 'bg-white/95'
            }`}
          >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate && onNavigate('home')}
            className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            SuzitMart
          </button>

          <nav className={`hidden md:flex items-center gap-6 text-sm font-medium ${theme.mutedText}`}>
            <a href="#lp-hero" className="hover:underline whitespace-nowrap shrink-0">
              Overview
            </a>
            <a href="#lp-gallery" className="hover:underline whitespace-nowrap shrink-0">
              Gallery
            </a>
            <a href="#lp-features" className="hover:underline whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#lp-pricing" className="hover:underline whitespace-nowrap shrink-0">
              Pricing
            </a>
            <a href="#lp-faq" className="hover:underline whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={scrollToOrder}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${theme.accentBtn}`}
            >
              Order Now
            </button>
          </div>
        </div>
      </header>

      {/* 1. DARAZ-RESPONSIVE ANIMATED HERO BANNER SLIDER */}
      <section
        id="lp-hero"
        className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-6 lg:py-10"
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
      >
        <div
          className={`relative rounded-2xl border ${theme.surfaceBorder} ${theme.surfaceBg} overflow-hidden shadow-sm`}
          onTouchStart={(e) => {
            heroTouchX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (heroTouchX.current === null) return;
            const dx = (e.changedTouches[0]?.clientX ?? 0) - heroTouchX.current;
            if (Math.abs(dx) > 40) {
              setHeroIdx((prev) =>
                dx < 0 ? (prev + 1) % heroSlides.length : (prev - 1 + heroSlides.length) % heroSlides.length
              );
            }
            heroTouchX.current = null;
          }}
        >
          {/* Sliding Banner Track */}
          <div
            className="flex transition-transform duration-500 ease-out"
            style={{ transform: `translate3d(-${heroIdx * 100}%, 0, 0)` }}
          >
            {heroSlides.map((slide, sIdx) => {
              const imgUrl = slide.imageUrl || page.productImage;
              const isBroken = Boolean(failedImages[`hero-${sIdx}-${imgUrl}`]);
              return (
                <div
                  key={sIdx}
                  className="w-full shrink-0 grid grid-cols-1 lg:grid-cols-12 items-stretch"
                >
                  {/* Visual Banner Media (Top on Mobile like Daraz Home Banner, Right on Desktop) */}
                  <div
                    className={`relative lg:order-2 lg:col-span-6 aspect-[16/10] sm:aspect-[16/9] lg:aspect-auto lg:min-h-[420px] ${theme.heroRightBg} overflow-hidden`}
                  >
                    {imgUrl && !isBroken ? (
                      <img
                        src={imgUrl}
                        alt={slide.headline}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [`hero-${sIdx}-${imgUrl}`]: true }))
                        }
                        className={`w-full h-full object-cover ${sIdx === heroIdx ? 'lp-ken-burns' : ''}`}
                      />
                    ) : (
                      <div className="w-full h-full p-6 flex flex-col items-center justify-center text-center gap-2">
                        <PackageCheck className={`w-10 h-10 ${theme.accentText}`} />
                        <div className="text-sm font-bold">{page.productName}</div>
                      </div>
                    )}

                    {/* Mobile / Scrim Overlay with Quick Daraz Offer Stamp */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent flex flex-col justify-between p-3 sm:p-5 pointer-events-none">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-1 rounded bg-black/75 text-white text-[11px] font-semibold backdrop-blur-sm">
                          {slide.badgeText}
                        </span>
                        {discountPct > 0 && (
                          <span className="px-2.5 py-1 rounded bg-orange-600 text-white text-[11px] font-bold font-mono tabular-nums">
                            -{discountPct}% OFF
                          </span>
                        )}
                      </div>

                      <div className="lg:hidden text-white space-y-1">
                        <div className="text-xs text-white/90 font-medium truncate">
                          {page.productName}
                        </div>
                        <div className="flex items-baseline gap-2.5">
                          <span className="text-xl font-bold font-mono tabular-nums">
                            {formatBdt(unitPrice)}
                          </span>
                          {savings > 0 && (
                            <span className="text-xs line-through text-white/75 font-mono tabular-nums">
                              {formatBdt(page.compareAtPrice || 0)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Full Detailed Offer Content (Bottom on Mobile, Left on Desktop) */}
                  <div className="lg:order-1 lg:col-span-6 p-4 sm:p-7 lg:p-10 flex flex-col justify-center space-y-4 sm:space-y-5">
                    <div className={`text-xs font-semibold ${theme.accentText}`}>
                      {page.heroEyebrow}
                    </div>

                    <h1
                      className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-[1.12] max-w-xl"
                      style={{ textWrap: 'balance' } as React.CSSProperties}
                    >
                      {slide.headline}
                    </h1>

                    <p className={`text-xs sm:text-sm leading-relaxed max-w-lg ${theme.mutedText}`}>
                      {slide.subheadline}
                    </p>

                    {/* Desktop + Tablet Full Price & Savings Block */}
                    <div className="hidden lg:flex flex-wrap items-baseline gap-3 pt-1">
                      <span className="text-3xl font-bold font-mono tabular-nums">
                        {formatBdt(unitPrice)}
                      </span>
                      {savings > 0 && (
                        <>
                          <span className={`text-base line-through font-mono tabular-nums ${theme.mutedText}`}>
                            {formatBdt(page.compareAtPrice || 0)}
                          </span>
                          <span className={`text-xs font-bold tabular-nums ${theme.accentText}`}>
                            Save {formatBdt(savings)}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Slide Perk & Mobile Action Row */}
                    {slide.highlightNote && (
                      <div className={`text-xs font-medium ${theme.mutedText}`}>
                        {slide.highlightNote}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={scrollToOrder}
                        className={`w-full sm:w-auto px-5 py-3 text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap ${theme.accentBtn}`}
                      >
                        <span>{slide.ctaLabel || page.primaryCtaLabel}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <a
                        href="#lp-gallery"
                        className={`w-full sm:w-auto px-4 py-3 text-xs font-semibold rounded-xl border ${theme.surfaceBorder} text-center hover:opacity-80 transition-opacity`}
                      >
                        View Gallery ({gallery.length})
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Slider Arrows */}
          {heroSlides.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setHeroIdx((p) => (p - 1 + heroSlides.length) % heroSlides.length)}
                className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white items-center justify-center cursor-pointer transition-colors z-10"
                aria-label="Previous slide"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setHeroIdx((p) => (p + 1) % heroSlides.length)}
                className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white items-center justify-center cursor-pointer transition-colors z-10"
                aria-label="Next slide"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}

          {/* Bottom Animated Indicator Dots + Flash Sale Ticker Strip */}
          <div className={`border-t ${theme.surfaceBorder} ${theme.flashStripBg} px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs`}>
            <div className="flex items-center gap-2.5">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold">Limited Campaign Ends In</span>
              <span className="font-mono font-bold tabular-nums tracking-wider">
                {hh}:{mm}:{ss}
              </span>
            </div>

            {heroSlides.length > 1 && (
              <div className="flex items-center gap-1.5">
                {heroSlides.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setHeroIdx(idx)}
                    aria-label={`Go to banner slide ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      heroIdx === idx ? 'w-6 bg-orange-500' : 'w-2 bg-white/40 hover:bg-white/70'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. 4-COLUMN QUANTIFIED PROOF STRIP */}
      {page.proofMetrics && page.proofMetrics.length > 0 && (
        <section className={`border-y ${theme.surfaceBorder} ${theme.surfaceBg}`}>
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {page.proofMetrics.slice(0, 4).map((m, i) => (
              <div key={i} className="space-y-0.5">
                <div className="text-lg sm:text-2xl font-bold font-mono tabular-nums">{m.value}</div>
                <div className="text-xs sm:text-sm font-semibold">{m.label}</div>
                <div className={`text-[11px] sm:text-xs ${theme.mutedText}`}>{m.context}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. PRODUCT IMAGE GALLERY SLIDER WITH SMOOTH ANIMATIONS */}
      {gallery.length > 0 && (
        <section id="lp-gallery" className="max-w-6xl mx-auto px-3 sm:px-6 py-10 sm:py-14 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Product Gallery Showcase</h2>
              <p className={`text-xs sm:text-sm ${theme.mutedText}`}>
                Swipe or tap thumbnails to inspect hardware design, lifestyle usage, and retail packaging.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setGalleryAutoPlay((v) => !v)}
                className={`px-3 py-1.5 rounded-lg border ${theme.surfaceBorder} ${theme.surfaceBg} text-xs font-semibold flex items-center gap-1.5 cursor-pointer`}
              >
                {galleryAutoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{galleryAutoPlay ? 'Auto Slide On' : 'Auto Slide Off'}</span>
              </button>
              <button
                type="button"
                onClick={() => setGalleryIdx((p) => (p - 1 + gallery.length) % gallery.length)}
                className={`p-2 rounded-lg border ${theme.surfaceBorder} ${theme.surfaceBg} cursor-pointer`}
                aria-label="Previous photo"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setGalleryIdx((p) => (p + 1) % gallery.length)}
                className={`p-2 rounded-lg border ${theme.surfaceBorder} ${theme.surfaceBg} cursor-pointer`}
                aria-label="Next photo"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            className={`relative rounded-2xl border ${theme.surfaceBorder} ${theme.heroRightBg} overflow-hidden`}
            onTouchStart={(e) => {
              galleryTouchX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (galleryTouchX.current === null) return;
              const dx = (e.changedTouches[0]?.clientX ?? 0) - galleryTouchX.current;
              if (Math.abs(dx) > 40) {
                setGalleryIdx((p) =>
                  dx < 0 ? (p + 1) % gallery.length : (p - 1 + gallery.length) % gallery.length
                );
              }
              galleryTouchX.current = null;
            }}
          >
            {/* Animated Sliding Image Rail */}
            <div
              className="flex transition-transform duration-500 ease-out"
              style={{ transform: `translate3d(-${galleryIdx * 100}%, 0, 0)` }}
            >
              {gallery.map((imgUrl, idx) => {
                const caption =
                  page.galleryCaptions?.[idx] || `${page.productName} · View ${idx + 1}`;
                const broken = Boolean(failedImages[`gal-${idx}-${imgUrl}`]);
                return (
                  <div
                    key={`${imgUrl}-${idx}`}
                    className="w-full shrink-0 aspect-[16/10] sm:aspect-[16/9] max-h-[460px] relative overflow-hidden"
                  >
                    {!broken ? (
                      <img
                        src={imgUrl}
                        alt={caption}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [`gal-${idx}-${imgUrl}`]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-2">
                        <PackageCheck className={`w-10 h-10 ${theme.accentText}`} />
                        <div className="text-sm font-semibold">{caption}</div>
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent px-4 py-3 flex items-center justify-between gap-3 text-white">
                      <span className="text-xs sm:text-sm font-medium truncate">{caption}</span>
                      <span className="text-[11px] font-mono tabular-nums shrink-0">
                        {idx + 1} / {gallery.length}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="absolute top-3 right-3 p-2 rounded-lg bg-black/60 hover:bg-black/80 text-white cursor-pointer transition-colors"
              aria-label="Expand gallery image"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>

          {/* Animated Thumbnail Carousel Strip */}
          {gallery.length > 1 && (
            <div className="grid grid-cols-4 gap-2 sm:gap-3">
              {gallery.map((imgUrl, idx) => {
                const isActive = galleryIdx === idx;
                return (
                  <button
                    key={`thumb-${idx}`}
                    type="button"
                    onClick={() => setGalleryIdx(idx)}
                    className={`relative aspect-[4/3] rounded-xl overflow-hidden border-2 transition-transform cursor-pointer ${
                      isActive
                        ? isDark
                          ? 'border-amber-400 scale-[1.02]'
                          : 'border-orange-600 scale-[1.02]'
                        : `${theme.surfaceBorder} opacity-75 hover:opacity-100`
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`Thumbnail ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Lightbox Fullscreen Gallery Modal */}
      {lightboxOpen && gallery[galleryIdx] && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <div className="relative max-w-4xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              className="absolute -top-10 right-0 p-2 text-white hover:opacity-75 cursor-pointer"
              aria-label="Close lightbox"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={gallery[galleryIdx]}
              alt={page.productName}
              referrerPolicy="no-referrer"
              className="w-full max-h-[80vh] object-contain rounded-xl"
            />
          </div>
        </div>
      )}

      {/* 4. PRODUCT FEATURES (Numbered Bento Grid) */}
      {page.capabilities && page.capabilities.length > 0 && (
        <section id="lp-features" className="max-w-6xl mx-auto px-3 sm:px-6 py-10 space-y-6">
          <div className="max-w-2xl space-y-1.5">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              Key Product Highlights &amp; Specifications
            </h2>
            <p className={`text-xs sm:text-sm ${theme.mutedText}`}>
              Real performance highlights built into every unit delivered by SuzitMart.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {page.capabilities.map((cap, idx) => {
              const spanWide = idx === 0 || idx === 3;
              return (
                <div
                  key={idx}
                  className={`${spanWide ? 'md:col-span-2' : 'md:col-span-1'} ${theme.surfaceBg} border ${theme.surfaceBorder} rounded-xl p-5 sm:p-6 space-y-2.5 hover:-translate-y-0.5 transition-transform duration-200`}
                >
                  <div className={`text-xs font-mono font-bold tabular-nums ${theme.accentText}`}>
                    {cap.number}.
                  </div>
                  <h3 className="text-base sm:text-lg font-bold tracking-tight">{cap.title}</h3>
                  <p className={`text-xs sm:text-sm leading-relaxed ${theme.mutedText}`}>{cap.summary}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. INTERACTIVE PRICING PACKAGES & COMBO SECTION */}
      {pricingTiers.length > 0 && (
        <section id="lp-pricing" className="max-w-6xl mx-auto px-3 sm:px-6 py-10 space-y-6">
          <div className="max-w-2xl space-y-1.5">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              Choose Your Package &amp; Save More
            </h2>
            <p className={`text-xs sm:text-sm ${theme.mutedText}`}>
              Tap any package below to auto-apply bundle pricing in your Express Order summary.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {pricingTiers.map((tier) => {
              const isSelected = selectedTierId === tier.id;
              const tierSavings =
                tier.compareAtPrice && tier.compareAtPrice > tier.price
                  ? tier.compareAtPrice - tier.price
                  : 0;
              return (
                <div
                  key={tier.id}
                  className={`${theme.surfaceBg} border ${
                    isSelected || tier.isPopular
                      ? isDark
                        ? 'border-amber-400'
                        : 'border-orange-600'
                      : theme.surfaceBorder
                  } rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-5 transition-transform duration-200 hover:-translate-y-0.5`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={`font-bold ${theme.accentText}`}>{tier.badgeText || 'Value Pack'}</span>
                      <span className={`font-mono ${theme.mutedText}`}>{tier.quantity}x Unit</span>
                    </div>

                    <h3 className="text-lg font-bold">{tier.name}</h3>

                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums">
                        {formatBdt(tier.price)}
                      </span>
                      {tierSavings > 0 && (
                        <span className={`text-xs line-through font-mono tabular-nums ${theme.mutedText}`}>
                          {formatBdt(tier.compareAtPrice || 0)}
                        </span>
                      )}
                    </div>

                    {tierSavings > 0 && (
                      <div className={`text-xs font-semibold tabular-nums ${theme.accentText}`}>
                        Instant Bundle Savings: {formatBdt(tierSavings)}
                      </div>
                    )}

                    <div className={`text-xs font-medium pt-1 ${theme.mutedText}`}>
                      {tier.shippingLabel}
                    </div>

                    <ul className={`space-y-2 pt-3 border-t ${theme.surfaceBorder} text-xs`}>
                      {tier.features.map((feat, fIdx) => (
                        <li key={fIdx} className="flex items-start gap-2">
                          <Check className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${theme.accentText}`} />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectPackage(tier)}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                      isSelected ? theme.accentBtn : `border ${theme.surfaceBorder} hover:opacity-85`
                    }`}
                  >
                    {isSelected ? `Selected (${tier.quantity}x) · Go to Order` : `Select ${tier.name}`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. COMPARISON MATRIX */}
      {page.comparisonPoints && page.comparisonPoints.length > 0 && (
        <section id="lp-comparison" className="max-w-6xl mx-auto px-3 sm:px-6 py-8 space-y-5">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">How It Compares</h2>
            <p className={`text-xs sm:text-sm ${theme.mutedText}`}>
              Official SuzitMart protection versus unverified third-party listings.
            </p>
          </div>

          <div className={`${theme.surfaceBg} border ${theme.surfaceBorder} rounded-xl overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className={`border-b ${theme.surfaceBorder} ${theme.tableHeadBg}`}>
                    <th className="py-3 px-4 sm:px-5 font-semibold">Feature</th>
                    <th className={`py-3 px-4 sm:px-5 font-semibold ${theme.mutedText}`}>Ordinary Market</th>
                    <th className={`py-3 px-4 sm:px-5 font-bold ${theme.accentText}`}>{page.productName}</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-zinc-800' : 'divide-zinc-200'}`}>
                  {page.comparisonPoints.map((row, idx) => (
                    <tr key={idx}>
                      <td className="py-3 px-4 sm:px-5 font-medium">{row.feature}</td>
                      <td className={`py-3 px-4 sm:px-5 ${theme.mutedText}`}>{row.standardOption}</td>
                      <td className="py-3 px-4 sm:px-5 font-semibold">{row.thisItem}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* 7. VERIFIED CUSTOMER PROOF (Swipeable on Mobile + Grid on Desktop) */}
      {page.testimonials && page.testimonials.length > 0 && (
        <section className="max-w-6xl mx-auto px-3 sm:px-6 py-10 space-y-5">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Verified Buyer Reviews</h2>
            <p className={`text-xs sm:text-sm ${theme.mutedText}`}>
              Real feedback from verified shoppers across Dhaka &amp; nationwide districts.
            </p>
          </div>

          <div className="flex md:grid md:grid-cols-3 gap-4 overflow-x-auto md:overflow-visible snap-x snap-mandatory pb-2">
            {page.testimonials.map((t, idx) => (
              <div
                key={idx}
                className={`min-w-[82%] sm:min-w-[60%] md:min-w-0 snap-start ${theme.surfaceBg} border ${theme.surfaceBorder} rounded-xl p-5 flex flex-col justify-between space-y-4`}
              >
                <div className="space-y-2.5">
                  <div className={`flex items-center gap-0.5 ${theme.accentText}`}>
                    {[0, 1, 2, 3, 4].map((starIdx) => (
                      <Star key={starIdx} className="w-3.5 h-3.5 fill-current" />
                    ))}
                  </div>
                  <p className="text-xs sm:text-sm leading-relaxed">&ldquo;{t.quote}&rdquo;</p>
                </div>
                <div className={`pt-3 border-t ${theme.surfaceBorder} space-y-0.5`}>
                  <div className="text-xs sm:text-sm font-bold">{t.name}</div>
                  <div className={`text-[11px] sm:text-xs ${theme.mutedText}`}>
                    {t.roleLocation} · {t.outcome}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 8. FREQUENTLY ASKED QUESTIONS */}
      {page.faqs && page.faqs.length > 0 && (
        <section id="lp-faq" className="max-w-4xl mx-auto px-3 sm:px-6 py-8 space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Frequently Asked Questions</h2>
          <div
            className={`border ${theme.surfaceBorder} rounded-xl divide-y ${
              isDark ? 'divide-zinc-800' : 'divide-zinc-200'
            } ${theme.surfaceBg}`}
          >
            {page.faqs.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={idx}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 text-left text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <div className={`px-4 sm:px-5 pb-4 text-xs sm:text-sm leading-relaxed ${theme.mutedText}`}>
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
        </>
      )}

      {/* 9. DIRECT EXPRESS ORDER & COD CHECKOUT FORM */}
      {showNativeOrderSection && (
      <section id="lp-order-form" className="max-w-5xl mx-auto px-3 sm:px-6 py-10 sm:py-14">
        <div className={`${theme.surfaceBg} border ${theme.surfaceBorder} rounded-2xl p-5 sm:p-8`}>
          {placedOrder ? (
            <div className="py-6 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
              <h2 className="text-2xl font-bold tracking-tight">Order Confirmed</h2>
              <p className={`text-sm max-w-md mx-auto ${theme.mutedText}`}>
                Thank you, {placedOrder.customerName}. Your order{' '}
                <strong className="font-mono">{placedOrder.orderNumber}</strong> for {page.productName} has been
                scheduled for express dispatch.
              </p>
              <div
                className={`inline-block px-5 py-3 rounded-xl border ${theme.surfaceBorder} text-xs font-mono space-y-1 tabular-nums`}
              >
                <div>Tracking Code: {placedOrder.trackingCode || placedOrder.orderNumber}</div>
                <div>Total Payable: {formatBdt(placedOrder.total)}</div>
              </div>
              {onNavigate && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate('tracking', placedOrder.trackingCode || placedOrder.orderNumber)
                    }
                    className={`px-5 py-2.5 text-xs font-bold rounded-lg cursor-pointer ${theme.accentBtn}`}
                  >
                    Track Live Delivery
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
              <div className="lg:col-span-5 space-y-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Express Order Form</h2>
                  <p className={`mt-1 text-xs ${theme.mutedText}`}>
                    Order in 30 seconds · Cash on Delivery or instant MFS payment.
                  </p>
                </div>

                {/* Quick Package Switcher */}
                {pricingTiers.length > 0 && (
                  <div className="grid grid-cols-1 gap-2">
                    {pricingTiers.map((tier) => {
                      const active = selectedTierId === tier.id && qty === tier.quantity;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => {
                            setSelectedTierId(tier.id);
                            setQty(tier.quantity);
                          }}
                          className={`p-3 rounded-xl border text-left text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            active
                              ? isDark
                                ? 'border-amber-400 bg-amber-500/10'
                                : 'border-orange-600 bg-orange-50/70'
                              : theme.surfaceBorder
                          }`}
                        >
                          <div>
                            <div className="font-bold">{tier.name}</div>
                            <div className={`text-[11px] ${theme.mutedText}`}>{tier.shippingLabel}</div>
                          </div>
                          <div className="text-right font-mono font-bold tabular-nums">
                            {formatBdt(tier.price)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className={`p-4 rounded-xl border ${theme.surfaceBorder} space-y-3`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold truncate">{page.productName}</div>
                      <div className={`text-xs font-mono tabular-nums ${theme.mutedText}`}>
                        {matchesTierExact && activeTier ? activeTier.name : `Unit Price: ${formatBdt(unitPrice)}`}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 border rounded-lg px-2 py-1 border-zinc-500/30 shrink-0">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        className="p-1 cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-mono font-bold w-6 text-center tabular-nums">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.min(20, q + 1))}
                        className="p-1 cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className={`pt-3 border-t ${theme.surfaceBorder} space-y-1.5 text-xs tabular-nums`}>
                    <div className="flex justify-between">
                      <span className={theme.mutedText}>Package / Items Subtotal</span>
                      <span className="font-mono font-semibold">{formatBdt(subtotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className={theme.mutedText}>Delivery ({city})</span>
                      <span className="font-mono font-semibold">
                        {shippingFee === 0 ? 'Free' : formatBdt(shippingFee)}
                      </span>
                    </div>
                    <div className={`flex justify-between pt-2 border-t ${theme.surfaceBorder} text-sm font-bold`}>
                      <span>Total Payable</span>
                      <span className="font-mono">{formatBdt(grandTotal)}</span>
                    </div>
                  </div>
                </div>

                <div className={`space-y-1.5 text-xs ${theme.mutedText}`}>
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 shrink-0" />
                    <span>Inside Dhaka 12–24h (৳80) · Outside Dhaka 48–72h (৳130)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>7-Day replacement warranty with serialized invoice</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span>Live Steadfast courier tracking SMS after order confirmation</span>
                  </div>
                </div>
              </div>

              <form onSubmit={handleCheckoutSubmit} className="lg:col-span-7 space-y-3.5">
                {orderError && (
                  <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 text-xs font-semibold">
                    {orderError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Your full name"
                      className={`w-full px-3.5 py-2.5 text-xs rounded-lg border ${theme.surfaceBorder} ${
                        isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Mobile Number *</label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className={`w-full px-3.5 py-2.5 text-xs font-mono rounded-lg border ${theme.surfaceBorder} ${
                        isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'
                      }`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {(['Dhaka', 'Outside Dhaka'] as const).map((zone) => (
                    <button
                      key={zone}
                      type="button"
                      onClick={() => setCity(zone)}
                      className={`px-3.5 py-2.5 rounded-lg border text-left text-xs font-semibold cursor-pointer transition-colors ${
                        city === zone
                          ? isDark
                            ? 'border-amber-400 bg-amber-500/10 text-amber-300'
                            : 'border-orange-600 bg-orange-50 text-zinc-900'
                          : theme.surfaceBorder
                      }`}
                    >
                      <div>{zone === 'Dhaka' ? 'Inside Dhaka (৳80)' : 'Outside Dhaka (৳130)'}</div>
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Full Delivery Address *</label>
                  <textarea
                    rows={2}
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House, Road, Area / Thana, District"
                    className={`w-full px-3.5 py-2.5 text-xs rounded-lg border ${theme.surfaceBorder} ${
                      isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">Payment Method</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: 'cod' as const, label: 'Cash on Delivery' },
                      { id: 'bkash' as const, label: 'bKash' },
                      { id: 'nagad' as const, label: 'Nagad' },
                      { id: 'card' as const, label: 'Card' },
                    ].map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`px-3 py-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                          paymentMethod === pm.id
                            ? isDark
                              ? 'border-amber-400 bg-amber-500/10 text-amber-300'
                              : 'border-zinc-900 bg-zinc-900 text-white'
                            : theme.surfaceBorder
                        }`}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Order Note (Optional)</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Color preference or delivery timing"
                    className={`w-full px-3.5 py-2.5 text-xs rounded-lg border ${theme.surfaceBorder} ${
                      isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'
                    }`}
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full py-3.5 px-6 rounded-xl text-sm font-bold cursor-pointer flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${theme.accentBtn}`}
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Confirming Order...'
                      : `Confirm Order · ${formatBdt(grandTotal)}`}
                  </span>
                </button>
              </form>
            </div>
          )}
        </div>
      </section>
      )}

      {/* Quiet Footer */}
      <footer className={`border-t ${theme.surfaceBorder} py-8 text-xs ${theme.mutedText}`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <span>SuzitMart Bangladesh · Authentic Retail &amp; Nationwide Express Delivery</span>
          {onNavigate && (
            <div className="flex items-center gap-5">
              <button type="button" onClick={() => onNavigate('shop')} className="hover:underline cursor-pointer">
                Full Storefront
              </button>
              <button type="button" onClick={() => onNavigate('tracking')} className="hover:underline cursor-pointer">
                Order Tracking
              </button>
              <button type="button" onClick={() => onNavigate('support')} className="hover:underline cursor-pointer">
                Support
              </button>
            </div>
          )}
        </div>
      </footer>

      {/* Sticky Compact Mobile Action Bar (Daraz App Thumb Zone, <= 10% height) */}
      {showNativeOrderSection && !placedOrder && (
        <div
          className={`${previewData ? 'sticky' : 'fixed'} bottom-0 left-0 right-0 z-30 md:hidden border-t ${
            theme.surfaceBorder
          } ${isDark ? 'bg-zinc-950/95' : 'bg-white/95'} backdrop-blur-md px-3 py-2 flex items-center justify-between gap-3`}
        >
          <div className="min-w-0">
            <div className="text-sm font-bold font-mono tabular-nums leading-tight">
              {formatBdt(grandTotal)}
            </div>
            <div className={`text-[10px] truncate ${theme.mutedText}`}>
              {shippingFee === 0 ? 'Free Delivery' : `COD + ৳${shippingFee}`} · {qty}x
            </div>
          </div>
          <button
            type="button"
            onClick={scrollToOrder}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${theme.accentBtn}`}
          >
            <span>Order Now</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
