import React, { useState, useEffect } from 'react';
import { Award, Gift, Sparkles, Check, ArrowRight, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { RewardSettings } from '../types';

interface RewardsViewProps {
  onNavigate: (view: string, param?: string) => void;
  onOpenAuthModal: () => void;
}

export const RewardsView: React.FC<RewardsViewProps> = ({ onNavigate, onOpenAuthModal }) => {
  const { customer } = useAuth();
  const [settings, setSettings] = useState<RewardSettings | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    api.getRewardSettings().then((res) => setSettings(res.settings || null));
  }, []);

  const tiers = [
    {
      name: 'Bronze',
      spend: '৳0 - ৳50,000',
      badge: '🥉',
      multiplier: '1x Points (5 pts per ৳100)',
      perks: ['Standard loyalty rewards', 'Free tech gift eligibility', 'Priority email care'],
    },
    {
      name: 'Silver',
      spend: '৳50,000 - ৳150,000',
      badge: '🥈',
      multiplier: '1.25x Points (6.25 pts per ৳100)',
      perks: ['10% bonus voucher on birthdays', 'Free Dhaka standard delivery vouchers', 'Exclusive flash deals access'],
    },
    {
      name: 'Gold',
      spend: '৳150,000 - ৳300,000',
      badge: '🥇',
      multiplier: '1.5x Points (7.5 pts per ৳100)',
      perks: ['Free express Dhaka delivery on all orders', '14-day extended replacement guarantee', 'Direct hotline to Senior Concierge'],
    },
    {
      name: 'Platinum',
      spend: '৳300,000+',
      badge: '💎',
      multiplier: '2x Points (10 pts per ৳100)',
      perks: ['VIP hardware reservation', 'Zero-wait replacement replacement service', 'Dedicated personal tech account manager'],
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
      {/* Hero Banner */}
      <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-indigo-900 rounded-3xl p-8 sm:p-14 text-white shadow-xl flex flex-col md:flex-row items-center justify-between gap-8">
        <div className="space-y-4 max-w-xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase bg-white/20 backdrop-blur-xs text-white">
            <Award className="w-3.5 h-3.5" />
            SuzitMart Tech Club
          </span>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
            Earn Points. Unlock Free Tech. Level Up Your Gear.
          </h1>
          <p className="text-sm text-white/90 leading-relaxed">
            Every genuine smartphone, audiophile headphone, and mechanical keyboard purchase earns reward points. Redeem for checkout discounts or claim 100% free tech in our Gift Center!
          </p>
          <div className="flex gap-3 pt-2">
            <button
              onClick={() => onNavigate('gifts')}
              className="bg-white text-slate-900 hover:bg-slate-100 font-extrabold px-6 py-3.5 rounded-full text-xs shadow-lg transition-colors cursor-pointer"
            >
              Go to Free Gift Center →
            </button>
            <button
              onClick={() => onNavigate('shop')}
              className="bg-black/20 hover:bg-black/30 text-white font-bold px-6 py-3.5 rounded-full text-xs border border-white/30 transition-colors cursor-pointer"
            >
              Shop to Earn Points
            </button>
          </div>
        </div>

        {/* Customer Status Card */}
        <div className="w-full md:w-80 bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-6 text-center space-y-3 shrink-0">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-200">Your Membership</span>
          {customer ? (
            <div className="space-y-1">
              <span className="text-4xl font-black text-amber-300">{customer.rewardPoints}</span>
              <p className="text-xs text-white/80">Points Accumulated</p>
              <div className="pt-2">
                <span className="inline-block bg-white text-slate-900 text-xs font-black px-3 py-1 rounded-full shadow-sm">
                  {customer.tier} Tier Member
                </span>
              </div>
              <p className="text-[11px] text-amber-200/80 pt-1">
                Discount value: ৳{customer.rewardPoints} off at checkout
              </p>
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              <p className="text-xs text-white/80">Sign in with your phone to view points & tiers.</p>
              <button
                onClick={onOpenAuthModal}
                className="w-full bg-white text-slate-900 font-bold text-xs py-2.5 rounded-xl hover:bg-slate-100 transition-colors"
              >
                Log In with Phone
              </button>
            </div>
          )}
        </div>
      </div>

      {/* How It Works 3-Step Grid */}
      <div className="space-y-6">
        <h2 className="text-2xl font-black text-slate-900 text-center">How SuzitMart Rewards Work</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-3">
            <div className="w-12 h-12 bg-indigo-50 text-indigo-600 font-black text-lg rounded-2xl flex items-center justify-center mx-auto">
              1
            </div>
            <h3 className="font-extrabold text-base text-slate-900">Purchase Authentic Tech</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Order any genuine product on SuzitMart. You will automatically receive 5 points for every ৳100 spent on confirmed orders.
            </p>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-3">
            <div className="w-12 h-12 bg-amber-50 text-amber-600 font-black text-lg rounded-2xl flex items-center justify-center mx-auto">
              2
            </div>
            <h3 className="font-extrabold text-base text-slate-900">Rank Up Across Tiers</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Accumulated spending pushes you from Bronze to Silver, Gold, and Platinum, increasing your points earning multiplier up to 2x!
            </p>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-3">
            <div className="w-12 h-12 bg-emerald-50 text-emerald-600 font-black text-lg rounded-2xl flex items-center justify-center mx-auto">
              3
            </div>
            <h3 className="font-extrabold text-base text-slate-900">Redeem Cash or Gifts</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Use points directly at checkout (1 point = ৳1 discount), or claim 100% free tech items in our Gift Center!
            </p>
          </div>
        </div>
      </div>

      {/* Tier Breakdown Table */}
      <div className="space-y-6">
        <h2 className="text-2xl font-black text-slate-900 text-center">Loyalty Tiers & Benefits</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {tiers.map((t) => (
            <div
              key={t.name}
              className="bg-white rounded-3xl border border-slate-200 p-6 flex flex-col justify-between space-y-4 hover:border-indigo-500 hover:shadow-xl transition-all"
            >
              <div className="space-y-3">
                <div className="text-3xl">{t.badge}</div>
                <div>
                  <h3 className="text-lg font-black text-slate-900">{t.name}</h3>
                  <p className="text-xs text-slate-500 font-medium">{t.spend}</p>
                </div>
                <div className="p-2.5 bg-indigo-50 rounded-xl text-indigo-900 font-bold text-xs">
                  {t.multiplier}
                </div>
                <ul className="space-y-2 pt-2 text-xs text-slate-600">
                  {t.perks.map((p, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
