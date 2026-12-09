import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  LayoutGrid,
  Mail,
  Menu,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';

export interface HeaderMenuItem {
  id: string;
  label: string;
  view: string;
  isActive?: boolean;
  order?: number;
}

export interface FooterMenuItem {
  id: string;
  label: string;
  icon: string;
  action: string;
  isActive?: boolean;
  order?: number;
  isElevated?: boolean;
}

export interface MenuManagerProps {
  settings: Record<string, any> | null | undefined;
  onUpdateSettings?: (nextSettings: Record<string, any>) => void;
  notify?: (message: string) => void;
}

const DEFAULT_HEADER_MENUS: HeaderMenuItem[] = [
  { id: 'h1', label: 'All Products', view: 'shop', isActive: true, order: 1 },
  { id: 'h2', label: 'Free Gift Center', view: 'gifts', isActive: true, order: 2 },
  { id: 'h3', label: 'Journal / Blog', view: 'blog', isActive: true, order: 3 },
  { id: 'h4', label: 'Track Order', view: 'tracking', isActive: true, order: 4 },
];

const DEFAULT_FOOTER_MENUS: FooterMenuItem[] = [
  { id: 'f1', label: 'Home', icon: 'home', action: 'home', isActive: true, order: 1 },
  { id: 'f2', label: 'Shop', icon: 'shop', action: 'shop', isActive: true, order: 2 },
  { id: 'f3', label: 'Category', icon: 'category', action: 'category', isActive: true, order: 3 },
  { id: 'f4', label: 'Cart', icon: 'cart', action: 'cart', isActive: true, order: 4, isElevated: true },
  { id: 'f5', label: 'Gift', icon: 'gift', action: 'gifts', isActive: true, order: 5 },
  { id: 'f6', label: 'MyAccount', icon: 'user', action: 'account', isActive: true, order: 6 },
];

const ROUTE_PRESETS = [
  { label: 'Home Page', value: 'home' },
  { label: 'All Products / Shop', value: 'shop' },
  { label: 'Free Gift Center', value: 'gifts' },
  { label: 'Journal / Blog', value: 'blog' },
  { label: 'Track Order', value: 'tracking' },
  { label: 'My Account', value: 'account' },
  { label: 'Smartphones Category', value: 'shop?category=smartphones' },
  { label: 'Audio Category', value: 'shop?category=audio' },
  { label: 'Accessories Category', value: 'shop?category=accessories' },
  { label: 'Lifestyle Category', value: 'shop?category=lifestyle' },
];

const MOBILE_ICON_OPTIONS = [
  { value: 'home', label: 'Home' },
  { value: 'shop', label: 'Shop Bag' },
  { value: 'category', label: 'Category Grid' },
  { value: 'cart', label: 'Shopping Cart' },
  { value: 'gift', label: 'Gift Box' },
  { value: 'user', label: 'User Account' },
  { value: 'phone', label: 'Phone / Call' },
];

const MOBILE_ACTION_OPTIONS = [
  { value: 'home', label: 'Home (home)' },
  { value: 'shop', label: 'Shop (shop)' },
  { value: 'category', label: 'Category Scroll / Grid (category)' },
  { value: 'cart', label: 'Open Cart Drawer (cart)' },
  { value: 'gifts', label: 'Free Gift Center (gifts)' },
  { value: 'account', label: 'My Account (account)' },
  { value: 'tracking', label: 'Track Order (tracking)' },
  { value: 'blog', label: 'Tech Journal / Blog (blog)' },
];

export const MenuManager: React.FC<MenuManagerProps> = ({
  settings,
  onUpdateSettings,
  notify,
}) => {
  const [activeTab, setActiveTab] = useState<'header' | 'footer' | 'announcement'>('header');
  const [headerMenus, setHeaderMenus] = useState<HeaderMenuItem[]>(() =>
    Array.isArray(settings?.headerMenuItems) && settings.headerMenuItems.length > 0
      ? settings.headerMenuItems.map((m: any, i: number) => ({
          id: String(m?.id || `h-${i + 1}`),
          label: String(m?.label || ''),
          view: String(m?.view || 'shop'),
          isActive: m?.isActive !== false,
          order: Number(m?.order || i + 1),
        }))
      : DEFAULT_HEADER_MENUS
  );
  const [footerMenus, setFooterMenus] = useState<FooterMenuItem[]>(() =>
    Array.isArray(settings?.footerMenuItems) && settings.footerMenuItems.length > 0
      ? settings.footerMenuItems.map((m: any, i: number) => ({
          id: String(m?.id || `f-${i + 1}`),
          label: String(m?.label || ''),
          icon: String(m?.icon || 'shop'),
          action: String(m?.action || 'home'),
          isActive: m?.isActive !== false,
          order: Number(m?.order || i + 1),
          isElevated: Boolean(m?.isElevated),
        }))
      : DEFAULT_FOOTER_MENUS
  );
  const [announcementEnabled, setAnnouncementEnabled] = useState<boolean>(
    settings?.announcementEnabled !== undefined ? Boolean(settings.announcementEnabled) : true
  );
  const [announcementPromoTag, setAnnouncementPromoTag] = useState<string>(
    String(settings?.announcementPromoTag || 'PROMO')
  );
  const [announcementText, setAnnouncementText] = useState<string>(
    String(
      settings?.announcementText ||
        'Nationwide Express Delivery: ৳80 Dhaka | ৳130 Outside Dhaka! Free shipping on ৳5,000+'
    )
  );
  const [supportPhone, setSupportPhone] = useState<string>(
    String(settings?.supportPhone || '09612-345678')
  );
  const [supportEmail, setSupportEmail] = useState<string>(
    String(settings?.supportEmail || 'support@suzitmart.com.bd')
  );

  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!settings || dirty) return;
    if (Array.isArray(settings.headerMenuItems) && settings.headerMenuItems.length > 0) {
      setHeaderMenus(
        settings.headerMenuItems.map((m: any, i: number) => ({
          id: String(m?.id || `h-${i + 1}`),
          label: String(m?.label || ''),
          view: String(m?.view || 'shop'),
          isActive: m?.isActive !== false,
          order: Number(m?.order || i + 1),
        }))
      );
    }
    if (Array.isArray(settings.footerMenuItems) && settings.footerMenuItems.length > 0) {
      setFooterMenus(
        settings.footerMenuItems.map((m: any, i: number) => ({
          id: String(m?.id || `f-${i + 1}`),
          label: String(m?.label || ''),
          icon: String(m?.icon || 'shop'),
          action: String(m?.action || 'home'),
          isActive: m?.isActive !== false,
          order: Number(m?.order || i + 1),
          isElevated: Boolean(m?.isElevated),
        }))
      );
    }
    if (settings.announcementEnabled !== undefined) {
      setAnnouncementEnabled(Boolean(settings.announcementEnabled));
    }
    if (settings.announcementPromoTag !== undefined) {
      setAnnouncementPromoTag(String(settings.announcementPromoTag || ''));
    }
    if (settings.announcementText !== undefined) {
      setAnnouncementText(String(settings.announcementText || ''));
    }
    if (settings.supportPhone !== undefined) {
      setSupportPhone(String(settings.supportPhone || ''));
    }
    if (settings.supportEmail !== undefined) {
      setSupportEmail(String(settings.supportEmail || ''));
    }
  }, [settings, dirty]);

  const markDirty = () => {
    setDirty(true);
    setSavedNotice('');
    setErrorMsg('');
  };

  const addHeaderItem = () => {
    markDirty();
    setHeaderMenus((prev) => [
      ...prev,
      {
        id: `h-${Date.now()}`,
        label: 'New Menu Link',
        view: 'shop',
        isActive: true,
        order: prev.length + 1,
      },
    ]);
  };

  const updateHeaderItem = (id: string, patch: Partial<HeaderMenuItem>) => {
    markDirty();
    setHeaderMenus((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const moveHeaderItem = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= headerMenus.length) return;
    markDirty();
    setHeaderMenus((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next.map((it, idx) => ({ ...it, order: idx + 1 }));
    });
  };

  const removeHeaderItem = (id: string) => {
    markDirty();
    setHeaderMenus((prev) =>
      prev.filter((it) => it.id !== id).map((it, idx) => ({ ...it, order: idx + 1 }))
    );
  };

  const addFooterItem = () => {
    markDirty();
    setFooterMenus((prev) => [
      ...prev,
      {
        id: `f-${Date.now()}`,
        label: 'New Tab',
        icon: 'shop',
        action: 'shop',
        isActive: true,
        order: prev.length + 1,
        isElevated: false,
      },
    ]);
  };

  const updateFooterItem = (id: string, patch: Partial<FooterMenuItem>) => {
    markDirty();
    setFooterMenus((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const moveFooterItem = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= footerMenus.length) return;
    markDirty();
    setFooterMenus((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next.map((it, idx) => ({ ...it, order: idx + 1 }));
    });
  };

  const removeFooterItem = (id: string) => {
    markDirty();
    setFooterMenus((prev) =>
      prev.filter((it) => it.id !== id).map((it, idx) => ({ ...it, order: idx + 1 }))
    );
  };

  const resetDefaults = () => {
    markDirty();
    if (activeTab === 'header') {
      setHeaderMenus(DEFAULT_HEADER_MENUS);
    } else if (activeTab === 'footer') {
      setFooterMenus(DEFAULT_FOOTER_MENUS);
    } else {
      setAnnouncementEnabled(true);
      setAnnouncementPromoTag('PROMO');
      setAnnouncementText(
        'Nationwide Express Delivery: ৳80 Dhaka | ৳130 Outside Dhaka! Free shipping on ৳5,000+'
      );
      setSupportPhone('09612-345678');
      setSupportEmail('support@suzitmart.com.bd');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg('');
    setSavedNotice('');
    try {
      const cleanHeader = headerMenus
        .map((m, idx) => ({
          id: m.id || `h-${idx + 1}`,
          label: m.label.trim() || `Link ${idx + 1}`,
          view: m.view.trim() || 'shop',
          isActive: m.isActive !== false,
          order: idx + 1,
        }));
      const cleanFooter = footerMenus
        .map((m, idx) => ({
          id: m.id || `f-${idx + 1}`,
          label: m.label.trim() || `Tab ${idx + 1}`,
          icon: m.icon || 'shop',
          action: m.action || 'home',
          isActive: m.isActive !== false,
          order: idx + 1,
          isElevated: Boolean(m.isElevated),
        }));

      const payload = {
        ...(settings || {}),
        headerMenuItems: cleanHeader,
        footerMenuItems: cleanFooter,
        announcementEnabled,
        announcementPromoTag: announcementPromoTag.trim() || 'PROMO',
        announcementText: announcementText.trim(),
        supportPhone: supportPhone.trim() || '09612-345678',
        supportEmail: supportEmail.trim() || 'support@suzitmart.com.bd',
      };

      const res = await api.updateSettings(payload);
      const merged = {
        ...payload,
        ...(res?.settings && typeof res.settings === 'object' ? res.settings : {}),
      };

      onUpdateSettings?.(merged);
      setDirty(false);
      setSavedNotice('Header & Footer menu settings saved.');
      notify?.('✓ Header & Footer menu settings updated successfully.');
    } catch (err: any) {
      const msg = err?.message || 'Failed to save Header & Footer settings.';
      setErrorMsg(msg);
      notify?.(`✕ ${msg}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-zinc-200 rounded-2xl p-5 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-zinc-900 flex items-center gap-2">
            <Menu className="w-5 h-5 text-emerald-600" />
            <span>Header &amp; Footer Menu Builder</span>
          </h2>
          <p className="text-xs text-zinc-500 mt-1">
            Customize desktop header navigation links, mobile bottom bar tabs, announcement bar, and support contact info.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={resetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-xl transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Tab</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl">
          {errorMsg}
        </div>
      )}
      {savedNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="inline-flex flex-wrap gap-2 bg-zinc-100 p-1.5 rounded-xl">
        <button
          type="button"
          onClick={() => setActiveTab('header')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === 'header'
              ? 'bg-white text-zinc-900 shadow-xs'
              : 'text-zinc-600 hover:text-zinc-900'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span>Header Menu ({headerMenus.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('footer')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === 'footer'
              ? 'bg-white text-zinc-900 shadow-xs'
              : 'text-zinc-600 hover:text-zinc-900'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>Mobile Footer Nav ({footerMenus.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('announcement')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === 'announcement'
              ? 'bg-white text-zinc-900 shadow-xs'
              : 'text-zinc-600 hover:text-zinc-900'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Top Bar &amp; Footer Contact</span>
        </button>
      </div>

      {activeTab === 'header' && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-zinc-900">Desktop Header Navigation Links</h3>
              <p className="text-xs text-zinc-500">
                Shown in the storefront top navigation slider alongside product categories.
              </p>
            </div>
            <button
              type="button"
              onClick={addHeaderItem}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-zinc-900 hover:bg-zinc-800 rounded-xl cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Header Link</span>
            </button>
          </div>

          <div className="space-y-3">
            {headerMenus.map((item, idx) => (
              <div
                key={item.id}
                className={`p-4 rounded-xl border transition-colors ${
                  item.isActive !== false
                    ? 'bg-zinc-50 border-zinc-200'
                    : 'bg-zinc-100/70 border-zinc-200 opacity-60'
                }`}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                  <div className="lg:col-span-3 space-y-1">
                    <label className="block text-[11px] font-bold text-zinc-600">Menu Label</label>
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) => updateHeaderItem(item.id, { label: e.target.value })}
                      placeholder="e.g., All Products"
                      className="w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-900 font-semibold"
                    />
                  </div>

                  <div className="lg:col-span-3 space-y-1">
                    <label className="block text-[11px] font-bold text-zinc-600">Route Preset</label>
                    <select
                      value={ROUTE_PRESETS.some((p) => p.value === item.view) ? item.view : ''}
                      onChange={(e) => {
                        if (e.target.value) updateHeaderItem(item.id, { view: e.target.value });
                      }}
                      className="w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-900"
                    >
                      <option value="">Custom route...</option>
                      {ROUTE_PRESETS.map((preset) => (
                        <option key={preset.value} value={preset.value}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-3 space-y-1">
                    <label className="block text-[11px] font-bold text-zinc-600">Target View / Slug</label>
                    <input
                      type="text"
                      value={item.view}
                      onChange={(e) => updateHeaderItem(item.id, { view: e.target.value })}
                      placeholder="shop or shop?category=audio"
                      className="w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-900 font-mono"
                    />
                  </div>

                  <div className="lg:col-span-3 flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveHeaderItem(idx, -1)}
                      title="Move Up"
                      className="p-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5 text-zinc-700" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === headerMenus.length - 1}
                      onClick={() => moveHeaderItem(idx, 1)}
                      title="Move Down"
                      className="p-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5 text-zinc-700" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateHeaderItem(item.id, { isActive: item.isActive === false })}
                      title={item.isActive !== false ? 'Hide Item' : 'Show Item'}
                      className="p-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 cursor-pointer"
                    >
                      {item.isActive !== false ? (
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-zinc-400" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeHeaderItem(item.id)}
                      title="Remove Link"
                      className="p-2 rounded-lg border border-red-200 bg-white hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-600" />
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {headerMenus.length === 0 && (
              <div className="p-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-300 rounded-xl">
                No custom header links yet. Click "Add Header Link" or "Reset Tab" to restore defaults.
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'footer' && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-zinc-900">Mobile Bottom Footer Bar</h3>
              <p className="text-xs text-zinc-500">
                Displayed fixed at the bottom on mobile &amp; tablet viewports. Mark 1 center item (e.g., Cart) as Floating Circle.
              </p>
            </div>
            <button
              type="button"
              onClick={addFooterItem}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-zinc-900 hover:bg-zinc-800 rounded-xl cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Footer Tab</span>
            </button>
          </div>

          <div className="space-y-3">
            {footerMenus.map((item, idx) => (
              <div
                key={item.id}
                className={`p-4 rounded-xl border transition-colors ${
                  item.isActive !== false
                    ? 'bg-zinc-50 border-zinc-200'
                    : 'bg-zinc-100/70 border-zinc-200 opacity-60'
                }`}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                  <div className="lg:col-span-3 space-y-1">
                    <label className="block text-[11px] font-bold text-zinc-600">Tab Label</label>
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) => updateFooterItem(item.id, { label: e.target.value })}
                      placeholder="e.g., Home"
                      className="w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-900 font-semibold"
                    />
                  </div>

                  <div className="lg:col-span-2 space-y-1">
                    <label className="block text-[11px] font-bold text-zinc-600">Icon</label>
                    <select
                      value={item.icon}
                      onChange={(e) => updateFooterItem(item.id, { icon: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-900"
                    >
                      {MOBILE_ICON_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-3 space-y-1">
                    <label className="block text-[11px] font-bold text-zinc-600">Click Action</label>
                    <select
                      value={item.action}
                      onChange={(e) => updateFooterItem(item.id, { action: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-900"
                    >
                      {MOBILE_ACTION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-2 flex items-center gap-2 pb-1">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(item.isElevated)}
                        onChange={(e) => updateFooterItem(item.id, { isElevated: e.target.checked })}
                        className="rounded border-zinc-300 text-emerald-600"
                      />
                      <span>Center Circle</span>
                    </label>
                  </div>

                  <div className="lg:col-span-2 flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveFooterItem(idx, -1)}
                      title="Move Up"
                      className="p-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5 text-zinc-700" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === footerMenus.length - 1}
                      onClick={() => moveFooterItem(idx, 1)}
                      title="Move Down"
                      className="p-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5 text-zinc-700" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateFooterItem(item.id, { isActive: item.isActive === false })}
                      title={item.isActive !== false ? 'Hide Tab' : 'Show Tab'}
                      className="p-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 cursor-pointer"
                    >
                      {item.isActive !== false ? (
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-zinc-400" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFooterItem(item.id)}
                      title="Remove Tab"
                      className="p-2 rounded-lg border border-red-200 bg-white hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-600" />
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {footerMenus.length === 0 && (
              <div className="p-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-300 rounded-xl">
                No mobile bottom tabs configured. Click "Add Footer Tab" or "Reset Tab".
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'announcement' && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-zinc-100">
            <div>
              <h3 className="text-sm font-bold text-zinc-900">Top Announcement Bar</h3>
              <p className="text-xs text-zinc-500">
                Dark promo ribbon at the very top of desktop &amp; tablet pages.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-zinc-800 cursor-pointer bg-zinc-100 px-3 py-2 rounded-xl">
              <input
                type="checkbox"
                checked={announcementEnabled}
                onChange={(e) => {
                  markDirty();
                  setAnnouncementEnabled(e.target.checked);
                }}
                className="rounded border-zinc-300 text-emerald-600"
              />
              <span>{announcementEnabled ? 'Enabled' : 'Hidden'}</span>
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-zinc-700">Promo Badge Tag</label>
              <input
                type="text"
                value={announcementPromoTag}
                onChange={(e) => {
                  markDirty();
                  setAnnouncementPromoTag(e.target.value);
                }}
                placeholder="PROMO"
                className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-900 font-bold"
              />
            </div>

            <div className="lg:col-span-3 space-y-1.5">
              <label className="block text-xs font-bold text-zinc-700">Announcement Message</label>
              <input
                type="text"
                value={announcementText}
                onChange={(e) => {
                  markDirty();
                  setAnnouncementText(e.target.value);
                }}
                placeholder="Nationwide Express Delivery: ৳80 Dhaka | ৳130 Outside Dhaka!"
                className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-900"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-100 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-zinc-700">
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                <span>Header &amp; Footer Support Phone</span>
              </label>
              <input
                type="text"
                value={supportPhone}
                onChange={(e) => {
                  markDirty();
                  setSupportPhone(e.target.value);
                }}
                placeholder="09612-345678"
                className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-900 font-semibold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-zinc-700">
                <Mail className="w-3.5 h-3.5 text-emerald-600" />
                <span>Footer Support Email</span>
              </label>
              <input
                type="email"
                value={supportEmail}
                onChange={(e) => {
                  markDirty();
                  setSupportEmail(e.target.value);
                }}
                placeholder="support@suzitmart.com.bd"
                className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-900 font-semibold"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MenuManager;
