import React, { useState, useEffect, useRef } from 'react';
import {
  ShoppingBag,
  Search,
  User,
  Heart,
  Truck,
  Gift,
  Award,
  Layers,
  ShieldAlert,
  ChevronDown,
  X,
  Phone,
  MessageCircle,
  ExternalLink,
  Menu,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { Category, Product, SupportContactSettings } from '../types';

interface NavbarProps {
  currentView: string;
  onNavigate: (view: string, param?: string) => void;
  onOpenCart: () => void;
  onOpenAuthModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentView, onNavigate, onOpenCart, onOpenAuthModal }) => {
  const { itemCount } = useCart();
  const { customer, staffUser, staffRole, logoutCustomer, logoutStaff } = useAuth();

  const [categories, setCategories] = useState<Category[]>([]);
  const [contact, setContact] = useState<SupportContactSettings | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchSuggestions, setSearchSuggestions] = useState<Product[]>([]);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCategoryMenuOpen, setIsCategoryMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.getCategories().then((res) => setCategories(res.categories || []));
    api.getContactSettings().then((res) => setContact(res.contact || null));
  }, []);

  useEffect(() => {
    if (searchQuery.trim().length > 1) {
      const timer = setTimeout(async () => {
        try {
          const res = await api.getProducts({ search: searchQuery.trim() });
          setSearchSuggestions(res.products.slice(0, 5));
        } catch {
          setSearchSuggestions([]);
        }
      }, 200);
      return () => clearTimeout(timer);
    } else {
      setSearchSuggestions([]);
    }
  }, [searchQuery]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setIsSearchOpen(false);
      onNavigate('shop', `search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 transition-all duration-200 shadow-xs">
      {/* Top Announcement & Fast Access Bar */}
      <div className="bg-slate-900 text-slate-300 text-xs py-1.5 px-4 hidden md:block">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              Dhaka Express Delivery (৳80) & Live GPS Parcel Tracking Active
            </span>
            <span className="text-slate-600">|</span>
            <span>Free Delivery on orders over ৳50,000</span>
          </div>
          <div className="flex items-center space-x-5 text-slate-300">
            {contact && (
              <a href={`tel:${contact.phoneNumber}`} className="flex items-center gap-1 hover:text-white transition-colors">
                <Phone className="w-3.5 h-3.5 text-emerald-400" />
                <span>{contact.phoneNumber}</span>
              </a>
            )}
            <button
              onClick={() => onNavigate('tracking')}
              className="flex items-center gap-1 hover:text-white transition-colors text-slate-300 cursor-pointer"
            >
              <Truck className="w-3.5 h-3.5 text-indigo-400" />
              <span>Track Order</span>
            </button>
            <button
              onClick={() => onNavigate('admin')}
              className="flex items-center gap-1.5 bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-200 border border-indigo-500/40 px-2 py-0.5 rounded-sm font-semibold transition-all cursor-pointer"
            >
              <ShieldAlert className="w-3 h-3 text-indigo-400" />
              <span>Admin Dashboard</span>
              {staffRole && <span className="text-[10px] bg-indigo-500 text-white px-1 rounded-sm">{staffRole.name}</span>}
            </button>
          </div>
        </div>
      </div>

      {/* Main Navbar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 text-slate-600 hover:text-slate-900 focus:outline-none"
            >
              <Menu className="w-6 h-6" />
            </button>
            <button
              onClick={() => onNavigate('home')}
              className="flex items-center gap-2 text-left group cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white font-black text-xl shadow-md shadow-indigo-200 group-hover:scale-105 transition-transform">
                S
              </div>
              <div>
                <span className="text-xl font-extrabold tracking-tight text-slate-900 flex items-center gap-1">
                  Suzit<span className="text-indigo-600">Mart</span>
                </span>
                <span className="block text-[10px] font-semibold text-slate-500 tracking-wider uppercase -mt-1">
                  Official Store & Tech
                </span>
              </div>
            </button>
          </div>

          {/* Search Bar with Autocomplete */}
          <div ref={searchRef} className="flex-1 max-w-xl relative hidden md:block">
            <form onSubmit={handleSearchSubmit} className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsSearchOpen(true);
                }}
                onFocus={() => setIsSearchOpen(true)}
                placeholder="Search genuine smartphones, ANC headphones, keychron, chargers..."
                className="w-full bg-slate-100/80 hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-full pl-11 pr-10 py-2 text-sm text-slate-900 placeholder:text-slate-500 transition-all outline-hidden focus:ring-2 focus:ring-indigo-100"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-3" />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </form>

            {/* Dropdown Suggestions */}
            {isSearchOpen && searchSuggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="p-2 border-b border-slate-100 bg-slate-50 flex items-center justify-between text-xs text-slate-600 font-medium">
                  <span>Product Suggestions</span>
                  <span>Press enter to see all</span>
                </div>
                <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                  {searchSuggestions.map((prod) => (
                    <div
                      key={prod.id}
                      onClick={() => {
                        setIsSearchOpen(false);
                        onNavigate('product', prod.slug);
                      }}
                      className="p-3 hover:bg-slate-50 flex items-center gap-3 cursor-pointer transition-colors"
                    >
                      <img src={prod.images[0]} alt={prod.name} className="w-12 h-12 object-cover rounded-lg border border-slate-200" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{prod.name}</p>
                        <p className="text-xs text-slate-500">
                          {prod.brandName} • <span className="text-emerald-700 font-medium">In Stock</span>
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-slate-900">৳{(prod.salePrice ?? prod.price).toLocaleString()}</p>
                        {prod.salePrice && (
                          <p className="text-xs text-slate-400 line-through">৳{prod.price.toLocaleString()}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="p-2.5 bg-indigo-50/60 text-center">
                  <button
                    onClick={handleSearchSubmit}
                    className="text-xs font-bold text-indigo-700 hover:text-indigo-800"
                  >
                    View all matching results for &ldquo;{searchQuery}&rdquo; →
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Actions: Wishlist, Rewards, Cart, Account */}
          <div className="flex items-center space-x-2 sm:space-x-4">
            {/* Rewards Pill */}
            <button
              onClick={() => onNavigate('rewards')}
              className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200/70 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Award className="w-4 h-4 text-amber-700" />
              <span>
                {customer ? `${customer.rewardPoints} Pts (${customer.tier})` : 'Rewards'}
              </span>
            </button>

            {/* Gift Center Button */}
            <button
              onClick={() => onNavigate('gifts')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-200/70 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Gift className="w-4 h-4 text-rose-700" />
              <span className="hidden sm:inline">Gift Center</span>
            </button>

            {/* Wishlist */}
            <button
              onClick={() => {
                if (!customer) onOpenAuthModal();
                else onNavigate('account', 'tab=wishlist');
              }}
              className="p-2 text-slate-700 hover:text-rose-600 rounded-full hover:bg-slate-100 transition-colors relative cursor-pointer"
              title="Wishlist"
            >
              <Heart className="w-5 h-5" />
              {customer && customer.wishlistProductIds.length > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-rose-500 text-white rounded-full text-[10px] font-bold flex items-center justify-center">
                  {customer.wishlistProductIds.length}
                </span>
              )}
            </button>

            {/* Cart Button */}
            <button
              onClick={onOpenCart}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white px-4 py-2 rounded-full font-semibold text-sm transition-all shadow-sm shadow-indigo-200 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Cart</span>
              <span className="w-5 h-5 bg-white text-indigo-600 rounded-full text-xs font-bold flex items-center justify-center">
                {itemCount}
              </span>
            </button>

            {/* User Account / Login */}
            <div className="relative">
              {customer ? (
                <div>
                  <button
                    onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                    className="flex items-center gap-2 p-1.5 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs">
                      {customer.name.charAt(0)}
                    </div>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-500 hidden sm:block" />
                  </button>

                  {isUserMenuOpen && (
                    <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-50 animate-in fade-in">
                      <div className="px-4 py-2 border-b border-slate-100">
                        <p className="text-sm font-bold text-slate-900">{customer.name}</p>
                        <p className="text-xs text-slate-500">{customer.phone}</p>
                        <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-amber-600">
                          <Award className="w-3.5 h-3.5" />
                          <span>{customer.tier} Member ({customer.rewardPoints} pts)</span>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onNavigate('account');
                        }}
                        className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        <User className="w-4 h-4 text-slate-400" />
                        <span>My Dashboard & Orders</span>
                      </button>
                      <button
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onNavigate('tracking');
                        }}
                        className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        <Truck className="w-4 h-4 text-slate-400" />
                        <span>Live Parcel Tracking</span>
                      </button>
                      <button
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onNavigate('gifts');
                        }}
                        className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        <Gift className="w-4 h-4 text-slate-400" />
                        <span>Free Gift Center</span>
                      </button>
                      <div className="border-t border-slate-100 my-1"></div>
                      <button
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          logoutCustomer();
                        }}
                        className="w-full text-left px-4 py-2 text-sm text-rose-600 hover:bg-rose-50"
                      >
                        Sign Out
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  onClick={onOpenAuthModal}
                  className="p-2 text-slate-700 hover:text-indigo-600 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
                  title="Sign In / Register"
                >
                  <User className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Secondary Category & Quick Navigation Bar */}
      <div className="bg-white border-t border-slate-100 hidden md:block">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <div className="flex items-center space-x-1">
            {/* Category Mega Dropdown Button */}
            <div className="relative">
              <button
                onClick={() => setIsCategoryMenuOpen(!isCategoryMenuOpen)}
                className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-800 hover:text-indigo-600 transition-colors cursor-pointer"
              >
                <Layers className="w-4 h-4 text-indigo-600" />
                <span>All Categories</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isCategoryMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isCategoryMenuOpen && (
                <div
                  onMouseLeave={() => setIsCategoryMenuOpen(false)}
                  className="absolute top-full left-0 w-72 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-50 animate-in fade-in"
                >
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => {
                        setIsCategoryMenuOpen(false);
                        onNavigate('shop', `category=${cat.slug}`);
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-slate-700 hover:bg-indigo-50 hover:text-indigo-600 flex items-center justify-between"
                    >
                      <span>{cat.name}</span>
                      <span className="text-xs text-slate-400">→</span>
                    </button>
                  ))}
                  <div className="border-t border-slate-100 mt-1 pt-1">
                    <button
                      onClick={() => {
                        setIsCategoryMenuOpen(false);
                        onNavigate('shop');
                      }}
                      className="w-full text-left px-4 py-2 text-xs font-bold text-indigo-600 hover:bg-indigo-50"
                    >
                      Browse Entire Catalog →
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Quick Nav Links */}
            <button
              onClick={() => onNavigate('home')}
              className={`px-3 py-2.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                currentView === 'home' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Home
            </button>
            <button
              onClick={() => onNavigate('shop')}
              className={`px-3 py-2.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                currentView === 'shop' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Shop All
            </button>
            <button
              onClick={() => onNavigate('shop', 'filter=flash')}
              className="px-3 py-2.5 text-xs font-semibold text-rose-600 hover:text-rose-700 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <span>⚡ Flash Deals</span>
            </button>
            <button
              onClick={() => onNavigate('gifts')}
              className={`px-3 py-2.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                currentView === 'gifts' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Free Gift Center
            </button>
            <button
              onClick={() => onNavigate('rewards')}
              className={`px-3 py-2.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                currentView === 'rewards' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Loyalty Rewards
            </button>
            <button
              onClick={() => onNavigate('blog')}
              className={`px-3 py-2.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                currentView === 'blog' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tech Journal
            </button>
            <button
              onClick={() => onNavigate('tracking')}
              className={`px-3 py-2.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                currentView === 'tracking' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Live Parcel Tracking
            </button>
            <button
              onClick={() => onNavigate('support')}
              className={`px-3 py-2.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                currentView === 'support' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Customer Support
            </button>
          </div>

          <div className="flex items-center space-x-3 text-xs text-slate-500 font-medium">
            {contact && (
              <a
                href={`https://wa.me/${contact.whatsappNumber.replace(/[^0-9]/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-emerald-600 hover:text-emerald-700 font-semibold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp Order</span>
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 pt-3 pb-6 space-y-3">
          <form onSubmit={handleSearchSubmit} className="relative mb-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products..."
              className="w-full bg-slate-100 rounded-full pl-10 pr-4 py-2 text-sm border border-slate-200"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          </form>

          <div className="grid grid-cols-2 gap-2 text-sm">
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('home');
              }}
              className="p-2 text-left bg-slate-50 rounded-lg font-medium text-slate-800"
            >
              Home
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('shop');
              }}
              className="p-2 text-left bg-slate-50 rounded-lg font-medium text-slate-800"
            >
              Shop Catalog
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('gifts');
              }}
              className="p-2 text-left bg-rose-50 text-rose-700 rounded-lg font-medium"
            >
              Gift Center
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('rewards');
              }}
              className="p-2 text-left bg-amber-50 text-amber-800 rounded-lg font-medium"
            >
              Rewards
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('tracking');
              }}
              className="p-2 text-left bg-indigo-50 text-indigo-700 rounded-lg font-medium"
            >
              Live Tracking
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('support');
              }}
              className="p-2 text-left bg-slate-50 rounded-lg font-medium text-slate-800"
            >
              Support
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('admin');
              }}
              className="p-2 text-left bg-indigo-900 text-white rounded-lg font-medium"
            >
              Admin Dashboard
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
