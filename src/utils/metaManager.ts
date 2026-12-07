export interface MetaConfig {
  title: string;
  description: string;
  canonicalPath?: string;
  canonicalUrl?: string;
  robots?: string;
  ogType?: 'website' | 'article' | 'product';
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  twitterCard?: 'summary' | 'summary_large_image';
  siteName?: string;
  jsonLd?: Record<string, unknown> | null;
}

export interface ApplyViewMetaOptions {
  param?: string;
  title?: string;
  description?: string;
  canonicalPath?: string;
  canonicalUrl?: string;
  robots?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogType?: 'website' | 'article' | 'product';
  siteName?: string;
  jsonLd?: Record<string, unknown> | null;
}

interface ViewPreset {
  title: string;
  description: string;
  path: string;
  robots: string;
  ogType: 'website' | 'article' | 'product';
}

const DEFAULT_SITE_NAME = 'SuzitMart';
const DYNAMIC_JSONLD_ID = 'suzitmart-dynamic-jsonld';

export const VIEW_META_PRESETS: Record<string, ViewPreset> = {
  home: {
    title: 'SuzitMart – Premium Tech, Electronics & Lifestyle Store',
    description:
      'Shop authentic smartphones, audio gear, smart accessories, and lifestyle essentials with fast nationwide delivery and Club Suzit rewards.',
    path: '/',
    robots: 'index, follow',
    ogType: 'website',
  },
  shop: {
    title: 'Shop All Products & Tech Deals | SuzitMart',
    description:
      'Browse verified electronics, flagship smartphones, headphones, laptops, and gadgets at competitive prices with official warranty.',
    path: '/shop',
    robots: 'index, follow',
    ogType: 'website',
  },
  product: {
    title: 'Product Details & Official Specs | SuzitMart',
    description:
      'Explore official specifications, variant pricing, real-time stock status, and nationwide shipping options at SuzitMart.',
    path: '/product',
    robots: 'index, follow',
    ogType: 'product',
  },
  gifts: {
    title: 'Free Gift Center & Reward Claims | SuzitMart',
    description:
      'Redeem your Club Suzit reward points for exclusive gadgets, accessories, and gift items delivered directly to your doorstep.',
    path: '/gifts',
    robots: 'index, follow',
    ogType: 'website',
  },
  rewards: {
    title: 'Club Suzit Loyalty & Rewards Program | SuzitMart',
    description:
      'Earn Club Suzit points on every order, unlock Silver, Gold, and Platinum tiers, and claim free gifts or checkout discounts.',
    path: '/rewards',
    robots: 'index, follow',
    ogType: 'website',
  },
  tracking: {
    title: 'Live Order Tracking & Courier Status | SuzitMart',
    description:
      'Track your SuzitMart parcel in real time with order timeline updates, courier partner tracking codes, and live delivery status.',
    path: '/tracking',
    robots: 'noindex, follow',
    ogType: 'website',
  },
  account: {
    title: 'My Account & Order History | SuzitMart',
    description:
      'Manage your SuzitMart profile, saved delivery addresses, active orders, wishlist items, and reward points balance.',
    path: '/account',
    robots: 'noindex, nofollow',
    ogType: 'website',
  },
  checkout: {
    title: 'Secure Express Checkout | SuzitMart',
    description:
      'Complete your SuzitMart order securely with Cash on Delivery, bKash, Nagad, or Card and dynamic area-wise delivery charges.',
    path: '/checkout',
    robots: 'noindex, nofollow',
    ogType: 'website',
  },
  blog: {
    title: 'Tech Journal, Buying Guides & Reviews | SuzitMart',
    description:
      'Read expert smartphone comparisons, audio reviews, and hardware buying guides from the SuzitMart editorial team.',
    path: '/blog',
    robots: 'index, follow',
    ogType: 'website',
  },
  'blog-detail': {
    title: 'Tech Journal Article | SuzitMart',
    description:
      'In-depth product reviews, benchmark tests, and hardware insights curated by SuzitMart experts.',
    path: '/blog',
    robots: 'index, follow',
    ogType: 'article',
  },
  page: {
    title: 'Store Information & Policies | SuzitMart',
    description:
      'Read SuzitMart official terms, privacy policy, warranty guidelines, and customer service standards.',
    path: '/page',
    robots: 'index, follow',
    ogType: 'website',
  },
  support: {
    title: 'Customer Support & Help Center | SuzitMart',
    description:
      'Get instant help with orders, warranty claims, shipping rates, and live support from the SuzitMart care team.',
    path: '/support',
    robots: 'index, follow',
    ogType: 'website',
  },
  admin: {
    title: 'Admin Panel & Store Operations | SuzitMart',
    description:
      'Internal SuzitMart administration console for inventory, orders, CMS, SEO, and user access control.',
    path: '/admin',
    robots: 'noindex, nofollow',
    ogType: 'website',
  },
};

export function resolveCanonicalUrl(canonicalPath?: string, explicitCanonicalUrl?: string): string {
  if (explicitCanonicalUrl && /^https?:\/\//i.test(explicitCanonicalUrl.trim())) {
    return explicitCanonicalUrl.trim();
  }
  if (typeof window === 'undefined') {
    return canonicalPath || '/';
  }
  const origin = window.location.origin;
  const rawPath = canonicalPath ?? window.location.pathname;
  const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const cleanPath = normalizedPath.length > 1 ? normalizedPath.replace(/\/+$/, '') : normalizedPath;
  return `${origin}${cleanPath}`;
}

export function upsertMetaTag(attr: 'name' | 'property', key: string, content?: string): void {
  if (typeof document === 'undefined') return;
  const selector = `meta[${attr}="${key}"]`;
  const existing = document.head.querySelector<HTMLMetaElement>(selector);
  if (!content) {
    if (existing) existing.remove();
    return;
  }
  if (existing) {
    if (existing.getAttribute('content') !== content) {
      existing.setAttribute('content', content);
    }
    return;
  }
  const meta = document.createElement('meta');
  meta.setAttribute(attr, key);
  meta.setAttribute('content', content);
  document.head.appendChild(meta);
}

export function upsertCanonicalLink(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  if (link.getAttribute('href') !== href) {
    link.setAttribute('href', href);
  }
}

export function upsertJsonLd(id: string, schema?: Record<string, unknown> | null): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(id) as HTMLScriptElement | null;
  if (!schema) {
    if (existing) existing.remove();
    return;
  }
  const serialized = JSON.stringify(schema);
  if (existing) {
    if (existing.textContent !== serialized) {
      existing.textContent = serialized;
    }
    return;
  }
  const script = document.createElement('script');
  script.id = id;
  script.type = 'application/ld+json';
  script.textContent = serialized;
  document.head.appendChild(script);
}

export function updateDocumentMeta(config: MetaConfig): {
  title: string;
  description: string;
  canonicalUrl: string;
  robots: string;
} {
  const canonicalUrl = resolveCanonicalUrl(config.canonicalPath, config.canonicalUrl);
  const robots = config.robots || 'index, follow';
  const siteName = config.siteName || DEFAULT_SITE_NAME;
  const ogTitle = config.ogTitle || config.title;
  const ogDescription = config.ogDescription || config.description;

  if (typeof document !== 'undefined') {
    document.title = config.title;
    upsertMetaTag('name', 'description', config.description);
    upsertMetaTag('name', 'robots', robots);
    upsertCanonicalLink(canonicalUrl);

    upsertMetaTag('property', 'og:type', config.ogType || 'website');
    upsertMetaTag('property', 'og:site_name', siteName);
    upsertMetaTag('property', 'og:title', ogTitle);
    upsertMetaTag('property', 'og:description', ogDescription);
    upsertMetaTag('property', 'og:url', canonicalUrl);
    upsertMetaTag('property', 'og:image', config.ogImage);

    upsertMetaTag('name', 'twitter:card', config.twitterCard || 'summary_large_image');
    upsertMetaTag('name', 'twitter:title', ogTitle);
    upsertMetaTag('name', 'twitter:description', ogDescription);
    upsertMetaTag('name', 'twitter:image', config.ogImage);

    if (config.jsonLd !== undefined) {
      upsertJsonLd(DYNAMIC_JSONLD_ID, config.jsonLd);
    }
  }

  return {
    title: config.title,
    description: config.description,
    canonicalUrl,
    robots,
  };
}

export function applyViewMeta(view: string, options: ApplyViewMetaOptions = {}) {
  const normalizedView = view === 'live-tracking' ? 'tracking' : view;
  const preset = VIEW_META_PRESETS[normalizedView] || VIEW_META_PRESETS.home;

  let canonicalPath = options.canonicalPath;
  if (!canonicalPath) {
    if (options.param && (normalizedView === 'product' || normalizedView === 'blog-detail' || normalizedView === 'blog' || normalizedView === 'page')) {
      const basePath = normalizedView === 'blog-detail' ? '/blog' : preset.path;
      canonicalPath = `${basePath}/${encodeURIComponent(options.param)}`;
    } else if (options.param && normalizedView === 'shop') {
      canonicalPath = `/shop?filter=${encodeURIComponent(options.param)}`;
    } else {
      canonicalPath = preset.path;
    }
  }

  return updateDocumentMeta({
    title: options.title || preset.title,
    description: options.description || preset.description,
    canonicalPath,
    canonicalUrl: options.canonicalUrl,
    robots: options.robots || preset.robots,
    ogType: options.ogType || preset.ogType,
    ogTitle: options.ogTitle,
    ogDescription: options.ogDescription,
    ogImage: options.ogImage,
    siteName: options.siteName || DEFAULT_SITE_NAME,
    jsonLd: options.jsonLd,
  });
}
