import { api } from '../services/api';

export interface MetaAttributionPayload {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  fbclid?: string;
  fbp?: string;
  fbc?: string;
  landingPage?: string;
}

export interface MetaPublicConfig {
  enabled: boolean;
  pixelId: string;
  additionalPixelIds: string[];
  domainVerificationCode: string;
  advancedMatchingEnabled: boolean;
  autoConfigEnabled: boolean;
  deduplicationEnabled: boolean;
  captureFbpFbcCookies: boolean;
  captureUtmParams: boolean;
  events: {
    pageView: boolean;
    viewContent: boolean;
    search: boolean;
    addToCart: boolean;
    initiateCheckout: boolean;
    addPaymentInfo: boolean;
    purchase: boolean;
    lead: boolean;
  };
  currency: string;
  purchaseValueMode: 'total' | 'subtotal';
  contentIdFormat: 'id' | 'sku';
  catalogPrefix: string;
  testEventCode: string;
}

const ATTRIB_STORAGE_KEY = 'suzit_meta_attrib_v1';
let cachedConfig: MetaPublicConfig | null = null;
let configPromise: Promise<MetaPublicConfig | null> | null = null;
const initializedPixelIds = new Set<string>();
const recentSignatures = new Map<string, number>();

declare global {
  interface Window {
    fbq?: ((...args: any[]) => void) & { callMethod?: any; queue?: any[]; loaded?: boolean; version?: string; push?: any };
    _fbq?: any;
  }
}

function getCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

export function captureAttributionFromLocation(): MetaAttributionPayload {
  if (typeof window === 'undefined') return {};
  let stored: MetaAttributionPayload = {};
  try {
    const raw = sessionStorage.getItem(ATTRIB_STORAGE_KEY);
    if (raw) stored = JSON.parse(raw) || {};
  } catch {
    stored = {};
  }

  const params = new URLSearchParams(window.location.search || '');
  const utmSource = params.get('utm_source') || stored.utmSource;
  const utmMedium = params.get('utm_medium') || stored.utmMedium;
  const utmCampaign = params.get('utm_campaign') || stored.utmCampaign;
  const utmContent = params.get('utm_content') || stored.utmContent;
  const utmTerm = params.get('utm_term') || stored.utmTerm;
  const fbclid = params.get('fbclid') || stored.fbclid;
  const fbp = getCookie('_fbp') || stored.fbp;
  let fbc = getCookie('_fbc') || stored.fbc;
  if (!fbc && fbclid) {
    fbc = `fb.1.${Date.now()}.${fbclid}`;
  }
  const landingPage = stored.landingPage || window.location.pathname;

  const merged: MetaAttributionPayload = {
    ...(utmSource ? { utmSource } : {}),
    ...(utmMedium ? { utmMedium } : {}),
    ...(utmCampaign ? { utmCampaign } : {}),
    ...(utmContent ? { utmContent } : {}),
    ...(utmTerm ? { utmTerm } : {}),
    ...(fbclid ? { fbclid } : {}),
    ...(fbp ? { fbp } : {}),
    ...(fbc ? { fbc } : {}),
    landingPage,
  };

  try {
    sessionStorage.setItem(ATTRIB_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }

  return merged;
}

function applyDomainVerificationMeta(code: string) {
  if (typeof document === 'undefined' || !code) return;
  let el = document.head.querySelector<HTMLMetaElement>('meta[name="facebook-domain-verification"]');
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', 'facebook-domain-verification');
    document.head.appendChild(el);
  }
  el.setAttribute('content', code);
}

function ensureFbqBootstrap() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (typeof window.fbq === 'function') return;

  const fbqFunc: any = function (...args: any[]) {
    if (fbqFunc.callMethod) {
      fbqFunc.callMethod.apply(fbqFunc, args);
    } else {
      fbqFunc.queue.push(args);
    }
  };
  if (!window._fbq) window._fbq = fbqFunc;
  fbqFunc.push = fbqFunc;
  fbqFunc.loaded = true;
  fbqFunc.version = '2.0';
  fbqFunc.queue = [];
  window.fbq = fbqFunc;

  if (!document.querySelector('script[src*="connect.facebook.net/en_US/fbevents.js"]')) {
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    const firstScript = document.getElementsByTagName('script')[0];
    if (firstScript && firstScript.parentNode) {
      firstScript.parentNode.insertBefore(script, firstScript);
    } else {
      document.head.appendChild(script);
    }
  }
}

function normalizePhoneForPixel(raw?: string): string | undefined {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 10) return undefined;
  if (digits.startsWith('01') && digits.length === 11) return '88' + digits;
  if (digits.startsWith('1') && digits.length === 10) return '880' + digits;
  return digits;
}

export async function initMetaPixel(forceRefresh = false): Promise<MetaPublicConfig | null> {
  captureAttributionFromLocation();
  if (cachedConfig && !forceRefresh) return cachedConfig;
  if (configPromise && !forceRefresh) return configPromise;

  configPromise = api
    .getMetaPixelPublicConfig()
    .then((cfg) => {
      cachedConfig = cfg;
      if (cfg.domainVerificationCode) {
        applyDomainVerificationMeta(cfg.domainVerificationCode);
      }
      if (cfg.enabled && cfg.pixelId) {
        ensureFbqBootstrap();
        const ids = [cfg.pixelId, ...(Array.isArray(cfg.additionalPixelIds) ? cfg.additionalPixelIds : [])].filter(Boolean);
        for (const id of ids) {
          if (!initializedPixelIds.has(id)) {
            window.fbq?.('set', 'autoConfig', cfg.autoConfigEnabled !== false, id);
            window.fbq?.('init', id);
            initializedPixelIds.add(id);
          }
        }
      }
      return cfg;
    })
    .catch(() => null);

  return configPromise;
}

export function buildMetaContentId(item: { productId?: string; id?: string; sku?: string }, cfg?: MetaPublicConfig | null): string {
  const config = cfg || cachedConfig;
  const prefix = config?.catalogPrefix || '';
  const fmt = config?.contentIdFormat || 'id';
  const raw = fmt === 'sku' ? item.sku || item.productId || item.id || 'item' : item.productId || item.id || item.sku || 'item';
  return `${prefix}${raw}`;
}

export function generateMetaEventId(eventName: string, refId?: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return refId ? `${eventName.toLowerCase()}_${refId}_${rand}` : `${eventName.toLowerCase()}_${Date.now()}_${rand}`;
}

export async function trackMetaEvent(
  eventName:
    | 'PageView'
    | 'ViewContent'
    | 'Search'
    | 'AddToCart'
    | 'InitiateCheckout'
    | 'AddPaymentInfo'
    | 'Purchase'
    | 'Lead',
  customData: Record<string, any> = {},
  userData?: {
    fullName?: string;
    phone?: string;
    email?: string;
    city?: string;
    externalId?: string;
  },
  orderId?: string,
  explicitEventId?: string
): Promise<string | null> {
  const cfg = await initMetaPixel(false);
  if (!cfg || !cfg.enabled || !cfg.pixelId) return null;

  const eventKeyMap: Record<string, keyof MetaPublicConfig['events']> = {
    PageView: 'pageView',
    ViewContent: 'viewContent',
    Search: 'search',
    AddToCart: 'addToCart',
    InitiateCheckout: 'initiateCheckout',
    AddPaymentInfo: 'addPaymentInfo',
    Purchase: 'purchase',
    Lead: 'lead',
  };
  const toggleKey = eventKeyMap[eventName];
  if (toggleKey && cfg.events && cfg.events[toggleKey] === false) {
    return null;
  }

  // Prevent React StrictMode duplicate firing of identical view events within 1.2s
  const sig = `${eventName}:${orderId || customData.content_ids?.join(',') || window.location.pathname}:${customData.search_string || ''}`;
  const now = Date.now();
  const prevTs = recentSignatures.get(sig) || 0;
  if ((eventName === 'PageView' || eventName === 'ViewContent') && now - prevTs < 1200) {
    return null;
  }
  recentSignatures.set(sig, now);

  const eventId = explicitEventId || generateMetaEventId(eventName, orderId);
  const attribution = cfg.captureUtmParams || cfg.captureFbpFbcCookies ? captureAttributionFromLocation() : {};

  let browserSent = false;
  if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
    if (cfg.advancedMatchingEnabled && userData && (userData.phone || userData.email || userData.fullName)) {
      const nameParts = String(userData.fullName || '').trim().split(/\s+/).filter(Boolean);
      const amPayload: Record<string, string> = { country: 'bd' };
      const ph = normalizePhoneForPixel(userData.phone);
      if (ph) amPayload.ph = ph;
      if (userData.email) amPayload.em = String(userData.email).trim().toLowerCase();
      if (nameParts[0]) amPayload.fn = nameParts[0].toLowerCase();
      if (nameParts.length > 1) amPayload.ln = nameParts.slice(1).join(' ').toLowerCase();
      if (userData.city) amPayload.ct = String(userData.city).trim().toLowerCase();
      if (userData.externalId) amPayload.external_id = String(userData.externalId).trim();
      window.fbq('init', cfg.pixelId, amPayload);
    }

    const fbqPayload: Record<string, any> = {
      ...customData,
      ...(customData.value !== undefined && !customData.currency ? { currency: cfg.currency || 'BDT' } : {}),
    };
    const eventOpts = cfg.deduplicationEnabled ? { eventID: eventId } : undefined;
    window.fbq('track', eventName, fbqPayload, eventOpts);
    browserSent = true;
  }

  api
    .trackMetaPixelEvent({
      eventName,
      eventId,
      eventSourceUrl: typeof window !== 'undefined' ? window.location.href : undefined,
      customData: {
        ...customData,
        ...(customData.value !== undefined && !customData.currency ? { currency: cfg.currency || 'BDT' } : {}),
      },
      userData: userData
        ? {
            ...userData,
            fbp: attribution.fbp,
            fbc: attribution.fbc,
          }
        : { fbp: attribution.fbp, fbc: attribution.fbc },
      attribution,
      orderId,
      browserSent,
    })
    .catch(() => {});

  return eventId;
}
