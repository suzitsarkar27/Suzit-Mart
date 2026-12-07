import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Truck,
  RotateCcw,
  Headphones,
  Mail,
  Phone,
  MapPin,
  MessageCircle,
  ExternalLink,
} from 'lucide-react';
import { api } from '../services/api';
import { Category, SupportContactSettings } from '../types';

interface FooterProps {
  onNavigate: (view: string, param?: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [contact, setContact] = useState<SupportContactSettings | null>(null);

  useEffect(() => {
    api.getCategories().then((res) => setCategories(res.categories || []));
    api.getContactSettings().then((res) => setContact(res.contact || null));
  }, []);

  return (
    <footer className="bg-slate-950 text-slate-400 border-t border-slate-900 mt-20">
      {/* Guarantees Strip */}
      <div className="border-b border-slate-900 py-8 bg-slate-900/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-white text-sm font-bold">100% Authentic</h4>
                <p className="text-xs text-slate-400 mt-0.5">Direct from authorized global brands</p>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                <Truck className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-white text-sm font-bold">Live GPS Tracking</h4>
                <p className="text-xs text-slate-400 mt-0.5">Real-time parcel & rider telemetry</p>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
                <RotateCcw className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-white text-sm font-bold">7-Day Replacement</h4>
                <p className="text-xs text-slate-400 mt-0.5">Hassle-free hardware warranty</p>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center text-violet-400 shrink-0">
                <Headphones className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-white text-sm font-bold">AI & Agent Care</h4>
                <p className="text-xs text-slate-400 mt-0.5">24/7 intelligent concierge support</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Links */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-10">
          {/* Brand Col */}
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-500 to-violet-500 flex items-center justify-center text-white font-extrabold text-lg">
                S
              </div>
              <span className="text-xl font-black text-white tracking-tight">
                Suzit<span className="text-indigo-400">Mart</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
              Bangladesh&rsquo;s leading premium digital marketplace for authentic personal electronics, flagship smartphones, audiophile equipment, and mechanical peripherals with verified manufacturer warranties.
            </p>
            {contact && (
              <div className="space-y-2 text-xs text-slate-300 pt-2">
                <p className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span>{contact.physicalAddress}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span>{contact.phoneNumber} ({contact.supportHours})</span>
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span>{contact.email}</span>
                </p>
              </div>
            )}
          </div>

          {/* Quick Categories */}
          <div>
            <h4 className="text-white text-sm font-bold uppercase tracking-wider mb-4">Categories</h4>
            <ul className="space-y-2 text-xs">
              {categories.slice(0, 6).map((cat) => (
                <li key={cat.id}>
                  <button
                    onClick={() => onNavigate('shop', `category=${cat.slug}`)}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
              <li>
                <button
                  onClick={() => onNavigate('shop')}
                  className="text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer"
                >
                  View All Categories →
                </button>
              </li>
            </ul>
          </div>

          {/* Customer Service & Policies */}
          <div>
            <h4 className="text-white text-sm font-bold uppercase tracking-wider mb-4">Customer Care</h4>
            <ul className="space-y-2 text-xs">
              <li>
                <button onClick={() => onNavigate('tracking')} className="hover:text-white transition-colors cursor-pointer">
                  Track My Shipment
                </button>
              </li>
              <li>
                <button onClick={() => onNavigate('gifts')} className="hover:text-white transition-colors cursor-pointer">
                  Claim Free Gifts
                </button>
              </li>
              <li>
                <button onClick={() => onNavigate('rewards')} className="hover:text-white transition-colors cursor-pointer">
                  Loyalty Points & Tiers
                </button>
              </li>
              <li>
                <button onClick={() => onNavigate('page', 'shipping-policy')} className="hover:text-white transition-colors cursor-pointer">
                  Shipping & Courier Rates
                </button>
              </li>
              <li>
                <button onClick={() => onNavigate('page', 'returns-and-warranty')} className="hover:text-white transition-colors cursor-pointer">
                  Warranty & Return Policy
                </button>
              </li>
              <li>
                <button onClick={() => onNavigate('support')} className="hover:text-white transition-colors cursor-pointer">
                  Submit Support Ticket
                </button>
              </li>
            </ul>
          </div>

          {/* Connect & Payment Methods */}
          <div className="space-y-4">
            <h4 className="text-white text-sm font-bold uppercase tracking-wider mb-4">Direct Help</h4>
            {contact && (
              <div className="space-y-2.5">
                <a
                  href={`https://wa.me/${contact.whatsappNumber.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 bg-emerald-950/60 hover:bg-emerald-900 text-emerald-300 border border-emerald-800/60 px-3 py-2 rounded-xl text-xs font-semibold transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-400" />
                  <span>WhatsApp: {contact.whatsappNumber}</span>
                </a>
                <a
                  href={contact.messengerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 bg-blue-950/60 hover:bg-blue-900 text-blue-300 border border-blue-800/60 px-3 py-2 rounded-xl text-xs font-semibold transition-colors"
                >
                  <ExternalLink className="w-4 h-4 text-blue-400" />
                  <span>Facebook Messenger</span>
                </a>
              </div>
            )}

            <div className="pt-2">
              <span className="text-[11px] text-slate-500 block mb-2 font-medium">Supported Payment Channels</span>
              <div className="flex flex-wrap gap-1.5">
                <span className="px-2 py-1 rounded bg-slate-900 text-pink-400 font-bold text-[10px] border border-slate-800">
                  bKash
                </span>
                <span className="px-2 py-1 rounded bg-slate-900 text-orange-400 font-bold text-[10px] border border-slate-800">
                  Nagad
                </span>
                <span className="px-2 py-1 rounded bg-slate-900 text-blue-400 font-bold text-[10px] border border-slate-800">
                  Visa / Mastercard
                </span>
                <span className="px-2 py-1 rounded bg-slate-900 text-emerald-400 font-bold text-[10px] border border-slate-800">
                  Cash on Delivery
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Bar with SEO & Legal */}
      <div className="border-t border-slate-900 py-6 text-xs bg-slate-950 text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4">
          <p>© {new Date().getFullYear()} SuzitMart Ltd. All rights reserved. Dhaka, Bangladesh.</p>
          <div className="flex items-center space-x-4">
            <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="hover:text-slate-200 underline">
              XML Sitemap
            </a>
            <a href="/robots.txt" target="_blank" rel="noreferrer" className="hover:text-slate-200 underline">
              Robots.txt
            </a>
            <button onClick={() => onNavigate('admin')} className="text-slate-400 hover:text-indigo-400">
              Staff Portal
            </button>
            <button onClick={() => onNavigate('tracking')} className="text-slate-400 hover:text-emerald-400">
              Live Parcel Tracking
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
