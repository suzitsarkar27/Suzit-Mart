import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  ChevronRight,
  Columns,
  Cpu,
  Edit3,
  Eye,
  EyeOff,
  Gamepad2,
  Gift,
  Grid,
  Headphones,
  Home,
  Image as ImageIcon,
  Laptop,
  Layers,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Save,
  Search,
  Shirt,
  ShoppingBag,
  Sliders,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  Tv,
  Upload,
  Watch,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../services/api';
import type { Category, CategoryGridConfig } from '../types';

export const DEFAULT_CATEGORY_GRID_CONFIG: CategoryGridConfig = {
  layoutMode: 'slider',
  gridColumnsDesktop: 5,
  gridColumnsMobile: 3,
  maxItems: 0,
  cardStyle: 'icon_card',
  iconSize: 'md',
  showDescription: false,
  showProductCount: true,
  autoSliderEnabled: true,
  sliderSpeedSec: 26,
  pauseOnHover: true,
};

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Smartphone,
  Headphones,
  Laptop,
  Tv,
  Watch,
  Camera,
  Gamepad2,
  Shirt,
  Home,
  Sparkles,
  Gift,
  ShoppingBag,
  Tag,
  Package,
  Zap,
  Cpu,
  Layers,
};

const ICON_OPTIONS = Object.keys(ICON_MAP);

function resolveCategoryConfig(section?: any): CategoryGridConfig {
  const raw = section?.config || {};
  const desk = Number(raw.gridColumnsDesktop);
  const mob = Number(raw.gridColumnsMobile);
  const rawLayout =
    raw.layoutMode === 'grid' || raw.layoutMode === 'compact' || raw.layoutMode === 'slider'
      ? raw.layoutMode
      : 'slider';
  const autoSliderEnabled =
    raw.autoSliderEnabled !== undefined
      ? Boolean(raw.autoSliderEnabled)
      : rawLayout === 'slider';
  const rawSpeed = Number(raw.sliderSpeedSec);
  const sliderSpeedSec =
    Number.isFinite(rawSpeed) && rawSpeed >= 8 && rawSpeed <= 90 ? rawSpeed : 26;
  return {
    layoutMode: rawLayout,
    gridColumnsDesktop:
      desk === 3 || desk === 4 || desk === 5 || desk === 6 || desk === 8 ? desk : 5,
    gridColumnsMobile: mob === 2 || mob === 3 || mob === 4 ? mob : 3,
    maxItems: Math.max(0, Number(raw.maxItems) || 0),
    cardStyle:
      raw.cardStyle === 'tile_banner' || raw.cardStyle === 'minimal_circle'
        ? raw.cardStyle
        : 'icon_card',
    iconSize: raw.iconSize === 'sm' || raw.iconSize === 'lg' ? raw.iconSize : 'md',
    showDescription: Boolean(raw.showDescription),
    showProductCount: raw.showProductCount !== false,
    autoSliderEnabled,
    sliderSpeedSec,
    pauseOnHover: raw.pauseOnHover !== false,
  };
}

function getSmartFallbackIcon(cat: Partial<Category>) {
  if (cat.iconName && ICON_MAP[cat.iconName]) {
    return ICON_MAP[cat.iconName];
  }
  const text = `${cat.name || ''} ${cat.slug || ''}`.toLowerCase();
  if (text.includes('phone') || text.includes('mobile')) return Smartphone;
  if (text.includes('audio') || text.includes('sound') || text.includes('head')) return Headphones;
  if (text.includes('laptop') || text.includes('pc') || text.includes('comp')) return Laptop;
  if (text.includes('fashion') || text.includes('shirt') || text.includes('apparel')) return Shirt;
  if (text.includes('home') || text.includes('life')) return Home;
  if (text.includes('watch')) return Watch;
  if (text.includes('cam')) return Camera;
  if (text.includes('game')) return Gamepad2;
  if (text.includes('gift')) return Gift;
  return ShoppingBag;
}

async function fileToUploadDataUrl(file: File): Promise<string> {
  const isSvg =
    file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  if (!isSvg) return rawDataUrl;

  // Rasterize SVG safely into a crisp 256x256 PNG so server & browsers render uniformly
  return await new Promise<string>((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, 256, 256);
          ctx.drawImage(img, 0, 0, 256, 256);
          resolve(canvas.toDataURL('image/png'));
          return;
        }
      } catch {
        // Fallback below
      }
      resolve(rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

const CategoryIconMedia: React.FC<{
  category: Category;
  sizeClass: string;
  radiusClass: string;
  isTile?: boolean;
}> = ({ category, sizeClass, radiusClass, isTile }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [category.image]);

  const FallbackIcon = getSmartFallbackIcon(category);

  if (category.image && !imgFailed) {
    return (
      <div
        className={`${sizeClass} ${radiusClass} overflow-hidden bg-zinc-100 border border-zinc-200 flex items-center justify-center shrink-0`}
      >
        <img
          src={category.image}
          alt={category.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${radiusClass} bg-zinc-100 border border-zinc-200 text-zinc-700 flex items-center justify-center shrink-0 ${
        isTile ? 'bg-zinc-50' : ''
      }`}
    >
      <FallbackIcon className={isTile ? 'w-7 h-7 text-emerald-700' : 'w-6 h-6 text-emerald-700'} />
    </div>
  );
};

export interface CategoryShowcaseProps {
  section?: any;
  categories: Category[];
  products?: any[];
  onSelectCategory: (slug: string) => void;
  setCurrentView: (view: string) => void;
}

export const CategoryShowcase: React.FC<CategoryShowcaseProps> = ({
  section,
  categories,
  products = [],
  onSelectCategory,
  setCurrentView,
}) => {
  const cfg = resolveCategoryConfig(section);
  const [expanded, setExpanded] = useState(false);

  const activeCategories = useMemo(
    () =>
      [...(categories || [])]
        .filter((c) => c.isActive !== false)
        .sort((a, b) => (Number(a.displayOrder) || 999) - (Number(b.displayOrder) || 999)),
    [categories]
  );

  const productCountByCat = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products || []) {
      const cid = String(p.categoryId || '').trim();
      const cslug = String(p.categorySlug || '').trim().toLowerCase();
      if (cid) counts.set(cid, (counts.get(cid) || 0) + 1);
      if (cslug) counts.set(`slug:${cslug}`, (counts.get(`slug:${cslug}`) || 0) + 1);
    }
    return counts;
  }, [products]);

  const getProductCount = (cat: Category) => {
    const byId = productCountByCat.get(cat.id) || 0;
    const bySlug = productCountByCat.get(`slug:${String(cat.slug || '').toLowerCase()}`) || 0;
    return Math.max(byId, bySlug);
  };

  if (activeCategories.length === 0) return null;

  const hasCap = cfg.maxItems > 0 && activeCategories.length > cfg.maxItems;
  const visibleCategories =
    hasCap && !expanded ? activeCategories.slice(0, cfg.maxItems) : activeCategories;

  const iconSizeClass =
    cfg.iconSize === 'sm'
      ? 'w-12 h-12'
      : cfg.iconSize === 'lg'
      ? 'w-20 h-20'
      : 'w-16 h-16';

  const gridStyleVars = {
    '--sz-cat-cols-m': String(cfg.gridColumnsMobile),
    '--sz-cat-cols-t': String(Math.min(4, cfg.gridColumnsDesktop)),
    '--sz-cat-cols-d': String(cfg.gridColumnsDesktop),
  } as React.CSSProperties;

  const renderCategoryCard = (cat: Category, extraClass = '') => {
    const count = getProductCount(cat);
    const isSpan2 = cfg.layoutMode === 'grid' && cat.colSpan === 2;

    if (cfg.cardStyle === 'tile_banner') {
      return (
        <button
          key={cat.id}
          type="button"
          onClick={() => onSelectCategory(cat.slug)}
          className={`group text-left p-3.5 sm:p-4 bg-white border border-zinc-200 rounded-xl hover:border-emerald-600 hover:shadow-md transition-all cursor-pointer flex items-center gap-3.5 ${
            isSpan2 ? 'sz-cat-span-2' : ''
          } ${extraClass}`}
        >
          <CategoryIconMedia
            category={cat}
            sizeClass={cfg.iconSize === 'sm' ? 'w-12 h-12' : 'w-14 h-14'}
            radiusClass="rounded-xl"
            isTile
          />
          <div className="min-w-0 flex-1">
            {cat.badgeText && (
              <div className="text-[10px] font-bold text-emerald-700 mb-0.5 truncate">
                {cat.badgeText}
              </div>
            )}
            <h3 className="text-xs sm:text-sm font-bold text-zinc-900 group-hover:text-emerald-700 transition-colors truncate">
              {cat.name}
            </h3>
            {cfg.showProductCount && (
              <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                {count > 0 ? `${count}টি পণ্য` : 'কালেকশন দেখুন'}
              </p>
            )}
            {cfg.showDescription && cat.description && (
              <p className="text-[11px] text-zinc-400 mt-0.5 line-clamp-1">{cat.description}</p>
            )}
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-emerald-700 shrink-0" />
        </button>
      );
    }

    if (cfg.cardStyle === 'minimal_circle') {
      return (
        <button
          key={cat.id}
          type="button"
          onClick={() => onSelectCategory(cat.slug)}
          className={`group flex flex-col items-center text-center p-2.5 sm:p-3 rounded-xl hover:bg-zinc-50 transition-all cursor-pointer ${
            isSpan2 ? 'sz-cat-span-2' : ''
          } ${extraClass}`}
        >
          <div className="mb-2.5">
            <CategoryIconMedia category={cat} sizeClass={iconSizeClass} radiusClass="rounded-full" />
          </div>
          <h3 className="text-xs sm:text-sm font-bold text-zinc-900 group-hover:text-emerald-700 transition-colors line-clamp-1">
            {cat.name}
          </h3>
          {cfg.showProductCount && (
            <span className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
              {count > 0 ? `${count} পণ্য` : 'দেখুন'}
            </span>
          )}
        </button>
      );
    }

    // Default: crisp bordered icon_card
    return (
      <button
        key={cat.id}
        type="button"
        onClick={() => onSelectCategory(cat.slug)}
        className={`h-full group p-3.5 sm:p-4 bg-white border border-zinc-200 rounded-xl hover:border-emerald-600 hover:shadow-md transition-all cursor-pointer text-center flex flex-col items-center justify-center ${
          isSpan2 ? 'sz-cat-span-2' : ''
        } ${extraClass}`}
      >
        <div className="mb-2.5">
          <CategoryIconMedia category={cat} sizeClass={iconSizeClass} radiusClass="rounded-full" />
        </div>
        {cat.badgeText && (
          <span className="text-[10px] font-bold text-emerald-700 mb-0.5">{cat.badgeText}</span>
        )}
        <h3 className="text-xs sm:text-sm font-bold text-zinc-900 group-hover:text-emerald-700 transition-colors line-clamp-1 w-full">
          {cat.name}
        </h3>
        {cfg.showProductCount && (
          <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
            {count > 0 ? `${count}টি পণ্য` : 'ব্রাউজ করুন'}
          </p>
        )}
        {cfg.showDescription && cat.description && (
          <p className="text-[11px] text-zinc-400 mt-1 line-clamp-1 w-full">{cat.description}</p>
        )}
      </button>
    );
  };

  return (
    <section
      id="category-grid-section"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900">
            {section?.title || 'Categories'}
          </h2>
          {section?.subtitle && (
            <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">{section.subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-3">
          {hasCap && !cfg.autoSliderEnabled && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="text-xs font-bold text-zinc-700 hover:text-zinc-900 cursor-pointer whitespace-nowrap shrink-0"
            >
              {expanded ? 'কম দেখুন' : `সব দেখুন (${activeCategories.length})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => setCurrentView('shop')}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>All Categories</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {cfg.layoutMode === 'compact' ? (
        <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-2">
          {visibleCategories.map((cat) => (
            <div key={cat.id} className="shrink-0 w-36 sm:w-44">
              {renderCategoryCard(cat, 'w-full')}
            </div>
          ))}
        </div>
      ) : cfg.autoSliderEnabled ? (
        (() => {
          const base = Array.from(
            { length: Math.max(2, Math.ceil(8 / visibleCategories.length)) },
            () => visibleCategories
          ).flat();
          const items = [...base, ...base];
          const sliderTrackStyle = {
            ...gridStyleVars,
            '--sz-cat-speed': `${cfg.sliderSpeedSec}s`,
            animationDuration: `${cfg.sliderSpeedSec}s`,
          } as React.CSSProperties;
          return (
            <div
              className={`category-slider-viewport ${
                cfg.pauseOnHover ? 'sz-cat-pause-hover' : ''
              }`}
            >
              <div
                className="category-slider-track sz-cat-slider-track"
                style={sliderTrackStyle}
              >
                {items.map((cat, idx) => (
                  <div
                    key={`${cat.id}-${idx}`}
                    className="sz-cat-slider-item"
                    style={gridStyleVars}
                  >
                    {renderCategoryCard(cat, 'w-full')}
                  </div>
                ))}
              </div>
            </div>
          );
        })()
      ) : (
        <div className="sz-cat-grid" style={gridStyleVars}>
          {visibleCategories.map((cat) => renderCategoryCard(cat))}
        </div>
      )}
    </section>
  );
};

export interface CategoryManagerProps {
  sections: any[];
  categories: Category[];
  products?: any[];
  actorName?: string;
  onRefresh: () => void;
  notify?: (message: string) => void;
}

export const CategoryManager: React.FC<CategoryManagerProps> = ({
  sections,
  categories,
  products = [],
  actorName = 'Admin',
  onRefresh,
  notify,
}) => {
  const catSection = useMemo(
    () => (sections || []).find((s) => s.type === 'category_grid'),
    [sections]
  );

  const [gridConfig, setGridConfig] = useState<CategoryGridConfig>(() =>
    resolveCategoryConfig(catSection)
  );
  const [sectionTitle, setSectionTitle] = useState<string>(
    catSection?.title || 'Top Categories (ক্যাটাগরি)'
  );
  const [sectionSubtitle, setSectionSubtitle] = useState<string>(
    catSection?.subtitle || 'সব ক্যাটাগরি ব্রাউজ করুন ও পছন্দের পণ্য খুঁজুন'
  );
  const [localCats, setLocalCats] = useState<Category[]>([]);
  const [orderDirty, setOrderDirty] = useState(false);
  const [savingGrid, setSavingGrid] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [uploadingCardId, setUploadingCardId] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState('');
  const [bannerImage, setBannerImage] = useState('');
  const [iconName, setIconName] = useState('ShoppingBag');
  const [badgeText, setBadgeText] = useState('');
  const [parentId, setParentId] = useState('');
  const [colSpan, setColSpan] = useState<1 | 2>(1);
  const [displayOrder, setDisplayOrder] = useState<number>(1);
  const [isActive, setIsActive] = useState(true);
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDesc, setSeoDesc] = useState('');
  const [modalUploading, setModalUploading] = useState(false);
  const [savingModal, setSavingModal] = useState(false);
  const [modalError, setModalError] = useState('');

  const cardFileInputRef = useRef<HTMLInputElement | null>(null);
  const activeUploadTargetRef = useRef<Category | null>(null);

  useEffect(() => {
    setGridConfig(resolveCategoryConfig(catSection));
    if (catSection?.title) setSectionTitle(catSection.title);
    if (catSection?.subtitle !== undefined) setSectionSubtitle(catSection.subtitle || '');
  }, [catSection]);

  useEffect(() => {
    const sorted = [...(categories || [])].sort(
      (a, b) => (Number(a.displayOrder) || 999) - (Number(b.displayOrder) || 999)
    );
    setLocalCats(sorted);
    setOrderDirty(false);
  }, [categories]);

  const toast = (msg: string) => {
    if (notify) notify(msg);
  };

  const productCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products || []) {
      const cid = String(p.categoryId || '');
      const cs = String(p.categorySlug || '').toLowerCase();
      if (cid) map.set(cid, (map.get(cid) || 0) + 1);
      if (cs) map.set(`slug:${cs}`, (map.get(`slug:${cs}`) || 0) + 1);
    }
    return map;
  }, [products]);

  const filteredCats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return localCats;
    return localCats.filter(
      (c) =>
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.slug || '').toLowerCase().includes(q) ||
        String(c.description || '').toLowerCase().includes(q)
    );
  }, [localCats, searchQuery]);

  const persistSectionConfig = async (nextConfig: CategoryGridConfig, successMsg?: string) => {
    setSavingGrid(true);
    try {
      if (catSection?.id) {
        await api.updateHomepageSection(catSection.id, {
          title: sectionTitle.trim() || 'Categories',
          subtitle: sectionSubtitle.trim(),
          config: nextConfig,
          actor: actorName,
        });
      } else {
        const nextSections = [
          ...(sections || []),
          {
            id: 'sec-categories',
            type: 'category_grid',
            title: sectionTitle.trim() || 'Categories',
            subtitle: sectionSubtitle.trim(),
            displayOrder: 2,
            isEnabled: true,
            config: nextConfig,
          },
        ];
        await api.updateHomepageSections(nextSections, actorName);
      }
      toast(successMsg || '✓ Category Grid & Auto-Slider settings saved live.');
      onRefresh();
    } catch (err: any) {
      toast(err?.message || 'Failed to save category grid settings');
    } finally {
      setSavingGrid(false);
    }
  };

  const handleSaveGridSettings = async () => {
    await persistSectionConfig(gridConfig);
  };

  const handleToggleAutoSliderInstant = async () => {
    const nextEnabled = !gridConfig.autoSliderEnabled;
    const nextCfg: CategoryGridConfig = {
      ...gridConfig,
      autoSliderEnabled: nextEnabled,
      layoutMode: nextEnabled
        ? gridConfig.layoutMode === 'compact'
          ? 'slider'
          : 'slider'
        : 'grid',
    };
    setGridConfig(nextCfg);
    await persistSectionConfig(
      nextCfg,
      nextEnabled
        ? '✓ Category Auto-Slider animation turned ON!'
        : '✓ Category Auto-Slider turned OFF (Static Grid active).'
    );
  };

  const handleMoveCategory = (idx: number, dir: 'up' | 'down') => {
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= localCats.length) return;
    const copy = [...localCats];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    const reindexed = copy.map((c, i) => ({ ...c, displayOrder: i + 1 }));
    setLocalCats(reindexed);
    setOrderDirty(true);
  };

  const handleToggleColSpan = (cat: Category) => {
    const nextSpan: 1 | 2 = cat.colSpan === 2 ? 1 : 2;
    setLocalCats((prev) => prev.map((c) => (c.id === cat.id ? { ...c, colSpan: nextSpan } : c)));
    setOrderDirty(true);
  };

  const handleToggleActive = async (cat: Category) => {
    const nextActive = cat.isActive === false;
    try {
      await api.updateCategory(cat.id, { isActive: nextActive, actor: actorName });
      toast(`✓ "${cat.name}" is now ${nextActive ? 'Visible' : 'Hidden'}.`);
      onRefresh();
    } catch (err: any) {
      toast(err?.message || 'Failed to toggle category visibility');
    }
  };

  const handleSaveBatchOrder = async () => {
    setSavingOrder(true);
    try {
      await api.saveCategoriesBatch(localCats, actorName);
      setOrderDirty(false);
      toast('✓ Category grid sequence & spans saved.');
      onRefresh();
    } catch (err: any) {
      toast(err?.message || 'Failed to save category order');
    } finally {
      setSavingOrder(false);
    }
  };

  const handleTriggerDirectIconUpload = (cat: Category) => {
    activeUploadTargetRef.current = cat;
    if (cardFileInputRef.current) {
      cardFileInputRef.current.value = '';
      cardFileInputRef.current.click();
    }
  };

  const handleDirectCardFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetCat = activeUploadTargetRef.current;
    if (!file || !targetCat) return;

    setUploadingCardId(targetCat.id);
    try {
      const dataUrl = await fileToUploadDataUrl(file);
      const uploaded = await api.uploadImageFile(dataUrl, `cat-icon-${targetCat.slug || targetCat.id}`);
      const nextUrl = uploaded?.url;
      if (!nextUrl) throw new Error('Image upload returned no URL');
      await api.updateCategory(targetCat.id, { image: nextUrl, actor: actorName });
      toast(`✓ "${targetCat.name}" icon updated directly.`);
      onRefresh();
    } catch (err: any) {
      toast(err?.message || 'Failed to upload category icon');
    } finally {
      setUploadingCardId(null);
      activeUploadTargetRef.current = null;
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    try {
      await api.deleteCategory(cat.id);
      setConfirmDeleteId(null);
      toast(`✓ Category "${cat.name}" deleted.`);
      onRefresh();
    } catch (err: any) {
      toast(err?.message || 'Failed to delete category');
    }
  };

  const openAddModal = () => {
    setEditingCat(null);
    setName('');
    setSlug('');
    setDescription('');
    setImage('');
    setBannerImage('');
    setIconName('ShoppingBag');
    setBadgeText('');
    setParentId('');
    setColSpan(1);
    setDisplayOrder(localCats.length + 1);
    setIsActive(true);
    setSeoTitle('');
    setSeoDesc('');
    setModalError('');
    setModalOpen(true);
  };

  const openEditModal = (cat: Category) => {
    setEditingCat(cat);
    setName(cat.name || '');
    setSlug(cat.slug || '');
    setDescription(cat.description || '');
    setImage(cat.image || '');
    setBannerImage(cat.bannerImage || '');
    setIconName(cat.iconName || 'ShoppingBag');
    setBadgeText(cat.badgeText || '');
    setParentId(cat.parentId || '');
    setColSpan(cat.colSpan === 2 ? 2 : 1);
    setDisplayOrder(Number(cat.displayOrder) || 1);
    setIsActive(cat.isActive !== false);
    setSeoTitle(cat.seo?.title || '');
    setSeoDesc(cat.seo?.description || cat.seo?.metaDescription || '');
    setModalError('');
    setModalOpen(true);
  };

  const handleModalIconUpload = async (file: File, target: 'icon' | 'banner') => {
    setModalUploading(true);
    setModalError('');
    try {
      const dataUrl = await fileToUploadDataUrl(file);
      const uploaded = await api.uploadImageFile(
        dataUrl,
        `cat-${target}-${(slug || name || 'icon').replace(/[^a-zA-Z0-9_-]/g, '-')}`
      );
      if (!uploaded?.url) throw new Error('Upload failed');
      if (target === 'icon') {
        setImage(uploaded.url);
      } else {
        setBannerImage(uploaded.url);
      }
      toast(`✓ Category ${target === 'icon' ? 'icon' : 'banner'} uploaded.`);
    } catch (err: any) {
      setModalError(err?.message || 'Image upload failed');
    } finally {
      setModalUploading(false);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setModalError('ক্যাটাগরির নাম লিখুন (Category name is required).');
      return;
    }

    setSavingModal(true);
    setModalError('');
    const computedSlug =
      slug.trim() ||
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9\u0980-\u09ff-]+/g, '-')
        .replace(/^-+|-+$/g, '') ||
      `cat-${Date.now()}`;

    const payload: Partial<Category> & { actor?: string } = {
      name: name.trim(),
      slug: computedSlug,
      description: description.trim(),
      image: image.trim(),
      bannerImage: bannerImage.trim() || undefined,
      iconName,
      badgeText: badgeText.trim() || undefined,
      parentId: parentId || null,
      colSpan,
      displayOrder: Number(displayOrder) || localCats.length + 1,
      isActive,
      seo: {
        ...(editingCat?.seo || {}),
        title: seoTitle.trim() || `${name.trim()} | SuzitMart`,
        description: seoDesc.trim() || description.trim(),
        slug: computedSlug,
        robots: 'index, follow',
      },
      actor: actorName,
    };

    try {
      if (editingCat) {
        await api.updateCategory(editingCat.id, payload);
        toast(`✓ Category "${name.trim()}" updated.`);
      } else {
        await api.createCategory(payload);
        toast(`✓ New category "${name.trim()}" created.`);
      }
      setModalOpen(false);
      onRefresh();
    } catch (err: any) {
      setModalError(err?.message || 'Failed to save category');
    } finally {
      setSavingModal(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hidden input for direct 1-click icon upload from category cards */}
      <input
        ref={cardFileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml"
        className="hidden"
        onChange={handleDirectCardFilePicked}
      />

      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-zinc-900">
            Dynamic Category Grid & Icon Manager ({localCats.length})
          </h3>
          <p className="text-xs text-zinc-500">
            ক্যাটাগরি যোগ, এডিট, ডিলিট, সরাসরি আইকন আপলোড এবং হোমপেজ গ্রিড কলাম ডাইনামিকভাবে কন্ট্রোল করুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {orderDirty && (
            <button
              type="button"
              onClick={handleSaveBatchOrder}
              disabled={savingOrder}
              className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingOrder ? 'Saving...' : 'Save Order & Spans'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Category</span>
          </button>
        </div>
      </div>

      {/* Dynamic Grid System Configurator */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-emerald-600" />
            <h4 className="text-sm font-bold text-zinc-900">
              Storefront Category Grid &amp; Auto-Slider Controls
            </h4>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleAutoSliderInstant}
              disabled={savingGrid}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                gridConfig.autoSliderEnabled
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200 hover:bg-emerald-200'
                  : 'bg-zinc-100 text-zinc-700 border border-zinc-200 hover:bg-zinc-200'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>
                Auto-Slider: {gridConfig.autoSliderEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleSaveGridSettings}
              disabled={savingGrid}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingGrid ? 'Saving...' : 'Save Grid Settings'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block font-bold text-zinc-600 mb-1">Section Title</label>
            <input
              type="text"
              value={sectionTitle}
              onChange={(e) => setSectionTitle(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-900 focus:bg-white focus:border-emerald-600 outline-none"
            />
          </div>

          <div>
            <label className="block font-bold text-zinc-600 mb-1">Section Subtitle</label>
            <input
              type="text"
              value={sectionSubtitle}
              onChange={(e) => setSectionSubtitle(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-zinc-800 focus:bg-white focus:border-emerald-600 outline-none"
            />
          </div>

          <div>
            <label className="block font-bold text-zinc-600 mb-1">Layout Mode</label>
            <div className="grid grid-cols-3 gap-1 bg-zinc-100 p-1 rounded-xl">
              {(
                [
                  { id: 'slider', label: 'Auto Slide' },
                  { id: 'grid', label: 'Static Grid' },
                  { id: 'compact', label: 'Strip' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    setGridConfig((prev) => ({
                      ...prev,
                      layoutMode: m.id,
                      autoSliderEnabled: m.id === 'slider',
                    }))
                  }
                  className={`py-1.5 rounded-lg font-bold text-xs cursor-pointer transition-colors ${
                    gridConfig.layoutMode === m.id
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-bold text-zinc-600 mb-1">Card Visual Style</label>
            <select
              value={gridConfig.cardStyle}
              onChange={(e) =>
                setGridConfig((prev) => ({
                  ...prev,
                  cardStyle: e.target.value as CategoryGridConfig['cardStyle'],
                }))
              }
              className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-900 focus:bg-white outline-none"
            >
              <option value="icon_card">Icon Box Card</option>
              <option value="tile_banner">Wide Tile (Icon + Count)</option>
              <option value="minimal_circle">Minimal Circle Icon</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs pt-1">
          <div>
            <label className="block font-bold text-zinc-600 mb-1">
              Desktop Grid Columns ({gridConfig.gridColumnsDesktop})
            </label>
            <div className="flex items-center gap-1">
              {([3, 4, 5, 6, 8] as const).map((cols) => (
                <button
                  key={cols}
                  type="button"
                  onClick={() =>
                    setGridConfig((prev) => ({ ...prev, gridColumnsDesktop: cols }))
                  }
                  className={`flex-1 py-1.5 rounded-lg font-bold border cursor-pointer ${
                    gridConfig.gridColumnsDesktop === cols
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                  }`}
                >
                  {cols}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-bold text-zinc-600 mb-1">
              Mobile Columns ({gridConfig.gridColumnsMobile})
            </label>
            <div className="flex items-center gap-1">
              {([2, 3, 4] as const).map((cols) => (
                <button
                  key={cols}
                  type="button"
                  onClick={() =>
                    setGridConfig((prev) => ({ ...prev, gridColumnsMobile: cols }))
                  }
                  className={`flex-1 py-1.5 rounded-lg font-bold border cursor-pointer ${
                    gridConfig.gridColumnsMobile === cols
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                  }`}
                >
                  {cols}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-bold text-zinc-600 mb-1">
              Max Shown Initially (0 = All)
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setGridConfig((prev) => ({
                    ...prev,
                    maxItems: Math.max(0, prev.maxItems - 1),
                  }))
                }
                className="p-2 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 cursor-pointer"
                aria-label="Decrease max items"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="flex-1 text-center font-mono font-bold text-zinc-900">
                {gridConfig.maxItems === 0 ? 'All' : gridConfig.maxItems}
              </span>
              <button
                type="button"
                onClick={() =>
                  setGridConfig((prev) => ({
                    ...prev,
                    maxItems: Math.min(24, prev.maxItems + 1),
                  }))
                }
                className="p-2 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 cursor-pointer"
                aria-label="Increase max items"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-2">
            <div>
              <label className="block font-bold text-zinc-600 mb-1">Icon Size & Labels</label>
              <div className="flex items-center gap-1">
                {(['sm', 'md', 'lg'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setGridConfig((prev) => ({ ...prev, iconSize: sz }))}
                    className={`flex-1 py-1 rounded-lg font-bold uppercase text-[10px] border cursor-pointer ${
                      gridConfig.iconSize === sz
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-zinc-50 text-zinc-600 border-zinc-200'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-bold text-zinc-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gridConfig.showProductCount}
                  onChange={(e) =>
                    setGridConfig((prev) => ({ ...prev, showProductCount: e.target.checked }))
                  }
                  className="rounded border-zinc-300 text-emerald-600"
                />
                <span>Product Count</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gridConfig.showDescription}
                  onChange={(e) =>
                    setGridConfig((prev) => ({ ...prev, showDescription: e.target.checked }))
                  }
                  className="rounded border-zinc-300 text-emerald-600"
                />
                <span>Description</span>
              </label>
            </div>
          </div>
        </div>

        {/* Auto-Slider Animation Controls */}
        <div className="mt-3 pt-3 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-3 bg-zinc-50 px-3.5 py-2.5 rounded-xl text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 font-bold text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={gridConfig.autoSliderEnabled !== false}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  setGridConfig((prev) => ({
                    ...prev,
                    autoSliderEnabled: enabled,
                    layoutMode: enabled
                      ? 'slider'
                      : prev.layoutMode === 'slider'
                      ? 'grid'
                      : prev.layoutMode,
                  }));
                }}
                className="rounded border-zinc-300 text-emerald-600"
              />
              <span>Auto-Slider Animation Enabled</span>
            </label>

            <label className="inline-flex items-center gap-2 font-bold text-zinc-700 cursor-pointer">
              <input
                type="checkbox"
                checked={gridConfig.pauseOnHover !== false}
                disabled={gridConfig.autoSliderEnabled === false}
                onChange={(e) =>
                  setGridConfig((prev) => ({ ...prev, pauseOnHover: e.target.checked }))
                }
                className="rounded border-zinc-300 text-emerald-600"
              />
              <span>Pause on Mouse Hover</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-bold text-zinc-600">Animation Speed:</span>
            <select
              value={gridConfig.sliderSpeedSec || 26}
              disabled={gridConfig.autoSliderEnabled === false}
              onChange={(e) =>
                setGridConfig((prev) => ({
                  ...prev,
                  sliderSpeedSec: Number(e.target.value) || 26,
                }))
              }
              className="px-2.5 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs font-bold text-zinc-800 outline-none focus:border-emerald-600 cursor-pointer"
            >
              <option value={14}>Fast (14s)</option>
              <option value={20}>Brisk (20s)</option>
              <option value={26}>Balanced (26s)</option>
              <option value={38}>Smooth Slow (38s)</option>
              <option value={52}>Ultra Gentle (52s)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search categories..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-zinc-200 rounded-xl text-xs font-medium text-zinc-900 focus:border-emerald-600 outline-none"
          />
        </div>
        <span className="text-xs text-zinc-500">
          Direct Icon Upload: যেকোনো ক্যাটাগরির আইকনের উপরের ক্যামেরা/আপলোড বাটনে ক্লিক করেই সাথে সাথে আইকন বদলাতে পারবেন।
        </span>
      </div>

      {/* Categories List / Visual Grid */}
      {filteredCats.length === 0 ? (
        <div className="bg-white border border-dashed border-zinc-300 rounded-2xl p-10 text-center space-y-3">
          <Grid className="w-8 h-8 text-zinc-400 mx-auto" />
          <p className="text-sm font-bold text-zinc-800">কোনো ক্যাটাগরি পাওয়া যায়নি</p>
          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন ক্যাটাগরি যোগ করুন</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCats.map((cat) => {
            const globalIdx = localCats.findIndex((c) => c.id === cat.id);
            const pCount = Math.max(
              productCountMap.get(cat.id) || 0,
              productCountMap.get(`slug:${String(cat.slug || '').toLowerCase()}`) || 0
            );
            const isUploading = uploadingCardId === cat.id;

            return (
              <div
                key={cat.id}
                className={`bg-white border rounded-2xl p-4 flex flex-col justify-between gap-3 transition-shadow hover:shadow-md ${
                  cat.isActive === false ? 'border-zinc-200 opacity-70' : 'border-zinc-200'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  {/* Direct Icon Upload Tile */}
                  <div className="relative group shrink-0">
                    <CategoryIconMedia
                      category={cat}
                      sizeClass="w-16 h-16"
                      radiusClass="rounded-xl"
                    />
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => handleTriggerDirectIconUpload(cat)}
                      title="Direct Upload / Update Icon"
                      className="mt-1.5 w-full px-2 py-1 rounded-lg bg-zinc-100 hover:bg-emerald-600 text-zinc-700 hover:text-white text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    >
                      {isUploading ? (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      ) : (
                        <Upload className="w-3 h-3" />
                      )}
                      <span>{isUploading ? '...' : 'Icon'}</span>
                    </button>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold text-zinc-400">
                        #{globalIdx + 1} · /{cat.slug}
                      </span>
                      <span className="text-[10px] font-bold text-zinc-500 tabular-nums">
                        {pCount} products
                      </span>
                    </div>

                    <h4 className="text-sm font-black text-zinc-900 mt-0.5 truncate">
                      {cat.name}
                    </h4>

                    {cat.description ? (
                      <p className="text-xs text-zinc-500 mt-0.5 line-clamp-2">
                        {cat.description}
                      </p>
                    ) : (
                      <p className="text-xs text-zinc-400 mt-0.5 italic">No description</p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[10px] font-bold">
                      {cat.badgeText && (
                        <span className="text-emerald-700">{cat.badgeText} ·</span>
                      )}
                      <span className={cat.isActive === false ? 'text-red-600' : 'text-emerald-700'}>
                        {cat.isActive === false ? 'Hidden' : 'Visible'}
                      </span>
                      <span className="text-zinc-300">·</span>
                      <button
                        type="button"
                        onClick={() => handleToggleColSpan(cat)}
                        className="text-zinc-600 hover:text-zinc-900 cursor-pointer underline"
                        title="Toggle 1x or 2x column span in grid"
                      >
                        Width: {cat.colSpan === 2 ? '2x Wide' : '1x Normal'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Card Controls */}
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-100">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={globalIdx <= 0}
                      onClick={() => handleMoveCategory(globalIdx, 'up')}
                      title="Move Earlier"
                      className="p-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={globalIdx === -1 || globalIdx >= localCats.length - 1}
                      onClick={() => handleMoveCategory(globalIdx, 'down')}
                      title="Move Later"
                      className="p-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(cat)}
                      title={cat.isActive === false ? 'Show on storefront' : 'Hide from storefront'}
                      className="p-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 cursor-pointer"
                    >
                      {cat.isActive === false ? (
                        <EyeOff className="w-3.5 h-3.5 text-zinc-400" />
                      ) : (
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(cat)}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    {confirmDeleteId === cat.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat)}
                          className="px-2 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-lg bg-zinc-100 text-zinc-600 text-[11px] font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(cat.id)}
                        title="Delete Category"
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Category Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white border border-zinc-200 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl p-6">
            <div className="flex items-center justify-between pb-4 border-b border-zinc-100 mb-5">
              <div>
                <h3 className="text-lg font-black text-zinc-900">
                  {editingCat ? `Edit Category: ${editingCat.name}` : 'Create New Category'}
                </h3>
                <p className="text-xs text-zinc-500">
                  আইকন আপলোড, গ্রিড স্প্যান ও ক্যাটাগরির বিস্তারিত সেট করে সেভ করুন।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl hover:bg-zinc-100 text-zinc-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-4 text-xs">
              {modalError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">
                  {modalError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">
                    Category Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setName(val);
                      if (!editingCat) {
                        setSlug(
                          val
                            .toLowerCase()
                            .replace(/[^a-z0-9\u0980-\u09ff-]+/g, '-')
                            .replace(/^-+|-+$/g, '')
                        );
                      }
                    }}
                    placeholder="e.g. Smart Watches"
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-900 focus:bg-white focus:border-emerald-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">URL Slug</label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="smart-watches"
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-mono text-zinc-800 focus:bg-white focus:border-emerald-600 outline-none"
                  />
                </div>
              </div>

              {/* Direct Icon Upload + URL + Vector Icon Picker */}
              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-zinc-800 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-emerald-600" />
                    <span>Category Icon / Photo (Direct Upload)</span>
                  </span>

                  <label className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg font-bold cursor-pointer inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{modalUploading ? 'Uploading...' : 'Upload Icon File'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleModalIconUpload(f, 'icon');
                      }}
                    />
                  </label>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-xl bg-white border border-zinc-200 flex items-center justify-center overflow-hidden shrink-0">
                    {image ? (
                      <img
                        src={image}
                        alt={name || 'Category'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (() => {
                        const Ico = ICON_MAP[iconName] || ShoppingBag;
                        return <Ico className="w-7 h-7 text-emerald-600" />;
                      })()
                    )}
                  </div>
                  <div className="flex-1 space-y-1.5">
                    <input
                      type="text"
                      value={image}
                      onChange={(e) => setImage(e.target.value)}
                      placeholder="Paste image URL or upload a file directly"
                      className="w-full px-3 py-2 bg-white border border-zinc-200 rounded-xl text-zinc-800 outline-none focus:border-emerald-600"
                    />
                    {image && (
                      <button
                        type="button"
                        onClick={() => setImage('')}
                        className="text-[11px] font-bold text-red-600 hover:underline cursor-pointer"
                      >
                        Clear image (use vector icon below)
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <span className="block font-bold text-zinc-600 mb-1.5">
                    Fallback Vector Icon (used if no image or image fails)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ICON_OPTIONS.map((key) => {
                      const Ico = ICON_MAP[key];
                      const active = iconName === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setIconName(key)}
                          title={key}
                          className={`p-2 rounded-lg border cursor-pointer transition-colors ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-100'
                          }`}
                        >
                          <Ico className="w-4 h-4" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short Bangla or English description for this category..."
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-zinc-800 focus:bg-white focus:border-emerald-600 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">
                    Badge Kicker (Optional)
                  </label>
                  <input
                    type="text"
                    value={badgeText}
                    onChange={(e) => setBadgeText(e.target.value)}
                    placeholder="e.g. জনপ্রিয় / নতুন"
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-zinc-800 outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Grid Column Width</label>
                  <select
                    value={colSpan}
                    onChange={(e) => setColSpan(Number(e.target.value) === 2 ? 2 : 1)}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-800 outline-none"
                  >
                    <option value={1}>1 Column (Standard)</option>
                    <option value={2}>2 Columns (Featured Wide)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Display Order</label>
                  <input
                    type="number"
                    min={1}
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-800 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">
                    Parent Category (Optional)
                  </label>
                  <select
                    value={parentId}
                    onChange={(e) => setParentId(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-zinc-800 outline-none"
                  >
                    <option value="">Top-Level Category (None)</option>
                    {localCats
                      .filter((c) => !editingCat || c.id !== editingCat.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>

                <label className="inline-flex items-center gap-2 font-bold text-zinc-800 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-zinc-300 text-emerald-600"
                  />
                  <span>Active / Visible on Storefront</span>
                </label>
              </div>

              <details className="border border-zinc-200 rounded-xl p-3 bg-zinc-50/70">
                <summary className="font-bold text-zinc-700 cursor-pointer">
                  SEO Settings (Optional)
                </summary>
                <div className="space-y-3 mt-3">
                  <div>
                    <label className="block font-bold text-zinc-600 mb-1">SEO Title</label>
                    <input
                      type="text"
                      value={seoTitle}
                      onChange={(e) => setSeoTitle(e.target.value)}
                      placeholder="Category Page Title"
                      className="w-full px-3 py-2 bg-white border border-zinc-200 rounded-xl text-zinc-800 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-600 mb-1">Meta Description</label>
                    <textarea
                      rows={2}
                      value={seoDesc}
                      onChange={(e) => setSeoDesc(e.target.value)}
                      placeholder="Meta description for search engines..."
                      className="w-full px-3 py-2 bg-white border border-zinc-200 rounded-xl text-zinc-800 outline-none"
                    />
                  </div>
                </div>
              </details>

              <div className="flex items-center gap-3 pt-3 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 border border-zinc-200 rounded-xl font-bold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingModal || modalUploading}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl font-bold cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {savingModal
                      ? 'Saving...'
                      : editingCat
                      ? 'Save Changes'
                      : 'Create Category'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
