import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Truck,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api';

export interface LiveTrackedOrder {
  orderId: string;
  orderNumber: string;
  createdAt: string | null;
  updatedAt: string | null;
  status: string;
  orderStatus: string;
  statusLabelBn: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  city: string;
  items: Array<{
    name: string;
    image: string;
    variantName?: string;
    quantity: number;
    price: number;
  }>;
  subtotal: number;
  shippingFee: number;
  total: number;
  paymentMethod: string;
  paymentStatus: string;
  courier: {
    provider: string | null;
    providerName: string | null;
    consignmentId: string | null;
    trackingCode: string | null;
    invoice: string | null;
    status: string | null;
    rawStatus: string | null;
    deliveryCharge: number | null;
    lastCheckpoint: string | null;
    lastCheckpointTime: string | null;
    lastSyncedAt: string | null;
    portalUrl: string | null;
    dispatchedToSteadfast: boolean;
  };
  steadfastLive: {
    configured: boolean;
    attempted: boolean;
    synced: boolean;
    rawStatus: string | null;
    mappedTitle: string | null;
    syncedAt: string | null;
    error: string | null;
  };
  webhookEvents: Array<{
    id: string;
    status: string;
    mappedStatus: string;
    trackingMessage: string;
    deliveryCharge: number;
    updatedAt: string;
    receivedAt: string;
  }>;
  timeline: Array<{
    status: string;
    timestamp: string;
    title: string;
    description: string;
    actor: string;
  }>;
}

export interface SteadfastTrackingViewProps {
  initialTrackingCode?: string;
  customer?: { name?: string; phone?: string } | null;
  setCurrentView: (view: string) => void;
}

const LEGACY_IGNORE_QUERY = new Set(['trk-dh-9821', 'sf-dh-9821', '01822334455']);

function formatDateBn(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })} • ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

function getStepIndex(canonicalStatus: string): number {
  const s = String(canonicalStatus || '').toLowerCase();
  if (s === 'delivered' || s === 'completed') return 4;
  if (s === 'out_for_delivery' || s === 'out for delivery') return 3;
  if (s === 'in_transit' || s === 'shipped') return 2;
  if (s === 'processing' || s === 'ready') return 1;
  return 0;
}

function getStatusBadgeClass(canonicalStatus: string): string {
  const s = String(canonicalStatus || '').toLowerCase();
  if (s === 'delivered' || s === 'completed') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (s === 'cancelled' || s === 'canceled' || s === 'returned' || s === 'refunded') {
    return 'bg-red-50 text-red-700 border-red-200';
  }
  if (s === 'out_for_delivery' || s === 'in_transit' || s === 'shipped') {
    return 'bg-blue-50 text-blue-700 border-blue-200';
  }
  return 'bg-amber-50 text-amber-700 border-amber-200';
}

function isSafeSteadfastUrl(url?: string | null): boolean {
  return typeof url === 'string' && /^https:\/\/steadfast\.com\.bd\/t\/[a-zA-Z0-9_-]+/.test(url);
}

const STEPS = [
  { key: 'confirmed', label: 'অর্ডার কনফার্ম', sub: 'গৃহীত' },
  { key: 'processing', label: 'প্যাকেজিং / রিভিউ', sub: 'প্রস্তুত' },
  { key: 'in_transit', label: 'কুরিয়ার ট্রানজিট', sub: 'পথে আছে' },
  { key: 'out_for_delivery', label: 'রাইডারের হাতে', sub: 'ডেলিভারির পথে' },
  { key: 'delivered', label: 'ডেলিভারি সম্পন্ন', sub: 'সম্পন্ন' },
];

export const SteadfastTrackingView: React.FC<SteadfastTrackingViewProps> = ({
  initialTrackingCode,
  customer,
  setCurrentView,
}) => {
  const cleanInitial = (() => {
    const raw = String(initialTrackingCode || '').trim();
    if (!raw || LEGACY_IGNORE_QUERY.has(raw.toLowerCase())) return '';
    return raw;
  })();

  const [queryInput, setQueryInput] = useState<string>(cleanInitial);
  const [loading, setLoading] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [orders, setOrders] = useState<LiveTrackedOrder[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [lastQuery, setLastQuery] = useState<string>('');
  const [queryType, setQueryType] = useState<'phone' | 'code'>('phone');
  const [steadfastConfigured, setSteadfastConfigured] = useState<boolean>(true);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

  const performLookup = async (raw: string, isManualRefresh = false) => {
    const trimmed = String(raw || '').trim();
    if (!trimmed) {
      setErrorMsg('অনুগ্রহ করে আপনার অর্ডারের ১১ ডিজিটের মোবাইল নম্বর অথবা অর্ডার নম্বর দিন।');
      return;
    }

    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg('');

    try {
      const res = await api.trackParcelQuery(trimmed);
      const list = Array.isArray(res?.orders) ? (res.orders as LiveTrackedOrder[]) : [];
      setOrders(list);
      setLastQuery(res?.query || trimmed);
      setQueryType(res?.queryType || 'phone');
      setSteadfastConfigured(Boolean(res?.steadfastConfigured));
      setHasSearched(true);

      if (list.length > 0) {
        setSelectedOrderId((prev) =>
          prev && list.some((o) => o.orderId === prev) ? prev : list[0].orderId
        );
      } else {
        setSelectedOrderId('');
      }
    } catch (err: any) {
      setHasSearched(true);
      setOrders([]);
      setSelectedOrderId('');
      setErrorMsg(
        err?.message ||
          'এই নম্বর বা অর্ডার কোডে কোনো পার্সেল খুঁজে পাওয়া যায়নি। সঠিক তথ্য দিয়ে আবার চেষ্টা করুন।'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (cleanInitial) {
      setQueryInput(cleanInitial);
      performLookup(cleanInitial);
    } else if (customer?.phone) {
      setQueryInput(customer.phone);
      performLookup(customer.phone);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanInitial]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLookup(queryInput, false);
  };

  const activeOrder =
    orders.find((o) => o.orderId === selectedOrderId) || (orders.length > 0 ? orders[0] : null);

  const isCancelled =
    activeOrder &&
    ['cancelled', 'canceled', 'returned', 'refunded'].includes(
      String(activeOrder.status || '').toLowerCase()
    );
  const currentStepIdx = activeOrder ? getStepIndex(activeOrder.status) : 0;

  return (
    <div className="min-h-[60vh] bg-zinc-50 py-6 sm:py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Bar & Back Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setCurrentView('home')}
            className="inline-flex items-center gap-2 text-sm font-bold text-zinc-600 hover:text-zinc-900 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>শপে ফিরে যান</span>
          </button>

          <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full">
            <ShieldCheck className="w-4 h-4" />
            <span>Steadfast Courier Live API সংযুক্ত</span>
          </div>
        </div>

        {/* Hero Search Card */}
        <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm p-5 sm:p-7">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5">
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-zinc-900 flex items-center gap-2.5">
                <Truck className="w-6 h-6 text-emerald-600 shrink-0" />
                <span>লাইভ অর্ডার ও পার্সেল ট্র্যাকিং</span>
              </h1>
              <p className="text-xs sm:text-sm text-zinc-500 mt-1">
                আপনার অর্ডারে দেওয়া <strong className="text-zinc-800">মোবাইল নম্বর (01XXXXXXXXX)</strong> অথবা অর্ডার / কনসাইনমেন্ট নম্বর দিয়ে Steadfast কুরিয়ারের রিয়েল-টাইম অবস্থা দেখুন।
              </p>
            </div>

            {customer?.phone && (
              <button
                type="button"
                onClick={() => {
                  setQueryInput(customer.phone || '');
                  performLookup(customer.phone || '');
                }}
                className="btn-style1 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold hover:bg-emerald-100 cursor-pointer shrink-0"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>আমার নম্বর ({customer.phone})</span>
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Phone className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="আপনার মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX) বা অর্ডার নং"
                className="w-full pl-10 pr-4 py-3 bg-zinc-50 border border-zinc-300 rounded-xl text-sm font-bold text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:border-emerald-600 outline-none"
                aria-label="মোবাইল নম্বর বা অর্ডার নম্বর"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-style1 inline-flex items-center justify-center gap-2 px-6 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-black text-sm rounded-xl cursor-pointer shrink-0"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              <span>{loading ? 'খোঁজা হচ্ছে...' : 'পার্সেল ট্র্যাক করুন'}</span>
            </button>
          </form>

          {errorMsg && (
            <div className="mt-4 flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Empty Initial Guidance */}
        {!hasSearched && !loading && (
          <div className="bg-white border border-zinc-200 rounded-2xl p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <Package className="w-6 h-6" />
            </div>
            <h2 className="text-base sm:text-lg font-black text-zinc-900">
              ফোন নম্বর দিয়ে আপনার সব অর্ডার দেখুন
            </h2>
            <p className="text-xs sm:text-sm text-zinc-500 max-w-md mx-auto">
              অর্ডার করার সময় যে ১১ ডিজিটের মোবাইল নম্বরটি দিয়েছিলেন সেটি উপরে লিখে সার্চ করুন। আমরা সরাসরি Steadfast কুরিয়ার সার্ভার থেকে সর্বশেষ ডেলিভারি স্ট্যাটাস এনে দেখাব।
            </p>
          </div>
        )}

        {/* Multiple Orders Selector for Customer Phone */}
        {orders.length > 1 && (
          <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-zinc-900">
                {lastQuery} নম্বরে পাওয়া মোট {orders.length}টি অর্ডার
              </h2>
              <span className="text-xs font-bold text-zinc-500">যে কোনো অর্ডারে ক্লিক করুন</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {orders.map((ord) => {
                const isSelected = activeOrder?.orderId === ord.orderId;
                return (
                  <button
                    key={ord.orderId}
                    type="button"
                    onClick={() => setSelectedOrderId(ord.orderId)}
                    className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50 border-emerald-600 ring-1 ring-emerald-500'
                        : 'bg-zinc-50 border-zinc-200 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-black text-zinc-900 font-mono">
                        #{ord.orderNumber}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStatusBadgeClass(
                          ord.status
                        )}`}
                      >
                        {ord.courier.rawStatus || ord.orderStatus || ord.status}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-600 line-clamp-1">
                      {ord.items.length > 0
                        ? ord.items.map((it) => `${it.name} ×${it.quantity}`).join(', ')
                        : 'Steadfast Parcel'}
                    </div>
                    <div className="flex items-center justify-between mt-2 text-[11px] font-bold text-zinc-500">
                      <span>{formatDateBn(ord.createdAt)}</span>
                      {ord.total > 0 && <span className="text-zinc-900">৳{ord.total.toLocaleString()}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Parcel Live Details */}
        {activeOrder && (
          <div className="space-y-5">
            {/* Status + Progress Header Card */}
            <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm p-5 sm:p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-zinc-100">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      অর্ডার নম্বর
                    </span>
                    <span className="text-base sm:text-lg font-black text-zinc-900 font-mono">
                      #{activeOrder.orderNumber}
                    </span>
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${getStatusBadgeClass(
                        activeOrder.status
                      )}`}
                    >
                      {activeOrder.statusLabelBn}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500">
                    অর্ডারের সময়: {formatDateBn(activeOrder.createdAt)} • সর্বশেষ আপডেট: {formatDateBn(activeOrder.updatedAt)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => performLookup(lastQuery || queryInput, true)}
                  disabled={refreshing}
                  className="btn-style1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  <span>{refreshing ? 'সিঙ্ক হচ্ছে...' : 'Steadfast লাইভ রিফ্রেশ'}</span>
                </button>
              </div>

              {/* Step Milestone Bar */}
              {isCancelled ? (
                <div className="flex items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800">
                  <XCircle className="w-6 h-6 shrink-0" />
                  <div>
                    <p className="text-sm font-black">{activeOrder.statusLabelBn}</p>
                    <p className="text-xs text-red-700 mt-0.5">
                      বিস্তারিত জানতে নিচের কুরিয়ার টাইমলাইন দেখুন অথবা আমাদের সাপোর্টে যোগাযোগ করুন।
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-5 gap-2">
                  {STEPS.map((step, idx) => {
                    const done = idx <= currentStepIdx;
                    const isCurrent = idx === currentStepIdx;
                    return (
                      <div key={step.key} className="flex flex-col items-center text-center">
                        <div
                          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center border text-xs font-black transition-colors ${
                            done
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-zinc-100 text-zinc-400 border-zinc-200'
                          } ${isCurrent ? 'ring-4 ring-emerald-100' : ''}`}
                        >
                          {done ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                        </div>
                        <span
                          className={`text-[11px] font-bold mt-2 leading-tight ${
                            done ? 'text-zinc-900' : 'text-zinc-400'
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Live Steadfast API Status Strip */}
              <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <div className="text-[11px] font-bold text-zinc-400 uppercase">কুরিয়ার পার্টনার</div>
                  <div className="text-sm font-black text-zinc-900 mt-0.5">
                    {activeOrder.courier.providerName ||
                      (activeOrder.courier.dispatchedToSteadfast
                        ? 'Steadfast Courier'
                        : 'এখনো কুরিয়ারে পাঠানো হয়নি')}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold text-zinc-400 uppercase">
                    Steadfast কনসাইনমেন্ট আইডি
                  </div>
                  <div className="text-sm font-black text-zinc-900 font-mono mt-0.5">
                    {activeOrder.courier.consignmentId || 'এখনো তৈরি হয়নি'}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold text-zinc-400 uppercase">
                    Steadfast লাইভ স্ট্যাটাস
                  </div>
                  <div className="text-sm font-black text-emerald-700 mt-0.5 flex items-center gap-1.5">
                    <span>
                      {activeOrder.steadfastLive.rawStatus ||
                        activeOrder.courier.rawStatus ||
                        (activeOrder.courier.dispatchedToSteadfast
                          ? activeOrder.status
                          : 'Pending Dispatch')}
                    </span>
                    {activeOrder.steadfastLive.synced && (
                      <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                        LIVE
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col justify-center">
                  {isSafeSteadfastUrl(activeOrder.courier.portalUrl) ? (
                    <a
                      href={activeOrder.courier.portalUrl!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-zinc-300 hover:border-emerald-600 text-xs font-black text-zinc-800 hover:text-emerald-700 transition-colors"
                    >
                      <span>Steadfast পোর্টালে দেখুন</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <div className="text-xs text-zinc-500">
                      {activeOrder.steadfastLive.syncedAt
                        ? `সিঙ্ক: ${formatDateBn(activeOrder.steadfastLive.syncedAt)}`
                        : steadfastConfigured
                        ? 'কুরিয়ার হ্যান্ডওভারের অপেক্ষায়'
                        : 'Steadfast API কী সেট করা নেই'}
                    </div>
                  )}
                </div>
              </div>

              {activeOrder.courier.lastCheckpoint && (
                <div className="flex items-start gap-2.5 text-xs text-zinc-700 bg-emerald-50/70 border border-emerald-200 rounded-xl p-3">
                  <Truck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">সর্বশেষ কুরিয়ার চেকপয়েন্ট: </span>
                    <span>{activeOrder.courier.lastCheckpoint}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Two-Column Details: Address + Items & Real Timeline */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Customer, Address & Ordered Items */}
              <div className="lg:col-span-5 space-y-5">
                <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-black text-zinc-900 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-emerald-600" />
                    <span>ডেলিভারি তথ্য</span>
                  </h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-zinc-500">ক্রেতার নাম</span>
                      <span className="font-bold text-zinc-900 text-right">
                        {activeOrder.customerName}
                      </span>
                    </div>
                    {activeOrder.customerPhone && (
                      <div className="flex justify-between gap-2">
                        <span className="text-zinc-500">মোবাইল নম্বর</span>
                        <span className="font-bold text-zinc-900 font-mono">
                          {activeOrder.customerPhone}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between gap-3 pt-1 border-t border-zinc-100">
                      <span className="text-zinc-500 shrink-0">ঠিকানা</span>
                      <span className="font-medium text-zinc-800 text-right">
                        {activeOrder.deliveryAddress || '—'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 pt-1 border-t border-zinc-100">
                      <span className="text-zinc-500">পেমেন্ট পদ্ধতি</span>
                      <span className="font-bold text-zinc-900 uppercase">
                        {activeOrder.paymentMethod} ({activeOrder.paymentStatus})
                      </span>
                    </div>
                    {activeOrder.total > 0 && (
                      <div className="flex justify-between gap-2 pt-1 border-t border-zinc-100 text-sm">
                        <span className="font-bold text-zinc-700">মোট বিল</span>
                        <span className="font-black text-emerald-700">
                          ৳{activeOrder.total.toLocaleString()}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {activeOrder.items.length > 0 && (
                  <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
                    <h3 className="text-sm font-black text-zinc-900 flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4 text-emerald-600" />
                      <span>অর্ডারকৃত পণ্য ({activeOrder.items.length})</span>
                    </h3>
                    <div className="space-y-3">
                      {activeOrder.items.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-3 pb-3 border-b border-zinc-100 last:border-0 last:pb-0"
                        >
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.name}
                              className="w-12 h-12 rounded-lg object-cover border border-zinc-200 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center shrink-0">
                              <Package className="w-5 h-5 text-zinc-400" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-zinc-900 truncate">{item.name}</p>
                            <p className="text-[11px] text-zinc-500">
                              {item.variantName ? `${item.variantName} • ` : ''}পরিমাণ: {item.quantity}
                            </p>
                          </div>
                          {item.price > 0 && (
                            <span className="text-xs font-black text-zinc-900 shrink-0">
                              ৳{(item.price * item.quantity).toLocaleString()}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Real Steadfast & Order Timeline */}
              <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-zinc-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-emerald-600" />
                    <span>Steadfast ট্র্যাকিং টাইমলাইন</span>
                  </h3>
                  <span className="text-[11px] font-bold text-zinc-400">
                    রিয়েল অর্ডার এবং কুরিয়ার লগ
                  </span>
                </div>

                {activeOrder.timeline.length > 0 ? (
                  <div className="space-y-4">
                    {activeOrder.timeline.map((ev, idx) => (
                      <div key={idx} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-3 h-3 rounded-full mt-1 ${
                              idx === 0 ? 'bg-emerald-600' : 'bg-zinc-300'
                            }`}
                          />
                          {idx < activeOrder.timeline.length - 1 && (
                            <div className="w-0.5 flex-1 bg-zinc-200 mt-1" />
                          )}
                        </div>
                        <div className="pb-4 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs sm:text-sm font-bold text-zinc-900">
                              {ev.title || ev.status}
                            </p>
                            <span className="text-[11px] text-zinc-400 font-mono">
                              {formatDateBn(ev.timestamp)}
                            </span>
                          </div>
                          {ev.description && (
                            <p className="text-xs text-zinc-600 mt-1">{ev.description}</p>
                          )}
                          {ev.actor && (
                            <span className="inline-block mt-1.5 text-[10px] font-bold px-2 py-0.5 rounded bg-zinc-100 text-zinc-600">
                              {ev.actor}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-xs text-zinc-500 border border-dashed border-zinc-200 rounded-xl">
                    অর্ডারটি প্লেস করা হয়েছে। Steadfast কুরিয়ারে হ্যান্ডওভার হলে এখানে রিয়েল-টাইম আপডেট যুক্ত হবে।
                  </div>
                )}

                {activeOrder.webhookEvents.length > 0 && (
                  <div className="pt-4 border-t border-zinc-100 space-y-2.5">
                    <h4 className="text-xs font-black text-zinc-700 uppercase tracking-wider">
                      Steadfast ওয়েবহুক আপডেট
                    </h4>
                    <div className="space-y-2">
                      {activeOrder.webhookEvents.map((wh) => (
                        <div
                          key={wh.id}
                          className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5"
                        >
                          <div>
                            <span className="font-bold text-zinc-900">{wh.status}</span>
                            {wh.trackingMessage && (
                              <span className="text-zinc-600"> — {wh.trackingMessage}</span>
                            )}
                          </div>
                          <span className="text-[11px] text-zinc-400 font-mono shrink-0">
                            {formatDateBn(wh.updatedAt || wh.receivedAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SteadfastTrackingView;
