import {
  Product,
  Category,
  Brand,
  Order,
  ShippingSettings,
  CourierProvider,
  SteadfastWebhookLog,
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
  RegisteredUserWithRole,
  AuditLog,
  RedirectRule,
  MediaItem,
  ChatMessage,
  MetaPixelSettings,
  MetaPixelEventLog,
  MetaAdSpendEntry,
  GoogleAnalyticsSettings,
  GoogleTelemetryEventLog,
  GscQuerySnapshotEntry,
} from '../types';

let inMemoryAdminToken: string | null = null;
let inMemoryCustomerToken: string | null = null;

export function setAdminAuthToken(token: string | null): void {
  inMemoryAdminToken = token || null;
}

export function getAdminAuthToken(): string | null {
  return inMemoryAdminToken;
}

export function setCustomerAuthToken(token: string | null): void {
  inMemoryCustomerToken = token || null;
}

export function getCustomerAuthToken(): string | null {
  return inMemoryCustomerToken;
}

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const authHeaders: Record<string, string> = inMemoryAdminToken
    ? { Authorization: `Bearer ${inMemoryAdminToken}` }
    : {};
  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...authHeaders,
      ...options?.headers,
    },
  });
  if (!res.ok) {
    if (
      res.status === 401 &&
      url.startsWith('/api/') &&
      !url.includes('/auth/admin-login') &&
      !url.includes('/customer-note')
    ) {
      inMemoryAdminToken = null;
    }
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `HTTP ${res.status}: ${res.statusText}`);
  }
  return res.json();
}

export const api = {
  // Products
  getProducts: (params?: { category?: string; brand?: string; search?: string; minPrice?: number; maxPrice?: number; status?: string }) => {
    const query = new URLSearchParams();
    if (params?.category) query.set('category', params.category);
    if (params?.brand) query.set('brand', params.brand);
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    if (params?.minPrice) query.set('minPrice', params.minPrice.toString());
    if (params?.maxPrice) query.set('maxPrice', params.maxPrice.toString());
    return fetchJson<{ success: boolean; count: number; products: Product[] }>(`/api/products?${query.toString()}`);
  },

  getAllProductsAdmin: () => fetchJson<{ success: boolean; count: number; products: Product[] }>('/api/products/admin-all'),

  getProduct: (slugOrId: string) => fetchJson<{ success: boolean; product: Product }>(`/api/products/${slugOrId}`),

  saveProduct: (product: Partial<Product>, actorName = 'Admin') =>
    fetchJson<{ success: boolean; product: Product }>('/api/products', {
      method: 'POST',
      body: JSON.stringify({ product, actorName }),
    }),

  deleteProduct: (id: string, actorName = 'Admin') =>
    fetchJson<{ success: boolean }>(`/api/products/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({ actorName }),
    }),

  // Categories & Brands
  getCategories: () => fetchJson<{ success: boolean; categories: Category[] }>('/api/categories'),
  saveCategory: (category: Partial<Category>, actorName = 'Admin') =>
    fetchJson<{ success: boolean; category: Category }>('/api/categories', {
      method: 'POST',
      body: JSON.stringify({ category, actorName }),
    }),
  createCategory: (category: Partial<Category> & { actor?: string }) =>
    fetchJson<{ success: boolean; category: Category }>('/api/categories', {
      method: 'POST',
      body: JSON.stringify(category),
    }),
  updateCategory: (id: string, category: Partial<Category> & { actor?: string }) =>
    fetchJson<{ success: boolean; category: Category }>(`/api/categories/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(category),
    }),
  saveCategoriesBatch: (categories: Category[], actor = 'Admin') =>
    fetchJson<{ success: boolean; categories: Category[] }>('/api/categories', {
      method: 'PUT',
      body: JSON.stringify({ categories, actor }),
    }),
  deleteCategory: (id: string) => fetchJson<{ success: boolean }>(`/api/categories/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getBrands: () => fetchJson<{ success: boolean; brands: Brand[] }>('/api/brands'),
  saveBrand: (brand: Partial<Brand>, actorName = 'Admin') =>
    fetchJson<{ success: boolean; brand: Brand }>('/api/brands', {
      method: 'POST',
      body: JSON.stringify({ brand, actorName }),
    }),
  deleteBrand: (id: string) => fetchJson<{ success: boolean }>(`/api/brands/${id}`, { method: 'DELETE' }),

  // Orders
  getOrders: (phone?: string) => {
    const q = phone ? `?phone=${encodeURIComponent(phone)}` : '';
    return fetchJson<{
      success: boolean;
      orders: Order[];
      customerRatios?: Record<string, { total: number; delivered: number; cancelled: number; returned: number; successRate: number }>;
    }>(`/api/orders${q}`);
  },

  getOrder: (idOrNumber: string) => fetchJson<{ success: boolean; order: Order }>(`/api/orders/${idOrNumber}`),

  createOrder: (data: {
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
  }) =>
    fetchJson<{ success: boolean; order: Order }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  calculateCart: (data: {
    items: Array<{ productId: string; variantId?: string; quantity: number }>;
    area?: string;
    isDhaka: boolean;
    couponCode?: string;
    pointsToUse?: number;
    customerPhone?: string;
  }) =>
    fetchJson<{
      subtotal: number;
      shippingFee: number;
      discount: number;
      pointsDiscount: number;
      finalTotal: number;
    }>('/api/cart/calculate', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  checkout: (data: Record<string, unknown>) =>
    fetchJson<{ success: boolean; order: Order; customer?: CustomerUser; error?: string }>('/api/checkout', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  createManualOrder: (data: Record<string, unknown>) =>
    fetchJson<{ success: boolean; order: Order }>('/api/orders/manual', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateOrder: (id: string, patch: Record<string, unknown>) =>
    fetchJson<{ success: boolean; order: Order }>(`/api/orders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  updateOrderMeta: (id: string, meta: { assignedModerator?: string; scheduledAt?: string; note?: string }) =>
    fetchJson<{ success: boolean; order: Order }>(`/api/orders/${id}/meta`, {
      method: 'PATCH',
      body: JSON.stringify(meta),
    }),

  addCustomerOrderNote: async (
    idOrNumber: string,
    note: string,
    customerMeta?: { phone: string; name?: string }
  ) => {
    if (!inMemoryCustomerToken && customerMeta?.phone) {
      await api.phoneLogin(customerMeta.phone, customerMeta.name);
    }
    const headers: Record<string, string> = {};
    if (inMemoryCustomerToken) {
      headers.Authorization = `Bearer ${inMemoryCustomerToken}`;
    }
    return fetchJson<{ success: boolean; order: Order }>(
      `/api/orders/${encodeURIComponent(idOrNumber)}/customer-note`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ note }),
      }
    );
  },

  deleteOrder: (id: string) =>
    fetchJson<{ success: boolean; total: number }>(`/api/orders/${id}`, {
      method: 'DELETE',
    }),

  bulkDeleteOrders: (orderIds: string[]) =>
    fetchJson<{ success: boolean; deletedCount: number; total: number }>('/api/orders/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ orderIds }),
    }),

  updateOrderStatus: (id: string, status: string, actorName = 'Admin', comment?: string) =>
    fetchJson<{ success: boolean; order: Order }>(`/api/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, actorName, comment }),
    }),

  assignCourier: (id: string, courierId: string, agentId?: string, actorName = 'Admin') =>
    fetchJson<{ success: boolean; order: Order }>(`/api/orders/${id}/courier`, {
      method: 'POST',
      body: JSON.stringify({ courierId, agentId, actorName }),
    }),

  sendOrderToCourier: (
    id: string,
    payload: { courierId: string; courierCode?: string; note?: string; riderName?: string; riderPhone?: string; vehicleType?: string }
  ) =>
    fetchJson<{ success: boolean; order: Order; message?: string }>(`/api/orders/${id}/send-to-courier`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  bulkSendOrdersToCourier: (payload: { orderIds: string[]; courierId: string; courierCode?: string }) =>
    fetchJson<{ success: boolean; count: number; orders: Order[]; errors?: string[] }>('/api/orders/bulk-send-to-courier', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  syncOrderCourierStatus: (id: string) =>
    fetchJson<{ success: boolean; order: Order; delivery_status: string }>(`/api/orders/${id}/sync-courier-status`, {
      method: 'POST',
    }),

  updateOrderLocation: (id: string, lat: number, lng: number, addressText: string) =>
    fetchJson<{ success: boolean; order: Order }>(`/api/orders/${id}/location`, {
      method: 'PUT',
      body: JSON.stringify({ lat, lng, addressText }),
    }),

  // Shipping & Couriers
  getShippingSettings: () => fetchJson<{ success: boolean; settings: ShippingSettings }>('/api/shipping'),
  updateShippingSettings: (settings: ShippingSettings, actorName = 'Admin') =>
    fetchJson<{ success: boolean; settings: ShippingSettings }>('/api/shipping', {
      method: 'PUT',
      body: JSON.stringify({ settings, actorName }),
    }),

  getCouriers: () => fetchJson<CourierProvider[] | { success: boolean; couriers: CourierProvider[] }>('/api/couriers'),
  saveCourier: (provider: Partial<CourierProvider>, actorName = 'Admin') =>
    fetchJson<{ success: boolean; courier: CourierProvider }>('/api/couriers', {
      method: 'POST',
      body: JSON.stringify({ provider, actorName }),
    }),
  verifyCourier: (id: string, actor = 'Admin') =>
    fetchJson<{ success: boolean; verified: boolean; current_balance?: number; message?: string }>(`/api/couriers/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify({ actor }),
    }),
  getSteadfastStatus: () =>
    fetchJson<{
      success: boolean;
      baseUrl: string;
      webhookPath: string;
      hasApiKey: boolean;
      hasSecretKey: boolean;
      hasWebhookToken: boolean;
      envConfigured: { apiKey: boolean; secretKey: boolean; webhookToken: boolean };
      recentWebhooks: SteadfastWebhookLog[];
    }>('/api/couriers/steadfast/status'),
  getSteadfastBalance: () =>
    fetchJson<{ success: boolean; current_balance: number; status: number; checkedAt: string }>('/api/couriers/steadfast/balance'),
  getSteadfastWebhooks: () => fetchJson<{ success: boolean; logs: SteadfastWebhookLog[] }>('/api/couriers/steadfast/webhooks'),

  // Delivery Agents
  getAgents: () => fetchJson<{ success: boolean; agents: DeliveryAgent[] }>('/api/agents'),
  saveAgent: (agent: Partial<DeliveryAgent>) =>
    fetchJson<{ success: boolean; agent: DeliveryAgent }>('/api/agents', {
      method: 'POST',
      body: JSON.stringify(agent),
    }),
  updateAgentGps: (id: string, lat: number, lng: number, addressText?: string) =>
    fetchJson<{ success: boolean }>(`/api/agents/${id}/gps`, {
      method: 'PUT',
      body: JSON.stringify({ lat, lng, addressText }),
    }),

  // Rewards & Gifts
  getRewardSettings: () => fetchJson<{ success: boolean; settings: RewardSettings }>('/api/rewards/settings'),
  updateRewardSettings: (settings: RewardSettings, actorName = 'Admin') =>
    fetchJson<{ success: boolean; settings: RewardSettings }>('/api/rewards/settings', {
      method: 'PUT',
      body: JSON.stringify({ settings, actorName }),
    }),

  getGifts: () => fetchJson<{ success: boolean; gifts: GiftProduct[] }>('/api/gifts'),
  saveGift: (gift: Partial<GiftProduct>, actorName = 'Admin') =>
    fetchJson<{ success: boolean; gift: GiftProduct }>('/api/gifts', {
      method: 'POST',
      body: JSON.stringify({ gift, actorName }),
    }),
  deleteGift: (id: string) => fetchJson<{ success: boolean }>(`/api/gifts/${id}`, { method: 'DELETE' }),
  redeemGift: (id: string, customerPhone: string) =>
    fetchJson<{ success: boolean; redemption: GiftRedemption }>(`/api/gifts/${id}/redeem`, {
      method: 'POST',
      body: JSON.stringify({ customerPhone }),
    }),
  getGiftRedemptions: () => fetchJson<{ success: boolean; redemptions: GiftRedemption[] }>('/api/gifts/redemptions'),

  // CMS
  getCMSSections: () => fetchJson<{ success: boolean; sections: CMSSection[] }>('/api/cms/sections'),
  saveCMSSections: (sections: CMSSection[], actorName = 'Admin') =>
    fetchJson<{ success: boolean; sections: CMSSection[] }>('/api/cms/sections', {
      method: 'POST',
      body: JSON.stringify({ sections, actorName }),
    }),

  getBanners: () => fetchJson<{ success: boolean; banners: Banner[] }>('/api/cms/banners'),
  saveBanner: (banner: Partial<Banner>, actorName = 'Admin') =>
    fetchJson<{ success: boolean; banner: Banner }>('/api/cms/banners', {
      method: 'POST',
      body: JSON.stringify({ banner, actorName }),
    }),
  createBanner: (banner: Partial<Banner> & { actor?: string }) =>
    fetchJson<Banner>('/api/cms/banners', {
      method: 'POST',
      body: JSON.stringify(banner),
    }),
  updateBanner: (id: string, banner: Partial<Banner> & { actor?: string }) =>
    fetchJson<Banner>(`/api/cms/banners/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(banner),
    }),
  saveBannersBatch: (banners: Banner[], actor = 'Admin') =>
    fetchJson<{ success: boolean; banners: Banner[] }>('/api/cms/banners', {
      method: 'PUT',
      body: JSON.stringify({ banners, actor }),
    }),
  deleteBanner: (id: string, actor = 'Admin') =>
    fetchJson<{ success: boolean }>(`/api/cms/banners/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: JSON.stringify({ actor }),
    }),
  updateHomepageSections: (sections: any[], actor = 'Admin') =>
    fetchJson<{ success: boolean; sections: any[] }>('/api/cms/homepage', {
      method: 'PUT',
      body: JSON.stringify({ sections, actor }),
    }),
  updateHomepageSection: (id: string, payload: Record<string, any>) =>
    fetchJson<any>(`/api/cms/homepage/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  uploadImageFile: (fileData: string, fileName?: string) =>
    fetchJson<{ success: boolean; url: string }>('/api/upload/image', {
      method: 'POST',
      body: JSON.stringify({ fileData, fileName }),
    }),

  getCMSPages: () => fetchJson<{ success: boolean; pages: CMSPage[] }>('/api/cms/pages'),
  getCMSPage: (slug: string) => fetchJson<{ success: boolean; page: CMSPage }>(`/api/cms/pages/${slug}`),
  saveCMSPage: (page: Partial<CMSPage>, actorName = 'Admin') =>
    fetchJson<{ success: boolean; page: CMSPage }>('/api/cms/pages', {
      method: 'POST',
      body: JSON.stringify({ page, actorName }),
    }),

  getBlogPosts: () => fetchJson<{ success: boolean; posts: BlogPost[] }>('/api/blog'),
  getBlogPost: (slug: string) => fetchJson<{ success: boolean; post: BlogPost }>(`/api/blog/${slug}`),
  saveBlogPost: (post: Partial<BlogPost>, actorName = 'Admin') =>
    fetchJson<{ success: boolean; post: BlogPost }>('/api/blog', {
      method: 'POST',
      body: JSON.stringify({ post, actorName }),
    }),
  deleteBlogPost: (id: string) => fetchJson<{ success: boolean }>(`/api/blog/${id}`, { method: 'DELETE' }),

  getMedia: () => fetchJson<{ success: boolean; media: MediaItem[] }>('/api/media'),
  saveMedia: (item: Partial<MediaItem>) =>
    fetchJson<{ success: boolean; item: MediaItem }>('/api/media', {
      method: 'POST',
      body: JSON.stringify(item),
    }),
  deleteMedia: (id: string) => fetchJson<{ success: boolean }>(`/api/media/${id}`, { method: 'DELETE' }),

  // SEO
  getSeoAudit: () =>
    fetchJson<{
      success: boolean;
      stats: {
        overallScore: number;
        totalIndexed: number;
        missingTitles: number;
        missingDescriptions: number;
        missingOgImages: number;
        duplicateTitles: number;
        sitemapStatus: string;
        robotsStatus: string;
      };
      redirects: RedirectRule[];
    }>('/api/seo/audit'),

  addRedirect: (data: { fromPath: string; toPath: string; statusCode?: number }) =>
    fetchJson<{ success: boolean; redirect: RedirectRule }>('/api/seo/redirects', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  deleteRedirect: (id: string) => fetchJson<{ success: boolean }>(`/api/seo/redirects/${id}`, { method: 'DELETE' }),

  // AI & Support
  sendAiChat: (data: { message: string; customerPhone?: string; customerName?: string }) =>
    fetchJson<{ success: boolean; reply: string; toolsUsed: string[]; shouldHandoverToAgent?: boolean }>('/api/support/ai-chat', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getLiveChatMessages: () => fetchJson<{ success: boolean; messages: ChatMessage[] }>('/api/support/live-chat'),

  sendLiveChatMessage: (data: { sender: 'customer' | 'agent' | 'bot'; senderName: string; text: string }) =>
    fetchJson<{ success: boolean; message: ChatMessage }>('/api/support/live-chat', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getTickets: () => fetchJson<{ success: boolean; tickets: SupportTicket[] }>('/api/support/tickets'),
  createTicket: (data: {
    customerName: string;
    customerPhone: string;
    orderId?: string;
    category: SupportTicket['category'];
    subject: string;
    description: string;
    priority?: SupportTicket['priority'];
  }) =>
    fetchJson<{ success: boolean; ticket: SupportTicket }>('/api/support/tickets', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  replyTicket: (id: string, data: { text: string; sender: 'agent' | 'customer'; senderName: string }) =>
    fetchJson<{ success: boolean; ticket: SupportTicket }>(`/api/support/tickets/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateTicketStatus: (id: string, data: { status: SupportTicket['status']; assignedAgent?: string }) =>
    fetchJson<{ success: boolean; ticket: SupportTicket }>(`/api/support/tickets/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  getContactSettings: () => fetchJson<{ success: boolean; contact: SupportContactSettings }>('/api/support/contact'),
  updateContactSettings: (contact: SupportContactSettings, actorName = 'Admin') =>
    fetchJson<{ success: boolean; contact: SupportContactSettings }>('/api/support/contact', {
      method: 'PUT',
      body: JSON.stringify({ contact, actorName }),
    }),

  // Auth & Customers
  phoneLogin: async (phone: string, name?: string, otp?: string) => {
    const res = await fetchJson<{ success: boolean; token: string; customer: CustomerUser }>(
      '/api/auth/phone-login',
      {
        method: 'POST',
        body: JSON.stringify({ phone, name, otp }),
      }
    );
    if (res?.token) {
      setCustomerAuthToken(res.token);
    }
    return res;
  },

  getCustomer: (phone: string) => fetchJson<{ success: boolean; customer: CustomerUser }>(`/api/customers/${phone}`),

  toggleWishlist: (phone: string, productId: string) =>
    fetchJson<{ success: boolean; isWishlisted: boolean; count: number }>(`/api/customers/${phone}/wishlist`, {
      method: 'POST',
      body: JSON.stringify({ productId }),
    }),

  // Admin & Staff Password Auth
  getAdminAuthStatus: () =>
    fetchJson<{
      success: boolean;
      configured: boolean;
      envConfigured: { superadmin: boolean; admin: boolean };
      rolesConfigured: { superadmin: boolean; admin: boolean };
      authenticated: boolean;
      session: { roleType: 'superadmin' | 'admin'; userId: string; name: string; email: string; roleId: string } | null;
      user?: StaffUser | null;
      role?: StaffRole | null;
    }>('/api/auth/admin-status'),

  setupAdminPasswords: (superAdminPassword: string, adminPassword: string) =>
    fetchJson<{
      success: boolean;
      token: string;
      roleType: 'superadmin' | 'admin';
      user: StaffUser;
      role: StaffRole;
    }>('/api/auth/admin-setup', {
      method: 'POST',
      body: JSON.stringify({ superAdminPassword, adminPassword }),
    }),

  adminLoginWithPassword: (params: { roleType: 'superadmin' | 'admin'; password: string; email?: string }) =>
    fetchJson<{
      success: boolean;
      token: string;
      roleType: 'superadmin' | 'admin';
      user: StaffUser;
      role: StaffRole;
    }>('/api/auth/admin-login', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  changeAdminPassword: (params: { targetRole: 'superadmin' | 'admin'; newPassword: string; currentPassword?: string }) =>
    fetchJson<{ success: boolean; token: string }>('/api/auth/admin-change-password', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  adminLogout: () =>
    fetchJson<{ success: boolean }>('/api/auth/admin-logout', {
      method: 'POST',
    }),

  staffLogin: (email: string, password: string) =>
    fetchJson<{ success: boolean; token: string; roleType: 'superadmin' | 'admin'; user: StaffUser; role: StaffRole }>('/api/auth/staff-login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  getStaffUsers: () => fetchJson<{ success: boolean; users: StaffUser[] }>('/api/staff/users'),
  saveStaffUser: (user: Partial<StaffUser>, actorName = 'Super Admin') =>
    fetchJson<{ success: boolean; user: StaffUser }>('/api/staff/users', {
      method: 'POST',
      body: JSON.stringify({ user, actorName }),
    }),

  getStaffRoles: () => fetchJson<{ success: boolean; roles: StaffRole[] }>('/api/staff/roles'),
  saveStaffRole: (role: Partial<StaffRole>, actorName = 'Super Admin') =>
    fetchJson<{ success: boolean; role: StaffRole }>('/api/staff/roles', {
      method: 'POST',
      body: JSON.stringify({ role, actorName }),
    }),

  // User Role & Admin Access Management
  getAdminUsers: () =>
    fetchJson<{ success: boolean; users: RegisteredUserWithRole[]; roles: StaffRole[] }>('/api/admin/users'),

  grantUserAdminAccess: (userId: string, roleId: string, actorName = 'Super Admin', actorRole = 'super_admin') =>
    fetchJson<{ success: boolean; user: RegisteredUserWithRole }>(`/api/admin/users/${encodeURIComponent(userId)}/grant-access`, {
      method: 'POST',
      headers: { 'x-admin-role': actorRole },
      body: JSON.stringify({ roleId, actorName, actorRole }),
    }),

  revokeUserAdminAccess: (userId: string, actorName = 'Super Admin', actorRole = 'super_admin') =>
    fetchJson<{ success: boolean; user: RegisteredUserWithRole }>(`/api/admin/users/${encodeURIComponent(userId)}/revoke-access`, {
      method: 'POST',
      headers: { 'x-admin-role': actorRole },
      body: JSON.stringify({ actorName, actorRole }),
    }),

  getModerators: () => fetchJson<StaffUser[]>('/api/admin/moderators'),
  createModerator: (user: Partial<StaffUser>) =>
    fetchJson<StaffUser & { success?: boolean }>('/api/admin/moderators', {
      method: 'POST',
      body: JSON.stringify(user),
    }),

  checkCustomerFraud: (phone: string, refresh = false) =>
    fetchJson<{
      success: boolean;
      phone: string;
      isValidBdMobile: boolean;
      hasRepeatingDigits: boolean;
      source: 'steadfast' | 'local';
      steadfastConfigured: boolean;
      endpointBase?: string;
      steadfastError: string | null;
      steadfast: {
        phone: string;
        total_parcels: number;
        total_delivered: number;
        total_cancelled: number;
        pending_parcels?: number;
        delivery_ratio?: number | null;
        cancellation_ratio?: number | null;
        volume_range?: string | null;
        volume_band?: string | null;
        counts_estimated?: boolean;
        doubtful_reports?: boolean;
        fraud_categories?: string[];
        score?: number | null;
        level?: string | null;
        reasons?: string[];
        total_fraud_reports: any[];
        fraud_reports_count?: number;
        successRate: number | null;
        endpointUsed?: string;
        fetchedAt?: string;
        raw?: any;
      } | null;
      ratio: { total: number; delivered: number; cancelled: number; returned: number; successRate: number };
    }>(`/api/admin/fraud-check/${encodeURIComponent(phone)}${refresh ? '?refresh=1' : ''}`),

  batchCheckCustomerFraud: (phones: string[], refresh = false) =>
    fetchJson<{
      success: boolean;
      results: Record<
        string,
        {
          success: boolean;
          phone: string;
          isValidBdMobile: boolean;
          hasRepeatingDigits: boolean;
          source: 'steadfast' | 'local';
          steadfastConfigured: boolean;
          endpointBase?: string;
          steadfastError: string | null;
          steadfast: {
            phone: string;
            total_parcels: number;
            total_delivered: number;
            total_cancelled: number;
            pending_parcels?: number;
            delivery_ratio?: number | null;
            cancellation_ratio?: number | null;
            volume_range?: string | null;
            volume_band?: string | null;
            counts_estimated?: boolean;
            doubtful_reports?: boolean;
            fraud_categories?: string[];
            score?: number | null;
            level?: string | null;
            reasons?: string[];
            total_fraud_reports: any[];
            fraud_reports_count?: number;
            successRate: number | null;
            endpointUsed?: string;
            fetchedAt?: string;
            raw?: any;
          } | null;
          ratio: { total: number; delivered: number; cancelled: number; returned: number; successRate: number };
        }
      >;
    }>('/api/admin/fraud-check/batch', {
      method: 'POST',
      body: JSON.stringify({ phones, refresh }),
    }),

  getFraudTrends: (range: '7d' | '14d' | '30d' | 'all' = '14d', blacklist: string[] = []) => {
    const params = new URLSearchParams({ range });
    if (blacklist.length > 0) params.set('blacklist', blacklist.join(','));
    return fetchJson<{
      success: boolean;
      range: '7d' | '14d' | '30d' | 'all';
      steadfastConfigured: boolean;
      summary: {
        totalOrders: number;
        highRiskCount: number;
        mediumRiskCount: number;
        safeCount: number;
        overallRiskRate: number;
        spikeThreshold: number;
        spikeDaysCount: number;
        peakDay: {
          date: string;
          label: string;
          highRisk: number;
          flaggedRisk: number;
          totalOrders: number;
        } | null;
      };
      series: Array<{
        date: string;
        label: string;
        totalOrders: number;
        highRisk: number;
        mediumRisk: number;
        safeOrders: number;
        flaggedRisk: number;
        riskRate: number;
        highRiskAmount: number;
        spikeDetected: boolean;
      }>;
    }>(`/api/admin/fraud-trends?${params.toString()}`);
  },

  // Security
  getAuditLogs: () => fetchJson<{ success: boolean; logs: AuditLog[] }>('/api/security/audit-logs'),
  getBackup: () => fetchJson<{ success: boolean; backup: unknown }>('/api/security/backup'),
  restoreBackup: (backupData: unknown, actorName = 'Super Admin') =>
    fetchJson<{ success: boolean }>('/api/security/backup/restore', {
      method: 'POST',
      body: JSON.stringify({ backupData, actorName }),
    }),

  // Meta Pixel, Conversions API & Meta Ads Analytics
  getMetaPixelPublicConfig: () =>
    fetchJson<{
      enabled: boolean;
      pixelId: string;
      additionalPixelIds: string[];
      domainVerificationCode: string;
      advancedMatchingEnabled: boolean;
      autoConfigEnabled: boolean;
      deduplicationEnabled: boolean;
      captureFbpFbcCookies: boolean;
      captureUtmParams: boolean;
      events: MetaPixelSettings['events'];
      currency: string;
      purchaseValueMode: 'total' | 'subtotal';
      contentIdFormat: 'id' | 'sku';
      catalogPrefix: string;
      testEventCode: string;
    }>('/api/meta-pixel/public-config'),

  trackMetaPixelEvent: (payload: {
    eventName: string;
    eventId: string;
    eventSourceUrl?: string;
    customData?: Record<string, any>;
    userData?: Record<string, any>;
    attribution?: Record<string, any>;
    orderId?: string;
    browserSent?: boolean;
  }) =>
    fetchJson<{ success: boolean; eventId: string; capiStatus: string; matchScore: number }>('/api/meta-pixel/track', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMetaPixelSettings: () =>
    fetchJson<{
      success: boolean;
      settings: MetaPixelSettings & { envConfigured?: { pixelId: boolean; capiAccessToken: boolean } };
    }>('/api/meta-pixel/settings'),

  updateMetaPixelSettings: (settings: Partial<MetaPixelSettings>) =>
    fetchJson<{ success: boolean; settings: MetaPixelSettings }>('/api/meta-pixel/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  testMetaCapi: (eventName = 'Purchase', testEventCode?: string) =>
    fetchJson<{
      success: boolean;
      eventId?: string;
      capiStatus?: string;
      message?: string;
      fbtraceId?: string;
      matchScore?: number;
      error?: string;
    }>('/api/meta-pixel/test-capi', {
      method: 'POST',
      body: JSON.stringify({ eventName, testEventCode }),
    }),

  getMetaPixelAnalytics: (range: '7d' | '14d' | '30d' | 'all' = '30d') =>
    fetchJson<{
      success: boolean;
      range: string;
      summary: {
        grossRevenue: number;
        activeOrdersRevenue: number;
        deliveredRevenue: number;
        cancelledRevenue: number;
        totalOrders: number;
        deliveredCount: number;
        cancelledCount: number;
        abandonmentCount: number;
        metaAttributedOrders: number;
        metaAttributedRevenue: number;
        totalAdSpendBdt: number;
        totalImpressions: number;
        totalClicks: number;
        blendedRoas: number;
        netConfirmRoas: number;
        breakEvenRoas: number;
        cpaBdt: number;
        aov: number;
        ctr: number;
        cpcBdt: number;
        cpmBdt: number;
        estGrossProfit: number;
        estNetProfitAfterAds: number;
        targetRoas: number;
        targetCpaBdt: number;
      };
      health: {
        pixelConfigured: boolean;
        capiConfigured: boolean;
        avgEmq: number;
        totalEventsTracked: number;
        capiSentCount: number;
        capiErrorCount: number;
        deduplicatedCount: number;
        dedupRate: number;
        phoneMatchPct: number;
        fbpFbcPct: number;
      };
      funnel: Array<{ step: string; label: string; count: number; rateFromPrev: number }>;
      dailySeries: Array<{
        date: string;
        label: string;
        revenue: number;
        adSpend: number;
        orders: number;
        cancelled: number;
        events: number;
        roas: number;
      }>;
      campaigns: Array<{
        campaign: string;
        source: string;
        orders: number;
        revenue: number;
        cancelled: number;
        adSpendBdt: number;
        roas: number;
      }>;
      topProducts: Array<{
        id: string;
        sku: string;
        name: string;
        units: number;
        revenue: number;
        cancelled: number;
        stock: number;
      }>;
      adSpendEntries: MetaAdSpendEntry[];
      recentEvents: MetaPixelEventLog[];
    }>(`/api/meta-pixel/analytics?range=${encodeURIComponent(range)}`),

  addMetaAdSpend: (payload: {
    date: string;
    campaignName: string;
    adSetName?: string;
    amount: number;
    currency: 'BDT' | 'USD';
    impressions?: number;
    clicks?: number;
    reach?: number;
    notes?: string;
  }) =>
    fetchJson<{ success: boolean; entry: MetaAdSpendEntry }>('/api/meta-pixel/ad-spend', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteMetaAdSpend: (id: string) =>
    fetchJson<{ success: boolean }>(`/api/meta-pixel/ad-spend/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  clearMetaPixelLogs: () =>
    fetchJson<{ success: boolean }>('/api/meta-pixel/logs', {
      method: 'DELETE',
    }),

  // Google Analytics 4 & Google Search Console
  getGoogleAnalyticsPublicConfig: () =>
    fetchJson<{
      enabled: boolean;
      measurementId: string;
      gtmContainerId: string;
      debugMode: boolean;
      enhancedEcommerce: boolean;
      anonymizeIp: boolean;
      gscEnabled: boolean;
      gscVerificationCode: string;
      structuredDataProduct: boolean;
      structuredDataOrg: boolean;
      events: GoogleAnalyticsSettings['events'];
      currency: string;
    }>('/api/google-analytics/public-config'),

  collectGoogleAnalyticsEvent: (payload: {
    eventName: string;
    clientId?: string;
    sessionId?: string;
    path?: string;
    pageLocation?: string;
    pageTitle?: string;
    referrer?: string;
    sourceMedium?: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    fbclid?: string;
    searchTerm?: string;
    deviceCategory?: 'mobile' | 'desktop' | 'tablet';
    value?: number;
    currency?: string;
    orderId?: string;
    browserSent?: boolean;
    lcpMs?: number;
    clsScore?: number;
    inpMs?: number;
  }) =>
    fetchJson<{ success: boolean; id: string; mpStatus: string }>('/api/google-analytics/collect', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getGoogleAnalyticsSettings: () =>
    fetchJson<{ success: boolean; settings: GoogleAnalyticsSettings }>('/api/google-analytics/settings'),

  updateGoogleAnalyticsSettings: (settings: Partial<GoogleAnalyticsSettings>) =>
    fetchJson<{ success: boolean; settings: GoogleAnalyticsSettings }>('/api/google-analytics/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  testGoogleMeasurementProtocol: (eventName = 'purchase') =>
    fetchJson<{ success: boolean; message?: string; validationMessages?: any[]; error?: string }>(
      '/api/google-analytics/test-mp',
      {
        method: 'POST',
        body: JSON.stringify({ eventName }),
      }
    ),

  syncGoogleSearchConsole: (gscSiteUrl?: string) =>
    fetchJson<{ success: boolean; syncedRows?: number; message?: string; error?: string }>(
      '/api/google-analytics/sync-google',
      {
        method: 'POST',
        body: JSON.stringify({ gscSiteUrl }),
      }
    ),

  importGscQueries: (payload: { rows?: Array<Partial<GscQuerySnapshotEntry>>; csvText?: string }) =>
    fetchJson<{ success: boolean; importedCount: number }>('/api/google-analytics/gsc-import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  clearGscQueries: () =>
    fetchJson<{ success: boolean }>('/api/google-analytics/gsc-queries', {
      method: 'DELETE',
    }),

  clearGoogleTelemetryLogs: () =>
    fetchJson<{ success: boolean }>('/api/google-analytics/logs', {
      method: 'DELETE',
    }),

  verifyGoogleSitemap: () =>
    fetchJson<{
      success: boolean;
      sitemapUrl: string;
      robotsUrl: string;
      totalUrls: number;
      robotsMode: string;
      verifiedAt: string;
    }>('/api/google-analytics/verify-sitemap', {
      method: 'POST',
    }),

  getGoogleAnalyticsReport: (range: '7d' | '14d' | '30d' | 'all' = '30d') =>
    fetchJson<{
      success: boolean;
      range: string;
      summary: {
        totalSessions: number;
        activeUsers: number;
        pageviewCount: number;
        engagedSessions: number;
        engagementRate: number;
        bounceRate: number;
        ecommerceConversionRate: number;
        totalOrders: number;
        totalRevenue: number;
        organicOrdersCount: number;
        organicOrderRevenue: number;
        organicSharePct: number;
        avgLcpMs: number | null;
        avgClsScore: number | null;
        avgInpMs: number | null;
        gscTotalClicks: number;
        gscTotalImpressions: number;
        gscAvgCtr: number;
        gscAvgPosition: number;
        seoScore: number;
        totalIndexableUrls: number;
        mpSentCount: number;
        mpErrorCount: number;
      };
      dailySeries: Array<{
        date: string;
        label: string;
        sessions: number;
        pageviews: number;
        organicSessions: number;
        revenue: number;
        orders: number;
      }>;
      channels: Array<{
        channel: string;
        sessions: number;
        users: number;
        conversions: number;
        convRate: number;
        revenue: number;
      }>;
      funnel: Array<{ step: string; label: string; count: number; rateFromPrev: number }>;
      devices: { mobile: number; desktop: number; tablet: number };
      topPages: Array<{
        path: string;
        title: string;
        views: number;
        sessions: number;
        organicViews: number;
        avgLcpMs: number | null;
        gscClicks: number;
        gscImpressions: number;
        gscPosition: number | null;
      }>;
      topSearchTerms: Array<{ term: string; searches: number; lastSearchedAt: string }>;
      gscQueries: GscQuerySnapshotEntry[];
      seoAudit: {
        score: number;
        healthyCount: number;
        warningCount: number;
        criticalCount: number;
        totalAudited: number;
        redirectsCount: number;
        items: Array<{
          type: 'Product' | 'Category' | 'Blog' | 'Page';
          name: string;
          path: string;
          metaTitle: string;
          titleLength: number;
          descriptionLength: number;
          hasOgImage: boolean;
          hasSchema: boolean;
          status: 'healthy' | 'warning' | 'critical';
          issues: string[];
        }>;
      };
      recentEvents: GoogleTelemetryEventLog[];
    }>(`/api/google-analytics/analytics?range=${encodeURIComponent(range)}`),

  // AI Landing Page Studio & Public Landing Pages
  getPublicLandingPage: (slug: string, preview = false) =>
    fetchJson<{ success: boolean; landingPage: import('../types').LandingPage }>(
      `/api/landing-pages/public/${encodeURIComponent(slug)}${preview ? '?preview=1&track=0' : ''}`
    ),

  getLandingPages: () =>
    fetchJson<{
      success: boolean;
      landingPages: import('../types').LandingPage[];
      summary: {
        totalPages: number;
        publishedCount: number;
        draftCount: number;
        totalViews: number;
        totalOrders: number;
        totalRevenue: number;
        avgConversionRate: number;
      };
    }>('/api/landing-pages'),

  generateLandingPageAi: (payload: {
    prompt: string;
    productId?: string;
    itemName?: string;
    price?: number;
    compareAtPrice?: number;
    sku?: string;
    productImage?: string;
    galleryImages?: string[];
    language?: 'en' | 'bn' | 'bilingual';
    theme?: 'obsidian' | 'editorial' | 'cobalt' | 'emerald' | 'daraz';
    refinementInstruction?: string;
    currentDraft?: Partial<import('../types').LandingPage>;
    codeFiles?: import('../types').LandingPageCodeFileInput[];
    codeStrategy?: 'auto' | 'exact_html' | 'ai_compile';
  }) =>
    fetchJson<{
      success: boolean;
      draft: Partial<import('../types').LandingPage>;
      modelUsed: string;
      assistantMessage?: string;
    }>('/api/landing-pages/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  saveLandingPage: (payload: Partial<import('../types').LandingPage>) =>
    fetchJson<{ success: boolean; landingPage: import('../types').LandingPage }>('/api/landing-pages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleLandingPageStatus: (id: string, status: 'published' | 'draft') =>
    fetchJson<{ success: boolean; landingPage: import('../types').LandingPage }>(
      `/api/landing-pages/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    ),

  duplicateLandingPage: (id: string) =>
    fetchJson<{ success: boolean; landingPage: import('../types').LandingPage }>(
      `/api/landing-pages/${encodeURIComponent(id)}/duplicate`,
      {
        method: 'POST',
      }
    ),

  deleteLandingPage: (id: string) =>
    fetchJson<{ success: boolean }>(`/api/landing-pages/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getSettings: () => fetchJson<Record<string, any>>('/api/settings'),

  updateSettings: (payload: Record<string, any>) =>
    fetchJson<{ success: boolean; settings: Record<string, any> }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  trackParcelQuery: (query: string) =>
    fetchJson<{
      success: boolean;
      query: string;
      normalizedPhone: string | null;
      queryType: 'phone' | 'code';
      steadfastConfigured: boolean;
      count: number;
      orders: any[];
      error?: string;
    }>(`/api/tracking?q=${encodeURIComponent(query)}`),

  getOrderAnalytics: (params?: {
    range?: 'today' | '7d' | '14d' | '30d' | '90d' | 'all' | 'custom';
    from?: string;
    to?: string;
    zone?: 'all' | 'dhaka' | 'outside';
    area?: string;
    payment?: 'all' | 'cod' | 'bkash' | 'nagad' | 'card';
    statusFocus?: 'all' | 'success' | 'active' | 'cancelled';
    q?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.range) qs.set('range', params.range);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.zone) qs.set('zone', params.zone);
    if (params?.area && params.area !== 'all') qs.set('area', params.area);
    if (params?.payment) qs.set('payment', params.payment);
    if (params?.statusFocus) qs.set('statusFocus', params.statusFocus);
    if (params?.q && params.q.trim()) qs.set('q', params.q.trim());
    const queryStr = qs.toString();
    return fetchJson<any>(`/api/admin/order-analytics${queryStr ? `?${queryStr}` : ''}`);
  },
};


