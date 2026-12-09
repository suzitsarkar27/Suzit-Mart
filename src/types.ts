export type ProductStatus = 'draft' | 'active' | 'out_of_stock' | 'disabled' | 'archived';

export interface ProductVariant {
  id: string;
  sku: string;
  name: string; // e.g. "8GB / 256GB / Midnight Black"
  attributes: { [key: string]: string }; // { size: 'XL', color: 'Black', storage: '256GB' }
  price: number;
  salePrice?: number;
  stock: number;
  image?: string;
  isAvailable: boolean;
}

export interface ProductSpecification {
  group: string;
  name: string;
  value: string;
}

export interface ProductReview {
  id: string;
  customerName: string;
  rating: number;
  comment: string;
  date: string;
  verifiedPurchase: boolean;
}

export interface SEOMetadata {
  title: string;
  description: string;
  focusKeyword: string;
  secondaryKeywords: string[];
  slug: string;
  canonicalUrl?: string;
  robots: 'index, follow' | 'noindex, follow' | 'noindex, nofollow';
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  twitterCard?: 'summary' | 'summary_large_image';
  schemaType?: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  sku: string;
  shortDescription: string;
  description: string;
  price: number;
  salePrice?: number;
  stock: number;
  brandId: string;
  brandName: string;
  categoryId: string;
  categoryName: string;
  images: string[];
  tags: string[];
  variants: ProductVariant[];
  specifications: ProductSpecification[];
  features: string[];
  relatedProductIds: string[];
  reviews: ProductReview[];
  rating: number;
  reviewCount: number;
  status: ProductStatus;
  isFeatured?: boolean;
  isFlashSale?: boolean;
  seo: SEOMetadata;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  parentId?: string | null;
  image: string;
  bannerImage?: string;
  iconName?: string;
  accentColor?: string;
  badgeText?: string;
  colSpan?: 1 | 2;
  description: string;
  displayOrder: number;
  isActive: boolean;
  seo?: Partial<SEOMetadata> & { metaDescription?: string };
  subcategories?: Category[];
}

export interface CategoryGridConfig {
  layoutMode: 'grid' | 'slider' | 'compact';
  gridColumnsDesktop: 3 | 4 | 5 | 6 | 8;
  gridColumnsMobile: 2 | 3 | 4;
  maxItems: number;
  cardStyle: 'icon_card' | 'tile_banner' | 'minimal_circle';
  iconSize: 'sm' | 'md' | 'lg';
  showDescription: boolean;
  showProductCount: boolean;
  autoSliderEnabled: boolean;
  sliderSpeedSec: number;
  pauseOnHover: boolean;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  logo: string;
  bannerImage?: string;
  description: string;
  website?: string;
  isActive: boolean;
  seo: SEOMetadata;
}

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Packed'
  | 'Ready to Ship'
  | 'Shipped'
  | 'Out for delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Returned'
  | 'Refunded';

export interface OrderItem {
  productId: string;
  variantId?: string;
  name: string;
  productName?: string;
  variantName?: string;
  sku: string;
  price: number;
  quantity: number;
  image: string;
  productImage?: string;
  total: number;
}

export interface OrderTrackingEvent {
  status: OrderStatus | string;
  title: string;
  description: string;
  location?: string;
  timestamp: string;
}

export interface OrderInternalNote {
  id: string;
  text: string;
  author: string;
  createdAt: string;
  isCustomerNote?: boolean;
}

export interface CustomerDeliveryRatio {
  total: number;
  delivered: number;
  cancelled: number;
  returned: number;
  successRate: number;
}

export interface CartAbandonmentRecord {
  id: string;
  customerName: string;
  customerPhone: string;
  address: string;
  area: string;
  isDhaka: boolean;
  items: Array<{
    productId: string;
    variantId?: string;
    productName: string;
    variantName?: string;
    price: number;
    quantity: number;
    image?: string;
  }>;
  subtotal: number;
  customerIp?: string;
  status: 'pending' | 'recovered' | 'dismissed';
  notes?: string;
  convertedOrderId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerIp?: string;
  source?: 'web' | 'manual' | 'cart_recovery';
  assignedModerator?: string;
  scheduledAt?: string;
  customerNote?: string;
  internalNotes?: OrderInternalNote[];
  shippingAddress: {
    address: string;
    area: string; // e.g. "Dhanmondi", "Mirpur", or "Chittagong"
    city: 'Dhaka' | 'Outside Dhaka';
    isDhaka?: boolean;
    notes?: string;
  };
  items: OrderItem[];
  subtotal: number;
  discount: number;
  shippingCharge: number;
  shippingFee?: number;
  rewardPointsUsed?: number;
  rewardDiscount?: number;
  pointsDiscount?: number;
  total: number;
  finalTotal?: number;
  paymentMethod: 'cod' | 'bkash' | 'nagad' | 'card';
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  orderStatus: OrderStatus;
  status?: string;
  courierId?: string;
  courierName?: string;
  courierTrackingCode?: string;
  trackingCode?: string;
  courier?: {
    name?: string;
    provider?: string;
    providerName?: string;
    trackingId?: string;
    trackingCode?: string;
    consignmentId?: string | number;
    invoice?: string;
    status?: string;
    rawStatus?: string;
    deliveryCharge?: number;
    codAmount?: number;
    lastCheckpoint?: string;
    lastCheckpointTime?: string;
    lastSyncedAt?: string;
  } | null;
  deliveryAgentId?: string;
  deliveryAgentName?: string;
  deliveryAgentPhone?: string;
  currentLocation?: {
    lat: number;
    lng: number;
    addressText: string;
    updatedAt: string;
  };
  trackingEvents: OrderTrackingEvent[];
  timeline?: OrderTrackingEvent[];
  attribution?: {
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    utmContent?: string;
    utmTerm?: string;
    fbclid?: string;
    fbp?: string;
    fbc?: string;
    gclid?: string;
    landingPage?: string;
    gaClientId?: string;
  };
  gaClientId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DhakaArea {
  id: string;
  name: string;
  zone: string;
  deliveryCharge: number;
  estimatedDeliveryHours: number;
  isActive: boolean;
}

export interface ShippingSettings {
  dhakaBaseRate: number;
  outsideDhakaBaseRate: number;
  freeShippingThreshold: number;
  enableDynamicAreas: boolean;
  areas: DhakaArea[];
}

export interface CourierProvider {
  id: string;
  name: string;
  code: 'steadfast' | 'pathao' | 'redx' | 'paperfly' | 'ecourier' | string;
  apiKey: string;
  apiSecret?: string;
  webhookSecret?: string;
  endpointUrl?: string;
  helpline?: string;
  isLive: boolean;
  isActive: boolean;
  isEnabled?: boolean;
  isDefault?: boolean;
  isVerified?: boolean;
  verificationStatus?: 'verified' | 'failed' | 'unverified';
  verificationMessage?: string;
  lastVerifiedAt?: string;
  lastKnownBalance?: number | null;
  hasApiKey?: boolean;
  hasApiSecret?: boolean;
  hasWebhookSecret?: boolean;
  envConfigured?: {
    apiKey: boolean;
    secretKey: boolean;
    webhookToken: boolean;
  };
  supportsLiveGps: boolean;
}

export interface SteadfastWebhookLog {
  id: string;
  eventKey?: string;
  notificationType: string;
  consignmentId: string;
  invoice: string;
  status: string;
  mappedStatus: string;
  codAmount: number;
  deliveryCharge: number;
  trackingMessage: string;
  signatureValid: boolean;
  matchedOrderId?: string;
  updatedAt?: string;
  receivedAt: string;
}

export interface DeliveryAgent {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  isActive: boolean;
  currentLat?: number;
  currentLng?: number;
  assignedOrderCount: number;
}

export type RewardTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum';

export interface RewardSettings {
  pointsPer100Spent: number; // e.g., 5 points per ৳100
  pointsValueInBDT: number; // e.g., 1 point = ৳1
  tierThresholds: {
    bronze: number; // 0
    silver: number; // 5000
    gold: number; // 15000
    platinum: number; // 40000
  };
  tierMultiplier: {
    bronze: number; // 1x
    silver: number; // 1.25x
    gold: number; // 1.5x
    platinum: number; // 2x
  };
  expiryMonths: number;
}

export interface RewardTransaction {
  id: string;
  customerId: string;
  type: 'earned' | 'redeemed' | 'bonus' | 'gift_claim';
  points: number;
  orderId?: string;
  description: string;
  date: string;
}

export interface GiftProduct {
  id: string;
  name: string;
  description: string;
  image: string;
  requiredPoints: number;
  stock: number;
  isAvailable: boolean;
  category: string;
}

export interface GiftRedemption {
  id: string;
  giftId: string;
  giftName: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  pointsSpent: number;
  status: 'processing' | 'shipped' | 'delivered';
  claimedAt: string;
}

export interface CMSSection {
  id: string;
  title: string;
  subtitle?: string;
  type:
    | 'hero_banner'
    | 'featured_categories'
    | 'flash_sale'
    | 'best_sellers'
    | 'new_arrivals'
    | 'featured_brands'
    | 'rewards_banner'
    | 'gift_center_banner'
    | 'blog_highlight'
    | 'trust_badges';
  displayOrder: number;
  isEnabled: boolean;
  config: {
    bannerImage?: string;
    mobileBannerImage?: string;
    bannerUrl?: string;
    categoryIds?: string[];
    productIds?: string[];
    brandIds?: string[];
    badgeItems?: Array<{ icon: string; title: string; desc: string }>;
    accentColor?: string;
  };
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  buttonText: string;
  buttonUrl: string;
  desktopImage: string;
  mobileImage: string;
  badgeText?: string;
  colSpan?: 1 | 2;
  placement?: 'slider' | 'grid' | 'auto';
  startDate?: string;
  endDate?: string;
  displayOrder: number;
  isActive: boolean;
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  featuredImage: string;
  author: string;
  category: string;
  tags: string[];
  status: 'draft' | 'published';
  publishedAt: string;
  seo: SEOMetadata;
}

export interface CMSPage {
  id: string;
  title: string;
  slug: string;
  content: string;
  status: 'draft' | 'published';
  updatedAt: string;
  seo: SEOMetadata;
}

export interface MediaItem {
  id: string;
  url: string;
  name: string;
  size: number;
  mimeType: string;
  dimensions?: { width: number; height: number };
  altText: string;
  title: string;
  caption?: string;
  createdAt: string;
}

export interface RedirectRule {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
  isActive: boolean;
  hitCount: number;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  orderId?: string;
  category: 'Order' | 'Delivery' | 'Product' | 'Payment' | 'Refund' | 'General';
  subject: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assignedAgent?: string;
  status: 'Open' | 'Assigned' | 'In progress' | 'Waiting' | 'Resolved' | 'Closed';
  createdAt: string;
  updatedAt: string;
  messages: Array<{
    id: string;
    sender: 'customer' | 'agent' | 'system';
    senderName: string;
    text: string;
    timestamp: string;
  }>;
}

export interface ChatMessage {
  id: string;
  sender: 'customer' | 'bot' | 'agent';
  senderName: string;
  text: string;
  timestamp: string;
  toolsUsed?: string[];
}

export interface SupportContactSettings {
  phoneNumber: string;
  whatsappNumber: string;
  whatsappPreFillText: string;
  messengerPageUrl: string;
  supportEmail: string;
  officeHours: string;
  officeAddress: string;
}

export interface RolePermissions {
  products: { view: boolean; create: boolean; edit: boolean; delete: boolean; publish: boolean; price: boolean; inventory: boolean; seo: boolean };
  orders: { view: boolean; edit: boolean; status: boolean; return: boolean; refund: boolean };
  customers: { view: boolean; edit: boolean; suspend: boolean };
  cms: { homepage: boolean; banner: boolean; pages: boolean; blog: boolean; media: boolean };
  seo: { metadata: boolean; redirect: boolean; sitemap: boolean; schema: boolean };
  courier: { shipment: boolean; tracking: boolean; agent: boolean };
  rewards: { rules: boolean; points: boolean; gifts: boolean };
  support: { chat: boolean; tickets: boolean };
  settings: { shipping: boolean; payment: boolean; api: boolean; security: boolean };
  staff: { moderators: boolean; roles: boolean; permissions: boolean };
}

export interface StaffRole {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: RolePermissions;
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  roleId: string;
  roleName: string;
  isActive: boolean;
  twoFactorEnabled: boolean;
  lastLoginAt?: string;
  createdAt: string;
}

export interface CustomerUser {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  area?: string;
  rewardPoints: number;
  tier: RewardTier;
  totalSpent: number;
  wishlistProductIds: string[];
  createdAt: string;
}

export interface RegisteredUserWithRole {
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
}

export type AdminRole = 'super_admin' | 'catalog_manager' | 'order_manager' | 'support_agent';

export interface AuditLog {
  id: string;
  timestamp: string;
  actor: {
    id: string;
    name: string;
    role: string;
    ip?: string;
  };
  action: string;
  module: 'Products' | 'Orders' | 'CMS' | 'SEO' | 'Shipping' | 'Rewards' | 'Staff' | 'Auth' | 'Security' | 'Courier' | 'Support' | 'Marketing';
  details: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface MetaPixelEventToggles {
  pageView: boolean;
  viewContent: boolean;
  search: boolean;
  addToCart: boolean;
  initiateCheckout: boolean;
  addPaymentInfo: boolean;
  purchase: boolean;
  lead: boolean;
}

export interface MetaPixelSettings {
  enabled: boolean;
  pixelId: string;
  additionalPixelIds: string[];
  capiEnabled: boolean;
  capiAccessToken?: string;
  hasCapiAccessToken?: boolean;
  capiAccessTokenMasked?: string;
  capiVerified?: boolean;
  capiVerifiedAt?: string;
  capiVerificationMessage?: string;
  testEventCode: string;
  domainVerificationCode: string;
  apiVersion: string;
  advancedMatchingEnabled: boolean;
  autoConfigEnabled: boolean;
  deduplicationEnabled: boolean;
  captureFbpFbcCookies: boolean;
  captureUtmParams: boolean;
  events: MetaPixelEventToggles;
  currency: string;
  purchaseValueMode: 'total' | 'subtotal';
  firePurchaseOnStatus: 'order_created' | 'confirmed_only';
  capiSendOnManualOrders: boolean;
  contentIdFormat: 'id' | 'sku';
  catalogPrefix: string;
  usdToBdtRate: number;
  targetRoas: number;
  targetCpaBdt: number;
  estimatedCogsPercent: number;
  updatedAt?: string;
}

export interface MetaPixelEventLog {
  id: string;
  eventName: string;
  eventId: string;
  source: 'browser+capi' | 'browser_only' | 'capi_only';
  eventSourceUrl?: string;
  value?: number;
  currency?: string;
  contentIds?: string[];
  orderId?: string;
  utmSource?: string;
  utmCampaign?: string;
  utmAdset?: string;
  fbclid?: string;
  hasFbp: boolean;
  hasFbc: boolean;
  hasPhoneHash: boolean;
  hasEmailHash: boolean;
  hasNameHash: boolean;
  matchScore: number; // 0-10 EMQ estimate
  capiStatus: 'sent' | 'skipped' | 'error';
  capiMessage?: string;
  fbtraceId?: string;
  createdAt: string;
}

export interface MetaAdSpendEntry {
  id: string;
  date: string; // YYYY-MM-DD
  campaignName: string;
  adSetName?: string;
  spendBdt: number;
  spendOriginal?: number;
  spendCurrency?: 'BDT' | 'USD';
  impressions?: number;
  clicks?: number;
  reach?: number;
  notes?: string;
  createdAt: string;
}

export interface GoogleAnalyticsEventToggles {
  pageView: boolean;
  viewItem: boolean;
  search: boolean;
  addToCart: boolean;
  beginCheckout: boolean;
  addPaymentInfo: boolean;
  purchase: boolean;
  generateLead: boolean;
  scrollDepth: boolean;
}

export interface GoogleAnalyticsSettings {
  enabled: boolean;
  measurementId: string; // G-XXXXXXXXXX
  gtmContainerId: string; // Optional GTM-XXXXXXX
  mpEnabled: boolean; // Server-side Measurement Protocol
  mpApiSecret?: string;
  hasMpApiSecret?: boolean;
  mpApiSecretMasked?: string;
  propertyId: string; // Numeric GA4 Property ID for Data API sync
  debugMode: boolean;
  enhancedEcommerce: boolean;
  anonymizeIp: boolean;
  gscEnabled: boolean;
  gscVerificationCode: string;
  gscSiteUrl: string;
  canonicalBaseUrl: string;
  robotsMode: 'standard' | 'strict' | 'custom';
  customRobotsTxt: string;
  structuredDataProduct: boolean;
  structuredDataOrg: boolean;
  serviceAccountJson?: string;
  hasServiceAccountJson?: boolean;
  serviceAccountEmail?: string;
  mpVerified?: boolean;
  mpVerifiedAt?: string;
  mpVerificationMessage?: string;
  saVerified?: boolean;
  saVerifiedAt?: string;
  saVerificationMessage?: string;
  events: GoogleAnalyticsEventToggles;
  currency: string;
  targetConversionRate: number;
  targetOrganicSharePct: number;
  lastGoogleSyncAt?: string;
  updatedAt?: string;
}

export interface GoogleTelemetryEventLog {
  id: string;
  eventName: string;
  clientId: string;
  sessionId: string;
  path: string;
  pageTitle?: string;
  referrer?: string;
  sourceMedium: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  searchTerm?: string;
  deviceCategory: 'mobile' | 'desktop' | 'tablet';
  value?: number;
  currency?: string;
  orderId?: string;
  mpStatus: 'sent' | 'skipped' | 'error';
  mpMessage?: string;
  lcpMs?: number;
  clsScore?: number;
  inpMs?: number;
  createdAt: string;
}

export interface GscQuerySnapshotEntry {
  id: string;
  date: string;
  query: string;
  page: string;
  clicks: number;
  impressions: number;
  ctr: number; // percentage e.g. 4.82
  position: number;
  device: 'MOBILE' | 'DESKTOP' | 'TABLET' | 'ALL';
  source: 'gsc_api' | 'manual_import';
  createdAt: string;
}

export type LandingPageTheme = 'obsidian' | 'editorial' | 'cobalt' | 'emerald' | 'daraz';
export type LandingPageLanguage = 'en' | 'bn' | 'bilingual';

export interface LandingPageHeroSlide {
  badgeText: string;
  headline: string;
  subheadline: string;
  imageUrl: string;
  ctaLabel: string;
  highlightNote?: string;
}

export interface LandingPagePricingTier {
  id: string;
  name: string;
  quantity: number;
  price: number;
  compareAtPrice?: number;
  badgeText?: string;
  shippingLabel: string;
  features: string[];
  isPopular?: boolean;
}

export interface LandingPageProofMetric {
  value: string;
  label: string;
  context: string;
}

export interface LandingPageCapability {
  number: string;
  title: string;
  summary: string;
}

export interface LandingPageComparisonPoint {
  feature: string;
  standardOption: string;
  thisItem: string;
}

export interface LandingPageTestimonial {
  name: string;
  roleLocation: string;
  quote: string;
  outcome: string;
}

export interface LandingPageFaq {
  question: string;
  answer: string;
}

export interface LandingPageCodeFileInput {
  name: string;
  content: string;
  language?: string;
}

export interface LandingPage {
  id: string;
  slug: string;
  status: 'draft' | 'published';
  title: string;
  aiPrompt: string;
  language: LandingPageLanguage;
  theme: LandingPageTheme;
  renderMode?: 'structured' | 'custom_code';
  customHtml?: string;
  showNativeOrderForm?: boolean;
  sourceFiles?: Array<{ name: string; language?: string; size?: number }>;
  linkedProductId?: string;
  productName: string;
  productImage: string;
  galleryImages: string[];
  galleryCaptions?: string[];
  price: number;
  compareAtPrice?: number;
  sku?: string;
  heroEyebrow: string;
  heroHeadline: string;
  heroSubheadline: string;
  primaryCtaLabel: string;
  offerNotice: string;
  flashCountdownHours?: number;
  heroSlides?: LandingPageHeroSlide[];
  pricingTiers?: LandingPagePricingTier[];
  proofMetrics: LandingPageProofMetric[];
  capabilities: LandingPageCapability[];
  comparisonPoints: LandingPageComparisonPoint[];
  testimonials: LandingPageTestimonial[];
  faqs: LandingPageFaq[];
  seo: {
    title: string;
    description: string;
    ogImage?: string;
  };
  viewsCount: number;
  ordersCount: number;
  revenueTotal: number;
  generatedByAi: boolean;
  aiModel?: string;
  createdAt: string;
  updatedAt: string;
}

