import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Filter,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  TrendingUp,
  Truck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api';

type RangeKey = 'today' | '7d' | '14d' | '30d' | '90d' | 'all' | 'custom';
type ZoneKey = 'all' | 'dhaka' | 'outside';
type PaymentKey = 'all' | 'cod' | 'bkash' | 'nagad' | 'card';
type StatusFocusKey = 'all' | 'success' | 'active' | 'cancelled';
type AreaSortKey = 'sales' | 'orders' | 'delivered' | 'deliveryRate' | 'cancelled' | 'cancelRate';
type AreaRiskFilter = 'all' | 'risk' | 'clean';

export interface AreaLocationDetail {
  location: string;
  city: string;
  orders: number;
  delivered: number;
  active: number;
  cancelled: number;
  returned: number;
  lostCount: number;
  revenue: number;
  deliveredRevenue: number;
  cancelledValue: number;
  successRatePct: number;
  cancelRatePct: number;
  lastOrderAt: string;
}

export interface AreaOrderMetric {
  area: string;
  zone: 'Inside Dhaka' | 'Outside Dhaka';
  totalOrders: number;
  deliveredOrders: number;
  activeOrders: number;
  pendingOrders: number;
  inProgressOrders: number;
  cancelledOrders: number;
  returnedOrders: number;
  lostCount: number;
  grossRevenue: number;
  deliveredRevenue: number;
  totalOrderValue: number;
  cancelledValue: number;
  avgOrderValue: number;
  cancelRatePct: number;
  deliveryRatePct: number;
  validFulfillmentRatePct: number;
  revenueSharePct: number;
  deliveredSharePct: number;
  codOrders: number;
  codDelivered: number;
  codCancelled: number;
  onlineOrders: number;
  onlineDelivered: number;
  onlineCancelled: number;
  topProduct: string;
  riskLevel: 'Healthy' | 'Watch' | 'High Cancel';
  locationsCount: number;
  locations: AreaLocationDetail[];
  cancelReasons: Array<{ reason: string; count: number }>;
}

export interface OrderRecordRow {
  id: string;
  orderNumber: string;
  createdAt: string;
  customerName: string;
  customerPhone: string;
  area: string;
  city: string;
  zone: 'Inside Dhaka' | 'Outside Dhaka';
  locationLabel: string;
  fullAddress: string;
  statusLabel: string;
  bucket: 'delivered' | 'cancelled' | 'returned' | 'pending' | 'active';
  paymentMethod: string;
  paymentKey: 'cod' | 'bkash' | 'nagad' | 'card';
  total: number;
  itemsCount: number;
  itemsSummary: string;
  courierName: string;
  trackingCode: string;
  reasonOrNote: string;
}

export interface OrderAnalyticsPayload {
  success: boolean;
  range: RangeKey;
  from: string;
  to: string;
  zoneFilter: string;
  areaFilter: string;
  paymentFilter: string;
  statusFocus: StatusFocusKey;
  searchQuery: string;
  lastUpdatedAt: string;
  summary: {
    totalOrders: number;
    validOrders: number;
    deliveredOrders: number;
    activeOrders: number;
    pendingOrders: number;
    inProgressOrders: number;
    cancelledOrders: number;
    returnedOrders: number;
    totalLostOrders: number;
    grossRevenue: number;
    deliveredRevenue: number;
    totalOrderValue: number;
    cancelledValue: number;
    avgOrderValue: number;
    cancelRatePct: number;
    deliverySuccessPct: number;
    validFulfillmentRatePct: number;
    uniqueCustomers: number;
    repeatCustomerOrders: number;
    abandonedCartsCount: number;
    abandonedValue: number;
    matchedOrdersCount: number;
  };
  availableAreas: Array<{
    area: string;
    zone: 'Inside Dhaka' | 'Outside Dhaka';
    totalOrders: number;
    deliveredOrders: number;
    lostCount: number;
  }>;
  topSalesArea: AreaOrderMetric | null;
  topOrdersArea: AreaOrderMetric | null;
  topSuccessArea: AreaOrderMetric | null;
  topCancelArea: AreaOrderMetric | null;
  zoneBreakdown: Array<{
    zone: 'Inside Dhaka' | 'Outside Dhaka';
    orders: number;
    delivered: number;
    cancelled: number;
    returned: number;
    active: number;
    lostCount: number;
    revenue: number;
    deliveredRevenue: number;
    cancelledValue: number;
    cancelRatePct: number;
    deliveryRatePct: number;
    revenueSharePct: number;
  }>;
  areaStats: AreaOrderMetric[];
  allAreaStatsCount: number;
  filteredOrders: OrderRecordRow[];
  dailySeries: Array<{
    date: string;
    label: string;
    orders: number;
    delivered: number;
    active: number;
    cancelled: number;
    revenue: number;
    deliveredRevenue: number;
    cancelledValue: number;
  }>;
  topProducts: Array<{
    productId: string;
    name: string;
    sku: string;
    categoryName: string;
    units: number;
    deliveredUnits: number;
    cancelledUnits: number;
    ordersCount: number;
    revenue: number;
    deliveredRevenue: number;
    topArea: string;
  }>;
  topCategories: Array<{
    categoryName: string;
    units: number;
    ordersCount: number;
    revenue: number;
    deliveredRevenue: number;
    cancelledUnits: number;
  }>;
  paymentBreakdown: Array<{
    method: string;
    orders: number;
    cancelled: number;
    delivered: number;
    active: number;
    revenue: number;
    deliveredRevenue: number;
    cancelledValue: number;
    cancelRatePct: number;
    deliveryRatePct: number;
    sharePct: number;
  }>;
  hourBuckets: Array<{
    id: string;
    label: string;
    orders: number;
    delivered: number;
    cancelled: number;
    revenue: number;
  }>;
  statusBreakdown: Array<{
    label: string;
    count: number;
    pct: number;
  }>;
  insights: Array<{
    type: 'positive' | 'warning' | 'info';
    title: string;
    detail: string;
  }>;
}

export interface OrderAnalysisViewProps {
  onNotify?: (message: string) => void;
  onOpenOrders?: () => void;
}

const fmtCurrency = (val: number) => `৳${Math.round(Number(val || 0)).toLocaleString()}`;

const fmtTime = (iso?: string) => {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const todayDhakaInput = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());

const daysAgoDhakaInput = (days: number) => {
  const now = new Date();
  now.setUTCDate(now.getUTCDate() - days);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(now);
};

export const OrderAnalysisView: React.FC<OrderAnalysisViewProps> = ({
  onNotify,
  onOpenOrders,
}) => {
  const [range, setRange] = useState<RangeKey>('all');
  const [customFrom, setCustomFrom] = useState<string>(() => daysAgoDhakaInput(30));
  const [customTo, setCustomTo] = useState<string>(() => todayDhakaInput());
  const [zoneFilter, setZoneFilter] = useState<ZoneKey>('all');
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<PaymentKey>('all');
  const [statusFocus, setStatusFocus] = useState<StatusFocusKey>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [areaSort, setAreaSort] = useState<AreaSortKey>('sales');
  const [riskFilter, setRiskFilter] = useState<AreaRiskFilter>('all');
  const [selectedAreaName, setSelectedAreaName] = useState<string | null>(null);
  const [selectedLocationFilter, setSelectedLocationFilter] = useState<string | null>(null);
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);
  const [autoSync, setAutoSync] = useState<boolean>(true);

  const [data, setData] = useState<OrderAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const isMountedRef = useRef(true);

  // Debounce live search query for crisp server-side filtering
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 260);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Keep sort aligned naturally when user switches between Success / Cancel / All modes
  const handleStatusFocusChange = (nextFocus: StatusFocusKey) => {
    setStatusFocus(nextFocus);
    setSelectedLocationFilter(null);
    if (nextFocus === 'success') setAreaSort('delivered');
    else if (nextFocus === 'cancelled') setAreaSort('cancelled');
    else if (nextFocus === 'all') setAreaSort('sales');
    else setAreaSort('orders');
  };

  const loadAnalytics = useCallback(
    async (silent = false) => {
      if (silent) {
        setSyncing(true);
      } else {
        setLoading(true);
      }
      setError('');
      try {
        const res = await api.getOrderAnalytics({
          range,
          from: range === 'custom' ? customFrom : undefined,
          to: range === 'custom' ? customTo : undefined,
          zone: zoneFilter,
          area: areaFilter,
          payment: paymentFilter,
          statusFocus,
          q: debouncedSearch,
        });
        if (!res?.success) {
          throw new Error(res?.error || 'Failed to load order analysis');
        }
        if (!isMountedRef.current) return;
        setData(res);
        setHoveredDayIndex(null);
      } catch (err: any) {
        if (!isMountedRef.current) return;
        setError(err?.message || 'Failed to load order analytics');
      } finally {
        if (!isMountedRef.current) return;
        setLoading(false);
        setSyncing(false);
      }
    },
    [
      range,
      customFrom,
      customTo,
      zoneFilter,
      areaFilter,
      paymentFilter,
      statusFocus,
      debouncedSearch,
    ]
  );

  useEffect(() => {
    isMountedRef.current = true;
    loadAnalytics(false);
    return () => {
      isMountedRef.current = false;
    };
  }, [loadAnalytics]);

  // Live order synchronization listeners (order created, order status changed, deleted, cross-tab storage, focus)
  useEffect(() => {
    const handleOrderChange = () => {
      loadAnalytics(true);
    };
    const handleStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === 'suzitmart_admin_orders_v1') {
        loadAnalytics(true);
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        loadAnalytics(true);
      }
    };
    window.addEventListener('suzitmart-orders-updated', handleOrderChange);
    window.addEventListener('suzitmart-order-created', handleOrderChange);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleOrderChange);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('suzitmart-orders-updated', handleOrderChange);
      window.removeEventListener('suzitmart-order-created', handleOrderChange);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleOrderChange);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadAnalytics]);

  // Optional 15s live polling when Auto-Sync is ON
  useEffect(() => {
    if (!autoSync) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadAnalytics(true);
      }
    }, 15000);
    return () => window.clearInterval(interval);
  }, [autoSync, loadAnalytics]);

  const resetAllFilters = () => {
    setRange('all');
    setZoneFilter('all');
    setAreaFilter('all');
    setPaymentFilter('all');
    setStatusFocus('all');
    setSearchInput('');
    setDebouncedSearch('');
    setRiskFilter('all');
    setSelectedAreaName(null);
    setSelectedLocationFilter(null);
    setAreaSort('sales');
  };

  const hasActiveFilters =
    range !== 'all' ||
    zoneFilter !== 'all' ||
    areaFilter !== 'all' ||
    paymentFilter !== 'all' ||
    statusFocus !== 'all' ||
    debouncedSearch !== '' ||
    riskFilter !== 'all';

  const filteredAreas = useMemo(() => {
    const list = data?.areaStats || [];
    const filtered = list.filter((row) => {
      if (riskFilter === 'risk' && row.lostCount === 0 && row.cancelRatePct < 15) return false;
      if (riskFilter === 'clean' && row.lostCount > 0) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (areaSort === 'orders') {
        return b.totalOrders - a.totalOrders || b.grossRevenue - a.grossRevenue;
      }
      if (areaSort === 'delivered') {
        return b.deliveredOrders - a.deliveredOrders || b.deliveredRevenue - a.deliveredRevenue;
      }
      if (areaSort === 'deliveryRate') {
        return b.deliveryRatePct - a.deliveryRatePct || b.deliveredOrders - a.deliveredOrders;
      }
      if (areaSort === 'cancelled') {
        return b.lostCount - a.lostCount || b.cancelRatePct - a.cancelRatePct;
      }
      if (areaSort === 'cancelRate') {
        return b.cancelRatePct - a.cancelRatePct || b.lostCount - a.lostCount;
      }
      return b.grossRevenue - a.grossRevenue || b.totalOrders - a.totalOrders;
    });
  }, [data, areaSort, riskFilter]);

  const selectedArea = useMemo(() => {
    if (areaFilter !== 'all') {
      const exact = (data?.areaStats || []).find(
        (a) => a.area.toLowerCase() === areaFilter.toLowerCase()
      );
      if (exact) return exact;
    }
    if (selectedAreaName) {
      const found = filteredAreas.find((a) => a.area === selectedAreaName);
      if (found) return found;
    }
    return filteredAreas[0] || null;
  }, [data, areaFilter, selectedAreaName, filteredAreas]);

  // Reset location sub-filter if selected area changes
  useEffect(() => {
    setSelectedLocationFilter(null);
  }, [selectedArea?.area, statusFocus]);

  // Orders shown in the Live Order Inspector (scoped by selected area if clicked or areaFilter set, plus optional clicked street location)
  const [inspectScopeMode, setInspectScopeMode] = useState<'selectedArea' | 'allMatched'>('selectedArea');

  const inspectedOrders = useMemo(() => {
    const list = data?.filteredOrders || [];
    return list.filter((ord) => {
      if (
        inspectScopeMode === 'selectedArea' &&
        selectedArea &&
        areaFilter === 'all' &&
        ord.area.toLowerCase() !== selectedArea.area.toLowerCase()
      ) {
        return false;
      }
      if (
        selectedLocationFilter &&
        ord.locationLabel.toLowerCase() !== selectedLocationFilter.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [data, inspectScopeMode, selectedArea, areaFilter, selectedLocationFilter]);

  const inspectedLocations = useMemo(() => {
    if (!selectedArea) return [];
    const locs = selectedArea.locations || [];
    if (statusFocus === 'success') {
      return [...locs].sort(
        (a, b) => b.delivered - a.delivered || b.deliveredRevenue - a.deliveredRevenue
      );
    }
    if (statusFocus === 'cancelled') {
      return [...locs].sort(
        (a, b) => b.lostCount - a.lostCount || b.cancelledValue - a.cancelledValue
      );
    }
    return locs;
  }, [selectedArea, statusFocus]);

  const handleExportAreasCsv = () => {
    if (!filteredAreas.length) {
      onNotify?.('এক্সপোর্ট করার মতো কোনো এরিয়া ডেটা নেই');
      return;
    }
    const headers = [
      'Rank',
      'Area',
      'Zone',
      'Locations Count',
      'Total Orders',
      'Delivered (Success)',
      'Success Rate (%)',
      'In Progress',
      'Cancelled',
      'Returned',
      'Cancel Rate (%)',
      'Net Sales (BDT)',
      'Delivered Revenue (BDT)',
      'Cancelled Value (BDT)',
      'Avg Order Value (BDT)',
      'COD Orders',
      'COD Delivered',
      'COD Cancelled',
      'Online Orders',
      'Online Delivered',
      'Online Cancelled',
      'Top Selling Product',
    ];
    const rows = filteredAreas.map((r, idx) => [
      idx + 1,
      `"${r.area.replace(/"/g, '""')}"`,
      `"${r.zone}"`,
      r.locationsCount,
      r.totalOrders,
      r.deliveredOrders,
      r.deliveryRatePct,
      r.inProgressOrders,
      r.cancelledOrders,
      r.returnedOrders,
      r.cancelRatePct,
      r.grossRevenue,
      r.deliveredRevenue,
      r.cancelledValue,
      r.avgOrderValue,
      r.codOrders,
      r.codDelivered,
      r.codCancelled,
      r.onlineOrders,
      r.onlineDelivered,
      r.onlineCancelled,
      `"${r.topProduct.replace(/"/g, '""')}"`,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `suzitmart-area-analysis-${statusFocus}-${range}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify?.(`✓ Area Analysis CSV exported (${filteredAreas.length} areas)`);
  };

  const handleExportOrdersCsv = () => {
    if (!inspectedOrders.length) {
      onNotify?.('এক্সপোর্ট করার মতো কোনো অর্ডার ডেটা নেই');
      return;
    }
    const headers = [
      'Order Number',
      'Date',
      'Status',
      'Customer Name',
      'Phone',
      'Zone',
      'Area',
      'City',
      'Full Address',
      'Payment',
      'Total (BDT)',
      'Items',
      'Courier',
      'Tracking',
      'Note / Reason',
    ];
    const rows = inspectedOrders.map((o) => [
      `"${o.orderNumber}"`,
      `"${fmtTime(o.createdAt)}"`,
      `"${o.statusLabel}"`,
      `"${o.customerName.replace(/"/g, '""')}"`,
      `"${o.customerPhone}"`,
      `"${o.zone}"`,
      `"${o.area.replace(/"/g, '""')}"`,
      `"${o.city.replace(/"/g, '""')}"`,
      `"${o.fullAddress.replace(/"/g, '""')}"`,
      `"${o.paymentMethod}"`,
      o.total,
      `"${o.itemsSummary.replace(/"/g, '""')}"`,
      `"${o.courierName.replace(/"/g, '""')}"`,
      `"${o.trackingCode.replace(/"/g, '""')}"`,
      `"${o.reasonOrNote.replace(/"/g, '""')}"`,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `suzitmart-orders-${statusFocus}-${areaFilter}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify?.(`✓ Order Details CSV exported (${inspectedOrders.length} orders)`);
  };

  const chartSeries = useMemo(() => {
    const raw = data?.dailySeries || [];
    if (raw.length <= 21) return raw;
    return raw.slice(-21);
  }, [data]);

  const maxOrdersInChart = useMemo(() => {
    return Math.max(...chartSeries.map((d) => d.orders), 1);
  }, [chartSeries]);

  const maxAreaMetric = useMemo(() => {
    if (!filteredAreas.length) return 1;
    if (statusFocus === 'cancelled') {
      return Math.max(...filteredAreas.map((a) => a.lostCount), 1);
    }
    if (statusFocus === 'success') {
      return Math.max(...filteredAreas.map((a) => a.deliveredOrders), 1);
    }
    return Math.max(...filteredAreas.map((a) => a.grossRevenue), 1);
  }, [filteredAreas, statusFocus]);

  const summary = data?.summary;

  return (
    <div className="space-y-6 text-zinc-900">
      {/* Top Bar: Title + Live Sync Status + Primary Actions */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-4">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-zinc-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>Order Analysis — Dynamic Area Sales, Success &amp; Cancellation Intelligence</span>
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500">
            <span>
              অর্ডার, লোকেশন, Order Success এবং ক্যান্সেল/রিটার্ন ডেটা প্রতিটি অর্ডার পরিবর্তনের সাথে সাথে অটোমেটিক আপডেট হয়।
            </span>
            {data?.lastUpdatedAt && (
              <span className="font-mono tabular-nums text-zinc-600 font-semibold">
                Synced: {fmtTime(data.lastUpdatedAt)}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAutoSync((prev) => !prev)}
            className={`px-3 py-2 border rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              autoSync
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
            }`}
            title="Toggle automatic live refresh every 15 seconds and on order updates"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Auto-Sync: {autoSync ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportAreasCsv}
            className="px-3 py-2 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-xl text-xs font-bold text-zinc-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Areas CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportOrdersCsv}
            className="px-3 py-2 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-xl text-xs font-bold text-zinc-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Orders CSV</span>
          </button>

          <button
            type="button"
            onClick={() => loadAnalytics(false)}
            disabled={loading || syncing}
            className="px-3 py-2 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading || syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Analysis Mode Tabs (All / Order Success / Active / Cancellation) + Dynamic Filter Toolbar */}
      <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Symmetrical Status Focus Mode Tabs */}
          <div
            className="inline-flex flex-wrap items-center bg-zinc-100 p-1 rounded-xl border border-zinc-200 gap-1"
            role="tablist"
            aria-label="Order Analysis Focus Mode"
          >
            {(
              [
                {
                  id: 'all',
                  label: 'All Area Analytics',
                  count: summary?.totalOrders ?? null,
                  activeClass: 'bg-white text-zinc-900 shadow-xs',
                },
                {
                  id: 'success',
                  label: 'Order Success (Delivered)',
                  count: summary?.deliveredOrders ?? null,
                  activeClass: 'bg-emerald-600 text-white shadow-xs',
                },
                {
                  id: 'active',
                  label: 'In-Progress / Active',
                  count: summary?.inProgressOrders ?? null,
                  activeClass: 'bg-zinc-900 text-white shadow-xs',
                },
                {
                  id: 'cancelled',
                  label: 'Cancelled & Returned',
                  count: summary?.totalLostOrders ?? null,
                  activeClass: 'bg-rose-600 text-white shadow-xs',
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={statusFocus === tab.id}
                onClick={() => handleStatusFocusChange(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                  statusFocus === tab.id
                    ? tab.activeClass
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-white/60'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      statusFocus === tab.id ? 'opacity-90' : 'text-zinc-500'
                    }`}
                  >
                    ({tab.count})
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Timeframe Selector */}
          <div className="inline-flex flex-wrap items-center bg-zinc-100 p-1 rounded-xl border border-zinc-200 gap-0.5">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: '7d', label: '7D' },
                { id: '14d', label: '14D' },
                { id: '30d', label: '30D' },
                { id: '90d', label: '90D' },
                { id: 'all', label: 'All Time' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setRange(item.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                  range === item.id
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Multi-Filter Row: Search, Specific Area, Zone, Payment, Custom Date Range */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-zinc-100">
          <div className="relative flex-1 min-w-[210px]">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search area, street location, customer, phone, order #..."
              className="w-full pl-8 pr-8 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-medium text-zinc-900 focus:bg-white focus:border-emerald-600 outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={areaFilter}
            onChange={(e) => {
              setAreaFilter(e.target.value);
              setSelectedAreaName(e.target.value === 'all' ? null : e.target.value);
            }}
            className="px-3 py-2 bg-white border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 outline-none cursor-pointer"
            aria-label="Filter by Specific Area"
          >
            <option value="all">
              All Areas ({data?.availableAreas?.length ?? 0})
            </option>
            {(data?.availableAreas || []).map((a) => (
              <option key={a.area} value={a.area}>
                {a.area} ({a.totalOrders} · {a.deliveredOrders}✓ · {a.lostCount}✕)
              </option>
            ))}
          </select>

          <select
            value={zoneFilter}
            onChange={(e) => {
              setZoneFilter(e.target.value as ZoneKey);
              setAreaFilter('all');
            }}
            className="px-3 py-2 bg-white border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 outline-none cursor-pointer"
            aria-label="Filter by Zone"
          >
            <option value="all">All Zones</option>
            <option value="dhaka">Inside Dhaka</option>
            <option value="outside">Outside Dhaka</option>
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value as PaymentKey)}
            className="px-3 py-2 bg-white border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 outline-none cursor-pointer"
            aria-label="Filter by Payment Method"
          >
            <option value="all">All Payments</option>
            <option value="cod">Cash on Delivery</option>
            <option value="bkash">bKash</option>
            <option value="nagad">Nagad</option>
            <option value="card">Card / Online</option>
          </select>

          {range === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs">
              <Calendar className="w-3.5 h-3.5 text-zinc-400" />
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-zinc-200 rounded-xl text-xs font-mono text-zinc-800 outline-none"
                aria-label="From Date"
              />
              <span className="text-zinc-400">–</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-zinc-200 rounded-xl text-xs font-mono text-zinc-800 outline-none"
                aria-label="To Date"
              />
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="px-2.5 py-2 border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 rounded-xl text-xs font-bold text-zinc-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-3 text-xs text-rose-800">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadAnalytics(false)}
            className="px-3 py-1.5 bg-white border border-rose-200 rounded-lg font-bold text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((k) => (
            <div
              key={k}
              className="h-28 bg-zinc-100 border border-zinc-200 rounded-xl animate-pulse"
            />
          ))}
        </div>
      ) : !summary || summary.totalOrders === 0 ? (
        <div className="p-10 bg-white border border-zinc-200 rounded-xl text-center space-y-3">
          <ShoppingBag className="w-10 h-10 text-zinc-400 mx-auto" />
          <h3 className="text-base font-bold text-zinc-900">নির্বাচিত ফিল্টারে কোনো অর্ডার পাওয়া যায়নি</h3>
          <p className="text-xs text-zinc-500 max-w-md mx-auto">
            All Time বা অন্য এলাকা / জোন / পেমেন্ট ফিল্টার সিলেক্ট করে এলাকাভিত্তিক অর্ডার, Order Success এবং ক্যান্সেল অ্যানালাইসিস দেখতে পারবেন।
          </p>
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={resetAllFilters}
              className="px-4 py-2 bg-zinc-900 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              Reset Filters (All Orders)
            </button>
            {onOpenOrders && (
              <button
                type="button"
                onClick={onOpenOrders}
                className="px-4 py-2 border border-zinc-300 bg-white text-zinc-800 rounded-xl text-xs font-bold cursor-pointer"
              >
                Open Orders
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* 4-Column Mode-Adaptive Executive KPI Strip */}
          {statusFocus === 'success' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-500 font-semibold">
                  <span>Delivered Revenue (সফল সেল)</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-2xl font-extrabold text-emerald-700 font-mono tabular-nums">
                  {fmtCurrency(summary.deliveredRevenue)}
                </div>
                <div className="text-xs text-zinc-600 tabular-nums">
                  {summary.deliveredOrders} delivered · {fmtCurrency(summary.grossRevenue)} net active+delivered
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-500 font-semibold">
                  <span>Top Order Success Area</span>
                  <MapPin className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-xl font-extrabold text-zinc-900 truncate">
                  {data.topSuccessArea ? data.topSuccessArea.area : '—'}
                </div>
                <div className="text-xs text-emerald-700 font-semibold tabular-nums">
                  {data.topSuccessArea
                    ? `${data.topSuccessArea.deliveredOrders} delivered (${data.topSuccessArea.deliveryRatePct}% rate) · ${fmtCurrency(data.topSuccessArea.deliveredRevenue)}`
                    : `No delivered orders yet (${summary.inProgressOrders} in progress)`}
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-500 font-semibold">
                  <span>Order Success Rate</span>
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-zinc-900 font-mono tabular-nums">
                    {summary.deliverySuccessPct}%
                  </span>
                  <span className="text-xs font-semibold text-zinc-500 tabular-nums">
                    ({summary.deliveredOrders} / {summary.totalOrders})
                  </span>
                </div>
                <div className="text-xs text-zinc-600 tabular-nums">
                  Non-cancelled retention: <strong>{summary.validFulfillmentRatePct}%</strong>
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-500 font-semibold">
                  <span>In-Progress Pipeline</span>
                  <Truck className="w-4 h-4 text-zinc-700" />
                </div>
                <div className="text-2xl font-extrabold text-zinc-900 font-mono tabular-nums">
                  {summary.inProgressOrders}
                </div>
                <div className="text-xs text-zinc-600 tabular-nums">
                  Pending: {summary.pendingOrders} · Active/Transit: {summary.activeOrders}
                </div>
              </div>
            </div>
          ) : statusFocus === 'cancelled' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-500 font-semibold">
                  <span>Cancelled &amp; Returned Orders</span>
                  <XCircle className="w-4 h-4 text-rose-600" />
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-rose-600 font-mono tabular-nums">
                    {summary.totalLostOrders}
                  </span>
                  <span className="text-xs font-bold text-rose-700 font-mono tabular-nums">
                    ({summary.cancelRatePct}% of {summary.totalOrders})
                  </span>
                </div>
                <div className="text-xs text-zinc-600 tabular-nums">
                  Cancelled: {summary.cancelledOrders} · Returned: {summary.returnedOrders}
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-500 font-semibold">
                  <span>Top Cancelled Area (সর্বোচ্চ ক্যান্সেল)</span>
                  <MapPin className="w-4 h-4 text-rose-600" />
                </div>
                <div className="text-xl font-extrabold text-zinc-900 truncate">
                  {data.topCancelArea ? data.topCancelArea.area : 'None (0%)'}
                </div>
                <div className="text-xs text-rose-700 font-semibold tabular-nums">
                  {data.topCancelArea
                    ? `${data.topCancelArea.lostCount} lost (${data.topCancelArea.cancelRatePct}%) · ${fmtCurrency(data.topCancelArea.cancelledValue)}`
                    : 'No area cancellations in selection'}
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-500 font-semibold">
                  <span>Lost Revenue Impact (ক্ষতি ৳)</span>
                  <ArrowDownRight className="w-4 h-4 text-rose-600" />
                </div>
                <div className="text-2xl font-extrabold text-rose-600 font-mono tabular-nums">
                  {fmtCurrency(summary.cancelledValue)}
                </div>
                <div className="text-xs text-zinc-600 tabular-nums">
                  Out of {fmtCurrency(summary.totalOrderValue)} gross placed value
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-500 font-semibold">
                  <span>Affected Areas &amp; Incomplete Carts</span>
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                </div>
                <div className="text-2xl font-extrabold text-zinc-900 font-mono tabular-nums">
                  {data.areaStats.length}
                </div>
                <div className="text-xs text-zinc-600 tabular-nums">
                  Areas with cancellations · {summary.abandonedCartsCount} incomplete carts
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-500 font-semibold">
                  <span>Net Sales &amp; Total Orders</span>
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-2xl font-extrabold text-zinc-900 font-mono tabular-nums">
                  {fmtCurrency(summary.grossRevenue)}
                </div>
                <div className="flex items-center gap-2 text-xs text-zinc-600 tabular-nums">
                  <span>{summary.totalOrders} total orders</span>
                  <span aria-hidden="true">·</span>
                  <span>Avg {fmtCurrency(summary.avgOrderValue)}</span>
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-500 font-semibold">
                  <span>Top Selling Area (সর্বোচ্চ সেল)</span>
                  <MapPin className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-xl font-extrabold text-zinc-900 truncate">
                  {data.topSalesArea ? data.topSalesArea.area : '—'}
                </div>
                <div className="flex items-center gap-2 text-xs text-emerald-700 font-semibold tabular-nums">
                  {data.topSalesArea ? (
                    <>
                      <span>{fmtCurrency(data.topSalesArea.grossRevenue)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {data.topSalesArea.totalOrders} orders ({data.topSalesArea.revenueSharePct}%)
                      </span>
                    </>
                  ) : (
                    <span>No area data</span>
                  )}
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-500 font-semibold">
                  <span>Order Success (Delivered)</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-emerald-700 font-mono tabular-nums">
                    {summary.deliveredOrders}
                  </span>
                  <span className="text-xs font-bold text-emerald-700 font-mono tabular-nums">
                    ({summary.deliverySuccessPct}% success)
                  </span>
                </div>
                <div className="text-xs text-zinc-600 tabular-nums">
                  Delivered: <strong>{fmtCurrency(summary.deliveredRevenue)}</strong> · Active:{' '}
                  {summary.inProgressOrders}
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-500 font-semibold">
                  <span>Cancelled &amp; Returned</span>
                  <XCircle className="w-4 h-4 text-rose-600" />
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-rose-600 font-mono tabular-nums">
                    {summary.totalLostOrders}
                  </span>
                  <span className="text-xs font-bold text-rose-700 font-mono tabular-nums">
                    ({summary.cancelRatePct}% rate)
                  </span>
                </div>
                <div className="text-xs text-zinc-600 tabular-nums">
                  Lost value: <strong className="text-zinc-900">{fmtCurrency(summary.cancelledValue)}</strong>
                  {data.topCancelArea ? ` · Top: ${data.topCancelArea.area}` : ''}
                </div>
              </div>
            </div>
          )}

          {/* Contextual Intelligence Strip */}
          {data.insights.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {data.insights.map((ins, i) => (
                <div
                  key={i}
                  className="bg-white border border-zinc-200 rounded-xl p-4 flex items-start gap-3"
                >
                  {ins.type === 'positive' ? (
                    <ArrowUpRight className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : ins.type === 'warning' ? (
                    <ArrowDownRight className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  ) : (
                    <CreditCard className="w-5 h-5 text-zinc-700 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-zinc-900">{ins.title}</div>
                    <p className="text-xs text-zinc-600 mt-1 leading-relaxed">{ins.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Zone Split + Payment Success vs Cancel Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    Delivery Zone Success &amp; Cancel Comparison
                  </h3>
                  <p className="text-xs text-zinc-500">
                    ঢাকার ভেতরে vs ঢাকার বাইরে — মোট অর্ডার, Order Success (%) ও ক্যান্সেল হার
                  </p>
                </div>
                <MapPin className="w-4 h-4 text-zinc-400" />
              </div>

              <div className="space-y-4">
                {data.zoneBreakdown.map((z) => (
                  <div key={z.zone} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="font-bold text-zinc-900">
                        {z.zone === 'Inside Dhaka'
                          ? 'Inside Dhaka (ঢাকার ভেতরে)'
                          : 'Outside Dhaka (ঢাকার বাইরে)'}
                      </div>
                      <div className="flex items-center gap-3 font-mono tabular-nums">
                        <span className="text-zinc-700">{z.orders} orders</span>
                        <span className="text-emerald-700 font-semibold">
                          {z.delivered} success ({z.deliveryRatePct}%)
                        </span>
                        <span className="text-rose-600">
                          {z.lostCount} cancel ({z.cancelRatePct}%)
                        </span>
                      </div>
                    </div>
                    <div className="h-2.5 w-full bg-zinc-100 rounded-full overflow-hidden flex">
                      <div
                        className={z.zone === 'Inside Dhaka' ? 'bg-emerald-600' : 'bg-zinc-900'}
                        style={{ width: `${Math.max(z.orders > 0 ? 6 : 0, z.revenueSharePct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-500 tabular-nums">
                      <span>
                        Net Sales: <strong className="text-zinc-900">{fmtCurrency(z.revenue)}</strong> ({z.revenueSharePct}%)
                      </span>
                      <span>
                        Delivered: {fmtCurrency(z.deliveredRevenue)} · Lost: {fmtCurrency(z.cancelledValue)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    Payment Method Success vs Cancellation Rate
                  </h3>
                  <p className="text-xs text-zinc-500">
                    COD বনাম bKash / Nagad / Card — প্রতিটি মাধ্যমে সফল ডেলিভারি ও ক্যান্সেল হার
                  </p>
                </div>
                <CreditCard className="w-4 h-4 text-zinc-400" />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 text-zinc-500 text-left">
                      <th className="py-2 font-semibold">Method</th>
                      <th className="py-2 font-semibold text-right">Orders</th>
                      <th className="py-2 font-semibold text-right">Success</th>
                      <th className="py-2 font-semibold text-right">Cancelled</th>
                      <th className="py-2 font-semibold text-right">Net Sales</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {data.paymentBreakdown.map((pm) => (
                      <tr key={pm.method} className="hover:bg-zinc-50">
                        <td className="py-2.5 font-semibold text-zinc-900">{pm.method}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-zinc-700">
                          {pm.orders}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                          {pm.delivered} ({pm.deliveryRatePct}%)
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-rose-600 font-semibold">
                          {pm.cancelled} ({pm.cancelRatePct}%)
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-bold text-zinc-900">
                          {fmtCurrency(pm.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Core Section 1: Area-Wise Ranking Table */}
          <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900">
                  {statusFocus === 'success'
                    ? 'Area-Wise Order Success & Delivery Ranking'
                    : statusFocus === 'cancelled'
                    ? 'Area-Wise Cancellation & Return Ranking'
                    : statusFocus === 'active'
                    ? 'Area-Wise In-Progress / Active Orders Ranking'
                    : 'Area-Wise Orders, Locations, Success & Cancellation Breakdown'}
                </h3>
                <p className="text-xs text-zinc-500">
                  যেকোনো এলাকায় ক্লিক করলে ওই এলাকার সম্পূর্ণ লোকেশন ডিটেইলস, ক্যান্সেল কারণ ও প্রতিটি অর্ডার নিচে দেখা যাবে।
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex flex-wrap items-center bg-zinc-100 p-1 rounded-xl border border-zinc-200">
                  {(
                    [
                      { id: 'sales', label: 'Top Sales' },
                      { id: 'orders', label: 'Most Orders' },
                      { id: 'delivered', label: 'Most Success' },
                      { id: 'deliveryRate', label: 'Success %' },
                      { id: 'cancelled', label: 'Most Cancel' },
                      { id: 'cancelRate', label: 'Cancel %' },
                    ] as const
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setAreaSort(s.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
                        areaSort === s.id
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <select
                  value={riskFilter}
                  onChange={(e) => setRiskFilter(e.target.value as AreaRiskFilter)}
                  className="px-2.5 py-1.5 bg-white border border-zinc-200 rounded-xl text-xs font-bold text-zinc-700 outline-none cursor-pointer"
                  aria-label="Filter areas by cancellation risk"
                >
                  <option value="all">All ({data.areaStats.length})</option>
                  <option value="risk">With Cancellations</option>
                  <option value="clean">0% Cancel Areas</option>
                </select>
              </div>
            </div>

            {filteredAreas.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-xs font-semibold text-zinc-700">
                  {statusFocus === 'success'
                    ? `এই ফিল্টারে এখনো কোনো Delivered (Order Success) অর্ডার পাওয়া যায়নি (${summary.inProgressOrders}টি অর্ডার প্রসেসিং/ডেলিভারি পথে আছে)।`
                    : statusFocus === 'cancelled'
                    ? 'এই ফিল্টারে কোনো ক্যান্সেল বা রিটার্ন অর্ডার পাওয়া যায়নি (0% Cancel Rate)।'
                    : 'নির্বাচিত ফিল্টারে কোনো এলাকার ডেটা পাওয়া যায়নি।'}
                </p>
                {statusFocus !== 'all' && (
                  <button
                    type="button"
                    onClick={() => handleStatusFocusChange('all')}
                    className="px-3 py-1.5 bg-zinc-900 text-white rounded-lg text-xs font-bold cursor-pointer"
                  >
                    View All Area Analytics
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 text-zinc-500 text-left">
                      <th className="py-2.5 pr-3 font-semibold"># &amp; Area</th>
                      <th className="py-2.5 px-2 font-semibold">Zone</th>
                      <th className="py-2.5 px-2 font-semibold text-right">Locations</th>
                      <th className="py-2.5 px-2 font-semibold text-right">Orders</th>
                      <th className="py-2.5 px-2 font-semibold text-right">Success (Deliv.)</th>
                      <th className="py-2.5 px-2 font-semibold text-right">Success %</th>
                      <th className="py-2.5 px-2 font-semibold text-right">Cancel / Ret.</th>
                      <th className="py-2.5 px-2 font-semibold text-right">Cancel %</th>
                      <th className="py-2.5 px-2 font-semibold text-right">
                        {statusFocus === 'success'
                          ? 'Success ৳'
                          : statusFocus === 'cancelled'
                          ? 'Lost ৳'
                          : 'Net Sales'}
                      </th>
                      <th className="py-2.5 pl-3 font-semibold">Top Product &amp; Volume</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {filteredAreas.map((row, idx) => {
                      const metricVal =
                        statusFocus === 'cancelled'
                          ? row.lostCount
                          : statusFocus === 'success'
                          ? row.deliveredOrders
                          : row.grossRevenue;
                      const barPct = Math.max(
                        metricVal > 0 ? 6 : 0,
                        Math.round((metricVal / maxAreaMetric) * 100)
                      );
                      const isSelected = selectedArea?.area === row.area;
                      return (
                        <tr
                          key={row.area}
                          onClick={() => {
                            setSelectedAreaName(row.area);
                            setInspectScopeMode('selectedArea');
                          }}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-emerald-50/60' : 'hover:bg-zinc-50'
                          }`}
                        >
                          <td className="py-3 pr-3 font-bold text-zinc-900 whitespace-nowrap">
                            <span className="text-zinc-400 font-mono mr-2 tabular-nums">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span>{row.area}</span>
                          </td>
                          <td className="py-3 px-2 text-zinc-600 whitespace-nowrap">{row.zone}</td>
                          <td className="py-3 px-2 text-right font-mono tabular-nums text-zinc-700">
                            {row.locationsCount}
                          </td>
                          <td className="py-3 px-2 text-right font-mono tabular-nums font-bold text-zinc-900">
                            {row.totalOrders}
                          </td>
                          <td className="py-3 px-2 text-right font-mono tabular-nums font-bold text-emerald-700">
                            {row.deliveredOrders}
                          </td>
                          <td className="py-3 px-2 text-right font-mono tabular-nums font-semibold text-emerald-700">
                            {row.deliveryRatePct}%
                          </td>
                          <td className="py-3 px-2 text-right font-mono tabular-nums font-bold text-rose-600">
                            {row.lostCount}
                          </td>
                          <td className="py-3 px-2 text-right font-mono tabular-nums">
                            <span
                              className={
                                row.cancelRatePct >= 30
                                  ? 'text-rose-600 font-bold'
                                  : row.cancelRatePct >= 15
                                  ? 'text-amber-700 font-bold'
                                  : 'text-emerald-700 font-semibold'
                              }
                            >
                              {row.cancelRatePct}%
                            </span>
                          </td>
                          <td className="py-3 px-2 text-right font-mono tabular-nums font-bold whitespace-nowrap">
                            {statusFocus === 'success' ? (
                              <span className="text-emerald-700">
                                {fmtCurrency(row.deliveredRevenue)}
                              </span>
                            ) : statusFocus === 'cancelled' ? (
                              <span className="text-rose-600">
                                {fmtCurrency(row.cancelledValue)}
                              </span>
                            ) : (
                              <span className="text-zinc-900">
                                {fmtCurrency(row.grossRevenue)}
                              </span>
                            )}
                          </td>
                          <td className="py-3 pl-3 min-w-[200px]">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-zinc-700 font-medium truncate max-w-[145px]">
                                {row.topProduct}
                              </span>
                              <span className="text-[11px] text-zinc-500 font-mono tabular-nums shrink-0">
                                {statusFocus === 'success'
                                  ? `${row.deliveredSharePct}%`
                                  : statusFocus === 'cancelled'
                                  ? `${row.cancelRatePct}%`
                                  : `${row.revenueSharePct}%`}
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-zinc-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  statusFocus === 'cancelled' ? 'bg-rose-500' : 'bg-emerald-600'
                                }`}
                                style={{ width: `${barPct}%` }}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Core Section 2: Complete Area Location Details, Cancel Reasons & Order Records Inspector */}
          <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4">
              <div>
                <h3 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-emerald-600" />
                  <span>
                    {selectedArea
                      ? `${selectedArea.area} (${selectedArea.zone}) — Exact Locations, Success & Cancel Details`
                      : 'Filtered Location Details & Order Records'}
                  </span>
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  এলাকার প্রতিটি স্ট্রিট/লোকেশন অনুযায়ী ডেলিভারি ও ক্যান্সেল হিসাব এবং নিচে ম্যাচিং অর্ডারের সম্পূর্ণ ঠিকানা ও নোট।
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedArea && areaFilter === 'all' && (
                  <button
                    type="button"
                    onClick={() => setAreaFilter(selectedArea.area)}
                    className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Filter className="w-3.5 h-3.5" />
                    <span>Lock Filter to {selectedArea.area}</span>
                  </button>
                )}
                {areaFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setAreaFilter('all')}
                    className="px-3 py-1.5 bg-zinc-900 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Unlock Area ({areaFilter})</span>
                  </button>
                )}
                {onOpenOrders && (
                  <button
                    type="button"
                    onClick={onOpenOrders}
                    className="px-3 py-1.5 border border-zinc-200 bg-white hover:bg-zinc-50 rounded-lg text-xs font-bold text-emerald-700 cursor-pointer whitespace-nowrap"
                  >
                    Manage Orders →
                  </button>
                )}
              </div>
            </div>

            {selectedArea && (
              <>
                {/* Selected Area Quick Summary Strip (Flat 1px Dividers) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
                  <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg">
                    <div className="text-zinc-500 font-semibold">Total Orders</div>
                    <div className="text-base font-extrabold font-mono tabular-nums text-zinc-900 mt-0.5">
                      {selectedArea.totalOrders}
                    </div>
                  </div>
                  <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg">
                    <div className="text-zinc-500 font-semibold">Order Success</div>
                    <div className="text-base font-extrabold font-mono tabular-nums text-emerald-700 mt-0.5">
                      {selectedArea.deliveredOrders} ({selectedArea.deliveryRatePct}%)
                    </div>
                  </div>
                  <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg">
                    <div className="text-zinc-500 font-semibold">Cancel / Return</div>
                    <div className="text-base font-extrabold font-mono tabular-nums text-rose-600 mt-0.5">
                      {selectedArea.lostCount} ({selectedArea.cancelRatePct}%)
                    </div>
                  </div>
                  <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg">
                    <div className="text-zinc-500 font-semibold">COD (Deliv / Cancel)</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-zinc-900 mt-1">
                      {selectedArea.codOrders} ({selectedArea.codDelivered}✓ / {selectedArea.codCancelled}✕)
                    </div>
                  </div>
                  <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg">
                    <div className="text-zinc-500 font-semibold">Online (Deliv / Cancel)</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-zinc-900 mt-1">
                      {selectedArea.onlineOrders} ({selectedArea.onlineDelivered}✓ / {selectedArea.onlineCancelled}✕)
                    </div>
                  </div>
                  <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg">
                    <div className="text-zinc-500 font-semibold">Delivered vs Lost ৳</div>
                    <div className="text-sm font-bold font-mono tabular-nums mt-1">
                      <span className="text-emerald-700">{fmtCurrency(selectedArea.deliveredRevenue)}</span>
                      <span className="text-zinc-400"> / </span>
                      <span className="text-rose-600">{fmtCurrency(selectedArea.cancelledValue)}</span>
                    </div>
                  </div>
                </div>

                {/* Sub-Locations Breakdown Table */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-zinc-900 uppercase tracking-wide">
                      Street / Sub-Location Breakdown in {selectedArea.area} ({inspectedLocations.length})
                    </h4>
                    {selectedLocationFilter && (
                      <button
                        type="button"
                        onClick={() => setSelectedLocationFilter(null)}
                        className="text-xs font-bold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                      >
                        Clear Location Filter ({selectedLocationFilter}) ✕
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto border border-zinc-200 rounded-xl">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-500 text-left">
                          <th className="py-2.5 px-3 font-semibold">Location / Street Address</th>
                          <th className="py-2.5 px-2 font-semibold">City</th>
                          <th className="py-2.5 px-2 font-semibold text-right">Orders</th>
                          <th className="py-2.5 px-2 font-semibold text-right">Success (Deliv.)</th>
                          <th className="py-2.5 px-2 font-semibold text-right">In-Progress</th>
                          <th className="py-2.5 px-2 font-semibold text-right">Cancel / Return</th>
                          <th className="py-2.5 px-2 font-semibold text-right">Success Rate</th>
                          <th className="py-2.5 px-2 font-semibold text-right">Cancel Rate</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Net / Lost ৳</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {inspectedLocations.map((loc) => {
                          const isLocSelected =
                            selectedLocationFilter?.toLowerCase() === loc.location.toLowerCase();
                          return (
                            <tr
                              key={loc.location}
                              onClick={() =>
                                setSelectedLocationFilter((prev) =>
                                  prev?.toLowerCase() === loc.location.toLowerCase()
                                    ? null
                                    : loc.location
                                )
                              }
                              className={`cursor-pointer transition-colors ${
                                isLocSelected ? 'bg-emerald-50/70' : 'hover:bg-zinc-50'
                              }`}
                            >
                              <td className="py-2.5 px-3 font-semibold text-zinc-900">
                                {loc.location}
                              </td>
                              <td className="py-2.5 px-2 text-zinc-600 whitespace-nowrap">
                                {loc.city}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-zinc-900">
                                {loc.orders}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-emerald-700">
                                {loc.delivered}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-zinc-700">
                                {loc.active}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-rose-600">
                                {loc.lostCount}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-700">
                                {loc.successRatePct}%
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-rose-600">
                                {loc.cancelRatePct}%
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                <span className="font-bold text-zinc-900">
                                  {fmtCurrency(loc.revenue)}
                                </span>
                                {loc.cancelledValue > 0 && (
                                  <span className="text-rose-600 ml-1.5">
                                    (-{fmtCurrency(loc.cancelledValue)})
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Area Cancellation Reasons (when cancellations exist) */}
                {selectedArea.cancelReasons.length > 0 && (
                  <div className="p-3.5 bg-rose-50/60 border border-rose-200 rounded-xl space-y-2">
                    <div className="text-xs font-bold text-rose-900">
                      Recorded Cancellation / Return Notes in {selectedArea.area}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selectedArea.cancelReasons.map((cr) => (
                        <div
                          key={cr.reason}
                          className="px-2.5 py-1 bg-white border border-rose-200 rounded-lg text-xs text-rose-900 font-medium"
                        >
                          <span>{cr.reason}</span>
                          <span className="ml-1.5 font-mono font-bold text-rose-600 tabular-nums">
                            ({cr.count})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Individual Order Records List (Full Address, Phone, Status, Payment, Reason/Note) */}
            <div className="space-y-2.5 pt-2 border-t border-zinc-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-zinc-900 uppercase tracking-wide">
                    Live Order Records ({inspectedOrders.length})
                  </h4>
                  <p className="text-[11px] text-zinc-500">
                    {statusFocus === 'success'
                      ? 'শুধুমাত্র Order Success (Delivered) অর্ডারসমূহ দেখাচ্ছে'
                      : statusFocus === 'cancelled'
                      ? 'শুধুমাত্র Cancelled ও Returned অর্ডারসমূহ দেখাচ্ছে'
                      : statusFocus === 'active'
                      ? 'শুধুমাত্র In-Progress / Pending / Shipped অর্ডারসমূহ দেখাচ্ছে'
                      : 'নির্বাচিত এলাকার সব অর্ডারের লোকেশন, পেমেন্ট ও বর্তমান স্ট্যাটাস'}
                  </p>
                </div>

                {areaFilter === 'all' && selectedArea && (
                  <div className="inline-flex items-center bg-zinc-100 p-1 rounded-lg border border-zinc-200 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setInspectScopeMode('selectedArea')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer ${
                        inspectScopeMode === 'selectedArea'
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'text-zinc-600'
                      }`}
                    >
                      {selectedArea.area} Only
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInspectScopeMode('allMatched');
                        setSelectedLocationFilter(null);
                      }}
                      className={`px-2.5 py-1 rounded-md cursor-pointer ${
                        inspectScopeMode === 'allMatched'
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'text-zinc-600'
                      }`}
                    >
                      All Areas ({data.filteredOrders.length})
                    </button>
                  </div>
                )}
              </div>

              {inspectedOrders.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-200 rounded-xl">
                  নির্বাচিত এলাকা বা লোকেশনে এই স্ট্যাটাসের ({statusFocus}) কোনো অর্ডার এখনো নেই।
                </div>
              ) : (
                <div className="overflow-x-auto border border-zinc-200 rounded-xl">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-500 text-left">
                        <th className="py-2.5 px-3 font-semibold">Order &amp; Date</th>
                        <th className="py-2.5 px-2 font-semibold">Customer &amp; Phone</th>
                        <th className="py-2.5 px-2 font-semibold">Area &amp; Full Location</th>
                        <th className="py-2.5 px-2 font-semibold">Items &amp; Payment</th>
                        <th className="py-2.5 px-2 font-semibold">Status &amp; Note</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {inspectedOrders.slice(0, 60).map((ord) => (
                        <tr key={ord.id || ord.orderNumber} className="hover:bg-zinc-50 align-top">
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-mono font-bold text-zinc-900">{ord.orderNumber}</div>
                            <div className="text-[11px] text-zinc-500 font-mono tabular-nums">
                              {fmtTime(ord.createdAt)}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap">
                            <div className="font-semibold text-zinc-900">{ord.customerName}</div>
                            <div className="text-[11px] text-zinc-500 font-mono tabular-nums inline-flex items-center gap-1">
                              <Phone className="w-3 h-3" />
                              <span>{ord.customerPhone || '—'}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 min-w-[200px] max-w-[260px]">
                            <div className="font-semibold text-zinc-900">
                              {ord.area} · <span className="text-zinc-500 font-normal">{ord.zone}</span>
                            </div>
                            <div className="text-[11px] text-zinc-600 break-words">
                              {ord.fullAddress}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 min-w-[170px] max-w-[230px]">
                            <div className="text-zinc-800 font-medium line-clamp-2">
                              {ord.itemsSummary || `${ord.itemsCount} item(s)`}
                            </div>
                            <div className="text-[11px] text-zinc-500">
                              {ord.paymentMethod}
                              {ord.trackingCode && ord.trackingCode !== '—'
                                ? ` · ${ord.trackingCode}`
                                : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 min-w-[160px] max-w-[240px]">
                            <div
                              className={`font-bold ${
                                ord.bucket === 'delivered'
                                  ? 'text-emerald-700'
                                  : ord.bucket === 'cancelled' || ord.bucket === 'returned'
                                  ? 'text-rose-600'
                                  : 'text-zinc-900'
                              }`}
                            >
                              {ord.statusLabel}
                            </div>
                            {ord.reasonOrNote && (
                              <div className="text-[11px] text-zinc-500 break-words mt-0.5">
                                {ord.reasonOrNote}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap">
                            <span
                              className={
                                ord.bucket === 'cancelled' || ord.bucket === 'returned'
                                  ? 'text-rose-600 line-through'
                                  : 'text-zinc-900'
                              }
                            >
                              {fmtCurrency(ord.total)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Daily Trend & Peak Windows */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    Daily Orders, Delivered &amp; Cancelled Trend
                  </h3>
                  <p className="text-xs text-zinc-500">
                    প্রতিদিনের ডেলিভার্ড (গাঢ় সবুজ), প্রসেসিং (হালকা সবুজ) ও ক্যান্সেল অর্ডার (লাল) চিত্র
                  </p>
                </div>
                <div className="flex items-center gap-4 text-[11px] font-semibold text-zinc-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                    Success / Active
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
                    Cancelled / Returned
                  </span>
                </div>
              </div>

              {chartSeries.length === 0 ? (
                <div className="h-44 flex items-center justify-center text-xs text-zinc-400">
                  No daily trend points in selected range
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="h-44 flex items-end gap-1.5 pt-4 border-b border-zinc-200">
                    {chartSeries.map((day, i) => {
                      const valid = Math.max(0, day.orders - day.cancelled);
                      const validPct = Math.round((valid / maxOrdersInChart) * 100);
                      const cancelPct = Math.round((day.cancelled / maxOrdersInChart) * 100);
                      const isHovered = hoveredDayIndex === i;
                      return (
                        <div
                          key={day.date}
                          onMouseEnter={() => setHoveredDayIndex(i)}
                          onMouseLeave={() => setHoveredDayIndex(null)}
                          className="flex-1 h-full flex flex-col justify-end items-center cursor-pointer"
                          title={`${day.label}: ${day.orders} orders (${day.delivered} delivered, ${day.cancelled} cancelled) · ${fmtCurrency(day.revenue)}`}
                        >
                          <div
                            className={`w-full max-w-[26px] flex flex-col justify-end rounded-t transition-opacity ${
                              isHovered ? 'opacity-100' : 'opacity-90'
                            }`}
                            style={{ height: '100%' }}
                          >
                            {day.cancelled > 0 && (
                              <div
                                className="w-full bg-rose-500 rounded-t-xs"
                                style={{ height: `${Math.max(6, cancelPct)}%` }}
                              />
                            )}
                            {valid > 0 && (
                              <div
                                className={`w-full bg-emerald-600 ${
                                  day.cancelled === 0 ? 'rounded-t-xs' : ''
                                }`}
                                style={{ height: `${Math.max(6, validPct)}%` }}
                              />
                            )}
                            {day.orders === 0 && (
                              <div className="w-full bg-zinc-200" style={{ height: '2px' }} />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-500 font-mono tabular-nums">
                    <span>{chartSeries[0]?.label}</span>
                    <span>
                      {hoveredDayIndex !== null && chartSeries[hoveredDayIndex]
                        ? `${chartSeries[hoveredDayIndex].label}: ${chartSeries[hoveredDayIndex].orders} orders · ${chartSeries[hoveredDayIndex].delivered} delivered · ${chartSeries[hoveredDayIndex].cancelled} cancel · ${fmtCurrency(chartSeries[hoveredDayIndex].revenue)}`
                        : 'Hover bars for daily breakdown'}
                    </span>
                    <span>{chartSeries[chartSeries.length - 1]?.label}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-4 bg-white border border-zinc-200 rounded-xl p-5 space-y-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-zinc-900">Peak Order Windows</h3>
                  <Clock className="w-4 h-4 text-zinc-400" />
                </div>
                <div className="space-y-2.5">
                  {data.hourBuckets.map((hb) => {
                    const pct =
                      summary.totalOrders > 0
                        ? Math.round((hb.orders / summary.totalOrders) * 100)
                        : 0;
                    return (
                      <div key={hb.id} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between tabular-nums">
                          <span className="font-semibold text-zinc-700">{hb.label}</span>
                          <span className="font-mono text-zinc-900 font-bold">
                            {hb.orders} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-zinc-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-zinc-900 rounded-full"
                            style={{ width: `${Math.max(hb.orders > 0 ? 5 : 0, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-200 space-y-2.5">
                <h4 className="text-xs font-bold text-zinc-900">Order Pipeline Status</h4>
                <div className="space-y-1.5 text-xs">
                  {data.statusBreakdown.map((st) => (
                    <div
                      key={st.label}
                      className="flex items-center justify-between text-zinc-600 tabular-nums"
                    >
                      <span>{st.label}</span>
                      <span className="font-mono font-bold text-zinc-900">
                        {st.count} ({st.pct}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Top Products & Category Demand */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    Top Products &amp; Best Performing Areas
                  </h3>
                  <p className="text-xs text-zinc-500">
                    নির্বাচিত ফিল্টারে সবচেয়ে বেশি বিক্রি বা ক্যান্সেল হওয়া প্রোডাক্ট ও সেরা এলাকা
                  </p>
                </div>
                <Package className="w-4 h-4 text-zinc-400" />
              </div>

              {data.topProducts.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  No product items in this status filter.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-zinc-200 text-zinc-500 text-left">
                        <th className="py-2 pr-3 font-semibold">Product</th>
                        <th className="py-2 px-2 font-semibold">Category</th>
                        <th className="py-2 px-2 font-semibold text-right">Units Sold</th>
                        <th className="py-2 px-2 font-semibold text-right">Cancelled</th>
                        <th className="py-2 px-2 font-semibold text-right">Revenue</th>
                        <th className="py-2 pl-3 font-semibold">Best Area</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {data.topProducts.map((prod) => (
                        <tr key={prod.productId} className="hover:bg-zinc-50">
                          <td className="py-2.5 pr-3">
                            <div className="font-bold text-zinc-900 line-clamp-1">{prod.name}</div>
                            <div className="text-[11px] text-zinc-400 font-mono">{prod.sku}</div>
                          </td>
                          <td className="py-2.5 px-2 text-zinc-600">{prod.categoryName}</td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-zinc-900">
                            {prod.units}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-rose-600">
                            {prod.cancelledUnits}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-emerald-700">
                            {fmtCurrency(prod.revenue)}
                          </td>
                          <td className="py-2.5 pl-3 font-semibold text-zinc-800 whitespace-nowrap">
                            {prod.topArea}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="lg:col-span-4 bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">Category Demand</h3>
                  <p className="text-xs text-zinc-500">ক্যাটাগরি অনুযায়ী সেল ও ক্যান্সেল</p>
                </div>
                <Users className="w-4 h-4 text-zinc-400" />
              </div>

              {data.topCategories.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">No category demand yet.</p>
              ) : (
                <div className="space-y-3">
                  {data.topCategories.map((cat) => {
                    const share =
                      summary.grossRevenue > 0
                        ? Math.min(100, Math.round((cat.revenue / summary.grossRevenue) * 100))
                        : 0;
                    return (
                      <div key={cat.categoryName} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-zinc-900 truncate max-w-[150px]">
                            {cat.categoryName}
                          </span>
                          <span className="font-mono tabular-nums font-bold text-zinc-900">
                            {fmtCurrency(cat.revenue)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-zinc-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 rounded-full"
                            style={{ width: `${Math.max(cat.revenue > 0 ? 5 : 0, share)}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-zinc-500 tabular-nums">
                          <span>{cat.units} units sold</span>
                          <span>{cat.cancelledUnits} cancelled</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="pt-4 border-t border-zinc-200 flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 text-zinc-600">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Pending Incomplete Carts</span>
                </div>
                <span className="font-mono tabular-nums font-bold text-zinc-900">
                  {summary.abandonedCartsCount} ({fmtCurrency(summary.abandonedValue)})
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default OrderAnalysisView;
