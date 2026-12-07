import React, { useState, useEffect, useMemo } from 'react';
import {
  User,
  Package,
  Heart,
  MapPin,
  Award,
  Truck,
  Trash2,
  ShoppingBag,
  Clock,
  RotateCcw,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Search,
  ChevronDown,
  History,
  X,
  MessageSquare,
  Edit2,
  Check,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Order, OrderItem, Product, ProductVariant } from '../types';

interface CustomerAccountViewProps {
  initialTab?: string;
  onNavigate: (view: string, param?: string) => void;
  onOpenAuthModal: () => void;
  onOpenCart?: () => void;
}

type OrderFilterKey = 'all' | 'ongoing' | 'delivered' | 'cancelled';

interface ReorderFeedback {
  type: 'success' | 'partial' | 'error';
  message: string;
  unavailableItems: string[];
}

const ONGOING_STATUSES = new Set([
  'pending',
  'confirmed',
  'processing',
  'packed',
  'shipped',
  'out_for_delivery',
  'out for delivery',
]);

const DELIVERED_STATUSES = new Set(['delivered', 'completed']);
const CLOSED_NEGATIVE_STATUSES = new Set(['cancelled', 'canceled', 'returned', 'refunded']);

function normalizeOrderStatus(order: Order): string {
  return String(order.status || order.orderStatus || 'confirmed')
    .trim()
    .toLowerCase();
}

function formatStatusLabel(rawStatus: string): string {
  return rawStatus
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function getOrderBucket(order: Order): 'ongoing' | 'delivered' | 'cancelled' {
  const s = normalizeOrderStatus(order);
  if (DELIVERED_STATUSES.has(s)) return 'delivered';
  if (CLOSED_NEGATIVE_STATUSES.has(s)) return 'cancelled';
  if (ONGOING_STATUSES.has(s)) return 'ongoing';
  return 'ongoing';
}

function getOrderTrackingRef(order: Order): string {
  return (
    order.courier?.trackingId ||
    order.courierTrackingCode ||
    order.trackingCode ||
    order.orderNumber ||
    order.id
  );
}

function getOrderItemName(item: OrderItem): string {
  return item.name || item.productName || 'Catalog Item';
}

function getOrderItemImage(item: OrderItem): string {
  return item.image || item.productImage || '';
}

function getCustomerOrderNote(order: Order): string {
  const fromField = String(order.customerNote || '').trim();
  if (fromField) return fromField;
  const fromShipping = String(order.shippingAddress?.notes || '').trim();
  if (fromShipping) return fromShipping;
  if (Array.isArray(order.internalNotes)) {
    const custEntry = order.internalNotes.find(
      (n) => n && (n.isCustomerNote || n.author === 'Customer') && n.text
    );
    if (custEntry?.text) return String(custEntry.text).trim();
  }
  return '';
}

function getStatusBadgeMeta(order: Order): {
  label: string;
  className: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  const raw = normalizeOrderStatus(order);
  const label = formatStatusLabel(raw);

  if (DELIVERED_STATUSES.has(raw)) {
    return {
      label,
      className: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
      Icon: CheckCircle2,
    };
  }
  if (CLOSED_NEGATIVE_STATUSES.has(raw)) {
    return {
      label,
      className: 'bg-red-50 text-red-700 border border-red-200',
      Icon: AlertCircle,
    };
  }
  if (raw === 'shipped' || raw === 'out_for_delivery' || raw === 'out for delivery') {
    return {
      label,
      className: 'bg-sky-50 text-sky-700 border border-sky-200',
      Icon: Truck,
    };
  }
  return {
    label,
    className: 'bg-amber-50 text-amber-700 border border-amber-200',
    Icon: Clock,
  };
}

export const CustomerAccountView: React.FC<CustomerAccountViewProps> = ({
  initialTab,
  onNavigate,
  onOpenAuthModal,
  onOpenCart,
}) => {
  const { customer, logoutCustomer } = useAuth();
  const { addToCart, addItemsToCart } = useCart();

  const [activeTab, setActiveTab] = useState<'orders' | 'wishlist' | 'addresses' | 'rewards'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [wishlistProducts, setWishlistProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  const [orderFilter, setOrderFilter] = useState<OrderFilterKey>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [reorderingOrderId, setReorderingOrderId] = useState<string | null>(null);
  const [reorderFeedbackByOrder, setReorderFeedbackByOrder] = useState<Record<string, ReorderFeedback>>({});
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [editingNoteOrderId, setEditingNoteOrderId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNoteOrderId, setSavingNoteOrderId] = useState<string | null>(null);
  const [noteFeedbackByOrder, setNoteFeedbackByOrder] = useState<
    Record<string, { type: 'success' | 'error'; message: string }>
  >({});

  useEffect(() => {
    if (initialTab) {
      const match = initialTab.match(/tab=([a-z]+)/);
      if (match && ['orders', 'wishlist', 'addresses', 'rewards'].includes(match[1])) {
        setActiveTab(match[1] as typeof activeTab);
      }
    }
  }, [initialTab]);

  const loadAccountData = async (phone: string, wishlistIds: string[]) => {
    setIsLoading(true);
    setOrdersError(null);
    try {
      const [orderRes, prodRes] = await Promise.all([
        api.getOrders(phone),
        api.getProducts({ status: 'active' }),
      ]);
      const sortedOrders = [...(orderRes.orders || [])].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      setOrders(sortedOrders);
      const wishlisted = (prodRes.products || []).filter((p) => wishlistIds.includes(p.id));
      setWishlistProducts(wishlisted);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to load your account history right now.';
      setOrdersError(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (customer?.phone) {
      loadAccountData(customer.phone, customer.wishlistProductIds || []);
    }
  }, [customer]);

  const filteredOrders = useMemo(() => {
    const query = orderSearch.trim().toLowerCase();
    return orders.filter((ord) => {
      const bucket = getOrderBucket(ord);
      if (orderFilter === 'ongoing' && bucket !== 'ongoing') return false;
      if (orderFilter === 'delivered' && bucket !== 'delivered') return false;
      if (orderFilter === 'cancelled' && bucket !== 'cancelled') return false;

      if (!query) return true;
      const trackingRef = getOrderTrackingRef(ord).toLowerCase();
      const orderNum = String(ord.orderNumber || ord.id || '').toLowerCase();
      const itemMatch = (ord.items || []).some((it) =>
        getOrderItemName(it).toLowerCase().includes(query)
      );
      return orderNum.includes(query) || trackingRef.includes(query) || itemMatch;
    });
  }, [orders, orderFilter, orderSearch]);

  const ongoingOrders = useMemo(
    () => filteredOrders.filter((ord) => getOrderBucket(ord) === 'ongoing'),
    [filteredOrders]
  );

  const pastOrders = useMemo(
    () => filteredOrders.filter((ord) => getOrderBucket(ord) !== 'ongoing'),
    [filteredOrders]
  );

  const counts = useMemo(() => {
    let ongoing = 0;
    let delivered = 0;
    let cancelled = 0;
    for (const ord of orders) {
      const bucket = getOrderBucket(ord);
      if (bucket === 'ongoing') ongoing += 1;
      else if (bucket === 'delivered') delivered += 1;
      else cancelled += 1;
    }
    return { all: orders.length, ongoing, delivered, cancelled };
  }, [orders]);

  if (!customer) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-400 mx-auto">
          <User className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-zinc-900">Sign in to your account</h2>
        <p className="text-xs text-zinc-500 leading-relaxed">
          View your ongoing deliveries, order history, saved addresses, and loyalty rewards.
        </p>
        <button
          onClick={onOpenAuthModal}
          className="bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs px-6 py-3 rounded-xl shadow-xs transition-colors cursor-pointer"
        >
          Sign In with Phone
        </button>
      </div>
    );
  }

  const handleRemoveFromWishlist = async (productId: string) => {
    await api.toggleWishlist(customer.phone, productId);
    setWishlistProducts((prev) => prev.filter((p) => p.id !== productId));
  };

  const toggleOrderDetails = (orderId: string) => {
    setExpandedOrderIds((prev) => ({ ...prev, [orderId]: !prev[orderId] }));
  };

  const dismissReorderFeedback = (orderId: string) => {
    setReorderFeedbackByOrder((prev) => {
      const next = { ...prev };
      delete next[orderId];
      return next;
    });
  };

  const openNoteEditor = (ord: Order) => {
    setEditingNoteOrderId(ord.id);
    setNoteDraft(getCustomerOrderNote(ord));
    setNoteFeedbackByOrder((prev) => {
      const next = { ...prev };
      delete next[ord.id];
      return next;
    });
  };

  const dismissNoteFeedback = (orderId: string) => {
    setNoteFeedbackByOrder((prev) => {
      const next = { ...prev };
      delete next[orderId];
      return next;
    });
  };

  const handleSaveOrderNote = async (e: React.FormEvent, ord: Order) => {
    e.preventDefault();
    const cleaned = noteDraft.trim();
    if (!cleaned) {
      setNoteFeedbackByOrder((prev) => ({
        ...prev,
        [ord.id]: { type: 'error', message: 'Please enter a delivery note before sending.' },
      }));
      return;
    }
    if (cleaned.length > 300) {
      setNoteFeedbackByOrder((prev) => ({
        ...prev,
        [ord.id]: { type: 'error', message: 'Delivery note must be 300 characters or fewer.' },
      }));
      return;
    }

    setSavingNoteOrderId(ord.id);
    try {
      const res = await api.addCustomerOrderNote(ord.orderNumber || ord.id, cleaned, {
        phone: customer.phone,
        name: customer.name,
      });
      if (res?.order) {
        setOrders((prev) => prev.map((item) => (item.id === ord.id ? res.order : item)));
      }
      setEditingNoteOrderId(null);
      setNoteDraft('');
      setNoteFeedbackByOrder((prev) => ({
        ...prev,
        [ord.id]: { type: 'success', message: 'Delivery note sent to admin order panel.' },
      }));
      try {
        localStorage.setItem('suzitmart_last_order_ts', String(Date.now()));
        window.dispatchEvent(new Event('suzitmart-customer-note-updated'));
        window.dispatchEvent(new Event('suzitmart-orders-updated'));
      } catch {
        // ignore storage errors
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to save your order note right now.';
      setNoteFeedbackByOrder((prev) => ({
        ...prev,
        [ord.id]: { type: 'error', message: msg },
      }));
    } finally {
      setSavingNoteOrderId(null);
    }
  };

  const handleReorder = async (order: Order) => {
    if (!order.items || order.items.length === 0) return;
    setReorderingOrderId(order.id);

    try {
      const catalogRes = await api.getProducts({ status: 'active' });
      const catalogById = new Map<string, Product>();
      for (const prod of catalogRes.products || []) {
        catalogById.set(prod.id, prod);
        if (prod.slug) catalogById.set(prod.slug, prod);
      }

      const entriesToAdd: Array<{ product: Product; variant?: ProductVariant; quantity: number }> = [];
      const unavailableItems: string[] = [];
      let totalUnitsAdded = 0;

      for (const item of order.items) {
        const itemLabel = getOrderItemName(item);
        let liveProduct = catalogById.get(item.productId);

        if (!liveProduct && item.productId) {
          try {
            const singleRes = await api.getProduct(item.productId);
            if (singleRes.product) liveProduct = singleRes.product;
          } catch {
            // Product no longer exists in catalog
          }
        }

        if (!liveProduct || liveProduct.status !== 'active') {
          unavailableItems.push(`${itemLabel} (unavailable)`);
          continue;
        }

        let matchedVariant: ProductVariant | undefined;
        if (item.variantId && Array.isArray(liveProduct.variants)) {
          matchedVariant = liveProduct.variants.find((v) => v.id === item.variantId);
          if (!matchedVariant || !matchedVariant.isAvailable || matchedVariant.stock <= 0) {
            unavailableItems.push(
              `${itemLabel}${item.variantName ? ` (${item.variantName})` : ''} (out of stock)`
            );
            continue;
          }
        }

        const availableStock = matchedVariant ? matchedVariant.stock : liveProduct.stock;
        if (availableStock <= 0) {
          unavailableItems.push(`${itemLabel} (out of stock)`);
          continue;
        }

        const requestedQty = Math.max(1, Number(item.quantity) || 1);
        const grantedQty = Math.min(requestedQty, availableStock);
        if (grantedQty < requestedQty) {
          unavailableItems.push(
            `${itemLabel} (added ${grantedQty} of ${requestedQty} due to remaining stock)`
          );
        }

        entriesToAdd.push({
          product: liveProduct,
          variant: matchedVariant,
          quantity: grantedQty,
        });
        totalUnitsAdded += grantedQty;
      }

      if (entriesToAdd.length > 0) {
        addItemsToCart(entriesToAdd);
        onOpenCart?.();
      }

      if (entriesToAdd.length === 0) {
        setReorderFeedbackByOrder((prev) => ({
          ...prev,
          [order.id]: {
            type: 'error',
            message: 'None of the items in this order are currently in stock.',
            unavailableItems,
          },
        }));
      } else if (unavailableItems.length > 0) {
        setReorderFeedbackByOrder((prev) => ({
          ...prev,
          [order.id]: {
            type: 'partial',
            message: `Added ${totalUnitsAdded} available item${totalUnitsAdded === 1 ? '' : 's'} to your bag. Some items could not be matched in full:`,
            unavailableItems,
          },
        }));
      } else {
        setReorderFeedbackByOrder((prev) => ({
          ...prev,
          [order.id]: {
            type: 'success',
            message: `Added ${totalUnitsAdded} item${totalUnitsAdded === 1 ? '' : 's'} from Order #${order.orderNumber || order.id} to your cart.`,
            unavailableItems: [],
          },
        }));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to verify product availability right now.';
      setReorderFeedbackByOrder((prev) => ({
        ...prev,
        [order.id]: {
          type: 'error',
          message: msg,
          unavailableItems: [],
        },
      }));
    } finally {
      setReorderingOrderId(null);
    }
  };

  const renderOrderCard = (ord: Order) => {
    const statusMeta = getStatusBadgeMeta(ord);
    const StatusIcon = statusMeta.Icon;
    const orderNumber = ord.orderNumber || ord.id;
    const trackingRef = getOrderTrackingRef(ord);
    const isExpanded = Boolean(expandedOrderIds[ord.id]);
    const isReordering = reorderingOrderId === ord.id;
    const feedback = reorderFeedbackByOrder[ord.id];
    const bucket = getOrderBucket(ord);
    const totalAmount = ord.total ?? ord.finalTotal ?? 0;
    const shippingAmount = ord.shippingFee ?? ord.shippingCharge ?? 0;
    const timelineEvents = ord.timeline || ord.trackingEvents || [];
    const totalQty = (ord.items || []).reduce((acc, it) => acc + (Number(it.quantity) || 1), 0);
    const existingCustomerNote = getCustomerOrderNote(ord);
    const isEditingNote = editingNoteOrderId === ord.id;
    const isSavingNote = savingNoteOrderId === ord.id;
    const noteFeedback = noteFeedbackByOrder[ord.id];

    return (
      <article
        key={ord.id}
        className="bg-white rounded-2xl border border-zinc-200 p-5 sm:p-6 space-y-4 transition-colors hover:border-zinc-300"
      >
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-100">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-sm font-bold text-zinc-900 tabular-nums">
                Order #{orderNumber}
              </h3>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 ${statusMeta.className}`}
              >
                <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{statusMeta.label}</span>
              </span>
            </div>
            <p className="text-xs text-zinc-500 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>Placed {new Date(ord.createdAt).toLocaleDateString()}</span>
              <span aria-hidden="true">·</span>
              <span>
                {totalQty} {totalQty === 1 ? 'item' : 'items'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="uppercase">{ord.paymentMethod}</span>
              <span
                className={
                  ord.paymentStatus === 'paid'
                    ? 'text-emerald-700 font-semibold'
                    : 'text-amber-700 font-semibold'
                }
              >
                ({ord.paymentStatus})
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => toggleOrderDetails(ord.id)}
              aria-expanded={isExpanded}
              className="min-h-[40px] px-3.5 py-2 border border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50 text-zinc-700 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{isExpanded ? 'Hide Details' : 'Details'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  isExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>

            {bucket !== 'cancelled' && (
              <button
                type="button"
                onClick={() => (isEditingNote ? setEditingNoteOrderId(null) : openNoteEditor(ord))}
                className="min-h-[40px] px-3.5 py-2 border border-zinc-200 hover:border-zinc-900 bg-white text-zinc-800 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span>{existingCustomerNote ? 'Edit Note' : 'Add Order Note'}</span>
              </button>
            )}

            {bucket !== 'cancelled' && (
              <a
                href={`/tracking/${encodeURIComponent(orderNumber)}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('tracking', orderNumber);
                }}
                className="min-h-[40px] px-3.5 py-2 border border-zinc-200 hover:border-zinc-900 bg-white text-zinc-900 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Truck className="w-3.5 h-3.5 shrink-0" />
                <span>Track Order</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => handleReorder(ord)}
              disabled={isReordering}
              className="min-h-[40px] px-4 py-2 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-60 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isReordering ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Checking Stock...</span>
                </>
              ) : (
                <>
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Reorder</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Inline Reorder Availability Feedback */}
        {feedback && (
          <div
            role="status"
            className={`rounded-xl px-4 py-3 text-xs flex items-start justify-between gap-3 border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : feedback.type === 'partial'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <div className="space-y-1">
              <p className="font-semibold">{feedback.message}</p>
              {feedback.unavailableItems.length > 0 && (
                <ul className="list-disc list-inside space-y-0.5 text-[11px] opacity-90">
                  {feedback.unavailableItems.map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissReorderFeedback(ord.id)}
              aria-label="Dismiss reorder notice"
              className="p-1 rounded-lg hover:bg-black/5 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Itemized Line Items */}
        <div className="divide-y divide-zinc-100">
          {(ord.items || []).map((item, idx) => {
            const imgKey = `${ord.id}-${idx}`;
            const imgSrc = getOrderItemImage(item);
            const itemName = getOrderItemName(item);
            const lineTotal = (Number(item.price) || 0) * (Number(item.quantity) || 1);
            const showFallback = !imgSrc || brokenImages[imgKey];

            return (
              <div key={imgKey} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  {showFallback ? (
                    <div className="w-12 h-12 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-400 shrink-0">
                      <Package className="w-5 h-5" />
                    </div>
                  ) : (
                    <img
                      src={imgSrc}
                      alt={itemName}
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenImages((prev) => ({ ...prev, [imgKey]: true }))}
                      className="w-12 h-12 rounded-lg object-cover bg-zinc-100 border border-zinc-200 shrink-0"
                    />
                  )}
                  <div className="min-w-0 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => onNavigate('product', item.productId)}
                      className="font-semibold text-zinc-900 hover:text-zinc-600 text-left line-clamp-1 cursor-pointer transition-colors"
                    >
                      {itemName}
                    </button>
                    <p className="text-[11px] text-zinc-500 tabular-nums flex flex-wrap items-center gap-x-1.5">
                      {item.variantName && (
                        <>
                          <span>{item.variantName}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      {item.sku && (
                        <>
                          <span className="font-mono">{item.sku}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>Qty {item.quantity}</span>
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <p className="font-bold text-zinc-900">৳{lineTotal.toLocaleString()}</p>
                  <p className="text-[11px] text-zinc-400">৳{Number(item.price || 0).toLocaleString()} each</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Expandable Receipt & Status Timeline */}
        {isExpanded && (
          <div className="pt-4 border-t border-zinc-100 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            <div className="space-y-2.5">
              <h4 className="font-bold text-zinc-900">Delivery & Receipt Summary</h4>
              <div className="space-y-1 text-zinc-600">
                <p>
                  <span className="text-zinc-400">Recipient:</span>{' '}
                  <span className="font-medium text-zinc-900">{ord.customerName}</span> ({ord.customerPhone})
                </p>
                {ord.shippingAddress && (
                  <p>
                    <span className="text-zinc-400">Address:</span>{' '}
                    {ord.shippingAddress.address}, {ord.shippingAddress.area}, {ord.shippingAddress.city}
                  </p>
                )}
                <p className="tabular-nums">
                  <span className="text-zinc-400">Tracking Ref:</span>{' '}
                  <span className="font-mono text-zinc-800">{trackingRef}</span>
                </p>
              </div>
              <div className="pt-2 border-t border-zinc-100 space-y-1 tabular-nums">
                <div className="flex justify-between text-zinc-500">
                  <span>Subtotal</span>
                  <span>৳{Number(ord.subtotal || 0).toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-zinc-500">
                  <span>Delivery Fee</span>
                  <span>৳{Number(shippingAmount).toLocaleString()}</span>
                </div>
                {(ord.discount || 0) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Promo Discount</span>
                    <span>-৳{Number(ord.discount).toLocaleString()}</span>
                  </div>
                )}
                {((ord.pointsDiscount ?? ord.rewardDiscount) || 0) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Points Redeemed</span>
                    <span>-৳{Number(ord.pointsDiscount ?? ord.rewardDiscount ?? 0).toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-zinc-900 pt-1 border-t border-zinc-100">
                  <span>Order Total</span>
                  <span>৳{Number(totalAmount).toLocaleString()}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <h4 className="font-bold text-zinc-900">Status Timeline</h4>
              {timelineEvents.length > 0 ? (
                <ol className="space-y-2.5">
                  {timelineEvents.map((ev, idx) => (
                    <li key={idx} className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="font-semibold text-zinc-900">{ev.title}</p>
                        {ev.description && <p className="text-[11px] text-zinc-500">{ev.description}</p>}
                      </div>
                      <span className="text-[11px] text-zinc-400 tabular-nums whitespace-nowrap shrink-0">
                        {new Date(ev.timestamp).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-zinc-500">
                  Current status: <strong className="text-zinc-800">{statusMeta.label}</strong>
                </p>
              )}
            </div>
          </div>
        )}

        {/* Customer Delivery Note Section */}
        {(existingCustomerNote || isEditingNote || noteFeedback) && (
          <div className="pt-3 border-t border-zinc-100 space-y-2.5">
            {noteFeedback && (
              <div
                role="status"
                className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-3 border ${
                  noteFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                <span className="font-semibold flex items-center gap-1.5">
                  {noteFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  {noteFeedback.message}
                </span>
                <button
                  type="button"
                  onClick={() => dismissNoteFeedback(ord.id)}
                  aria-label="Dismiss note status"
                  className="p-0.5 rounded hover:bg-black/5 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {isEditingNote ? (
              <form
                onSubmit={(e) => handleSaveOrderNote(e, ord)}
                className="bg-zinc-50 border border-zinc-200 rounded-xl p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`order-note-${ord.id}`}
                    className="text-xs font-bold text-zinc-900 flex items-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-zinc-700" />
                    <span>Delivery Instructions for Store &amp; Courier</span>
                  </label>
                  <span className="text-[11px] text-zinc-500 tabular-nums">
                    {noteDraft.length}/300
                  </span>
                </div>
                <textarea
                  id={`order-note-${ord.id}`}
                  rows={2}
                  maxLength={300}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="e.g. Call 15 mins before arrival, leave parcel with building security, or deliver after 5 PM..."
                  className="w-full px-3 py-2 bg-white border border-zinc-300 rounded-lg text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
                />
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingNoteOrderId(null)}
                    disabled={isSavingNote}
                    className="px-3 py-1.5 border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingNote || !noteDraft.trim()}
                    className="px-3.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {isSavingNote ? (
                      <>
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span>Sending...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Send Note</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : existingCustomerNote ? (
              <div className="bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs">
                <div className="flex items-start gap-2 min-w-0">
                  <MessageSquare className="w-3.5 h-3.5 text-zinc-600 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[11px] font-bold text-zinc-500 uppercase tracking-wide block">
                      Your Delivery Note
                    </span>
                    <p className="text-zinc-800 font-medium break-words">{existingCustomerNote}</p>
                  </div>
                </div>
                {bucket !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => openNoteEditor(ord)}
                    className="text-xs font-semibold text-zinc-700 hover:text-zinc-900 inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-zinc-200/60 cursor-pointer shrink-0 transition-colors"
                  >
                    <Edit2 className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                )}
              </div>
            ) : null}
          </div>
        )}

        {/* Footer Summary Bar */}
        <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 tabular-nums">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Courier:{' '}
              <strong className="text-zinc-800">
                {ord.courier?.name || ord.courierName || 'SuzitMart Express'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Tracking: <span className="font-mono text-zinc-700">{trackingRef}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>Shipping: ৳{Number(shippingAmount).toLocaleString()}</span>
          </div>
          <div className="text-sm font-black text-zinc-900">
            Total: ৳{Number(totalAmount).toLocaleString()}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Profile Header */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-zinc-900 text-white font-black text-2xl flex items-center justify-center shrink-0">
            {customer.name.charAt(0)}
          </div>
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-black text-zinc-900">{customer.name}</h1>
            <p className="text-xs text-zinc-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
              <span className="font-mono">{customer.phone}</span>
              <span aria-hidden="true">·</span>
              <span className="text-zinc-700 font-medium">{customer.email || 'Verified Phone User'}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                <Award className="w-3.5 h-3.5 text-amber-600" />
                {customer.tier} Tier ({customer.rewardPoints} pts)
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('gifts')}
            className="min-h-[40px] bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold px-4 py-2 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Claim Free Gifts
          </button>
          <button
            type="button"
            onClick={logoutCustomer}
            className="min-h-[40px] bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold px-4 py-2 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex overflow-x-auto border-b border-zinc-200 gap-6 sm:gap-8 text-sm font-bold">
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`pb-3.5 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'orders'
              ? 'text-zinc-900 border-b-2 border-zinc-900'
              : 'text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Order History ({orders.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('wishlist')}
          className={`pb-3.5 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'wishlist'
              ? 'text-zinc-900 border-b-2 border-zinc-900'
              : 'text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <Heart className="w-4 h-4" />
          <span>Wishlist ({wishlistProducts.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('addresses')}
          className={`pb-3.5 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'addresses'
              ? 'text-zinc-900 border-b-2 border-zinc-900'
              : 'text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>Delivery Addresses</span>
        </button>
      </div>

      {/* Tab 1: Ongoing Orders & Order History */}
      {activeTab === 'orders' && (
        <div className="space-y-6">
          {/* Controls Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-xl w-fit">
              {(
                [
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'ongoing', label: `Ongoing (${counts.ongoing})` },
                  { id: 'delivered', label: `Delivered (${counts.delivered})` },
                  { id: 'cancelled', label: `Cancelled (${counts.cancelled})` },
                ] as Array<{ id: OrderFilterKey; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOrderFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    orderFilter === tab.id
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search order # or item..."
                aria-label="Search order history"
                className="w-full pl-9 pr-8 py-2 bg-white border border-zinc-200 rounded-xl text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900"
              />
              {orderSearch && (
                <button
                  type="button"
                  onClick={() => setOrderSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {isLoading ? (
            <div className="bg-white rounded-2xl border border-zinc-200 p-12 text-center space-y-3">
              <RefreshCw className="w-6 h-6 text-zinc-400 animate-spin mx-auto" />
              <p className="text-xs font-medium text-zinc-500">Loading your order history...</p>
            </div>
          ) : ordersError ? (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center space-y-3">
              <AlertCircle className="w-7 h-7 text-red-600 mx-auto" />
              <div className="space-y-1">
                <h3 className="font-bold text-sm text-red-900">Could not load order history</h3>
                <p className="text-xs text-red-700">{ordersError}</p>
              </div>
              <button
                type="button"
                onClick={() => loadAccountData(customer.phone, customer.wishlistProductIds || [])}
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
              >
                Try Again
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-zinc-200 p-12 text-center space-y-3">
              <Package className="w-12 h-12 text-zinc-300 mx-auto" />
              <h3 className="font-bold text-base text-zinc-900">No orders placed yet</h3>
              <p className="text-xs text-zinc-500">
                Your active shipments, past purchases, and one-click reorder history will appear here.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('shop')}
                className="bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition-colors cursor-pointer"
              >
                Browse Shop
              </button>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-zinc-200 p-10 text-center space-y-3">
              <History className="w-10 h-10 text-zinc-300 mx-auto" />
              <h3 className="font-bold text-sm text-zinc-900">No matching orders found</h3>
              <p className="text-xs text-zinc-500">
                No purchases matched your current filter or search query.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOrderFilter('all');
                  setOrderSearch('');
                }}
                className="px-4 py-2 border border-zinc-200 hover:border-zinc-900 text-xs font-bold text-zinc-900 rounded-xl transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Section 1: Ongoing Orders */}
              {(orderFilter === 'all' || orderFilter === 'ongoing') && ongoingOrders.length > 0 && (
                <section aria-labelledby="ongoing-orders-heading" className="space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 id="ongoing-orders-heading" className="text-base font-bold text-zinc-900">
                      Ongoing Orders
                    </h2>
                    <span className="text-xs text-zinc-500 tabular-nums">
                      {ongoingOrders.length} active {ongoingOrders.length === 1 ? 'shipment' : 'shipments'}
                    </span>
                  </div>
                  <div className="space-y-4">{ongoingOrders.map(renderOrderCard)}</div>
                </section>
              )}

              {/* Section 2: Past Order History */}
              {orderFilter !== 'ongoing' && (
                <section aria-labelledby="order-history-heading" className="space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 id="order-history-heading" className="text-base font-bold text-zinc-900">
                      Order History
                    </h2>
                    <span className="text-xs text-zinc-500 tabular-nums">
                      {pastOrders.length} past {pastOrders.length === 1 ? 'purchase' : 'purchases'}
                    </span>
                  </div>

                  {pastOrders.length === 0 ? (
                    <div className="bg-zinc-50 rounded-2xl border border-zinc-200 p-8 text-center space-y-2">
                      <p className="text-sm font-semibold text-zinc-800">No completed or past orders yet</p>
                      <p className="text-xs text-zinc-500">
                        Once ongoing deliveries arrive or orders close, they move into your Order History for quick reordering.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">{pastOrders.map(renderOrderCard)}</div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Wishlist */}
      {activeTab === 'wishlist' && (
        <div>
          {wishlistProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-zinc-200 p-12 text-center space-y-3">
              <Heart className="w-12 h-12 text-zinc-300 mx-auto" />
              <h3 className="font-bold text-base text-zinc-800">Your wishlist is empty</h3>
              <p className="text-xs text-zinc-500">Click the heart icon on any product to save it here for later.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {wishlistProducts.map((p) => (
                <div
                  key={p.id}
                  className="bg-white rounded-2xl border border-zinc-200 p-4 flex flex-col justify-between group hover:shadow-md transition-all"
                >
                  <div>
                    <div
                      onClick={() => onNavigate('product', p.slug)}
                      className="aspect-square rounded-xl overflow-hidden bg-zinc-100 mb-3 cursor-pointer"
                    >
                      <img
                        src={p.images[0]}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <h4
                      onClick={() => onNavigate('product', p.slug)}
                      className="font-bold text-sm text-zinc-900 hover:text-zinc-600 cursor-pointer line-clamp-1"
                    >
                      {p.name}
                    </h4>
                    <p className="text-xs font-black text-zinc-900 mt-1 tabular-nums">
                      ৳{(p.salePrice ?? p.price).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-4 mt-2 border-t border-zinc-100">
                    <button
                      type="button"
                      onClick={() => {
                        addToCart(p);
                        onOpenCart?.();
                      }}
                      className="flex-1 bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Add to Bag</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveFromWishlist(p.id)}
                      className="p-2.5 rounded-xl border border-zinc-200 hover:bg-red-50 hover:text-red-600 text-zinc-400 transition-colors cursor-pointer"
                      title="Remove"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Saved Addresses */}
      {activeTab === 'addresses' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {customer.addresses && customer.addresses.length > 0 ? (
            customer.addresses.map((addr) => (
              <div key={addr.id} className="bg-white rounded-2xl border border-zinc-200 p-6 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold text-zinc-700">
                    {addr.isDefault ? 'Default Delivery Address' : 'Saved Address'}
                  </span>
                </div>
                <h4 className="font-bold text-sm text-zinc-900">{customer.name}</h4>
                <p className="text-xs text-zinc-600">{addr.street}</p>
                <p className="text-xs text-zinc-500">
                  {addr.area}, {addr.city} - {addr.postalCode}
                </p>
                <p className="text-xs text-zinc-500 font-medium tabular-nums">Phone: {customer.phone}</p>
              </div>
            ))
          ) : (
            <div className="bg-white rounded-2xl border border-zinc-200 p-8 text-center text-xs text-zinc-500 col-span-2">
              No saved addresses. Your address will be automatically remembered on your next order.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
