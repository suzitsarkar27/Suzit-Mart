import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Zap,
  ArrowRight,
  ShieldCheck,
  Truck,
  RotateCcw,
  Gift,
  Star,
  ChevronRight,
  Clock,
  Heart,
  ShoppingBag,
} from 'lucide-react';
import { api } from '../services/api';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { Product, Banner, Category, Brand, CMSSection, BlogPost } from '../types';

interface HomeViewProps {
  onNavigate: (view: string, param?: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({ onNavigate }) => {
  const { addToCart } = useCart();
  const { customer, loginCustomerWithPhone } = useAuth();

  const [banners, setBanners] = useState<Banner[]>([]);
  const [activeBannerIdx, setActiveBannerIdx] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [sections, setSections] = useState<CMSSection[]>([]);
  const [wishlistedIds, setWishlistedIds] = useState<Set<string>>(new Set());

  // Countdown timer for Flash Sale
  const [timeLeft, setTimeLeft] = useState({ hours: 14, minutes: 32, seconds: 48 });

  useEffect(() => {
    Promise.all([
      api.getBanners(),
      api.getCategories(),
      api.getBrands(),
      api.getProducts({ status: 'active' }),
      api.getBlogPosts(),
      api.getCMSSections(),
    ]).then(([bannerRes, catRes, brandRes, prodRes, blogRes, sectionRes]) => {
      setBanners(bannerRes.banners.filter((b) => b.isActive) || []);
      setCategories(catRes.categories.filter((c) => c.isActive) || []);
      setBrands(brandRes.brands.filter((b) => b.isActive) || []);
      setProducts(prodRes.products || []);
      setBlogPosts(blogRes.posts.filter((p) => p.status === 'published') || []);
      setSections(sectionRes.sections.filter((s) => s.isEnabled) || []);
    });
  }, []);

  useEffect(() => {
    if (customer?.wishlistProductIds) {
      setWishlistedIds(new Set(customer.wishlistProductIds));
    }
  }, [customer]);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev.seconds > 0) return { ...prev, seconds: prev.seconds - 1 };
        if (prev.minutes > 0) return { ...prev, minutes: 59, seconds: 59 };
        if (prev.hours > 0) return { hours: prev.hours - 1, minutes: 59, seconds: 59 };
        return { hours: 24, minutes: 0, seconds: 0 };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Banner auto rotate
  useEffect(() => {
    if (banners.length <= 1) return;
    const interval = setInterval(() => {
      setActiveBannerIdx((prev) => (prev + 1) % banners.length);
    }, 5500);
    return () => clearInterval(interval);
  }, [banners.length]);

  const toggleWishlist = async (productId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!customer) {
      alert('Please sign in with your phone number to save items to your wishlist.');
      return;
    }
    const res = await api.toggleWishlist(customer.phone, productId);
    setWishlistedIds((prev) => {
      const next = new Set(prev);
      if (res.isWishlisted) next.add(productId);
      else next.delete(productId);
      return next;
    });
  };

  const flashSaleProducts = products.filter((p) => p.isFeatured || (p.salePrice && p.salePrice < p.price)).slice(0, 4);
  const featuredProducts = products.slice(0, 8);

  const activeBanner = banners[activeBannerIdx];

  return (
    <div className="space-y-14">
      {/* 1. Hero Showcase Carousel */}
      {activeBanner && (
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="relative rounded-3xl overflow-hidden bg-slate-900 text-white min-h-[420px] sm:min-h-[500px] flex items-center shadow-2xl">
            {/* Background image with overlay */}
            <div className="absolute inset-0 z-0">
              <img
                src={activeBanner.imageUrl}
                alt={activeBanner.title}
                className="w-full h-full object-cover object-center opacity-40 mix-blend-luminosity scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-900/90 to-transparent"></div>
            </div>

            {/* Banner Content */}
            <div className="relative z-10 max-w-2xl p-8 sm:p-14 space-y-5">
              {activeBanner.badgeText && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-indigo-500/30 text-indigo-300 border border-indigo-400/30">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                  {activeBanner.badgeText}
                </span>
              )}
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-tight">
                {activeBanner.title}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg">
                {activeBanner.subtitle}
              </p>
              <div className="flex flex-wrap gap-4 pt-2">
                <button
                  onClick={() => onNavigate('shop')}
                  className="bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-bold px-7 py-3.5 rounded-full text-sm flex items-center gap-2 shadow-lg shadow-indigo-600/30 transition-all cursor-pointer"
                >
                  <span>{activeBanner.ctaText || 'Shop Collection'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onNavigate('gifts')}
                  className="bg-white/10 hover:bg-white/20 text-white font-semibold px-6 py-3.5 rounded-full text-sm backdrop-blur-xs border border-white/20 transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <Gift className="w-4 h-4 text-rose-400" />
                  <span>Free Gift Center</span>
                </button>
              </div>
            </div>

            {/* Banner slide dots */}
            {banners.length > 1 && (
              <div className="absolute bottom-6 left-8 sm:left-14 z-20 flex gap-2">
                {banners.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setActiveBannerIdx(idx)}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      idx === activeBannerIdx ? 'w-8 bg-indigo-500' : 'w-2 bg-white/40 hover:bg-white/70'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Value Proposition Strip */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs grid grid-cols-2 md:grid-cols-4 gap-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">100% Genuine</p>
              <p className="text-[11px] text-slate-500">Official brand warranties</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">৳80 Dhaka Delivery</p>
              <p className="text-[11px] text-slate-500">Live GPS parcel telemetry</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">7-Day Replacement</p>
              <p className="text-[11px] text-slate-500">Simple hardware coverage</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">Free Gift Rewards</p>
              <p className="text-[11px] text-slate-500">Earn points on every order</p>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Category Tiles */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-black text-slate-900 tracking-tight">Explore Categories</h2>
            <p className="text-xs text-slate-500 mt-0.5">Top-tier audio, flagship smartphones, and mechanical gear</p>
          </div>
          <button
            onClick={() => onNavigate('shop')}
            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
          >
            <span>All Categories</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {categories.length > 0 && (() => {
          const baseSet = Array.from(
            { length: Math.max(2, Math.ceil(8 / categories.length)) },
            () => categories
          ).flat();
          const sliderItems = [...baseSet, ...baseSet];
          return (
            <div className="category-slider-viewport">
              <div className="category-slider-track">
                {sliderItems.map((cat, idx) => (
                  <div key={`${cat.id}-${idx}`} className="category-slider-item">
                    <div
                      onClick={() => onNavigate('shop', `category=${cat.slug}`)}
                      className="h-full group bg-white rounded-2xl border border-slate-200 p-4 text-center hover:border-indigo-500 hover:shadow-lg hover:-translate-y-1 transition-all duration-300 cursor-pointer"
                    >
                      <div className="w-16 h-16 mx-auto mb-3 rounded-xl overflow-hidden bg-slate-100 group-hover:scale-105 transition-transform duration-300">
                        <img src={cat.image} alt={cat.name} className="w-full h-full object-cover" />
                      </div>
                      <h3 className="font-bold text-xs text-slate-900 group-hover:text-indigo-600 transition-colors line-clamp-1">
                        {cat.name}
                      </h3>
                      <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">
                        {cat.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
      </div>

      {/* 4. Flash Deals & Daily Super Discounts */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-gradient-to-r from-rose-950 via-slate-900 to-indigo-950 rounded-3xl p-6 sm:p-8 text-white shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 border-b border-white/10 pb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center font-bold animate-pulse">
                <Zap className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                  <span>Flash Sale & Daily Steals</span>
                  <span className="text-xs font-bold uppercase tracking-wider bg-rose-500 text-white px-2 py-0.5 rounded-full">
                    Limited
                  </span>
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">Special promotional discounts valid for Dhaka & nationwide orders</p>
              </div>
            </div>

            {/* Countdown Clock */}
            <div className="flex items-center gap-2 text-xs font-bold">
              <Clock className="w-4 h-4 text-rose-400" />
              <span className="text-slate-300">Ends in:</span>
              <div className="flex gap-1.5 text-slate-900 font-mono">
                <span className="bg-white px-2 py-1 rounded-md text-xs font-black">
                  {String(timeLeft.hours).padStart(2, '0')}h
                </span>
                <span className="text-white">:</span>
                <span className="bg-white px-2 py-1 rounded-md text-xs font-black">
                  {String(timeLeft.minutes).padStart(2, '0')}m
                </span>
                <span className="text-white">:</span>
                <span className="bg-white px-2 py-1 rounded-md text-xs font-black text-rose-600">
                  {String(timeLeft.seconds).padStart(2, '0')}s
                </span>
              </div>
            </div>
          </div>

          {/* Flash Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {flashSaleProducts.map((prod) => (
              <div
                key={prod.id}
                onClick={() => onNavigate('product', prod.slug)}
                className="bg-white rounded-2xl p-4 text-slate-900 flex flex-col justify-between group hover:shadow-2xl transition-all cursor-pointer"
              >
                <div className="relative">
                  <div className="aspect-square rounded-xl overflow-hidden bg-slate-100 mb-3">
                    <img
                      src={prod.images[0]}
                      alt={prod.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  {prod.salePrice && (
                    <span className="absolute top-2 left-2 bg-rose-600 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-md shadow-sm">
                      SAVE ৳{(prod.price - prod.salePrice).toLocaleString()}
                    </span>
                  )}
                  <button
                    onClick={(e) => toggleWishlist(prod.id, e)}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-white/80 hover:bg-white text-slate-600 hover:text-rose-600 shadow-sm transition-colors"
                  >
                    <Heart
                      className={`w-4 h-4 ${wishlistedIds.has(prod.id) ? 'fill-rose-500 text-rose-500' : ''}`}
                    />
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{prod.brandName}</span>
                    <span className="flex items-center gap-1 text-amber-500 font-bold">
                      <Star className="w-3 h-3 fill-amber-400" />
                      {prod.rating}
                    </span>
                  </div>

                  <h3 className="font-bold text-sm text-slate-900 line-clamp-1 group-hover:text-indigo-600 transition-colors">
                    {prod.name}
                  </h3>

                  <div className="flex items-baseline gap-2">
                    <span className="text-base font-black text-slate-900">
                      ৳{(prod.salePrice ?? prod.price).toLocaleString()}
                    </span>
                    {prod.salePrice && (
                      <span className="text-xs text-slate-400 line-through">
                        ৳{prod.price.toLocaleString()}
                      </span>
                    )}
                  </div>

                  {/* Stock progress indicator */}
                  <div className="space-y-1 pt-1">
                    <div className="flex justify-between text-[10px] text-slate-500">
                      <span>Available: {prod.stock} left</span>
                      <span className="text-rose-600 font-semibold">Selling Fast</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-rose-500 to-amber-500 rounded-full"
                        style={{ width: `${Math.min(100, Math.max(20, (prod.stock / 25) * 100))}%` }}
                      />
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      addToCart(prod);
                    }}
                    className="w-full mt-2 bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Quick Add</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 5. Free Gift Center Banner / Teaser */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-gradient-to-r from-amber-500 via-rose-500 to-violet-600 rounded-3xl p-8 text-white shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase bg-white/20 backdrop-blur-xs text-white">
              <Gift className="w-3.5 h-3.5" />
              100% Free Hardware Gifts
            </span>
            <h3 className="text-2xl sm:text-3xl font-black text-white leading-tight">
              Earn Rewards With Every Order. Claim Free Tech In Our Gift Center!
            </h3>
            <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
              Every purchase earns 5 points per ৳100 spent. Redeem points directly for Anker braided cables, Keychron wrist rests, wireless charging pads, or cash discounts!
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <button
              onClick={() => onNavigate('gifts')}
              className="bg-white text-slate-900 hover:bg-slate-100 font-extrabold px-6 py-3.5 rounded-full text-xs shadow-lg transition-colors cursor-pointer"
            >
              Explore Free Gifts Catalog →
            </button>
            <button
              onClick={() => onNavigate('rewards')}
              className="bg-black/20 hover:bg-black/30 text-white font-bold px-6 py-3.5 rounded-full text-xs border border-white/30 transition-colors cursor-pointer"
            >
              View Loyalty Tiers
            </button>
          </div>
        </div>
      </div>

      {/* 6. Featured Products Catalog */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-black text-slate-900 tracking-tight">Featured Authentic Hardware</h2>
            <p className="text-xs text-slate-500 mt-0.5">Tested, serial-verified, with guaranteed official support</p>
          </div>
          <button
            onClick={() => onNavigate('shop')}
            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
          >
            <span>View All ({products.length})</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {featuredProducts.map((prod) => (
            <div
              key={prod.id}
              onClick={() => onNavigate('product', prod.slug)}
              className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between group hover:border-indigo-500 hover:shadow-xl transition-all cursor-pointer"
            >
              <div>
                <div className="relative aspect-square rounded-xl overflow-hidden bg-slate-100 mb-3">
                  <img
                    src={prod.images[0]}
                    alt={prod.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  {prod.warrantyInfo && (
                    <span className="absolute bottom-2 left-2 bg-slate-900/80 backdrop-blur-xs text-white text-[9px] font-semibold px-2 py-0.5 rounded-sm">
                      {prod.warrantyInfo}
                    </span>
                  )}
                  <button
                    onClick={(e) => toggleWishlist(prod.id, e)}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-white/80 hover:bg-white text-slate-600 hover:text-rose-600 shadow-sm transition-colors"
                  >
                    <Heart
                      className={`w-4 h-4 ${wishlistedIds.has(prod.id) ? 'fill-rose-500 text-rose-500' : ''}`}
                    />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-semibold text-indigo-600">{prod.brandName}</span>
                    <span className="flex items-center gap-1 text-amber-500 font-bold">
                      <Star className="w-3 h-3 fill-amber-400" />
                      {prod.rating}
                    </span>
                  </div>

                  <h3 className="font-bold text-sm text-slate-900 line-clamp-2 leading-snug group-hover:text-indigo-600 transition-colors">
                    {prod.name}
                  </h3>

                  {prod.variants && prod.variants.length > 0 && (
                    <div className="flex items-center gap-1 pt-1">
                      <span className="text-[10px] text-slate-400">Variants:</span>
                      {prod.variants.slice(0, 3).map((v) => (
                        <span key={v.id} className="text-[9px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded-sm">
                          {v.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 mt-4 flex items-center justify-between">
                <div>
                  <span className="text-base font-extrabold text-slate-900">
                    ৳{(prod.salePrice ?? prod.price).toLocaleString()}
                  </span>
                  {prod.salePrice && (
                    <span className="block text-xs text-slate-400 line-through">
                      ৳{prod.price.toLocaleString()}
                    </span>
                  )}
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    addToCart(prod);
                  }}
                  className="bg-indigo-50 hover:bg-indigo-600 text-indigo-600 hover:text-white p-2.5 rounded-xl transition-colors cursor-pointer"
                  title="Add to Cart"
                >
                  <ShoppingBag className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 7. Brand Partners */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-xl mx-auto mb-8">
          <h2 className="text-xl font-extrabold text-slate-900">Authorized Brand Partners</h2>
          <p className="text-xs text-slate-500 mt-1">Official distributions with verified manufacturer warranty</p>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-4">
          {brands.map((b) => (
            <div
              key={b.id}
              onClick={() => onNavigate('shop', `brand=${b.slug}`)}
              className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col items-center justify-center hover:border-indigo-500 hover:shadow-md transition-all cursor-pointer group"
            >
              <img src={b.logo} alt={b.name} className="w-12 h-12 object-contain grayscale group-hover:grayscale-0 transition-all mb-2" />
              <span className="text-xs font-bold text-slate-800">{b.name}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 8. Tech Journal & Buying Guides */}
      {blogPosts.length > 0 && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-10">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">Tech Journal & Hardware Guides</h2>
              <p className="text-xs text-slate-500 mt-0.5">Deep reviews, sound signature comparisons, and buying tips</p>
            </div>
            <button
              onClick={() => onNavigate('blog')}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
            >
              <span>View All Articles</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {blogPosts.slice(0, 2).map((post) => (
              <div
                key={post.id}
                onClick={() => onNavigate('blog-detail', post.slug)}
                className="bg-white rounded-3xl border border-slate-200 overflow-hidden flex flex-col sm:flex-row hover:border-indigo-500 hover:shadow-xl transition-all cursor-pointer group"
              >
                <div className="sm:w-2/5 aspect-video sm:aspect-auto overflow-hidden bg-slate-100">
                  <img
                    src={post.featuredImage}
                    alt={post.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
                <div className="sm:w-3/5 p-6 flex flex-col justify-between space-y-3">
                  <div>
                    <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider bg-indigo-50 px-2 py-0.5 rounded-full">
                      {post.category}
                    </span>
                    <h3 className="font-extrabold text-base text-slate-900 mt-2 line-clamp-2 group-hover:text-indigo-600 transition-colors">
                      {post.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">
                      {post.excerpt}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                    <span>By {post.authorName}</span>
                    <span>{new Date(post.publishedAt).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
