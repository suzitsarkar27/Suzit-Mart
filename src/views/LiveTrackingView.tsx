import React, { useState, useEffect } from 'react';
import {
  Truck,
  Search,
  MapPin,
  CheckCircle2,
  Clock,
  Phone,
  ShieldCheck,
  ExternalLink,
  Navigation,
  RefreshCw,
  Package,
} from 'lucide-react';
import { api } from '../services/api';
import { Order, OrderStatus } from '../types';

interface LiveTrackingViewProps {
  initialOrderNumber?: string;
  onNavigate: (view: string, param?: string) => void;
}

export const LiveTrackingView: React.FC<LiveTrackingViewProps> = ({ initialOrderNumber }) => {
  const [query, setQuery] = useState(initialOrderNumber || 'APX-2026-9041');
  const [order, setOrder] = useState<Order | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Simulated GPS rider coordinates that drift dynamically along the route
  const [riderCoords, setRiderCoords] = useState<{ lat: number; lng: number }>({
    lat: 23.7745,
    lng: 90.3854,
  });

  const fetchTracking = async (orderNum: string) => {
    if (!orderNum.trim()) return;
    setIsLoading(true);
    setErrorMessage('');
    try {
      const res = await api.getOrder(orderNum.trim());
      if (res.order) {
        setOrder(res.order);
        if (res.order.currentLocation) {
          setRiderCoords({
            lat: res.order.currentLocation.lat,
            lng: res.order.currentLocation.lng,
          });
        }
      } else {
        setErrorMessage(`No order found matching "${orderNum}".`);
      }
    } catch {
      setErrorMessage(`Order "${orderNum}" could not be retrieved.`);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (initialOrderNumber) {
      setQuery(initialOrderNumber);
      fetchTracking(initialOrderNumber);
    } else if (query) {
      fetchTracking(query);
    }
  }, [initialOrderNumber]);

  // Simulate rider live telemetry movement in Dhaka if order is in transit
  useEffect(() => {
    const activeStatus = String(order?.orderStatus || order?.status || '').toLowerCase();
    if (!order || (activeStatus !== 'shipped' && activeStatus !== 'out for delivery' && activeStatus !== 'out_for_delivery')) return;

    const interval = setInterval(() => {
      setRiderCoords((prev) => ({
        lat: prev.lat + (Math.random() - 0.48) * 0.0004,
        lng: prev.lng + (Math.random() - 0.48) * 0.0004,
      }));
    }, 3000);

    return () => clearInterval(interval);
  }, [order]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchTracking(query);
  };

  const steps: Array<{ status: OrderStatus; label: string; desc: string }> = [
    { status: 'Pending', label: 'Order Received', desc: 'Placed in queue' },
    { status: 'Confirmed', label: 'Confirmed', desc: 'Payment verified' },
    { status: 'Processing', label: 'Processing', desc: 'Packed with warranty seal' },
    { status: 'Shipped', label: 'Handed to Courier', desc: 'Assigned to delivery hub' },
    { status: 'Out for delivery', label: 'Out for Delivery', desc: 'Rider on the road' },
    { status: 'Delivered', label: 'Delivered', desc: 'Parcel safely received' },
  ];

  const getStepIndex = (st?: string): number => {
    const normalized = String(st || 'Confirmed').replace(/_/g, ' ').toLowerCase();
    const idx = steps.findIndex((s) => s.status.toLowerCase() === normalized);
    return idx >= 0 ? idx : 0;
  };

  const currentStepIdx = order ? getStepIndex(order.orderStatus || order.status) : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="text-center max-w-xl mx-auto space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
          <Truck className="w-6 h-6" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          Live Parcel & GPS Rider Tracking
        </h1>
        <p className="text-xs text-slate-500">
          Enter your order reference code or phone number to view live telemetry updates.
        </p>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="flex gap-2 max-w-md mx-auto pt-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. APX-2026-9041 or 01700112233"
              className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-3 py-2.5 text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-indigo-500 shadow-xs"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition-colors shadow-md shadow-indigo-200 cursor-pointer"
          >
            {isLoading ? 'Locating...' : 'Track'}
          </button>
        </form>

        {errorMessage && <p className="text-xs text-rose-600 font-medium">{errorMessage}</p>}
      </div>

      {order && (
        <div className="space-y-8 animate-in fade-in duration-200">
          {/* Top Status Card */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider">
                Order #{order.orderNumber}
              </span>
              <h2 className="text-xl font-black text-slate-900">
                Status:{' '}
                <span className="text-indigo-600 capitalize">
                  {order.orderStatus.replace(/_/g, ' ')}
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                Destination: {order.shippingAddress.street}, {order.shippingAddress.area}, {order.shippingAddress.city}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-[10px] text-slate-400 block font-semibold">Courier Partner</span>
                <span className="font-bold text-slate-800">{order.courierName || 'SuzitMart Logistics Direct'}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-[10px] text-slate-400 block font-semibold">Tracking Code</span>
                <span className="font-bold font-mono text-indigo-600">
                  {order.courierTrackingCode || 'SZT-TRK-7718'}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-[10px] text-slate-400 block font-semibold">Total Bill</span>
                <span className="font-black text-slate-900">৳{order.total.toLocaleString()}</span>
              </div>
            </div>
          </div>

          {/* Stepper Timeline */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
            <h3 className="font-black text-sm uppercase tracking-wider text-slate-900">
              Shipment Progress Milestones
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {steps.map((step, idx) => {
                const isPassed = idx <= currentStepIdx;
                const isCurrent = idx === currentStepIdx;

                return (
                  <div key={step.status} className="space-y-2 relative">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-xs transition-all ${
                        isPassed
                          ? 'bg-emerald-500 text-white shadow-md shadow-emerald-200'
                          : 'bg-slate-100 text-slate-400 border border-slate-200'
                      }`}
                    >
                      {isPassed ? <CheckCircle2 className="w-5 h-5" /> : idx + 1}
                    </div>
                    <div>
                      <h4
                        className={`text-xs font-bold leading-snug ${
                          isCurrent ? 'text-indigo-600' : isPassed ? 'text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {step.label}
                      </h4>
                      <p className="text-[10px] text-slate-400 mt-0.5">{step.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Map Telemetry + Live Events Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Interactive Live Map Canvas / Visualizer */}
            <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Navigation className="w-5 h-5 text-indigo-600 animate-pulse" />
                  <h3 className="font-bold text-sm text-slate-900">Live GPS Telemetry Stream (Dhaka Grid)</h3>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  <span>LAT: {riderCoords.lat.toFixed(4)} | LNG: {riderCoords.lng.toFixed(4)}</span>
                </div>
              </div>

              {/* Map Canvas Simulation */}
              <div className="relative aspect-video sm:aspect-21/9 bg-slate-900 rounded-2xl overflow-hidden border border-slate-800 shadow-inner flex items-center justify-center">
                {/* Visual stylized street grid svg */}
                <svg className="absolute inset-0 w-full h-full opacity-30" xmlns="http://www.w3.org/2000/svg">
                  <defs>
                    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#6366f1" strokeWidth="0.5" />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="url(#grid)" />
                  {/* Highway paths */}
                  <path d="M 50 180 Q 250 80, 500 200 T 900 120" fill="none" stroke="#4f46e5" strokeWidth="4" />
                  <path d="M 120 40 Q 300 220, 650 100 T 800 260" fill="none" stroke="#38bdf8" strokeWidth="3" />
                  <path d="M 350 20 L 400 300" fill="none" stroke="#10b981" strokeWidth="2" strokeDasharray="4 4" />
                </svg>

                {/* Warehouse Location Pin */}
                <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 text-center z-10">
                  <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-lg mx-auto border-2 border-white">
                    <Package className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] font-bold text-white bg-slate-950/80 px-2 py-0.5 rounded-md mt-1 block">
                    Central Warehouse (Tejgaon)
                  </span>
                </div>

                {/* Moving Rider Telemetry Marker */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center z-20 transition-all duration-1000">
                  <div className="relative">
                    <span className="animate-ping absolute -top-1 -left-1 inline-flex h-10 w-10 rounded-full bg-emerald-400 opacity-75"></span>
                    <div className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xl border-2 border-white">
                      <Truck className="w-4 h-4" />
                    </div>
                  </div>
                  <span className="text-[10px] font-black text-emerald-300 bg-slate-950/90 px-2.5 py-1 rounded-md mt-1.5 block shadow-md">
                    Rider: {order.deliveryAgentName || 'Biplob Hossain'} (Active)
                  </span>
                </div>

                {/* Destination Pin */}
                <div className="absolute bottom-1/4 right-1/4 -translate-x-1/2 -translate-y-1/2 text-center z-10">
                  <div className="w-8 h-8 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-lg mx-auto border-2 border-white">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] font-bold text-white bg-slate-950/80 px-2 py-0.5 rounded-md mt-1 block">
                    {order.shippingAddress.area} Destination
                  </span>
                </div>

                <div className="absolute bottom-3 left-4 z-20 text-[11px] text-slate-400 bg-slate-950/80 px-3 py-1.5 rounded-xl border border-slate-800">
                  Speed: <strong>32 km/h</strong> • Traffic: <strong>Normal</strong> • ETA: <strong>18 mins</strong>
                </div>
              </div>

              {/* Delivery Agent Profile Card */}
              {order.deliveryAgentName && (
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-indigo-600 text-white font-black flex items-center justify-center text-base">
                      {order.deliveryAgentName.charAt(0)}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{order.deliveryAgentName}</h4>
                      <p className="text-xs text-slate-500">
                        SuzitMart Verified Fleet Rider • Rating 4.98 ★
                      </p>
                    </div>
                  </div>

                  {order.deliveryAgentPhone && (
                    <a
                      href={`tel:${order.deliveryAgentPhone}`}
                      className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-colors shadow-sm"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call Rider ({order.deliveryAgentPhone})</span>
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Right: Detailed Activity Log */}
            <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
              <h3 className="font-bold text-sm text-slate-900 flex items-center justify-between">
                <span>Checkpoint Activity Log</span>
                <span className="text-xs text-slate-400">Chronological</span>
              </h3>

              <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
                {order.trackingEvents &&
                  order.trackingEvents.map((evt, idx) => (
                    <div key={idx} className="flex items-start gap-3 border-b border-slate-100 pb-3 last:border-0">
                      <div className="w-2 h-2 rounded-full bg-indigo-600 mt-1.5 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-800">{evt.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{evt.location}</p>
                        <span className="text-[10px] text-slate-400 mt-1 block">
                          {new Date(evt.timestamp).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>

              {/* Purchased Items in Parcel */}
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <h4 className="text-xs font-bold text-slate-900">Parcel Contents:</h4>
                <div className="space-y-2">
                  {order.items.map((item, i) => (
                    <div key={i} className="flex items-center justify-between text-xs text-slate-600">
                      <span className="truncate max-w-[200px]">
                        {item.name} {item.variantName ? `(${item.variantName})` : ''} × {item.quantity}
                      </span>
                      <span className="font-bold text-slate-800">৳{(item.price * item.quantity).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
