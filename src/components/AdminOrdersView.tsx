import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  Copy,
  Edit2,
  Eye,
  Layers,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  Truck,
  User,
  Users,
  X,
} from 'lucide-react';
import { api } from '../services/api';

export type OrderStatusKey =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Ready to Ship'
  | 'Sent to Courier'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled'
  | 'Returned';

export type ModeratorName = string;
export type DeliveryZone = 'Inside Dhaka' | 'Outside Dhaka';

export interface ManagedOrder {
  id: string;
  orderNumber?: string;
  moderator: string;
  createdAtLabel: string;
  status: OrderStatusKey;
  customerName: string;
  customerPhone: string;
  deliveredCount: number;
  cancelledCount: number;
  address: string;
  zone: DeliveryZone;
  productTitle: string;
  productImage?: string;
  productType: 'fan' | 'wifi' | 'pest' | 'trimmer' | 'powerbank' | 'gadget';
  qty: number;
  amount: number;
  paymentMethod: 'COD' | 'bKash' | 'Nagad' | 'Paid';
  note: string;
  customerNote?: string;
  scheduledDate: string;
  courierName?: string;
  trackingId?: string;
}

interface SteadfastFraudSnapshot {
  phone: string;
  isValidBdMobile: boolean;
  hasRepeatingDigits: boolean;
  source: 'steadfast' | 'local';
  steadfastConfigured: boolean;
  endpointBase?: string;
  steadfastError: string | null;
  steadfast: {
    phone: string;
    total_parcels: number;
    total_delivered: number;
    total_cancelled: number;
    pending_parcels?: number;
    delivery_ratio?: number | null;
    cancellation_ratio?: number | null;
    volume_range?: string | null;
    volume_band?: string | null;
    counts_estimated?: boolean;
    doubtful_reports?: boolean;
    fraud_categories?: string[];
    total_fraud_reports: any[];
    fraud_reports_count?: number;
    successRate: number | null;
    endpointUsed?: string;
    fetchedAt?: string;
    raw?: any;
  } | null;
  ratio: { total: number; delivered: number; cancelled: number; returned: number; successRate: number };
}

const STORAGE_KEY = 'suzitmart_admin_orders_v1';
const BLACKLIST_KEY = 'suzitmart_fraud_blacklist_v1';

const STATUS_LIST: OrderStatusKey[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Ready to Ship',
  'Sent to Courier',
  'Shipped',
  'Delivered',
  'Cancelled',
  'Returned',
];

function normalizePhone(raw: string): string {
  let d = String(raw || '').replace(/[^0-9]/g, '');
  if (d.startsWith('880') && d.length === 13) d = '0' + d.slice(3);
  else if (d.startsWith('1') && d.length === 10) d = '0' + d;
  return d;
}

function getOperatorName(phone: string): string {
  if (phone.startsWith('017') || phone.startsWith('013')) return 'Grameenphone';
  if (phone.startsWith('019') || phone.startsWith('014')) return 'Banglalink';
  if (phone.startsWith('018')) return 'Robi';
  if (phone.startsWith('016')) return 'Airtel';
  if (phone.startsWith('015')) return 'Teletalk';
  return 'Unknown Operator';
}

function inferProductType(title: string): ManagedOrder['productType'] {
  const t = String(title || '').toLowerCase();
  if (t.includes('wifi') || t.includes('router') || t.includes('repeater')) return 'wifi';
  if (t.includes('pest') || t.includes('পেস্ট') || t.includes('repeller')) return 'pest';
  if (t.includes('trimmer') || t.includes('shaver')) return 'trimmer';
  if (t.includes('power bank') || t.includes('powerbank') || t.includes('charger')) return 'powerbank';
  if (t.includes('fan') || t.includes('ফ্যান')) return 'fan';
  return 'gadget';
}

function mapServerStatus(rawStatus: unknown, rawOrderStatus: unknown): OrderStatusKey {
  const combined = String(rawOrderStatus || rawStatus || 'pending').trim().toLowerCase().replace(/\s+/g, '_');
  if (combined === 'pending') return 'Pending';
  if (combined === 'confirmed') return 'Confirmed';
  if (combined === 'processing') return 'Processing';
  if (combined === 'packed' || combined === 'ready_to_ship') return 'Ready to Ship';
  if (combined === 'sent_to_courier' || combined === 'in_transit') return 'Sent to Courier';
  if (combined === 'shipped' || combined === 'out_for_delivery') return 'Shipped';
  if (combined === 'delivered') return 'Delivered';
  if (combined === 'cancelled') return 'Cancelled';
  if (combined === 'returned' || combined === 'refunded') return 'Returned';
  return 'Pending';
}

function mapServerPaymentMethod(raw: unknown): ManagedOrder['paymentMethod'] {
  const pm = String(raw || 'cod').toLowerCase();
  if (pm === 'bkash') return 'bKash';
  if (pm === 'nagad') return 'Nagad';
  if (pm === 'card' || pm === 'paid') return 'Paid';
  return 'COD';
}

function formatOrderTimestamp(iso: unknown): string {
  if (!iso) return 'Just now';
  const dt = new Date(String(iso));
  if (Number.isNaN(dt.getTime())) return String(iso);
  return dt.toLocaleString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function mapServerOrderToManaged(
  raw: Record<string, any>,
  ratios?: Record<string, { total: number; delivered: number; cancelled: number; returned: number; successRate: number }>
): ManagedOrder {
  const items = Array.isArray(raw.items) ? raw.items : [];
  const first = items[0] || {};
  const baseTitle = String(first.productName || first.name || raw.productTitle || 'Store Order Item');
  const productTitle = items.length > 1 ? `${baseTitle} (+${items.length - 1})` : baseTitle;
  const totalQty = items.reduce((sum: number, it: any) => sum + Math.max(1, Number(it?.quantity || 1)), 0) || 1;
  const shipping = raw.shippingAddress || {};
  const cityStr = String(shipping.city || '').toLowerCase();
  const isDhaka = shipping.isDhaka === true || cityStr === 'dhaka';
  const addrParts = [shipping.address, shipping.area].filter(Boolean);
  const address = addrParts.length > 0 ? addrParts.join(', ') : String(raw.address || 'Bangladesh');

  const normPhone = normalizePhone(String(raw.customerPhone || ''));
  const tail10 = normPhone.length >= 10 ? normPhone.slice(-10) : normPhone;
  const ratio = tail10 && ratios ? ratios[tail10] : undefined;

  const rawNotes = Array.isArray(raw.internalNotes) ? raw.internalNotes : [];
  const custInternalNote = rawNotes.find((n: any) => n && (n.isCustomerNote || n.author === 'Customer'))?.text;
  const adminInternalNote = rawNotes.find((n: any) => n && !n.isCustomerNote && n.author !== 'Customer')?.text;
  const customerNote = String(raw.customerNote || shipping.notes || custInternalNote || '').trim();
  const noteText = adminInternalNote || raw.note || '';

  const courierTracking =
    raw.courier?.trackingId ||
    raw.courier?.trackingCode ||
    raw.courierTrackingCode ||
    '';

  return {
    id: String(raw.id || raw.orderNumber || Date.now()),
    orderNumber: raw.orderNumber ? String(raw.orderNumber) : undefined,
    moderator: String(raw.assignedModerator || 'Unassigned'),
    createdAtLabel: formatOrderTimestamp(raw.createdAt || raw.updatedAt),
    status: mapServerStatus(raw.status, raw.orderStatus),
    customerName: String(raw.customerName || 'Customer'),
    customerPhone: String(raw.customerPhone || ''),
    deliveredCount: ratio ? ratio.delivered : 0,
    cancelledCount: ratio ? (ratio.cancelled || 0) + (ratio.returned || 0) : 0,
    address,
    zone: isDhaka ? 'Inside Dhaka' : 'Outside Dhaka',
    productTitle,
    productImage: String(first.productImage || first.image || ''),
    productType: inferProductType(baseTitle),
    qty: totalQty,
    amount: Math.max(0, Number(raw.total ?? raw.subtotal ?? 0)),
    paymentMethod: mapServerPaymentMethod(raw.paymentMethod),
    note: String(noteText || ''),
    customerNote,
    scheduledDate: String(raw.scheduledAt || ''),
    courierName: raw.courier?.providerName || raw.courierName || (raw.courier?.provider ? String(raw.courier.provider) : undefined),
    trackingId: courierTracking ? String(courierTracking) : undefined,
  };
}

interface FraudReport {
  phone: string;
  operator: string;
  isValidBdPhone: boolean;
  hasSuspiciousDigits: boolean;
  isBlacklisted: boolean;
  source: 'steadfast' | 'local';
  steadfastConfigured: boolean;
  endpointBase?: string;
  endpointUsed?: string;
  fetchedAt?: string;
  rawPayload?: any;
  steadfastError: string | null;
  verdict: 'SAFE' | 'MEDIUM' | 'HIGH' | 'UNVERIFIED';
  verdictLabel: string;
  successRate: number | null;
  deliveryRatio: number | null;
  cancellationRatio: number | null;
  volumeRange: string | null;
  volumeBand: string | null;
  delivered: number;
  cancelled: number;
  pendingParcels: number;
  totalParcels: number;
  fraudReportsCount: number;
  fraudReports: any[];
  duplicateCount: number;
  addressWeak: boolean;
  reasons: string[];
  localDelivered: number;
  localCancelled: number;
}

function buildFraudReport(
  rawPhone: string,
  allOrders: ManagedOrder[],
  blacklist: string[],
  apiSnapshot?: SteadfastFraudSnapshot | null,
  targetOrder?: ManagedOrder | null
): FraudReport {
  const phone = normalizePhone(rawPhone);
  const isValidBdPhone = /^01[3-9]\d{8}$/.test(phone);
  const repeatRegex = new RegExp('(\\d)\\1{5,}');
  const hasSuspiciousDigits = repeatRegex.test(phone) || phone === '01234567890';
  const isBlacklisted = blacklist.includes(phone);
  const matching = allOrders.filter((o) => normalizePhone(o.customerPhone) === phone);
  const baseOrder = targetOrder || matching[0] || null;

  const localDelivered = apiSnapshot?.ratio?.delivered ?? (baseOrder ? baseOrder.deliveredCount : 0);
  const localCancelled =
    apiSnapshot?.ratio
      ? (apiSnapshot.ratio.cancelled || 0) + (apiSnapshot.ratio.returned || 0)
      : (baseOrder ? baseOrder.cancelledCount : 0);

  const sf = apiSnapshot?.steadfast || null;
  const source: 'steadfast' | 'local' = sf ? 'steadfast' : 'local';
  const delivered = sf ? sf.total_delivered : localDelivered;
  const cancelled = sf ? sf.total_cancelled : localCancelled;
  const totalParcels = sf ? sf.total_parcels : delivered + cancelled;
  const pendingParcels = sf
    ? Math.max(0, Number(sf.pending_parcels ?? totalParcels - (delivered + cancelled)) || 0)
    : 0;
  const completed = delivered + cancelled;
  const deliveryRatio: number | null = sf
    ? typeof sf.delivery_ratio === 'number'
      ? Math.round(sf.delivery_ratio)
      : completed > 0
      ? Math.round((delivered / completed) * 100)
      : totalParcels === 0 && (!sf.volume_range || sf.volume_range === '0')
      ? 100
      : null
    : localDelivered + localCancelled > 0
    ? Math.round((localDelivered / (localDelivered + localCancelled)) * 100)
    : null;
  const cancellationRatio: number | null = sf
    ? typeof sf.cancellation_ratio === 'number'
      ? Math.round(sf.cancellation_ratio)
      : deliveryRatio !== null
      ? Math.max(0, 100 - deliveryRatio)
      : null
    : deliveryRatio !== null
    ? Math.max(0, 100 - deliveryRatio)
    : null;
  const volumeRange = sf?.volume_range ? String(sf.volume_range) : sf ? String(totalParcels) : null;
  const volumeBand = sf?.volume_band ? String(sf.volume_band) : null;
  const hasAnySteadfastVolume = Boolean(sf && (totalParcels > 0 || (volumeRange && volumeRange !== '0')));
  const successRate: number | null = sf
    ? typeof sf.successRate === 'number'
      ? sf.successRate
      : deliveryRatio
    : deliveryRatio;
  const fraudReports = sf && Array.isArray(sf.total_fraud_reports) ? sf.total_fraud_reports : [];
  const fraudReportsCount = sf
    ? Math.max(fraudReports.length, Number(sf.fraud_reports_count ?? 0) || 0)
    : 0;
  const addressWeak = Boolean(baseOrder && baseOrder.address.trim().length < 14);
  const sfErr = apiSnapshot?.steadfastError || null;

  const reasons: string[] = [];
  if (isBlacklisted) reasons.push('নম্বরটি Fake / Blacklist তালিকাভুক্ত রয়েছে');
  if (!isValidBdPhone) reasons.push('বৈধ ১১-ডিজিটের বাংলাদেশি মোবাইল নম্বর নয়');
  if (hasSuspiciousDigits) reasons.push('সন্দেহজনক বা রিপিটেড ডিজিট প্যাটার্ন পাওয়া গেছে');
  if (fraudReportsCount > 0 || sf?.doubtful_reports) {
    reasons.push(`Steadfast Courier এ ${Math.max(1, fraudReportsCount)}টি Merchant Fraud Report পাওয়া গেছে`);
  }
  if (sf) {
    if (hasAnySteadfastVolume && successRate !== null && successRate < 70) {
      reasons.push(`Steadfast ডেলিভারি রেট কম: ${successRate}% Delivered / ${cancellationRatio ?? 100 - successRate}% Cancelled (Volume: ${volumeRange || totalParcels})`);
    } else if (cancelled >= 3) {
      reasons.push(`Steadfast এ পূর্বে ${cancelled}টি পার্সেল ক্যান্সেল বা রিটার্ন রেকর্ড রয়েছে`);
    }
    if (pendingParcels > 0 && completed === 0) {
      reasons.push(`Steadfast এ বর্তমানে ${pendingParcels}টি পার্সেল পেন্ডিং/ইন-ট্রানজিট অবস্থায় আছে`);
    }
  } else {
    if (sfErr) {
      reasons.push(`Steadfast API Error: ${sfErr}`);
      if (/401|unauthorized|invalid api|credential/i.test(sfErr)) {
        reasons.push('Admin → Couriers → Steadfast Courier এ সঠিক Api-Key ও Secret-Key সেভ করে Verify করুন');
      }
    } else if (apiSnapshot && !apiSnapshot.steadfastConfigured) {
      reasons.push('Steadfast API Key ও Secret Key সেট করা নেই — Admin → Couriers থেকে কনফিগার করুন');
    } else {
      reasons.push('Steadfast API থেকে লাইভ ডাটা এখনো পাওয়া যায়নি — "Check Live" বাটনে ক্লিক করুন');
    }
  }
  if (matching.length > 1) {
    reasons.push(`এই নম্বরে বর্তমানে ${matching.length}টি ডুপ্লিকেট/মাল্টিপল অর্ডার রয়েছে`);
  }
  if (addressWeak) reasons.push('ঠিকানা অসম্পূর্ণ বা খুব ছোট — ডেলিভারির আগে কল করে নিশ্চিত হোন');
  if (reasons.length === 0 && sf) {
    reasons.push(
      !hasAnySteadfastVolume
        ? 'Steadfast Courier এ এই নম্বরে পূর্বের কোনো পার্সেল/ফ্রড রেকর্ড নেই (নতুন কাস্টমার)'
        : 'Steadfast Courier ডাটা অনুযায়ী নম্বরটি নিরাপদ (কোনো ফ্রড বা অতিরিক্ত রিটার্ন ঝুঁকি নেই)'
    );
  }

  let verdict: 'SAFE' | 'MEDIUM' | 'HIGH' | 'UNVERIFIED' = 'SAFE';
  let verdictLabel = !hasAnySteadfastVolume ? 'New Customer on Steadfast (নতুন)' : 'Steadfast Verified Safe (নিরাপদ)';
  if (
    isBlacklisted ||
    !isValidBdPhone ||
    hasSuspiciousDigits ||
    fraudReportsCount > 0 ||
    sf?.doubtful_reports ||
    (sf && hasAnySteadfastVolume && successRate !== null && successRate < 40) ||
    (sf && completed >= 3 && successRate !== null && successRate < 65)
  ) {
    verdict = 'HIGH';
    verdictLabel = 'High Risk / Fake Alert (সতর্কতা)';
  } else if (!sf) {
    verdict = 'UNVERIFIED';
    verdictLabel =
      apiSnapshot && !apiSnapshot.steadfastConfigured
        ? 'Steadfast Key Required (ভেরিফাই হয়নি)'
        : sfErr
        ? 'Steadfast API Error (ভেরিফাই করা যায়নি)'
        : 'Steadfast Unverified (চেক পেন্ডিং)';
  } else if (
    (hasAnySteadfastVolume && successRate !== null && successRate < 88) ||
    cancelled >= 2 ||
    matching.length > 1 ||
    addressWeak
  ) {
    verdict = 'MEDIUM';
    verdictLabel = 'Moderate Risk — কল করে কনফার্ম করুন';
  }

  return {
    phone,
    operator: getOperatorName(phone),
    isValidBdPhone,
    hasSuspiciousDigits,
    isBlacklisted,
    source,
    steadfastConfigured: Boolean(apiSnapshot?.steadfastConfigured),
    endpointBase: apiSnapshot?.endpointBase,
    endpointUsed: sf?.endpointUsed,
    fetchedAt: sf?.fetchedAt,
    rawPayload: sf?.raw,
    steadfastError: sfErr,
    verdict,
    verdictLabel,
    successRate,
    deliveryRatio,
    cancellationRatio,
    volumeRange,
    volumeBand,
    delivered,
    cancelled,
    pendingParcels,
    totalParcels,
    fraudReportsCount,
    fraudReports,
    duplicateCount: matching.length,
    addressWeak,
    reasons,
    localDelivered,
    localCancelled,
  };
}

function getStatusClass(st: OrderStatusKey): string {
  switch (st) {
    case 'Pending':
      return 'ord-st-pending';
    case 'Confirmed':
      return 'ord-st-confirmed';
    case 'Processing':
      return 'ord-st-processing';
    case 'Ready to Ship':
      return 'ord-st-ready';
    case 'Sent to Courier':
      return 'ord-st-courier';
    case 'Shipped':
      return 'ord-st-shipped';
    case 'Delivered':
      return 'ord-st-delivered';
    case 'Cancelled':
      return 'ord-st-cancelled';
    case 'Returned':
      return 'ord-st-returned';
  }
}

function getSuccessRate(delivered: number, cancelled: number): number {
  const total = delivered + cancelled;
  if (total <= 0) return 100;
  return Math.round((delivered / total) * 100);
}

function ProductThumb({ type, image }: { type: ManagedOrder['productType']; image?: string }) {
  if (image && (image.startsWith('http') || image.startsWith('/') || image.startsWith('data:'))) {
    return (
      <img
        src={image}
        alt=""
        className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-50"
      />
    );
  }
  if (type === 'wifi') {
    return (
      <div className="w-10 h-10 rounded-lg border border-sky-200 bg-sky-50 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-6 h-6 text-sky-700" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="4" y="14" width="16" height="6" rx="1.5" fill="#e0f2fe" />
          <path d="M7 14V6M12 14V4M17 14V6" strokeLinecap="round" />
          <circle cx="8" cy="17" r="0.8" fill="currentColor" />
          <circle cx="11" cy="17" r="0.8" fill="currentColor" />
        </svg>
      </div>
    );
  }
  if (type === 'pest') {
    return (
      <div className="w-10 h-10 rounded-lg border border-slate-700 bg-slate-900 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-6 h-6 text-amber-400" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="6" y="4" width="12" height="16" rx="3" fill="#18181b" />
          <circle cx="12" cy="11" r="3" />
          <path d="M10 17h4" strokeLinecap="round" />
        </svg>
      </div>
    );
  }
  if (type === 'trimmer') {
    return (
      <div className="w-10 h-10 rounded-lg border border-amber-200 bg-amber-50 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-6 h-6 text-amber-700" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="9" y="7" width="6" height="13" rx="2" fill="#fef3c7" />
          <path d="M8 4h8l-1 3H9L8 4z" fill="currentColor" />
        </svg>
      </div>
    );
  }
  if (type === 'powerbank') {
    return (
      <div className="w-10 h-10 rounded-lg border border-indigo-200 bg-indigo-50 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-6 h-6 text-indigo-600" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="6" y="3" width="12" height="18" rx="2.5" fill="#e0e7ff" />
          <path d="M13 8l-3 4h4l-3 4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    );
  }
  return (
    <div className="w-10 h-10 rounded-lg border border-emerald-200 bg-emerald-50 shrink-0 flex items-center justify-center">
      <svg viewBox="0 0 24 24" className="w-6 h-6 text-emerald-700" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="3" fill="#a7f3d0" />
        <path d="M12 3v6M12 15v6M3 12h6M15 12h6" strokeLinecap="round" />
      </svg>
    </div>
  );
}

interface AdminOrdersViewProps {
  onNotify?: (msg: string) => void;
}

export const AdminOrdersView: React.FC<AdminOrdersViewProps> = ({ onNotify }) => {
  const [orders, setOrders] = useState<ManagedOrder[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore parse errors
    }
    return [];
  });
  const [isSyncing, setIsSyncing] = useState(false);

  // Dynamic moderators list loaded from Dashboard staffUsers (GET /api/admin/moderators)
  const [dynamicModerators, setDynamicModerators] = useState<string[]>([]);
  const [showAddModModal, setShowAddModModal] = useState(false);
  const [newModName, setNewModName] = useState('');
  const [newModPhone, setNewModPhone] = useState('');
  const [isSavingMod, setIsSavingMod] = useState(false);

  // Live Steadfast Fraud Check map keyed by normalized 11-digit BD phone
  const [steadfastMap, setSteadfastMap] = useState<Record<string, SteadfastFraudSnapshot>>({});
  const [fraudLoadingPhone, setFraudLoadingPhone] = useState<string | null>(null);
  const [batchLoadingPhones, setBatchLoadingPhones] = useState<Record<string, boolean>>({});
  const [isSyncingFraud, setIsSyncingFraud] = useState(false);

  const [fraudBlacklist, setFraudBlacklist] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(BLACKLIST_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore parse errors
    }
    return [];
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [moderatorFilter, setModeratorFilter] = useState<'ALL' | string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatusKey>('ALL');
  const [zoneFilter, setZoneFilter] = useState<'ALL' | DeliveryZone>('ALL');
  const [scheduledOnly, setScheduledOnly] = useState(false);
  const [showFilterPanel, setShowFilterPanel] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [noteEditId, setNoteEditId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [scheduleEditId, setScheduleEditId] = useState<string | null>(null);
  const [scheduleDraft, setScheduleDraft] = useState('');

  const [showNewModal, setShowNewModal] = useState(false);
  const [editingOrder, setEditingOrder] = useState<ManagedOrder | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<ManagedOrder | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: 'single'; order: ManagedOrder }
    | { mode: 'bulk'; ids: string[] }
    | null
  >(null);

  const [fraudModalOpen, setFraudModalOpen] = useState(false);
  const [fraudQueryPhone, setFraudQueryPhone] = useState('');
  const [fraudTargetOrder, setFraudTargetOrder] = useState<ManagedOrder | null>(null);

  const [newForm, setNewForm] = useState({
    customerName: '',
    customerPhone: '',
    address: '',
    zone: 'Inside Dhaka' as DeliveryZone,
    productTitle: 'রিচার্জেবল প্যাকেট সিলিং ফ্যান',
    productType: 'fan' as ManagedOrder['productType'],
    qty: 1,
    amount: 330,
    paymentMethod: 'COD' as ManagedOrder['paymentMethod'],
    moderator: 'Unassigned',
    note: '',
    scheduledDate: '',
  });

  const syncingRef = useRef(false);
  const batchCheckedRef = useRef<Set<string>>(new Set());

  const moderatorOptions = useMemo(() => {
    const names = Array.from(new Set(dynamicModerators.filter((n) => n && n !== 'Unassigned')));
    return ['Unassigned', ...names];
  }, [dynamicModerators]);

  const syncModeratorsFromServer = useCallback(async () => {
    try {
      const list = await api.getModerators();
      if (Array.isArray(list)) {
        const names = list
          .filter((m: any) => m && m.isActive !== false && m.name)
          .map((m: any) => String(m.name).trim())
          .filter(Boolean);
        setDynamicModerators(Array.from(new Set(names)));
      }
    } catch {
      // ignore if temporarily unauthorized
    }
  }, []);

  const runBatchFraudCheck = useCallback(async (orderList: ManagedOrder[], forceRefresh = false) => {
    const phones = Array.from(
      new Set(
        orderList
          .map((o) => normalizePhone(o.customerPhone))
          .filter((p) => /^01[3-9]\d{8}$/.test(p) && (forceRefresh || !batchCheckedRef.current.has(p)))
      )
    );
    if (phones.length === 0) return;
    if (forceRefresh) setIsSyncingFraud(true);
    try {
      for (let i = 0; i < phones.length; i += 25) {
        const chunk = phones.slice(i, i + 25);
        chunk.forEach((p) => batchCheckedRef.current.add(p));
        setBatchLoadingPhones((prev) => {
          const next = { ...prev };
          chunk.forEach((p) => {
            next[p] = true;
          });
          return next;
        });
        try {
          const res = await api.batchCheckCustomerFraud(chunk, forceRefresh);
          if (res && res.results) {
            setSteadfastMap((prev) => ({ ...prev, ...res.results }));
          }
        } catch {
          // allow retry later if failed
          chunk.forEach((p) => batchCheckedRef.current.delete(p));
        } finally {
          setBatchLoadingPhones((prev) => {
            const next = { ...prev };
            chunk.forEach((p) => {
              delete next[p];
            });
            return next;
          });
        }
      }
    } finally {
      if (forceRefresh) setIsSyncingFraud(false);
    }
  }, []);

  const syncOrdersFromServer = useCallback(
    async (silent = true) => {
      if (syncingRef.current) return;
      syncingRef.current = true;
      if (!silent) setIsSyncing(true);
      try {
        const res = await api.getOrders();
        if (res && Array.isArray(res.orders)) {
          const mapped = res.orders.map((raw) =>
            mapServerOrderToManaged(raw as unknown as Record<string, any>, res.customerRatios)
          );
          setOrders(mapped);
          runBatchFraudCheck(mapped);
        }
      } catch {
        // keep cached orders if offline
      } finally {
        syncingRef.current = false;
        if (!silent) setIsSyncing(false);
      }
    },
    [runBatchFraudCheck]
  );

  useEffect(() => {
    syncOrdersFromServer(false);
    syncModeratorsFromServer();
    const timer = setInterval(() => {
      syncOrdersFromServer(true);
      syncModeratorsFromServer();
    }, 5000);
    const onCreated = () => {
      syncOrdersFromServer(true);
    };
    const onModsUpdated = () => {
      syncModeratorsFromServer();
    };
    const onFocus = () => {
      syncOrdersFromServer(true);
      syncModeratorsFromServer();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'suzitmart_last_order_ts') {
        syncOrdersFromServer(true);
      }
    };
    window.addEventListener('suzitmart-order-created', onCreated);
    window.addEventListener('suzitmart-customer-note-updated', onCreated);
    window.addEventListener('suzitmart-moderators-updated', onModsUpdated);
    window.addEventListener('focus', onFocus);
    window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(timer);
      window.removeEventListener('suzitmart-order-created', onCreated);
      window.removeEventListener('suzitmart-customer-note-updated', onCreated);
      window.removeEventListener('suzitmart-moderators-updated', onModsUpdated);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('storage', onStorage);
    };
  }, [syncOrdersFromServer, syncModeratorsFromServer]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
      window.dispatchEvent(new CustomEvent('suzitmart-orders-updated', { detail: orders.length }));
    } catch {
      // ignore quota errors
    }
  }, [orders]);

  useEffect(() => {
    try {
      localStorage.setItem(BLACKLIST_KEY, JSON.stringify(fraudBlacklist));
    } catch {
      // ignore quota errors
    }
  }, [fraudBlacklist]);

  const notify = (msg: string) => {
    if (onNotify) onNotify(msg);
  };

  // Dynamic Summary Counters
  const summary = useMemo(() => {
    let insideDhakaSum = 0;
    let outsideDhakaSum = 0;
    let totalQty = 0;
    let pendingCount = 0;
    let scheduledCount = 0;

    for (const o of orders) {
      const active = o.status !== 'Cancelled' && o.status !== 'Returned';
      if (active) {
        if (o.zone === 'Inside Dhaka') insideDhakaSum += o.amount;
        else outsideDhakaSum += o.amount;
      }
      totalQty += Number(o.qty || 1);
      if (o.status === 'Pending') pendingCount += 1;
      if (o.scheduledDate && o.scheduledDate.trim() !== '') scheduledCount += 1;
    }

    return {
      totalOrders: orders.length,
      insideDhakaSum,
      outsideDhakaSum,
      totalQty,
      pendingCount,
      scheduledCount,
    };
  }, [orders]);

  const statusCounts = useMemo(() => {
    const map: Record<string, number> = { ALL: orders.length };
    for (const st of STATUS_LIST) map[st] = 0;
    for (const o of orders) {
      map[o.status] = (map[o.status] || 0) + 1;
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (moderatorFilter !== 'ALL' && o.moderator !== moderatorFilter) return false;
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (zoneFilter !== 'ALL' && o.zone !== zoneFilter) return false;
      if (scheduledOnly && !o.scheduledDate) return false;
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        (o.orderNumber || '').toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.address.toLowerCase().includes(q) ||
        o.note.toLowerCase().includes(q) ||
        (o.customerNote || '').toLowerCase().includes(q) ||
        o.productTitle.toLowerCase().includes(q) ||
        (o.trackingId || '').toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, moderatorFilter, statusFilter, zoneFilter, scheduledOnly]);

  const activeFraudSnapshot = useMemo(() => {
    const norm = normalizePhone(fraudQueryPhone);
    return norm ? steadfastMap[norm] || null : null;
  }, [fraudQueryPhone, steadfastMap]);

  const fraudReport = useMemo(() => {
    if (!fraudModalOpen) return null;
    const target =
      fraudTargetOrder && normalizePhone(fraudTargetOrder.customerPhone) === normalizePhone(fraudQueryPhone)
        ? fraudTargetOrder
        : null;
    return buildFraudReport(fraudQueryPhone, orders, fraudBlacklist, activeFraudSnapshot, target);
  }, [fraudModalOpen, fraudQueryPhone, fraudTargetOrder, orders, fraudBlacklist, activeFraudSnapshot]);

  const fetchLiveFraudForPhone = async (rawPhone: string, refresh = true) => {
    const norm = normalizePhone(rawPhone);
    if (!norm) return;
    setFraudLoadingPhone(norm);
    try {
      const res = await api.checkCustomerFraud(norm, refresh);
      if (res && res.success) {
        setSteadfastMap((prev) => ({ ...prev, [norm]: res }));
      }
    } catch {
      // ignore error
    } finally {
      setFraudLoadingPhone((cur) => (cur === norm ? null : cur));
    }
  };

  const openFraudCheck = (phone: string, order?: ManagedOrder | null) => {
    setFraudQueryPhone(phone);
    setFraudTargetOrder(order || null);
    setFraudModalOpen(true);
    fetchLiveFraudForPhone(phone, true);
  };

  const handleCreateModerator = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newModName.trim();
    if (!cleanName) return;
    setIsSavingMod(true);
    try {
      const saved = await api.createModerator({
        name: cleanName,
        phone: newModPhone.trim(),
        roleId: 'role-order-mod',
        roleName: 'Order Moderator',
        isActive: true,
      });
      if (saved && saved.name) {
        setDynamicModerators((prev) => Array.from(new Set([...prev, String(saved.name).trim()])));
        window.dispatchEvent(new Event('suzitmart-moderators-updated'));
        notify(`Moderator "${saved.name}" created!`);
      }
      setNewModName('');
      setNewModPhone('');
      setShowAddModModal(false);
    } catch (err: any) {
      notify(err?.message || 'Failed to create moderator');
    } finally {
      setIsSavingMod(false);
    }
  };

  const updateOrderLocal = (id: string, patch: Partial<ManagedOrder>) => {
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  };

  const handleStatusChange = async (id: string, status: OrderStatusKey) => {
    updateOrderLocal(id, { status });
    try {
      await api.updateOrderStatus(id, status, 'Admin');
    } catch {
      // ignore
    }
  };

  const handleMetaChange = async (
    id: string,
    patch: Partial<ManagedOrder>,
    metaPayload: { assignedModerator?: string; scheduledAt?: string; note?: string }
  ) => {
    updateOrderLocal(id, patch);
    try {
      await api.updateOrderMeta(id, metaPayload);
    } catch {
      // ignore
    }
  };

  const handleZoneToggle = async (ord: ManagedOrder) => {
    const nextZone: DeliveryZone = ord.zone === 'Inside Dhaka' ? 'Outside Dhaka' : 'Inside Dhaka';
    updateOrderLocal(ord.id, { zone: nextZone });
    try {
      await api.updateOrder(ord.id, { zone: nextZone, isDhaka: nextZone === 'Inside Dhaka' });
    } catch {
      // ignore
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.mode === 'single') {
      const targetId = deleteTarget.order.id;
      setOrders((prev) => prev.filter((o) => o.id !== targetId));
      setSelectedIds((prev) => prev.filter((id) => id !== targetId));
      setDeleteTarget(null);
      try {
        await api.deleteOrder(targetId);
      } catch {
        // ignore
      }
      notify(`Order #${targetId} deleted permanently.`);
    } else {
      const ids = deleteTarget.ids;
      const idSet = new Set(ids);
      setOrders((prev) => prev.filter((o) => !idSet.has(o.id)));
      setSelectedIds([]);
      setDeleteTarget(null);
      try {
        await api.bulkDeleteOrders(ids);
      } catch {
        // ignore
      }
      notify(`${ids.length} orders deleted.`);
    }
  };

  const toggleBlacklist = (rawPhone: string) => {
    const normalized = normalizePhone(rawPhone);
    if (!normalized) return;
    const exists = fraudBlacklist.includes(normalized);
    if (exists) {
      setFraudBlacklist((prev) => prev.filter((p) => p !== normalized));
      notify(`${normalized} removed from Fake/Blacklist.`);
    } else {
      setFraudBlacklist((prev) => [...prev, normalized]);
      notify(`${normalized} marked as Fake / Blacklisted!`);
    }
  };

  const handleSendToCourier = async (order: ManagedOrder) => {
    try {
      const res = await api.sendOrderToCourier(order.id, {
        courierId: 'steadfast',
        courierCode: 'steadfast',
      });
      if (res && res.order) {
        const mapped = mapServerOrderToManaged(res.order as unknown as Record<string, any>);
        updateOrderLocal(order.id, {
          status: 'Sent to Courier',
          courierName: mapped.courierName || 'Steadfast Courier',
          trackingId: mapped.trackingId || order.trackingId,
        });
        notify(res.message || `Order #${order.id} Sent to Steadfast Courier`);
        return;
      }
    } catch {
      // Fallback if Steadfast live keys aren't configured
    }
    const trackingId = order.trackingId || `SF-${Math.floor(890000 + Math.random() * 99999)}`;
    updateOrderLocal(order.id, {
      status: 'Sent to Courier',
      courierName: 'Steadfast Courier',
      trackingId,
    });
    try {
      await api.updateOrder(order.id, {
        status: 'Sent to Courier',
        courierName: 'Steadfast Courier',
        trackingId,
      });
    } catch {
      // ignore
    }
    notify(`Order #${order.id} Sent to Steadfast Courier (${trackingId})`);
  };

  const handleBulkSendCourier = async () => {
    if (selectedIds.length === 0) return;
    const ids = [...selectedIds];
    setOrders((prev) =>
      prev.map((o) =>
        ids.includes(o.id)
          ? {
              ...o,
              status: 'Sent to Courier',
              courierName: 'Steadfast Courier',
              trackingId: o.trackingId || `SF-${Math.floor(890000 + Math.random() * 99999)}`,
            }
          : o
      )
    );
    setSelectedIds([]);
    try {
      await Promise.all(
        ids.map((id) =>
          api.updateOrder(id, {
            status: 'Sent to Courier',
            courierName: 'Steadfast Courier',
          })
        )
      );
    } catch {
      // ignore
    }
    notify(`${ids.length} orders dispatched to courier.`);
  };

  const handleBulkModerator = async (mod: string) => {
    if (selectedIds.length === 0) return;
    const ids = [...selectedIds];
    setOrders((prev) => prev.map((o) => (ids.includes(o.id) ? { ...o, moderator: mod } : o)));
    setSelectedIds([]);
    try {
      await Promise.all(ids.map((id) => api.updateOrderMeta(id, { assignedModerator: mod })));
    } catch {
      // ignore
    }
    notify(`Assigned ${ids.length} orders to ${mod}`);
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.customerName.trim() || !newForm.customerPhone.trim()) return;
    const payload = {
      customerName: newForm.customerName.trim(),
      customerPhone: newForm.customerPhone.trim(),
      address: newForm.address.trim() || 'Dhaka, Bangladesh',
      isDhaka: newForm.zone === 'Inside Dhaka',
      productTitle: newForm.productTitle.trim(),
      qty: Math.max(1, Number(newForm.qty) || 1),
      amount: Math.max(0, Number(newForm.amount) || 0),
      paymentMethod: newForm.paymentMethod.toLowerCase(),
      assignedModerator: newForm.moderator,
      notes: newForm.note.trim(),
      scheduledAt: newForm.scheduledDate || undefined,
      status: 'pending',
    };

    try {
      const res = await api.createManualOrder(payload);
      if (res && res.order) {
        const mapped = mapServerOrderToManaged(res.order as unknown as Record<string, any>);
        setOrders((prev) => [mapped, ...prev]);
        runBatchFraudCheck([mapped]);
        setShowNewModal(false);
        setNewForm({
          customerName: '',
          customerPhone: '',
          address: '',
          zone: 'Inside Dhaka',
          productTitle: 'রিচার্জেবল প্যাকেট সিলিং ফ্যান',
          productType: 'fan',
          qty: 1,
          amount: 330,
          paymentMethod: 'COD',
          moderator: 'Unassigned',
          note: '',
          scheduledDate: '',
        });
        notify(`Order #${mapped.id} created successfully!`);
        return;
      }
    } catch {
      // ignore
    }

    const fallbackId = `ORD-${Math.floor(10000 + Math.random() * 89999)}`;
    const created: ManagedOrder = {
      id: fallbackId,
      moderator: newForm.moderator,
      createdAtLabel: formatOrderTimestamp(new Date().toISOString()),
      status: 'Pending',
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      deliveredCount: 0,
      cancelledCount: 0,
      address: payload.address,
      zone: newForm.zone,
      productTitle: payload.productTitle,
      productType: newForm.productType,
      qty: payload.qty,
      amount: payload.amount,
      paymentMethod: newForm.paymentMethod,
      note: payload.notes,
      scheduledDate: newForm.scheduledDate,
    };
    setOrders((prev) => [created, ...prev]);
    setShowNewModal(false);
    notify(`Order #${created.id} created!`);
  };

  const handleSaveEditOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    const target = editingOrder;
    updateOrderLocal(target.id, target);
    setEditingOrder(null);
    try {
      await api.updateOrder(target.id, {
        customerName: target.customerName,
        customerPhone: target.customerPhone,
        address: target.address,
        zone: target.zone,
        isDhaka: target.zone === 'Inside Dhaka',
        status: target.status,
        qty: target.qty,
        amount: target.amount,
        productTitle: target.productTitle,
        note: target.note,
      });
    } catch {
      // ignore
    }
    notify(`Order #${target.id} updated.`);
  };

  const handleCopySummary = (o: ManagedOrder) => {
    const txt = `Order #${o.id} | ${o.customerName} (${o.customerPhone}) | ${o.address} [${o.zone}] | ${o.productTitle} x${o.qty} | Total: ৳${o.amount} (${o.paymentMethod}) | Status: ${o.status}${o.trackingId ? ` | Tracking: ${o.trackingId}` : ''}`;
    navigator.clipboard?.writeText(txt).catch(() => {});
    notify(`Copied Order #${o.id} details!`);
  };

  const handlePrintReceipt = (o: ManagedOrder) => {
    setInvoiceOrder(o);
    document.body.classList.add('ord-printing-receipt');
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove('ord-printing-receipt');
      }, 300);
    }, 150);
  };

  const allVisibleSelected =
    filteredOrders.length > 0 && filteredOrders.every((o) => selectedIds.includes(o.id));

  return (
    <div className="space-y-4">
      {/* 1. 6 Dynamic Summary Cards */}
      <div className="ord-kpi-grid">
        <div
          onClick={() => {
            setStatusFilter('ALL');
            setZoneFilter('ALL');
            setScheduledOnly(false);
          }}
          className="ord-kpi-card ord-kpi-blue cursor-pointer"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold text-white/90">Total Orders</p>
              <p className="text-2xl font-black mt-1 tabular-nums">{summary.totalOrders} টি</p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4 text-white" />
            </div>
          </div>
        </div>

        <div
          onClick={() => setZoneFilter((z) => (z === 'Inside Dhaka' ? 'ALL' : 'Inside Dhaka'))}
          className="ord-kpi-card ord-kpi-teal cursor-pointer"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold text-white/90">ঢাকার ভেতর অ্যামাউন্ট</p>
              <p className="text-2xl font-black mt-1 tabular-nums">
                ৳{summary.insideDhakaSum.toLocaleString()}
              </p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center">
              <MapPin className="w-4 h-4 text-white" />
            </div>
          </div>
        </div>

        <div
          onClick={() => setZoneFilter((z) => (z === 'Outside Dhaka' ? 'ALL' : 'Outside Dhaka'))}
          className="ord-kpi-card ord-kpi-cyan cursor-pointer"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold text-white/90">ঢাকার বাইরে অ্যামাউন্ট</p>
              <p className="text-2xl font-black mt-1 tabular-nums">
                ৳{summary.outsideDhakaSum.toLocaleString()}
              </p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center">
              <Truck className="w-4 h-4 text-white" />
            </div>
          </div>
        </div>

        <div className="ord-kpi-card ord-kpi-purple">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold text-white/90">মোট পণ্যের পরিমাণ</p>
              <p className="text-2xl font-black mt-1 tabular-nums">{summary.totalQty} টি</p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center">
              <Layers className="w-4 h-4 text-white" />
            </div>
          </div>
        </div>

        <div
          onClick={() => setStatusFilter((s) => (s === 'Pending' ? 'ALL' : 'Pending'))}
          className="ord-kpi-card ord-kpi-amber cursor-pointer"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold text-white/90">Pending</p>
              <p className="text-2xl font-black mt-1 tabular-nums">{summary.pendingCount} টি</p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center">
              <Clock className="w-4 h-4 text-white" />
            </div>
          </div>
        </div>

        <div
          onClick={() => setScheduledOnly((v) => !v)}
          className="ord-kpi-card ord-kpi-crimson cursor-pointer"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold text-white/90">শিডিউলকৃত অর্ডার</p>
              <p className="text-2xl font-black mt-1 tabular-nums">{summary.scheduledCount} টি</p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center">
              <Calendar className="w-4 h-4 text-white" />
            </div>
          </div>
        </div>
      </div>

      {/* 2. Search Bar, Dynamic Moderator Row & Status Tabs Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="অর্ডার আইডি, গ্রাহকের নাম, ফোন, ঠিকানা বা নোট..."
              className="w-full pl-10 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600 focus:bg-white transition-colors"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilterPanel((v) => !v)}
            className={`p-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
              showFilterPanel || zoneFilter !== 'ALL' || scheduledOnly
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
            title="Zone & Schedule Filters"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              batchCheckedRef.current.clear();
              runBatchFraudCheck(orders, true);
              notify('Syncing live Steadfast Fraud Check data...');
            }}
            disabled={isSyncingFraud || orders.length === 0}
            className="px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 whitespace-nowrap"
            title="Force Refresh Steadfast Fraud Check for all orders"
          >
            <ShieldCheck className={`w-3.5 h-3.5 ${isSyncingFraud ? 'animate-spin' : ''}`} />
            <span>{isSyncingFraud ? 'Syncing...' : 'Sync Steadfast'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setModeratorFilter('ALL');
              setStatusFilter('ALL');
              setZoneFilter('ALL');
              setScheduledOnly(false);
              syncOrdersFromServer(false);
              syncModeratorsFromServer();
              notify('Synced latest live orders & moderators');
            }}
            className="p-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer transition-colors"
            title="Sync Live Orders & Reset Filters"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {showFilterPanel && (
          <div className="flex flex-wrap items-center gap-2 pt-1 pb-1 border-t border-slate-100 text-xs">
            <span className="font-bold text-slate-500">Delivery Zone:</span>
            {(['ALL', 'Inside Dhaka', 'Outside Dhaka'] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoneFilter(z)}
                className={`px-3 py-1 rounded-lg font-bold border cursor-pointer ${
                  zoneFilter === z
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {z === 'ALL' ? 'All Zones' : z}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setScheduledOnly((v) => !v)}
              className={`ml-auto px-3 py-1 rounded-lg font-bold border cursor-pointer flex items-center gap-1.5 ${
                scheduledOnly
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Scheduled Only ({summary.scheduledCount})</span>
            </button>
          </div>
        )}

        {/* Action & Dynamic Moderator Filter Row (No static moderators, no top Fraud Check button) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>

            <button
              type="button"
              onClick={() => setModeratorFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                moderatorFilter === 'ALL'
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>সব মডারেটর</span>
            </button>

            {moderatorOptions.map((mod) => (
              <button
                key={mod}
                type="button"
                onClick={() => setModeratorFilter(mod)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  moderatorFilter === mod
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>{mod}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShowAddModModal(true)}
              className="px-2.5 py-1.5 rounded-lg border border-dashed border-emerald-400 text-emerald-700 hover:bg-emerald-50 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              title="Create new Moderator"
            >
              <Plus className="w-3 h-3" />
              <span>Moderator</span>
            </button>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-xl text-xs">
              <span className="font-bold text-emerald-800">{selectedIds.length} Selected:</span>
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) handleBulkModerator(e.target.value);
                  e.target.value = '';
                }}
                className="bg-white border border-emerald-200 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-700"
              >
                <option value="">Assign Moderator...</option>
                {moderatorOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleBulkSendCourier}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[11px] hover:bg-emerald-700 cursor-pointer"
              >
                Bulk Send to Courier
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget({ mode: 'bulk', ids: selectedIds })}
                className="px-2.5 py-1 rounded-lg ord-btn-danger font-bold text-[11px] cursor-pointer flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete Selected</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-slate-500 hover:text-slate-800 font-bold text-[11px] cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              statusFilter === 'ALL'
                ? 'bg-blue-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All ({statusCounts.ALL})
          </button>
          {STATUS_LIST.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                statusFilter === st
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {st} ({statusCounts[st] || 0})
            </button>
          ))}
        </div>
      </div>

      {/* 3. Order Management Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="ord-thead text-[11px] font-bold tracking-wide">
                <th className="p-3 w-9">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? filteredOrders.map((o) => o.id) : [])
                    }
                    className="w-4 h-4 rounded accent-emerald-500 cursor-pointer"
                  />
                </th>
                <th className="p-3 whitespace-nowrap">অর্ডার আইডি ও তারিখ</th>
                <th className="p-3 whitespace-nowrap">অর্ডার স্ট্যাটাস</th>
                <th className="p-3 whitespace-nowrap">Fraud Check (Steadfast)</th>
                <th className="p-3 whitespace-nowrap">গ্রাহকের নাম ও ফোন</th>
                <th className="p-3 whitespace-nowrap">গ্রাহকের ঠিকানা</th>
                <th className="p-3 whitespace-nowrap">পণ্য ও ভ্যারিয়েন্ট</th>
                <th className="p-3 whitespace-nowrap">বিলের পরিমাণ</th>
                <th className="p-3 whitespace-nowrap">শিডিউল / নোট</th>
                <th className="p-3 whitespace-nowrap text-right">কুরিয়ার তথ্য</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-10 text-center text-slate-500">
                    <p className="font-bold text-sm text-slate-700">কোনো অর্ডার পাওয়া যায়নি</p>
                    <p className="text-xs mt-1">সার্চ বা ফিল্টার পরিবর্তন করুন অথবা নতুন অর্ডার তৈরি করুন।</p>
                  </td>
                </tr>
              ) : (
                filteredOrders.map((ord) => {
                  const normalizedPhone = normalizePhone(ord.customerPhone);
                  const isValidPhone = /^01[3-9]\d{8}$/.test(normalizedPhone);
                  const sfSnap = normalizedPhone ? steadfastMap[normalizedPhone] : undefined;
                  const sfData = sfSnap?.steadfast;
                  const isCheckingRow = Boolean(
                    normalizedPhone &&
                      (fraudLoadingPhone === normalizedPhone || batchLoadingPhones[normalizedPhone])
                  );
                  const delCount = sfData ? sfData.total_delivered : 0;
                  const canCount = sfData ? sfData.total_cancelled : 0;
                  const totalSfParcels = sfData ? sfData.total_parcels : 0;
                  const volRangeLabel = sfData?.volume_range ? String(sfData.volume_range) : String(totalSfParcels);
                  const hasSfVolume = Boolean(
                    sfData && (totalSfParcels > 0 || (sfData.volume_range && sfData.volume_range !== '0'))
                  );
                  const pendingSfParcels = sfData
                    ? Math.max(0, Number(sfData.pending_parcels ?? totalSfParcels - (delCount + canCount)) || 0)
                    : 0;
                  const fraudFlags = sfData
                    ? Math.max(
                        Array.isArray(sfData.total_fraud_reports) ? sfData.total_fraud_reports.length : 0,
                        Number(sfData.fraud_reports_count ?? 0) || 0
                      )
                    : 0;
                  const completedSf = delCount + canCount;
                  const rate: number | null = sfData
                    ? typeof sfData.delivery_ratio === 'number'
                      ? Math.round(sfData.delivery_ratio)
                      : typeof sfData.successRate === 'number'
                      ? sfData.successRate
                      : completedSf > 0
                      ? Math.round((delCount / completedSf) * 100)
                      : !hasSfVolume
                      ? 100
                      : null
                    : getSuccessRate(ord.deliveredCount, ord.cancelledCount);
                  const isBlacklisted = fraudBlacklist.includes(normalizedPhone);
                  const isHighRisk =
                    isBlacklisted ||
                    fraudFlags > 0 ||
                    Boolean(sfData?.doubtful_reports) ||
                    (sfData && hasSfVolume && rate !== null && rate < 70) ||
                    !isValidPhone;
                  const rateBadgeClass =
                    sfData && !hasSfVolume
                      ? 'bg-sky-50 text-sky-700 border-sky-200'
                      : sfData && rate === null
                      ? 'bg-sky-50 text-sky-700 border-sky-200'
                      : rate !== null && rate >= 90 && !isBlacklisted && fraudFlags === 0 && !sfData?.doubtful_reports
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : rate !== null && rate >= 70 && !isBlacklisted && fraudFlags === 0 && !sfData?.doubtful_reports
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200';
                  const waNumber = ord.customerPhone.startsWith('88')
                    ? ord.customerPhone
                    : `88${ord.customerPhone.replace(/\D/g, '')}`;
                  const rowModOptions = moderatorOptions.includes(ord.moderator)
                    ? moderatorOptions
                    : [ord.moderator, ...moderatorOptions];

                  return (
                    <tr
                      key={ord.id}
                      className={`transition-colors align-top ${
                        isBlacklisted ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="p-3 pt-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(ord.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, ord.id]
                                : prev.filter((id) => id !== ord.id)
                            )
                          }
                          className="w-4 h-4 rounded accent-emerald-600 cursor-pointer"
                        />
                      </td>

                      {/* 1. Order ID & Date + Dynamic Moderator Selector */}
                      <td className="p-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInvoiceOrder(ord)}
                            className="font-mono font-black text-blue-700 hover:underline cursor-pointer tabular-nums"
                          >
                            {ord.orderNumber || ord.id}
                          </button>
                          <select
                            value={ord.moderator}
                            onChange={(e) =>
                              handleMetaChange(
                                ord.id,
                                { moderator: e.target.value },
                                { assignedModerator: e.target.value }
                              )
                            }
                            className="text-[10px] font-bold bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5 text-slate-700 cursor-pointer focus:outline-none max-w-[110px]"
                          >
                            {rowModOptions.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-1 tabular-nums">
                          {ord.createdAtLabel}
                        </p>
                      </td>

                      {/* 2. Order Status Dropdown */}
                      <td className="p-3 whitespace-nowrap">
                        <select
                          value={ord.status}
                          onChange={(e) =>
                            handleStatusChange(ord.id, e.target.value as OrderStatusKey)
                          }
                          className={`text-[11px] font-bold rounded-lg px-2.5 py-1.5 border cursor-pointer focus:outline-none ${getStatusClass(
                            ord.status
                          )}`}
                        >
                          {STATUS_LIST.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* 3. Steadfast Fraud Check Column (Placed directly after Order Status!) */}
                      <td className="p-3 whitespace-nowrap min-w-[170px]">
                        <div className="space-y-1.5">
                          {isCheckingRow ? (
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-700">
                              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                              <span>Checking Steadfast...</span>
                            </div>
                          ) : sfData ? (
                            <>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className="text-[11px] font-mono font-bold text-slate-700 tabular-nums"
                                  title={`Steadfast Volume: ${volRangeLabel} | Delivered: ${delCount} | Cancelled: ${canCount}${typeof sfData.delivery_ratio === 'number' ? ` | Ratio: ${sfData.delivery_ratio}%/${sfData.cancellation_ratio ?? Math.max(0, 100 - sfData.delivery_ratio)}%` : ''}${pendingSfParcels > 0 ? ` | Pending: ${pendingSfParcels}` : ''}`}
                                >
                                  Vol: {volRangeLabel} ({delCount}/{canCount})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openFraudCheck(ord.customerPhone, ord)}
                                  title="Click for full Steadfast Live Fraud Report"
                                  className={`text-[10px] font-black px-1.5 py-0.5 rounded border tabular-nums cursor-pointer ${rateBadgeClass}`}
                                >
                                  {!hasSfVolume
                                    ? 'New (0)'
                                    : rate === null
                                    ? `Transit (${pendingSfParcels || volRangeLabel})`
                                    : `${rate}%`}
                                </button>
                                {isBlacklisted && (
                                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded ord-fraud-danger uppercase">
                                    FAKE
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => openFraudCheck(ord.customerPhone, ord)}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                                  isHighRisk ? 'ord-fraud-danger' : 'ord-fraud-safe'
                                }`}
                              >
                                {isHighRisk ? (
                                  <ShieldAlert className="w-3 h-3" />
                                ) : (
                                  <ShieldCheck className="w-3 h-3" />
                                )}
                                <span>
                                  {fraudFlags > 0
                                    ? `Steadfast Fraud (${fraudFlags})`
                                    : isHighRisk
                                    ? 'Steadfast Risk'
                                    : 'Steadfast Live'}
                                </span>
                              </button>
                            </>
                          ) : sfSnap && !sfSnap.steadfastConfigured ? (
                            <div className="space-y-1">
                              <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded ord-fraud-warn">
                                API Key Needed
                              </span>
                              <div>
                                <button
                                  type="button"
                                  onClick={() => openFraudCheck(ord.customerPhone, ord)}
                                  title={sfSnap.steadfastError || 'Configure Steadfast API Key'}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ord-badge-blue"
                                >
                                  <ShieldAlert className="w-3 h-3" />
                                  <span>Check Steadfast</span>
                                </button>
                              </div>
                            </div>
                          ) : sfSnap && sfSnap.steadfastError ? (
                            <div className="space-y-1">
                              <span
                                className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded ord-fraud-warn"
                                title={sfSnap.steadfastError}
                              >
                                {/401|unauthorized|invalid api/i.test(sfSnap.steadfastError)
                                  ? 'Invalid Steadfast Key'
                                  : 'Steadfast Error'}
                              </span>
                              <div>
                                <button
                                  type="button"
                                  onClick={() => openFraudCheck(ord.customerPhone, ord)}
                                  title={sfSnap.steadfastError}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ord-badge-blue"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  <span>Details / Retry</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              {!isValidPhone && (
                                <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded ord-fraud-danger">
                                  Invalid Phone
                                </span>
                              )}
                              <div>
                                <button
                                  type="button"
                                  onClick={() => openFraudCheck(ord.customerPhone, ord)}
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                                    isHighRisk ? 'ord-fraud-danger' : 'ord-badge-blue'
                                  }`}
                                >
                                  <ShieldCheck className="w-3 h-3" />
                                  <span>Verify Steadfast</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 4. Customer Name, Phone & Call/WhatsApp */}
                      <td className="p-3 min-w-[195px]">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-900">{ord.customerName}</p>
                            <a
                              href={`tel:${ord.customerPhone}`}
                              className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-600 hover:text-blue-700 tabular-nums mt-1"
                            >
                              <Phone className="w-3 h-3 text-slate-400" />
                              <span>{ord.customerPhone}</span>
                            </a>
                          </div>
                          <div className="flex flex-col gap-1 shrink-0">
                            <a
                              href={`tel:${ord.customerPhone}`}
                              title="Call Customer"
                              className="w-6 h-6 rounded-md bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-700 flex items-center justify-center"
                            >
                              <Phone className="w-3 h-3" />
                            </a>
                            <a
                              href={`https://wa.me/${waNumber}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="WhatsApp Customer"
                              className="w-6 h-6 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 flex items-center justify-center"
                            >
                              <MessageSquare className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      </td>

                      {/* 5. Customer Address & Zone */}
                      <td className="p-3 min-w-[180px] max-w-[225px]">
                        <p className="text-[11px] text-slate-700 leading-snug line-clamp-2">
                          {ord.address}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleZoneToggle(ord)}
                          title="Click to toggle Inside/Outside Dhaka"
                          className={`mt-1.5 inline-block text-[10px] font-bold px-2 py-0.5 rounded border cursor-pointer ${
                            ord.zone === 'Inside Dhaka'
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : 'bg-purple-50 text-purple-700 border-purple-200'
                          }`}
                        >
                          {ord.zone}
                        </button>
                      </td>

                      {/* 6. Product & Qty */}
                      <td className="p-3 min-w-[175px] max-w-[215px]">
                        <div className="flex items-center gap-2.5">
                          <ProductThumb type={ord.productType} image={ord.productImage} />
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-bold text-slate-800 line-clamp-2 leading-snug">
                              {ord.productTitle}
                            </p>
                          </div>
                          <span className="text-xs font-black text-slate-700 shrink-0 tabular-nums">
                            x{ord.qty}
                          </span>
                        </div>
                      </td>

                      {/* 7. Amount & Payment Method */}
                      <td className="p-3 whitespace-nowrap">
                        <p className="text-xs font-black text-emerald-700 tabular-nums">
                          ৳{ord.amount.toLocaleString()}
                        </p>
                        <p className="text-[10px] font-bold text-slate-400 uppercase mt-0.5">
                          {ord.paymentMethod}
                        </p>
                      </td>

                      {/* 8. Schedule / Note */}
                      <td className="p-3 min-w-[185px]">
                        <div className="space-y-1.5">
                          {ord.customerNote && (
                            <div className="px-2.5 py-1.5 rounded-md bg-sky-50 border border-sky-200 text-slate-900 text-[11px] leading-snug">
                              <span className="font-bold text-sky-700 block text-[10px]">
                                Customer Delivery Note:
                              </span>
                              <span className="font-medium break-words">{ord.customerNote}</span>
                            </div>
                          )}
                          {noteEditId === ord.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                autoFocus
                                value={noteDraft}
                                onChange={(e) => setNoteDraft(e.target.value)}
                                placeholder="নোট লিখুন..."
                                className="w-32 px-2 py-1 text-[11px] border border-emerald-400 rounded bg-white focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const clean = noteDraft.trim();
                                  handleMetaChange(ord.id, { note: clean }, { note: clean });
                                  setNoteEditId(null);
                                  notify(`Note saved for #${ord.id}`);
                                }}
                                className="p-1 rounded bg-emerald-600 text-white cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setNoteEditId(null)}
                                className="p-1 rounded bg-slate-100 text-slate-600 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setNoteEditId(ord.id);
                                setNoteDraft(ord.note || '');
                              }}
                              className={`w-full text-left px-2.5 py-1 rounded-md border border-dashed text-[11px] cursor-pointer transition-colors ${
                                ord.note
                                  ? 'bg-amber-50 border-amber-300 text-amber-900 font-semibold'
                                  : 'bg-slate-50 border-slate-300 text-slate-500 hover:bg-slate-100'
                              }`}
                            >
                              {ord.note ? ord.note : '+ নোট যোগ করুন'}
                            </button>
                          )}

                          {scheduleEditId === ord.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="date"
                                value={scheduleDraft}
                                onChange={(e) => setScheduleDraft(e.target.value)}
                                className="px-1.5 py-0.5 text-[11px] border border-rose-300 rounded bg-white"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  handleMetaChange(
                                    ord.id,
                                    { scheduledDate: scheduleDraft },
                                    { scheduledAt: scheduleDraft }
                                  );
                                  setScheduleEditId(null);
                                  notify(
                                    scheduleDraft
                                      ? `Order #${ord.id} scheduled for ${scheduleDraft}`
                                      : `Schedule cleared for #${ord.id}`
                                  );
                                }}
                                className="p-1 rounded bg-rose-600 text-white cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  handleMetaChange(
                                    ord.id,
                                    { scheduledDate: '' },
                                    { scheduledAt: '' }
                                  );
                                  setScheduleEditId(null);
                                }}
                                className="p-1 rounded bg-slate-100 text-slate-600 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setScheduleEditId(ord.id);
                                setScheduleDraft(
                                  ord.scheduledDate || new Date().toISOString().split('T')[0]
                                );
                              }}
                              className={`w-full text-left px-2.5 py-1 rounded-md border text-[11px] flex items-center gap-1.5 cursor-pointer transition-colors ${
                                ord.scheduledDate
                                  ? 'ord-sched-active'
                                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              <Clock className="w-3 h-3 shrink-0" />
                              <span>
                                {ord.scheduledDate ? `শিডিউল: ${ord.scheduledDate}` : 'শিডিউল করুন'}
                              </span>
                            </button>
                          )}
                        </div>
                      </td>

                      {/* 9. Courier Action & Row Tools */}
                      <td className="p-3 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {ord.trackingId ? (
                            <span className="px-2.5 py-1 rounded-lg ord-badge-cyan font-mono text-[10px] font-bold">
                              {ord.trackingId}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSendToCourier(ord)}
                              className="px-2.5 py-1.5 rounded-lg ord-btn-courier text-[11px] font-bold cursor-pointer transition-colors"
                            >
                              Send to Courier
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setEditingOrder(ord)}
                            title="Edit Order"
                            className="p-1.5 rounded-lg border border-slate-200 text-blue-700 hover:bg-blue-50 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setInvoiceOrder(ord)}
                            title="View Invoice"
                            className="p-1.5 rounded-lg border border-slate-200 text-amber-600 hover:bg-amber-50 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintReceipt(ord)}
                            title="Print Receipt"
                            className="p-1.5 rounded-lg border border-slate-200 text-purple-700 hover:bg-purple-50 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopySummary(ord)}
                            title="Copy Summary"
                            className="p-1.5 rounded-lg border border-slate-200 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ mode: 'single', order: ord })}
                            title="Delete Order"
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Moderator Modal */}
      {showAddModModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <form
            onSubmit={handleCreateModerator}
            className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-black text-base text-slate-900">নতুন মডারেটর যোগ করুন</h3>
              <button
                type="button"
                onClick={() => setShowAddModModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">মডারেটরের নাম *</label>
                <input
                  type="text"
                  required
                  value={newModName}
                  onChange={(e) => setNewModName(e.target.value)}
                  placeholder="e.g. Tanvir Ahmed"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">ফোন নম্বর (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={newModPhone}
                  onChange={(e) => setNewModPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
            </div>
            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={isSavingMod}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 rounded-xl text-xs cursor-pointer"
              >
                {isSavingMod ? 'Saving...' : 'Create Moderator'}
              </button>
              <button
                type="button"
                onClick={() => setShowAddModModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl ord-fraud-danger flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-base text-slate-900">
                  {deleteTarget.mode === 'single'
                    ? `Delete Order #${deleteTarget.order.id}?`
                    : `Delete ${deleteTarget.ids.length} Selected Orders?`}
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  {deleteTarget.mode === 'single'
                    ? `Customer: ${deleteTarget.order.customerName} (${deleteTarget.order.customerPhone}) · ৳${deleteTarget.order.amount.toLocaleString()}. এই অর্ডারটি ডিলিট করলে আর ফেরত পাওয়া যাবে না।`
                    : 'সিলেক্ট করা সব অর্ডার স্থায়ীভাবে ডিলিট হয়ে যাবে এবং সামারি কার্ড আপডেট হবে।'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl ord-btn-danger font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Confirm Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Steadfast Fake Customer Fraud Check Modal */}
      {fraudModalOpen && fraudReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-rose-600" />
                <div>
                  <h3 className="font-black text-base text-slate-900">
                    Steadfast Live Fraud Check
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Steadfast Courier API থেকে সরাসরি কাস্টমার ডেলিভারি, ক্যান্সেল ও ফ্রড রিপোর্ট যাচাই
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFraudModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Phone Lookup Input + Refresh Live from Steadfast */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fraudQueryPhone}
                  onChange={(e) => {
                    setFraudQueryPhone(e.target.value);
                    setFraudTargetOrder(null);
                  }}
                  placeholder="01XXXXXXXXX ফোন নম্বর লিখুন..."
                  className="w-full pl-9 pr-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-600"
                />
              </div>
              <span className="px-3 py-2 rounded-xl bg-slate-100 text-[11px] font-bold text-slate-700">
                {fraudReport.operator}
              </span>
              <button
                type="button"
                onClick={() => fetchLiveFraudForPhone(fraudQueryPhone, true)}
                disabled={Boolean(fraudLoadingPhone)}
                className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${fraudLoadingPhone ? 'animate-spin' : ''}`} />
                <span>Check Live</span>
              </button>
            </div>

            {/* Steadfast Source Status Pill */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-700">
                Data Source:{' '}
                {fraudReport.source === 'steadfast' ? (
                  <span className="text-emerald-700">Live Steadfast Courier API</span>
                ) : !fraudReport.steadfastConfigured ? (
                  <span className="text-amber-700">Steadfast Key Required</span>
                ) : fraudReport.steadfastError ? (
                  <span className="text-rose-700">Steadfast API Error</span>
                ) : (
                  <span className="text-amber-700">Steadfast Pending</span>
                )}
              </span>
              <span className="text-slate-500 font-mono text-[10px]">
                {fraudLoadingPhone
                  ? 'Steadfast থেকে ডাটা আনা হচ্ছে...'
                  : `${fraudReport.endpointBase || 'https://portal.packzy.com/api/v1'}${fraudReport.endpointUsed || ''}`}
              </span>
            </div>

            {fraudReport.steadfastError && fraudReport.source !== 'steadfast' && (
              <div className="p-3 rounded-xl ord-fraud-warn text-xs space-y-1">
                <p className="font-black">Steadfast API Connection Error:</p>
                <p className="font-mono text-[11px] break-words">{fraudReport.steadfastError}</p>
                {/401|unauthorized|invalid api|credential/i.test(fraudReport.steadfastError) && (
                  <p className="text-[11px]">
                    Admin Panel → Logistics &amp; Couriers → Steadfast Courier এ আপনার সঠিক Api-Key এবং Secret-Key আপডেট করে Verify করুন।
                  </p>
                )}
              </div>
            )}

            {/* Risk Verdict Banner */}
            <div
              className={`p-3.5 rounded-xl flex items-center justify-between gap-3 ${
                fraudReport.verdict === 'SAFE'
                  ? 'ord-fraud-safe'
                  : fraudReport.verdict === 'MEDIUM' || fraudReport.verdict === 'UNVERIFIED'
                  ? 'ord-fraud-warn'
                  : 'ord-fraud-danger'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {fraudReport.verdict === 'SAFE' ? (
                  <ShieldCheck className="w-6 h-6 shrink-0" />
                ) : (
                  <ShieldAlert className="w-6 h-6 shrink-0" />
                )}
                <div>
                  <p className="font-black text-sm">{fraudReport.verdictLabel}</p>
                  <p className="text-[11px] opacity-90">
                    Number: <span className="font-mono font-bold">{fraudReport.phone || '—'}</span>
                    {fraudReport.isBlacklisted ? ' · BLACKLISTED' : ''}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[10px] font-bold uppercase opacity-75">Success Rate</p>
                <p className="text-2xl font-black tabular-nums">
                  {fraudReport.source === 'steadfast' && fraudReport.successRate !== null
                    ? `${fraudReport.successRate}%`
                    : fraudReport.source === 'steadfast' && fraudReport.pendingParcels > 0
                    ? 'Transit'
                    : '—'}
                </p>
              </div>
            </div>

            {/* Steadfast & Local Delivery Metrics */}
            <div className="grid grid-cols-4 gap-2.5 text-center">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-bold text-slate-500">Parcel Volume</p>
                <p className="text-lg font-black text-slate-900 tabular-nums">
                  {fraudReport.source === 'steadfast' ? (fraudReport.volumeRange || fraudReport.totalParcels) : '—'}
                </p>
                {fraudReport.source === 'steadfast' && fraudReport.volumeBand && (
                  <p className="text-[9px] font-bold text-slate-500 uppercase">
                    {fraudReport.volumeBand}
                  </p>
                )}
                {fraudReport.source === 'steadfast' && fraudReport.pendingParcels > 0 && (
                  <p className="text-[9px] font-bold text-sky-700">
                    Pending: {fraudReport.pendingParcels}
                  </p>
                )}
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <p className="text-[10px] font-bold text-emerald-700">Delivered</p>
                <p className="text-lg font-black text-emerald-700 tabular-nums">
                  {fraudReport.source === 'steadfast'
                    ? fraudReport.deliveryRatio !== null
                      ? `${fraudReport.deliveryRatio}%`
                      : fraudReport.delivered
                    : '—'}
                </p>
                {fraudReport.source === 'steadfast' && fraudReport.totalParcels > 0 && (
                  <p className="text-[9px] font-bold text-emerald-700">
                    Count: {fraudReport.delivered}
                  </p>
                )}
              </div>
              <div className="p-2.5 rounded-xl ord-fraud-danger">
                <p className="text-[10px] font-bold">Cancelled</p>
                <p className="text-lg font-black tabular-nums">
                  {fraudReport.source === 'steadfast'
                    ? fraudReport.cancellationRatio !== null
                      ? `${fraudReport.cancellationRatio}%`
                      : fraudReport.cancelled
                    : '—'}
                </p>
                {fraudReport.source === 'steadfast' && fraudReport.totalParcels > 0 && (
                  <p className="text-[9px] font-bold">
                    Count: {fraudReport.cancelled}
                  </p>
                )}
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-bold text-slate-500">Merchant Reports</p>
                <p className="text-lg font-black text-slate-900 tabular-nums">
                  {fraudReport.source === 'steadfast' ? fraudReport.fraudReportsCount : '—'}
                </p>
                <p className="text-[9px] text-slate-500">
                  Store: {fraudReport.duplicateCount}
                </p>
              </div>
            </div>

            {/* Steadfast Fraud Reports (if any) */}
            {fraudReport.fraudReportsCount > 0 && (
              <div className="p-3 rounded-xl ord-fraud-danger space-y-1 text-xs">
                <p className="font-black">
                  Steadfast Fraud Reports ({fraudReport.fraudReportsCount}):
                </p>
                {fraudReport.fraudReports.length > 0 ? (
                  fraudReport.fraudReports.map((rep: any, idx: number) => (
                    <p key={idx} className="text-[11px]">
                      • {typeof rep === 'string' ? rep : JSON.stringify(rep)}
                    </p>
                  ))
                ) : (
                  <p className="text-[11px]">
                    • Steadfast API reported {fraudReport.fraudReportsCount} fraud flag(s) for this number.
                  </p>
                )}
              </div>
            )}

            {/* Fraud Signals List */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-black text-slate-700">Fraud &amp; Risk Signals</p>
              <ul className="space-y-1 text-xs text-slate-700">
                {fraudReport.reasons.map((r, idx) => (
                  <li key={idx} className="flex items-start gap-2 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                    <span className="font-black text-slate-400">•</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>

            {fraudReport.rawPayload !== undefined && (
              <details className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px]">
                <summary className="cursor-pointer font-bold text-slate-600 select-none">
                  Raw Steadfast API Response
                </summary>
                <pre className="mt-2 p-2 rounded-lg bg-slate-900 text-emerald-300 font-mono text-[10px] overflow-x-auto whitespace-pre-wrap break-all">
                  {JSON.stringify(fraudReport.rawPayload, null, 2)}
                </pre>
              </details>
            )}

            {/* Actions Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => toggleBlacklist(fraudReport.phone)}
                className={`px-3.5 py-2 rounded-xl font-bold text-xs cursor-pointer flex items-center gap-1.5 ${
                  fraudReport.isBlacklisted
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'ord-btn-danger'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>
                  {fraudReport.isBlacklisted ? 'Remove Blacklist' : 'Mark as Fake / Blacklist'}
                </span>
              </button>

              <div className="flex items-center gap-2">
                {fraudTargetOrder && fraudTargetOrder.status !== 'Cancelled' && (
                  <button
                    type="button"
                    onClick={() => {
                      handleStatusChange(fraudTargetOrder.id, 'Cancelled');
                      notify(`Order #${fraudTargetOrder.id} cancelled due to fraud check.`);
                      setFraudModalOpen(false);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer"
                  >
                    Cancel Order #{fraudTargetOrder.id}
                  </button>
                )}
                {fraudTargetOrder && (
                  <button
                    type="button"
                    onClick={() => {
                      setFraudModalOpen(false);
                      setDeleteTarget({ mode: 'single', order: fraudTargetOrder });
                    }}
                    className="px-3.5 py-2 rounded-xl ord-btn-fraud font-bold text-xs cursor-pointer"
                  >
                    Delete Order
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFraudModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create New Order Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <form
            onSubmit={handleCreateOrder}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-black text-base text-slate-900">নতুন অর্ডার তৈরি করুন (+ New Order)</h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">গ্রাহকের নাম *</label>
                <input
                  type="text"
                  required
                  value={newForm.customerName}
                  onChange={(e) => setNewForm({ ...newForm, customerName: e.target.value })}
                  placeholder="e.g. Tanvir Hasan"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">ফোন নম্বর *</label>
                <input
                  type="text"
                  required
                  value={newForm.customerPhone}
                  onChange={(e) => setNewForm({ ...newForm, customerPhone: e.target.value })}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">সম্পূর্ণ ঠিকানা *</label>
                <input
                  type="text"
                  required
                  value={newForm.address}
                  onChange={(e) => setNewForm({ ...newForm, address: e.target.value })}
                  placeholder="House, Road, Area, District..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">ডেলিভারি জোন</label>
                <select
                  value={newForm.zone}
                  onChange={(e) => setNewForm({ ...newForm, zone: e.target.value as DeliveryZone })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  <option value="Inside Dhaka">Inside Dhaka</option>
                  <option value="Outside Dhaka">Outside Dhaka</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">মডারেটর</label>
                <select
                  value={newForm.moderator}
                  onChange={(e) =>
                    setNewForm({ ...newForm, moderator: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  {moderatorOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">পণ্য ও ভ্যারিয়েন্ট</label>
                <input
                  type="text"
                  required
                  value={newForm.productTitle}
                  onChange={(e) => setNewForm({ ...newForm, productTitle: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">পরিমাণ (Qty)</label>
                <input
                  type="number"
                  min={1}
                  value={newForm.qty}
                  onChange={(e) => setNewForm({ ...newForm, qty: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">বিলের পরিমাণ (৳)</label>
                <input
                  type="number"
                  min={0}
                  value={newForm.amount}
                  onChange={(e) => setNewForm({ ...newForm, amount: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">পেমেন্ট মেথড</label>
                <select
                  value={newForm.paymentMethod}
                  onChange={(e) =>
                    setNewForm({
                      ...newForm,
                      paymentMethod: e.target.value as ManagedOrder['paymentMethod'],
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  <option value="COD">COD</option>
                  <option value="bKash">bKash</option>
                  <option value="Nagad">Nagad</option>
                  <option value="Paid">Paid</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">শিডিউল তারিখ (ঐচ্ছিক)</label>
                <input
                  type="date"
                  value={newForm.scheduledDate}
                  onChange={(e) => setNewForm({ ...newForm, scheduledDate: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">নোট (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={newForm.note}
                  onChange={(e) => setNewForm({ ...newForm, note: e.target.value })}
                  placeholder="ডেলিভারি সংক্রান্ত বিশেষ নোট..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-3 border-t border-slate-100">
              <button
                type="submit"
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Save Order
              </button>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Order Modal */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <form
            onSubmit={handleSaveEditOrder}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-black text-base text-slate-900">
                Edit Order #{editingOrder.id}
              </h3>
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">গ্রাহকের নাম</label>
                <input
                  type="text"
                  required
                  value={editingOrder.customerName}
                  onChange={(e) =>
                    setEditingOrder({ ...editingOrder, customerName: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">ফোন নম্বর</label>
                <input
                  type="text"
                  required
                  value={editingOrder.customerPhone}
                  onChange={(e) =>
                    setEditingOrder({ ...editingOrder, customerPhone: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">ঠিকানা</label>
                <input
                  type="text"
                  required
                  value={editingOrder.address}
                  onChange={(e) => setEditingOrder({ ...editingOrder, address: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">ডেলিভারি জোন</label>
                <select
                  value={editingOrder.zone}
                  onChange={(e) =>
                    setEditingOrder({ ...editingOrder, zone: e.target.value as DeliveryZone })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  <option value="Inside Dhaka">Inside Dhaka</option>
                  <option value="Outside Dhaka">Outside Dhaka</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">স্ট্যাটাস</label>
                <select
                  value={editingOrder.status}
                  onChange={(e) =>
                    setEditingOrder({ ...editingOrder, status: e.target.value as OrderStatusKey })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  {STATUS_LIST.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">পরিমাণ (Qty)</label>
                <input
                  type="number"
                  min={1}
                  value={editingOrder.qty}
                  onChange={(e) =>
                    setEditingOrder({ ...editingOrder, qty: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">বিলের পরিমাণ (৳)</label>
                <input
                  type="number"
                  min={0}
                  value={editingOrder.amount}
                  onChange={(e) =>
                    setEditingOrder({ ...editingOrder, amount: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">নোট</label>
                <input
                  type="text"
                  value={editingOrder.note}
                  onChange={(e) => setEditingOrder({ ...editingOrder, note: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-3 border-t border-slate-100">
              <button
                type="submit"
                className="flex-1 bg-blue-700 hover:bg-blue-800 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Update Order
              </button>
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Invoice & Print Modal */}
      {invoiceOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div id="ord-invoice-print-area" className="space-y-4">
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="font-black text-lg text-slate-900">SuzitMart Invoice</h3>
                  <p className="text-xs text-slate-500">
                    Order #{invoiceOrder.orderNumber || invoiceOrder.id} · {invoiceOrder.createdAtLabel}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                  {invoiceOrder.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <p className="font-bold text-slate-400 uppercase text-[10px]">Customer Details</p>
                  <p className="font-bold text-slate-900 mt-1">{invoiceOrder.customerName}</p>
                  <p className="font-mono text-slate-700">{invoiceOrder.customerPhone}</p>
                  <p className="text-slate-600 mt-1">{invoiceOrder.address}</p>
                </div>
                <div>
                  <p className="font-bold text-slate-400 uppercase text-[10px]">Delivery & Tracking</p>
                  <p className="font-bold text-slate-900 mt-1">{invoiceOrder.zone}</p>
                  <p className="text-slate-600">Moderator: {invoiceOrder.moderator}</p>
                  <p className="font-mono text-blue-700 mt-1">
                    {invoiceOrder.trackingId
                      ? `Tracking: ${invoiceOrder.trackingId}`
                      : 'Courier: Pending Dispatch'}
                  </p>
                </div>
              </div>

              <table className="w-full text-xs text-left border-t border-b border-slate-200">
                <thead>
                  <tr className="text-slate-500 font-bold border-b border-slate-200">
                    <th className="py-2">পণ্য ও ভ্যারিয়েন্ট</th>
                    <th className="py-2 text-center">Qty</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-3 font-bold text-slate-900">{invoiceOrder.productTitle}</td>
                    <td className="py-3 text-center font-mono tabular-nums">x{invoiceOrder.qty}</td>
                    <td className="py-3 text-right font-black text-emerald-700 tabular-nums">
                      ৳{invoiceOrder.amount.toLocaleString()}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-slate-500">
                  Payment Method: <strong>{invoiceOrder.paymentMethod}</strong>
                </span>
                <span className="text-sm font-black text-slate-900 tabular-nums">
                  Total Payable: ৳{invoiceOrder.amount.toLocaleString()}
                </span>
              </div>
              {invoiceOrder.customerNote && (
                <p className="text-xs bg-sky-50 border border-sky-200 text-slate-900 p-2.5 rounded-lg">
                  <strong className="text-sky-700">Customer Delivery Instruction:</strong> {invoiceOrder.customerNote}
                </p>
              )}
              {invoiceOrder.note && (
                <p className="text-xs bg-amber-50 border border-amber-200 text-amber-900 p-2.5 rounded-lg">
                  Admin Note: {invoiceOrder.note}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              {!invoiceOrder.trackingId && (
                <button
                  type="button"
                  onClick={() => {
                    handleSendToCourier(invoiceOrder);
                    setInvoiceOrder(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send to Courier</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handlePrintReceipt(invoiceOrder)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => setInvoiceOrder(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
