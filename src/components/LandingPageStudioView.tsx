import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code,
  Copy,
  Edit2,
  ExternalLink,
  Eye,
  FileCode2,
  Globe,
  Image as ImageIcon,
  Layers,
  Monitor,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import {
  LandingPage,
  LandingPageCodeFileInput,
  LandingPageLanguage,
  LandingPageTheme,
  Product,
} from '../types';
import { LandingPagePublicView } from './LandingPagePublicView';

interface LandingPageStudioViewProps {
  onOpenLiveUrl?: (slug: string, isDraft: boolean) => void;
}

type StudioTab = 'list' | 'studio';

interface StudioTurnLog {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  files?: string[];
}

const DEFAULT_IMAGES = [
  '/assets/images/lp_studio_flagship_hero.jpg',
  '/assets/images/lp_studio_lifestyle_banner.jpg',
  '/assets/images/lp_studio_gadget_detail.jpg',
  '/assets/images/lp_studio_box_kit.jpg',
];

const EMPTY_DRAFT: LandingPage = {
  id: '',
  slug: '',
  status: 'draft',
  title: 'New Item Offer Page',
  aiPrompt: '',
  language: 'bilingual',
  theme: 'daraz',
  linkedProductId: '',
  productName: 'New Flagship Item',
  productImage: DEFAULT_IMAGES[0],
  galleryImages: [...DEFAULT_IMAGES],
  galleryCaptions: [
    'Studio Hero Product Angle',
    'Daily Lifestyle & Active Performance',
    'Precision Design Details',
    'Complete Sealed Retail Box & Accessories',
  ],
  price: 2990,
  compareAtPrice: 3690,
  sku: 'SZT-NEW-01',
  heroEyebrow: 'Official SuzitMart Edition · 7-Day Replacement Warranty',
  heroHeadline: 'Premium Quality at Direct Offer Price — Nationwide Cash on Delivery.',
  heroSubheadline:
    'Describe any new product or campaign prompt in Bengali, Banglish, or English inside the AI Studio panel and generate every banner slide, gallery showcase, combo pricing tier, and COD form instantly.',
  primaryCtaLabel: 'Order Now with Cash on Delivery',
  offerNotice: '12–24 hour dispatch inside Dhaka (৳80) · 48–72 hours nationwide (৳130) · Open-box parcel verification.',
  flashCountdownHours: 14,
  heroSlides: [
    {
      badgeText: 'Flash Offer · Limited Stock',
      headline: 'Premium Quality at Direct Offer Price — Nationwide Cash on Delivery.',
      subheadline: 'Verified retail seal, 7-day replacement guarantee, and same-day Dhaka express courier dispatch.',
      imageUrl: DEFAULT_IMAGES[0],
      ctaLabel: 'Order Now with COD',
      highlightNote: 'Pay Cash, bKash, Nagad, or Card upon inspection',
    },
    {
      badgeText: 'Mobile & Travel Ready',
      headline: 'Built for everyday Bangladeshi commutes and heavy daily use.',
      subheadline: 'Engineered durability backed by SuzitMart serialized warranty invoice and rapid courier replacement.',
      imageUrl: DEFAULT_IMAGES[1],
      ctaLabel: 'Claim Offer Now',
      highlightNote: 'Dhaka 12–24h Express · Nationwide 48–72h',
    },
    {
      badgeText: 'Combo Savings Available',
      headline: 'Save extra when ordering 2x or 3x Combo Packs today.',
      subheadline: 'Unlock free express delivery and instant bundle discounts on multi-unit family packages.',
      imageUrl: DEFAULT_IMAGES[3],
      ctaLabel: 'View Bundle Prices',
      highlightNote: 'Free Delivery on 2x & 3x Packs',
    },
  ],
  pricingTiers: [
    {
      id: 'tier-1',
      name: 'Single Starter Pack',
      quantity: 1,
      price: 2990,
      compareAtPrice: 3690,
      badgeText: 'Single Unit',
      shippingLabel: 'Dhaka ৳80 · Nationwide ৳130',
      features: ['1x Official Sealed Unit', '7-Day Instant Replacement', 'Inspect Parcel Before Paying'],
      isPopular: false,
    },
    {
      id: 'tier-2',
      name: 'Duo Combo Offer',
      quantity: 2,
      price: 5490,
      compareAtPrice: 7380,
      badgeText: 'Most Popular · Best Value',
      shippingLabel: 'Free Nationwide Express Delivery',
      features: ['2x Official Sealed Units', 'Extra Instant Combo Savings', 'Priority Same-Day Dispatch'],
      isPopular: true,
    },
    {
      id: 'tier-3',
      name: 'Family 3-Unit Pack',
      quantity: 3,
      price: 7690,
      compareAtPrice: 11070,
      badgeText: 'Max Discount',
      shippingLabel: 'Free VIP Courier',
      features: ['3x Official Sealed Units', 'Highest Per-Unit Savings', 'Priority Customer Support'],
      isPopular: false,
    },
  ],
  proofMetrics: [
    { value: '24 Hours', label: 'Dhaka Dispatch', context: 'Inspect parcel before paying cash' },
    { value: '7 Days', label: 'Replacement Cover', context: 'Zero-hassle courier swap' },
    { value: '100%', label: 'Authentic Seal', context: 'Serialized warranty invoice included' },
    { value: 'COD / MFS', label: 'Flexible Payment', context: 'Pay Cash, bKash, Nagad, or Card' },
  ],
  capabilities: [
    {
      number: '01',
      title: 'Verified Quality Control',
      summary: 'Every unit is inspected before dispatch with original accessories and retail packaging intact.',
    },
    {
      number: '02',
      title: 'Fast Express Courier Network',
      summary: 'Automated Steadfast Courier tracking sends live parcel milestones straight to your phone.',
    },
    {
      number: '03',
      title: 'Transparent After-Sales Warranty',
      summary: 'Direct customer care and documented replacement policy protect every purchase.',
    },
    {
      number: '04',
      title: 'Instant Express Mobile Checkout',
      summary: 'Choose Single or Combo bundle and confirm your Cash on Delivery order in under 30 seconds.',
    },
  ],
  comparisonPoints: [
    { feature: 'Product Authenticity', standardOption: 'Unverified seller claims', thisItem: 'Verified & Serialized' },
    { feature: 'Payment Option', standardOption: 'Advance payment required', thisItem: 'Cash on Delivery / bKash / Nagad' },
    { feature: 'Replacement Guarantee', standardOption: 'No clear return window', thisItem: '7-Day Free Replacement' },
  ],
  testimonials: [
    {
      name: 'Ariful Islam',
      roleLocation: 'Mirpur, Dhaka',
      quote: 'Received within 18 hours of ordering. Packaging was sealed and matched every specification listed on the page.',
      outcome: 'Verified COD Delivery',
    },
    {
      name: 'Farhana Yasmin',
      roleLocation: 'Dhanmondi, Dhaka',
      quote: 'Ordered the 2-pack combo deal for family and got free delivery with sealed invoice inside the parcel.',
      outcome: 'Combo Pack Buyer',
    },
    {
      name: 'Sabbir Hossain',
      roleLocation: 'Sylhet Sadar',
      quote: 'Delivered within 48 hours outside Dhaka via Steadfast. Smooth mobile order process without calling anyone.',
      outcome: 'Outside Dhaka Express',
    },
  ],
  faqs: [
    {
      question: 'How long does delivery take?',
      answer: 'Inside Dhaka delivery completes within 12–24 hours; outside Dhaka takes 48–72 hours.',
    },
    {
      question: 'Can I check the parcel before paying?',
      answer: 'Yes, Cash on Delivery buyers may inspect external box seal condition upon delivery.',
    },
  ],
  seo: {
    title: 'New Item Offer | SuzitMart',
    description: 'Order directly with fast Cash on Delivery across Bangladesh.',
    ogImage: DEFAULT_IMAGES[0],
  },
  viewsCount: 0,
  ordersCount: 0,
  revenueTotal: 0,
  generatedByAi: false,
  renderMode: 'structured',
  customHtml: '',
  showNativeOrderForm: true,
  sourceFiles: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const STARTER_PROMPTS = [
  {
    label: 'Daraz Flash COD Offer',
    prompt:
      'Create a Daraz-style mobile-first flash offer landing page for Wireless ANC Earbuds at 2850 BDT (regular 3800 BDT) with 3 animated hero banners, feature highlights, combo bundle pricing, and Cash on Delivery checkout.',
    theme: 'daraz' as LandingPageTheme,
    language: 'bilingual' as LandingPageLanguage,
  },
  {
    label: 'Full বাংলা ক্রেতা পেজ',
    prompt:
      'বাংলাদেশি ক্রেতাদের জন্য স্মার্টওয়াচ প্রিমিয়াম অফার ল্যান্ডিং পেজ তৈরি করো — দাম ৩,৪৯০ টাকা (আগের দাম ৪,৫০০ টাকা), ৩টি ব্যানার স্লাইডার, প্রোডাক্ট গ্যালারি, কম্বো প্যাকেজ ও ক্যাশ অন ডেলিভারি ফর্ম থাকবে।',
    theme: 'daraz' as LandingPageTheme,
    language: 'bn' as LandingPageLanguage,
  },
  {
    label: 'Luxury Dark Hardware Drop',
    prompt:
      'Build an Obsidian dark flagship gadget launch page with comparison specs, studio gallery views, 3 bundle pricing tiers, and verified Dhaka express shipping.',
    theme: 'obsidian' as LandingPageTheme,
    language: 'en' as LandingPageLanguage,
  },
  {
    label: 'Paste / Upload HTML or React Code',
    prompt:
      '<section style="background:linear-gradient(135deg,#0f172a,#1e293b);color:#fff;padding:48px 20px;text-align:center;font-family:sans-serif">\n  <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:#f97316;font-size:12px;font-weight:700">FLASH OFFER ৳2,490</span>\n  <h1 style="font-size:32px;font-weight:800;margin:14px 0 8px">Pro Bass Wireless Neckband</h1>\n  <p style="color:#cbd5e1;max-width:520px;margin:0 auto 20px">40H battery backup, ENC crystal calling &amp; 24-hour Dhaka COD delivery.</p>\n  <a href="#order" style="display:inline-block;padding:12px 28px;background:#f97316;color:#fff;font-weight:700;border-radius:10px;text-decoration:none">Order Now — ৳2,490</a>\n</section>',
    theme: 'daraz' as LandingPageTheme,
    language: 'bilingual' as LandingPageLanguage,
  },
];

const QUICK_REFINE_CHIPS = [
  'Switch everything to natural Bangladeshi Bengali (বাংলা) copy',
  'Highlight Extra Combo Discount & Free Delivery on 2x/3x Pack',
  'Make hero banner headlines punchier for mobile Daraz shoppers',
  'Add urgent Eid / Flash Deal countdown messaging',
];

const ACCEPTED_CODE_EXTENSIONS = [
  '.html',
  '.htm',
  '.jsx',
  '.tsx',
  '.js',
  '.ts',
  '.css',
  '.txt',
  '.md',
  '.json',
  '.svg',
];

function looksLikeCodeSnippet(raw: string): boolean {
  const s = (raw || '').trim();
  if (!s) return false;
  return /(<!doctype\s+html|<html[\s>]|<head[\s>]|<body[\s>]|<section[\s>]|<div[\s>]|<style[\s>]|<script[\s>]|import\s+[\w*{},\s]+\s+from\s+['"]|export\s+(default\s+)?function\s+|return\s*\(\s*<|className\s*=)/i.test(
    s
  );
}

function formatBdt(amount: number): string {
  return `৳${Math.round(Number(amount) || 0).toLocaleString('en-US')}`;
}

export const LandingPageStudioView: React.FC<LandingPageStudioViewProps> = ({ onOpenLiveUrl }) => {
  const [subTab, setSubTab] = useState<StudioTab>('list');
  const [pages, setPages] = useState<LandingPage[]>([]);
  const [summary, setSummary] = useState<{
    totalPages: number;
    publishedCount: number;
    draftCount: number;
    totalViews: number;
    totalOrders: number;
    totalRevenue: number;
    avgConversionRate: number;
  } | null>(null);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // List filters
  const [listSearch, setListSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // AI Studio Vibe-Coding State
  const [draft, setDraft] = useState<LandingPage>(EMPTY_DRAFT);
  const [hasManualItemOverride, setHasManualItemOverride] = useState<boolean>(false);
  const [studioMessages, setStudioMessages] = useState<StudioTurnLog[]>([]);
  const [promptInput, setPromptInput] = useState<string>('');
  const [attachedCodeFiles, setAttachedCodeFiles] = useState<LandingPageCodeFileInput[]>([]);
  const [codeStrategy, setCodeStrategy] = useState<'auto' | 'exact_html' | 'ai_compile'>('auto');
  const [dragOverChat, setDragOverChat] = useState<boolean>(false);
  const [newGalleryUrl, setNewGalleryUrl] = useState<string>('');
  const [generatingAi, setGeneratingAi] = useState<boolean>(false);
  const [buildPhaseLabel, setBuildPhaseLabel] = useState<string>('');
  const [savingPage, setSavingPage] = useState<boolean>(false);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('mobile');
  const [editorSection, setEditorSection] = useState<'ai' | 'code' | 'banners' | 'pricing' | 'seo'>('ai');

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [lpRes, prodRes] = await Promise.all([
        api.getLandingPages(),
        api.getProducts({ status: 'active' }),
      ]);
      setPages(lpRes.landingPages || []);
      setSummary(lpRes.summary || null);
      setCatalogProducts(prodRes.products || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load landing pages.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSelectCatalogProduct = (productId: string) => {
    if (!productId) {
      setHasManualItemOverride(false);
      setDraft((d) => ({ ...d, linkedProductId: '' }));
      return;
    }
    const prod = catalogProducts.find((p) => p.id === productId);
    if (!prod) return;
    setHasManualItemOverride(true);
    const price = prod.salePrice ?? prod.price;
    const compareAt = prod.salePrice && prod.price > prod.salePrice ? prod.price : undefined;
    const gallery = Array.isArray(prod.images) && prod.images.length > 0 ? prod.images : [...DEFAULT_IMAGES];
    setDraft((d) => ({
      ...d,
      linkedProductId: prod.id,
      productName: prod.name,
      title: `${prod.name} Campaign`,
      slug: prod.slug || d.slug,
      price,
      compareAtPrice: compareAt,
      sku: prod.sku,
      productImage: gallery[0],
      galleryImages: gallery,
      heroHeadline: prod.name,
      heroSubheadline: prod.shortDescription || d.heroSubheadline,
    }));
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError('Image must be under 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (dataUrl) {
        setDraft((d) => ({
          ...d,
          productImage: dataUrl,
          galleryImages: [dataUrl, ...(d.galleryImages || []).filter((u) => u !== dataUrl)].slice(0, 6),
          heroSlides: (d.heroSlides || []).map((s, idx) =>
            idx === 0 ? { ...s, imageUrl: dataUrl } : s
          ),
          seo: { ...d.seo, ogImage: dataUrl },
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddGalleryUrl = () => {
    const clean = newGalleryUrl.trim();
    if (!clean) return;
    setDraft((d) => ({
      ...d,
      galleryImages: Array.from(new Set([...(d.galleryImages || []), clean])).slice(0, 6),
    }));
    setNewGalleryUrl('');
  };

  const handleCodeFileSelect = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    const incoming = Array.from(fileList);
    const validFiles: LandingPageCodeFileInput[] = [];
    for (const file of incoming) {
      const lower = file.name.toLowerCase();
      const hasAllowedExt = ACCEPTED_CODE_EXTENSIONS.some((ext) => lower.endsWith(ext));
      if (!hasAllowedExt) {
        setError(
          `Unsupported file "${file.name}". Upload HTML, JSX/TSX, JS/TS, CSS, SVG, Markdown, JSON, or TXT files.`
        );
        continue;
      }
      if (file.size > 120 * 1024) {
        setError(`"${file.name}" exceeds the 120 KB per-file limit.`);
        continue;
      }
      const content = await file.text();
      const language = lower.split('.').pop() || 'txt';
      validFiles.push({
        name: file.name,
        content,
        language,
      });
    }
    if (validFiles.length > 0) {
      setAttachedCodeFiles((prev) => {
        const merged = [...prev];
        for (const vf of validFiles) {
          const existingIdx = merged.findIndex((f) => f.name === vf.name);
          if (existingIdx >= 0) {
            merged[existingIdx] = vf;
          } else if (merged.length < 5) {
            merged.push(vf);
          }
        }
        return merged.slice(0, 5);
      });
    }
  };

  const handleRunAiPrompt = async (customText?: string, forceRefine?: boolean) => {
    const text = (customText ?? promptInput).trim();
    const hasAttachedFiles = attachedCodeFiles.length > 0;
    const isRefine =
      forceRefine !== undefined
        ? forceRefine
        : Boolean(draft.generatedByAi || studioMessages.length > 0 || (draft.renderMode === 'custom_code' && draft.customHtml?.trim()));

    if (
      !text &&
      !hasAttachedFiles &&
      !draft.aiPrompt.trim() &&
      !hasManualItemOverride &&
      !(draft.renderMode === 'custom_code' && draft.customHtml?.trim())
    ) {
      setError('Write a prompt, paste HTML/React code, or attach code files for AI Studio to build.');
      return;
    }

    const effectivePrompt =
      text ||
      (hasAttachedFiles
        ? `Create responsive landing page from attached code file(s): ${attachedCodeFiles.map((f) => f.name).join(', ')}`
        : draft.aiPrompt.trim() || `Create Daraz-style landing page for ${draft.productName} at ৳${draft.price}`);

    const isCodeWorkflow =
      hasAttachedFiles ||
      looksLikeCodeSnippet(effectivePrompt) ||
      (isRefine && draft.renderMode === 'custom_code' && Boolean(draft.customHtml?.trim()));

    setGeneratingAi(true);
    setError(null);
    setBuildPhaseLabel(
      isCodeWorkflow ? 'Parsing uploaded code & design structure...' : 'Understanding item & campaign prompt...'
    );

    const attachedFileNames = attachedCodeFiles.map((f) => f.name);
    setStudioMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        role: 'user',
        text: effectivePrompt.length > 420 ? `${effectivePrompt.slice(0, 420)}...` : effectivePrompt,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        files: attachedFileNames.length > 0 ? attachedFileNames : undefined,
      },
    ]);

    const t1 = window.setTimeout(
      () =>
        setBuildPhaseLabel(
          isCodeWorkflow
            ? 'Compiling responsive HTML/CSS/JS & preserving animations...'
            : 'Designing hero banner slider & mobile gallery...'
        ),
      1100
    );
    const t2 = window.setTimeout(
      () =>
        setBuildPhaseLabel(
          isCodeWorkflow
            ? 'Extracting pricing, SEO metadata & bridging COD checkout...'
            : 'Generating pricing bundles, FAQs & COD checkout...'
        ),
      2300
    );

    try {
      const res = await api.generateLandingPageAi({
        prompt: isRefine && draft.aiPrompt && !hasAttachedFiles ? draft.aiPrompt : effectivePrompt,
        productId: draft.linkedProductId || undefined,
        itemName: hasManualItemOverride ? draft.productName : undefined,
        price: hasManualItemOverride ? draft.price : undefined,
        compareAtPrice: hasManualItemOverride ? draft.compareAtPrice : undefined,
        sku: hasManualItemOverride ? draft.sku : undefined,
        productImage: hasManualItemOverride ? draft.productImage : undefined,
        galleryImages: hasManualItemOverride ? draft.galleryImages : undefined,
        language: draft.language,
        theme: draft.theme,
        refinementInstruction: isRefine ? effectivePrompt : undefined,
        currentDraft: isRefine ? draft : undefined,
        codeFiles: hasAttachedFiles ? attachedCodeFiles : undefined,
        codeStrategy: isCodeWorkflow ? codeStrategy : undefined,
      });

      if (res?.draft) {
        const nextDraft: LandingPage = {
          ...EMPTY_DRAFT,
          ...draft,
          ...res.draft,
          id: draft.id,
          viewsCount: draft.viewsCount || 0,
          ordersCount: draft.ordersCount || 0,
          revenueTotal: draft.revenueTotal || 0,
          createdAt: draft.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setDraft(nextDraft);
        setPromptInput('');
        setAttachedCodeFiles([]);

        const slideCount = nextDraft.heroSlides?.length || 0;
        const tierCount = nextDraft.pricingTiers?.length || 0;
        const galCount = nextDraft.galleryImages?.length || 0;
        const defaultAssistantMsg =
          nextDraft.renderMode === 'custom_code'
            ? `Built custom code landing page for "${nextDraft.productName}" (${formatBdt(nextDraft.price)}) using ${res.modelUsed}. Preview & edit code anytime in 02. Code/HTML.`
            : `Built "${nextDraft.productName}" (${formatBdt(nextDraft.price)}) with ${slideCount} banner slides, ${galCount} animated gallery photos, ${tierCount} pricing bundles, and ${nextDraft.theme.toUpperCase()} mobile layout using ${res.modelUsed}.`;

        setStudioMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: res.assistantMessage ? `${res.assistantMessage} (${res.modelUsed})` : defaultAssistantMsg,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        flashNotice(`AI Studio updated live preview with ${res.modelUsed}. Ready to Publish Live!`);
      }
    } catch (err: any) {
      setError(err?.message || 'Gemini AI generation failed.');
      setStudioMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: `Could not complete prompt: ${err?.message || 'Please try again.'}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      setBuildPhaseLabel('');
      setGeneratingAi(false);
    }
  };

  const handleSave = async (targetStatus?: 'draft' | 'published') => {
    setSavingPage(true);
    setError(null);
    try {
      const payload: Partial<LandingPage> = {
        ...draft,
        status: targetStatus || draft.status,
      };
      const res = await api.saveLandingPage(payload);
      if (res?.landingPage) {
        setDraft(res.landingPage);
        flashNotice(
          targetStatus === 'published'
            ? `Published live at /lp/${res.landingPage.slug}`
            : `Saved landing page "${res.landingPage.title}" as ${res.landingPage.status}.`
        );
        await loadData();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to save landing page.');
    } finally {
      setSavingPage(false);
    }
  };

  const handleEditPage = (lp: LandingPage) => {
    setDraft({
      ...EMPTY_DRAFT,
      ...lp,
      renderMode: lp.renderMode || (lp.customHtml ? 'custom_code' : 'structured'),
      customHtml: lp.customHtml || '',
      showNativeOrderForm: lp.showNativeOrderForm !== false,
      sourceFiles: lp.sourceFiles || [],
      galleryImages: lp.galleryImages?.length ? lp.galleryImages : [lp.productImage || DEFAULT_IMAGES[0]],
      heroSlides: lp.heroSlides?.length ? lp.heroSlides : EMPTY_DRAFT.heroSlides,
      pricingTiers: lp.pricingTiers?.length ? lp.pricingTiers : EMPTY_DRAFT.pricingTiers,
    });
    setHasManualItemOverride(true);
    setAttachedCodeFiles([]);
    setCodeStrategy('auto');
    setStudioMessages(
      lp.aiPrompt
        ? [
            {
              id: 'hist-1',
              role: 'user',
              text: lp.aiPrompt,
              timestamp: 'Saved',
              files: lp.sourceFiles?.map((sf) => sf.name),
            },
            {
              id: 'hist-2',
              role: 'assistant',
              text: `Loaded "${lp.title}" (${formatBdt(lp.price)}). Send a follow-up prompt, paste code, or attach updated code files below.`,
              timestamp: 'Ready',
            },
          ]
        : lp.renderMode === 'custom_code'
        ? [
            {
              id: 'hist-code-1',
              role: 'assistant',
              text: `Loaded custom code page "${lp.title}". Send AI refinement prompts, upload updated code files, or edit raw HTML in 02. Code/HTML.`,
              timestamp: 'Ready',
            },
          ]
        : []
    );
    setSubTab('studio');
    setEditorSection('ai');
  };

  const handleStartNew = () => {
    setDraft({
      ...EMPTY_DRAFT,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setHasManualItemOverride(false);
    setAttachedCodeFiles([]);
    setCodeStrategy('auto');
    setStudioMessages([]);
    setPromptInput('');
    setSubTab('studio');
    setEditorSection('ai');
  };

  const handleToggleStatus = async (lp: LandingPage) => {
    const nextStatus = lp.status === 'published' ? 'draft' : 'published';
    try {
      await api.toggleLandingPageStatus(lp.id, nextStatus);
      flashNotice(`Updated "${lp.title}" to ${nextStatus}.`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to update status.');
    }
  };

  const handleDuplicate = async (lp: LandingPage) => {
    try {
      const res = await api.duplicateLandingPage(lp.id);
      if (res.landingPage) {
        flashNotice(`Duplicated "${lp.title}" as "${res.landingPage.title}".`);
        await loadData();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to duplicate page.');
    }
  };

  const handleDelete = async (lp: LandingPage) => {
    try {
      await api.deleteLandingPage(lp.id);
      if (draft.id === lp.id) {
        setDraft(EMPTY_DRAFT);
      }
      flashNotice(`Deleted landing page "${lp.title}".`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete landing page.');
    }
  };

  const copyPageUrl = (lp: LandingPage) => {
    const url = `${window.location.origin}/lp/${lp.slug}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(lp.id);
    setTimeout(() => setCopiedId((p) => (p === lp.id ? null : p)), 2000);
  };

  const openPageUrl = (lp: LandingPage) => {
    const isDraft = lp.status !== 'published';
    if (onOpenLiveUrl) {
      onOpenLiveUrl(lp.slug, isDraft);
    } else {
      window.location.assign(`/lp/${encodeURIComponent(lp.slug)}${isDraft ? '?preview=1' : ''}`);
    }
  };

  const filteredPages = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return pages.filter((lp) => {
      if (statusFilter !== 'all' && lp.status !== statusFilter) return false;
      if (
        q &&
        !lp.title.toLowerCase().includes(q) &&
        !lp.productName.toLowerCase().includes(q) &&
        !lp.slug.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [pages, listSearch, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-zinc-900">
            AI Landing Page Studio
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            Prompt Gemini AI just like AI Studio to generate full mobile-responsive landing pages with banner sliders, animated product galleries, combo pricing tiers, and COD checkout.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg border border-zinc-200">
            <button
              type="button"
              onClick={() => setSubTab('list')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'list' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Created Pages List ({pages.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('studio')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'studio' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>AI Studio Workspace</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleStartNew}
            className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Item Page</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 1: CREATED LANDING PAGES LIST */}
      {/* ======================================================= */}
      {subTab === 'list' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">Total Landing Pages</div>
              <div className="mt-2 text-2xl font-bold font-mono text-zinc-900 tabular-nums">
                {summary?.totalPages ?? pages.length}
              </div>
              <div className="mt-1 text-xs text-zinc-500 tabular-nums">
                {summary?.publishedCount ?? 0} published · {summary?.draftCount ?? 0} draft
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">Landing Page Views</div>
              <div className="mt-2 text-2xl font-bold font-mono text-zinc-900 tabular-nums">
                {(summary?.totalViews || 0).toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-zinc-500">Tracked unique visits</div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">Attributed Orders</div>
              <div className="mt-2 text-2xl font-bold font-mono text-zinc-900 tabular-nums">
                {summary?.totalOrders || 0}
              </div>
              <div className="mt-1 text-xs text-emerald-700 font-semibold tabular-nums">
                {summary?.avgConversionRate || 0}% Avg Conv Rate
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">Landing Page Revenue</div>
              <div className="mt-2 text-2xl font-bold font-mono text-zinc-900 tabular-nums">
                {formatBdt(summary?.totalRevenue || 0)}
              </div>
              <div className="mt-1 text-xs text-zinc-500">Direct COD &amp; MFS checkouts</div>
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">All Created Landing Pages</h3>
                <p className="text-xs text-zinc-500">
                  Manage live URLs, refine designs inside AI Studio, duplicate for new offers, or inspect conversions.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="Search item, title or slug..."
                  className="px-3 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg"
                />
                <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg border border-zinc-200">
                  {(['all', 'published', 'draft'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md capitalize cursor-pointer ${
                        statusFilter === st
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={loadData}
                  disabled={loading}
                  className="p-1.5 border border-zinc-200 rounded-lg text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                  title="Refresh List"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500">
                    <th className="pb-2.5 font-semibold">Landing Page &amp; Item</th>
                    <th className="pb-2.5 font-semibold">Live Path</th>
                    <th className="pb-2.5 font-semibold text-right">Offer Price</th>
                    <th className="pb-2.5 font-semibold">Theme / Lang</th>
                    <th className="pb-2.5 font-semibold">Status</th>
                    <th className="pb-2.5 font-semibold text-right">Views / Orders / Rev</th>
                    <th className="pb-2.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 tabular-nums">
                  {filteredPages.length > 0 ? (
                    filteredPages.map((lp) => (
                      <tr key={lp.id} className="hover:bg-zinc-50">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={lp.productImage || DEFAULT_IMAGES[0]}
                              alt={lp.productName}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-lg object-cover border border-zinc-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-zinc-900 truncate max-w-[220px]">
                                {lp.title}
                              </div>
                              <div className="text-[11px] text-zinc-500 truncate max-w-[220px]">
                                {lp.productName}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] text-zinc-700 truncate max-w-[160px]">
                              /lp/{lp.slug}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyPageUrl(lp)}
                              className="p-1 text-zinc-400 hover:text-zinc-900 cursor-pointer"
                              title="Copy Landing Page URL"
                            >
                              {copiedId === lp.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-right font-mono font-semibold text-zinc-900">
                          {formatBdt(lp.price)}
                        </td>
                        <td className="py-3 pr-3 text-zinc-600 capitalize whitespace-nowrap">
                          {lp.theme} · {lp.language.toUpperCase()}
                          {lp.renderMode === 'custom_code' && (
                            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold normal-case">
                              Code HTML
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(lp)}
                            className={`text-xs font-semibold cursor-pointer hover:underline ${
                              lp.status === 'published' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {lp.status === 'published' ? 'Published' : 'Draft'}
                          </button>
                        </td>
                        <td className="py-3 pr-3 text-right font-mono text-zinc-700 whitespace-nowrap">
                          {lp.viewsCount || 0} views · {lp.ordersCount || 0} ord ·{' '}
                          <strong className="text-zinc-900">{formatBdt(lp.revenueTotal || 0)}</strong>
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openPageUrl(lp)}
                              className="px-2.5 py-1.5 border border-zinc-200 hover:bg-zinc-100 rounded-lg text-[11px] font-semibold text-zinc-800 cursor-pointer flex items-center gap-1"
                              title="Open Live Landing Page"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditPage(lp)}
                              className="px-2.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg text-[11px] font-semibold cursor-pointer flex items-center gap-1"
                              title="Edit & Refine in AI Studio"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>Studio</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicate(lp)}
                              className="p-1.5 border border-zinc-200 hover:bg-zinc-100 rounded-lg text-zinc-600 cursor-pointer"
                              title="Duplicate for New Item"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(lp)}
                              className="p-1.5 border border-zinc-200 hover:bg-rose-50 hover:text-rose-700 rounded-lg text-zinc-500 cursor-pointer"
                              title="Delete Landing Page"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-12 text-center space-y-3">
                        <p className="text-sm font-semibold text-zinc-700">
                          No landing pages match this filter yet.
                        </p>
                        <button
                          type="button"
                          onClick={handleStartNew}
                          className="px-4 py-2 bg-zinc-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Open AI Studio to Create First Page
                        </button>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 2: GOOGLE AI STUDIO WORKBENCH + LIVE PREVIEW */}
      {/* ======================================================= */}
      {subTab === 'studio' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT WORKBENCH RAIL */}
          <div className="xl:col-span-5 bg-white border border-zinc-200 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg border border-zinc-200 overflow-x-auto">
              {([
                ['ai', '01. AI Chat'],
                ['code', '02. Code/HTML'],
                ['banners', '03. Sliders'],
                ['pricing', '04. Price'],
                ['seo', '05. SEO'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setEditorSection(key)}
                  className={`flex-1 py-1.5 px-2 text-[11px] font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                    editorSection === key
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* 01. AI STUDIO CHAT-PROMPT WORKBENCH */}
            {editorSection === 'ai' && (
              <div
                className={`space-y-4 rounded-xl transition-colors ${
                  dragOverChat ? 'ring-2 ring-blue-500 bg-blue-50/40 p-2 -m-2' : ''
                }`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverChat(true);
                }}
                onDragLeave={() => setDragOverChat(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverChat(false);
                  handleCodeFileSelect(e.dataTransfer.files);
                }}
              >
                {/* Optional Catalog Item Link + Theme/Lang */}
                <div className="space-y-2.5">
                  <select
                    value={draft.linkedProductId || ''}
                    onChange={(e) => handleSelectCatalogProduct(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg cursor-pointer"
                  >
                    <option value="">Prompt-Only New Item (AI extracts name &amp; price automatically)</option>
                    {catalogProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        Link Catalog Item: {p.name} ({formatBdt(p.salePrice ?? p.price)})
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                        Design Preset
                      </label>
                      <select
                        value={draft.theme}
                        onChange={(e) => setDraft((d) => ({ ...d, theme: e.target.value as LandingPageTheme }))}
                        className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg cursor-pointer"
                      >
                        <option value="daraz">Daraz Mobile Festive</option>
                        <option value="obsidian">Obsidian Dark Studio</option>
                        <option value="editorial">Editorial Clean White</option>
                        <option value="cobalt">Cobalt Modern Retail</option>
                        <option value="emerald">Emerald Commerce</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                        Page Language
                      </label>
                      <select
                        value={draft.language}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, language: e.target.value as LandingPageLanguage }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg cursor-pointer"
                      >
                        <option value="bilingual">Bilingual (EN + বাংলা)</option>
                        <option value="bn">বাংলা (Full Bengali)</option>
                        <option value="en">English (Commercial)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Conversational Prompt Feed (like AI Studio) */}
                <div className="border border-zinc-200 rounded-xl bg-zinc-50 p-3 space-y-2.5 max-h-[240px] overflow-y-auto">
                  {studioMessages.length === 0 ? (
                    <div className="space-y-2.5">
                      <div className="text-xs font-semibold text-zinc-800">
                        Describe the product or paste / upload HTML, React, CSS &amp; JS code:
                      </div>
                      <p className="text-[11px] text-zinc-500 leading-relaxed">
                        Type any prompt, paste HTML/React code directly, or drag &amp; drop code files here. AI Studio renders your exact code design or compiles React components into a responsive live landing page with COD checkout.
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {STARTER_PROMPTS.map((sp) => (
                          <button
                            key={sp.label}
                            type="button"
                            onClick={() => {
                              setDraft((d) => ({ ...d, theme: sp.theme, language: sp.language }));
                              setPromptInput(sp.prompt);
                            }}
                            className="px-2.5 py-1 text-[11px] font-medium bg-white border border-zinc-200 hover:bg-zinc-100 text-zinc-800 rounded-md cursor-pointer"
                          >
                            {sp.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    studioMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-2.5 rounded-lg text-xs leading-relaxed ${
                          m.role === 'user'
                            ? 'bg-zinc-900 text-white ml-6'
                            : 'bg-white border border-zinc-200 text-zinc-800 mr-4'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] opacity-70 mb-1">
                          <span className="font-semibold">
                            {m.role === 'user' ? 'Admin Prompt' : 'AI Studio Build'}
                          </span>
                          <span>{m.timestamp}</span>
                        </div>
                        {m.files && m.files.length > 0 && (
                          <div className="flex flex-wrap gap-1 mb-1.5">
                            {m.files.map((fname) => (
                              <span
                                key={fname}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-mono"
                              >
                                <FileCode2 className="w-2.5 h-2.5" />
                                <span>{fname}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="whitespace-pre-wrap break-words">{m.text}</div>
                      </div>
                    ))
                  )}

                  {generatingAi && (
                    <div className="p-2.5 rounded-lg bg-white border border-blue-200 text-xs text-blue-800 font-medium flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>{buildPhaseLabel || 'Building landing page sections...'}</span>
                    </div>
                  )}
                </div>

                {/* One-Click Follow-Up Chips */}
                {studioMessages.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-zinc-500">Quick Follow-Up Edits</div>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_REFINE_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          disabled={generatingAi}
                          onClick={() => handleRunAiPrompt(chip, true)}
                          className="px-2 py-1 text-[11px] font-medium bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded-md cursor-pointer disabled:opacity-50"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Code File Attachments & Strategy Bar */}
                {(attachedCodeFiles.length > 0 ||
                  looksLikeCodeSnippet(promptInput) ||
                  draft.renderMode === 'custom_code') && (
                  <div className="p-2.5 rounded-lg bg-zinc-50 border border-zinc-200 space-y-2">
                    {attachedCodeFiles.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {attachedCodeFiles.map((f) => (
                          <div
                            key={f.name}
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white border border-zinc-200 text-[11px] font-mono text-zinc-800"
                          >
                            <FileCode2 className="w-3 h-3 text-blue-700 shrink-0" />
                            <span className="max-w-[140px] truncate">{f.name}</span>
                            <span className="text-[10px] text-zinc-400">
                              {Math.max(1, Math.round(f.content.length / 1024))}KB
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setAttachedCodeFiles((prev) => prev.filter((item) => item.name !== f.name))
                              }
                              className="text-zinc-400 hover:text-rose-600 cursor-pointer"
                              aria-label={`Remove ${f.name}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-zinc-600">Code Mode:</span>
                      <div className="flex items-center gap-1 p-0.5 bg-zinc-200/70 rounded-md">
                        {([
                          ['auto', 'Auto'],
                          ['exact_html', 'Exact HTML 1:1'],
                          ['ai_compile', 'AI Convert / React→HTML'],
                        ] as const).map(([mode, label]) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setCodeStrategy(mode)}
                            className={`px-2 py-1 text-[10px] font-semibold rounded cursor-pointer transition-colors ${
                              codeStrategy === mode
                                ? 'bg-white text-zinc-900 shadow-xs'
                                : 'text-zinc-600 hover:text-zinc-900'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* AI Prompt Composer Box */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-[11px] font-semibold text-zinc-800 cursor-pointer">
                      <Paperclip className="w-3.5 h-3.5 text-blue-700" />
                      <span>Attach Code File(s)</span>
                      <input
                        type="file"
                        multiple
                        accept={ACCEPTED_CODE_EXTENSIONS.join(',')}
                        onChange={(e) => {
                          handleCodeFileSelect(e.target.files);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                    <span className="text-[10px] text-zinc-400">
                      HTML, TSX/JSX, CSS, JS, SVG (or drag &amp; drop)
                    </span>
                  </div>

                  <textarea
                    rows={4}
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    placeholder={
                      studioMessages.length > 0
                        ? 'Ask AI Studio to refine layout, paste updated code, or describe edits...'
                        : 'Describe your product OR paste HTML / Tailwind / React TSX code directly here...'
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRunAiPrompt()}
                      disabled={generatingAi}
                      className="flex-1 py-2.5 px-4 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {generatingAi
                          ? 'Building Landing Page...'
                          : attachedCodeFiles.length > 0 || looksLikeCodeSnippet(promptInput)
                          ? 'Create Page From Code'
                          : studioMessages.length > 0
                          ? 'Send Prompt & Update Page'
                          : 'Build Landing Page with AI'}
                      </span>
                    </button>
                    {studioMessages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleRunAiPrompt(promptInput || draft.aiPrompt, false)}
                        disabled={generatingAi}
                        className="px-3 py-2.5 border border-zinc-300 hover:bg-zinc-50 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        title="Regenerate cleanly from scratch"
                      >
                        Rebuild
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 02. CODE / RAW HTML DIRECT EDITOR */}
            {editorSection === 'code' && (
              <div className="space-y-3.5 max-h-[540px] overflow-y-auto pr-1">
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-zinc-50 border border-zinc-200 rounded-lg">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-900">
                    <Code className="w-4 h-4 text-blue-700" />
                    <span>Render Mode</span>
                  </div>
                  <div className="flex items-center gap-1 p-0.5 bg-zinc-200/70 rounded-md">
                    <button
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, renderMode: 'custom_code' }))}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer ${
                        draft.renderMode === 'custom_code'
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'text-zinc-600'
                      }`}
                    >
                      Custom Code / HTML
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, renderMode: 'structured' }))}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer ${
                        draft.renderMode !== 'custom_code'
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'text-zinc-600'
                      }`}
                    >
                      Structured Visual
                    </button>
                  </div>
                </div>

                {draft.sourceFiles && draft.sourceFiles.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-600">
                    <span className="font-semibold">Source Files:</span>
                    {draft.sourceFiles.map((sf, i) => (
                      <span
                        key={`${sf.name}-${i}`}
                        className="px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 font-mono text-[10px]"
                      >
                        {sf.name}
                      </span>
                    ))}
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs font-medium text-zinc-800 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={draft.showNativeOrderForm !== false}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, showNativeOrderForm: e.target.checked }))
                    }
                    className="rounded border-zinc-300"
                  />
                  <span>Attach SuzitMart COD / bKash Order Form at Bottom</span>
                </label>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-900">
                      Live HTML / CSS / JS Code
                    </label>
                    <button
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, renderMode: 'custom_code' }))}
                      className="px-2.5 py-1 bg-zinc-900 text-white text-[11px] font-semibold rounded-md cursor-pointer"
                    >
                      Apply &amp; Preview Code
                    </button>
                  </div>
                  <textarea
                    rows={16}
                    value={draft.customHtml || ''}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        customHtml: e.target.value,
                        renderMode: e.target.value.trim() ? 'custom_code' : d.renderMode,
                      }))
                    }
                    placeholder="Paste full HTML document or section snippet here to render immediately in the live preview..."
                    className="w-full px-3 py-2.5 text-[11px] font-mono leading-relaxed bg-zinc-950 text-zinc-100 border border-zinc-800 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                  <p className="text-[11px] text-zinc-500">
                    Links or buttons targeting <code className="font-mono">#order</code>,{' '}
                    <code className="font-mono">#checkout</code>, or{' '}
                    <code className="font-mono">#lp-order-form</code> automatically scroll customers to the SuzitMart COD checkout form below.
                  </p>
                </div>
              </div>
            )}

            {/* 02. BANNER SLIDES & PRODUCT GALLERY */}
            {editorSection === 'banners' && (
              <div className="space-y-4 max-h-[520px] overflow-y-auto pr-1">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-900">Hero Photo &amp; Gallery Carousel</label>
                    <label className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer flex items-center gap-1">
                      <Upload className="w-3 h-3" />
                      <span>Upload Photo</span>
                      <input type="file" accept="image/*" onChange={handleUploadImage} className="hidden" />
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newGalleryUrl}
                      onChange={(e) => setNewGalleryUrl(e.target.value)}
                      placeholder="Paste image URL to add to gallery slider..."
                      className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleAddGalleryUrl}
                      className="px-3 py-1.5 bg-zinc-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Add
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {(draft.galleryImages || []).map((img, idx) => (
                      <div key={idx} className="relative group rounded-lg overflow-hidden border border-zinc-200 aspect-[4/3]">
                        <img src={img} alt={`Gallery ${idx + 1}`} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((d) => {
                              const next = d.galleryImages.filter((_, i) => i !== idx);
                              return {
                                ...d,
                                galleryImages: next,
                                productImage: next[0] || DEFAULT_IMAGES[0],
                              };
                            })
                          }
                          className="absolute top-1 right-1 p-1 rounded bg-black/70 text-white text-[10px] cursor-pointer"
                          title="Remove"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-zinc-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-900">
                      Hero Banner Slides ({(draft.heroSlides || []).length})
                    </span>
                    <ImageIcon className="w-3.5 h-3.5 text-zinc-400" />
                  </div>
                  {(draft.heroSlides || []).map((slide, sIdx) => (
                    <div key={sIdx} className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500">
                        <span>Slide 0{sIdx + 1}</span>
                        <input
                          type="text"
                          value={slide.badgeText}
                          onChange={(e) => {
                            const next = [...(draft.heroSlides || [])];
                            next[sIdx] = { ...slide, badgeText: e.target.value };
                            setDraft((d) => ({ ...d, heroSlides: next }));
                          }}
                          className="px-2 py-0.5 text-[11px] bg-white border border-zinc-200 rounded w-36 text-right"
                        />
                      </div>
                      <input
                        type="text"
                        value={slide.headline}
                        onChange={(e) => {
                          const next = [...(draft.heroSlides || [])];
                          next[sIdx] = { ...slide, headline: e.target.value };
                          setDraft((d) => ({ ...d, heroSlides: next }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-zinc-200 rounded"
                      />
                      <textarea
                        rows={2}
                        value={slide.subheadline}
                        onChange={(e) => {
                          const next = [...(draft.heroSlides || [])];
                          next[sIdx] = { ...slide, subheadline: e.target.value };
                          setDraft((d) => ({ ...d, heroSlides: next }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-200 rounded"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 03. PRICING TIERS, PRODUCT INFO & FEATURES */}
            {editorSection === 'pricing' && (
              <div className="space-y-4 max-h-[520px] overflow-y-auto pr-1">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-zinc-800 mb-1">Item Name</label>
                    <input
                      type="text"
                      value={draft.productName}
                      onChange={(e) => {
                        setHasManualItemOverride(true);
                        setDraft((d) => ({ ...d, productName: e.target.value }));
                      }}
                      className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-800 mb-1">Base Price (৳)</label>
                    <input
                      type="number"
                      min="0"
                      value={draft.price}
                      onChange={(e) => {
                        setHasManualItemOverride(true);
                        setDraft((d) => ({ ...d, price: Number(e.target.value) || 0 }));
                      }}
                      className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-800 mb-1">Regular Price (৳)</label>
                    <input
                      type="number"
                      min="0"
                      value={draft.compareAtPrice || ''}
                      onChange={(e) => {
                        setHasManualItemOverride(true);
                        setDraft((d) => ({
                          ...d,
                          compareAtPrice: e.target.value ? Number(e.target.value) : undefined,
                        }));
                      }}
                      className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-zinc-100">
                  <div className="text-xs font-bold text-zinc-900">
                    Pricing Packages ({(draft.pricingTiers || []).length})
                  </div>
                  {(draft.pricingTiers || []).map((tier, tIdx) => (
                    <div key={tier.id || tIdx} className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={tier.name}
                        onChange={(e) => {
                          const next = [...(draft.pricingTiers || [])];
                          next[tIdx] = { ...tier, name: e.target.value };
                          setDraft((d) => ({ ...d, pricingTiers: next }));
                        }}
                        className="px-2 py-1 text-xs font-semibold bg-white border border-zinc-200 rounded"
                      />
                      <input
                        type="number"
                        value={tier.price}
                        onChange={(e) => {
                          const next = [...(draft.pricingTiers || [])];
                          next[tIdx] = { ...tier, price: Number(e.target.value) || 0 };
                          setDraft((d) => ({ ...d, pricingTiers: next }));
                        }}
                        className="px-2 py-1 text-xs font-mono bg-white border border-zinc-200 rounded"
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-2 pt-2 border-t border-zinc-100">
                  <div className="text-xs font-bold text-zinc-900">Product Features ({draft.capabilities.length})</div>
                  {draft.capabilities.map((cap, idx) => (
                    <div key={idx} className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg space-y-2">
                      <input
                        type="text"
                        value={cap.title}
                        onChange={(e) => {
                          const next = [...draft.capabilities];
                          next[idx] = { ...cap, title: e.target.value };
                          setDraft((d) => ({ ...d, capabilities: next }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-zinc-200 rounded"
                      />
                      <textarea
                        rows={2}
                        value={cap.summary}
                        onChange={(e) => {
                          const next = [...draft.capabilities];
                          next[idx] = { ...cap, summary: e.target.value };
                          setDraft((d) => ({ ...d, capabilities: next }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-200 rounded"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 04. URL SLUG & SEO */}
            {editorSection === 'seo' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">Page Title</label>
                  <input
                    type="text"
                    value={draft.title}
                    onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">
                    Landing Page URL Slug (`/lp/...`)
                  </label>
                  <input
                    type="text"
                    value={draft.slug}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                      }))
                    }
                    placeholder="my-item-offer"
                    className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">SEO Meta Title</label>
                  <input
                    type="text"
                    value={draft.seo.title}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, seo: { ...d.seo, title: e.target.value } }))
                    }
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">SEO Meta Description</label>
                  <textarea
                    rows={3}
                    value={draft.seo.description}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, seo: { ...d.seo, description: e.target.value } }))
                    }
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>
            )}

            {/* Save & Publish Footer Buttons */}
            <div className="pt-4 border-t border-zinc-200 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleSave('draft')}
                disabled={savingPage}
                className="flex-1 py-2.5 px-3 bg-white border border-zinc-300 hover:bg-zinc-50 text-zinc-900 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {savingPage ? 'Saving...' : 'Save Draft'}
              </button>
              <button
                type="button"
                onClick={() => handleSave('published')}
                disabled={savingPage}
                className="flex-1 py-2.5 px-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Publish Live</span>
              </button>
            </div>
          </div>

          {/* RIGHT LIVE STUDIO PREVIEW CANVAS */}
          <div className="xl:col-span-7 bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-zinc-600 font-mono">
                <Eye className="w-3.5 h-3.5" />
                <span>/lp/{draft.slug || 'preview'}</span>
                <span aria-hidden="true">·</span>
                <span className={draft.status === 'published' ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                  {draft.status === 'published' ? 'Published' : 'Draft Preview'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 p-0.5 bg-zinc-200/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('desktop')}
                    className={`p-1.5 rounded cursor-pointer ${
                      previewViewport === 'desktop' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                    }`}
                    title="Desktop Viewport"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('mobile')}
                    className={`p-1.5 rounded cursor-pointer ${
                      previewViewport === 'mobile' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                    }`}
                    title="Mobile App Viewport (390px)"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                  </button>
                </div>

                {draft.id && (
                  <button
                    type="button"
                    onClick={() => openPageUrl(draft)}
                    className="px-3 py-1.5 bg-zinc-900 text-white text-[11px] font-semibold rounded-lg cursor-pointer flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open Page</span>
                  </button>
                )}
              </div>
            </div>

            <div className="bg-zinc-100 p-3 sm:p-4 overflow-y-auto max-h-[780px] flex justify-center">
              <div
                className={`border border-zinc-300 rounded-xl overflow-hidden shadow-sm transition-all ${
                  previewViewport === 'mobile' ? 'w-[390px] max-w-full' : 'w-full'
                }`}
              >
                <LandingPagePublicView previewData={draft} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
