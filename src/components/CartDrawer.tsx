import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  ArrowRight,
  Truck,
  ShieldCheck,
  Tag,
  Award,
  CheckCircle2,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { ShippingSettings, Order } from '../types';
import {
  buildMetaContentId,
  captureAttributionFromLocation,
  generateMetaEventId,
  trackMetaEvent,
} from '../utils/metaPixel';
import { getOrCreateGaClientId, trackGaEvent } from '../utils/googleAnalytics';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOrderSuccess: (order: Order) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({ isOpen, onClose, onOrderSuccess }) => {
  const {
    items,
    updateQuantity,
    removeFromCart,
    clearCart,
    subtotal,
    itemCount,
    couponCode,
    couponDiscount,
    applyCoupon,
    removeCoupon,
  } = useCart();

  const { customer, refreshCustomer } = useAuth();

  const [step, setStep] = useState<'cart' | 'checkout'>('cart');
  const [shippingSettings, setShippingSettings] = useState<ShippingSettings | null>(null);

  // Checkout form fields
  const [customerName, setCustomerName] = useState(customer?.name || '');
  const [customerPhone, setCustomerPhone] = useState(customer?.phone || '');
  const [address, setAddress] = useState(customer?.addresses?.[0]?.street || '');
  const [city, setCity] = useState<'Dhaka' | 'Outside Dhaka'>('Dhaka');
  const [selectedArea, setSelectedArea] = useState('Dhanmondi');
  const [notes, setNotes] = useState('');
  const [showDeliveryNote, setShowDeliveryNote] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'bkash' | 'nagad' | 'card'>('cod');
  const [useRewardPoints, setUseRewardPoints] = useState(false);
  const [rewardPointsToRedeem, setRewardPointsToRedeem] = useState(0);

  const [couponInput, setCouponInput] = useState('');
  const [couponMessage, setCouponMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    api.getShippingSettings().then((res) => {
      setShippingSettings(res.settings || null);
      if (res.settings?.areas?.[0]) setSelectedArea(res.settings.areas[0].name);
    });
  }, []);

  useEffect(() => {
    if (customer) {
      if (!customerName) setCustomerName(customer.name);
      if (!customerPhone) setCustomerPhone(customer.phone);
      if (!address && customer.addresses?.[0]) setAddress(customer.addresses[0].street);
    }
  }, [customer]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Delivery charge calculation
  let deliveryCharge = 0;
  const isFreeEligible = shippingSettings && subtotal >= shippingSettings.freeShippingThreshold;

  if (isFreeEligible) {
    deliveryCharge = 0;
  } else if (city === 'Dhaka') {
    const areaObj = shippingSettings?.areas.find((a) => a.name === selectedArea);
    deliveryCharge = areaObj?.deliveryCharge ?? (shippingSettings?.dhakaBaseRate ?? 80);
  } else {
    deliveryCharge = shippingSettings?.outsideDhakaBaseRate ?? 130;
  }

  // Calculate maximum points customer can use
  const availablePoints = customer?.rewardPoints || 0;
  const maxAllowedPoints = Math.min(availablePoints, Math.floor(subtotal * 0.25)); // Max 25% discount via points
  const appliedPointsDiscount = useRewardPoints ? Math.min(rewardPointsToRedeem, maxAllowedPoints) : 0;

  const grandTotal = Math.max(0, subtotal + deliveryCharge - couponDiscount - appliedPointsDiscount);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    const res = applyCoupon(couponInput);
    setCouponMessage({ text: res.message, isError: !res.success });
    if (res.success) setCouponInput('');
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError('');
    if (!customerName.trim() || !customerPhone.trim() || !address.trim()) {
      setCheckoutError('অনুগ্রহ করে আপনার নাম, মোবাইল নম্বর এবং ডেলিভারি ঠিকানা লিখুন।');
      return;
    }

    if (items.length === 0) return;

    setIsSubmitting(true);
    try {
      const metaEventId = generateMetaEventId('Purchase');
      const attribution = captureAttributionFromLocation();
      const res = await api.createOrder({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        address: address.trim(),
        area: city === 'Dhaka' ? selectedArea : 'Outside Dhaka Hub',
        city,
        notes: showDeliveryNote && notes.trim() ? notes.trim() : notes.trim() || undefined,
        items: items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          quantity: i.quantity,
        })),
        paymentMethod,
        rewardPointsToUse: appliedPointsDiscount > 0 ? appliedPointsDiscount : undefined,
        attribution,
        metaEventId,
        gaClientId: getOrCreateGaClientId(),
      } as any);

      if (res.success) {
        trackMetaEvent(
          'Purchase',
          {
            content_ids: items.map((i) => buildMetaContentId({ productId: i.productId, sku: i.sku })),
            content_type: 'product',
            value: res.order?.total || grandTotal,
            currency: 'BDT',
            num_items: itemCount,
            order_id: res.order?.id,
          },
          {
            fullName: customerName.trim(),
            phone: customerPhone.trim(),
            city: city === 'Dhaka' ? 'Dhaka' : 'Bangladesh',
          },
          res.order?.id,
          metaEventId
        ).catch(() => {});
        trackGaEvent('purchase', {
          transaction_id: res.order?.id,
          value: res.order?.total || grandTotal,
          currency: 'BDT',
          shipping: deliveryCharge,
          items: items.map((i) => ({
            item_id: i.sku || i.productId,
            item_name: i.name,
            price: i.price,
            quantity: i.quantity,
          })),
        }).catch(() => {});
        try {
          localStorage.setItem('suzitmart_last_order_ts', String(Date.now()));
          window.dispatchEvent(new CustomEvent('suzitmart-order-created', { detail: res.order }));
        } catch {
          // ignore storage errors
        }
        clearCart();
        setStep('cart');
        onClose();
        refreshCustomer();
        onOrderSuccess(res.order);
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'অর্ডার সাবমিট করা যায়নি';
      setCheckoutError(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 sz-cart-drawer overflow-hidden">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity animate-in fade-in"
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md sm:max-w-lg bg-white shadow-2xl flex flex-col">
          {/* Drawer Header */}
          <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  {step === 'cart' ? 'Shopping Cart' : 'চেকআউট ও ডেলিভারি'}
                </h3>
                <p className="text-xs text-slate-500">
                  {step === 'cart'
                    ? `${itemCount} ${itemCount === 1 ? 'item' : 'items'} in your bag`
                    : `${itemCount}টি পণ্য নির্বাচন করা হয়েছে`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {step === 'checkout' && (
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  ← কার্ট দেখুন
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Cancel and close cart"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-100 text-xs font-bold cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
                <span>Cancel</span>
              </button>
            </div>
          </div>

          {/* Body */}
          {items.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-4">
                <ShoppingBag className="w-10 h-10" />
              </div>
              <h4 className="text-base font-bold text-slate-800">Your bag is empty</h4>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Explore our catalog of authentic flagship devices, mechanical keyboards, and headphones.
              </p>
              <div className="mt-5 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold px-5 py-2.5 rounded-full transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-6 py-2.5 rounded-full transition-colors cursor-pointer"
                >
                  Start Shopping
                </button>
              </div>
            </div>
          ) : step === 'cart' ? (
            /* Step 1: Cart Review */
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Free delivery progress banner */}
              {shippingSettings && (
                <div className="bg-indigo-50/80 px-4 py-2.5 border-b border-indigo-100 flex items-center gap-2 text-xs text-indigo-950 font-medium">
                  <Truck className="w-4 h-4 text-indigo-600 shrink-0" />
                  {isFreeEligible ? (
                    <span className="text-emerald-700 font-bold">🎉 You have qualified for FREE Express Delivery!</span>
                  ) : (
                    <span>
                      Add <strong>৳{(shippingSettings.freeShippingThreshold - subtotal).toLocaleString()}</strong> more to unlock <strong>FREE Express Delivery</strong>!
                    </span>
                  )}
                </div>
              )}

              {/* Items List */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 divide-y divide-slate-100 space-y-4">
                {items.map((item) => (
                  <div key={`${item.productId}-${item.variantId || 'base'}`} className="pt-4 first:pt-0 flex gap-3">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-18 h-18 sm:w-20 sm:h-20 object-cover rounded-xl border border-slate-200 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-bold text-slate-900 leading-tight truncate">{item.name}</h4>
                      {item.variantName && (
                        <p className="text-xs text-indigo-600 font-medium mt-0.5">{item.variantName}</p>
                      )}
                      <p className="text-[11px] text-slate-400 mt-0.5">SKU: {item.sku}</p>
                      <p className="text-sm font-extrabold text-slate-900 mt-1">৳{item.price.toLocaleString()}</p>

                      {/* Quantity Selector */}
                      <div className="flex items-center justify-between mt-2.5">
                        <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                          <button
                            onClick={() => updateQuantity(item.productId, item.variantId, item.quantity - 1)}
                            className="p-1.5 hover:bg-slate-200 text-slate-600 transition-colors"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-3 text-xs font-bold text-slate-800">{item.quantity}</span>
                          <button
                            onClick={() => updateQuantity(item.productId, item.variantId, item.quantity + 1)}
                            disabled={item.quantity >= item.maxStock}
                            className="p-1.5 hover:bg-slate-200 text-slate-600 disabled:opacity-30 transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          onClick={() => removeFromCart(item.productId, item.variantId)}
                          className="text-slate-400 hover:text-rose-600 p-1 transition-colors cursor-pointer"
                          title="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Coupon form */}
              <div className="p-4 border-t border-slate-100 bg-slate-50/50 space-y-2">
                {couponCode ? (
                  <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl text-xs text-emerald-800 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-emerald-600" />
                      Promo Applied: {couponCode} (-৳{couponDiscount})
                    </span>
                    <button onClick={removeCoupon} className="text-slate-500 hover:text-rose-600 underline text-[11px]">
                      Remove
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleApplyCoupon} className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="Promo code (e.g. SUZIT500)"
                      className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs uppercase text-slate-900 focus:outline-hidden focus:border-indigo-500"
                    />
                    <button
                      type="submit"
                      className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2 rounded-xl transition-colors cursor-pointer"
                    >
                      Apply
                    </button>
                  </form>
                )}
                {couponMessage && (
                  <p className={`text-[11px] ${couponMessage.isError ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {couponMessage.text}
                  </p>
                )}
              </div>

              {/* Cart Summary & Next */}
              <div className="p-4 sm:p-5 border-t border-slate-200 bg-white space-y-3">
                <div className="space-y-1.5 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="font-bold text-slate-900">৳{subtotal.toLocaleString()}</span>
                  </div>
                  {couponDiscount > 0 && (
                    <div className="flex justify-between text-emerald-600 font-medium">
                      <span>Promo Discount</span>
                      <span>-৳{couponDiscount.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-500">
                    <span>Estimated Shipping</span>
                    <span>Calculated at checkout</span>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-2 flex justify-between items-center text-sm font-extrabold text-slate-900">
                  <span>Subtotal</span>
                  <span className="text-base text-indigo-600">৳{(subtotal - couponDiscount).toLocaleString()}</span>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs transition-colors cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('checkout');
                      trackMetaEvent('InitiateCheckout', {
                        content_ids: items.map((i) => buildMetaContentId({ productId: i.productId, sku: i.sku })),
                        content_type: 'product',
                        value: subtotal - couponDiscount,
                        currency: 'BDT',
                        num_items: itemCount,
                      }).catch(() => {});
                      trackGaEvent('begin_checkout', {
                        currency: 'BDT',
                        value: subtotal - couponDiscount,
                        items: items.map((i) => ({
                          item_id: i.sku || i.productId,
                          item_name: i.name,
                          price: i.price,
                          quantity: i.quantity,
                        })),
                      }).catch(() => {});
                    }}
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 px-4 rounded-xl flex items-center justify-center gap-2 text-sm shadow-md shadow-indigo-200 transition-all cursor-pointer"
                  >
                    <span>Proceed to Checkout</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Step 2: Simple Clean Bangla Checkout Form */
            <form onSubmit={handlePlaceOrder} className="flex-1 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
                {/* Selected Items Top Preview */}
                <div className="border-b border-slate-100 pb-3 space-y-2.5">
                  <div className="text-xs font-bold text-slate-900">নির্বাচিত পণ্য ({itemCount}টি)</div>
                  <div className="divide-y divide-slate-100">
                    {items.map((item) => (
                      <div key={`${item.productId}-${item.variantId || 'base'}`} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                        <img
                          src={item.image}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-slate-900 line-clamp-2">{item.name}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                            {item.variantName ? `${item.variantName} · ` : ''}পরিমাণ: {item.quantity} × ৳{item.price.toLocaleString()}
                          </div>
                        </div>
                        <div className="text-xs font-bold font-mono tabular-nums text-slate-900 shrink-0">
                          ৳{(item.price * item.quantity).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {checkoutError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-medium">
                    {checkoutError}
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">আপনার নাম *</label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="আপনার পূর্ণ নাম লিখুন"
                      className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-hidden focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">মোবাইল নম্বর *</label>
                    <input
                      type="tel"
                      inputMode="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-mono text-slate-900 focus:outline-hidden focus:border-slate-900"
                    />
                  </div>
                </div>

                {/* Delivery Area */}
                <div className="space-y-2.5">
                  <label className="block text-slate-700 font-semibold">ডেলিভারি এলাকা *</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setCity('Dhaka')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        city === 'Dhaka'
                          ? 'border-slate-900 bg-slate-900/5 text-slate-900 font-bold'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <span className="block text-xs">ঢাকার ভেতরে</span>
                      <span className="text-[11px] text-slate-500">৳{shippingSettings?.dhakaBaseRate ?? 80} · ২৪ ঘণ্টা</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCity('Outside Dhaka')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        city === 'Outside Dhaka'
                          ? 'border-slate-900 bg-slate-900/5 text-slate-900 font-bold'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <span className="block text-xs">ঢাকার বাইরে</span>
                      <span className="text-[11px] text-slate-500">৳{shippingSettings?.outsideDhakaBaseRate ?? 130} · ৪৮–৭২ ঘণ্টা</span>
                    </button>
                  </div>

                  {city === 'Dhaka' && shippingSettings && (
                    <div>
                      <label className="block text-slate-600 font-medium mb-1">ঢাকার নির্দিষ্ট এলাকা</label>
                      <select
                        value={selectedArea}
                        onChange={(e) => setSelectedArea(e.target.value)}
                        className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-hidden focus:border-slate-900"
                      >
                        {shippingSettings.areas.map((a) => (
                          <option key={a.id} value={a.name}>
                            {a.name} — ৳{a.deliveryCharge}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">ডেলিভারি ঠিকানা *</label>
                    <textarea
                      required
                      rows={2}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="বাড়ি নম্বর, রোড, এলাকা / থানা, জেলা"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-hidden focus:border-slate-900"
                    />
                  </div>

                  {!showDeliveryNote ? (
                    <button
                      type="button"
                      onClick={() => setShowDeliveryNote(true)}
                      className="text-xs font-semibold text-slate-700 hover:text-slate-900 underline underline-offset-4 cursor-pointer py-1"
                    >
                      + ডেলিভারি নোট যোগ করুন (ঐচ্ছিক)
                    </button>
                  ) : (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-slate-700 font-semibold">ডেলিভারি নোট (ঐচ্ছিক)</label>
                        <button
                          type="button"
                          onClick={() => setShowDeliveryNote(false)}
                          className="text-[11px] text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          লুকান
                        </button>
                      </div>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="যেমন: আসার আগে কল দেবেন"
                        className="w-full min-h-[40px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-hidden focus:border-slate-900"
                      />
                    </div>
                  )}
                </div>

                {/* Loyalty Points Redemption */}
                {customer && availablePoints > 0 && (
                  <div className="bg-amber-50/70 border border-amber-200 p-3 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Award className="w-4 h-4 text-amber-600" />
                        <span className="font-bold text-slate-900 text-xs">
                          পয়েন্ট ব্যবহার করুন ({availablePoints} পয়েন্ট)
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        id="use-points"
                        checked={useRewardPoints}
                        onChange={(e) => {
                          setUseRewardPoints(e.target.checked);
                          if (e.target.checked) setRewardPointsToRedeem(maxAllowedPoints);
                        }}
                        className="w-4 h-4 text-indigo-600 rounded-sm"
                      />
                    </div>
                    {useRewardPoints && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex justify-between text-[11px] text-slate-600">
                          <span>ব্যবহৃত পয়েন্ট:</span>
                          <span className="font-bold text-amber-800">
                            {appliedPointsDiscount} পয়েন্ট (৳{appliedPointsDiscount} ছাড়)
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={maxAllowedPoints}
                          step={50}
                          value={rewardPointsToRedeem}
                          onChange={(e) => setRewardPointsToRedeem(Number(e.target.value))}
                          className="w-full accent-amber-600 cursor-pointer"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Payment Method Selector */}
                <div className="space-y-2">
                  <label className="block text-slate-700 font-semibold">পেমেন্ট মাধ্যম</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('cod');
                        trackMetaEvent('AddPaymentInfo', { payment_type: 'cod', value: grandTotal, currency: 'BDT' }).catch(() => {});
                        trackGaEvent('add_payment_info', { payment_type: 'cod', value: grandTotal, currency: 'BDT' }).catch(() => {});
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        paymentMethod === 'cod'
                          ? 'border-slate-900 bg-slate-900/5 font-bold text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <span className="block text-xs">ক্যাশ অন ডেলিভারি</span>
                      <span className="text-[10px] text-slate-500">হাতে পেয়ে টাকা দিন</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('bkash');
                        trackMetaEvent('AddPaymentInfo', { payment_type: 'bkash', value: grandTotal, currency: 'BDT' }).catch(() => {});
                        trackGaEvent('add_payment_info', { payment_type: 'bkash', value: grandTotal, currency: 'BDT' }).catch(() => {});
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        paymentMethod === 'bkash'
                          ? 'border-pink-600 bg-pink-50/80 font-bold text-pink-950'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <span className="block text-xs font-bold text-pink-600">বিকাশ (bKash)</span>
                      <span className="text-[10px] text-slate-500">অনলাইন পেমেন্ট</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('nagad');
                        trackMetaEvent('AddPaymentInfo', { payment_type: 'nagad', value: grandTotal, currency: 'BDT' }).catch(() => {});
                        trackGaEvent('add_payment_info', { payment_type: 'nagad', value: grandTotal, currency: 'BDT' }).catch(() => {});
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        paymentMethod === 'nagad'
                          ? 'border-orange-600 bg-orange-50/80 font-bold text-orange-950'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <span className="block text-xs font-bold text-orange-600">নগদ (Nagad)</span>
                      <span className="text-[10px] text-slate-500">মোবাইল ওয়ালেট</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('card');
                        trackMetaEvent('AddPaymentInfo', { payment_type: 'card', value: grandTotal, currency: 'BDT' }).catch(() => {});
                        trackGaEvent('add_payment_info', { payment_type: 'card', value: grandTotal, currency: 'BDT' }).catch(() => {});
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        paymentMethod === 'card'
                          ? 'border-slate-900 bg-slate-900/5 font-bold text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <span className="block text-xs font-bold">ভিসা / মাস্টারকার্ড</span>
                      <span className="text-[10px] text-slate-500">নিরাপদ কার্ড পেমেন্ট</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Full Bangla Order Summary & Confirm */}
              <div className="p-4 sm:p-5 border-t border-slate-200 bg-white space-y-3">
                <div className="text-xs font-bold text-slate-900">অর্ডার সামারি</div>
                <div className="space-y-1 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>পণ্যের মোট দাম</span>
                    <span className="font-mono tabular-nums">৳{subtotal.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>ডেলিভারি চার্জ ({city === 'Dhaka' ? 'ঢাকার ভেতরে' : 'ঢাকার বাইরে'})</span>
                    <span className={deliveryCharge === 0 ? 'text-emerald-600 font-bold' : 'font-mono tabular-nums'}>
                      {deliveryCharge === 0 ? 'ফ্রি' : `৳${deliveryCharge}`}
                    </span>
                  </div>
                  {couponDiscount > 0 && (
                    <div className="flex justify-between text-emerald-600 font-medium">
                      <span>কুপন ছাড় ({couponCode})</span>
                      <span className="font-mono tabular-nums">-৳{couponDiscount}</span>
                    </div>
                  )}
                  {appliedPointsDiscount > 0 && (
                    <div className="flex justify-between text-amber-600 font-medium">
                      <span>পয়েন্ট ছাড়</span>
                      <span className="font-mono tabular-nums">-৳{appliedPointsDiscount}</span>
                    </div>
                  )}
                </div>

                <div className="border-t border-slate-100 pt-2 flex justify-between items-center text-base font-black text-slate-900">
                  <span>সর্বমোট মূল্য</span>
                  <span className="text-xl font-mono tabular-nums">৳{grandTotal.toLocaleString()}</span>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 min-h-[46px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs transition-colors cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 min-h-[46px] bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl flex items-center justify-center gap-2 text-sm transition-all cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isSubmitting ? 'অর্ডার কনফার্ম হচ্ছে...' : `অর্ডার কনফার্ম করুন (৳${grandTotal.toLocaleString()})`}</span>
                  </button>
                </div>

                <p className="text-[11px] text-slate-500 text-center flex items-center justify-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>৭ দিনের রিপ্লেসমেন্ট ওয়ারেন্টি সহ নিরাপদ ডেলিভারি</span>
                </p>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
