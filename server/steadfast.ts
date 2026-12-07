import crypto from 'crypto';
import type { CourierProvider, SteadfastWebhookLog } from '../src/types';

export const DEFAULT_STEADFAST_BASE_URL = 'https://portal.packzy.com/api/v1';

const ALLOWED_STEADFAST_HOSTS = new Set([
  'portal.packzy.com',
  'portal.steadfast.com.bd',
]);

export interface ResolvedSteadfastConfig {
  baseUrl: string;
  apiKey: string;
  secretKey: string;
  webhookToken: string;
  envConfigured: {
    apiKey: boolean;
    secretKey: boolean;
    webhookToken: boolean;
  };
}

export interface SteadfastOrderPayload {
  invoice: string;
  recipient_name: string;
  recipient_phone: string;
  recipient_address: string;
  cod_amount: number;
  note?: string;
  item_description?: string;
  delivery_type?: number;
}

export interface SteadfastDispatchResult {
  consignment_id: string;
  invoice: string;
  tracking_code: string;
  status: string;
  cod_amount?: number;
  recipient_name?: string;
  recipient_phone?: string;
  recipient_address?: string;
  note?: string;
  created_at?: string;
}

export function validateSteadfastBaseUrl(rawUrl?: string): string {
  const candidate = (rawUrl || process.env.STEADFAST_BASE_URL || DEFAULT_STEADFAST_BASE_URL).trim();
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Invalid Steadfast API Endpoint URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Steadfast API Endpoint URL must use HTTPS.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!ALLOWED_STEADFAST_HOSTS.has(hostname) && hostname !== 'steadfast.com.bd') {
    throw new Error(
      `Untrusted Steadfast API host "${hostname}". Allowed hosts: portal.packzy.com.`
    );
  }

  // portal.steadfast.com.bd is the web portal host (not reachable as API); route to official Packzy API v1
  const resolvedOrigin =
    hostname === 'portal.steadfast.com.bd' || hostname === 'steadfast.com.bd'
      ? 'https://portal.packzy.com'
      : parsed.origin;

  // Normalize /api/v1 path without trailing slash
  const cleanPath = parsed.pathname.replace(/\/+$/, '') || '/api/v1';
  return `${resolvedOrigin}${cleanPath}`;
}

export function maskSecretValue(secret?: string): string {
  const clean = String(secret || '').trim();
  if (!clean) return '';
  if (clean.length <= 4) return '••••••••';
  return `••••••••••••${clean.slice(-4)}`;
}

export function isMaskedPlaceholder(value?: string): boolean {
  const clean = String(value || '').trim();
  return clean.startsWith('••••');
}

export function sanitizeCourierForClient(courier: CourierProvider): CourierProvider {
  const isSteadfast = String(courier.code || '').toLowerCase() === 'steadfast' || courier.id === 'steadfast';
  const envApiKey = Boolean(process.env.STEADFAST_API_KEY?.trim());
  const envSecretKey = Boolean(process.env.STEADFAST_SECRET_KEY?.trim());
  const envToken = Boolean(process.env.STEADFAST_TOKEN?.trim());

  const effectiveApiKey = isSteadfast && envApiKey ? process.env.STEADFAST_API_KEY!.trim() : courier.apiKey;
  const effectiveSecret = isSteadfast && envSecretKey ? process.env.STEADFAST_SECRET_KEY!.trim() : courier.apiSecret;
  const effectiveWebhook = isSteadfast && envToken ? process.env.STEADFAST_TOKEN!.trim() : courier.webhookSecret;

  return {
    ...courier,
    apiKey: effectiveApiKey ? maskSecretValue(effectiveApiKey) : '',
    apiSecret: effectiveSecret ? '••••••••••••' : '',
    webhookSecret: effectiveWebhook ? '••••••••••••' : '',
    hasApiKey: Boolean(effectiveApiKey),
    hasApiSecret: Boolean(effectiveSecret),
    hasWebhookSecret: Boolean(effectiveWebhook),
    ...(isSteadfast
      ? {
          envConfigured: {
            apiKey: envApiKey,
            secretKey: envSecretKey,
            webhookToken: envToken,
          },
        }
      : {}),
  };
}

export function resolveSteadfastConfig(
  providers: CourierProvider[],
  courierId?: string
): ResolvedSteadfastConfig {
  const provider =
    providers.find((c) => c.id === courierId) ||
    providers.find((c) => String(c.code || '').toLowerCase() === 'steadfast');

  const envApiKey = (process.env.STEADFAST_API_KEY || '').trim();
  const envSecretKey = (process.env.STEADFAST_SECRET_KEY || '').trim();
  const envToken = (process.env.STEADFAST_TOKEN || '').trim();

  const apiKey = envApiKey || String(provider?.apiKey || '').trim();
  const secretKey = envSecretKey || String(provider?.apiSecret || '').trim();
  const webhookToken = envToken || String(provider?.webhookSecret || '').trim();
  const baseUrl = validateSteadfastBaseUrl(
    process.env.STEADFAST_BASE_URL || provider?.endpointUrl || DEFAULT_STEADFAST_BASE_URL
  );

  return {
    baseUrl,
    apiKey,
    secretKey,
    webhookToken,
    envConfigured: {
      apiKey: Boolean(envApiKey),
      secretKey: Boolean(envSecretKey),
      webhookToken: Boolean(envToken),
    },
  };
}

export function normalizeBdPhone(rawPhone: string): string {
  let digits = String(rawPhone || '').replace(/[^0-9]/g, '');
  if (digits.startsWith('880') && digits.length === 13) {
    digits = '0' + digits.slice(3);
  } else if (digits.startsWith('1') && digits.length === 10) {
    digits = '0' + digits;
  }
  return digits;
}

export function buildSteadfastOrderPayload(
  order: any,
  customNote?: string
): { payload?: SteadfastOrderPayload; error?: string } {
  const normalizedPhone = normalizeBdPhone(order.customerPhone || '');
  if (!/^01[3-9]\d{8}$/.test(normalizedPhone)) {
    return {
      error: `Order ${order.orderNumber || order.id}: Recipient phone "${order.customerPhone || ''}" must be a valid 11-digit Bangladesh number (01XXXXXXXXX).`,
    };
  }

  const rawInvoice = String(order.orderNumber || order.id || `INV-${Date.now()}`)
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 64);

  const addrObj = order.shippingAddress;
  const fullAddress =
    typeof addrObj === 'object' && addrObj !== null
      ? [addrObj.address, addrObj.area, addrObj.city].filter(Boolean).join(', ')
      : String(addrObj || 'Dhaka, Bangladesh');

  const isPaid = String(order.paymentStatus || '').toLowerCase() === 'paid';
  const codAmount = isPaid ? 0 : Math.max(0, Math.round(Number(order.total || order.finalTotal || 0)));

  const itemSummary = Array.isArray(order.items)
    ? order.items
        .map((it: any) => `${it.productName || it.name || 'Item'} x${it.quantity || 1}`)
        .join(', ')
        .slice(0, 200)
    : undefined;

  return {
    payload: {
      invoice: rawInvoice,
      recipient_name: String(order.customerName || 'Customer').trim().slice(0, 100),
      recipient_phone: normalizedPhone,
      recipient_address: fullAddress.trim().slice(0, 250),
      cod_amount: codAmount,
      note: (customNote || addrObj?.notes || `Order #${order.orderNumber || order.id}`).slice(0, 480),
      ...(itemSummary ? { item_description: itemSummary } : {}),
    },
  };
}

async function steadfastFetch<T>(
  config: ResolvedSteadfastConfig,
  endpointPath: string,
  init: RequestInit = {}
): Promise<T> {
  if (!config.apiKey || !config.secretKey) {
    throw new Error(
      'Steadfast Api-Key and Secret-Key are not configured. Set STEADFAST_API_KEY and STEADFAST_SECRET_KEY in Settings -> Secrets or in Admin Couriers.'
    );
  }

  const url = `${config.baseUrl}${endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'Api-Key': config.apiKey,
        'Secret-Key': config.secretKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(init.headers || {}),
      },
    });

    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || (typeof data?.status === 'number' && data.status >= 400)) {
      const validationMsg =
        data?.errors && typeof data.errors === 'object'
          ? Object.values(data.errors).flat().join(' ')
          : '';
      const errMsg =
        validationMsg ||
        data?.message ||
        data?.error ||
        `Steadfast API error (${res.status} ${res.statusText})`;
      throw new Error(errMsg);
    }

    return data as T;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Steadfast Courier API request timed out after 15 seconds.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getSteadfastBalance(config: ResolvedSteadfastConfig): Promise<{
  status: number;
  current_balance: number;
}> {
  const data: any = await steadfastFetch(config, '/get_balance', { method: 'GET' });
  return {
    status: Number(data?.status || 200),
    current_balance: Number(data?.current_balance ?? data?.balance ?? 0),
  };
}

export async function createSteadfastOrder(
  config: ResolvedSteadfastConfig,
  payload: SteadfastOrderPayload
): Promise<SteadfastDispatchResult> {
  const data: any = await steadfastFetch(config, '/create_order', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const c = data?.consignment || data;
  if (!c?.consignment_id) {
    throw new Error(data?.message || 'Steadfast did not return a consignment_id.');
  }
  return {
    consignment_id: String(c.consignment_id),
    invoice: String(c.invoice || payload.invoice),
    tracking_code: String(c.tracking_code || c.consignment_id),
    status: String(c.status || 'in_review'),
    cod_amount: Number(c.cod_amount ?? payload.cod_amount),
    recipient_name: c.recipient_name,
    recipient_phone: c.recipient_phone,
    recipient_address: c.recipient_address,
    note: c.note,
    created_at: c.created_at,
  };
}

export async function createSteadfastBulkOrders(
  config: ResolvedSteadfastConfig,
  payloads: SteadfastOrderPayload[]
): Promise<Array<{
  invoice: string;
  consignment_id?: string;
  tracking_code?: string;
  status: string;
  error?: string;
}>> {
  const data: any = await steadfastFetch(config, '/create_order/bulk-order', {
    method: 'POST',
    body: JSON.stringify({ data: payloads }),
  });

  const rows = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
  return rows.map((row: any) => ({
    invoice: String(row.invoice || ''),
    consignment_id: row.consignment_id ? String(row.consignment_id) : undefined,
    tracking_code: row.tracking_code ? String(row.tracking_code) : undefined,
    status: String(row.status || 'error'),
    error: row.status === 'error' ? row.message || 'Rejected by Steadfast bulk API' : undefined,
  }));
}

export async function getSteadfastStatusByCid(
  config: ResolvedSteadfastConfig,
  consignmentId: string
): Promise<{ status: number; delivery_status: string }> {
  const data: any = await steadfastFetch(
    config,
    `/status_by_cid/${encodeURIComponent(consignmentId)}`,
    { method: 'GET' }
  );
  return {
    status: Number(data?.status || 200),
    delivery_status: String(data?.delivery_status || data?.status || 'unknown'),
  };
}

export async function getSteadfastStatusByInvoice(
  config: ResolvedSteadfastConfig,
  invoice: string
): Promise<{ status: number; delivery_status: string }> {
  const data: any = await steadfastFetch(
    config,
    `/status_by_invoice/${encodeURIComponent(invoice)}`,
    { method: 'GET' }
  );
  return {
    status: Number(data?.status || 200),
    delivery_status: String(data?.delivery_status || data?.status || 'unknown'),
  };
}

export interface SteadfastFraudCheckResult {
  phone: string;
  total_parcels: number;
  total_delivered: number;
  total_cancelled: number;
  pending_parcels: number;
  delivery_ratio: number | null;
  cancellation_ratio: number | null;
  volume_range: string | null;
  volume_band: string | null;
  counts_estimated?: boolean;
  doubtful_reports?: boolean;
  fraud_categories?: string[];
  score?: number | null;
  level?: string | null;
  reasons?: string[];
  total_fraud_reports: any[];
  fraud_reports_count: number;
  successRate: number | null;
  endpointUsed?: string;
  fetchedAt: string;
  raw?: any;
}

function toFiniteNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[% ,]/g, '').trim();
    if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function pickNumber(obj: any, keys: string[]): number | null {
  if (!obj || typeof obj !== 'object') return null;
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(obj, k)) {
      const n = toFiniteNum(obj[k]);
      if (n !== null) return n;
    }
  }
  return null;
}

function pickString(obj: any, keys: string[]): string | null {
  if (!obj || typeof obj !== 'object') return null;
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(obj, k)) {
      const v = obj[k];
      if (v !== null && v !== undefined && String(v).trim() !== '') {
        return String(v).trim();
      }
    }
  }
  return null;
}

function unwrapSteadfastFraudCandidates(resData: any): any[] {
  const out: any[] = [];
  const queue: any[] = [resData];
  const seen = new Set<any>();
  const nestedKeys = ['data', 'result', 'fraud_check', 'fraudCheck', 'fraud_data', 'report', 'summary', 'score', 'score_data', 'steadfast', 'customer'];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (!cur || typeof cur !== 'object' || seen.has(cur)) continue;
    seen.add(cur);
    if (Array.isArray(cur)) {
      for (const item of cur) queue.push(item);
      continue;
    }
    out.push(cur);
    for (const nk of nestedKeys) {
      if (cur[nk] && typeof cur[nk] === 'object') {
        queue.push(cur[nk]);
      }
    }
  }
  return out;
}

export function parseSteadfastFraudResponse(resData: any, phone11: string, endpointUsed: string): SteadfastFraudCheckResult {
  const candidates = unwrapSteadfastFraudCandidates(resData);
  const pickAnyNum = (keys: string[]): number | null => {
    for (const c of candidates) {
      const n = pickNumber(c, keys);
      if (n !== null) return n;
    }
    return null;
  };
  const pickAnyStr = (keys: string[]): string | null => {
    for (const c of candidates) {
      const s = pickString(c, keys);
      if (s !== null) return s;
    }
    return null;
  };

  const explicitDelivered = pickAnyNum([
    'total_delivered',
    'Total_delivered',
    'delivered_count',
    'delivered',
    'totalDelivered',
    'total_delivery',
    'Total_delivery',
    'delivery',
    'delivered_parcels',
    'success_parcel',
    'total_success',
    'success',
  ]);

  const explicitCancelled = pickAnyNum([
    'total_cancelled',
    'Total_cancelled',
    'cancelled_count',
    'cancelled',
    'totalCancelled',
    'total_cancel',
    'Total_cancel',
    'cancel',
    'canceled',
    'total_canceled',
    'cancelled_parcels',
    'cancel_parcel',
    'total_return',
    'total_returned',
    'returned',
    'return_count',
    'rto',
  ]);

  const volumeRange = pickAnyStr(['volume_range', 'volumeRange']);
  const volumeBand = pickAnyStr(['volume_band', 'volumeBand']);

  const rawTotal =
    pickAnyNum([
      'Total_parcels',
      'total_parcels',
      'total_parcel',
      'Total_parcel',
      'totalParcels',
      'parcel_volume',
      'parcelVolume',
      'total_volume',
      'volume_range',
      'volumeRange',
      'total_orders',
      'totalOrders',
      'parcels',
      'total',
    ]) ?? 0;

  let deliveryRatio = pickAnyNum([
    'delivery_ratio',
    'delivered_percentage',
    'delivered_percent',
    'delivery_rate',
    'delivered_ratio',
    'success_rate',
    'successRate',
  ]);
  let cancellationRatio = pickAnyNum([
    'cancellation_ratio',
    'return_ratio',
    'cancelled_percentage',
    'cancelled_percent',
    'cancel_rate',
    'cancelled_ratio',
    'return_rate',
  ]);

  if (deliveryRatio !== null && cancellationRatio === null) {
    cancellationRatio = Math.max(0, Math.round((100 - deliveryRatio) * 10) / 10);
  } else if (cancellationRatio !== null && deliveryRatio === null) {
    deliveryRatio = Math.max(0, Math.round((100 - cancellationRatio) * 10) / 10);
  }

  let totalDelivered = explicitDelivered ?? 0;
  let totalCancelled = explicitCancelled ?? 0;
  let countsEstimated = false;

  if (explicitDelivered === null && explicitCancelled === null) {
    if (rawTotal > 0 && (deliveryRatio !== null || cancellationRatio !== null)) {
      countsEstimated = true;
      const dPct = deliveryRatio !== null ? deliveryRatio : Math.max(0, 100 - (cancellationRatio ?? 0));
      const cPct = cancellationRatio !== null ? cancellationRatio : Math.max(0, 100 - dPct);
      totalDelivered = Math.max(0, Math.round((dPct / 100) * rawTotal));
      totalCancelled = Math.max(0, Math.round((cPct / 100) * rawTotal));
    } else if (deliveryRatio !== null || cancellationRatio !== null || volumeRange !== null) {
      countsEstimated = true;
    }
  }

  const completed = totalDelivered + totalCancelled;
  const totalParcels = Math.max(rawTotal, completed);
  const pendingParcels = Math.max(0, totalParcels - completed);

  if (deliveryRatio === null && completed > 0) {
    deliveryRatio = Math.round((totalDelivered / completed) * 100);
  }
  if (cancellationRatio === null && completed > 0) {
    cancellationRatio = Math.round((totalCancelled / completed) * 100);
  }

  let rawReports: any = undefined;
  for (const c of candidates) {
    for (const rk of [
      'total_reports',
      'total_fraud_reports',
      'Total_fraud_reports',
      'merchant_reports',
      'merchantReports',
      'merchant_report_count',
      'fraud_reports',
      'reports',
      'fraud_count',
    ]) {
      if (c && Object.prototype.hasOwnProperty.call(c, rk) && c[rk] !== undefined && c[rk] !== null) {
        rawReports = c[rk];
        break;
      }
    }
    if (rawReports !== undefined) break;
  }

  const reports: any[] = Array.isArray(rawReports) ? rawReports : [];
  const fraudReportsCount = Array.isArray(rawReports)
    ? rawReports.length
    : Math.max(0, toFiniteNum(rawReports) ?? 0);

  let doubtfulReports = false;
  let fraudCategories: string[] = [];
  let extraReasons: string[] = [];
  for (const c of candidates) {
    if (c?.doubtful_reports === true) doubtfulReports = true;
    if (Array.isArray(c?.fraud_categories) && c.fraud_categories.length > 0 && fraudCategories.length === 0) {
      fraudCategories = c.fraud_categories.map((x: unknown) => String(x));
    }
    if (Array.isArray(c?.reasons) && c.reasons.length > 0 && extraReasons.length === 0) {
      extraReasons = c.reasons.map((x: unknown) => String(x));
    }
  }

  const scoreVal = pickAnyNum(['score']);
  const levelVal = pickAnyStr(['level', 'risk_level']);

  const successRate: number | null =
    deliveryRatio !== null
      ? Math.round(deliveryRatio)
      : completed > 0
      ? Math.round((totalDelivered / completed) * 100)
      : totalParcels === 0 && !volumeRange
      ? 100
      : null;

  return {
    phone: phone11,
    total_parcels: totalParcels,
    total_delivered: totalDelivered,
    total_cancelled: totalCancelled,
    pending_parcels: pendingParcels,
    delivery_ratio: deliveryRatio,
    cancellation_ratio: cancellationRatio,
    volume_range: volumeRange ?? (totalParcels > 0 ? String(totalParcels) : '0'),
    volume_band: volumeBand,
    counts_estimated: countsEstimated,
    doubtful_reports: doubtfulReports,
    fraud_categories: fraudCategories,
    score: scoreVal,
    level: levelVal,
    reasons: extraReasons,
    total_fraud_reports: reports,
    fraud_reports_count: fraudReportsCount,
    successRate,
    endpointUsed,
    fetchedAt: new Date().toISOString(),
    raw: resData,
  };
}

function hasSteadfastRiskSignals(parsed: SteadfastFraudCheckResult | null): boolean {
  if (!parsed) return false;
  return (
    parsed.total_parcels > 0 ||
    parsed.total_delivered > 0 ||
    parsed.total_cancelled > 0 ||
    parsed.fraud_reports_count > 0 ||
    parsed.delivery_ratio !== null ||
    parsed.cancellation_ratio !== null ||
    Boolean(parsed.volume_range && parsed.volume_range !== '0') ||
    Boolean(parsed.doubtful_reports)
  );
}

export async function getSteadfastFraudCheck(
  config: ResolvedSteadfastConfig,
  rawPhone: string
): Promise<SteadfastFraudCheckResult> {
  const phone11 = normalizeBdPhone(rawPhone);
  if (!/^01[3-9]\d{8}$/.test(phone11)) {
    throw new Error('Valid 11-digit BD mobile number (01XXXXXXXXX) is required for Steadfast Fraud Check.');
  }

  // Steadfast deprecated /fraud_check/{phone} (returns 0s) in favor of /fraud_check/score/{phone}
  const scorePath = `/fraud_check/score/${encodeURIComponent(phone11)}`;
  const legacyPath = `/fraud_check/${encodeURIComponent(phone11)}`;

  let scoreParsed: SteadfastFraudCheckResult | null = null;
  let scoreErr: any = null;

  try {
    const scoreData: any = await steadfastFetch(config, scorePath, { method: 'GET' });
    scoreParsed = parseSteadfastFraudResponse(scoreData, phone11, scorePath);
  } catch (err: any) {
    scoreErr = err;
  }

  if (scoreParsed && hasSteadfastRiskSignals(scoreParsed)) {
    return scoreParsed;
  }

  // Fallback to legacy /fraud_check/{phone} if /fraud_check/score failed or returned empty
  try {
    const legacyData: any = await steadfastFetch(config, legacyPath, { method: 'GET' });
    const legacyParsed = parseSteadfastFraudResponse(legacyData, phone11, legacyPath);
    if (hasSteadfastRiskSignals(legacyParsed) || !scoreParsed) {
      return {
        ...legacyParsed,
        raw: scoreParsed ? { score: scoreParsed.raw, legacy: legacyData } : legacyData,
      };
    }
    return {
      ...scoreParsed,
      raw: { score: scoreParsed.raw, legacy: legacyData },
    };
  } catch {
    if (scoreParsed) return scoreParsed;
    throw scoreErr || new Error('Steadfast fraud check failed.');
  }
}

export function verifySteadfastWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  token: string
): boolean {
  const cleanToken = (token || '').trim();
  const givenRaw = (signatureHeader || '').trim();
  if (!cleanToken || !givenRaw || !Buffer.isBuffer(rawBody)) {
    return false;
  }

  const expectedHex = crypto.createHmac('sha256', cleanToken).update(rawBody).digest('hex');
  const givenLower = givenRaw.toLowerCase();

  if (givenLower.length !== expectedHex.length) {
    return false;
  }

  return crypto.timingSafeEqual(Buffer.from(givenLower, 'utf8'), Buffer.from(expectedHex, 'utf8'));
}

export function mapSteadfastDeliveryStatus(rawStatus: string): {
  canonicalStatus: 'confirmed' | 'processing' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'cancelled';
  title: string;
  isDelivered: boolean;
  isCancelled: boolean;
} {
  const s = String(rawStatus || '').trim().toLowerCase();

  switch (s) {
    case 'delivered':
      return {
        canonicalStatus: 'delivered',
        title: 'Delivered via Steadfast Courier',
        isDelivered: true,
        isCancelled: false,
      };
    case 'delivered_approval_pending':
      return {
        canonicalStatus: 'delivered',
        title: 'Delivered (Approval Pending)',
        isDelivered: true,
        isCancelled: false,
      };
    case 'partial_delivered':
    case 'partial_delivered_approval_pending':
      return {
        canonicalStatus: 'delivered',
        title: 'Partially Delivered via Steadfast',
        isDelivered: true,
        isCancelled: false,
      };
    case 'cancelled':
    case 'cancelled_approval_pending':
      return {
        canonicalStatus: 'cancelled',
        title: 'Cancelled / Returned by Steadfast',
        isDelivered: false,
        isCancelled: true,
      };
    case 'hold':
      return {
        canonicalStatus: 'in_transit',
        title: 'Parcel On Hold at Steadfast Hub',
        isDelivered: false,
        isCancelled: false,
      };
    case 'pending':
    case 'in_review':
      return {
        canonicalStatus: 'processing',
        title: 'In Review at Steadfast Pickup Hub',
        isDelivered: false,
        isCancelled: false,
      };
    default:
      return {
        canonicalStatus: 'in_transit',
        title: `Steadfast Update: ${s.replace(/_/g, ' ').toUpperCase() || 'IN TRANSIT'}`,
        isDelivered: false,
        isCancelled: false,
      };
  }
}

export function buildSteadfastWebhookLogEntry(params: {
  event: Record<string, any>;
  mappedStatus: string;
  signatureValid: boolean;
  matchedOrderId?: string;
}): SteadfastWebhookLog {
  const consignmentId = String(params.event.consignment_id ?? '');
  const invoice = String(params.event.invoice ?? '');
  const notificationType = String(params.event.notification_type || 'delivery_status');
  const status = String(params.event.status || '');
  const updatedAt = String(params.event.updated_at || '');
  return {
    id: `sfwh-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    eventKey: `${consignmentId}:${invoice}:${notificationType}:${status}:${updatedAt}`,
    notificationType,
    consignmentId,
    invoice,
    status,
    mappedStatus: params.mappedStatus,
    codAmount: Number(params.event.cod_amount ?? 0),
    deliveryCharge: Number(params.event.delivery_charge ?? 0),
    trackingMessage: String(params.event.tracking_message || ''),
    signatureValid: params.signatureValid,
    matchedOrderId: params.matchedOrderId,
    updatedAt: updatedAt || undefined,
    receivedAt: new Date().toISOString(),
  };
}
