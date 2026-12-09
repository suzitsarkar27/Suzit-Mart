import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  Package,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { api } from '../services/api';

export interface CheckoutCartItem {
  productId: string;
  variantId?: string;
  productName: string;
  variantName?: string;
  price: number;
  quantity: number;
  productImage?: string;
  sku?: string;
  name?: string;
}

export interface CheckoutViewProps {
  items: CheckoutCartItem[];
  customer: any;
  onOrderSuccess: (order: any, customer?: any) => void;
  setCurrentView: (view: string) => void;
}

interface DhakaAreaOption {
  id: string;
  name: string;
  charge?: number;
  estimatedDelivery?: string;
}

interface ShippingSettingsPayload {
  dhakaCharge?: number;
  outsideDhakaCharge?: number;
  freeShippingThreshold?: number;
  dhakaAreas?: DhakaAreaOption[];
}

export const CheckoutView: React.FC<CheckoutViewProps> = ({
  items,
  customer,
  onOrderSuccess,
  setCurrentView,
}) => {
  const firstAddr = customer?.addresses?.[0];
  const [customerName, setCustomerName] = useState<string>(customer?.name || '');
  const [customerPhone, setCustomerPhone] = useState<string>(customer?.phone || '');
  const [address, setAddress] = useState<string>(firstAddr?.address || firstAddr?.street || '');
  const [isDhaka, setIsDhaka] = useState<boolean>(
    typeof firstAddr?.isDhaka === 'boolean' ? firstAddr.isDhaka : true
  );
  const [dhakaArea, setDhakaArea] = useState<string>(
    firstAddr?.area ? String(firstAddr.area).toLowerCase() : 'dhanmondi'
  );

  // Delivery note hidden by default; revealed only when customer clicks the text toggle
  const [showDeliveryNote, setShowDeliveryNote] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>('');

  // Optional promo code toggle to keep mobile UI uncluttered
  const [showCouponBox, setShowCouponBox] = useState<boolean>(false);
  const [couponInput, setCouponInput] = useState<string>('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string>('');

  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'bkash' | 'nagad' | 'card'>('cod');
  const [transactionId, setTransactionId] = useState<string>('');
  const [shippingSettings, setShippingSettings] = useState<ShippingSettingsPayload | null>(null);

  const [pointsToRedeem, setPointsToRedeem] = useState<number>(0);
  const [availablePoints, setAvailablePoints] = useState<number>(customer?.rewardPoints || 0);

  const [subtotal, setSubtotal] = useState<number>(() =>
    items.reduce((sum, item) => sum + item.price * item.quantity, 0)
  );
  const [shippingFee, setShippingFee] = useState<number>(80);
  const [discount, setDiscount] = useState<number>(0);
  const [pointsDiscount, setPointsDiscount] = useState<number>(0);
  const [finalTotal, setFinalTotal] = useState<number>(() =>
    items.reduce((sum, item) => sum + item.price * item.quantity, 0) + 80
  );

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    api
      .getShippingSettings()
      .then((res: any) => {
        const s = res?.settings || res;
        if (s) {
          setShippingSettings(s);
          if (Array.isArray(s.dhakaAreas) && s.dhakaAreas.length > 0 && !firstAddr?.area) {
            setDhakaArea(String(s.dhakaAreas[0].name || 'dhanmondi').toLowerCase());
          }
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (items.length > 0) {
      const value = items.reduce((sum, w) => sum + w.price * w.quantity, 0);
      const numItems = items.reduce((sum, w) => sum + w.quantity, 0);
      const meta = (globalThis as any).__SZ_META__;
      const ga = (globalThis as any).__SZ_GA__;
      if (meta?.trackMetaEvent) {
        meta
          .trackMetaEvent('InitiateCheckout', {
            content_ids: items.map((w) => meta.buildMetaContentId({ productId: w.productId, sku: w.sku })),
            content_type: 'product',
            value,
            currency: 'BDT',
            num_items: numItems,
          })
          .catch(() => {});
      }
      if (ga?.trackGaEvent) {
        ga
          .trackGaEvent('begin_checkout', {
            currency: 'BDT',
            value,
            items: items.map((w) => ({
              item_id: w.sku || w.productId,
              item_name: w.name || w.productName,
              price: w.price,
              quantity: w.quantity,
            })),
          })
          .catch(() => {});
      }
    }
  }, []);

  useEffect(() => {
    if (!customer) return;
    if (customer.name) setCustomerName((prev) => prev || customer.name);
    if (customer.phone) setCustomerPhone((prev) => prev || customer.phone);
    setAvailablePoints(customer.rewardPoints || 0);
    const addr = customer.addresses?.[0];
    if (addr) {
      setAddress((prev) => prev || addr.address || addr.street || '');
      if (typeof addr.isDhaka === 'boolean') setIsDhaka(addr.isDhaka);
      if (addr.area) setDhakaArea(String(addr.area).toLowerCase());
    }
  }, [customer]);

  useEffect(() => {
    if (items.length === 0) return;
    api
      .calculateCart({
        items: items.map((w) => ({
          productId: w.productId,
          variantId: w.variantId,
          quantity: w.quantity,
        })),
        area: dhakaArea,
        isDhaka,
        couponCode: appliedCoupon || undefined,
        pointsToUse: pointsToRedeem,
        customerPhone: customerPhone || undefined,
      })
      .then((res) => {
        setSubtotal(res.subtotal);
        setShippingFee(res.shippingFee);
        setDiscount(res.discount);
        setPointsDiscount(res.pointsDiscount);
        setFinalTotal(res.finalTotal);
      })
      .catch(() => {});
  }, [items, isDhaka, dhakaArea, appliedCoupon, pointsToRedeem, customerPhone]);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError('');
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    if (code === 'APEX10' || code === 'WELCOME500' || code === 'SUZIT500') {
      setAppliedCoupon(code);
      setCouponError('');
    } else {
      setCouponError('সঠিক কুপন কোড নয় (উদাহরণ: SUZIT500 বা APEX10)।');
    }
  };

  const trackPaymentSelect = (type: 'cod' | 'bkash' | 'nagad' | 'card') => {
    setPaymentMethod(type);
    const amount = finalTotal || subtotal;
    const meta = (globalThis as any).__SZ_META__;
    const ga = (globalThis as any).__SZ_GA__;
    meta?.trackMetaEvent?.('AddPaymentInfo', { payment_type: type, value: amount, currency: 'BDT' }).catch(() => {});
    ga?.trackGaEvent?.('add_payment_info', { payment_type: type, value: amount, currency: 'BDT' }).catch(() => {});
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    const cleanAddress = address.trim();

    if (!cleanName || !cleanPhone || !cleanAddress) {
      setErrorMessage('অনুগ্রহ করে আপনার নাম, মোবাইল নম্বর এবং ডেলিভারি ঠিকানা লিখুন।');
      return;
    }

    const digitsOnly = cleanPhone.replace(/\D/g, '');
    if (!/^01[3-9]\d{8}$/.test(digitsOnly.slice(-11))) {
      setErrorMessage('সঠিক ১১ সংখ্যার মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।');
      return;
    }

    if ((paymentMethod === 'bkash' || paymentMethod === 'nagad') && !transactionId.trim()) {
      setErrorMessage('বিকাশ / নগদ পেমেন্টের ট্রানজেকশন আইডি (TrxID) লিখুন।');
      return;
    }

    setSubmitting(true);
    try {
      const meta = (globalThis as any).__SZ_META__;
      const ga = (globalThis as any).__SZ_GA__;
      const metaEventId = meta?.generateMetaEventId?.('Purchase') || `pur_${Date.now()}`;
      const attribution = meta?.captureAttributionFromLocation?.() || undefined;
      const gaClientId = ga?.getOrCreateGaClientId?.() || undefined;

      const payload = {
        customerName: cleanName,
        customerPhone: digitsOnly.slice(-11),
        address: cleanAddress,
        area: isDhaka ? dhakaArea : 'Outside Dhaka',
        isDhaka,
        notes: showDeliveryNote && notes.trim() ? notes.trim() : notes.trim() || undefined,
        items: items.map((it) => ({
          productId: it.productId,
          variantId: it.variantId,
          productName: it.productName || it.name || 'পণ্য',
          variantName: it.variantName,
          price: it.price,
          quantity: it.quantity,
          image: it.productImage,
        })),
        paymentMethod,
        transactionId: transactionId.trim() || undefined,
        couponCode: appliedCoupon || undefined,
        pointsRedeemed: pointsToRedeem,
        attribution,
        metaEventId,
        gaClientId,
      };

      const res: any = await api.checkout(payload);
      if (res?.success) {
        meta
          ?.trackMetaEvent?.(
            'Purchase',
            {
              content_ids: items.map((it) => meta.buildMetaContentId({ productId: it.productId, sku: it.sku })),
              content_type: 'product',
              value: res.order?.total || finalTotal,
              currency: 'BDT',
              num_items: items.reduce((s, it) => s + it.quantity, 0),
              order_id: res.order?.id,
            },
            {
              fullName: cleanName,
              phone: digitsOnly.slice(-11),
              city: isDhaka ? 'Dhaka' : dhakaArea || 'Bangladesh',
            },
            res.order?.id,
            metaEventId
          )
          .catch(() => {});
        ga
          ?.trackGaEvent?.('purchase', {
            transaction_id: res.order?.id,
            value: res.order?.total || finalTotal,
            currency: 'BDT',
            items: items.map((it) => ({
              item_id: it.sku || it.productId,
              item_name: it.name || it.productName,
              price: it.price,
              quantity: it.quantity,
            })),
          })
          .catch(() => {});

        try {
          localStorage.setItem('suzitmart_last_order_ts', String(Date.now()));
          window.dispatchEvent(new CustomEvent('suzitmart-order-created', { detail: res.order }));
        } catch {
          // ignore storage errors
        }
        onOrderSuccess(res.order, res.customer);
      } else {
        setErrorMessage(res?.error || 'অর্ডার সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'অর্ডার সাবমিট করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-xl bg-zinc-100 flex items-center justify-center text-zinc-500">
          <Package className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold text-zinc-900">আপনার কার্টটি খালি রয়েছে</h2>
        <p className="text-sm text-zinc-500">
          চেকআউট করার আগে অনুগ্রহ করে শপ থেকে পছন্দের পণ্য কার্টে যোগ করুন।
        </p>
        <button
          type="button"
          onClick={() => setCurrentView('shop')}
          className="px-6 py-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-sm font-bold cursor-pointer min-h-[44px]"
        >
          শপে ফিরে যান
        </button>
      </div>
    );
  }

  const dhakaFeeLabel = shippingSettings?.dhakaCharge ?? 80;
  const outsideFeeLabel = shippingSettings?.outsideDhakaCharge ?? 130;
  const totalQty = items.reduce((s, it) => s + it.quantity, 0);

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-5 sm:py-8 overflow-x-clip">
      {/* Top Back Navigation */}
      <div className="mb-4 sm:mb-6 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setCurrentView('shop')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer py-2 min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>কেনাকাটায় ফিরে যান</span>
        </button>
        <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-semibold">
          <Lock className="w-3.5 h-3.5" />
          <span>নিরাপদ চেকআউট</span>
        </span>
      </div>

      {/* TOP SELECTED PRODUCTS SHOWCASE (Image & Item Name prominent at top) */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 mb-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-100">
          <h2 className="text-sm sm:text-base font-bold text-zinc-900">
            আপনার নির্বাচিত পণ্য ({totalQty}টি)
          </h2>
          <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-zinc-900">
            ৳{subtotal.toLocaleString()}
          </span>
        </div>

        <div className="divide-y divide-zinc-100">
          {items.map((item, idx) => {
            const imgKey = `${item.productId}-${item.variantId || idx}`;
            const displayName = item.productName || item.name || 'পণ্য';
            const isBroken = Boolean(brokenImages[imgKey]) || !item.productImage;
            return (
              <div key={imgKey} className="flex items-center gap-3.5 py-3 first:pt-3 last:pb-0">
                {!isBroken && item.productImage ? (
                  <img
                    src={item.productImage}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setBrokenImages((prev) => ({ ...prev, [imgKey]: true }))}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-zinc-200 bg-zinc-50 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-zinc-100 border border-zinc-200 flex items-center justify-center shrink-0 text-zinc-400">
                    <Package className="w-6 h-6" />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-zinc-900 leading-snug line-clamp-2">
                    {displayName}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
                    {item.variantName && (
                      <>
                        <span className="font-medium text-zinc-700">{item.variantName}</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className="font-mono tabular-nums">
                      পরিমাণ: {item.quantity} × ৳{item.price.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-zinc-900">
                    ৳{(item.price * item.quantity).toLocaleString()}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
        {/* LEFT COLUMN: SIMPLE & CLEAN DELIVERY FORM */}
        <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-5">
          <div className="border-b border-zinc-100 pb-3.5">
            <h1 className="text-lg sm:text-xl font-bold text-zinc-900">
              ডেলিভারি তথ্য দিন
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
              অর্ডার কনফার্ম করতে নিচের সহজ তথ্যগুলো পূরণ করুন — ইমেইল বা পাসওয়ার্ড লাগবে না।
            </p>
          </div>

          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs sm:text-sm font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-4">
            {/* Customer Name & Phone Number */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs sm:text-sm font-semibold text-zinc-800 mb-1.5">
                  আপনার নাম *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="আপনার পূর্ণ নাম লিখুন"
                  className="w-full min-h-[44px] px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-sm text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-semibold text-zinc-800 mb-1.5">
                  মোবাইল নম্বর *
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full min-h-[44px] px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-sm font-mono tabular-nums text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none"
                />
              </div>
            </div>

            {/* Delivery Area */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs sm:text-sm font-semibold text-zinc-800">
                  ডেলিভারি এলাকা *
                </label>
                <span className="text-xs font-bold text-emerald-700 font-mono tabular-nums">
                  ডেলিভারি চার্জ: {shippingFee === 0 ? 'ফ্রি' : `৳${shippingFee}`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsDhaka(true)}
                  className={`min-h-[54px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    isDhaka
                      ? 'border-zinc-900 bg-zinc-900/5 text-zinc-900'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <div className="text-xs sm:text-sm font-bold">ঢাকার ভেতরে</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                    ৳{dhakaFeeLabel} · ২৪ ঘণ্টায়
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIsDhaka(false)}
                  className={`min-h-[54px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    !isDhaka
                      ? 'border-zinc-900 bg-zinc-900/5 text-zinc-900'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <div className="text-xs sm:text-sm font-bold">ঢাকার বাইরে</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                    ৳{outsideFeeLabel} · ৪৮–৭২ ঘণ্টায়
                  </div>
                </button>
              </div>

              {isDhaka && shippingSettings?.dhakaAreas && shippingSettings.dhakaAreas.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">
                    ঢাকার নির্দিষ্ট এলাকা
                  </label>
                  <select
                    value={dhakaArea}
                    onChange={(e) => setDhakaArea(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-sm text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none cursor-pointer"
                  >
                    {shippingSettings.dhakaAreas.map((area) => (
                      <option key={area.id} value={area.name.toLowerCase()}>
                        {area.name} — ৳{area.charge ?? dhakaFeeLabel}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Delivery Address */}
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-zinc-800 mb-1.5">
                ডেলিভারি ঠিকানা *
              </label>
              <textarea
                required
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="বাসা/বাড়ি নম্বর, রোড, এলাকা বা থানা ও জেলা লিখুন"
                className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-sm text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none"
              />
            </div>

            {/* Delivery Note (Hidden by default; expands when clickable text is tapped) */}
            <div className="pt-1">
              {!showDeliveryNote ? (
                <button
                  type="button"
                  onClick={() => setShowDeliveryNote(true)}
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-zinc-700 hover:text-zinc-900 underline underline-offset-4 cursor-pointer py-1.5"
                >
                  <span>+ ডেলিভারি নোট যোগ করুন (ঐচ্ছিক)</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs sm:text-sm font-semibold text-zinc-800">
                      ডেলিভারি নোট (ঐচ্ছিক)
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowDeliveryNote(false)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900 cursor-pointer"
                    >
                      <span>লুকান</span>
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="যেমন: বাসায় পৌঁছানোর আগে কল দেবেন বা বিকেলে ডেলিভারি চাই"
                    className="w-full min-h-[44px] px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-sm text-zinc-900 focus:bg-white focus:border-zinc-900 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Payment Method */}
            <div className="pt-3 border-t border-zinc-100 space-y-2.5">
              <label className="block text-xs sm:text-sm font-semibold text-zinc-800">
                পেমেন্ট মাধ্যম
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => trackPaymentSelect('cod')}
                  className={`min-h-[54px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    paymentMethod === 'cod'
                      ? 'border-zinc-900 bg-zinc-900/5 text-zinc-900'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  <div className="text-xs sm:text-sm font-bold">ক্যাশ অন ডেলিভারি</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">পণ্য হাতে পেয়ে টাকা দিন</div>
                </button>

                <button
                  type="button"
                  onClick={() => trackPaymentSelect('bkash')}
                  className={`min-h-[54px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    paymentMethod === 'bkash'
                      ? 'border-pink-600 bg-pink-50 text-pink-900'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  <div className="text-xs sm:text-sm font-bold text-pink-700">বিকাশ (bKash)</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">তাৎক্ষণিক পেমেন্ট</div>
                </button>

                <button
                  type="button"
                  onClick={() => trackPaymentSelect('nagad')}
                  className={`min-h-[54px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    paymentMethod === 'nagad'
                      ? 'border-orange-600 bg-orange-50 text-orange-900'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  <div className="text-xs sm:text-sm font-bold text-orange-700">নগদ (Nagad)</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">মোবাইল ওয়ালেট</div>
                </button>

                <button
                  type="button"
                  onClick={() => trackPaymentSelect('card')}
                  className={`min-h-[54px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    paymentMethod === 'card'
                      ? 'border-zinc-900 bg-zinc-900/5 text-zinc-900'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  <div className="text-xs sm:text-sm font-bold">ডেবিট / ক্রেডিট কার্ড</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">ভিসা বা মাস্টারকার্ড</div>
                </button>
              </div>

              {(paymentMethod === 'bkash' || paymentMethod === 'nagad') && (
                <div className="p-3.5 bg-zinc-50 border border-zinc-200 rounded-xl space-y-2 text-xs">
                  <p className="font-semibold text-zinc-800">
                    {paymentMethod === 'bkash' ? 'বিকাশ' : 'নগদ'} পেমেন্ট নির্দেশনা:
                  </p>
                  <ol className="list-decimal list-inside text-zinc-600 space-y-1">
                    <li>
                      অফিসিয়াল নম্বর <span className="font-mono font-bold text-zinc-900">01700123456</span>-এ সেন্ড মানি বা পেমেন্ট করুন।
                    </li>
                    <li>
                      পরিমাণ দিন: <span className="font-bold font-mono text-zinc-900">৳{finalTotal.toLocaleString()}</span>
                    </li>
                    <li>নিচের ঘরে ট্রানজেকশন আইডি (TrxID) লিখুন:</li>
                  </ol>
                  <input
                    type="text"
                    required
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="যেমন: 9K28XLP4Q1"
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-zinc-300 rounded-lg text-sm font-mono font-bold focus:border-zinc-900 focus:outline-none"
                  />
                </div>
              )}
            </div>
          </form>
        </div>

        {/* RIGHT COLUMN: FULL BANGLA ORDER SUMMARY */}
        <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
            <h2 className="text-base sm:text-lg font-bold text-zinc-900">
              অর্ডার সামারি
            </h2>
            <span className="text-xs text-zinc-500">{totalQty}টি পণ্য · ক্যাশ অন ডেলিভারি</span>
          </div>

          {/* Optional Coupon Toggle */}
          <div>
            {!showCouponBox && !appliedCoupon ? (
              <button
                type="button"
                onClick={() => setShowCouponBox(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-zinc-900 underline underline-offset-4 cursor-pointer py-1"
              >
                <Tag className="w-3.5 h-3.5 text-emerald-700" />
                <span>কুপন কোড থাকলে এখানে ক্লিক করুন</span>
              </button>
            ) : (
              <div className="space-y-2">
                <form onSubmit={handleApplyCoupon} className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="কুপন কোড লিখুন (যেমন: SUZIT500)"
                    className="flex-1 min-h-[40px] px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs font-mono uppercase focus:bg-white focus:border-zinc-900 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 min-h-[40px] bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    প্রয়োগ করুন
                  </button>
                </form>
                {appliedCoupon && (
                  <div className="text-xs text-emerald-700 font-semibold flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    <span>কুপন &ldquo;{appliedCoupon}&rdquo; যুক্ত হয়েছে।</span>
                  </div>
                )}
                {couponError && <p className="text-xs text-rose-600 font-medium">{couponError}</p>}
              </div>
            )}
          </div>

          {/* Loyalty Points (if customer has points) */}
          {availablePoints > 0 && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2 text-xs">
              <div className="flex items-center justify-between font-bold text-amber-900">
                <span className="flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-amber-600" />
                  <span>সুজিৎ রিওয়ার্ড পয়েন্ট</span>
                </span>
                <span className="font-mono tabular-nums">{availablePoints} পয়েন্ট আছে</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={Math.min(availablePoints, subtotal)}
                  value={pointsToRedeem}
                  onChange={(e) =>
                    setPointsToRedeem(Math.max(0, Math.min(availablePoints, Number(e.target.value) || 0)))
                  }
                  className="w-28 px-2.5 py-1.5 bg-white border border-amber-300 rounded text-xs font-mono font-bold"
                />
                <button
                  type="button"
                  onClick={() => setPointsToRedeem(Math.min(availablePoints, subtotal))}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded text-xs font-semibold cursor-pointer"
                >
                  সর্বোচ্চ ব্যবহার করুন
                </button>
              </div>
            </div>
          )}

          {/* Bangla Price Breakdown */}
          <div className="pt-3 border-t border-zinc-100 space-y-2 text-xs sm:text-sm">
            <div className="flex justify-between text-zinc-600">
              <span>পণ্যের মোট দাম</span>
              <span className="font-semibold font-mono tabular-nums text-zinc-900">
                ৳{subtotal.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between text-zinc-600">
              <span>ডেলিভারি চার্জ ({isDhaka ? 'ঢাকার ভেতরে' : 'ঢাকার বাইরে'})</span>
              <span className="font-semibold font-mono tabular-nums text-zinc-900">
                {shippingFee === 0 ? 'ফ্রি ডেলিভারি' : `৳${shippingFee.toLocaleString()}`}
              </span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>কুপন ছাড়</span>
                <span className="font-mono tabular-nums">-৳{discount.toLocaleString()}</span>
              </div>
            )}
            {pointsDiscount > 0 && (
              <div className="flex justify-between text-amber-700 font-semibold">
                <span>পয়েন্ট ছাড়</span>
                <span className="font-mono tabular-nums">-৳{pointsDiscount.toLocaleString()}</span>
              </div>
            )}
            <div className="pt-3 border-t border-zinc-200 flex justify-between items-baseline">
              <span className="text-sm sm:text-base font-bold text-zinc-900">সর্বমোট মূল্য</span>
              <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-zinc-900">
                ৳{finalTotal.toLocaleString()}
              </span>
            </div>
          </div>

          <button
            type="submit"
            form="checkout-form"
            disabled={submitting}
            className="w-full min-h-[48px] py-3.5 px-4 bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting ? (
              <span>অর্ডার কনফার্ম হচ্ছে...</span>
            ) : (
              <>
                <span>অর্ডার কনফার্ম করুন · ৳{finalTotal.toLocaleString()}</span>
                <Check className="w-4 h-4" />
              </>
            )}
          </button>

          <p className="text-center text-[11px] text-zinc-500 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>৭ দিনের সহজ রিপ্লেসমেন্ট ওয়ারেন্টি সহ নিরাপদ ডেলিভারি</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export interface ProductDirectCheckoutProps {
  product: {
    id: string;
    name: string;
    price: number;
    image?: string;
    sku?: string;
  };
  variant?: {
    id: string;
    name: string;
    price: number;
  };
  quantity: number;
  maxStock: number;
  customer: any;
  onOrderSuccess: (order: any, customer?: any) => void;
}

export const ProductDirectCheckout: React.FC<ProductDirectCheckoutProps> = ({
  product,
  variant,
  quantity,
  maxStock,
  customer,
  onOrderSuccess,
}) => {
  const firstAddr = customer?.addresses?.[0];
  const [customerName, setCustomerName] = useState<string>(customer?.name || '');
  const [customerPhone, setCustomerPhone] = useState<string>(customer?.phone || '');
  const [address, setAddress] = useState<string>(firstAddr?.address || firstAddr?.street || '');
  const [isDhaka, setIsDhaka] = useState<boolean>(
    typeof firstAddr?.isDhaka === 'boolean' ? firstAddr.isDhaka : true
  );
  const [dhakaArea, setDhakaArea] = useState<string>(
    firstAddr?.area ? String(firstAddr.area).toLowerCase() : 'dhanmondi'
  );
  const cachedShip = (globalThis as any).__SZ_FAST_CACHE__?.getSync?.('/api/shipping/settings') || null;
  const [shippingSettings, setShippingSettings] = useState<ShippingSettingsPayload | null>(cachedShip);

  const safeQty = Math.max(1, quantity || 1);
  const unitPrice = variant?.price ?? product.price;
  const initShipFee = isDhaka
    ? (cachedShip?.dhakaCharge ?? 80)
    : (cachedShip?.outsideDhakaCharge ?? 130);

  const [subtotal, setSubtotal] = useState<number>(unitPrice * safeQty);
  const [shippingFee, setShippingFee] = useState<number>(initShipFee);
  const [finalTotal, setFinalTotal] = useState<number>(unitPrice * safeQty + initShipFee);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  useEffect(() => {
    api
      .getShippingSettings()
      .then((res: any) => {
        const s = res?.settings || res;
        if (s) {
          setShippingSettings(s);
          if (Array.isArray(s.dhakaAreas) && s.dhakaAreas.length > 0 && !firstAddr?.area) {
            setDhakaArea(String(s.dhakaAreas[0].name || 'dhanmondi').toLowerCase());
          }
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!customer) return;
    if (customer.name) setCustomerName((prev) => prev || customer.name);
    if (customer.phone) setCustomerPhone((prev) => prev || customer.phone);
    const addr = customer.addresses?.[0];
    if (addr) {
      setAddress((prev) => prev || addr.address || addr.street || '');
      if (typeof addr.isDhaka === 'boolean') setIsDhaka(addr.isDhaka);
      if (addr.area) setDhakaArea(String(addr.area).toLowerCase());
    }
  }, [customer]);

  useEffect(() => {
    if (!product?.id) return;
    setSubtotal(unitPrice * safeQty);
    api
      .calculateCart({
        items: [
          {
            productId: product.id,
            variantId: variant?.id,
            quantity: safeQty,
          },
        ],
        area: dhakaArea,
        isDhaka,
        customerPhone: customerPhone || undefined,
      })
      .then((res) => {
        setSubtotal(res.subtotal);
        setShippingFee(res.shippingFee);
        setFinalTotal(res.finalTotal);
      })
      .catch(() => {});
  }, [product.id, variant?.id, unitPrice, safeQty, isDhaka, dhakaArea, customerPhone]);

  const handleSubmitShortOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (maxStock <= 0) {
      setErrorMessage('দুঃখিত, এই পণ্যটি বর্তমানে স্টকে নেই।');
      return;
    }

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    const cleanAddress = address.trim();

    if (!cleanName || !cleanPhone || !cleanAddress) {
      setErrorMessage('অনুগ্রহ করে আপনার নাম, মোবাইল নম্বর এবং ডেলিভারি ঠিকানা লিখুন।');
      return;
    }

    const digitsOnly = cleanPhone.replace(/\D/g, '');
    if (!/^01[3-9]\d{8}$/.test(digitsOnly.slice(-11))) {
      setErrorMessage('সঠিক ১১ সংখ্যার মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।');
      return;
    }

    setSubmitting(true);
    try {
      const meta = (globalThis as any).__SZ_META__;
      const ga = (globalThis as any).__SZ_GA__;
      const metaEventId = meta?.generateMetaEventId?.('Purchase') || `pur_${Date.now()}`;
      const attribution = meta?.captureAttributionFromLocation?.() || undefined;
      const gaClientId = ga?.getOrCreateGaClientId?.() || undefined;

      const payload = {
        customerName: cleanName,
        customerPhone: digitsOnly.slice(-11),
        address: cleanAddress,
        area: isDhaka ? dhakaArea : 'Outside Dhaka',
        isDhaka,
        items: [
          {
            productId: product.id,
            variantId: variant?.id,
            productName: product.name,
            variantName: variant?.name,
            price: unitPrice,
            quantity: safeQty,
            image: product.image,
          },
        ],
        paymentMethod: 'cod',
        attribution,
        metaEventId,
        gaClientId,
      };

      const res: any = await api.checkout(payload);
      if (res?.success) {
        meta
          ?.trackMetaEvent?.(
            'Purchase',
            {
              content_ids: [meta.buildMetaContentId({ productId: product.id, sku: product.sku })],
              content_type: 'product',
              value: res.order?.total || finalTotal,
              currency: 'BDT',
              num_items: safeQty,
              order_id: res.order?.id,
            },
            {
              fullName: cleanName,
              phone: digitsOnly.slice(-11),
              city: isDhaka ? 'Dhaka' : dhakaArea || 'Bangladesh',
            },
            res.order?.id,
            metaEventId
          )
          .catch(() => {});
        ga
          ?.trackGaEvent?.('purchase', {
            transaction_id: res.order?.id,
            value: res.order?.total || finalTotal,
            currency: 'BDT',
            items: [
              {
                item_id: product.sku || product.id,
                item_name: product.name,
                price: unitPrice,
                quantity: safeQty,
              },
            ],
          })
          .catch(() => {});

        try {
          localStorage.setItem('suzitmart_last_order_ts', String(Date.now()));
          window.dispatchEvent(new CustomEvent('suzitmart-order-created', { detail: res.order }));
        } catch {
          // ignore storage errors
        }
        onOrderSuccess(res.order, res.customer);
      } else {
        setErrorMessage(res?.error || 'অর্ডার সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'অর্ডার সাবমিট করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  const dhakaFeeLabel = shippingSettings?.dhakaCharge ?? 80;
  const outsideFeeLabel = shippingSettings?.outsideDhakaCharge ?? 130;

  return (
    <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-emerald-200/80">
        <div>
          <h3 className="text-sm font-bold text-emerald-950">
            সরাসরি অর্ডার করুন (বাংলা শর্ট ফর্ম)
          </h3>
          <p className="text-[11px] text-emerald-800/80 mt-0.5">
            ক্যাশ অন ডেলিভারি · ইমেইল ছাড়াই দ্রুত অর্ডার
          </p>
        </div>
        <span className="text-emerald-900 font-extrabold text-sm font-mono tabular-nums shrink-0">
          ৳{finalTotal.toLocaleString()}
        </span>
      </div>

      {errorMessage && (
        <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs font-medium flex items-start gap-1.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmitShortOrder} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-zinc-800 mb-1">
              আপনার নাম *
            </label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="আপনার পূর্ণ নাম লিখুন"
              className="w-full min-h-[42px] px-3 py-2 bg-white border border-zinc-200 rounded-lg text-xs sm:text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-800 mb-1">
              মোবাইল নম্বর *
            </label>
            <input
              type="tel"
              inputMode="tel"
              required
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="017XXXXXXXX"
              className="w-full min-h-[42px] px-3 py-2 bg-white border border-zinc-200 rounded-lg text-xs sm:text-sm font-mono tabular-nums text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-zinc-800">ডেলিভারি এলাকা *</label>
            <span className="text-[11px] font-bold text-emerald-800 font-mono tabular-nums">
              ডেলিভারি চার্জ: {shippingFee === 0 ? 'ফ্রি' : `৳${shippingFee}`}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setIsDhaka(true)}
              className={`min-h-[46px] px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                isDhaka
                  ? 'border-zinc-900 bg-white text-zinc-900 shadow-xs'
                  : 'border-zinc-200 bg-white/70 text-zinc-700 hover:bg-white'
              }`}
            >
              <div className="text-xs font-bold">ঢাকার ভেতরে</div>
              <div className="text-[11px] text-zinc-500 tabular-nums">৳{dhakaFeeLabel} · ২৪ ঘণ্টায়</div>
            </button>

            <button
              type="button"
              onClick={() => setIsDhaka(false)}
              className={`min-h-[46px] px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                !isDhaka
                  ? 'border-zinc-900 bg-white text-zinc-900 shadow-xs'
                  : 'border-zinc-200 bg-white/70 text-zinc-700 hover:bg-white'
              }`}
            >
              <div className="text-xs font-bold">ঢাকার বাইরে</div>
              <div className="text-[11px] text-zinc-500 tabular-nums">৳{outsideFeeLabel} · ৪৮–৭২ ঘণ্টায়</div>
            </button>
          </div>

          {isDhaka && shippingSettings?.dhakaAreas && shippingSettings.dhakaAreas.length > 0 && (
            <select
              value={dhakaArea}
              onChange={(e) => setDhakaArea(e.target.value)}
              aria-label="ঢাকার নির্দিষ্ট এলাকা"
              className="w-full min-h-[40px] px-3 py-2 bg-white border border-zinc-200 rounded-lg text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none cursor-pointer"
            >
              {shippingSettings.dhakaAreas.map((area) => (
                <option key={area.id} value={area.name.toLowerCase()}>
                  {area.name} — ৳{area.charge ?? dhakaFeeLabel} ({area.estimatedDelivery || '২৪ ঘণ্টায়'})
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-800 mb-1">
            ডেলিভারি ঠিকানা *
          </label>
          <textarea
            required
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="বাসা/বাড়ি নম্বর, রোড, এলাকা বা থানা ও জেলা লিখুন"
            className="w-full px-3 py-2 bg-white border border-zinc-200 rounded-lg text-xs sm:text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
          />
        </div>

        <div className="bg-white/90 border border-emerald-200/80 rounded-lg px-3 py-2 space-y-1 text-xs">
          <div className="flex justify-between text-zinc-600">
            <span>পণ্যের দাম ({safeQty}টি)</span>
            <span className="font-semibold font-mono tabular-nums text-zinc-900">
              ৳{subtotal.toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between text-zinc-600">
            <span>ডেলিভারি চার্জ ({isDhaka ? 'ঢাকার ভেতরে' : 'ঢাকার বাইরে'})</span>
            <span className="font-semibold font-mono tabular-nums text-zinc-900">
              {shippingFee === 0 ? 'ফ্রি' : `৳${shippingFee.toLocaleString()}`}
            </span>
          </div>
          <div className="pt-1 border-t border-zinc-200 flex justify-between items-baseline">
            <span className="font-bold text-zinc-900">সর্বমোট মূল্য</span>
            <span className="text-sm sm:text-base font-black font-mono tabular-nums text-zinc-900">
              ৳{finalTotal.toLocaleString()}
            </span>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || maxStock <= 0}
          className="w-full min-h-[46px] py-3 px-4 bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
        >
          {maxStock <= 0 ? (
            <span>স্টক শেষ</span>
          ) : submitting ? (
            <span>অর্ডার কনফার্ম হচ্ছে...</span>
          ) : (
            <>
              <span>অর্ডার কনফার্ম করুন · ৳{finalTotal.toLocaleString()}</span>
              <Check className="w-4 h-4" />
            </>
          )}
        </button>
      </form>
    </div>
  );
};

