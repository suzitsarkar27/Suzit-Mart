import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  Product,
  Category,
  Brand,
  Order,
  ShippingSettings,
  CourierProvider,
  DeliveryAgent,
  RewardSettings,
  GiftProduct,
  GiftRedemption,
  CMSSection,
  Banner,
  BlogPost,
  CMSPage,
  SupportTicket,
  SupportContactSettings,
  StaffRole,
  StaffUser,
  CustomerUser,
  AuditLog,
  RedirectRule,
  MediaItem,
  ChatMessage,
  OrderStatus,
  SteadfastWebhookLog,
  CartAbandonmentRecord,
  CustomerDeliveryRatio,
  MetaPixelSettings,
  MetaPixelEventLog,
  MetaAdSpendEntry,
  GoogleAnalyticsSettings,
  GoogleTelemetryEventLog,
  GscQuerySnapshotEntry,
  LandingPage,
} from '../src/types';
import {
  INITIAL_CATEGORIES,
  INITIAL_BRANDS,
  INITIAL_PRODUCTS,
  INITIAL_SHIPPING_SETTINGS,
  INITIAL_COURIERS,
  INITIAL_DELIVERY_AGENTS,
  INITIAL_REWARD_SETTINGS,
  INITIAL_GIFTS,
  INITIAL_ORDERS,
  INITIAL_CMS_SECTIONS,
  INITIAL_BANNERS,
  INITIAL_BLOG_POSTS,
  INITIAL_CMS_PAGES,
  INITIAL_CONTACT_SETTINGS,
  INITIAL_SUPPORT_TICKETS,
  INITIAL_ROLES,
  INITIAL_STAFF_USERS,
  INITIAL_CUSTOMERS,
  INITIAL_REDIRECTS,
  INITIAL_AUDIT_LOGS,
  INITIAL_MEDIA_LIBRARY,
} from './mockData';

interface DatabaseSchema {
  products: Product[];
  categories: Category[];
  brands: Brand[];
  orders: Order[];
  shippingSettings: ShippingSettings;
  courierProviders: CourierProvider[];
  deliveryAgents: DeliveryAgent[];
  rewardSettings: RewardSettings;
  gifts: GiftProduct[];
  giftRedemptions: GiftRedemption[];
  cmsSections: CMSSection[];
  banners: Banner[];
  blogPosts: BlogPost[];
  cmsPages: CMSPage[];
  mediaLibrary: MediaItem[];
  redirects: RedirectRule[];
  supportTickets: SupportTicket[];
  supportContact: SupportContactSettings;
  staffRoles: StaffRole[];
  staffUsers: StaffUser[];
  customers: CustomerUser[];
  auditLogs: AuditLog[];
  liveChatMessages: ChatMessage[];
  steadfastWebhookLogs?: SteadfastWebhookLog[];
  cartAbandonments?: CartAbandonmentRecord[];
  metaPixelSettings?: MetaPixelSettings;
  metaPixelEventLogs?: MetaPixelEventLog[];
  metaAdSpendEntries?: MetaAdSpendEntry[];
  googleAnalyticsSettings?: GoogleAnalyticsSettings;
  googleTelemetryLogs?: GoogleTelemetryEventLog[];
  gscQuerySnapshots?: GscQuerySnapshotEntry[];
  landingPages?: LandingPage[];
  adminCredentials?: {
    superAdminHash?: string;
    adminHash?: string;
    updatedAt?: string;
  };
  adminSessionVersion?: number;
  adminSessions?: Array<{
    idHash: string;
    roleType: 'superadmin' | 'admin';
    userId: string;
    name: string;
    email: string;
    roleId: string;
    ver: number;
    createdAt: string;
    expiresAt: string;
  }>;
}

export const DEFAULT_META_PIXEL_SETTINGS: MetaPixelSettings = {
  enabled: false,
  pixelId: '',
  additionalPixelIds: [],
  capiEnabled: true,
  capiAccessToken: '',
  testEventCode: '',
  domainVerificationCode: '',
  apiVersion: 'v21.0',
  advancedMatchingEnabled: true,
  autoConfigEnabled: true,
  deduplicationEnabled: true,
  captureFbpFbcCookies: true,
  captureUtmParams: true,
  events: {
    pageView: true,
    viewContent: true,
    search: true,
    addToCart: true,
    initiateCheckout: true,
    addPaymentInfo: true,
    purchase: true,
    lead: true,
  },
  currency: 'BDT',
  purchaseValueMode: 'total',
  firePurchaseOnStatus: 'order_created',
  capiSendOnManualOrders: true,
  contentIdFormat: 'id',
  catalogPrefix: '',
  usdToBdtRate: 122,
  targetRoas: 3.0,
  targetCpaBdt: 250,
  estimatedCogsPercent: 55,
};

export const DEFAULT_INITIAL_LANDING_PAGES: LandingPage[] = [
  {
    id: 'lp-starter-xm5',
    slug: 'sony-wh-1000xm5-offer',
    status: 'published',
    title: 'Sony WH-1000XM5 Studio Launch Funnel',
    aiPrompt: 'Launch high-converting flagship audio landing page for Sony WH-1000XM5 with Dhaka 24h COD offer',
    language: 'en',
    theme: 'obsidian',
    linkedProductId: 'prod-1',
    productName: 'Sony WH-1000XM5 Wireless Noise Cancelling Headphones',
    productImage: '/assets/images/lp_studio_flagship_hero.jpg',
    galleryImages: [
      '/assets/images/lp_studio_flagship_hero.jpg',
      '/assets/images/lp_studio_lifestyle_banner.jpg',
      '/assets/images/lp_studio_gadget_detail.jpg',
      '/assets/images/lp_studio_box_kit.jpg',
    ],
    galleryCaptions: [
      'Studio Matte Black Acoustics & Soft-Fit Headband',
      'Built for Urban Commutes & Quiet Deep-Work Sessions',
      'Precision Multi-Mic Array & USB-C Fast Charging',
      'Factory Sealed Retail Box & Carrying Hard Case Included',
    ],
    price: 34990,
    compareAtPrice: 38500,
    sku: 'SNY-WH-XM5-01',
    heroEyebrow: 'Authentic Flagship Audio · Official Warranty',
    heroHeadline: 'Silence city traffic and hear every studio detail.',
    heroSubheadline:
      'Dual-processor noise cancellation with 8 beam-forming microphones, 30-hour battery endurance, and sealed 7-day replacement guarantee across Bangladesh.',
    primaryCtaLabel: 'Order Now with Cash on Delivery',
    offerNotice: '12–24 hour express dispatch inside Dhaka (৳80) · 48–72 hours nationwide (৳130) · Inspect before payment.',
    flashCountdownHours: 14,
    heroSlides: [
      {
        badgeText: 'Flagship Offer · Save ৳3,510',
        headline: 'Silence city traffic and hear every studio detail.',
        subheadline: 'Dual QN1 + V1 ANC processors, 8 microphones, 30-hour battery & sealed Dhaka COD delivery.',
        imageUrl: '/assets/images/lp_studio_flagship_hero.jpg',
        ctaLabel: 'Order Now with COD',
        highlightNote: 'Dhaka 24h Express · Open-Box Check Available',
      },
      {
        badgeText: 'Work & Travel Ready',
        headline: 'Zero fatigue across 8-hour workdays & flights.',
        subheadline: 'Seamless dual-device Bluetooth 5.2 switching between MacBook, Windows, and Android/iOS.',
        imageUrl: '/assets/images/lp_studio_lifestyle_banner.jpg',
        ctaLabel: 'Claim Today’s Offer',
        highlightNote: 'Free Delivery on Orders Above ৳50,000',
      },
      {
        badgeText: 'Full Sealed Box & Warranty',
        headline: '7-day instant replacement + carrying case inside.',
        subheadline: 'Every unit ships with factory retail seal, USB-C PD cable, hard carry case, and SuzitMart warranty.',
        imageUrl: '/assets/images/lp_studio_box_kit.jpg',
        ctaLabel: 'Select Your Pack Below',
        highlightNote: 'Pay via COD, bKash, Nagad, or Card',
      },
    ],
    pricingTiers: [
      {
        id: 'tier-xm5-single',
        name: 'Single Flagship Edition',
        quantity: 1,
        price: 34990,
        compareAtPrice: 38500,
        badgeText: 'Standard Offer',
        shippingLabel: 'Dhaka ৳80 · Nationwide ৳130',
        features: ['1x Sealed Sony WH-1000XM5 Unit', 'Official Hard Case & USB-C Cable', '7-Day Instant Replacement Warranty'],
        isPopular: false,
      },
      {
        id: 'tier-xm5-duo',
        name: 'Studio Duo Combo Pack',
        quantity: 2,
        price: 65990,
        compareAtPrice: 77000,
        badgeText: 'Most Popular · Save ৳11,010',
        shippingLabel: 'Free Nationwide Express Delivery',
        features: ['2x Sealed Sony WH-1000XM5 Units', 'Free Same-Day Dhaka Courier', 'Priority Corporate Invoice & Warranty'],
        isPopular: true,
      },
      {
        id: 'tier-xm5-team',
        name: 'Executive 3-Unit Bundle',
        quantity: 3,
        price: 94990,
        compareAtPrice: 115500,
        badgeText: 'Best Value Bundle',
        shippingLabel: 'Free VIP Dedicated Delivery',
        features: ['3x Sealed Sony WH-1000XM5 Units', 'Maximum 18% Volume Discount', 'Dedicated Account Manager Support'],
        isPopular: false,
      },
    ],
    proofMetrics: [
      { value: '8 Mics', label: 'Adaptive ANC Array', context: 'Dual QN1 + V1 processors tune in real time' },
      { value: '30 Hours', label: 'Continuous Playback', context: '3 min USB-C PD charge adds 3 hours' },
      { value: '24 Hours', label: 'Dhaka Express Dispatch', context: 'Cash on Delivery with open-box inspection' },
      { value: '৳3,510', label: 'Direct Launch Savings', context: 'Includes official warranty & serialized seal' },
    ],
    capabilities: [
      {
        number: '01',
        title: 'Multi-Microphone Noise Isolation',
        summary: 'Four microphones per earcup isolate city traffic, office chatter, and cabin hum before audio reaches your ears.',
      },
      {
        number: '02',
        title: 'Crystal-Clear Voice Calls Anywhere',
        summary: 'AI-trained precise voice pickup filters wind and street noise so callers hear only your natural voice.',
      },
      {
        number: '03',
        title: 'Multipoint Bluetooth 5.2 Switching',
        summary: 'Stay paired to your laptop and smartphone simultaneously with instant call handoff and LDAC hi-res audio.',
      },
      {
        number: '04',
        title: 'Featherweight All-Day Acoustic Fit',
        summary: 'Stepless slider adjustment and soft-fit synthetic leather distribute pressure evenly over multi-hour work sessions.',
      },
    ],
    comparisonPoints: [
      { feature: 'Noise Cancellation Processors', standardOption: 'Single entry DSP chip', thisItem: 'Dual V1 + QN1 HD Processors' },
      { feature: 'Battery Endurance (ANC On)', standardOption: '15–18 hours average', thisItem: 'Up to 30 hours verified' },
      { feature: 'Dhaka Authenticity & Warranty', standardOption: 'Unverified grey-market box', thisItem: 'Serialized seal + 7-day replacement' },
      { feature: 'Delivery & Payment Safety', standardOption: 'Prepayment required', thisItem: 'Pay Cash / bKash after parcel check' },
    ],
    testimonials: [
      {
        name: 'Tanvir Rahman',
        roleLocation: 'Product Designer, Gulshan 2, Dhaka',
        quote: 'Ordered at 11 AM and received the sealed box by evening via Steadfast rider. ANC completely blocks generator noise while editing.',
        outcome: 'Same-day COD delivery · Verified Serial',
      },
      {
        name: 'Nusrat Jahan',
        roleLocation: 'Software Engineer, Uttara, Dhaka',
        quote: 'Call clarity during team standups in traffic is night-and-day compared to regular earbuds. Comfort lasts a full workday.',
        outcome: 'Daily WFH & Commute Use',
      },
      {
        name: 'Mahmudul Hasan',
        roleLocation: 'Architect, Nasirabad, Chattogram',
        quote: 'Delivered within 48 hours outside Dhaka in factory condition. Multi-device switching between MacBook and iPhone works seamlessly.',
        outcome: '48h Nationwide Delivery',
      },
    ],
    faqs: [
      {
        question: 'Is the unit factory-sealed and verifiable?',
        answer: 'Yes. Every flagship audio unit ships with its original serialized retail box and SuzitMart warranty invoice.',
      },
      {
        question: 'Can I pay Cash on Delivery (COD)?',
        answer: 'Yes, pay in cash upon delivery inside Dhaka (৳80) or nationwide (৳130), or pay instantly via bKash, Nagad, or Card.',
      },
      {
        question: 'How fast will I receive my order?',
        answer: 'Inside Dhaka orders arrive within 12–24 hours; outside Dhaka orders deliver within 48–72 hours with live courier tracking.',
      },
      {
        question: 'What if there is a hardware issue after delivery?',
        answer: 'You are covered by SuzitMart’s 7-day free replacement warranty plus official service support.',
      },
    ],
    seo: {
      title: 'Sony WH-1000XM5 Offer Bangladesh | Official COD Delivery | SuzitMart',
      description: 'Order authentic Sony WH-1000XM5 Wireless ANC Headphones with 24-hour Dhaka Cash on Delivery and 7-day replacement warranty.',
      ogImage: '/assets/images/lp_studio_flagship_hero.jpg',
    },
    viewsCount: 0,
    ordersCount: 0,
    revenueTotal: 0,
    generatedByAi: true,
    aiModel: 'gemini-4-hydrogen',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

export const DEFAULT_GOOGLE_ANALYTICS_SETTINGS: GoogleAnalyticsSettings = {
  enabled: false,
  measurementId: '',
  gtmContainerId: '',
  mpEnabled: true,
  mpApiSecret: '',
  propertyId: '',
  debugMode: false,
  enhancedEcommerce: true,
  anonymizeIp: true,
  gscEnabled: true,
  gscVerificationCode: '',
  gscSiteUrl: '',
  canonicalBaseUrl: '',
  robotsMode: 'standard',
  customRobotsTxt: '',
  structuredDataProduct: true,
  structuredDataOrg: true,
  serviceAccountJson: '',
  serviceAccountEmail: '',
  events: {
    pageView: true,
    viewItem: true,
    search: true,
    addToCart: true,
    beginCheckout: true,
    addPaymentInfo: true,
    purchase: true,
    generateLead: true,
    scrollDepth: true,
  },
  currency: 'BDT',
  targetConversionRate: 2.5,
  targetOrganicSharePct: 35,
};

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

class DatabaseService {
  private data: DatabaseSchema;
  private isSaving = false;

  constructor() {
    this.ensureDataDir();
    this.data = this.loadDatabase();
  }

  private ensureDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
      try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      } catch (err) {
        console.error('Failed to create data directory:', err);
      }
    }
  }

  private loadDatabase(): DatabaseSchema {
    if (fs.existsSync(DB_FILE)) {
      try {
        const fileContent = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(fileContent);
        // Ensure all keys exist
        return {
          products: parsed.products || INITIAL_PRODUCTS,
          categories: parsed.categories || INITIAL_CATEGORIES,
          brands: parsed.brands || INITIAL_BRANDS,
          orders: parsed.orders || INITIAL_ORDERS,
          shippingSettings: parsed.shippingSettings || INITIAL_SHIPPING_SETTINGS,
          courierProviders: parsed.courierProviders || INITIAL_COURIERS,
          deliveryAgents: parsed.deliveryAgents || INITIAL_DELIVERY_AGENTS,
          rewardSettings: parsed.rewardSettings || INITIAL_REWARD_SETTINGS,
          gifts: parsed.gifts || INITIAL_GIFTS,
          giftRedemptions: parsed.giftRedemptions || [],
          cmsSections: parsed.cmsSections || INITIAL_CMS_SECTIONS,
          banners: parsed.banners || INITIAL_BANNERS,
          blogPosts: parsed.blogPosts || INITIAL_BLOG_POSTS,
          cmsPages: parsed.cmsPages || INITIAL_CMS_PAGES,
          mediaLibrary: parsed.mediaLibrary || INITIAL_MEDIA_LIBRARY,
          redirects: parsed.redirects || INITIAL_REDIRECTS,
          supportTickets: parsed.supportTickets || INITIAL_SUPPORT_TICKETS,
          supportContact: parsed.supportContact || INITIAL_CONTACT_SETTINGS,
          staffRoles: parsed.staffRoles || INITIAL_ROLES,
          staffUsers: parsed.staffUsers || INITIAL_STAFF_USERS,
          customers: parsed.customers || INITIAL_CUSTOMERS,
          auditLogs: parsed.auditLogs || INITIAL_AUDIT_LOGS,
          liveChatMessages: parsed.liveChatMessages || [],
          steadfastWebhookLogs: parsed.steadfastWebhookLogs || [],
          cartAbandonments: parsed.cartAbandonments || [],
          metaPixelSettings: {
            ...DEFAULT_META_PIXEL_SETTINGS,
            ...(parsed.metaPixelSettings || {}),
            events: {
              ...DEFAULT_META_PIXEL_SETTINGS.events,
              ...(parsed.metaPixelSettings?.events || {}),
            },
          },
          metaPixelEventLogs: parsed.metaPixelEventLogs || [],
          metaAdSpendEntries: parsed.metaAdSpendEntries || [],
          googleAnalyticsSettings: {
            ...DEFAULT_GOOGLE_ANALYTICS_SETTINGS,
            ...(parsed.googleAnalyticsSettings || {}),
            events: {
              ...DEFAULT_GOOGLE_ANALYTICS_SETTINGS.events,
              ...(parsed.googleAnalyticsSettings?.events || {}),
            },
          },
          googleTelemetryLogs: parsed.googleTelemetryLogs || [],
          gscQuerySnapshots: parsed.gscQuerySnapshots || [],
          landingPages: Array.isArray(parsed.landingPages)
            ? parsed.landingPages.map((lp: LandingPage) =>
                lp.id === 'lp-starter-xm5' && (!lp.heroSlides || lp.heroSlides.length === 0)
                  ? {
                      ...DEFAULT_INITIAL_LANDING_PAGES[0],
                      ...lp,
                      galleryImages: DEFAULT_INITIAL_LANDING_PAGES[0].galleryImages,
                      galleryCaptions: DEFAULT_INITIAL_LANDING_PAGES[0].galleryCaptions,
                      heroSlides: DEFAULT_INITIAL_LANDING_PAGES[0].heroSlides,
                      pricingTiers: DEFAULT_INITIAL_LANDING_PAGES[0].pricingTiers,
                      flashCountdownHours: DEFAULT_INITIAL_LANDING_PAGES[0].flashCountdownHours,
                    }
                  : lp
              )
            : DEFAULT_INITIAL_LANDING_PAGES,
          adminCredentials: parsed.adminCredentials || undefined,
          adminSessionVersion: typeof parsed.adminSessionVersion === 'number' ? parsed.adminSessionVersion : 1,
          adminSessions: Array.isArray(parsed.adminSessions) ? parsed.adminSessions : [],
        };
      } catch (err) {
        console.error('Error reading db.json, falling back to initial seed data:', err);
      }
    }

    const initialData: DatabaseSchema = {
      products: INITIAL_PRODUCTS,
      categories: INITIAL_CATEGORIES,
      brands: INITIAL_BRANDS,
      orders: INITIAL_ORDERS,
      shippingSettings: INITIAL_SHIPPING_SETTINGS,
      courierProviders: INITIAL_COURIERS,
      deliveryAgents: INITIAL_DELIVERY_AGENTS,
      rewardSettings: INITIAL_REWARD_SETTINGS,
      gifts: INITIAL_GIFTS,
      giftRedemptions: [],
      cmsSections: INITIAL_CMS_SECTIONS,
      banners: INITIAL_BANNERS,
      blogPosts: INITIAL_BLOG_POSTS,
      cmsPages: INITIAL_CMS_PAGES,
      mediaLibrary: INITIAL_MEDIA_LIBRARY,
      redirects: INITIAL_REDIRECTS,
      supportTickets: INITIAL_SUPPORT_TICKETS,
      supportContact: INITIAL_CONTACT_SETTINGS,
      staffRoles: INITIAL_ROLES,
      staffUsers: INITIAL_STAFF_USERS,
      customers: INITIAL_CUSTOMERS,
      auditLogs: INITIAL_AUDIT_LOGS,
      liveChatMessages: [],
      steadfastWebhookLogs: [],
      cartAbandonments: [],
      metaPixelSettings: { ...DEFAULT_META_PIXEL_SETTINGS },
      metaPixelEventLogs: [],
      metaAdSpendEntries: [],
      googleAnalyticsSettings: { ...DEFAULT_GOOGLE_ANALYTICS_SETTINGS },
      googleTelemetryLogs: [],
      gscQuerySnapshots: [],
      landingPages: DEFAULT_INITIAL_LANDING_PAGES,
    };

    this.saveDatabaseSync(initialData);
    return initialData;
  }

  private persist() {
    if (this.isSaving) return;
    this.isSaving = true;
    setTimeout(() => {
      try {
        fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), 'utf-8');
      } catch (err) {
        console.error('Failed to write database to disk:', err);
      } finally {
        this.isSaving = false;
      }
    }, 50);
  }

  private saveDatabaseSync(data: DatabaseSchema) {
    try {
      this.ensureDataDir();
      fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to write initial db.json:', err);
    }
  }

  // --- PRODUCTS ---
  getProducts(filter?: { categorySlug?: string; brandSlug?: string; search?: string; status?: string; minPrice?: number; maxPrice?: number }): Product[] {
    let result = [...this.data.products];

    if (filter?.status && filter.status !== 'all') {
      result = result.filter((p) => p.status === filter.status);
    } else if (!filter?.status) {
      // Default to active for storefront unless explicitly queried
      result = result.filter((p) => p.status === 'active');
    }

    if (filter?.categorySlug) {
      const cat = this.data.categories.find((c) => c.slug === filter.categorySlug);
      if (cat) {
        result = result.filter((p) => p.categoryId === cat.id || p.categoryName.toLowerCase().includes(cat.name.toLowerCase()));
      }
    }

    if (filter?.brandSlug) {
      const brand = this.data.brands.find((b) => b.slug === filter.brandSlug);
      if (brand) {
        result = result.filter((p) => p.brandId === brand.id || p.brandName.toLowerCase().includes(brand.name.toLowerCase()));
      }
    }

    if (filter?.search) {
      const q = filter.search.toLowerCase().trim();
      result = result.filter((p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brandName.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    if (filter?.minPrice !== undefined) {
      result = result.filter((p) => (p.salePrice ?? p.price) >= filter.minPrice!);
    }
    if (filter?.maxPrice !== undefined) {
      result = result.filter((p) => (p.salePrice ?? p.price) <= filter.maxPrice!);
    }

    return result;
  }

  getAllProductsAdmin(): Product[] {
    return this.data.products;
  }

  getProductById(id: string): Product | undefined {
    return this.data.products.find((p) => p.id === id);
  }

  getProductBySlug(slug: string): Product | undefined {
    return this.data.products.find((p) => p.slug === slug);
  }

  saveProduct(product: Product, actorName = 'Admin'): Product {
    const existingIndex = this.data.products.findIndex((p) => p.id === product.id);
    const now = new Date().toISOString();

    if (existingIndex >= 0) {
      const old = this.data.products[existingIndex];
      // Check if slug changed - if so, auto-create 301 redirect
      if (old.slug !== product.slug) {
        this.addRedirect({
          id: 'redir-' + Date.now(),
          fromPath: `/product/${old.slug}`,
          toPath: `/product/${product.slug}`,
          statusCode: 301,
          isActive: true,
          hitCount: 0,
          createdAt: now,
        });
      }

      this.data.products[existingIndex] = {
        ...product,
        updatedAt: now,
      };
      this.addAuditLog({
        id: 'log-' + Date.now(),
        timestamp: now,
        actor: { id: 'admin', name: actorName, role: 'Staff' },
        action: `Updated Product: ${product.name} (SKU: ${product.sku})`,
        module: 'Products',
        details: `Price: ৳${product.price}, Sale: ৳${product.salePrice || 'N/A'}, Stock: ${product.stock}`,
        severity: 'info',
      });
    } else {
      const newProduct: Product = {
        ...product,
        id: product.id || 'prod-' + Date.now(),
        createdAt: now,
        updatedAt: now,
      };
      this.data.products.unshift(newProduct);
      this.addAuditLog({
        id: 'log-' + Date.now(),
        timestamp: now,
        actor: { id: 'admin', name: actorName, role: 'Staff' },
        action: `Created New Product: ${product.name}`,
        module: 'Products',
        details: `SKU: ${product.sku}, Price: ৳${product.price}`,
        severity: 'info',
      });
    }

    this.persist();
    return this.getProductById(product.id)!;
  }

  deleteProduct(id: string, actorName = 'Admin'): boolean {
    const p = this.getProductById(id);
    if (!p) return false;

    this.data.products = this.data.products.filter((item) => item.id !== id);
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: `Deleted Product: ${p.name} (${p.sku})`,
      module: 'Products',
      details: 'Product permanently removed from store catalog.',
      severity: 'warning',
    });
    this.persist();
    return true;
  }

  // --- CATEGORIES ---
  getCategories(): Category[] {
    return [...this.data.categories].sort(
      (a, b) => (Number(a.displayOrder) || 999) - (Number(b.displayOrder) || 999)
    );
  }

  saveCategory(cat: Partial<Category> & { id?: string }, actorName = 'Admin'): Category {
    const cleanSlug = (
      String(cat.slug || cat.name || 'category')
        .toLowerCase()
        .replace(/[^a-z0-9\u0980-\u09ff-]+/g, '-')
        .replace(/^-+|-+$/g, '') || `cat-${Date.now()}`
    );

    const idx = cat.id ? this.data.categories.findIndex((c) => c.id === cat.id) : -1;
    let saved: Category;
    if (idx >= 0) {
      const existing = this.data.categories[idx];
      saved = {
        ...existing,
        ...cat,
        id: existing.id,
        slug: cat.slug ? cleanSlug : existing.slug,
        displayOrder:
          cat.displayOrder !== undefined ? Number(cat.displayOrder) : existing.displayOrder,
        isActive: cat.isActive !== undefined ? Boolean(cat.isActive) : existing.isActive,
      };
      this.data.categories[idx] = saved;
    } else {
      const nextOrder =
        cat.displayOrder !== undefined
          ? Number(cat.displayOrder)
          : this.data.categories.length + 1;
      saved = {
        id: cat.id || 'cat-' + Date.now(),
        name: String(cat.name || 'New Category').trim(),
        slug: cleanSlug,
        parentId: cat.parentId || null,
        image: String(cat.image || '').trim(),
        bannerImage: cat.bannerImage ? String(cat.bannerImage).trim() : undefined,
        iconName: cat.iconName ? String(cat.iconName).trim() : undefined,
        accentColor: cat.accentColor ? String(cat.accentColor).trim() : undefined,
        badgeText: cat.badgeText ? String(cat.badgeText).trim() : undefined,
        colSpan: cat.colSpan === 2 ? 2 : 1,
        description: String(cat.description || '').trim(),
        displayOrder: nextOrder,
        isActive: cat.isActive !== false,
        seo: cat.seo || {
          title: `${String(cat.name || 'Category').trim()} | SuzitMart`,
          description: String(cat.description || '').trim(),
          focusKeyword: cleanSlug,
          secondaryKeywords: [],
          slug: cleanSlug,
          robots: 'index, follow',
        },
      };
      this.data.categories.push(saved);
    }
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: `Saved Category: ${saved.name}`,
      module: 'Products',
      details: `Slug: ${saved.slug}`,
      severity: 'info',
    });
    this.persist();
    return saved;
  }

  saveCategoriesBatch(categories: Category[], actorName = 'Admin'): Category[] {
    const sanitized = (categories || []).map((cat, idx) => ({
      ...cat,
      id: cat.id || `cat-${Date.now()}-${idx}`,
      name: String(cat.name || 'Category').trim(),
      slug:
        String(cat.slug || cat.name || `category-${idx + 1}`)
          .toLowerCase()
          .replace(/[^a-z0-9\u0980-\u09ff-]+/g, '-')
          .replace(/^-+|-+$/g, '') || `cat-${idx + 1}`,
      displayOrder: idx + 1,
      colSpan: (cat.colSpan === 2 ? 2 : 1) as 1 | 2,
      isActive: cat.isActive !== false,
    }));
    this.data.categories = sanitized;
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: `Updated Category Grid Sequence (${sanitized.length} items)`,
      module: 'Products',
      details: `Saved ${sanitized.length} categories`,
      severity: 'info',
    });
    this.persist();
    return this.getCategories();
  }

  deleteCategory(id: string): boolean {
    this.data.categories = this.data.categories.filter((c) => c.id !== id);
    this.persist();
    return true;
  }

  // --- BRANDS ---
  getBrands(): Brand[] {
    return this.data.brands;
  }

  saveBrand(brand: Brand, actorName = 'Admin'): Brand {
    const idx = this.data.brands.findIndex((b) => b.id === brand.id);
    if (idx >= 0) {
      this.data.brands[idx] = brand;
    } else {
      brand.id = brand.id || 'brand-' + Date.now();
      this.data.brands.push(brand);
    }
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: `Saved Brand: ${brand.name}`,
      module: 'Products',
      details: `Slug: ${brand.slug}`,
      severity: 'info',
    });
    this.persist();
    return brand;
  }

  deleteBrand(id: string): boolean {
    this.data.brands = this.data.brands.filter((b) => b.id !== id);
    this.persist();
    return true;
  }

  // --- ORDERS & TRANSACTIONS ---
  getOrders(): Order[] {
    return this.data.orders;
  }

  getOrderById(id: string): Order | undefined {
    return this.data.orders.find((o) => o.id === id || o.orderNumber.toLowerCase() === id.toLowerCase());
  }

  getOrdersByCustomer(phone: string): Order[] {
    const clean = phone.replace(/[^0-9]/g, '');
    return this.data.orders.filter((o) => o.customerPhone.replace(/[^0-9]/g, '').includes(clean));
  }

  createOrder(orderData: {
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    address: string;
    area: string;
    city: 'Dhaka' | 'Outside Dhaka';
    notes?: string;
    items: Array<{ productId: string; variantId?: string; quantity: number }>;
    paymentMethod: 'cod' | 'bkash' | 'nagad' | 'card';
    rewardPointsToUse?: number;
  }): { success: boolean; order?: Order; error?: string } {
    // 1. Validate items & calculate server-side totals (Never trust client prices)
    const verifiedItems: Order['items'] = [];
    let subtotal = 0;

    for (const reqItem of orderData.items) {
      const product = this.getProductById(reqItem.productId);
      if (!product) {
        return { success: false, error: `Product ID ${reqItem.productId} not found.` };
      }
      if (product.stock < reqItem.quantity) {
        return { success: false, error: `Insufficient stock for ${product.name}. Available: ${product.stock}` };
      }

      let price = product.salePrice ?? product.price;
      let variantName: string | undefined;
      let sku = product.sku;
      let image = product.images[0] || '';

      if (reqItem.variantId) {
        const variant = product.variants.find((v) => v.id === reqItem.variantId);
        if (variant) {
          price = variant.salePrice ?? variant.price;
          variantName = variant.name;
          sku = variant.sku;
          if (variant.image) image = variant.image;
        }
      }

      const itemTotal = price * reqItem.quantity;
      subtotal += itemTotal;

      verifiedItems.push({
        productId: product.id,
        variantId: reqItem.variantId,
        name: product.name,
        variantName,
        sku,
        price,
        quantity: reqItem.quantity,
        image,
        total: itemTotal,
      });

      // Atomic inventory deduction
      product.stock -= reqItem.quantity;
      if (reqItem.variantId) {
        const variant = product.variants.find((v) => v.id === reqItem.variantId);
        if (variant) variant.stock -= reqItem.quantity;
      }
    }

    // 2. Calculate dynamic shipping fee
    let shippingCharge = orderData.city === 'Dhaka'
      ? this.data.shippingSettings.dhakaBaseRate
      : this.data.shippingSettings.outsideDhakaBaseRate;

    // Check dynamic area overrides if enabled
    if (this.data.shippingSettings.enableDynamicAreas && orderData.city === 'Dhaka') {
      const matchedArea = this.data.shippingSettings.areas.find(
        (a) => a.isActive && a.name.toLowerCase().includes(orderData.area.toLowerCase())
      );
      if (matchedArea) {
        shippingCharge = matchedArea.deliveryCharge;
      }
    }

    if (subtotal >= this.data.shippingSettings.freeShippingThreshold) {
      shippingCharge = 0;
    }

    // 3. Customer auto-creation & Reward point application
    let customer = this.getCustomerByPhone(orderData.customerPhone);
    if (!customer) {
      customer = this.createCustomer({
        name: orderData.customerName,
        phone: orderData.customerPhone,
        email: orderData.customerEmail,
        address: orderData.address,
        area: orderData.area,
      });
    }

    let rewardDiscount = 0;
    let rewardPointsUsed = 0;

    if (orderData.rewardPointsToUse && orderData.rewardPointsToUse > 0) {
      const maxUsable = Math.min(customer.rewardPoints, orderData.rewardPointsToUse, subtotal);
      rewardPointsUsed = maxUsable;
      rewardDiscount = maxUsable * this.data.rewardSettings.pointsValueInBDT;
      customer.rewardPoints -= rewardPointsUsed;
    }

    const total = Math.max(0, subtotal + shippingCharge - rewardDiscount);

    // Points earned from this purchase
    const pointsEarned = Math.floor((total / 100) * this.data.rewardSettings.pointsPer100Spent);
    customer.rewardPoints += pointsEarned;
    customer.totalSpent += total;
    this.updateCustomerTier(customer);

    const now = new Date().toISOString();
    const orderNumber = `APX-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const newOrder: Order = {
      id: 'ord-' + Date.now(),
      orderNumber,
      customerId: customer.id,
      customerName: orderData.customerName,
      customerPhone: orderData.customerPhone,
      customerEmail: orderData.customerEmail,
      shippingAddress: {
        address: orderData.address,
        area: orderData.area,
        city: orderData.city,
        notes: orderData.notes,
      },
      items: verifiedItems,
      subtotal,
      discount: 0,
      shippingCharge,
      rewardPointsUsed,
      rewardDiscount,
      total,
      paymentMethod: orderData.paymentMethod,
      paymentStatus: orderData.paymentMethod === 'cod' ? 'pending' : 'paid',
      orderStatus: 'Confirmed',
      trackingEvents: [
        {
          status: 'Confirmed',
          title: 'Order Verified & Received',
          description: `Order successfully placed via ${orderData.paymentMethod.toUpperCase()}. Total: ৳${total}`,
          location: 'Apex Central Operations Center',
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    this.data.orders.unshift(newOrder);

    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: now,
      actor: { id: customer.id, name: customer.name, role: 'Customer' },
      action: `New Order Placed: ${orderNumber}`,
      module: 'Orders',
      details: `Total: ৳${total}, Items: ${verifiedItems.length}, Method: ${orderData.paymentMethod}`,
      severity: 'info',
    });

    this.persist();
    return { success: true, order: newOrder };
  }

  updateOrderStatus(orderId: string, newStatus: OrderStatus, actorName = 'Admin', comment?: string): Order | undefined {
    const order = this.data.orders.find((o) => o.id === orderId);
    if (!order) return undefined;

    const now = new Date().toISOString();
    order.orderStatus = newStatus;
    order.updatedAt = now;

    let defaultTitle = `Order status transitioned to ${newStatus}`;
    let defaultDesc = comment || `Updated by logistics management team.`;

    if (newStatus === 'Packed') {
      defaultTitle = 'Package Sealed & Security Tagged';
      defaultDesc = 'Package has passed pre-dispatch QA inspection.';
    } else if (newStatus === 'Shipped') {
      defaultTitle = 'Dispatched With Courier Service';
      defaultDesc = `Parcel handed to ${order.courierName || 'Partner Courier'}. Tracking code: ${order.courierTrackingCode || 'Active'}`;
    } else if (newStatus === 'Out for delivery') {
      defaultTitle = 'Out for Final Doorstep Delivery';
      defaultDesc = `Assigned rider ${order.deliveryAgentName || 'Express Fleet'} is out for delivery.`;
    } else if (newStatus === 'Delivered') {
      defaultTitle = 'Successfully Delivered';
      defaultDesc = 'Parcel handed over to recipient. Thank you for shopping with Apex!';
      if (order.paymentMethod === 'cod') order.paymentStatus = 'paid';
    }

    order.trackingEvents.push({
      status: newStatus,
      title: defaultTitle,
      description: defaultDesc,
      location: order.currentLocation?.addressText || 'Dhaka Metropolitan Zone',
      timestamp: now,
    });

    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: now,
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: `Updated Order ${order.orderNumber} status to ${newStatus}`,
      module: 'Orders',
      details: comment || `Status moved to ${newStatus}`,
      severity: 'info',
    });

    this.persist();
    return order;
  }

  assignOrderCourier(orderId: string, courierId: string, agentId?: string, actorName = 'Admin'): Order | undefined {
    const order = this.data.orders.find((o) => o.id === orderId);
    if (!order) return undefined;

    const courier = this.data.courierProviders.find((c) => c.id === courierId);
    if (courier) {
      order.courierId = courier.id;
      order.courierName = courier.name;
      order.courierTrackingCode = `${courier.code.toUpperCase().substring(0, 3)}-${Date.now().toString().slice(-6)}`;
    }

    if (agentId) {
      const agent = this.data.deliveryAgents.find((a) => a.id === agentId);
      if (agent) {
        order.deliveryAgentId = agent.id;
        order.deliveryAgentName = agent.name;
        order.deliveryAgentPhone = agent.phone;
        agent.assignedOrderCount += 1;
        if (agent.currentLat && agent.currentLng) {
          order.currentLocation = {
            lat: agent.currentLat,
            lng: agent.currentLng,
            addressText: 'Assigned to delivery agent en route to pickup hub',
            updatedAt: new Date().toISOString(),
          };
        }
      }
    }

    order.orderStatus = 'Shipped';
    order.updatedAt = new Date().toISOString();
    order.trackingEvents.push({
      status: 'Shipped',
      title: `Dispatched to ${order.courierName || 'Courier'}`,
      description: `Assigned tracking number: ${order.courierTrackingCode}. Rider: ${order.deliveryAgentName || 'Partner Courier'}`,
      timestamp: new Date().toISOString(),
    });

    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: `Assigned Courier to Order ${order.orderNumber}`,
      module: 'Courier',
      details: `Courier: ${order.courierName}, Tracking: ${order.courierTrackingCode}`,
      severity: 'info',
    });

    this.persist();
    return order;
  }

  updateOrderLocation(orderId: string, lat: number, lng: number, addressText: string): Order | undefined {
    const order = this.data.orders.find((o) => o.id === orderId);
    if (!order) return undefined;

    order.currentLocation = {
      lat,
      lng,
      addressText,
      updatedAt: new Date().toISOString(),
    };
    order.updatedAt = new Date().toISOString();
    this.persist();
    return order;
  }

  // --- SHIPPING SETTINGS ---
  getShippingSettings(): ShippingSettings {
    return this.data.shippingSettings;
  }

  updateShippingSettings(settings: ShippingSettings, actorName = 'Admin'): ShippingSettings {
    this.data.shippingSettings = settings;
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: 'Updated Store Shipping Rates & Zone Configurations',
      module: 'Shipping',
      details: `Dhaka base: ৳${settings.dhakaBaseRate}, Outside: ৳${settings.outsideDhakaBaseRate}`,
      severity: 'info',
    });
    this.persist();
    return this.data.shippingSettings;
  }

  // --- COURIER PROVIDERS ---
  getCourierProviders(): CourierProvider[] {
    return this.data.courierProviders;
  }

  saveCourierProvider(provider: CourierProvider, actorName = 'Admin'): CourierProvider {
    const idx = this.data.courierProviders.findIndex((c) => c.id === provider.id);
    if (idx >= 0) {
      this.data.courierProviders[idx] = provider;
    } else {
      provider.id = provider.id || 'courier-' + Date.now();
      this.data.courierProviders.push(provider);
    }
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: `Configured Courier API: ${provider.name}`,
      module: 'Courier',
      details: `Status: ${provider.isActive ? 'Active' : 'Disabled'}, Live Mode: ${provider.isLive}`,
      severity: 'info',
    });
    this.saveDatabaseSync(this.data);
    return provider;
  }

  // --- STEADFAST WEBHOOK LOGS ---
  getSteadfastWebhookLogs(): SteadfastWebhookLog[] {
    return (this.data.steadfastWebhookLogs || []).slice(0, 100);
  }

  hasProcessedSteadfastWebhookEvent(eventKey: string): boolean {
    if (!eventKey) return false;
    return (this.data.steadfastWebhookLogs || []).some((l) => l.eventKey === eventKey && l.signatureValid);
  }

  addSteadfastWebhookLog(entry: SteadfastWebhookLog): void {
    if (!this.data.steadfastWebhookLogs) {
      this.data.steadfastWebhookLogs = [];
    }
    this.data.steadfastWebhookLogs.unshift(entry);
    if (this.data.steadfastWebhookLogs.length > 100) {
      this.data.steadfastWebhookLogs = this.data.steadfastWebhookLogs.slice(0, 100);
    }
    this.saveDatabaseSync(this.data);
  }

  // --- DELIVERY AGENTS ---
  getDeliveryAgents(): DeliveryAgent[] {
    return this.data.deliveryAgents;
  }

  saveDeliveryAgent(agent: DeliveryAgent): DeliveryAgent {
    const idx = this.data.deliveryAgents.findIndex((a) => a.id === agent.id);
    if (idx >= 0) {
      this.data.deliveryAgents[idx] = agent;
    } else {
      agent.id = agent.id || 'agent-' + Date.now();
      agent.assignedOrderCount = 0;
      this.data.deliveryAgents.push(agent);
    }
    this.persist();
    return agent;
  }

  updateAgentGps(agentId: string, lat: number, lng: number, addressText?: string): void {
    const agent = this.data.deliveryAgents.find((a) => a.id === agentId);
    if (agent) {
      agent.currentLat = lat;
      agent.currentLng = lng;

      // Sync active out-for-delivery orders assigned to this agent
      const activeOrders = this.data.orders.filter(
        (o) => o.deliveryAgentId === agentId && o.orderStatus === 'Out for delivery'
      );
      for (const order of activeOrders) {
        order.currentLocation = {
          lat,
          lng,
          addressText: addressText || `Rider GPS coordinates updated at ${new Date().toLocaleTimeString()}`,
          updatedAt: new Date().toISOString(),
        };
      }
      this.persist();
    }
  }

  // --- REWARDS & LOYALTY ---
  getRewardSettings(): RewardSettings {
    return this.data.rewardSettings;
  }

  updateRewardSettings(settings: RewardSettings, actorName = 'Admin'): RewardSettings {
    this.data.rewardSettings = settings;
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: 'Updated Loyalty Rewards Rules',
      module: 'Rewards',
      details: `Earning rate: ${settings.pointsPer100Spent} pts per ৳100, Point Value: ৳${settings.pointsValueInBDT}`,
      severity: 'info',
    });
    this.persist();
    return this.data.rewardSettings;
  }

  // --- GIFT CENTER (/gifts) ---
  getGifts(): GiftProduct[] {
    return this.data.gifts;
  }

  saveGift(gift: GiftProduct, actorName = 'Admin'): GiftProduct {
    const idx = this.data.gifts.findIndex((g) => g.id === gift.id);
    if (idx >= 0) {
      this.data.gifts[idx] = gift;
    } else {
      gift.id = gift.id || 'gift-' + Date.now();
      this.data.gifts.push(gift);
    }
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: `Saved Gift Catalog Item: ${gift.name}`,
      module: 'Rewards',
      details: `Required points: ${gift.requiredPoints}, Stock: ${gift.stock}`,
      severity: 'info',
    });
    this.persist();
    return gift;
  }

  deleteGift(id: string): boolean {
    this.data.gifts = this.data.gifts.filter((g) => g.id !== id);
    this.persist();
    return true;
  }

  redeemGiftAtomic(giftId: string, customerPhone: string): { success: boolean; redemption?: GiftRedemption; error?: string } {
    const gift = this.data.gifts.find((g) => g.id === giftId);
    if (!gift) return { success: false, error: 'Gift item not found' };
    if (!gift.isAvailable || gift.stock <= 0) {
      return { success: false, error: 'Gift is currently out of stock.' };
    }

    const customer = this.getCustomerByPhone(customerPhone);
    if (!customer) return { success: false, error: 'Customer not found. Please log in with your phone number.' };

    if (customer.rewardPoints < gift.requiredPoints) {
      return {
        success: false,
        error: `Insufficient reward points. You have ${customer.rewardPoints} points, but this gift requires ${gift.requiredPoints} points.`,
      };
    }

    // Atomic transaction
    customer.rewardPoints -= gift.requiredPoints;
    gift.stock -= 1;
    if (gift.stock <= 0) gift.isAvailable = false;

    const redemption: GiftRedemption = {
      id: 'redem-' + Date.now(),
      giftId: gift.id,
      giftName: gift.name,
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: customer.phone,
      pointsSpent: gift.requiredPoints,
      status: 'processing',
      claimedAt: new Date().toISOString(),
    };

    this.data.giftRedemptions.unshift(redemption);

    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: customer.id, name: customer.name, role: 'Customer' },
      action: `Claimed Reward Gift: ${gift.name}`,
      module: 'Rewards',
      details: `Points deducted: ${gift.requiredPoints}. Remaining: ${customer.rewardPoints}`,
      severity: 'info',
    });

    this.persist();
    return { success: true, redemption };
  }

  getGiftRedemptions(): GiftRedemption[] {
    return this.data.giftRedemptions;
  }

  // --- CMS SECTIONS & BUILDER ---
  getCMSSections(): CMSSection[] {
    return this.data.cmsSections.sort((a, b) => a.displayOrder - b.displayOrder);
  }

  saveCMSSections(sections: CMSSection[], actorName = 'Admin'): CMSSection[] {
    this.data.cmsSections = sections;
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: 'Published Homepage Builder Sections',
      module: 'CMS',
      details: `Updated ${sections.length} layout sections. Changes live immediately.`,
      severity: 'info',
    });
    this.persist();
    return this.data.cmsSections;
  }

  // --- BANNERS ---
  getBanners(): Banner[] {
    return this.data.banners.sort((a, b) => a.displayOrder - b.displayOrder);
  }

  saveBanner(banner: Banner, actorName = 'Admin'): Banner {
    const idx = this.data.banners.findIndex((b) => b.id === banner.id);
    if (idx >= 0) {
      this.data.banners[idx] = banner;
    } else {
      banner.id = banner.id || 'ban-' + Date.now();
      this.data.banners.push(banner);
    }
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: `Saved Hero Banner: ${banner.title}`,
      module: 'CMS',
      details: `URL: ${banner.buttonUrl}`,
      severity: 'info',
    });
    this.persist();
    return banner;
  }

  deleteBanner(id: string): boolean {
    this.data.banners = this.data.banners.filter((b) => b.id !== id);
    this.persist();
    return true;
  }

  // --- BLOG CMS ---
  getBlogPosts(): BlogPost[] {
    return this.data.blogPosts;
  }

  getBlogPostBySlug(slug: string): BlogPost | undefined {
    return this.data.blogPosts.find((p) => p.slug === slug);
  }

  saveBlogPost(post: BlogPost, actorName = 'Admin'): BlogPost {
    const idx = this.data.blogPosts.findIndex((p) => p.id === post.id);
    if (idx >= 0) {
      this.data.blogPosts[idx] = post;
    } else {
      post.id = post.id || 'post-' + Date.now();
      this.data.blogPosts.unshift(post);
    }
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: `Saved Blog Article: ${post.title}`,
      module: 'CMS',
      details: `Slug: ${post.slug}, Status: ${post.status}`,
      severity: 'info',
    });
    this.persist();
    return post;
  }

  deleteBlogPost(id: string): boolean {
    this.data.blogPosts = this.data.blogPosts.filter((p) => p.id !== id);
    this.persist();
    return true;
  }

  // --- CMS PAGES ---
  getCMSPages(): CMSPage[] {
    return this.data.cmsPages;
  }

  getCMSPageBySlug(slug: string): CMSPage | undefined {
    return this.data.cmsPages.find((p) => p.slug === slug);
  }

  saveCMSPage(page: CMSPage, actorName = 'Admin'): CMSPage {
    const idx = this.data.cmsPages.findIndex((p) => p.id === page.id);
    page.updatedAt = new Date().toISOString();
    if (idx >= 0) {
      this.data.cmsPages[idx] = page;
    } else {
      page.id = page.id || 'page-' + Date.now();
      this.data.cmsPages.push(page);
    }
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: `Updated CMS Page: ${page.title}`,
      module: 'CMS',
      details: `Slug: /${page.slug}`,
      severity: 'info',
    });
    this.persist();
    return page;
  }

  // --- MEDIA LIBRARY ---
  getMediaItems(): MediaItem[] {
    return this.data.mediaLibrary;
  }

  saveMediaItem(item: MediaItem): MediaItem {
    item.id = item.id || 'media-' + Date.now();
    item.createdAt = new Date().toISOString();
    this.data.mediaLibrary.unshift(item);
    this.persist();
    return item;
  }

  deleteMediaItem(id: string): boolean {
    this.data.mediaLibrary = this.data.mediaLibrary.filter((m) => m.id !== id);
    this.persist();
    return true;
  }

  // --- REDIRECTS (301 / 302) ---
  getRedirects(): RedirectRule[] {
    return this.data.redirects;
  }

  addRedirect(rule: RedirectRule): RedirectRule {
    this.data.redirects.unshift(rule);
    this.persist();
    return rule;
  }

  deleteRedirect(id: string): boolean {
    this.data.redirects = this.data.redirects.filter((r) => r.id !== id);
    this.persist();
    return true;
  }

  recordRedirectHit(id: string): void {
    const r = this.data.redirects.find((x) => x.id === id);
    if (r) {
      r.hitCount += 1;
      this.persist();
    }
  }

  // --- SUPPORT TICKETS ---
  getSupportTickets(): SupportTicket[] {
    return this.data.supportTickets;
  }

  getSupportTicketById(id: string): SupportTicket | undefined {
    return this.data.supportTickets.find((t) => t.id === id || t.ticketNumber === id);
  }

  createSupportTicket(ticketData: {
    customerName: string;
    customerPhone: string;
    orderId?: string;
    category: SupportTicket['category'];
    subject: string;
    description: string;
    priority?: SupportTicket['priority'];
  }): SupportTicket {
    const now = new Date().toISOString();
    const ticketNumber = `TCK-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;

    const newTicket: SupportTicket = {
      id: 'tkt-' + Date.now(),
      ticketNumber,
      customerId: 'cust-' + ticketData.customerPhone.replace(/[^0-9]/g, ''),
      customerName: ticketData.customerName,
      customerPhone: ticketData.customerPhone,
      orderId: ticketData.orderId,
      category: ticketData.category,
      subject: ticketData.subject,
      description: ticketData.description,
      priority: ticketData.priority || 'medium',
      status: 'Open',
      createdAt: now,
      updatedAt: now,
      messages: [
        {
          id: 'msg-' + Date.now(),
          sender: 'customer',
          senderName: ticketData.customerName,
          text: ticketData.description,
          timestamp: now,
        },
      ],
    };

    this.data.supportTickets.unshift(newTicket);
    this.persist();
    return newTicket;
  }

  replySupportTicket(ticketId: string, text: string, sender: 'agent' | 'customer', senderName: string): SupportTicket | undefined {
    const ticket = this.getSupportTicketById(ticketId);
    if (!ticket) return undefined;

    ticket.messages.push({
      id: 'msg-' + Date.now(),
      sender,
      senderName,
      text,
      timestamp: new Date().toISOString(),
    });
    ticket.updatedAt = new Date().toISOString();
    if (sender === 'agent' && ticket.status === 'Open') {
      ticket.status = 'In progress';
    }
    this.persist();
    return ticket;
  }

  updateTicketStatus(ticketId: string, status: SupportTicket['status'], assignedAgent?: string): SupportTicket | undefined {
    const ticket = this.getSupportTicketById(ticketId);
    if (!ticket) return undefined;
    ticket.status = status;
    if (assignedAgent) ticket.assignedAgent = assignedAgent;
    ticket.updatedAt = new Date().toISOString();
    this.persist();
    return ticket;
  }

  // --- LIVE CHAT MESSAGES ---
  getLiveChatMessages(): ChatMessage[] {
    return this.data.liveChatMessages;
  }

  addLiveChatMessage(msg: Omit<ChatMessage, 'id' | 'timestamp'>): ChatMessage {
    const fullMsg: ChatMessage = {
      ...msg,
      id: 'chat-' + Date.now(),
      timestamp: new Date().toISOString(),
    };
    this.data.liveChatMessages.push(fullMsg);
    // Keep max 200 messages in memory
    if (this.data.liveChatMessages.length > 200) {
      this.data.liveChatMessages = this.data.liveChatMessages.slice(-200);
    }
    this.persist();
    return fullMsg;
  }

  // --- SUPPORT CONTACT SETTINGS ---
  getContactSettings(): SupportContactSettings {
    return this.data.supportContact;
  }

  updateContactSettings(settings: SupportContactSettings, actorName = 'Admin'): SupportContactSettings {
    this.data.supportContact = settings;
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Staff' },
      action: 'Updated Support Channels & Phone Numbers',
      module: 'Support',
      details: `Phone: ${settings.phoneNumber}, WhatsApp: ${settings.whatsappNumber}`,
      severity: 'info',
    });
    this.persist();
    return this.data.supportContact;
  }

  // --- CUSTOMERS & PHONE AUTH ---
  getCustomerByPhone(phone: string): CustomerUser | undefined {
    const clean = phone.replace(/[^0-9]/g, '');
    return this.data.customers.find((c) => c.phone.replace(/[^0-9]/g, '') === clean);
  }

  createCustomer(data: { name: string; phone: string; email?: string; address?: string; area?: string }): CustomerUser {
    const newCustomer: CustomerUser = {
      id: 'cust-' + Date.now(),
      name: data.name,
      phone: data.phone,
      email: data.email,
      address: data.address,
      area: data.area,
      rewardPoints: 100, // Welcome signup bonus
      tier: 'Bronze',
      totalSpent: 0,
      wishlistProductIds: [],
      createdAt: new Date().toISOString(),
    };
    this.data.customers.unshift(newCustomer);
    this.persist();
    return newCustomer;
  }

  updateCustomerProfile(phone: string, updates: Partial<CustomerUser>): CustomerUser | undefined {
    const customer = this.getCustomerByPhone(phone);
    if (!customer) return undefined;
    Object.assign(customer, updates);
    this.persist();
    return customer;
  }

  toggleCustomerWishlist(phone: string, productId: string): { isWishlisted: boolean; count: number } {
    const customer = this.getCustomerByPhone(phone);
    if (!customer) return { isWishlisted: false, count: 0 };

    const idx = customer.wishlistProductIds.indexOf(productId);
    if (idx >= 0) {
      customer.wishlistProductIds.splice(idx, 1);
      this.persist();
      return { isWishlisted: false, count: customer.wishlistProductIds.length };
    } else {
      customer.wishlistProductIds.push(productId);
      this.persist();
      return { isWishlisted: true, count: customer.wishlistProductIds.length };
    }
  }

  private updateCustomerTier(customer: CustomerUser) {
    const spent = customer.totalSpent;
    const th = this.data.rewardSettings.tierThresholds;
    if (spent >= th.platinum) customer.tier = 'Platinum';
    else if (spent >= th.gold) customer.tier = 'Gold';
    else if (spent >= th.silver) customer.tier = 'Silver';
    else customer.tier = 'Bronze';
  }

  // --- STAFF & RBAC ---
  getCustomers(): CustomerUser[] {
    return this.data.customers;
  }

  getStaffUsers(): StaffUser[] {
    return this.data.staffUsers;
  }

  getStaffRoles(): StaffRole[] {
    return this.data.staffRoles;
  }

  private findLinkedStaffUser(user: { id?: string; email?: string; phone?: string }): StaffUser | undefined {
    const cleanPhone = (user.phone || '').replace(/[^0-9]/g, '');
    const emailLower = (user.email || '').trim().toLowerCase();
    return this.data.staffUsers.find((s) => {
      if (s.id === user.id || (s as StaffUser & { customerId?: string }).customerId === user.id) return true;
      if (emailLower && s.email && s.email.trim().toLowerCase() === emailLower) return true;
      if (cleanPhone && s.phone && s.phone.replace(/[^0-9]/g, '') === cleanPhone) return true;
      return false;
    });
  }

  getRegisteredUsersWithRoles() {
    const matchedStaffIds = new Set<string>();
    const results: Array<{
      id: string;
      customerId?: string;
      staffUserId?: string;
      name: string;
      email: string;
      phone: string;
      tier: string;
      rewardPoints: number;
      totalSpent: number;
      createdAt: string;
      hasAdminAccess: boolean;
      roleId: string | null;
      roleName: string;
      source: 'customer' | 'staff';
    }> = [];

    for (const cust of this.data.customers) {
      const linkedStaff = this.findLinkedStaffUser(cust);
      if (linkedStaff) matchedStaffIds.add(linkedStaff.id);
      const hasAdminAccess = Boolean(linkedStaff && linkedStaff.isActive);
      results.push({
        id: cust.id,
        customerId: cust.id,
        staffUserId: linkedStaff?.id,
        name: cust.name,
        email: cust.email || linkedStaff?.email || '',
        phone: cust.phone,
        tier: cust.tier || 'Bronze',
        rewardPoints: cust.rewardPoints || 0,
        totalSpent: cust.totalSpent || 0,
        createdAt: cust.createdAt,
        hasAdminAccess,
        roleId: hasAdminAccess ? linkedStaff!.roleId : null,
        roleName: hasAdminAccess ? linkedStaff!.roleName : 'Customer',
        source: 'customer',
      });
    }

    for (const staff of this.data.staffUsers) {
      if (matchedStaffIds.has(staff.id)) continue;
      const hasAdminAccess = Boolean(staff.isActive);
      results.push({
        id: staff.id,
        staffUserId: staff.id,
        name: staff.name,
        email: staff.email,
        phone: staff.phone,
        tier: 'Staff',
        rewardPoints: 0,
        totalSpent: 0,
        createdAt: staff.createdAt,
        hasAdminAccess,
        roleId: hasAdminAccess ? staff.roleId : null,
        roleName: hasAdminAccess ? staff.roleName : 'Revoked',
        source: 'staff',
      });
    }

    return results;
  }

  grantUserAdminAccess(
    userId: string,
    roleId: string,
    actorName = 'Super Admin'
  ): { success: boolean; status?: number; error?: string; user?: ReturnType<DatabaseService['getRegisteredUsersWithRoles']>[number] } {
    const role = this.data.staffRoles.find((r) => r.id === roleId);
    if (!role) {
      return { success: false, status: 400, error: 'Selected administrative role does not exist.' };
    }

    const customer = this.data.customers.find((c) => c.id === userId);
    const directStaff = this.data.staffUsers.find((s) => s.id === userId);
    if (!customer && !directStaff) {
      return { success: false, status: 404, error: 'Registered user not found.' };
    }

    const targetName = customer?.name || directStaff!.name;
    const targetPhone = customer?.phone || directStaff!.phone || '';
    const targetEmail =
      customer?.email ||
      directStaff?.email ||
      `${(targetPhone || userId).replace(/[^a-zA-Z0-9]/g, '')}@staff.suzitmart.local`;

    let staffRecord = directStaff || (customer ? this.findLinkedStaffUser(customer) : undefined);

    if (staffRecord) {
      staffRecord.roleId = role.id;
      staffRecord.roleName = role.name;
      staffRecord.isActive = true;
      staffRecord.name = targetName;
      staffRecord.phone = targetPhone;
      if (!staffRecord.email && targetEmail) staffRecord.email = targetEmail;
    } else {
      staffRecord = {
        id: 'staff-' + Date.now(),
        name: targetName,
        email: targetEmail,
        phone: targetPhone,
        roleId: role.id,
        roleName: role.name,
        isActive: true,
        twoFactorEnabled: false,
        createdAt: new Date().toISOString(),
        ...(customer ? { customerId: customer.id } : {}),
      } as StaffUser & { customerId?: string };
      this.data.staffUsers.push(staffRecord);
    }

    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Super Admin' },
      action: `Granted Admin Access (${role.name}) to ${targetName}`,
      module: 'Staff',
      details: `User ID: ${userId}, Phone: ${targetPhone || 'N/A'}, Role: ${role.name}`,
      severity: 'warning',
    });

    this.saveDatabaseSync(this.data);
    const updatedUser = this.getRegisteredUsersWithRoles().find((u) => u.id === userId || u.staffUserId === staffRecord!.id);
    return { success: true, user: updatedUser };
  }

  revokeUserAdminAccess(
    userId: string,
    actorName = 'Super Admin'
  ): { success: boolean; status?: number; error?: string; user?: ReturnType<DatabaseService['getRegisteredUsersWithRoles']>[number] } {
    const customer = this.data.customers.find((c) => c.id === userId);
    const directStaff = this.data.staffUsers.find((s) => s.id === userId);
    if (!customer && !directStaff) {
      return { success: false, status: 404, error: 'Registered user not found.' };
    }

    const staffRecord = directStaff || (customer ? this.findLinkedStaffUser(customer) : undefined);
    if (!staffRecord || !staffRecord.isActive) {
      return { success: false, status: 400, error: 'User does not currently have active administrative access.' };
    }

    const isSuperAdminRole = (s: StaffUser) =>
      s.isActive &&
      (s.roleId === 'role-superadmin' ||
        s.roleId === 'role-super-admin' ||
        (s.roleName || '').toLowerCase() === 'super admin');

    if (isSuperAdminRole(staffRecord)) {
      const activeSuperAdmins = this.data.staffUsers.filter(isSuperAdminRole);
      if (activeSuperAdmins.length <= 1) {
        return {
          success: false,
          status: 400,
          error: 'Cannot revoke access from the last active Super Admin.',
        };
      }
    }

    const previousRole = staffRecord.roleName;
    staffRecord.isActive = false;
    const targetName = customer?.name || staffRecord.name;

    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Super Admin' },
      action: `Revoked Admin Access from ${targetName}`,
      module: 'Staff',
      details: `User ID: ${userId}, Previous Role: ${previousRole}`,
      severity: 'warning',
    });

    this.saveDatabaseSync(this.data);
    const updatedUser = this.getRegisteredUsersWithRoles().find((u) => u.id === userId || u.staffUserId === staffRecord.id);
    return { success: true, user: updatedUser };
  }

  saveStaffRole(role: StaffRole, actorName = 'Super Admin'): StaffRole {
    const idx = this.data.staffRoles.findIndex((r) => r.id === role.id);
    if (idx >= 0) {
      this.data.staffRoles[idx] = role;
    } else {
      role.id = role.id || 'role-' + Date.now();
      this.data.staffRoles.push(role);
    }
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Super Admin' },
      action: `Saved Custom Role & Permissions: ${role.name}`,
      module: 'Staff',
      details: `Role ID: ${role.id}`,
      severity: 'warning',
    });
    this.persist();
    return role;
  }

  saveStaffUser(user: StaffUser, actorName = 'Super Admin'): StaffUser {
    const idx = this.data.staffUsers.findIndex((u) => u.id === user.id);
    if (idx >= 0) {
      this.data.staffUsers[idx] = user;
    } else {
      user.id = user.id || 'staff-' + Date.now();
      user.createdAt = new Date().toISOString();
      this.data.staffUsers.push(user);
    }
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Super Admin' },
      action: `Saved Moderator Profile: ${user.name} (${user.roleName})`,
      module: 'Staff',
      details: `Email: ${user.email}, Phone: ${user.phone}`,
      severity: 'warning',
    });
    this.persist();
    return user;
  }

  // --- CART ABANDONMENT & CUSTOMER DELIVERY RATIOS ---
  getCartAbandonments(): CartAbandonmentRecord[] {
    return [...(this.data.cartAbandonments || [])].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  upsertCartAbandonment(payload: {
    customerName: string;
    customerPhone: string;
    address: string;
    area: string;
    isDhaka: boolean;
    items: CartAbandonmentRecord['items'];
    subtotal: number;
    customerIp?: string;
  }): CartAbandonmentRecord {
    if (!this.data.cartAbandonments) this.data.cartAbandonments = [];
    const clean = payload.customerPhone.replace(/[^0-9]/g, '');
    const tail10 = clean.length >= 10 ? clean.slice(-10) : clean;
    const existing = this.data.cartAbandonments.find((r) => {
      const rDigits = r.customerPhone.replace(/[^0-9]/g, '');
      const rTail = rDigits.length >= 10 ? rDigits.slice(-10) : rDigits;
      return r.status === 'pending' && tail10.length >= 10 && rTail === tail10;
    });
    const now = new Date().toISOString();
    if (existing) {
      existing.customerName = payload.customerName || existing.customerName;
      existing.address = payload.address || existing.address;
      existing.area = payload.area || existing.area;
      existing.isDhaka = payload.isDhaka;
      if (payload.items && payload.items.length > 0) existing.items = payload.items;
      if (payload.subtotal > 0) existing.subtotal = payload.subtotal;
      if (payload.customerIp) existing.customerIp = payload.customerIp;
      existing.updatedAt = now;
      this.persist();
      return existing;
    }

    const record: CartAbandonmentRecord = {
      id: 'abn-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      customerName: payload.customerName || 'Guest Customer',
      customerPhone: payload.customerPhone,
      address: payload.address || '',
      area: payload.area || (payload.isDhaka ? 'Dhaka' : 'Outside Dhaka'),
      isDhaka: Boolean(payload.isDhaka),
      items: payload.items || [],
      subtotal: Number(payload.subtotal) || 0,
      customerIp: payload.customerIp,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    this.data.cartAbandonments.unshift(record);
    if (this.data.cartAbandonments.length > 250) {
      this.data.cartAbandonments = this.data.cartAbandonments.slice(0, 250);
    }
    this.persist();
    return record;
  }

  updateCartAbandonment(
    id: string,
    patch: Partial<Pick<CartAbandonmentRecord, 'status' | 'notes' | 'convertedOrderId'>>
  ): CartAbandonmentRecord | null {
    if (!this.data.cartAbandonments) return null;
    const item = this.data.cartAbandonments.find((r) => r.id === id);
    if (!item) return null;
    if (patch.status) item.status = patch.status;
    if (patch.notes !== undefined) item.notes = patch.notes;
    if (patch.convertedOrderId) item.convertedOrderId = patch.convertedOrderId;
    item.updatedAt = new Date().toISOString();
    this.persist();
    return item;
  }

  markCartAbandonmentRecoveredByPhone(phone: string, orderId: string): void {
    if (!this.data.cartAbandonments) return;
    const clean = String(phone || '').replace(/[^0-9]/g, '');
    const tail10 = clean.length >= 10 ? clean.slice(-10) : clean;
    if (tail10.length < 10) return;
    let changed = false;
    for (const r of this.data.cartAbandonments) {
      const rDigits = r.customerPhone.replace(/[^0-9]/g, '');
      const rTail = rDigits.length >= 10 ? rDigits.slice(-10) : rDigits;
      if (r.status === 'pending' && rTail === tail10) {
        r.status = 'recovered';
        r.convertedOrderId = orderId;
        r.updatedAt = new Date().toISOString();
        changed = true;
      }
    }
    if (changed) this.persist();
  }

  getCustomerDeliveryRatios(): Record<string, CustomerDeliveryRatio> {
    const map: Record<string, CustomerDeliveryRatio> = {};
    for (const o of this.data.orders || []) {
      const digits = String(o.customerPhone || '').replace(/[^0-9]/g, '');
      const key = digits.length >= 10 ? digits.slice(-10) : digits;
      if (!key) continue;
      if (!map[key]) {
        map[key] = { total: 0, delivered: 0, cancelled: 0, returned: 0, successRate: 100 };
      }
      map[key].total += 1;
      const st = String(o.status || o.orderStatus || '').toLowerCase();
      if (st === 'delivered') map[key].delivered += 1;
      else if (st === 'cancelled') map[key].cancelled += 1;
      else if (st === 'returned' || st === 'refunded') map[key].returned += 1;
    }
    for (const key of Object.keys(map)) {
      const entry = map[key];
      const completed = entry.delivered + entry.cancelled + entry.returned;
      entry.successRate = completed > 0 ? Math.round((entry.delivered / completed) * 100) : 100;
    }
    return map;
  }

  // --- AUDIT LOGS ---
  getAuditLogs(): AuditLog[] {
    return this.data.auditLogs.slice(0, 200);
  }

  addAuditLog(log: AuditLog): void {
    this.data.auditLogs.unshift(log);
    if (this.data.auditLogs.length > 500) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 500);
    }
    this.persist();
  }

  // --- ADMIN PASSWORD AUTHENTICATION ---
  private hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  private verifyPasswordHash(password: string, storedHash?: string): boolean {
    if (!storedHash || !storedHash.includes(':')) return false;
    const [salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) return false;
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  }

  private verifyEnvPasscode(password: string, envSecret?: string): boolean {
    const expected = (envSecret || '').trim();
    if (!expected) return false;
    const actualDigest = crypto.createHash('sha256').update(password).digest();
    const expectedDigest = crypto.createHash('sha256').update(expected).digest();
    return crypto.timingSafeEqual(actualDigest, expectedDigest);
  }

  getAdminAuthStatus() {
    const envSuper = Boolean(process.env.SUPERADMIN_PASSWORD && process.env.SUPERADMIN_PASSWORD.trim());
    const envAdmin = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim());
    const dbSuper = Boolean(this.data.adminCredentials?.superAdminHash);
    const dbAdmin = Boolean(this.data.adminCredentials?.adminHash);
    const superConfigured = envSuper || dbSuper;
    const adminConfigured = envAdmin || dbAdmin;
    return {
      configured: superConfigured && adminConfigured,
      envConfigured: {
        superadmin: envSuper,
        admin: envAdmin,
      },
      rolesConfigured: {
        superadmin: superConfigured,
        admin: adminConfigured,
      },
      updatedAt: this.data.adminCredentials?.updatedAt || null,
    };
  }

  setupInitialAdminPasswords(
    superAdminPassword: string,
    adminPassword: string
  ): { success: boolean; status?: number; error?: string } {
    const currentStatus = this.getAdminAuthStatus();
    if (currentStatus.configured) {
      return {
        success: false,
        status: 403,
        error: 'Admin credentials are already configured. Initial setup is locked.',
      };
    }

    if (!superAdminPassword || superAdminPassword.length < 6 || !adminPassword || adminPassword.length < 6) {
      return {
        success: false,
        status: 400,
        error: 'Both Super Admin and Admin passwords must be at least 6 characters long.',
      };
    }

    this.data.adminCredentials = {
      superAdminHash: this.hashPassword(superAdminPassword),
      adminHash: this.hashPassword(adminPassword),
      updatedAt: new Date().toISOString(),
    };

    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'system', name: 'Super Admin Setup', role: 'Super Admin' },
      action: 'Initialized Admin & Super Admin Password Authentication',
      module: 'Security',
      details: 'Password hashes created via one-time admin security bootstrap.',
      severity: 'warning',
    });

    this.saveDatabaseSync(this.data);
    return { success: true };
  }

  verifyAdminPassword(roleType: 'superadmin' | 'admin', password: string): boolean {
    if (!password) return false;
    if (roleType === 'superadmin') {
      if (process.env.SUPERADMIN_PASSWORD && process.env.SUPERADMIN_PASSWORD.trim()) {
        return this.verifyEnvPasscode(password, process.env.SUPERADMIN_PASSWORD);
      }
      return this.verifyPasswordHash(password, this.data.adminCredentials?.superAdminHash);
    }

    if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim()) {
      return this.verifyEnvPasscode(password, process.env.ADMIN_PASSWORD);
    }
    return this.verifyPasswordHash(password, this.data.adminCredentials?.adminHash);
  }

  updateAdminRolePassword(
    targetRole: 'superadmin' | 'admin',
    newPassword: string,
    actorName = 'Super Admin'
  ): { success: boolean; status?: number; error?: string } {
    if (targetRole === 'superadmin' && process.env.SUPERADMIN_PASSWORD && process.env.SUPERADMIN_PASSWORD.trim()) {
      return {
        success: false,
        status: 400,
        error: 'Super Admin password is managed via environment configuration.',
      };
    }
    if (targetRole === 'admin' && process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim()) {
      return {
        success: false,
        status: 400,
        error: 'Admin password is managed via environment configuration.',
      };
    }
    if (!newPassword || newPassword.length < 6) {
      return {
        success: false,
        status: 400,
        error: 'New password must be at least 6 characters long.',
      };
    }

    if (!this.data.adminCredentials) {
      this.data.adminCredentials = {};
    }
    if (targetRole === 'superadmin') {
      this.data.adminCredentials.superAdminHash = this.hashPassword(newPassword);
    } else {
      this.data.adminCredentials.adminHash = this.hashPassword(newPassword);
    }
    this.data.adminCredentials.updatedAt = new Date().toISOString();

    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Super Admin' },
      action: `Updated ${targetRole === 'superadmin' ? 'Super Admin' : 'Admin'} Panel Password`,
      module: 'Security',
      details: `Credential rotated by ${actorName}.`,
      severity: 'critical',
    });

    this.saveDatabaseSync(this.data);
    return { success: true };
  }

  getAdminSessionVersion(): number {
    return typeof this.data.adminSessionVersion === 'number' ? this.data.adminSessionVersion : 1;
  }

  bumpAdminSessionVersion(roleTypeToKeep?: 'superadmin' | 'none'): number {
    const nextVer = this.getAdminSessionVersion() + 1;
    this.data.adminSessionVersion = nextVer;
    if (Array.isArray(this.data.adminSessions)) {
      if (roleTypeToKeep === 'superadmin') {
        this.data.adminSessions = this.data.adminSessions.filter((s) => s.roleType === 'superadmin');
      } else if (roleTypeToKeep === 'none') {
        this.data.adminSessions = [];
      }
    }
    this.saveDatabaseSync(this.data);
    return nextVer;
  }

  createAdminSession(
    payload: {
      roleType: 'superadmin' | 'admin';
      userId: string;
      name: string;
      email: string;
      roleId: string;
    },
    ttlMs = 30 * 24 * 60 * 60 * 1000
  ): string {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const idHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const now = Date.now();
    const existing = Array.isArray(this.data.adminSessions) ? this.data.adminSessions : [];
    const active = existing.filter((s) => new Date(s.expiresAt).getTime() > now).slice(0, 29);
    active.unshift({
      idHash,
      roleType: payload.roleType,
      userId: payload.userId,
      name: payload.name,
      email: payload.email,
      roleId: payload.roleId,
      ver: this.getAdminSessionVersion(),
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + ttlMs).toISOString(),
    });
    this.data.adminSessions = active;
    this.saveDatabaseSync(this.data);
    return rawToken;
  }

  verifyAdminSessionCookie(rawToken: string): {
    roleType: 'superadmin' | 'admin';
    userId: string;
    name: string;
    email: string;
    roleId: string;
    ver: number;
  } | null {
    const clean = String(rawToken || '').trim();
    if (!clean || clean.length < 16) return null;
    const targetHash = crypto.createHash('sha256').update(clean).digest('hex');
    const sessions = Array.isArray(this.data.adminSessions) ? this.data.adminSessions : [];
    const now = Date.now();
    const currentVer = this.getAdminSessionVersion();
    const match = sessions.find((s) => {
      if (!s?.idHash || s.idHash.length !== targetHash.length) return false;
      try {
        return crypto.timingSafeEqual(Buffer.from(s.idHash, 'utf8'), Buffer.from(targetHash, 'utf8'));
      } catch {
        return false;
      }
    });
    if (!match) return null;
    if (new Date(match.expiresAt).getTime() <= now) {
      this.data.adminSessions = sessions.filter((s) => s.idHash !== match.idHash);
      this.saveDatabaseSync(this.data);
      return null;
    }
    if (match.roleType !== 'superadmin' && match.ver !== currentVer) {
      return null;
    }
    return {
      roleType: match.roleType,
      userId: match.userId,
      name: match.name,
      email: match.email,
      roleId: match.roleId,
      ver: match.ver,
    };
  }

  revokeAdminSessionCookie(rawToken: string): void {
    const clean = String(rawToken || '').trim();
    if (!clean || !Array.isArray(this.data.adminSessions)) return;
    const targetHash = crypto.createHash('sha256').update(clean).digest('hex');
    const before = this.data.adminSessions.length;
    this.data.adminSessions = this.data.adminSessions.filter((s) => s.idHash !== targetHash);
    if (this.data.adminSessions.length !== before) {
      this.saveDatabaseSync(this.data);
    }
  }

  // --- META PIXEL, CAPI LOGS & AD SPEND ---
  getMetaPixelSettings(): MetaPixelSettings {
    const saved = this.data.metaPixelSettings || DEFAULT_META_PIXEL_SETTINGS;
    const envPixelId = (process.env.META_PIXEL_ID || '').trim();
    const envToken = (process.env.META_CAPI_ACCESS_TOKEN || '').trim();
    const envTestCode = (process.env.META_TEST_EVENT_CODE || '').trim();
    const resolvedPixelId = (saved.pixelId || envPixelId || '').trim();
    const resolvedToken = (saved.capiAccessToken || envToken || '').trim();
    return {
      ...DEFAULT_META_PIXEL_SETTINGS,
      ...saved,
      pixelId: resolvedPixelId,
      capiAccessToken: resolvedToken,
      testEventCode: (saved.testEventCode || envTestCode || '').trim(),
      events: {
        ...DEFAULT_META_PIXEL_SETTINGS.events,
        ...(saved.events || {}),
      },
    };
  }

  saveMetaPixelSettings(updates: Partial<MetaPixelSettings>, actorName = 'Admin'): MetaPixelSettings {
    const current = this.data.metaPixelSettings || { ...DEFAULT_META_PIXEL_SETTINGS };
    const next: MetaPixelSettings = {
      ...DEFAULT_META_PIXEL_SETTINGS,
      ...current,
      ...updates,
      events: {
        ...DEFAULT_META_PIXEL_SETTINGS.events,
        ...(current.events || {}),
        ...(updates.events || {}),
      },
      updatedAt: new Date().toISOString(),
    };
    this.data.metaPixelSettings = next;
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Admin' },
      action: 'Updated Meta Pixel & Conversions API Settings',
      module: 'Marketing',
      details: `Pixel ${next.pixelId ? next.pixelId.slice(0, 6) + '...' : 'unset'} · Enabled: ${next.enabled} · CAPI: ${next.capiEnabled}`,
      severity: 'info',
    });
    this.saveDatabaseSync(this.data);
    return this.getMetaPixelSettings();
  }

  getMetaPixelEventLogs(): MetaPixelEventLog[] {
    return Array.isArray(this.data.metaPixelEventLogs) ? this.data.metaPixelEventLogs : [];
  }

  appendMetaPixelEventLog(entry: MetaPixelEventLog): MetaPixelEventLog {
    if (!Array.isArray(this.data.metaPixelEventLogs)) {
      this.data.metaPixelEventLogs = [];
    }
    this.data.metaPixelEventLogs.unshift(entry);
    if (this.data.metaPixelEventLogs.length > 1000) {
      this.data.metaPixelEventLogs = this.data.metaPixelEventLogs.slice(0, 1000);
    }
    this.saveDatabaseSync(this.data);
    return entry;
  }

  clearMetaPixelEventLogs(): void {
    this.data.metaPixelEventLogs = [];
    this.saveDatabaseSync(this.data);
  }

  getMetaAdSpendEntries(): MetaAdSpendEntry[] {
    return Array.isArray(this.data.metaAdSpendEntries) ? this.data.metaAdSpendEntries : [];
  }

  addMetaAdSpendEntry(entry: MetaAdSpendEntry): MetaAdSpendEntry {
    if (!Array.isArray(this.data.metaAdSpendEntries)) {
      this.data.metaAdSpendEntries = [];
    }
    this.data.metaAdSpendEntries.unshift(entry);
    this.saveDatabaseSync(this.data);
    return entry;
  }

  deleteMetaAdSpendEntry(id: string): boolean {
    if (!Array.isArray(this.data.metaAdSpendEntries)) return false;
    const before = this.data.metaAdSpendEntries.length;
    this.data.metaAdSpendEntries = this.data.metaAdSpendEntries.filter((e) => e.id !== id);
    if (this.data.metaAdSpendEntries.length !== before) {
      this.saveDatabaseSync(this.data);
      return true;
    }
    return false;
  }

  // --- GOOGLE ANALYTICS 4 & SEARCH CONSOLE ---
  getGoogleAnalyticsSettings(): GoogleAnalyticsSettings {
    const stored = this.data.googleAnalyticsSettings || DEFAULT_GOOGLE_ANALYTICS_SETTINGS;
    return {
      ...DEFAULT_GOOGLE_ANALYTICS_SETTINGS,
      ...stored,
      measurementId: stored.measurementId || (process.env.GA4_MEASUREMENT_ID || '').trim(),
      mpApiSecret: stored.mpApiSecret || (process.env.GA4_API_SECRET || '').trim(),
      propertyId: stored.propertyId || (process.env.GA4_PROPERTY_ID || '').trim(),
      gscSiteUrl: stored.gscSiteUrl || (process.env.GSC_SITE_URL || '').trim(),
      gscVerificationCode: stored.gscVerificationCode || (process.env.GSC_VERIFICATION_CODE || '').trim(),
      serviceAccountJson: stored.serviceAccountJson || (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim(),
      events: {
        ...DEFAULT_GOOGLE_ANALYTICS_SETTINGS.events,
        ...(stored.events || {}),
      },
    };
  }

  saveGoogleAnalyticsSettings(patch: Partial<GoogleAnalyticsSettings>, actorName = 'Admin'): GoogleAnalyticsSettings {
    const current = this.getGoogleAnalyticsSettings();
    const next: GoogleAnalyticsSettings = {
      ...current,
      ...patch,
      events: {
        ...current.events,
        ...(patch.events || {}),
      },
      updatedAt: new Date().toISOString(),
    };
    this.data.googleAnalyticsSettings = next;
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Admin' },
      action: 'Updated Google Analytics 4 & Search Console Settings',
      module: 'SEO',
      details: `GA4: ${next.measurementId || 'unset'} · Enabled: ${next.enabled} · GSC: ${next.gscSiteUrl || 'unset'}`,
      severity: 'info',
    });
    this.saveDatabaseSync(this.data);
    return this.getGoogleAnalyticsSettings();
  }

  getGoogleTelemetryLogs(): GoogleTelemetryEventLog[] {
    return Array.isArray(this.data.googleTelemetryLogs) ? this.data.googleTelemetryLogs : [];
  }

  appendGoogleTelemetryLog(entry: GoogleTelemetryEventLog): GoogleTelemetryEventLog {
    if (!Array.isArray(this.data.googleTelemetryLogs)) {
      this.data.googleTelemetryLogs = [];
    }
    this.data.googleTelemetryLogs.unshift(entry);
    if (this.data.googleTelemetryLogs.length > 2000) {
      this.data.googleTelemetryLogs = this.data.googleTelemetryLogs.slice(0, 2000);
    }
    this.saveDatabaseSync(this.data);
    return entry;
  }

  clearGoogleTelemetryLogs(): void {
    this.data.googleTelemetryLogs = [];
    this.saveDatabaseSync(this.data);
  }

  getGscQuerySnapshots(): GscQuerySnapshotEntry[] {
    return Array.isArray(this.data.gscQuerySnapshots) ? this.data.gscQuerySnapshots : [];
  }

  upsertGscQuerySnapshots(entries: GscQuerySnapshotEntry[]): GscQuerySnapshotEntry[] {
    if (!Array.isArray(this.data.gscQuerySnapshots)) {
      this.data.gscQuerySnapshots = [];
    }
    const byKey = new Map<string, GscQuerySnapshotEntry>();
    for (const existing of this.data.gscQuerySnapshots) {
      byKey.set(`${existing.date}|${existing.query.toLowerCase()}|${existing.page}`, existing);
    }
    for (const item of entries) {
      byKey.set(`${item.date}|${item.query.toLowerCase()}|${item.page}`, item);
    }
    this.data.gscQuerySnapshots = Array.from(byKey.values())
      .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
      .slice(0, 1000);
    this.saveDatabaseSync(this.data);
    return this.data.gscQuerySnapshots;
  }

  clearGscQuerySnapshots(): void {
    this.data.gscQuerySnapshots = [];
    this.saveDatabaseSync(this.data);
  }

  // --- AI LANDING PAGES ---
  getLandingPages(): LandingPage[] {
    if (!Array.isArray(this.data.landingPages)) {
      this.data.landingPages = DEFAULT_INITIAL_LANDING_PAGES;
    }
    return [...this.data.landingPages].sort(
      (a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
    );
  }

  getLandingPageByIdOrSlug(idOrSlug: string): LandingPage | undefined {
    const clean = String(idOrSlug || '').trim().toLowerCase();
    if (!clean) return undefined;
    return this.getLandingPages().find(
      (lp) => lp.id.toLowerCase() === clean || lp.slug.toLowerCase() === clean
    );
  }

  saveLandingPage(page: Partial<LandingPage>, actorName = 'Admin'): LandingPage {
    if (!Array.isArray(this.data.landingPages)) {
      this.data.landingPages = [];
    }
    const now = new Date().toISOString();
    const rawSlug = String(page.slug || page.productName || page.title || `lp-${Date.now()}`)
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 72) || `lp-${Date.now()}`;

    const existingIdx = page.id
      ? this.data.landingPages.findIndex((lp) => lp.id === page.id)
      : -1;

    // Ensure unique slug across other pages
    let uniqueSlug = rawSlug;
    let suffix = 2;
    while (
      this.data.landingPages.some(
        (lp, i) => i !== existingIdx && lp.slug.toLowerCase() === uniqueSlug.toLowerCase()
      )
    ) {
      uniqueSlug = `${rawSlug.slice(0, 62)}-${suffix}`;
      suffix++;
    }

    if (existingIdx >= 0) {
      const existing = this.data.landingPages[existingIdx];
      const updated: LandingPage = {
        ...existing,
        ...page,
        id: existing.id,
        slug: uniqueSlug,
        updatedAt: now,
      };
      this.data.landingPages[existingIdx] = updated;
      this.addAuditLog({
        id: 'log-' + Date.now(),
        timestamp: now,
        actor: { id: 'admin', name: actorName, role: 'Admin' },
        action: `Updated Landing Page: ${updated.title}`,
        module: 'CMS',
        details: `URL: /lp/${updated.slug} · Status: ${updated.status}`,
        severity: 'info',
      });
      this.saveDatabaseSync(this.data);
      return updated;
    }

    const created: LandingPage = {
      id: `lp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      slug: uniqueSlug,
      status: page.status || 'draft',
      title: page.title || page.productName || 'New Item Landing Page',
      aiPrompt: page.aiPrompt || '',
      language: page.language || 'en',
      theme: page.theme || 'daraz',
      renderMode: page.renderMode === 'custom_code' ? 'custom_code' : 'structured',
      customHtml: page.customHtml,
      showNativeOrderForm: page.showNativeOrderForm !== undefined ? Boolean(page.showNativeOrderForm) : true,
      sourceFiles: Array.isArray(page.sourceFiles) ? page.sourceFiles : undefined,
      linkedProductId: page.linkedProductId,
      productName: page.productName || 'Featured Item',
      productImage: page.productImage || '/assets/images/lp_studio_flagship_hero.jpg',
      galleryImages:
        Array.isArray(page.galleryImages) && page.galleryImages.length > 0
          ? page.galleryImages
          : [page.productImage || '/assets/images/lp_studio_flagship_hero.jpg'],
      galleryCaptions: Array.isArray(page.galleryCaptions) ? page.galleryCaptions : [],
      price: Number(page.price || 0),
      compareAtPrice: page.compareAtPrice ? Number(page.compareAtPrice) : undefined,
      sku: page.sku || '',
      heroEyebrow: page.heroEyebrow || 'Featured Launch',
      heroHeadline: page.heroHeadline || page.productName || 'Featured Offer',
      heroSubheadline: page.heroSubheadline || '',
      primaryCtaLabel: page.primaryCtaLabel || 'Order Now with Cash on Delivery',
      offerNotice: page.offerNotice || 'Dhaka 24h Express Dispatch · 7-Day Replacement Warranty',
      flashCountdownHours: page.flashCountdownHours || 14,
      heroSlides: Array.isArray(page.heroSlides) ? page.heroSlides : [],
      pricingTiers: Array.isArray(page.pricingTiers) ? page.pricingTiers : [],
      proofMetrics: Array.isArray(page.proofMetrics) ? page.proofMetrics : [],
      capabilities: Array.isArray(page.capabilities) ? page.capabilities : [],
      comparisonPoints: Array.isArray(page.comparisonPoints) ? page.comparisonPoints : [],
      testimonials: Array.isArray(page.testimonials) ? page.testimonials : [],
      faqs: Array.isArray(page.faqs) ? page.faqs : [],
      seo: page.seo || {
        title: `${page.productName || 'Landing Page'} | SuzitMart`,
        description: page.heroSubheadline || '',
        ogImage: page.productImage || '/assets/images/lp_studio_flagship_hero.jpg',
      },
      viewsCount: 0,
      ordersCount: 0,
      revenueTotal: 0,
      generatedByAi: Boolean(page.generatedByAi),
      aiModel: page.aiModel,
      createdAt: now,
      updatedAt: now,
    };
    this.data.landingPages.unshift(created);
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: now,
      actor: { id: 'admin', name: actorName, role: 'Admin' },
      action: `Created Landing Page: ${created.title}`,
      module: 'CMS',
      details: `URL: /lp/${created.slug} · Status: ${created.status}`,
      severity: 'info',
    });
    this.saveDatabaseSync(this.data);
    return created;
  }

  deleteLandingPage(id: string, actorName = 'Admin'): boolean {
    if (!Array.isArray(this.data.landingPages)) return false;
    const existing = this.data.landingPages.find((lp) => lp.id === id);
    if (!existing) return false;
    this.data.landingPages = this.data.landingPages.filter((lp) => lp.id !== id);
    this.addAuditLog({
      id: 'log-' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: { id: 'admin', name: actorName, role: 'Admin' },
      action: `Deleted Landing Page: ${existing.title}`,
      module: 'CMS',
      details: `Removed /lp/${existing.slug}`,
      severity: 'warning',
    });
    this.saveDatabaseSync(this.data);
    return true;
  }

  recordLandingPageView(idOrSlug: string): void {
    const clean = String(idOrSlug || '').trim().toLowerCase();
    if (!clean || !Array.isArray(this.data.landingPages)) return;
    const lp = this.data.landingPages.find(
      (item) => item.id.toLowerCase() === clean || item.slug.toLowerCase() === clean
    );
    if (lp) {
      lp.viewsCount = (lp.viewsCount || 0) + 1;
      this.saveDatabaseSync(this.data);
    }
  }

  recordLandingPageOrder(idOrSlug: string, amount: number): void {
    const clean = String(idOrSlug || '').trim().toLowerCase();
    if (!clean || !Array.isArray(this.data.landingPages)) return;
    const lp = this.data.landingPages.find(
      (item) => item.id.toLowerCase() === clean || item.slug.toLowerCase() === clean
    );
    if (lp) {
      lp.ordersCount = (lp.ordersCount || 0) + 1;
      lp.revenueTotal = (lp.revenueTotal || 0) + Math.max(0, Number(amount) || 0);
      this.saveDatabaseSync(this.data);
    }
  }

  // --- BACKUP & RESTORE ---
  exportBackup(): Omit<DatabaseSchema, 'adminCredentials' | 'adminSessions'> {
    const clone = JSON.parse(JSON.stringify(this.data));
    delete clone.adminCredentials;
    delete clone.adminSessions;
    delete clone.adminSessionVersion;
    if (Array.isArray(clone.courierProviders)) {
      clone.courierProviders = clone.courierProviders.map((c: any) => ({
        ...c,
        apiKey: c.apiKey ? '••••••••' : '',
        apiSecret: c.apiSecret ? '••••••••' : '',
        webhookSecret: c.webhookSecret ? '••••••••' : '',
      }));
    }
    if (clone.metaPixelSettings && clone.metaPixelSettings.capiAccessToken) {
      clone.metaPixelSettings.capiAccessToken = '••••••••';
    }
    if (clone.googleAnalyticsSettings) {
      if (clone.googleAnalyticsSettings.mpApiSecret) clone.googleAnalyticsSettings.mpApiSecret = '••••••••';
      if (clone.googleAnalyticsSettings.serviceAccountJson) clone.googleAnalyticsSettings.serviceAccountJson = '••••••••';
    }
    return clone;
  }

  restoreBackup(backupData: Partial<DatabaseSchema>, actorName = 'Super Admin'): boolean {
    try {
      if (backupData.products) this.data.products = backupData.products;
      if (backupData.categories) this.data.categories = backupData.categories;
      if (backupData.brands) this.data.brands = backupData.brands;
      if (backupData.orders) this.data.orders = backupData.orders;
      if (backupData.shippingSettings) this.data.shippingSettings = backupData.shippingSettings;
      if (backupData.cmsSections) this.data.cmsSections = backupData.cmsSections;
      if (backupData.banners) this.data.banners = backupData.banners;
      if (backupData.rewardSettings) this.data.rewardSettings = backupData.rewardSettings;
      if (backupData.gifts) this.data.gifts = backupData.gifts;
      if (backupData.staffRoles) this.data.staffRoles = backupData.staffRoles;
      if (backupData.staffUsers) this.data.staffUsers = backupData.staffUsers;

      this.addAuditLog({
        id: 'log-' + Date.now(),
        timestamp: new Date().toISOString(),
        actor: { id: 'admin', name: actorName, role: 'Super Admin' },
        action: 'Restored Database From External Backup Snapshot',
        module: 'Security',
        details: 'System state restored successfully.',
        severity: 'critical',
      });

      this.persist();
      return true;
    } catch (err) {
      console.error('Failed to restore backup:', err);
      return false;
    }
  }
}

export const db = new DatabaseService();
