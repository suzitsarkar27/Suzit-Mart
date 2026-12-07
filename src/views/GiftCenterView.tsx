import React, { useState, useEffect } from 'react';
import {
  Gift,
  Award,
  Sparkles,
  CheckCircle2,
  Lock,
  ArrowRight,
  ShieldCheck,
  Tag,
  Package,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { GiftProduct, GiftRedemption } from '../types';

interface GiftCenterViewProps {
  onNavigate: (view: string, param?: string) => void;
  onOpenAuthModal: () => void;
}

export const GiftCenterView: React.FC<GiftCenterViewProps> = ({ onNavigate, onOpenAuthModal }) => {
  const { customer, refreshCustomer } = useAuth();

  const [gifts, setGifts] = useState<GiftProduct[]>([]);
  const [redemptions, setRedemptions] = useState<GiftRedemption[]>([]);
  const [isRedeeming, setIsRedeeming] = useState<string | null>(null);
  const [redemptionSuccess, setRedemptionSuccess] = useState<GiftRedemption | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    api.getGifts().then((res) => setGifts(res.gifts || []));
    api.getGiftRedemptions().then((res) => {
      if (customer) {
        setRedemptions(res.redemptions?.filter((r) => r.customerPhone === customer.phone) || []);
      }
    });
  }, [customer]);

  const userPoints = customer?.rewardPoints || 0;

  const handleRedeem = async (gift: GiftProduct) => {
    if (!customer) {
      onOpenAuthModal();
      return;
    }

    if (userPoints < gift.requiredPoints) {
      alert(`You need ${gift.requiredPoints - userPoints} more points to claim this free gift.`);
      return;
    }

    const confirmClaim = window.confirm(
      `Claim "${gift.name}" for ${gift.requiredPoints} points? Your updated balance will be ${userPoints - gift.requiredPoints} points.`
    );
    if (!confirmClaim) return;

    setIsRedeeming(gift.id);
    try {
      const res = await api.redeemGift(gift.id, customer.phone);
      if (res.success) {
        setRedemptionSuccess(res.redemption);
        setRedemptions((prev) => [res.redemption, ...prev]);
        await refreshCustomer();
        // Refresh gifts stock
        const gRes = await api.getGifts();
        setGifts(gRes.gifts || []);
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Redemption failed';
      alert(`Claim error: ${errorMsg}`);
    } finally {
      setIsRedeeming(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-violet-900 via-indigo-900 to-slate-900 rounded-3xl p-8 sm:p-12 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 max-w-2xl space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase bg-violet-500/30 text-violet-200 border border-violet-400/30">
            <Gift className="w-3.5 h-3.5 text-violet-300" />
            SuzitMart Exclusive Gift Vault
          </span>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white leading-tight">
            Free Hardware Gift Center
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Turn your SuzitMart Reward Points into 100% free authentic tech peripherals, braided cables, wireless chargers, and ergonomic accessories. Zero hidden shipping fees on active orders!
          </p>
        </div>

        {/* Customer Points Pill on Right */}
        <div className="mt-6 sm:mt-0 sm:absolute sm:top-12 sm:right-12 bg-white/10 backdrop-blur-md border border-white/20 p-5 rounded-2xl text-center min-w-[200px]">
          <span className="text-[11px] font-bold text-violet-200 uppercase tracking-wider block">
            Your Loyalty Balance
          </span>
          {customer ? (
            <div className="mt-1">
              <span className="text-3xl font-black text-amber-300">{customer.rewardPoints}</span>
              <span className="text-xs text-white/80 block mt-0.5">Points Available ({customer.tier} Tier)</span>
            </div>
          ) : (
            <div className="mt-2">
              <button
                onClick={onOpenAuthModal}
                className="bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-xs px-4 py-2 rounded-xl"
              >
                Log In to Check Points
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Success Modal / Banner if just redeemed */}
      {redemptionSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 flex items-start gap-4 animate-in fade-in">
          <div className="w-10 h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="flex-1 space-y-1">
            <h3 className="font-extrabold text-sm text-emerald-900">
              Congratulations! You claimed: {redemptionSuccess.giftName}
            </h3>
            <p className="text-xs text-emerald-700">
              Voucher Code: <strong className="font-mono bg-white px-2 py-0.5 rounded-sm border border-emerald-300">{redemptionSuccess.voucherCode}</strong>
            </p>
            <p className="text-xs text-emerald-600">
              This gift will be bundled automatically with your next shipment or can be claimed at our Dhaka Dhanmondi store.
            </p>
          </div>
          <button
            onClick={() => setRedemptionSuccess(null)}
            className="text-xs text-emerald-800 font-bold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Gifts Grid */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">Available Redeemable Tech Gifts</h2>
            <p className="text-xs text-slate-500">Every item is brand new, verified original, and dispatched with tamper-proof packaging</p>
          </div>
          <button
            onClick={() => onNavigate('rewards')}
            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
          >
            <span>How to earn points</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {gifts.map((gift) => {
            const isEligible = userPoints >= gift.requiredPoints && gift.stock > 0;
            const progressPercent = Math.min(100, (userPoints / gift.requiredPoints) * 100);

            return (
              <div
                key={gift.id}
                className={`bg-white rounded-3xl border p-5 flex flex-col justify-between transition-all ${
                  isEligible
                    ? 'border-indigo-400/60 shadow-lg ring-1 ring-indigo-100 hover:shadow-xl'
                    : 'border-slate-200 shadow-xs'
                }`}
              >
                <div>
                  <div className="relative aspect-video rounded-2xl overflow-hidden bg-slate-100 mb-4">
                    <img src={gift.image} alt={gift.name} className="w-full h-full object-cover" />
                    <span className="absolute top-3 left-3 bg-slate-900/90 backdrop-blur-xs text-amber-300 text-xs font-black px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-sm">
                      <Award className="w-3.5 h-3.5 text-amber-400" />
                      {gift.requiredPoints} Points
                    </span>
                    <span className="absolute bottom-3 right-3 bg-white/90 backdrop-blur-xs text-slate-800 text-[10px] font-bold px-2 py-0.5 rounded-md">
                      Stock: {gift.stock} left
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="font-extrabold text-base text-slate-900">{gift.name}</h3>
                    <p className="text-xs text-slate-500 leading-relaxed">{gift.description}</p>
                  </div>
                </div>

                {/* Progress bar towards gift */}
                <div className="pt-5 mt-4 border-t border-slate-100 space-y-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-500 font-medium">
                        {isEligible ? (
                          <span className="text-emerald-700 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Eligible to Claim!
                          </span>
                        ) : (
                          <span>Progress ({userPoints} / {gift.requiredPoints} pts)</span>
                        )}
                      </span>
                      {!isEligible && (
                        <span className="font-semibold text-rose-600">
                          Needs {gift.requiredPoints - userPoints} more
                        </span>
                      )}
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isEligible
                            ? 'bg-emerald-500'
                            : 'bg-gradient-to-r from-indigo-500 to-violet-500'
                        }`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>

                  <button
                    onClick={() => handleRedeem(gift)}
                    disabled={!isEligible || isRedeeming === gift.id || gift.stock <= 0}
                    className={`w-full py-3 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      isEligible
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-200'
                        : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {gift.stock <= 0 ? (
                      <span>Gift Out of Stock</span>
                    ) : isEligible ? (
                      <>
                        <Gift className="w-4 h-4" />
                        <span>{isRedeeming === gift.id ? 'Claiming Gift...' : 'Claim 100% Free Gift'}</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Earn {gift.requiredPoints - userPoints} More Points to Unlock</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Customer's Claimed Gift Vouchers */}
      {redemptions.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Package className="w-5 h-5 text-indigo-600" />
            <span>Your Claimed Gift Vouchers</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {redemptions.map((r) => (
              <div key={r.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between items-start">
                  <h4 className="font-bold text-xs text-slate-900">{r.giftName}</h4>
                  <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                    {r.status.toUpperCase()}
                  </span>
                </div>
                <div className="p-2 bg-white rounded-xl border border-dashed border-slate-300 font-mono text-xs font-bold text-indigo-700 text-center">
                  {r.voucherCode}
                </div>
                <p className="text-[10px] text-slate-400">
                  Claimed: {new Date(r.claimedAt).toLocaleDateString()}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
