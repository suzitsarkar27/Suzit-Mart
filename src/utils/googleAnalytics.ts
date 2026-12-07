import { api } from '../services/api';

export interface GaPublicConfig {
  enabled: boolean;
  measurementId: string;
  gtmContainerId: string;
  debugMode: boolean;
  enhancedEcommerce: boolean;
  anonymizeIp: boolean;
  gscEnabled: boolean;
  gscVerificationCode: string;
  structuredDataProduct: boolean;
  structuredDataOrg: boolean;
  events: {
    pageView: boolean;
    viewItem: boolean;
    search: boolean;
    addToCart: boolean;
    beginCheckout: boolean;
    addPaymentInfo: boolean;
    purchase: boolean;
    generateLead: boolean;
    scrollDepth: boolean;
  };
  currency: string;
}

const CLIENT_ID_KEY = 'suzit_ga_cid_v1';
const SESSION_ID_KEY = 'suzit_ga_sid_v1';

let cachedConfig: GaPublicConfig | null = null;
let configPromise: Promise<GaPublicConfig | null> | null = null;
let latestLcpMs: number | undefined;
let latestClsScore: number | undefined;
let perfObserversStarted = false;
const recentGaSignatures = new Map<string, number>();

declare global {
  interface Window {
    dataLayer?: any[];
    gtag?: (...args: any[]) => void;
  }
}

export function getOrCreateGaClientId(): string {
  if (typeof window === 'undefined') return 'srv.1000.1';
  try {
    const cookieMatch = document.cookie.match(/(?:^|;\s*)_ga=GA\d\.\d\.([^;]+)/);
    if (cookieMatch && cookieMatch[1]) return cookieMatch[1];
    let stored = localStorage.getItem(CLIENT_ID_KEY);
    if (!stored) {
      stored = `${Math.floor(100000000 + Math.random() * 900000000)}.${Math.floor(Date.now() / 1000)}`;
      localStorage.setItem(CLIENT_ID_KEY, stored);
    }
    return stored;
  } catch {
    return `${Math.floor(100000000 + Math.random() * 900000000)}.${Math.floor(Date.now() / 1000)}`;
  }
}

export function getOrCreateGaSessionId(): string {
  if (typeof window === 'undefined') return 'sess_srv';
  try {
    let sid = sessionStorage.getItem(SESSION_ID_KEY);
    if (!sid) {
      sid = `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      sessionStorage.setItem(SESSION_ID_KEY, sid);
    }
    return sid;
  } catch {
    return `s_${Date.now()}`;
  }
}

function startWebVitalsCapture() {
  if (perfObserversStarted || typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') return;
  perfObserversStarted = true;
  try {
    const lcpObs = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last && typeof last.startTime === 'number') {
        latestLcpMs = Math.round(last.startTime);
      }
    });
    lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
  } catch {
    // unsupported browser metric
  }
  try {
    let clsAccum = 0;
    const clsObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as any[]) {
        if (!entry.hadRecentInput) clsAccum += Number(entry.value || 0);
      }
      latestClsScore = Number(clsAccum.toFixed(3));
    });
    clsObs.observe({ type: 'layout-shift', buffered: true });
  } catch {
    // unsupported browser metric
  }
}

function applyGoogleSiteVerification(code: string) {
  if (typeof document === 'undefined' || !code) return;
  let el = document.head.querySelector<HTMLMetaElement>('meta[name="google-site-verification"]');
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', 'google-site-verification');
    document.head.appendChild(el);
  }
  el.setAttribute('content', code);
}

function ensureGtagScript(cfg: GaPublicConfig) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!cfg.measurementId) return;

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
  }

  const scriptId = 'suzit-ga4-gtag-script';
  if (!document.getElementById(scriptId)) {
    const s = document.createElement('script');
    s.id = scriptId;
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cfg.measurementId)}`;
    document.head.appendChild(s);
    window.gtag('js', new Date());
    window.gtag('config', cfg.measurementId, {
      send_page_view: false,
      anonymize_ip: cfg.anonymizeIp !== false,
      debug_mode: Boolean(cfg.debugMode),
    });
  }

  if (cfg.gtmContainerId && !document.getElementById('suzit-gtm-script')) {
    const gtmScript = document.createElement('script');
    gtmScript.id = 'suzit-gtm-script';
    gtmScript.async = true;
    gtmScript.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(cfg.gtmContainerId)}`;
    document.head.appendChild(gtmScript);
  }
}

export async function initGoogleAnalytics(forceRefresh = false): Promise<GaPublicConfig | null> {
  startWebVitalsCapture();
  if (cachedConfig && !forceRefresh) return cachedConfig;
  if (configPromise && !forceRefresh) return configPromise;

  configPromise = api
    .getGoogleAnalyticsPublicConfig()
    .then((cfg) => {
      cachedConfig = cfg;
      if (cfg.gscVerificationCode) {
        applyGoogleSiteVerification(cfg.gscVerificationCode);
      }
      if (cfg.enabled && cfg.measurementId) {
        ensureGtagScript(cfg);
      }
      return cfg;
    })
    .catch(() => null);

  return configPromise;
}

export async function trackGaEvent(
  eventName:
    | 'page_view'
    | 'view_item'
    | 'view_search_results'
    | 'add_to_cart'
    | 'begin_checkout'
    | 'add_payment_info'
    | 'purchase'
    | 'generate_lead'
    | 'scroll',
  params: Record<string, any> = {},
  options?: {
    orderId?: string;
    value?: number;
    searchTerm?: string;
  }
): Promise<void> {
  const cfg = await initGoogleAnalytics(false);
  const toggleMap: Record<string, keyof GaPublicConfig['events']> = {
    page_view: 'pageView',
    view_item: 'viewItem',
    view_search_results: 'search',
    add_to_cart: 'addToCart',
    begin_checkout: 'beginCheckout',
    add_payment_info: 'addPaymentInfo',
    purchase: 'purchase',
    generate_lead: 'generateLead',
    scroll: 'scrollDepth',
  };
  const key = toggleMap[eventName];
  if (cfg && cfg.events && key && cfg.events[key] === false) {
    return;
  }

  // Prevent React StrictMode duplicate firing of identical view events within 1.2s
  const path = typeof window !== 'undefined' ? window.location.pathname : '/';
  const sig = `${eventName}:${path}:${options?.orderId || params.item_id || options?.searchTerm || ''}`;
  const now = Date.now();
  const prev = recentGaSignatures.get(sig) || 0;
  if ((eventName === 'page_view' || eventName === 'view_item') && now - prev < 1200) {
    return;
  }
  recentGaSignatures.set(sig, now);

  let browserSent = false;
  if (cfg?.enabled && cfg.measurementId && typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('event', eventName, {
      ...params,
      ...(options?.value !== undefined && !params.currency ? { currency: cfg.currency || 'BDT' } : {}),
    });
    browserSent = true;
  }

  const sp = typeof window !== 'undefined' ? new URLSearchParams(window.location.search || '') : new URLSearchParams();
  const utmSource = sp.get('utm_source') || undefined;
  const utmMedium = sp.get('utm_medium') || undefined;
  const utmCampaign = sp.get('utm_campaign') || undefined;
  const fbclid = sp.get('fbclid') || undefined;
  const deviceCategory: 'mobile' | 'desktop' | 'tablet' =
    typeof window !== 'undefined' && window.innerWidth < 768
      ? 'mobile'
      : typeof window !== 'undefined' && window.innerWidth < 1024
      ? 'tablet'
      : 'desktop';

  api
    .collectGoogleAnalyticsEvent({
      eventName,
      clientId: getOrCreateGaClientId(),
      sessionId: getOrCreateGaSessionId(),
      path,
      pageLocation: typeof window !== 'undefined' ? window.location.href : undefined,
      pageTitle: typeof document !== 'undefined' ? document.title : undefined,
      referrer: typeof document !== 'undefined' ? document.referrer || undefined : undefined,
      utmSource,
      utmMedium,
      utmCampaign,
      fbclid,
      searchTerm: options?.searchTerm || params.search_term,
      deviceCategory,
      value: options?.value !== undefined ? options.value : typeof params.value === 'number' ? params.value : undefined,
      currency: params.currency || cfg?.currency || 'BDT',
      orderId: options?.orderId || params.transaction_id,
      browserSent,
      lcpMs: latestLcpMs,
      clsScore: latestClsScore,
    })
    .catch(() => {});
}
