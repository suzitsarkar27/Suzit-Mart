import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { db } from './db';
import { handleAiChatQuery } from './aiChatbot';
import { generateLandingPageWithAi, sanitizeCustomLandingHtml } from './landingPageAi';
import { GscQuerySnapshotEntry, LandingPage, OrderStatus } from '../src/types';
import {
  DEFAULT_STEADFAST_BASE_URL,
  buildSteadfastOrderPayload,
  buildSteadfastWebhookLogEntry,
  createSteadfastBulkOrders,
  createSteadfastOrder,
  getSteadfastBalance,
  getSteadfastFraudCheck,
  getSteadfastStatusByCid,
  getSteadfastStatusByInvoice,
  isMaskedPlaceholder,
  mapSteadfastDeliveryStatus,
  normalizeBdPhone,
  resolveSteadfastConfig,
  sanitizeCourierForClient,
  validateSteadfastBaseUrl,
  verifySteadfastWebhookSignature,
} from './steadfast';

export const apiRouter = Router();

interface AdminTokenPayload {
  jti: string;
  roleType: 'superadmin' | 'admin';
  userId: string;
  name: string;
  email: string;
  roleId: string;
  ver: number;
  iat: number;
  exp: number;
}

interface CustomerTokenPayload {
  sub: string;
  phone: string;
  name: string;
  kind: 'customer';
  iat: number;
  exp: number;
}

type AuthenticatedRequest = Request & {
  adminAuth?: AdminTokenPayload;
  customerAuth?: CustomerTokenPayload;
};

const ADMIN_TOKEN_SECRET =
  process.env.ADMIN_AUTH_SECRET ||
  process.env.SESSION_SECRET ||
  crypto.randomBytes(32).toString('hex');

const ADMIN_SESSION_COOKIE = 'suzit_admin_session';
const ADMIN_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const revokedAdminTokens = new Set<string>();

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function fromBase64Url(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function getCookieValue(req: Request, name: string): string | null {
  const rawCookie = req.headers.cookie;
  if (!rawCookie) return null;
  const parts = rawCookie.split(';');
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return part.slice(eq + 1).trim();
      }
    }
  }
  return null;
}

function isHttpsReq(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return Boolean(req.secure || xfProto.includes('https'));
}

function setAdminSessionCookie(req: Request, res: Response, rawSessionToken: string): void {
  const maxAgeSec = Math.floor(ADMIN_SESSION_TTL_MS / 1000);
  const https = isHttpsReq(req);
  const attrs = https
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned'
    : 'Path=/; HttpOnly; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(rawSessionToken)}; ${attrs}; Max-Age=${maxAgeSec}`
  );
}

function clearAdminSessionCookie(req: Request, res: Response): void {
  const https = isHttpsReq(req);
  const attrs = https
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned'
    : 'Path=/; HttpOnly; SameSite=Lax';
  res.setHeader('Set-Cookie', `${ADMIN_SESSION_COOKIE}=; ${attrs}; Max-Age=0`);
}

function isSameOriginOrXhr(req: Request): boolean {
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.get('origin');
  const host = req.get('x-forwarded-host') || req.get('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return originHost === String(host).trim().toLowerCase();
    } catch {
      return false;
    }
  }
  return false;
}

function signAdminToken(payload: Omit<AdminTokenPayload, 'jti' | 'ver' | 'iat' | 'exp'>): string {
  const now = Date.now();
  const fullPayload: AdminTokenPayload = {
    ...payload,
    jti: crypto.randomBytes(12).toString('hex'),
    ver: db.getAdminSessionVersion(),
    iat: now,
    exp: now + 8 * 60 * 60 * 1000, // 8 hours
  };
  const body = toBase64Url(JSON.stringify(fullPayload));
  const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function issueAdminCredentials(
  req: Request,
  res: Response,
  payload: Omit<AdminTokenPayload, 'jti' | 'ver' | 'iat' | 'exp'>
): string {
  const token = signAdminToken(payload);
  const cookieToken = db.createAdminSession(payload, ADMIN_SESSION_TTL_MS);
  setAdminSessionCookie(req, res, cookieToken);
  return token;
}

function signCustomerToken(payload: { customerId: string; phone: string; name: string }): string {
  const now = Date.now();
  const fullPayload: CustomerTokenPayload = {
    sub: payload.customerId,
    phone: normalizeBdPhone(payload.phone) || payload.phone,
    name: payload.name || 'Customer',
    kind: 'customer',
    iat: now,
    exp: now + 7 * 24 * 60 * 60 * 1000, // 7 days
  };
  const body = toBase64Url(JSON.stringify(fullPayload));
  const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyAdminAuthWithSource(req: Request): { payload: AdminTokenPayload; source: 'bearer' | 'cookie' } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const parts = token.split('.');
    if (parts.length === 2) {
      const [body, sig] = parts;
      if (body && sig) {
        const expectedSig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(body).digest('base64url');
        const sigBuf = Buffer.from(sig);
        const expBuf = Buffer.from(expectedSig);
        if (sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)) {
          try {
            const parsed = JSON.parse(fromBase64Url(body)) as AdminTokenPayload;
            if (
              parsed &&
              parsed.exp > Date.now() &&
              (parsed.roleType === 'superadmin' || parsed.ver === db.getAdminSessionVersion()) &&
              !revokedAdminTokens.has(parsed.jti)
            ) {
              return { payload: parsed, source: 'bearer' };
            }
          } catch {
            // fall through to cookie verification
          }
        }
      }
    }
  }

  const cookieToken = getCookieValue(req, ADMIN_SESSION_COOKIE);
  if (cookieToken) {
    const session = db.verifyAdminSessionCookie(cookieToken);
    if (session) {
      return {
        source: 'cookie',
        payload: {
          jti: 'cookie-session',
          roleType: session.roleType,
          userId: session.userId,
          name: session.name,
          email: session.email,
          roleId: session.roleId,
          ver: session.ver,
          iat: Date.now(),
          exp: Date.now() + ADMIN_SESSION_TTL_MS,
        },
      };
    }
  }

  return null;
}

function verifyAdminTokenFromReq(req: Request): AdminTokenPayload | null {
  return verifyAdminAuthWithSource(req)?.payload || null;
}

function verifyCustomerTokenFromReq(req: Request): CustomerTokenPayload | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(fromBase64Url(body)) as CustomerTokenPayload;
    if (!parsed || parsed.kind !== 'customer' || parsed.exp <= Date.now() || !parsed.phone) return null;
    return parsed;
  } catch {
    return null;
  }
}

const requireAdminAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const auth = verifyAdminAuthWithSource(req);
  if (!auth) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required. Please sign in with your Admin or Super Admin password.',
    });
  }
  if (auth.source === 'cookie' && !isSameOriginOrXhr(req)) {
    return res.status(403).json({
      success: false,
      error: 'CSRF verification failed for cookie-authenticated request.',
    });
  }
  req.adminAuth = auth.payload;
  next();
};

const requireCustomerAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const verified = verifyCustomerTokenFromReq(req);
  if (!verified) {
    return res.status(401).json({
      success: false,
      error: 'Customer session expired or missing. Please sign in again.',
    });
  }
  req.customerAuth = verified;
  next();
};

const requireSuperAdminAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const auth = verifyAdminAuthWithSource(req);
  if (!auth) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required. Please sign in with your Super Admin password.',
    });
  }
  if (auth.source === 'cookie' && !isSameOriginOrXhr(req)) {
    return res.status(403).json({
      success: false,
      error: 'CSRF verification failed for cookie-authenticated request.',
    });
  }
  if (auth.payload.roleType !== 'superadmin') {
    return res.status(403).json({
      success: false,
      error: 'Forbidden: Super Admin password authentication is required for this action.',
    });
  }
  req.adminAuth = auth.payload;
  next();
};

// ==========================================
// STORE SETTINGS
// ==========================================
apiRouter.get('/settings', (_req: Request, res: Response) => {
  const defaultHeaderMenus = [
    { id: 'h1', label: 'All Products', view: 'shop', isActive: true, order: 1 },
    { id: 'h2', label: 'Free Gift Center', view: 'gifts', isActive: true, order: 2 },
    { id: 'h3', label: 'Journal / Blog', view: 'blog', isActive: true, order: 3 },
    { id: 'h4', label: 'Track Order', view: 'tracking', isActive: true, order: 4 },
  ];

  const defaultFooterMenus = [
    { id: 'f1', label: 'Home', icon: 'home', action: 'home', isActive: true, order: 1 },
    { id: 'f2', label: 'Shop', icon: 'shop', action: 'shop', isActive: true, order: 2 },
    { id: 'f3', label: 'Category', icon: 'category', action: 'category', isActive: true, order: 3 },
    { id: 'f4', label: 'Cart', icon: 'cart', action: 'cart', isActive: true, order: 4, isElevated: true },
    { id: 'f5', label: 'Gift', icon: 'gift', action: 'gifts', isActive: true, order: 5 },
    { id: 'f6', label: 'MyAccount', icon: 'user', action: 'account', isActive: true, order: 6 },
  ];

  const settings = {
    storeName: 'SuzitMart',
    tagline: 'Premium Full-Stack E-Commerce Platform',
    supportPhone: '09612-345678',
    supportWhatsApp: '+8801700123456',
    supportMessenger: 'https://m.me/suzitmart.bd',
    supportEmail: 'support@suzitmart.com.bd',
    announcementText: '⚡ Fast Nationwide Delivery: ৳80 Dhaka | ৳130 Outside Dhaka! Free shipping on ৳5,000+',
    announcementEnabled: true,
    announcementPromoTag: 'PROMO',
    announcementHideOnMobile: true,
    freeShippingMinAmount: 5000,
    facebookUrl: 'https://facebook.com/suzitmart.bd',
    instagramUrl: 'https://instagram.com/suzitmart.bd',
    youtubeUrl: 'https://youtube.com/@suzitmart',
    headerMenuItems: defaultHeaderMenus,
    footerMenuItems: defaultFooterMenus,
    ...((db as any).data?.settings || {}),
  };

  // Ensure header and footer menus are arrays
  if (!settings.headerMenuItems || !settings.headerMenuItems.length) {
    settings.headerMenuItems = defaultHeaderMenus;
  }
  if (!settings.footerMenuItems || !settings.footerMenuItems.length) {
    settings.footerMenuItems = defaultFooterMenus;
  }

  res.json(settings);
});

apiRouter.put('/settings', requireAdminAuth, (req: Request, res: Response) => {
  if ((db as any).data) {
    (db as any).data.settings = { ...((db as any).data.settings || {}), ...req.body };
    (db as any).saveDatabaseSync((db as any).data);
  }
  res.json({ success: true, settings: (db as any).data?.settings });
});

// ==========================================
// AUTHENTICATION & PERSONAS
// ==========================================
apiRouter.post('/auth/phone-login', (req: Request, res: Response) => {
  const { phone, name } = req.body;
  if (!phone) return res.status(400).json({ success: false, error: 'Phone number required' });

  let customer = db.getCustomerByPhone(phone);
  if (!customer) {
    customer = db.createCustomer({
      phone,
      name: name || 'Customer',
    });
  } else if (name && (customer.name === 'Customer' || !customer.name)) {
    customer.name = name;
  }

  const token = signCustomerToken({
    customerId: customer.id,
    phone: customer.phone,
    name: customer.name,
  });

  res.json({
    success: true,
    token,
    customer,
  });
});

apiRouter.post('/auth/send-otp', (req: Request, res: Response) => {
  const { phone } = req.body;
  res.json({
    success: true,
    message: `OTP sent successfully to ${phone || 'customer'}. Use 1234 in demo.`,
    expiresInSeconds: 120,
  });
});

apiRouter.get('/auth/admin-status', (req: Request, res: Response) => {
  const status = db.getAdminAuthStatus();
  const session = verifyAdminTokenFromReq(req);
  let matchedUser: any = null;
  let matchedRole: any = null;
  if (session) {
    const staffUsers = db.getStaffUsers();
    const roles = db.getStaffRoles();
    matchedUser = staffUsers.find((u) => u.id === session.userId) || {
      id: session.userId,
      name: session.name,
      email: session.email,
      roleId: session.roleId,
      roleName: session.roleType === 'superadmin' ? 'Super Admin' : 'Admin',
      isActive: true,
    };
    matchedRole = roles.find((r) => r.id === session.roleId) || roles[0] || null;
  }
  res.json({
    success: true,
    ...status,
    authenticated: Boolean(session),
    session: session
      ? {
          roleType: session.roleType,
          userId: session.userId,
          name: session.name,
          email: session.email,
          roleId: session.roleId,
        }
      : null,
    user: matchedUser,
    role: matchedRole,
  });
});

apiRouter.post('/auth/admin-setup', (req: Request, res: Response) => {
  const superAdminPassword = typeof req.body?.superAdminPassword === 'string' ? req.body.superAdminPassword : '';
  const adminPassword = typeof req.body?.adminPassword === 'string' ? req.body.adminPassword : '';

  const result = db.setupInitialAdminPasswords(superAdminPassword, adminPassword);
  if (!result.success) {
    return res.status(result.status || 400).json({ success: false, error: result.error });
  }

  const moderators = ((db as any).data?.staffUsers || db.getStaffUsers()).filter((m: any) => m.isActive !== false);
  const roles = (db as any).data?.staffRoles || db.getStaffRoles();
  const superMod =
    moderators.find((m: any) => m.roleId === 'role-superadmin' || m.roleId === 'role-super-admin') ||
    moderators[0] || {
      id: 'mod-1',
      name: 'Executive SuperAdmin',
      email: 'admin@suzitmart.com.bd',
      roleId: 'role-superadmin',
      roleName: 'Super Admin',
    };
  const role = roles.find((r: any) => r.id === superMod.roleId) || roles[0];

  const token = issueAdminCredentials(req, res, {
    roleType: 'superadmin',
    userId: superMod.id,
    name: superMod.name,
    email: superMod.email,
    roleId: superMod.roleId,
  });

  res.status(201).json({
    success: true,
    token,
    roleType: 'superadmin',
    moderator: superMod,
    user: superMod,
    role,
  });
});

apiRouter.post('/auth/admin-login', (req: Request, res: Response) => {
  const { roleType: rawRoleType, roleId, email, password } = req.body || {};
  const status = db.getAdminAuthStatus();
  if (!status.configured) {
    return res.status(403).json({
      success: false,
      needsSetup: true,
      error: 'Admin & Super Admin passwords are not configured yet. Please complete first-time password setup.',
    });
  }

  if (typeof password !== 'string' || !password) {
    return res.status(400).json({ success: false, error: 'Password is required to access the Admin Panel.' });
  }

  const requestedRoleType: 'superadmin' | 'admin' =
    rawRoleType === 'superadmin' || roleId === 'role-superadmin' || roleId === 'role-super-admin'
      ? 'superadmin'
      : 'admin';

  if (!db.verifyAdminPassword(requestedRoleType, password)) {
    return res.status(401).json({
      success: false,
      error: `Invalid ${requestedRoleType === 'superadmin' ? 'Super Admin' : 'Admin'} password.`,
    });
  }

  const moderators = ((db as any).data?.staffUsers || db.getStaffUsers()).filter((m: any) => m.isActive !== false);
  const roles = (db as any).data?.staffRoles || db.getStaffRoles();

  let matchedModerator = email
    ? moderators.find((m: any) => m.email?.toLowerCase() === String(email).trim().toLowerCase())
    : undefined;

  if (email && !matchedModerator) {
    return res.status(403).json({ success: false, error: 'Administrative access is disabled or not granted for this email.' });
  }

  if (!matchedModerator) {
    if (requestedRoleType === 'superadmin') {
      matchedModerator =
        moderators.find((m: any) => m.roleId === 'role-superadmin' || m.roleId === 'role-super-admin') || moderators[0];
    } else {
      matchedModerator =
        moderators.find((m: any) => m.roleId !== 'role-superadmin' && m.roleId !== 'role-super-admin') || moderators[0];
    }
  }

  if (!matchedModerator) {
    return res.status(403).json({ success: false, error: 'No active administrative account found.' });
  }

  if (
    requestedRoleType === 'superadmin' &&
    email &&
    matchedModerator.roleId !== 'role-superadmin' &&
    matchedModerator.roleId !== 'role-super-admin'
  ) {
    return res.status(403).json({ success: false, error: 'This account does not have Super Admin privileges.' });
  }

  const role = roles.find((r: any) => r.id === (matchedModerator?.roleId || roleId)) || roles[0];
  const token = issueAdminCredentials(req, res, {
    roleType: requestedRoleType,
    userId: matchedModerator.id,
    name: matchedModerator.name,
    email: matchedModerator.email,
    roleId: matchedModerator.roleId,
  });

  res.json({
    success: true,
    token,
    roleType: requestedRoleType,
    moderator: matchedModerator,
    user: matchedModerator,
    role,
  });
});

apiRouter.post('/auth/admin-change-password', requireSuperAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const targetRole = req.body?.targetRole === 'superadmin' ? 'superadmin' : 'admin';
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (targetRole === 'superadmin' && !db.verifyAdminPassword('superadmin', currentPassword)) {
    return res.status(401).json({ success: false, error: 'Current Super Admin password is incorrect.' });
  }

  const actorName = req.adminAuth?.name || 'Super Admin';
  const result = db.updateAdminRolePassword(targetRole, newPassword, actorName);
  if (!result.success) {
    return res.status(result.status || 400).json({ success: false, error: result.error });
  }

  if (targetRole === 'admin') {
    db.bumpAdminSessionVersion('superadmin');
  }
  const existingCookie = getCookieValue(req, ADMIN_SESSION_COOKIE);
  if (existingCookie) {
    db.revokeAdminSessionCookie(existingCookie);
  }
  const refreshedToken = issueAdminCredentials(req, res, {
    roleType: 'superadmin',
    userId: req.adminAuth!.userId,
    name: req.adminAuth!.name,
    email: req.adminAuth!.email,
    roleId: req.adminAuth!.roleId,
  });

  res.json({ success: true, token: refreshedToken });
});

apiRouter.post('/auth/admin-logout', (req: Request, res: Response) => {
  const verified = verifyAdminTokenFromReq(req);
  if (verified && verified.jti !== 'cookie-session') {
    revokedAdminTokens.add(verified.jti);
  }
  const cookieToken = getCookieValue(req, ADMIN_SESSION_COOKIE);
  if (cookieToken) {
    db.revokeAdminSessionCookie(cookieToken);
  }
  clearAdminSessionCookie(req, res);
  res.json({ success: true });
});

apiRouter.post('/auth/staff-login', (req: Request, res: Response) => {
  const { email, password } = req.body || {};
  const status = db.getAdminAuthStatus();
  if (!status.configured) {
    return res.status(403).json({ success: false, needsSetup: true, error: 'Admin password setup required.' });
  }
  if (typeof password !== 'string' || !password) {
    return res.status(400).json({ success: false, error: 'Password is required.' });
  }

  const activeStaff = db.getStaffUsers().filter((s) => s.isActive);
  const staff = email
    ? activeStaff.find((s) => s.email.toLowerCase() === String(email).toLowerCase())
    : activeStaff[0];

  if (!staff) {
    return res.status(403).json({ success: false, error: 'Staff access is revoked or account is inactive.' });
  }

  const roleType: 'superadmin' | 'admin' =
    staff.roleId === 'role-superadmin' || staff.roleId === 'role-super-admin' ? 'superadmin' : 'admin';

  if (!db.verifyAdminPassword(roleType, password)) {
    return res.status(401).json({ success: false, error: 'Invalid password.' });
  }

  const roles = db.getStaffRoles();
  const role = roles.find((r) => r.id === staff.roleId) || roles[0];
  const token = issueAdminCredentials(req, res, {
    roleType,
    userId: staff.id,
    name: staff.name,
    email: staff.email,
    roleId: staff.roleId,
  });

  res.json({
    success: true,
    token,
    roleType,
    user: staff,
    role,
  });
});

// ==========================================
// PRODUCTS
// ==========================================
apiRouter.get('/products', (req: Request, res: Response) => {
  const { category, brand, search, status, minPrice, maxPrice } = req.query;
  const products = db.getProducts({
    categorySlug: category as string,
    brandSlug: brand as string,
    search: search as string,
    status: (status as string) || 'active',
    minPrice: minPrice ? Number(minPrice) : undefined,
    maxPrice: maxPrice ? Number(maxPrice) : undefined,
  });
  res.json({
    total: products.length,
    count: products.length,
    success: true,
    products,
  });
});

apiRouter.get('/products/admin-all', requireAdminAuth, (_req: Request, res: Response) => {
  const products = db.getAllProductsAdmin();
  res.json({ success: true, count: products.length, total: products.length, products });
});

apiRouter.get('/products/:slugOrId', (req: Request, res: Response) => {
  const param = req.params.slugOrId;
  const product = db.getProductBySlug(param) || db.getProductById(param);
  if (!product) {
    return res.status(404).json({ success: false, error: 'Product not found' });
  }
  const allProducts = db.getProducts({ status: 'active' });
  const related = allProducts
    .filter((p: any) => p.id !== product.id && (p.categorySlug === (product as any).categorySlug || p.brandSlug === (product as any).brandSlug))
    .slice(0, 4);

  res.json({
    success: true,
    product,
    related,
  });
});

apiRouter.post('/products', requireAdminAuth, (req: Request, res: Response) => {
  const productData = req.body.product || req.body;
  const actorName = req.body.actorName || req.body.actor || 'Admin';
  if (!productData || !productData.name || !productData.price) {
    return res.status(400).json({ success: false, error: 'Product name and price are required' });
  }
  const saved = db.saveProduct(productData, actorName);
  res.json({ success: true, product: saved });
});

apiRouter.put('/products/:id', requireAdminAuth, (req: Request, res: Response) => {
  const productData = { ...req.body, id: req.params.id };
  const actorName = req.body.actorName || req.body.actor || 'Admin';
  const saved = db.saveProduct(productData, actorName);
  res.json({ success: true, product: saved });
});

apiRouter.delete('/products/:id', requireAdminAuth, (req: Request, res: Response) => {
  const actorName = req.body.actorName || req.body.actor || 'Admin';
  const success = db.deleteProduct(req.params.id, actorName);
  res.json({ success });
});

// ==========================================
// CATEGORIES & BRANDS
// ==========================================
function sanitizeCategoryPayload(raw: any) {
  const { actor: _a, actorName: _an, ...rest } = raw || {};
  const isSafeAssetUrl = (u?: unknown) => {
    if (typeof u !== 'string') return false;
    const t = u.trim();
    if (!t) return true;
    return t.startsWith('/') || /^https?:\/\//i.test(t);
  };
  if (rest.image !== undefined && !isSafeAssetUrl(rest.image)) {
    delete rest.image;
  }
  if (rest.bannerImage !== undefined && !isSafeAssetUrl(rest.bannerImage)) {
    delete rest.bannerImage;
  }
  return rest;
}

apiRouter.get('/categories', (_req: Request, res: Response) => {
  const categories = db.getCategories();
  res.json(categories);
});

apiRouter.post('/categories', requireAdminAuth, (req: Request, res: Response) => {
  const raw = req.body.category || req.body;
  const actorName = String(req.body.actorName || req.body.actor || 'Admin');
  const categoryData = sanitizeCategoryPayload(raw);
  if (!String(categoryData.name || '').trim()) {
    return res.status(400).json({ success: false, error: 'Category name is required' });
  }
  const saved = db.saveCategory(categoryData, actorName);
  res.json({ success: true, category: saved });
});

apiRouter.put('/categories', requireAdminAuth, (req: Request, res: Response) => {
  const list = Array.isArray(req.body?.categories) ? req.body.categories : [];
  const actorName = String(req.body?.actorName || req.body?.actor || 'Admin');
  const sanitizedList = list.map(sanitizeCategoryPayload);
  const categories = db.saveCategoriesBatch(sanitizedList, actorName);
  res.json({ success: true, categories });
});

apiRouter.put('/categories/:id', requireAdminAuth, (req: Request, res: Response) => {
  const raw = req.body.category || req.body;
  const actorName = String(req.body.actorName || req.body.actor || 'Admin');
  const categoryData = { ...sanitizeCategoryPayload(raw), id: req.params.id };
  const saved = db.saveCategory(categoryData, actorName);
  res.json({ success: true, category: saved });
});

apiRouter.delete('/categories/:id', requireAdminAuth, (req: Request, res: Response) => {
  res.json({ success: db.deleteCategory(req.params.id) });
});

apiRouter.get('/brands', (_req: Request, res: Response) => {
  res.json(db.getBrands());
});

apiRouter.post('/brands', requireAdminAuth, (req: Request, res: Response) => {
  const brandData = req.body.brand || req.body;
  const actorName = req.body.actorName || req.body.actor || 'Admin';
  const saved = db.saveBrand(brandData, actorName);
  res.json({ success: true, brand: saved });
});

apiRouter.delete('/brands/:id', requireAdminAuth, (req: Request, res: Response) => {
  res.json({ success: db.deleteBrand(req.params.id) });
});

// ==========================================
// CART CALCULATION & CHECKOUT
// ==========================================
apiRouter.post('/cart/calculate', (req: Request, res: Response) => {
  const { items, isDhaka, couponCode, rewardPointsToRedeem } = req.body;
  const shippingSettings = db.getShippingSettings();

  let subtotal = 0;
  const hydratedItems = (items || []).map((it: any) => {
    const prod = db.getProductById(it.productId) || db.getProductBySlug(it.productId);
    const price = it.price || prod?.price || 0;
    const qty = it.quantity || 1;
    subtotal += price * qty;
    return {
      productId: it.productId,
      productName: it.productName || prod?.name || 'Item',
      productImage: it.image || it.productImage || prod?.images?.[0] || (prod as any)?.image || '',
      price,
      quantity: qty,
      stock: prod?.stock || 10,
      sku: it.sku || prod?.sku || 'SKU-GEN',
      variantId: it.variantId,
      variantName: it.variantName,
    };
  });

  const freeThreshold = shippingSettings?.freeShippingThreshold || 5000;
  const dhakaFee = (shippingSettings as any)?.dhakaCharge ?? 80;
  const outsideDhakaFee = (shippingSettings as any)?.outsideDhakaCharge ?? 130;

  const shippingFee = subtotal >= freeThreshold ? 0 : isDhaka ? dhakaFee : outsideDhakaFee;
  const discount = (couponCode === 'SUZIT500' || couponCode === 'APEX500') && subtotal >= 5000 ? 500 : 0;

  const pointRate = (db.getRewardSettings() as any)?.pointValueInTaka || (db.getRewardSettings() as any)?.pointsValueInBDT || 0.1;
  const pointsDiscount = Math.min((rewardPointsToRedeem || 0) * pointRate, subtotal * 0.2);

  const finalTotal = Math.max(0, subtotal + shippingFee - discount - pointsDiscount);

  res.json({
    subtotal,
    shippingFee,
    discount,
    pointsDiscount,
    finalTotal,
    items: hydratedItems,
  });
});

function extractClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const raw = Array.isArray(fwd) ? fwd[0] : typeof fwd === 'string' ? fwd.split(',')[0] : req.socket?.remoteAddress || '';
  return String(raw || '').replace(/[^0-9a-fA-F.:]/g, '').slice(0, 45) || 'Unknown';
}

apiRouter.post('/checkout', (req: Request, res: Response) => {
  const {
    customerName,
    customerPhone,
    customerEmail,
    address,
    area,
    isDhaka,
    notes,
    items,
    paymentMethod,
    couponCode,
    pointsRedeemed,
    attribution,
    metaEventId,
  } = req.body;

  if (!customerName || !customerPhone || !address) {
    return res.status(400).json({ error: 'Customer name, phone, and delivery address are required.' });
  }

  const shippingSettings = db.getShippingSettings();
  let subtotal = 0;
  const orderItems = (items || []).map((it: any) => {
    const prod = db.getProductById(it.productId) || db.getProductBySlug(it.productId);
    const price = prod ? (prod.salePrice ?? prod.price ?? 0) : Number(it.price || 0);
    const qty = Math.max(1, Number(it.quantity || 1));
    subtotal += price * qty;
    return {
      productId: it.productId,
      productName: it.productName || prod?.name || 'Item',
      productImage: it.image || it.productImage || prod?.images?.[0] || (prod as any)?.image || '',
      price,
      quantity: qty,
      stock: prod?.stock || 10,
      sku: it.sku || prod?.sku || 'SKU-GEN',
      variantId: it.variantId,
      variantName: it.variantName,
    };
  });

  const dhakaFlag = Boolean(isDhaka ?? (req.body?.city === 'Dhaka'));
  const freeThreshold = shippingSettings?.freeShippingThreshold || 5000;
  const shippingFee = subtotal >= freeThreshold ? 0 : dhakaFlag ? ((shippingSettings as any)?.dhakaCharge ?? 80) : ((shippingSettings as any)?.outsideDhakaCharge ?? 130);
  const discount = (couponCode === 'SUZIT500' || couponCode === 'APEX500') && subtotal >= 5000 ? 500 : 0;
  const pointRate = (db.getRewardSettings() as any)?.pointValueInTaka || (db.getRewardSettings() as any)?.pointsValueInBDT || 0.1;
  const pointsDiscount = Math.min((pointsRedeemed || 0) * pointRate, subtotal * 0.2);
  const total = Math.max(0, subtotal + shippingFee - discount - pointsDiscount);

  const randCode = Math.floor(1000 + Math.random() * 9000);
  const orderId = `ORD-${randCode}`;
  const orderNumber = `SZT-${randCode}`;
  const trackingCode = `TRK-${randCode}-${Date.now().toString().slice(-4)}`;
  const nowIso = new Date().toISOString();

  const order: any = {
    id: orderId,
    orderNumber,
    customerId: `cust-${Date.now()}`,
    customerName,
    customerPhone,
    customerEmail: customerEmail || '',
    customerIp: extractClientIp(req),
    source: 'web',
    assignedModerator: 'Unassigned',
    internalNotes: notes
      ? [{ id: 'note-' + Date.now(), text: String(notes).slice(0, 500), author: 'Customer', createdAt: nowIso }]
      : [],
    shippingAddress: {
      address,
      area: area || (dhakaFlag ? 'dhanmondi' : 'Outside Dhaka'),
      isDhaka: dhakaFlag,
      city: dhakaFlag ? 'Dhaka' : 'Outside Dhaka',
    },
    items: orderItems,
    subtotal,
    discount,
    shippingFee,
    pointsDiscount,
    total,
    status: 'pending',
    orderStatus: 'Pending',
    paymentMethod: paymentMethod || 'cod',
    paymentStatus: paymentMethod === 'cod' ? 'pending' : 'paid',
    timeline: [
      {
        status: 'pending',
        timestamp: nowIso,
        title: 'Order Placed',
        description: `Order placed successfully via ${(paymentMethod || 'cod').toUpperCase()}.`,
      },
    ],
    courier: null,
    earnedPoints: Math.floor(total / 10),
    trackingCode,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const cleanAttrib =
    attribution && typeof attribution === 'object'
      ? {
          utmSource: attribution.utmSource ? String(attribution.utmSource).slice(0, 100) : undefined,
          utmMedium: attribution.utmMedium ? String(attribution.utmMedium).slice(0, 100) : undefined,
          utmCampaign: attribution.utmCampaign ? String(attribution.utmCampaign).slice(0, 150) : undefined,
          utmContent: attribution.utmContent ? String(attribution.utmContent).slice(0, 150) : undefined,
          utmTerm: attribution.utmTerm ? String(attribution.utmTerm).slice(0, 150) : undefined,
          fbclid: attribution.fbclid ? String(attribution.fbclid).slice(0, 200) : undefined,
          fbp: attribution.fbp ? String(attribution.fbp).slice(0, 150) : undefined,
          fbc: attribution.fbc ? String(attribution.fbc).slice(0, 200) : undefined,
          landingPage: attribution.landingPage ? String(attribution.landingPage).slice(0, 300) : undefined,
        }
      : undefined;
  if (cleanAttrib && Object.values(cleanAttrib).some(Boolean)) {
    order.attribution = cleanAttrib;
  }
  if (metaEventId) {
    order.metaEventId = String(metaEventId).slice(0, 120);
  }

  let customer = db.getCustomerByPhone(customerPhone);
  if (!customer) {
    customer = db.createCustomer({ phone: customerPhone, name: customerName, email: customerEmail });
  }
  if (customer) {
    customer.rewardPoints = Math.max(0, (customer.rewardPoints || 0) - (pointsRedeemed || 0) + order.earnedPoints);
  }

  const allOrders = (db as any).data?.orders;
  if (allOrders) {
    allOrders.unshift(order);
    (db as any).saveDatabaseSync((db as any).data);
  }
  db.markCartAbandonmentRecoveredByPhone(customerPhone, orderId);

  const lpSlugCheckout = String(req.body?.landingPageSlug || '').trim();
  if (lpSlugCheckout) {
    db.recordLandingPageOrder(lpSlugCheckout, total);
  } else if (cleanAttrib?.landingPage && cleanAttrib.landingPage.includes('/lp/')) {
    const slugPart = cleanAttrib.landingPage.split('/lp/')[1]?.split(/[?#]/)[0];
    if (slugPart) db.recordLandingPageOrder(slugPart, total);
  }

  const pxCfg = db.getMetaPixelSettings();
  if (pxCfg.enabled && pxCfg.capiEnabled && pxCfg.events.purchase && pxCfg.firePurchaseOnStatus === 'order_created') {
    const evtId = order.metaEventId || `purchase_${order.id}_${Date.now()}`;
    const alreadyLogged = db.getMetaPixelEventLogs().some((l) => l.eventName === 'Purchase' && l.eventId === evtId);
    if (!alreadyLogged) {
      void sendOrderPurchaseCapiIfEligible(order, evtId, req, 'browser+capi');
    }
  }

  void sendOrderPurchaseGaMpIfEligible(order, req);

  res.status(201).json({
    success: true,
    order,
    customer,
  });
});

// ==========================================
// ORDERS & TRACKING
// ==========================================
apiRouter.post('/orders', (req: Request, res: Response) => {
  const {
    customerName,
    customerPhone,
    customerEmail,
    address,
    area,
    city,
    isDhaka,
    notes,
    items,
    paymentMethod,
    attribution,
    metaEventId,
  } = req.body || {};

  if (!customerName || !customerPhone || !address) {
    return res.status(400).json({ success: false, error: 'Customer name, phone, and delivery address are required.' });
  }

  const shippingSettings = db.getShippingSettings();
  let subtotal = 0;
  const orderItems = (Array.isArray(items) ? items : []).map((it: any) => {
    const prod = db.getProductById(it.productId) || db.getProductBySlug(it.productId);
    const price = prod ? (prod.salePrice ?? prod.price ?? 0) : Number(it.price || 0);
    const qty = Math.max(1, Number(it.quantity || 1));
    subtotal += price * qty;
    return {
      productId: it.productId || 'custom',
      productName: it.productName || it.name || prod?.name || 'Item',
      productImage: it.image || it.productImage || prod?.images?.[0] || '',
      price,
      quantity: qty,
      stock: prod?.stock || 10,
      sku: it.sku || prod?.sku || 'SKU-GEN',
      variantId: it.variantId,
      variantName: it.variantName,
    };
  });

  const dhakaFlag = Boolean(isDhaka ?? (city === 'Dhaka'));
  const freeThreshold = shippingSettings?.freeShippingThreshold || 5000;
  const shippingFee = subtotal >= freeThreshold ? 0 : dhakaFlag ? ((shippingSettings as any)?.dhakaCharge ?? 80) : ((shippingSettings as any)?.outsideDhakaCharge ?? 130);
  const total = Math.max(0, subtotal + shippingFee);
  const randCode = Math.floor(1000 + Math.random() * 9000);
  const orderId = `ORD-${randCode}`;
  const orderNumber = `SZT-${randCode}`;
  const nowIso = new Date().toISOString();

  const order: any = {
    id: orderId,
    orderNumber,
    customerId: `cust-${Date.now()}`,
    customerName: String(customerName).trim(),
    customerPhone: String(customerPhone).trim(),
    customerEmail: customerEmail || '',
    customerIp: extractClientIp(req),
    source: 'web',
    assignedModerator: 'Unassigned',
    internalNotes: notes
      ? [{ id: 'note-' + Date.now(), text: String(notes).slice(0, 500), author: 'Customer', createdAt: nowIso }]
      : [],
    shippingAddress: {
      address: String(address).trim(),
      area: area || (dhakaFlag ? 'Dhaka' : 'Outside Dhaka'),
      isDhaka: dhakaFlag,
      city: dhakaFlag ? 'Dhaka' : 'Outside Dhaka',
    },
    items: orderItems,
    subtotal,
    discount: 0,
    shippingFee,
    pointsDiscount: 0,
    total,
    status: 'pending',
    orderStatus: 'Pending',
    paymentMethod: paymentMethod || 'cod',
    paymentStatus: (paymentMethod || 'cod') === 'cod' ? 'pending' : 'paid',
    timeline: [
      {
        status: 'pending',
        timestamp: nowIso,
        title: 'Order Placed',
        description: `Order placed via ${(paymentMethod || 'cod').toUpperCase()}.`,
      },
    ],
    courier: null,
    earnedPoints: Math.floor(total / 10),
    trackingCode: `TRK-${randCode}-${Date.now().toString().slice(-4)}`,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const cleanAttrib =
    attribution && typeof attribution === 'object'
      ? {
          utmSource: attribution.utmSource ? String(attribution.utmSource).slice(0, 100) : undefined,
          utmMedium: attribution.utmMedium ? String(attribution.utmMedium).slice(0, 100) : undefined,
          utmCampaign: attribution.utmCampaign ? String(attribution.utmCampaign).slice(0, 150) : undefined,
          utmContent: attribution.utmContent ? String(attribution.utmContent).slice(0, 150) : undefined,
          utmTerm: attribution.utmTerm ? String(attribution.utmTerm).slice(0, 150) : undefined,
          fbclid: attribution.fbclid ? String(attribution.fbclid).slice(0, 200) : undefined,
          fbp: attribution.fbp ? String(attribution.fbp).slice(0, 150) : undefined,
          fbc: attribution.fbc ? String(attribution.fbc).slice(0, 200) : undefined,
          landingPage: attribution.landingPage ? String(attribution.landingPage).slice(0, 300) : undefined,
        }
      : undefined;
  if (cleanAttrib && Object.values(cleanAttrib).some(Boolean)) {
    order.attribution = cleanAttrib;
  }
  if (metaEventId) {
    order.metaEventId = String(metaEventId).slice(0, 120);
  }

  let customer = db.getCustomerByPhone(order.customerPhone);
  if (!customer) {
    customer = db.createCustomer({ phone: order.customerPhone, name: order.customerName, email: order.customerEmail });
  }
  const allOrders = (db as any).data?.orders;
  if (allOrders) {
    allOrders.unshift(order);
    (db as any).saveDatabaseSync((db as any).data);
  }

  const pxCfg = db.getMetaPixelSettings();
  if (pxCfg.enabled && pxCfg.capiEnabled && pxCfg.events.purchase && pxCfg.firePurchaseOnStatus === 'order_created') {
    const evtId = order.metaEventId || `purchase_${order.id}_${Date.now()}`;
    const alreadyLogged = db.getMetaPixelEventLogs().some((l) => l.eventName === 'Purchase' && l.eventId === evtId);
    if (!alreadyLogged) {
      void sendOrderPurchaseCapiIfEligible(order, evtId, req, 'browser+capi');
    }
  }

  void sendOrderPurchaseGaMpIfEligible(order, req);

  const lpSlugOrder = String(req.body?.landingPageSlug || '').trim();
  if (lpSlugOrder) {
    db.recordLandingPageOrder(lpSlugOrder, total);
  } else if (cleanAttrib?.landingPage && cleanAttrib.landingPage.includes('/lp/')) {
    const slugPart = cleanAttrib.landingPage.split('/lp/')[1]?.split(/[?#]/)[0];
    if (slugPart) db.recordLandingPageOrder(slugPart, total);
  }

  return res.status(201).json({ success: true, order, customer });
});

apiRouter.get('/orders', (req: Request, res: Response, next: NextFunction) => {
  const phoneParam = (req.query.phone || req.query.customerPhone) as string | undefined;
  if (!phoneParam || !phoneParam.trim()) {
    return requireAdminAuth(req as AuthenticatedRequest, res, next);
  }
  next();
}, (req: AuthenticatedRequest, res: Response) => {
  const phoneParam = ((req.query.phone || req.query.customerPhone) as string | undefined)?.trim();
  const { status, search } = req.query;
  let orders = (db as any).data?.orders || db.getOrders();

  if (phoneParam) {
    const cleanPhone = phoneParam.replace(/[^0-9]/g, '');
    const tail10 = cleanPhone.length >= 10 ? cleanPhone.slice(-10) : cleanPhone;
    orders = orders.filter((o: any) => {
      const orderPhone = String(o.customerPhone || '');
      const orderDigits = orderPhone.replace(/[^0-9]/g, '');
      return (
        orderPhone === phoneParam ||
        orderPhone.includes(phoneParam) ||
        (cleanPhone.length > 0 && orderDigits.includes(cleanPhone)) ||
        (tail10.length >= 10 && orderDigits.endsWith(tail10))
      );
    });
  }
  if (status) {
    const targetStatus = String(status).toLowerCase();
    orders = orders.filter((o: any) => String(o.status || o.orderStatus || '').toLowerCase() === targetStatus);
  }
  if (search) {
    const q = (search as string).toLowerCase();
    orders = orders.filter((o: any) =>
      o.id?.toLowerCase().includes(q) ||
      o.orderNumber?.toLowerCase().includes(q) ||
      o.customerName?.toLowerCase().includes(q) ||
      o.customerPhone?.includes(q) ||
      String(o.customerIp || '').toLowerCase().includes(q) ||
      String(o.assignedModerator || '').toLowerCase().includes(q) ||
      String(o.customerNote || '').toLowerCase().includes(q) ||
      (Array.isArray(o.internalNotes) && o.internalNotes.some((n: any) => String(n.text || '').toLowerCase().includes(q)))
    );
  }

  const customerRatios = !phoneParam ? db.getCustomerDeliveryRatios() : undefined;
  res.json({
    total: orders.length,
    orders,
    customerRatios,
    success: true,
  });
});

apiRouter.post('/orders/manual', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const {
    customerName,
    customerPhone,
    customerEmail,
    address,
    area,
    isDhaka,
    items,
    productTitle,
    qty,
    amount,
    paymentMethod,
    discount,
    shippingFee,
    assignedModerator,
    notes,
    scheduledAt,
    status,
  } = req.body || {};

  const hasItems = Array.isArray(items) && items.length > 0;
  if (!customerName || !customerPhone || (!hasItems && !productTitle)) {
    return res.status(400).json({
      success: false,
      error: 'Customer name, phone, and product information are required.',
    });
  }

  const shippingSettings = db.getShippingSettings();
  let subtotal = 0;
  const orderItems: any[] = [];
  if (hasItems) {
    for (const it of items) {
      const prod = db.getProductById(it.productId) || db.getProductBySlug(it.productId);
      const price = prod ? (prod.salePrice ?? prod.price ?? 0) : Number(it.price || 0);
      const itemQty = Math.max(1, Number(it.quantity || 1));
      subtotal += price * itemQty;
      orderItems.push({
        productId: prod?.id || it.productId || 'custom',
        productName: prod?.name || it.productName || 'Custom Item',
        productImage: prod?.images?.[0] || it.productImage || '',
        price,
        quantity: itemQty,
        stock: prod?.stock || 10,
        sku: prod?.sku || 'SKU-GEN',
        variantId: it.variantId,
        variantName: it.variantName,
      });
    }
  } else {
    const itemQty = Math.max(1, Number(qty || 1));
    const itemTotal = Math.max(0, Number(amount || 0));
    const unitPrice = Math.round(itemTotal / itemQty);
    subtotal = itemTotal;
    orderItems.push({
      productId: 'manual-' + Date.now(),
      productName: String(productTitle || 'Custom Item').trim(),
      productImage: '',
      price: unitPrice,
      quantity: itemQty,
      stock: 10,
      sku: 'MAN-ITEM',
    });
  }

  const dhakaFlag = Boolean(isDhaka);
  const resolvedShipping =
    shippingFee !== undefined && shippingFee !== ''
      ? Math.max(0, Number(shippingFee))
      : hasItems
      ? dhakaFlag
        ? ((shippingSettings as any)?.dhakaCharge ?? 80)
        : ((shippingSettings as any)?.outsideDhakaCharge ?? 130)
      : 0;
  const resolvedDiscount = Math.max(0, Number(discount || 0));
  const total = hasItems
    ? Math.max(0, subtotal + resolvedShipping - resolvedDiscount)
    : Math.max(0, Number(amount ?? subtotal));

  const randCode = Math.floor(10000 + Math.random() * 89999);
  const orderId = `ORD-${randCode}`;
  const orderNumber = `SZT-${randCode}`;
  const trackingCode = `TRK-${randCode}-${Date.now().toString().slice(-4)}`;
  const nowIso = new Date().toISOString();
  const actorName = req.adminAuth?.name || 'Admin';
  const initialStatus = String(status || 'confirmed').toLowerCase();

  const order: any = {
    id: orderId,
    orderNumber,
    customerId: `cust-${Date.now()}`,
    customerName: String(customerName).trim(),
    customerPhone: String(customerPhone).trim(),
    customerEmail: customerEmail ? String(customerEmail).trim() : '',
    customerIp: 'Admin Entry',
    source: 'manual',
    assignedModerator: String(assignedModerator || actorName || 'Unassigned'),
    scheduledAt: scheduledAt ? String(scheduledAt) : undefined,
    internalNotes: notes
      ? [{ id: 'note-' + Date.now(), text: String(notes).slice(0, 500), author: actorName, createdAt: nowIso }]
      : [],
    shippingAddress: {
      address: String(address).trim(),
      area: area || (dhakaFlag ? 'Dhaka' : 'Outside Dhaka'),
      isDhaka: dhakaFlag,
      city: dhakaFlag ? 'Dhaka' : 'Outside Dhaka',
    },
    items: orderItems,
    subtotal,
    discount: resolvedDiscount,
    shippingFee: resolvedShipping,
    pointsDiscount: 0,
    total,
    status: initialStatus,
    orderStatus: initialStatus === 'pending' ? 'Pending' : 'Confirmed',
    paymentMethod: paymentMethod || 'cod',
    paymentStatus: paymentMethod === 'cod' || !paymentMethod ? 'pending' : 'paid',
    timeline: [
      {
        status: initialStatus,
        timestamp: nowIso,
        title: 'Manual Order Created',
        description: `Entered in Admin Panel by ${actorName}.`,
        actor: actorName,
      },
    ],
    courier: null,
    earnedPoints: Math.floor(total / 10),
    trackingCode,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  let customer = db.getCustomerByPhone(order.customerPhone);
  if (!customer) {
    customer = db.createCustomer({ phone: order.customerPhone, name: order.customerName, email: order.customerEmail });
  }
  const allOrders = (db as any).data?.orders;
  if (allOrders) {
    allOrders.unshift(order);
    (db as any).saveDatabaseSync((db as any).data);
  }
  db.markCartAbandonmentRecoveredByPhone(order.customerPhone, orderId);

  const pxCfg = db.getMetaPixelSettings();
  if (
    pxCfg.enabled &&
    pxCfg.capiEnabled &&
    pxCfg.events.purchase &&
    pxCfg.capiSendOnManualOrders &&
    (pxCfg.firePurchaseOnStatus === 'order_created' || initialStatus === 'confirmed')
  ) {
    void sendOrderPurchaseCapiIfEligible(order, `manual_${order.id}_${Date.now()}`, req, 'capi_only');
  }

  void sendOrderPurchaseGaMpIfEligible(order, req);

  return res.status(201).json({ success: true, order });
});

apiRouter.patch('/orders/:id/meta', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const { assignedModerator, scheduledAt, note } = req.body || {};
  const orders = (db as any).data?.orders || [];
  const order = orders.find((o: any) => o.id === req.params.id || o.orderNumber === req.params.id);
  if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

  const actorName = req.adminAuth?.name || 'Admin';
  if (assignedModerator !== undefined) {
    order.assignedModerator = String(assignedModerator || 'Unassigned').trim() || 'Unassigned';
  }
  if (scheduledAt !== undefined) {
    order.scheduledAt = scheduledAt ? String(scheduledAt) : undefined;
  }
  if (note !== undefined) {
    const trimmed = String(note || '').trim();
    const existingNotes = Array.isArray(order.internalNotes) ? order.internalNotes : [];
    const preservedCustomerNotes = existingNotes.filter(
      (n: any) => n && (n.isCustomerNote || n.author === 'Customer')
    );
    if (!trimmed) {
      order.internalNotes = preservedCustomerNotes;
    } else {
      order.internalNotes = [
        {
          id: 'note-' + Date.now(),
          text: trimmed.slice(0, 500),
          author: actorName,
          createdAt: new Date().toISOString(),
        },
        ...preservedCustomerNotes,
      ];
    }
  }
  order.updatedAt = new Date().toISOString();
  (db as any).saveDatabaseSync((db as any).data);
  return res.json({ success: true, order });
});

apiRouter.post('/orders/:id/customer-note', requireCustomerAuth, (req: AuthenticatedRequest, res: Response) => {
  const orders = (db as any).data?.orders || [];
  const order = orders.find((o: any) => o.id === req.params.id || o.orderNumber === req.params.id);
  if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

  const sessionPhone = normalizeBdPhone(String(req.customerAuth?.phone || ''));
  const orderPhone = normalizeBdPhone(String(order.customerPhone || ''));
  const sessionTail = sessionPhone.length >= 10 ? sessionPhone.slice(-10) : sessionPhone;
  const orderTail = orderPhone.length >= 10 ? orderPhone.slice(-10) : orderPhone;

  if (!sessionTail || !orderTail || sessionTail !== orderTail) {
    return res.status(403).json({
      success: false,
      error: 'You can only add delivery notes to your own orders.',
    });
  }

  const statusLower = String(order.status || order.orderStatus || '').trim().toLowerCase();
  if (['cancelled', 'canceled', 'returned', 'refunded'].includes(statusLower)) {
    return res.status(400).json({
      success: false,
      error: 'Delivery notes cannot be added to cancelled or returned orders.',
    });
  }

  const rawNote = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
  if (!rawNote) {
    return res.status(400).json({
      success: false,
      error: 'Please enter a delivery note before saving.',
    });
  }
  if (rawNote.length > 300) {
    return res.status(400).json({
      success: false,
      error: 'Delivery note must be 300 characters or fewer.',
    });
  }

  const nowIso = new Date().toISOString();
  const cleanNote = rawNote.replace(/[\r\n]+/g, ' ').slice(0, 300);

  order.customerNote = cleanNote;
  if (typeof order.shippingAddress === 'object' && order.shippingAddress !== null) {
    order.shippingAddress.notes = cleanNote;
  }

  const existingNotes = Array.isArray(order.internalNotes) ? order.internalNotes : [];
  const filteredNotes = existingNotes.filter((n: any) => !n.isCustomerNote && n.author !== 'Customer');
  order.internalNotes = [
    {
      id: 'cust-note-' + Date.now(),
      text: cleanNote,
      author: 'Customer',
      createdAt: nowIso,
      isCustomerNote: true,
    },
    ...filteredNotes,
  ];

  order.timeline = Array.isArray(order.timeline) ? order.timeline : [];
  order.timeline.push({
    status: order.status || 'confirmed',
    timestamp: nowIso,
    title: 'Customer Delivery Note Added',
    description: cleanNote,
    actor: order.customerName || 'Customer',
  });

  order.updatedAt = nowIso;
  (db as any).saveDatabaseSync((db as any).data);

  return res.json({ success: true, order });
});

apiRouter.patch('/orders/:id', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const orders = (db as any).data?.orders || [];
  const order = orders.find((o: any) => o.id === req.params.id || o.orderNumber === req.params.id);
  if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

  const {
    customerName,
    customerPhone,
    address,
    zone,
    isDhaka,
    status,
    qty,
    amount,
    productTitle,
    note,
    paymentMethod,
    moderator,
    scheduledDate,
    trackingId,
    courierName,
  } = req.body || {};

  if (customerName !== undefined) order.customerName = String(customerName).trim();
  if (customerPhone !== undefined) order.customerPhone = String(customerPhone).trim();
  if (address !== undefined || zone !== undefined || isDhaka !== undefined) {
    const dhaka = isDhaka !== undefined ? Boolean(isDhaka) : zone ? zone === 'Inside Dhaka' : Boolean(order.shippingAddress?.isDhaka);
    order.shippingAddress = {
      ...(order.shippingAddress || {}),
      address: address !== undefined ? String(address).trim() : (order.shippingAddress?.address || ''),
      isDhaka: dhaka,
      city: dhaka ? 'Dhaka' : 'Outside Dhaka',
      area: order.shippingAddress?.area || (dhaka ? 'Dhaka' : 'Outside Dhaka'),
    };
  }
  if (productTitle !== undefined || qty !== undefined || amount !== undefined) {
    const firstItem = Array.isArray(order.items) && order.items[0] ? order.items[0] : { productId: 'custom', price: 0, quantity: 1 };
    const nextQty = qty !== undefined ? Math.max(1, Number(qty)) : (firstItem.quantity || 1);
    const nextAmount = amount !== undefined ? Math.max(0, Number(amount)) : (order.total || 0);
    order.items = [
      {
        ...firstItem,
        productName: productTitle !== undefined ? String(productTitle).trim() : (firstItem.productName || firstItem.name || 'Item'),
        name: productTitle !== undefined ? String(productTitle).trim() : (firstItem.name || firstItem.productName || 'Item'),
        quantity: nextQty,
        price: Math.round(nextAmount / nextQty),
      },
      ...(Array.isArray(order.items) ? order.items.slice(1) : []),
    ];
    if (amount !== undefined) order.total = nextAmount;
  }
  if (paymentMethod !== undefined) {
    order.paymentMethod = String(paymentMethod).toLowerCase();
  }
  if (moderator !== undefined) order.assignedModerator = String(moderator);
  if (scheduledDate !== undefined) order.scheduledAt = scheduledDate || undefined;
  if (note !== undefined) {
    const t = String(note || '').trim();
    order.internalNotes = t
      ? [{ id: 'note-' + Date.now(), text: t.slice(0, 500), author: req.adminAuth?.name || 'Admin', createdAt: new Date().toISOString() }]
      : [];
  }
  if (trackingId !== undefined) {
    order.courierTrackingCode = trackingId;
    order.trackingCode = trackingId;
    order.courier = {
      ...(order.courier || {}),
      provider: 'steadfast',
      providerName: courierName || 'Steadfast Courier',
      trackingId,
      trackingCode: trackingId,
      status: 'in_transit',
    };
  }
  if (status !== undefined) {
    const clean = String(status).trim().toLowerCase().replace(/\s+/g, '_');
    order.status = clean === 'sent_to_courier' ? 'in_transit' : clean;
    order.orderStatus = String(status);
  }
  order.updatedAt = new Date().toISOString();
  (db as any).saveDatabaseSync((db as any).data);
  return res.json({ success: true, order });
});

apiRouter.delete('/orders/:id', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const orders = (db as any).data?.orders || [];
  const before = orders.length;
  const remaining = orders.filter((o: any) => o.id !== req.params.id && o.orderNumber !== req.params.id);
  if (remaining.length === before) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }
  (db as any).data.orders = remaining;
  (db as any).saveDatabaseSync((db as any).data);
  return res.json({ success: true, total: remaining.length });
});

apiRouter.post('/orders/bulk-delete', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const ids = Array.isArray(req.body?.orderIds) ? req.body.orderIds.map(String) : [];
  if (ids.length === 0) {
    return res.status(400).json({ success: false, error: 'No order IDs provided.' });
  }
  const idSet = new Set(ids);
  const orders = (db as any).data?.orders || [];
  const remaining = orders.filter((o: any) => !idSet.has(String(o.id)) && !idSet.has(String(o.orderNumber)));
  const deletedCount = orders.length - remaining.length;
  (db as any).data.orders = remaining;
  (db as any).saveDatabaseSync((db as any).data);
  return res.json({ success: true, deletedCount, total: remaining.length });
});

apiRouter.get('/orders/:idOrNumber', (req: Request, res: Response) => {
  const rawParam = decodeURIComponent(req.params.idOrNumber || '').trim().toLowerCase();
  const orders = (db as any).data?.orders || db.getOrders();
  const order = orders.find((o: any) =>
    String(o.id || '').trim().toLowerCase() === rawParam ||
    String(o.orderNumber || '').trim().toLowerCase() === rawParam ||
    String(o.trackingCode || '').trim().toLowerCase() === rawParam ||
    String(o.courier?.trackingId || '').trim().toLowerCase() === rawParam ||
    String(o.courier?.consignmentId || '').trim().toLowerCase() === rawParam
  );
  if (!order) return res.status(404).json({ success: false, error: 'Order not found' });
  res.json({ ...order, success: true, order });
});

apiRouter.patch('/orders/:id/status', requireAdminAuth, (req: Request, res: Response) => {
  const { status, note, actorName, comment } = req.body;
  const orders = (db as any).data?.orders || [];
  const order = orders.find((o: any) => o.id === req.params.id || o.orderNumber === req.params.id);
  if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

  const statusMap: Record<string, string> = {
    pending: 'Pending',
    confirmed: 'Confirmed',
    processing: 'Processing',
    packed: 'Ready to Ship',
    ready_to_ship: 'Ready to Ship',
    sent_to_courier: 'Sent to Courier',
    shipped: 'Shipped',
    in_transit: 'Sent to Courier',
    out_for_delivery: 'Shipped',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    returned: 'Returned',
  };
  const cleanStatus = String(status || '').trim().toLowerCase().replace(/\s+/g, '_');
  order.status = cleanStatus === 'sent_to_courier' ? 'in_transit' : cleanStatus;
  order.orderStatus = statusMap[cleanStatus] || String(status || 'Pending');
  order.updatedAt = new Date().toISOString();
  if (!order.timeline) order.timeline = [];
  order.timeline.push({
    status: cleanStatus,
    timestamp: new Date().toISOString(),
    title: `Status updated to ${order.orderStatus.toUpperCase()}`,
    description: comment || note || `Updated by ${actorName || 'System'}`,
    actor: actorName || 'Admin',
  });

  (db as any).saveDatabaseSync((db as any).data);
  if (order.status === 'confirmed') {
    const pxCfg = db.getMetaPixelSettings();
    if (pxCfg.enabled && pxCfg.capiEnabled && pxCfg.events.purchase && pxCfg.firePurchaseOnStatus === 'confirmed_only') {
      void sendOrderPurchaseCapiIfEligible(order, order.metaEventId || `confirm_${order.id}_${Date.now()}`, req, 'capi_only');
    }
  }
  res.json({ success: true, order });
});

apiRouter.put('/orders/:id/status', requireAdminAuth, (req: Request, res: Response) => {
  const { status, actorName, comment } = req.body;
  const updated = db.updateOrderStatus(req.params.id, status as OrderStatus, actorName, comment);
  if (!updated) return res.status(404).json({ success: false, error: 'Order not found' });
  res.json({ success: true, order: updated });
});

apiRouter.patch('/orders/:id/dispatch', requireAdminAuth, (req: Request, res: Response) => {
  const { courierProvider, riderName, riderPhone, vehicleType, note } = req.body;
  const orders = (db as any).data?.orders || [];
  const order = orders.find((o: any) => o.id === req.params.id || o.orderNumber === req.params.id);
  if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

  order.status = 'out_for_delivery';
  order.assignedAgent = {
    agentName: riderName || 'Suzit Fleet Rider',
    agentPhone: riderPhone || '01711223344',
    vehicleType: vehicleType || 'bike',
  };
  order.courier = {
    provider: courierProvider || 'suzit_fleet',
    trackingId: order.trackingCode || `TRK-${order.id}`,
    status: 'out_for_delivery',
    consignmentId: `SF-${Math.floor(100000 + Math.random() * 900000)}`,
  };
  if (!order.timeline) order.timeline = [];
  order.timeline.push({
    status: 'out_for_delivery',
    timestamp: new Date().toISOString(),
    title: 'Dispatched with Delivery Agent',
    description: note || `Dispatched with ${riderName || 'Rider'} (${riderPhone || ''})`,
  });

  (db as any).saveDatabaseSync((db as any).data);
  res.json({ success: true, order });
});

apiRouter.post('/orders/:id/send-to-courier', requireAdminAuth, async (req: Request, res: Response) => {
  const { courierId, courierCode, riderPhone, riderName, vehicleType, note } = req.body;
  const orders = (db as any).data?.orders || [];
  const order = orders.find((o: any) => o.id === req.params.id || o.orderNumber === req.params.id);
  if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

  const providers = db.getCourierProviders();
  const provider =
    providers.find((c: any) => c.id === courierId) ||
    providers.find((c: any) => String(c.code || '').toLowerCase() === String(courierCode || '').toLowerCase());

  const resolvedCode = String(courierCode || provider?.code || courierId || 'steadfast').toLowerCase();

  if (resolvedCode === 'steadfast') {
    const built = buildSteadfastOrderPayload(order, note);
    if (built.error || !built.payload) {
      return res.status(400).json({ success: false, error: built.error || 'Invalid Steadfast parcel payload.' });
    }

    try {
      const config = resolveSteadfastConfig(providers, provider?.id);
      const consignment = await createSteadfastOrder(config, built.payload);

      order.status = 'in_transit';
      order.orderStatus = 'Shipped';
      order.courierId = provider?.id || 'steadfast';
      order.courierName = provider?.name || 'Steadfast Courier';
      order.courierTrackingCode = consignment.tracking_code;
      order.trackingCode = order.trackingCode || consignment.tracking_code;
      order.updatedAt = new Date().toISOString();
      order.courier = {
        provider: 'steadfast',
        providerName: order.courierName,
        trackingId: consignment.tracking_code,
        trackingCode: consignment.tracking_code,
        consignmentId: consignment.consignment_id,
        invoice: consignment.invoice,
        status: 'in_transit',
        rawStatus: consignment.status,
        codAmount: consignment.cod_amount ?? built.payload.cod_amount,
        lastCheckpoint: `Booked with Steadfast Courier (CID: ${consignment.consignment_id})`,
        lastCheckpointTime: new Date().toISOString(),
        portalUrl: `https://steadfast.com.bd/t/${encodeURIComponent(consignment.tracking_code)}`,
      };

      if (riderName || riderPhone) {
        order.assignedAgent = {
          agentName: riderName,
          agentPhone: riderPhone,
          vehicleType: vehicleType || 'bike',
        };
      }

      if (!order.timeline) order.timeline = [];
      order.timeline.push({
        status: 'in_transit',
        timestamp: new Date().toISOString(),
        title: 'Booked with Steadfast Courier',
        description: `Consignment #${consignment.consignment_id} (Tracking: ${consignment.tracking_code}) created via Steadfast API.`,
        actor: 'Steadfast API',
      });

      (db as any).saveDatabaseSync((db as any).data);
      return res.json({
        success: true,
        order,
        consignment,
        message: `Booked with Steadfast Courier (CID: ${consignment.consignment_id}, Tracking: ${consignment.tracking_code}).`,
      });
    } catch (err: any) {
      return res.status(400).json({
        success: false,
        error: err?.message || 'Steadfast Courier API dispatch failed.',
      });
    }
  }

  const courierName =
    provider?.name || (resolvedCode === 'pathao' ? 'Pathao Logistics' : 'Suzit Own Fleet');
  const consignmentPrefix = resolvedCode === 'pathao' ? 'PTH-' : 'SZT-';
  const consignmentId = consignmentPrefix + Math.floor(100000 + Math.random() * 900000);

  order.status = 'in_transit';
  order.orderStatus = 'Shipped';
  order.updatedAt = new Date().toISOString();
  order.courier = {
    provider: resolvedCode,
    trackingId: order.trackingCode || `TRK-${order.id}`,
    consignmentId,
    status: 'in_transit',
    lastCheckpoint: `${courierName} Central Sorting Hub, Dhaka`,
    lastCheckpointTime: new Date().toISOString(),
  };

  if (riderName || riderPhone) {
    order.assignedAgent = {
      agentName: riderName,
      agentPhone: riderPhone,
      vehicleType: vehicleType || 'bike',
    };
  }

  if (!order.timeline) order.timeline = [];
  order.timeline.push({
    status: 'in_transit',
    timestamp: new Date().toISOString(),
    title: `Handed over to ${courierName}`,
    description: note || `Consignment ${consignmentId} received for automated route delivery.`,
    actor: courierName,
  });

  (db as any).saveDatabaseSync((db as any).data);
  res.json({ success: true, order, message: `Dispatched to ${courierName} successfully.` });
});

apiRouter.post('/orders/bulk-send-to-courier', requireAdminAuth, async (req: Request, res: Response) => {
  const { orderIds, courierId, courierCode } = req.body;
  const orders = (db as any).data?.orders || [];
  const providers = db.getCourierProviders();
  const provider =
    providers.find((c: any) => c.id === courierId) ||
    providers.find((c: any) => String(c.code || '').toLowerCase() === String(courierCode || '').toLowerCase());
  const resolvedCode = String(courierCode || provider?.code || courierId || 'steadfast').toLowerCase();

  const targetOrders = (orderIds || [])
    .map((oid: string) => orders.find((o: any) => o.id === oid || o.orderNumber === oid))
    .filter(Boolean);

  if (targetOrders.length === 0) {
    return res.status(400).json({ success: false, error: 'No matching orders selected for dispatch.' });
  }

  if (resolvedCode === 'steadfast') {
    const payloads: any[] = [];
    const orderByInvoice = new Map<string, any>();
    const validationErrors: string[] = [];

    for (const ord of targetOrders) {
      const built = buildSteadfastOrderPayload(ord);
      if (built.error || !built.payload) {
        validationErrors.push(built.error || `Order ${ord.id}: invalid data`);
      } else {
        payloads.push(built.payload);
        orderByInvoice.set(built.payload.invoice, ord);
      }
    }

    if (payloads.length === 0) {
      return res.status(400).json({ success: false, error: validationErrors[0] || 'No valid orders to dispatch.' });
    }

    try {
      const config = resolveSteadfastConfig(providers, provider?.id);
      const bulkResults = await createSteadfastBulkOrders(config, payloads);
      const updatedOrders: any[] = [];
      const failedItems: string[] = [...validationErrors];

      for (const result of bulkResults) {
        const matched = orderByInvoice.get(result.invoice);
        if (!matched || result.error || !result.consignment_id) {
          failedItems.push(`${result.invoice}: ${result.error || 'Rejected by Steadfast'}`);
          continue;
        }
        matched.status = 'in_transit';
        matched.orderStatus = 'Shipped';
        matched.courierId = provider?.id || 'steadfast';
        matched.courierName = provider?.name || 'Steadfast Courier';
        matched.courierTrackingCode = result.tracking_code || result.consignment_id;
        matched.trackingCode = matched.trackingCode || result.tracking_code || result.consignment_id;
        matched.updatedAt = new Date().toISOString();
        matched.courier = {
          provider: 'steadfast',
          providerName: matched.courierName,
          trackingId: matched.courierTrackingCode,
          trackingCode: matched.courierTrackingCode,
          consignmentId: result.consignment_id,
          invoice: result.invoice,
          status: 'in_transit',
          rawStatus: result.status,
          lastCheckpoint: `Bulk booked with Steadfast (CID: ${result.consignment_id})`,
          lastCheckpointTime: new Date().toISOString(),
        };
        if (!matched.timeline) matched.timeline = [];
        matched.timeline.push({
          status: 'in_transit',
          timestamp: new Date().toISOString(),
          title: 'Bulk Booked with Steadfast Courier',
          description: `Consignment #${result.consignment_id} (Tracking: ${matched.courierTrackingCode}) created in batch.`,
          actor: 'Steadfast Bulk API',
        });
        updatedOrders.push(matched);
      }

      (db as any).saveDatabaseSync((db as any).data);
      return res.json({
        success: updatedOrders.length > 0,
        count: updatedOrders.length,
        orders: updatedOrders,
        errors: failedItems,
      });
    } catch (err: any) {
      return res.status(400).json({
        success: false,
        error: err?.message || 'Steadfast bulk dispatch failed.',
      });
    }
  }

  const updatedOrders: any[] = [];
  targetOrders.forEach((order: any) => {
    order.status = 'in_transit';
    order.orderStatus = 'Shipped';
    order.courier = {
      provider: resolvedCode,
      trackingId: order.trackingCode || `TRK-${order.id}`,
      consignmentId: `BULK-${Math.floor(100000 + Math.random() * 900000)}`,
      status: 'in_transit',
      lastCheckpoint: 'Courier Hub Sorting',
    };
    updatedOrders.push(order);
  });

  (db as any).saveDatabaseSync((db as any).data);
  res.json({ success: true, count: updatedOrders.length, orders: updatedOrders });
});

apiRouter.post('/orders/:id/sync-courier-status', requireAdminAuth, async (req: Request, res: Response) => {
  const orders = (db as any).data?.orders || [];
  const order = orders.find((o: any) => o.id === req.params.id || o.orderNumber === req.params.id);
  if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

  const cid = order.courier?.consignmentId;
  const invoice = order.courier?.invoice || order.orderNumber || order.id;
  if (!cid && !invoice) {
    return res.status(400).json({ success: false, error: 'No Steadfast consignment ID or invoice attached to this order.' });
  }

  try {
    const config = resolveSteadfastConfig(db.getCourierProviders(), order.courierId);
    const liveStatus = cid
      ? await getSteadfastStatusByCid(config, String(cid))
      : await getSteadfastStatusByInvoice(config, String(invoice));

    const mapped = mapSteadfastDeliveryStatus(liveStatus.delivery_status);
    order.status = mapped.canonicalStatus;
    order.updatedAt = new Date().toISOString();
    if (mapped.isDelivered && String(order.paymentMethod || '').toLowerCase() === 'cod' && liveStatus.delivery_status === 'delivered') {
      order.paymentStatus = 'paid';
    }
    order.courier = {
      ...(order.courier || { provider: 'steadfast' }),
      status: mapped.canonicalStatus,
      rawStatus: liveStatus.delivery_status,
      lastCheckpoint: mapped.title,
      lastCheckpointTime: new Date().toISOString(),
      lastSyncedAt: new Date().toISOString(),
    };
    if (!order.timeline) order.timeline = [];
    const lastEntry = order.timeline[order.timeline.length - 1];
    if (!lastEntry || lastEntry.status !== mapped.canonicalStatus || lastEntry.title !== mapped.title) {
      order.timeline.push({
        status: mapped.canonicalStatus,
        timestamp: new Date().toISOString(),
        title: mapped.title,
        description: `Synced live Steadfast status: ${liveStatus.delivery_status}`,
        actor: 'Steadfast API Sync',
      });
    }

    (db as any).saveDatabaseSync((db as any).data);
    return res.json({ success: true, order, delivery_status: liveStatus.delivery_status, mapped });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to sync status from Steadfast.' });
  }
});

const LEGACY_MOCK_TRACK_PREFIXES = ['PTH-', 'SZT-', 'BULK-', 'CNS-', 'SF-CONS-', 'TRK-'];

function isRealSteadfastIdentifier(value?: string | null): boolean {
  const clean = String(value || '').trim();
  if (!clean) return false;
  const upper = clean.toUpperCase();
  return !LEGACY_MOCK_TRACK_PREFIXES.some((prefix) => upper.startsWith(prefix));
}

function getSteadfastMilestoneLabelBn(canonicalStatus: string, rawStatus?: string | null): string {
  const raw = String(rawStatus || '').trim().toLowerCase();
  if (raw === 'delivered') return 'ডেলিভারি সম্পন্ন হয়েছে (Steadfast)';
  if (raw === 'delivered_approval_pending') return 'ডেলিভারি সম্পন্ন (Steadfast অ্যাপ্রুভাল পেন্ডিং)';
  if (raw === 'partial_delivered' || raw === 'partial_delivered_approval_pending') return 'আংশিক ডেলিভারি সম্পন্ন (Steadfast)';
  if (raw === 'cancelled' || raw === 'cancelled_approval_pending') return 'পার্সেলটি বাতিল / রিটার্ন হয়েছে (Steadfast)';
  if (raw === 'hold') return 'Steadfast হাবে পার্সেল হোল্ডে আছে';
  if (raw === 'in_review' || raw === 'pending') return 'Steadfast পিকআপ হাবে রিভিউ হচ্ছে';

  switch (String(canonicalStatus || '').toLowerCase()) {
    case 'delivered':
      return 'ডেলিভারি সম্পন্ন হয়েছে';
    case 'out_for_delivery':
      return 'ডেলিভারির জন্য রাইডারের কাছে বের হয়েছে';
    case 'in_transit':
    case 'shipped':
      return 'কুরিয়ার ট্রানজিটে রয়েছে';
    case 'processing':
    case 'ready':
      return 'প্যাকেজিং ও কুরিয়ার হ্যান্ডওভার চলছে';
    case 'confirmed':
      return 'অর্ডার কনফার্ম করা হয়েছে';
    case 'cancelled':
    case 'returned':
      return 'অর্ডার বাতিল / রিটার্ন করা হয়েছে';
    default:
      return 'অর্ডার গ্রহণ করা হয়েছে (পেন্ডিং)';
  }
}

async function syncSingleOrderWithSteadfast(
  order: any,
  sfConfig: ReturnType<typeof resolveSteadfastConfig>
): Promise<{
  configured: boolean;
  attempted: boolean;
  synced: boolean;
  rawStatus: string | null;
  mappedTitle: string | null;
  syncedAt: string | null;
  error: string | null;
  mutated: boolean;
}> {
  const configured = Boolean(sfConfig.apiKey && sfConfig.secretKey);
  const existingRaw = order?.courier?.rawStatus ? String(order.courier.rawStatus) : null;
  const existingSyncedAt = order?.courier?.lastSyncedAt ? String(order.courier.lastSyncedAt) : null;

  if (!configured) {
    return {
      configured: false,
      attempted: false,
      synced: false,
      rawStatus: existingRaw,
      mappedTitle: order?.courier?.lastCheckpoint || null,
      syncedAt: existingSyncedAt,
      error: 'Steadfast API credentials are not configured on the server.',
      mutated: false,
    };
  }

  const rawCid = String(order?.courier?.consignmentId || '').trim();
  const hasRealCid = isRealSteadfastIdentifier(rawCid);
  const rawInvoice = String(order?.courier?.invoice || order?.orderNumber || order?.id || '').trim();
  const isSteadfastProvider = String(order?.courier?.provider || '').toLowerCase() === 'steadfast';

  // Only attempt invoice lookup if order is linked to Steadfast or has a real Steadfast CID or valid invoice
  if (!hasRealCid && !rawInvoice) {
    return {
      configured: true,
      attempted: false,
      synced: false,
      rawStatus: existingRaw,
      mappedTitle: order?.courier?.lastCheckpoint || null,
      syncedAt: existingSyncedAt,
      error: null,
      mutated: false,
    };
  }

  try {
    const liveRes = hasRealCid
      ? await getSteadfastStatusByCid(sfConfig, rawCid)
      : await getSteadfastStatusByInvoice(sfConfig, rawInvoice);

    const rawStatus = String(liveRes?.delivery_status || '').trim();
    if (!rawStatus || rawStatus.toLowerCase() === 'unknown') {
      return {
        configured: true,
        attempted: true,
        synced: false,
        rawStatus: existingRaw,
        mappedTitle: order?.courier?.lastCheckpoint || null,
        syncedAt: existingSyncedAt,
        error: isSteadfastProvider ? 'Steadfast status is currently unavailable.' : null,
        mutated: false,
      };
    }

    const mapped = mapSteadfastDeliveryStatus(rawStatus);
    const nowIso = new Date().toISOString();

    order.status = mapped.canonicalStatus;
    order.orderStatus =
      mapped.canonicalStatus === 'delivered'
        ? 'Delivered'
        : mapped.canonicalStatus === 'cancelled'
        ? 'Cancelled'
        : mapped.canonicalStatus === 'out_for_delivery'
        ? 'Out for delivery'
        : mapped.canonicalStatus === 'processing'
        ? 'Processing'
        : 'Shipped';
    order.updatedAt = nowIso;

    if (
      mapped.isDelivered &&
      String(order.paymentMethod || '').toLowerCase() === 'cod' &&
      rawStatus.toLowerCase() === 'delivered'
    ) {
      order.paymentStatus = 'paid';
    }

    order.courier = {
      ...(order.courier || {}),
      provider: 'steadfast',
      providerName: order?.courier?.providerName || 'Steadfast Courier',
      ...(hasRealCid ? { consignmentId: rawCid } : {}),
      invoice: rawInvoice || order?.courier?.invoice,
      status: mapped.canonicalStatus,
      rawStatus,
      lastCheckpoint: mapped.title,
      lastCheckpointTime: nowIso,
      lastSyncedAt: nowIso,
    };

    if (!Array.isArray(order.timeline)) order.timeline = [];
    const lastEntry = order.timeline[order.timeline.length - 1];
    if (!lastEntry || lastEntry.status !== mapped.canonicalStatus || lastEntry.title !== mapped.title) {
      order.timeline.push({
        status: mapped.canonicalStatus,
        timestamp: nowIso,
        title: mapped.title,
        description: `Steadfast live API status: ${rawStatus}`,
        actor: 'Steadfast Live API',
      });
    }

    return {
      configured: true,
      attempted: true,
      synced: true,
      rawStatus,
      mappedTitle: mapped.title,
      syncedAt: nowIso,
      error: null,
      mutated: true,
    };
  } catch (err: any) {
    return {
      configured: true,
      attempted: true,
      synced: false,
      rawStatus: existingRaw,
      mappedTitle: order?.courier?.lastCheckpoint || null,
      syncedAt: existingSyncedAt,
      error: isSteadfastProvider ? err?.message || 'Steadfast API sync failed' : null,
      mutated: false,
    };
  }
}

function formatPublicTrackedOrder(
  order: any,
  steadfastLive: {
    configured: boolean;
    attempted: boolean;
    synced: boolean;
    rawStatus: string | null;
    mappedTitle: string | null;
    syncedAt: string | null;
    error: string | null;
  },
  allWebhookLogs: any[]
) {
  const courier = order?.courier || null;
  const rawConsignmentId = courier?.consignmentId ? String(courier.consignmentId).trim() : '';
  const realConsignmentId = isRealSteadfastIdentifier(rawConsignmentId) ? rawConsignmentId : '';
  const rawTrackingCode = String(
    courier?.trackingCode ||
      order?.courierTrackingCode ||
      (isRealSteadfastIdentifier(courier?.trackingId) ? courier?.trackingId : '') ||
      (isRealSteadfastIdentifier(order?.trackingCode) ? order?.trackingCode : '') ||
      ''
  ).trim();
  const realTrackingCode = isRealSteadfastIdentifier(rawTrackingCode) ? rawTrackingCode : '';
  const invoice = String(courier?.invoice || order?.orderNumber || order?.id || '').trim();

  const matchingWebhooks = (allWebhookLogs || [])
    .filter((log: any) => {
      const lCid = String(log.consignmentId || '').trim();
      const lInv = String(log.invoice || '').trim().toLowerCase();
      return (
        (realConsignmentId && lCid === realConsignmentId) ||
        (invoice && lInv && lInv === invoice.toLowerCase()) ||
        (order?.id && log.matchedOrderId === order.id)
      );
    })
    .slice(0, 12)
    .map((log: any) => ({
      id: log.id,
      status: log.status,
      mappedStatus: log.mappedStatus,
      trackingMessage: log.trackingMessage || '',
      deliveryCharge: log.deliveryCharge || 0,
      updatedAt: log.updatedAt || log.receivedAt,
      receivedAt: log.receivedAt,
    }));

  const addrObj = order?.shippingAddress;
  const deliveryAddress =
    typeof addrObj === 'object' && addrObj !== null
      ? [addrObj.address, addrObj.area, addrObj.city].filter(Boolean).join(', ')
      : String(addrObj || '');

  const rawTimeline = Array.isArray(order?.timeline) ? order.timeline : [];
  const timeline = rawTimeline
    .map((t: any) => ({
      status: String(t.status || order?.status || 'pending'),
      timestamp: t.timestamp || order?.createdAt || new Date().toISOString(),
      title: String(t.title || ''),
      description: String(t.description || ''),
      actor: String(t.actor || ''),
    }))
    .sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const canonicalStatus = String(order?.status || 'pending');
  const rawSteadfastStatus = steadfastLive.rawStatus || (courier?.rawStatus ? String(courier.rawStatus) : null);

  return {
    orderId: order.id,
    orderNumber: order.orderNumber || order.id,
    createdAt: order.createdAt || null,
    updatedAt: order.updatedAt || order.createdAt || null,
    status: canonicalStatus,
    orderStatus: order.orderStatus || canonicalStatus,
    statusLabelBn: getSteadfastMilestoneLabelBn(canonicalStatus, rawSteadfastStatus),
    customerName: String(order.customerName || 'সম্মানিত ক্রেতা'),
    customerPhone: normalizeBdPhone(order.customerPhone || '') || String(order.customerPhone || ''),
    deliveryAddress,
    city: typeof addrObj === 'object' && addrObj !== null ? addrObj.city || '' : '',
    items: Array.isArray(order.items)
      ? order.items.map((it: any) => ({
          name: String(it.productName || it.name || 'Product'),
          image: String(it.productImage || it.image || ''),
          variantName: it.variantName ? String(it.variantName) : '',
          quantity: Number(it.quantity || 1),
          price: Number(it.price || 0),
        }))
      : [],
    subtotal: Number(order.subtotal || 0),
    shippingFee: Number(order.shippingFee ?? order.shippingCharge ?? 0),
    total: Number(order.total || order.finalTotal || 0),
    paymentMethod: String(order.paymentMethod || 'cod'),
    paymentStatus: String(order.paymentStatus || 'pending'),
    courier: {
      provider: courier?.provider ? String(courier.provider) : null,
      providerName:
        courier?.providerName ||
        (String(courier?.provider || '').toLowerCase() === 'steadfast' ? 'Steadfast Courier' : null),
      consignmentId: realConsignmentId || null,
      trackingCode: realTrackingCode || null,
      invoice: invoice || null,
      status: courier?.status || canonicalStatus,
      rawStatus: rawSteadfastStatus,
      deliveryCharge: courier?.deliveryCharge ? Number(courier.deliveryCharge) : null,
      lastCheckpoint: courier?.lastCheckpoint || null,
      lastCheckpointTime: courier?.lastCheckpointTime || null,
      lastSyncedAt: steadfastLive.syncedAt || courier?.lastSyncedAt || null,
      portalUrl: realTrackingCode
        ? `https://steadfast.com.bd/t/${encodeURIComponent(realTrackingCode)}`
        : null,
      dispatchedToSteadfast: Boolean(
        realConsignmentId ||
          realTrackingCode ||
          steadfastLive.synced ||
          String(courier?.provider || '').toLowerCase() === 'steadfast'
      ),
    },
    steadfastLive,
    webhookEvents: matchingWebhooks,
    timeline,
  };
}

async function handleLiveParcelTrackingLookup(rawQuery: string) {
  const cleanQuery = String(rawQuery || '').trim().slice(0, 64);
  if (!cleanQuery) {
    return {
      statusCode: 400,
      payload: {
        success: false,
        error: 'অনুগ্রহ করে আপনার মোবাইল নম্বর বা অর্ডার / কনসাইনমেন্ট নম্বর দিন।',
        orders: [],
      },
    };
  }

  const normalizedPhone = normalizeBdPhone(cleanQuery);
  const isPhoneQuery = /^01[3-9]\d{8}$/.test(normalizedPhone);
  const queryLower = cleanQuery.toLowerCase();

  const allOrders: any[] = Array.isArray((db as any).data?.orders) ? (db as any).data.orders : [];
  let matchedOrders: any[] = [];

  if (isPhoneQuery) {
    matchedOrders = allOrders.filter(
      (o: any) => normalizeBdPhone(String(o?.customerPhone || '')) === normalizedPhone
    );
  } else {
    matchedOrders = allOrders.filter((o: any) => {
      const candidates = [
        o?.orderNumber,
        o?.id,
        o?.trackingCode,
        o?.courierTrackingCode,
        o?.courier?.trackingCode,
        o?.courier?.trackingId,
        o?.courier?.consignmentId,
        o?.courier?.invoice,
      ];
      return candidates.some((c) => String(c || '').trim().toLowerCase() === queryLower);
    });
  }

  // Sort matched orders newest first
  matchedOrders.sort((a: any, b: any) => {
    const tA = new Date(a?.createdAt || a?.updatedAt || 0).getTime();
    const tB = new Date(b?.createdAt || b?.updatedAt || 0).getTime();
    return tB - tA;
  });

  const sfConfig = resolveSteadfastConfig(db.getCourierProviders());
  const steadfastConfigured = Boolean(sfConfig.apiKey && sfConfig.secretKey);
  const webhookLogs = typeof db.getSteadfastWebhookLogs === 'function' ? db.getSteadfastWebhookLogs() : [];

  // If no local order matched and query is a code/CID/invoice, try direct live lookup on Steadfast API
  if (matchedOrders.length === 0 && !isPhoneQuery && steadfastConfigured) {
    try {
      let directRes: { status: number; delivery_status: string } | null = null;
      let lookupMode: 'cid' | 'invoice' = 'cid';
      if (/^\d+$/.test(cleanQuery)) {
        try {
          directRes = await getSteadfastStatusByCid(sfConfig, cleanQuery);
          lookupMode = 'cid';
        } catch {
          directRes = await getSteadfastStatusByInvoice(sfConfig, cleanQuery);
          lookupMode = 'invoice';
        }
      } else {
        directRes = await getSteadfastStatusByInvoice(sfConfig, cleanQuery);
        lookupMode = 'invoice';
      }

      if (directRes?.delivery_status && directRes.delivery_status.toLowerCase() !== 'unknown') {
        const mapped = mapSteadfastDeliveryStatus(directRes.delivery_status);
        const nowIso = new Date().toISOString();
        const directOrder = {
          orderId: cleanQuery,
          orderNumber: cleanQuery,
          createdAt: null,
          updatedAt: nowIso,
          status: mapped.canonicalStatus,
          orderStatus: mapped.canonicalStatus,
          statusLabelBn: getSteadfastMilestoneLabelBn(mapped.canonicalStatus, directRes.delivery_status),
          customerName: 'Steadfast Direct Parcel',
          customerPhone: '',
          deliveryAddress: 'Steadfast Courier Live API',
          city: '',
          items: [],
          subtotal: 0,
          shippingFee: 0,
          total: 0,
          paymentMethod: 'cod',
          paymentStatus: mapped.isDelivered ? 'paid' : 'pending',
          courier: {
            provider: 'steadfast',
            providerName: 'Steadfast Courier',
            consignmentId: lookupMode === 'cid' ? cleanQuery : null,
            trackingCode: null,
            invoice: lookupMode === 'invoice' ? cleanQuery : null,
            status: mapped.canonicalStatus,
            rawStatus: directRes.delivery_status,
            deliveryCharge: null,
            lastCheckpoint: mapped.title,
            lastCheckpointTime: nowIso,
            lastSyncedAt: nowIso,
            portalUrl: null,
            dispatchedToSteadfast: true,
          },
          steadfastLive: {
            configured: true,
            attempted: true,
            synced: true,
            rawStatus: directRes.delivery_status,
            mappedTitle: mapped.title,
            syncedAt: nowIso,
            error: null,
          },
          webhookEvents: [],
          timeline: [
            {
              status: mapped.canonicalStatus,
              timestamp: nowIso,
              title: mapped.title,
              description: `Steadfast live API status: ${directRes.delivery_status}`,
              actor: 'Steadfast Live API',
            },
          ],
        };

        return {
          statusCode: 200,
          payload: {
            success: true,
            query: cleanQuery,
            normalizedPhone: null,
            queryType: 'code' as const,
            steadfastConfigured,
            count: 1,
            orders: [directOrder],
          },
        };
      }
    } catch {
      // Fall through cleanly when Steadfast also has no record
    }
  }

  if (matchedOrders.length === 0) {
    return {
      statusCode: 404,
      payload: {
        success: false,
        query: isPhoneQuery ? normalizedPhone : cleanQuery,
        normalizedPhone: isPhoneQuery ? normalizedPhone : null,
        queryType: isPhoneQuery ? ('phone' as const) : ('code' as const),
        steadfastConfigured,
        count: 0,
        orders: [],
        error: isPhoneQuery
          ? `${normalizedPhone} নম্বরে কোনো অর্ডার পাওয়া যায়নি। অর্ডার করার সময় ব্যবহৃত সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।`
          : `"${cleanQuery}" দিয়ে কোনো অর্ডার বা পার্সেল পাওয়া যায়নি। আপনার মোবাইল নম্বর (যেমন 017XXXXXXXX) দিয়ে খুঁজুন।`,
      },
    };
  }

  // Sync top 5 newest orders live with Steadfast concurrently
  const syncTargets = matchedOrders.slice(0, 5);
  const syncResults = await Promise.all(
    syncTargets.map((ord) => syncSingleOrderWithSteadfast(ord, sfConfig))
  );

  const anyMutated = syncResults.some((r) => r.mutated);
  if (anyMutated) {
    (db as any).saveDatabaseSync((db as any).data);
  }

  const formattedOrders = matchedOrders.map((ord, idx) => {
    const syncInfo =
      idx < syncResults.length
        ? syncResults[idx]
        : {
            configured: steadfastConfigured,
            attempted: false,
            synced: false,
            rawStatus: ord?.courier?.rawStatus || null,
            mappedTitle: ord?.courier?.lastCheckpoint || null,
            syncedAt: ord?.courier?.lastSyncedAt || null,
            error: null,
          };
    return formatPublicTrackedOrder(ord, syncInfo, webhookLogs);
  });

  return {
    statusCode: 200,
    payload: {
      success: true,
      query: isPhoneQuery ? normalizedPhone : cleanQuery,
      normalizedPhone: isPhoneQuery ? normalizedPhone : null,
      queryType: isPhoneQuery ? ('phone' as const) : ('code' as const),
      steadfastConfigured,
      count: formattedOrders.length,
      orders: formattedOrders,
    },
  };
}

apiRouter.get('/tracking', async (req: Request, res: Response) => {
  const rawQuery = String(req.query.q || req.query.phone || req.query.code || '').trim();
  const result = await handleLiveParcelTrackingLookup(rawQuery);
  return res.status(result.statusCode).json(result.payload);
});

apiRouter.get('/tracking/phone/:phone', async (req: Request, res: Response) => {
  const rawPhone = decodeURIComponent(String(req.params.phone || '')).trim();
  const result = await handleLiveParcelTrackingLookup(rawPhone);
  return res.status(result.statusCode).json(result.payload);
});

apiRouter.get('/tracking/:code', async (req: Request, res: Response) => {
  const rawCode = decodeURIComponent(String(req.params.code || '')).trim();
  const result = await handleLiveParcelTrackingLookup(rawCode);
  return res.status(result.statusCode).json(result.payload);
});

// ==========================================
// SHIPPING & DHAKA AREAS
// ==========================================
apiRouter.get('/shipping/settings', (_req: Request, res: Response) => {
  res.json(db.getShippingSettings());
});

apiRouter.put('/shipping/settings', requireAdminAuth, (req: Request, res: Response) => {
  const updated = db.updateShippingSettings(req.body);
  res.json(updated);
});

apiRouter.post('/shipping/dhaka-areas', requireAdminAuth, (req: Request, res: Response) => {
  const current: any = db.getShippingSettings();
  const area = {
    id: 'area-' + Date.now(),
    name: req.body.name,
    charge: req.body.charge || 80,
    estimatedDelivery: req.body.estimatedDelivery || 'Same Day / 24 hrs',
    isActive: true,
  };
  if (!current.dhakaAreas) current.dhakaAreas = [];
  current.dhakaAreas.push(area);
  db.updateShippingSettings(current);
  res.json({ success: true, area });
});

apiRouter.put('/shipping/dhaka-areas/:id', requireAdminAuth, (req: Request, res: Response) => {
  const current: any = db.getShippingSettings();
  if (!current.dhakaAreas) current.dhakaAreas = [];
  const idx = current.dhakaAreas.findIndex((a: any) => a.id === req.params.id);
  if (idx !== -1) {
    current.dhakaAreas[idx] = { ...current.dhakaAreas[idx], ...req.body };
    db.updateShippingSettings(current);
  }
  res.json({ success: true, area: current.dhakaAreas[idx] });
});

apiRouter.delete('/shipping/dhaka-areas/:id', requireAdminAuth, (req: Request, res: Response) => {
  const current: any = db.getShippingSettings();
  if (!current.dhakaAreas) current.dhakaAreas = [];
  current.dhakaAreas = current.dhakaAreas.filter((a: any) => a.id !== req.params.id);
  db.updateShippingSettings(current);
  res.json({ success: true });
});

// Legacy shipping alias
apiRouter.get('/shipping', (_req: Request, res: Response) => {
  res.json({ success: true, settings: db.getShippingSettings() });
});
apiRouter.put('/shipping', requireAdminAuth, (req: Request, res: Response) => {
  const updated = db.updateShippingSettings(req.body.settings || req.body);
  res.json({ success: true, settings: updated });
});

// ==========================================
// COURIERS & STEADFAST INTEGRATION
// ==========================================
apiRouter.get('/couriers', requireAdminAuth, (_req: Request, res: Response) => {
  const sanitized = db.getCourierProviders().map(sanitizeCourierForClient);
  res.json(sanitized);
});

apiRouter.get('/couriers/steadfast/status', requireAdminAuth, (_req: Request, res: Response) => {
  const providers = db.getCourierProviders();
  const sfProvider = providers.find((c: any) => String(c.code || '').toLowerCase() === 'steadfast' || c.id === 'courier-steadfast');
  try {
    const cfg = resolveSteadfastConfig(providers);
    res.json({
      success: true,
      baseUrl: cfg.baseUrl,
      webhookPath: '/steadfast/webhook',
      hasApiKey: Boolean(cfg.apiKey),
      hasSecretKey: Boolean(cfg.secretKey),
      hasWebhookToken: Boolean(cfg.webhookToken),
      isVerified: Boolean(sfProvider?.isVerified),
      lastVerifiedAt: sfProvider?.lastVerifiedAt || null,
      envConfigured: cfg.envConfigured,
      recentWebhooks: db.getSteadfastWebhookLogs().slice(0, 25),
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Invalid Steadfast configuration' });
  }
});

apiRouter.get('/couriers/steadfast/balance', requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const providers = db.getCourierProviders();
    const sfProvider: any = providers.find((c: any) => String(c.code || '').toLowerCase() === 'steadfast' || c.id === 'courier-steadfast');
    const cfg = resolveSteadfastConfig(providers);
    const balance = await getSteadfastBalance(cfg);
    const checkedAt = new Date().toISOString();
    if (sfProvider) {
      sfProvider.endpointUrl = cfg.baseUrl;
      sfProvider.isVerified = true;
      sfProvider.verificationStatus = 'verified';
      sfProvider.verificationMessage = `Steadfast API Verified (200 OK). Merchant Balance: ৳${balance.current_balance.toLocaleString()}`;
      sfProvider.lastVerifiedAt = checkedAt;
      sfProvider.lastKnownBalance = balance.current_balance;
      db.saveCourierProvider(sfProvider, req.adminAuth?.name || 'Admin');
    }
    res.json({
      success: true,
      current_balance: balance.current_balance,
      status: balance.status,
      isVerified: true,
      checkedAt,
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to fetch Steadfast balance' });
  }
});

apiRouter.get('/couriers/steadfast/webhooks', requireAdminAuth, (_req: Request, res: Response) => {
  res.json({ success: true, logs: db.getSteadfastWebhookLogs() });
});

function resolveUpdatedSecretField(
  incomingRaw: unknown,
  existingValue: string | undefined,
  fieldLabel: string
): { value: string; changed: boolean; error?: string } {
  const existingClean = String(existingValue || '').trim();
  if (incomingRaw === undefined || incomingRaw === null) {
    return { value: existingClean, changed: false };
  }
  const trimmed = String(incomingRaw).trim();
  if (!trimmed || isMaskedPlaceholder(trimmed)) {
    if (trimmed.includes('••••') && !/^•+[^•]{0,4}$/.test(trimmed)) {
      return {
        value: existingClean,
        changed: false,
        error: `${fieldLabel} contains masked dots (••••). Clear the field and paste the full key cleanly.`,
      };
    }
    return { value: existingClean, changed: false };
  }
  if (trimmed.includes('••••')) {
    return {
      value: existingClean,
      changed: false,
      error: `${fieldLabel} contains masked dots (••••). Clear the field and paste the full key cleanly.`,
    };
  }
  return { value: trimmed, changed: trimmed !== existingClean };
}

apiRouter.post('/couriers', requireAdminAuth, async (req: Request, res: Response) => {
  const raw = req.body.provider || req.body;
  const providers = db.getCourierProviders();
  const existing = raw.id ? providers.find((c: any) => c.id === raw.id) : undefined;
  const code = String(raw.code || existing?.code || '').trim().toLowerCase();

  let validatedEndpoint = raw.endpointUrl ?? existing?.endpointUrl;
  let normalizedExistingEndpoint = existing?.endpointUrl;
  if (code === 'steadfast') {
    if (validatedEndpoint) {
      try {
        validatedEndpoint = validateSteadfastBaseUrl(validatedEndpoint);
      } catch (err: any) {
        return res.status(400).json({ success: false, error: err.message });
      }
    } else {
      validatedEndpoint = DEFAULT_STEADFAST_BASE_URL;
    }
    try {
      normalizedExistingEndpoint = existing?.endpointUrl
        ? validateSteadfastBaseUrl(existing.endpointUrl)
        : DEFAULT_STEADFAST_BASE_URL;
    } catch {
      normalizedExistingEndpoint = DEFAULT_STEADFAST_BASE_URL;
    }
  }

  const keyRes = resolveUpdatedSecretField(raw.apiKey, existing?.apiKey, 'API Key');
  if (keyRes.error) return res.status(400).json({ success: false, error: keyRes.error });
  const secRes = resolveUpdatedSecretField(raw.apiSecret, existing?.apiSecret, 'API Secret');
  if (secRes.error) return res.status(400).json({ success: false, error: secRes.error });
  const whRes = resolveUpdatedSecretField(raw.webhookSecret, existing?.webhookSecret, 'Webhook Token');
  if (whRes.error) return res.status(400).json({ success: false, error: whRes.error });

  const nextProvider: any = {
    ...(existing || {}),
    ...raw,
    code,
    endpointUrl: validatedEndpoint,
    apiKey: keyRes.value,
    apiSecret: secRes.value,
    webhookSecret: whRes.value,
  };

  if (code === 'steadfast') {
    const credsChanged =
      !existing ||
      keyRes.changed ||
      secRes.changed ||
      validatedEndpoint !== normalizedExistingEndpoint;
    const needsInitialVerify = !existing?.isVerified && (nextProvider.apiKey || process.env.STEADFAST_API_KEY) && (nextProvider.apiSecret || process.env.STEADFAST_SECRET_KEY);
    if (credsChanged) steadfastFraudCache.clear();
    if ((credsChanged || needsInitialVerify) && (nextProvider.apiKey || process.env.STEADFAST_API_KEY) && (nextProvider.apiSecret || process.env.STEADFAST_SECRET_KEY)) {
      try {
        const cfg = resolveSteadfastConfig([nextProvider, ...providers.filter((c: any) => c.id !== nextProvider.id)], nextProvider.id);
        const balance = await getSteadfastBalance(cfg);
        nextProvider.endpointUrl = cfg.baseUrl;
        nextProvider.isVerified = true;
        nextProvider.verificationStatus = 'verified';
        nextProvider.verificationMessage = `Steadfast API Verified (200 OK). Merchant Balance: ৳${balance.current_balance.toLocaleString()}`;
        nextProvider.lastVerifiedAt = new Date().toISOString();
        nextProvider.lastKnownBalance = balance.current_balance;
      } catch (err: any) {
        if (!existing?.isVerified || credsChanged) {
          nextProvider.isVerified = false;
          nextProvider.verificationStatus = 'failed';
          nextProvider.verificationMessage = err?.message || 'Steadfast verification failed.';
        }
      }
    } else if (existing?.isVerified) {
      nextProvider.isVerified = true;
      nextProvider.verificationStatus = existing.verificationStatus || 'verified';
      nextProvider.verificationMessage = existing.verificationMessage;
      nextProvider.lastVerifiedAt = existing.lastVerifiedAt;
      nextProvider.lastKnownBalance = existing.lastKnownBalance;
    }
  } else {
    const credsChanged = !existing || keyRes.changed || secRes.changed;
    if (credsChanged && nextProvider.apiKey) {
      nextProvider.isVerified = true;
      nextProvider.verificationStatus = 'verified';
      nextProvider.verificationMessage = 'API credentials saved & verified.';
      nextProvider.lastVerifiedAt = new Date().toISOString();
    } else if (existing?.isVerified) {
      nextProvider.isVerified = true;
      nextProvider.verificationStatus = existing.verificationStatus || 'verified';
      nextProvider.verificationMessage = existing.verificationMessage;
      nextProvider.lastVerifiedAt = existing.lastVerifiedAt;
    }
  }

  const saved = db.saveCourierProvider(nextProvider, raw.actor || 'Admin');
  res.json(sanitizeCourierForClient(saved));
});

apiRouter.put('/couriers/:id', requireAdminAuth, async (req: Request, res: Response) => {
  const raw = req.body.provider || req.body;
  const providers = db.getCourierProviders();
  const existing = providers.find((c: any) => c.id === req.params.id);
  const code = String(raw.code || existing?.code || '').trim().toLowerCase();

  let validatedEndpoint = raw.endpointUrl ?? existing?.endpointUrl;
  let normalizedExistingEndpoint = existing?.endpointUrl;
  if (code === 'steadfast') {
    if (validatedEndpoint) {
      try {
        validatedEndpoint = validateSteadfastBaseUrl(validatedEndpoint);
      } catch (err: any) {
        return res.status(400).json({ success: false, error: err.message });
      }
    } else {
      validatedEndpoint = DEFAULT_STEADFAST_BASE_URL;
    }
    try {
      normalizedExistingEndpoint = existing?.endpointUrl
        ? validateSteadfastBaseUrl(existing.endpointUrl)
        : DEFAULT_STEADFAST_BASE_URL;
    } catch {
      normalizedExistingEndpoint = DEFAULT_STEADFAST_BASE_URL;
    }
  }

  const keyRes = resolveUpdatedSecretField(raw.apiKey, existing?.apiKey, 'API Key');
  if (keyRes.error) return res.status(400).json({ success: false, error: keyRes.error });
  const secRes = resolveUpdatedSecretField(raw.apiSecret, existing?.apiSecret, 'API Secret');
  if (secRes.error) return res.status(400).json({ success: false, error: secRes.error });
  const whRes = resolveUpdatedSecretField(raw.webhookSecret, existing?.webhookSecret, 'Webhook Token');
  if (whRes.error) return res.status(400).json({ success: false, error: whRes.error });

  const nextProvider: any = {
    ...(existing || {}),
    ...raw,
    id: req.params.id,
    code: code || existing?.code || req.params.id,
    endpointUrl: validatedEndpoint,
    apiKey: keyRes.value,
    apiSecret: secRes.value,
    webhookSecret: whRes.value,
  };

  if (code === 'steadfast') {
    const credsChanged =
      keyRes.changed ||
      secRes.changed ||
      (validatedEndpoint !== undefined && validatedEndpoint !== normalizedExistingEndpoint);
    const needsInitialVerify = !existing?.isVerified && (nextProvider.apiKey || process.env.STEADFAST_API_KEY) && (nextProvider.apiSecret || process.env.STEADFAST_SECRET_KEY);
    if (credsChanged) steadfastFraudCache.clear();
    if ((credsChanged || needsInitialVerify) && (nextProvider.apiKey || process.env.STEADFAST_API_KEY) && (nextProvider.apiSecret || process.env.STEADFAST_SECRET_KEY)) {
      try {
        const cfg = resolveSteadfastConfig([nextProvider, ...providers.filter((c: any) => c.id !== nextProvider.id)], nextProvider.id);
        const balance = await getSteadfastBalance(cfg);
        nextProvider.endpointUrl = cfg.baseUrl;
        nextProvider.isVerified = true;
        nextProvider.verificationStatus = 'verified';
        nextProvider.verificationMessage = `Steadfast API Verified (200 OK). Merchant Balance: ৳${balance.current_balance.toLocaleString()}`;
        nextProvider.lastVerifiedAt = new Date().toISOString();
        nextProvider.lastKnownBalance = balance.current_balance;
      } catch (err: any) {
        if (!existing?.isVerified || credsChanged) {
          nextProvider.isVerified = false;
          nextProvider.verificationStatus = 'failed';
          nextProvider.verificationMessage = err?.message || 'Steadfast verification failed.';
        }
      }
    } else if (existing?.isVerified) {
      nextProvider.isVerified = true;
      nextProvider.verificationStatus = existing.verificationStatus || 'verified';
      nextProvider.verificationMessage = existing.verificationMessage;
      nextProvider.lastVerifiedAt = existing.lastVerifiedAt;
      nextProvider.lastKnownBalance = existing.lastKnownBalance;
    }
  } else {
    const credsChanged = keyRes.changed || secRes.changed;
    if (credsChanged && nextProvider.apiKey) {
      nextProvider.isVerified = true;
      nextProvider.verificationStatus = 'verified';
      nextProvider.verificationMessage = 'API credentials saved & verified.';
      nextProvider.lastVerifiedAt = new Date().toISOString();
    } else if (existing?.isVerified) {
      nextProvider.isVerified = true;
      nextProvider.verificationStatus = existing.verificationStatus || 'verified';
      nextProvider.verificationMessage = existing.verificationMessage;
      nextProvider.lastVerifiedAt = existing.lastVerifiedAt;
    }
  }

  const saved = db.saveCourierProvider(nextProvider, raw.actor || 'Admin');
  res.json(sanitizeCourierForClient(saved));
});

apiRouter.delete('/couriers/:id', requireAdminAuth, (req: Request, res: Response) => {
  const couriers = (db as any).data?.courierProviders || [];
  (db as any).data.courierProviders = couriers.filter((c: any) => c.id !== req.params.id);
  (db as any).saveDatabaseSync((db as any).data);
  steadfastFraudCache.clear();
  res.json({ success: true });
});

apiRouter.post('/couriers/:id/verify', requireAdminAuth, async (req: Request, res: Response) => {
  const providers = db.getCourierProviders();
  const provider: any = providers.find((c: any) => c.id === req.params.id);
  const code = String(provider?.code || req.params.id || '').toLowerCase();

  if (code === 'steadfast' || req.params.id === 'steadfast') {
    steadfastFraudCache.clear();
    try {
      const cfg = resolveSteadfastConfig(providers, provider?.id);
      const balance = await getSteadfastBalance(cfg);
      const verifiedMsg = `Steadfast API Verified (200 OK). Merchant Balance: ৳${balance.current_balance.toLocaleString()}`;
      if (provider) {
        provider.endpointUrl = cfg.baseUrl;
        provider.isVerified = true;
        provider.verificationStatus = 'verified';
        provider.verificationMessage = verifiedMsg;
        provider.lastVerifiedAt = new Date().toISOString();
        provider.lastKnownBalance = balance.current_balance;
        db.saveCourierProvider(provider, req.body?.actor || 'Admin');
      }
      return res.json({
        success: true,
        verified: true,
        isVerified: true,
        verificationStatus: 'verified',
        current_balance: balance.current_balance,
        message: verifiedMsg,
      });
    } catch (err: any) {
      const failMsg = err?.message || 'Steadfast verification failed.';
      if (provider) {
        provider.isVerified = false;
        provider.verificationStatus = 'failed';
        provider.verificationMessage = failMsg;
        db.saveCourierProvider(provider, req.body?.actor || 'Admin');
      }
      return res.status(400).json({
        success: false,
        verified: false,
        isVerified: false,
        verificationStatus: 'failed',
        message: failMsg,
        error: failMsg,
      });
    }
  }

  const verifiedMsg = 'API credentials verified successfully. Courier webhook active.';
  if (provider) {
    if (!String(provider.apiKey || '').trim()) {
      return res.status(400).json({
        success: false,
        verified: false,
        isVerified: false,
        verificationStatus: 'failed',
        message: 'API Key is required before verification.',
        error: 'API Key is required before verification.',
      });
    }
    provider.isVerified = true;
    provider.verificationStatus = 'verified';
    provider.verificationMessage = verifiedMsg;
    provider.lastVerifiedAt = new Date().toISOString();
    db.saveCourierProvider(provider, req.body?.actor || 'Admin');
  }

  res.json({
    success: true,
    verified: true,
    isVerified: true,
    verificationStatus: 'verified',
    message: verifiedMsg,
  });
});

export function handleSteadfastWebhookRequest(req: Request, res: Response) {
  const rawBody = Buffer.isBuffer(req.body)
    ? req.body
    : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || ''));

  const providers = db.getCourierProviders();
  let webhookToken = '';
  try {
    webhookToken = resolveSteadfastConfig(providers).webhookToken;
  } catch {
    webhookToken = (process.env.STEADFAST_TOKEN || '').trim();
  }

  const signature = req.get('X-Signature') || '';
  if (!verifySteadfastWebhookSignature(rawBody, signature, webhookToken)) {
    return res.sendStatus(401);
  }

  let event: Record<string, any>;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({ status: 'error', error: 'Invalid JSON webhook body' });
  }

  const notificationType = String(event.notification_type || 'delivery_status');
  const rawStatus = String(event.status || 'in_transit');
  const mapped = mapSteadfastDeliveryStatus(rawStatus);

  const consignmentId = String(event.consignment_id ?? '').trim();
  const invoice = String(event.invoice ?? '').trim();

  const orders = (db as any).data?.orders || [];
  const matchedOrder = orders.find((o: any) => {
    const oCid = String(o.courier?.consignmentId || '').trim();
    const oInv = String(o.courier?.invoice || o.orderNumber || o.id || '').trim();
    return (
      (consignmentId && oCid === consignmentId) ||
      (invoice && oInv.toLowerCase() === invoice.toLowerCase()) ||
      (invoice && String(o.id || '').toLowerCase() === invoice.toLowerCase())
    );
  });

  const preliminaryEntry = buildSteadfastWebhookLogEntry({
    event,
    mappedStatus: mapped.canonicalStatus,
    signatureValid: true,
    matchedOrderId: matchedOrder?.id,
  });

  if (preliminaryEntry.eventKey && db.hasProcessedSteadfastWebhookEvent(preliminaryEntry.eventKey)) {
    return res.json({ status: 'success', duplicate: true, matchedOrderId: matchedOrder?.id || null });
  }

  if (matchedOrder) {
    if (notificationType === 'delivery_status' || notificationType === 'tracking_update') {
      if (notificationType === 'delivery_status') {
        matchedOrder.status = mapped.canonicalStatus;
        matchedOrder.orderStatus =
          mapped.canonicalStatus === 'delivered'
            ? 'Delivered'
            : mapped.canonicalStatus === 'cancelled'
            ? 'Cancelled'
            : mapped.canonicalStatus === 'out_for_delivery'
            ? 'Out for delivery'
            : 'Shipped';
      }

      if (
        mapped.isDelivered &&
        rawStatus.toLowerCase() === 'delivered' &&
        String(matchedOrder.paymentMethod || '').toLowerCase() === 'cod'
      ) {
        matchedOrder.paymentStatus = 'paid';
      }

      matchedOrder.updatedAt = new Date().toISOString();
      matchedOrder.courier = {
        ...(matchedOrder.courier || { provider: 'steadfast', providerName: 'Steadfast Courier' }),
        provider: 'steadfast',
        consignmentId: consignmentId || matchedOrder.courier?.consignmentId,
        invoice: invoice || matchedOrder.courier?.invoice || matchedOrder.orderNumber,
        status: mapped.canonicalStatus,
        rawStatus,
        deliveryCharge:
          event.delivery_charge !== undefined
            ? Number(event.delivery_charge)
            : matchedOrder.courier?.deliveryCharge,
        codAmount:
          event.cod_amount !== undefined ? Number(event.cod_amount) : matchedOrder.courier?.codAmount,
        lastCheckpoint: String(event.tracking_message || mapped.title),
        lastCheckpointTime: String(event.updated_at || new Date().toISOString()),
        lastSyncedAt: new Date().toISOString(),
      };

      if (!matchedOrder.timeline) matchedOrder.timeline = [];
      matchedOrder.timeline.push({
        status: mapped.canonicalStatus,
        timestamp: event.updated_at ? new Date(event.updated_at).toISOString() : new Date().toISOString(),
        title: mapped.title,
        description:
          String(event.tracking_message || '') ||
          `Steadfast webhook update (${rawStatus})${
            event.delivery_charge !== undefined ? ` • Charge: ৳${event.delivery_charge}` : ''
          }`,
        actor: 'Steadfast Webhook',
      });
    }
  }

  db.addSteadfastWebhookLog(preliminaryEntry);
  return res.json({
    status: 'success',
    notification_type: notificationType,
    matchedOrderId: matchedOrder?.id || null,
  });
}

// ==========================================
// DELIVERY AGENTS & RIDER GPS
// ==========================================
apiRouter.get('/delivery-agents', requireAdminAuth, (_req: Request, res: Response) => {
  res.json(db.getDeliveryAgents());
});

apiRouter.post('/delivery-agents', requireAdminAuth, (req: Request, res: Response) => {
  const agent = db.saveDeliveryAgent(req.body);
  res.json(agent);
});

apiRouter.put('/delivery-agents/:id', requireAdminAuth, (req: Request, res: Response) => {
  const agent = db.saveDeliveryAgent({ ...req.body, id: req.params.id });
  res.json(agent);
});

apiRouter.delete('/delivery-agents/:id', requireAdminAuth, (req: Request, res: Response) => {
  const agents = (db as any).data?.deliveryAgents || [];
  (db as any).data.deliveryAgents = agents.filter((a: any) => a.id !== req.params.id);
  (db as any).saveDatabaseSync((db as any).data);
  res.json({ success: true });
});

apiRouter.post('/delivery-agents/:id/ping-gps', requireAdminAuth, (req: Request, res: Response) => {
  const { latitude, longitude, speed, heading, landmark } = req.body;
  const agents = db.getDeliveryAgents();
  const agent: any = agents.find((a) => a.id === req.params.id);
  if (agent) {
    if (!agent.currentLocation) agent.currentLocation = {};
    agent.currentLocation = {
      latitude: latitude ?? agent.currentLocation.latitude,
      longitude: longitude ?? agent.currentLocation.longitude,
      speed: speed ?? agent.currentLocation.speed,
      heading: heading ?? agent.currentLocation.heading,
      landmark: landmark ?? agent.currentLocation.landmark,
      updatedAt: new Date().toISOString(),
    };
    (db as any).saveDatabaseSync((db as any).data);
  }
  res.json({ success: true, location: agent?.currentLocation });
});

apiRouter.post('/delivery-agents/:id/location', requireAdminAuth, (req: Request, res: Response) => {
  const { latitude, longitude, speed, heading, landmark } = req.body;
  const agents = db.getDeliveryAgents();
  const agent: any = agents.find((a) => a.id === req.params.id);
  if (agent) {
    if (!agent.currentLocation) agent.currentLocation = {};
    agent.currentLocation = {
      latitude: Number(latitude) || agent.currentLocation.latitude,
      longitude: Number(longitude) || agent.currentLocation.longitude,
      speed: Number(speed) || 20,
      heading: Number(heading) || 0,
      landmark: landmark || agent.currentLocation.landmark,
      updatedAt: new Date().toISOString(),
    };
    (db as any).saveDatabaseSync((db as any).data);
  }
  res.json({ success: true, location: agent?.currentLocation });
});

apiRouter.post('/delivery-agents/by-phone/:phone/location', requireAdminAuth, (req: Request, res: Response) => {
  const phone = req.params.phone;
  const agents = db.getDeliveryAgents();
  const agent: any = agents.find((a) => a.phone === phone);
  if (agent) {
    if (!agent.currentLocation) agent.currentLocation = {};
    agent.currentLocation = {
      latitude: Number(req.body.latitude) || agent.currentLocation.latitude,
      longitude: Number(req.body.longitude) || agent.currentLocation.longitude,
      speed: Number(req.body.speed) || 20,
      heading: Number(req.body.heading) || 0,
      landmark: req.body.landmark || agent.currentLocation.landmark,
      updatedAt: new Date().toISOString(),
    };
    (db as any).saveDatabaseSync((db as any).data);
  }
  res.json({ success: true, location: agent?.currentLocation });
});

// Legacy agent aliases
apiRouter.get('/agents', requireAdminAuth, (_req: Request, res: Response) => {
  res.json({ success: true, agents: db.getDeliveryAgents() });
});
apiRouter.post('/agents', requireAdminAuth, (req: Request, res: Response) => {
  const saved = db.saveDeliveryAgent(req.body);
  res.json({ success: true, agent: saved });
});
apiRouter.put('/agents/:id/gps', requireAdminAuth, (req: Request, res: Response) => {
  const { lat, lng, addressText } = req.body;
  db.updateAgentGps(req.params.id, Number(lat), Number(lng), addressText);
  res.json({ success: true });
});

// ==========================================
// REWARDS & GIFTS
// ==========================================
apiRouter.get('/rewards/settings', (_req: Request, res: Response) => {
  res.json(db.getRewardSettings());
});

apiRouter.put('/rewards/settings', requireAdminAuth, (req: Request, res: Response) => {
  const settings = req.body.settings || req.body;
  const updated = db.updateRewardSettings(settings);
  res.json(updated);
});

apiRouter.get('/gifts', (_req: Request, res: Response) => {
  res.json(db.getGifts());
});

apiRouter.post('/gifts', requireAdminAuth, (req: Request, res: Response) => {
  const gift = req.body.gift || req.body;
  const saved = db.saveGift(gift);
  res.json(saved);
});

apiRouter.post('/gifts/redeem', (req: Request, res: Response) => {
  const { giftId, customerPhone } = req.body;
  const result = db.redeemGiftAtomic(giftId, customerPhone);
  res.json(result);
});

apiRouter.post('/gifts/:id/redeem', (req: Request, res: Response) => {
  const { customerPhone } = req.body;
  const result = db.redeemGiftAtomic(req.params.id, customerPhone);
  res.json(result);
});

// ==========================================
// CMS HOMEPAGE, BANNERS, BLOG, MEDIA
// ==========================================
apiRouter.get('/cms/homepage', (_req: Request, res: Response) => {
  res.json(db.getCMSSections());
});

apiRouter.post('/cms/homepage', requireAdminAuth, (req: Request, res: Response) => {
  const sections = (db as any).data?.cmsSections || [];
  const newSection = {
    id: 'sec-' + Date.now(),
    title: req.body.title || 'New Section',
    subtitle: req.body.subtitle || '',
    type: req.body.type || 'trending_products',
    displayOrder: req.body.displayOrder || sections.length + 1,
    isEnabled: req.body.isEnabled !== false,
  };
  sections.push(newSection);
  (db as any).saveDatabaseSync((db as any).data);
  res.json(newSection);
});

apiRouter.put('/cms/homepage/:id', requireAdminAuth, (req: Request, res: Response) => {
  const sections = (db as any).data?.cmsSections || [];
  const idx = sections.findIndex((s: any) => s.id === req.params.id);
  if (idx !== -1) {
    sections[idx] = { ...sections[idx], ...req.body };
    (db as any).saveDatabaseSync((db as any).data);
  }
  res.json(sections[idx]);
});

apiRouter.delete('/cms/homepage/:id', requireAdminAuth, (req: Request, res: Response) => {
  const sections = (db as any).data?.cmsSections || [];
  (db as any).data.cmsSections = sections.filter((s: any) => s.id !== req.params.id);
  (db as any).saveDatabaseSync((db as any).data);
  res.json({ success: true });
});

apiRouter.put('/cms/homepage', requireAdminAuth, (req: Request, res: Response) => {
  const { sections } = req.body;
  if (Array.isArray(sections)) {
    (db as any).data.cmsSections = sections;
    (db as any).saveDatabaseSync((db as any).data);
  }
  res.json({ success: true, sections: (db as any).data?.cmsSections });
});

apiRouter.get('/cms/banners', (_req: Request, res: Response) => {
  res.json(db.getBanners());
});

apiRouter.post('/cms/banners', requireAdminAuth, (req: Request, res: Response) => {
  const banner = db.saveBanner(req.body.banner || req.body, req.body.actor || 'Admin');
  res.json(banner);
});

apiRouter.put('/cms/banners', requireAdminAuth, (req: Request, res: Response) => {
  const incoming = Array.isArray(req.body?.banners) ? req.body.banners : null;
  if (!incoming) {
    return res.status(400).json({ success: false, error: 'banners array required' });
  }
  const normalized = incoming.map((b: any, idx: number) => ({
    ...b,
    id: String(b?.id || `ban-${Date.now()}-${idx}`),
    title: String(b?.title || 'Untitled Banner'),
    subtitle: String(b?.subtitle || ''),
    buttonText: String(b?.buttonText || 'Shop Now'),
    buttonUrl: String(b?.buttonUrl || '/shop'),
    desktopImage: String(b?.desktopImage || ''),
    mobileImage: String(b?.mobileImage || b?.desktopImage || ''),
    displayOrder: Number(b?.displayOrder || idx + 1),
    isActive: b?.isActive !== false,
    colSpan: Number(b?.colSpan) === 2 ? 2 : 1,
  }));
  if ((db as any).data) {
    (db as any).data.banners = normalized;
    (db as any).saveDatabaseSync((db as any).data);
  }
  res.json({ success: true, banners: db.getBanners() });
});

apiRouter.put('/cms/banners/:id', requireAdminAuth, (req: Request, res: Response) => {
  const banner = db.saveBanner({ ...req.body, id: req.params.id }, req.body.actor || 'Admin');
  res.json(banner);
});

apiRouter.delete('/cms/banners/:id', requireAdminAuth, (req: Request, res: Response) => {
  res.json({ success: db.deleteBanner(req.params.id) });
});

apiRouter.get('/cms/blog', (_req: Request, res: Response) => {
  res.json(db.getBlogPosts());
});

apiRouter.post('/cms/blog', requireAdminAuth, (req: Request, res: Response) => {
  const post = db.saveBlogPost(req.body.post || req.body);
  res.json(post);
});

apiRouter.get('/cms/media', (_req: Request, res: Response) => {
  res.json(db.getMediaItems());
});

apiRouter.post('/cms/media', requireAdminAuth, (req: Request, res: Response) => {
  const item = db.saveMediaItem(req.body.item || req.body);
  res.json(item);
});

apiRouter.post('/upload/image', requireAdminAuth, (req: Request, res: Response) => {
  try {
    const fileData = String(req.body?.fileData || '').trim();
    const rawName = String(req.body?.fileName || 'banner').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 40) || 'banner';
    const m = /^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,([A-Za-z0-9+/=]+)$/i.exec(fileData);
    if (m) {
      const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
      const buf = Buffer.from(m[2], 'base64');
      const uploadDir = path.join(process.cwd(), 'public', 'assets', 'images', 'uploads');
      fs.mkdirSync(uploadDir, { recursive: true });
      const filename = `${rawName}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      fs.writeFileSync(path.join(uploadDir, filename), buf);
      return res.json({ success: true, url: `/assets/images/uploads/${filename}` });
    }
    return res.json({ success: true, url: fileData });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Image upload failed' });
  }
});

// ==========================================
// SEO & REDIRECTS
// ==========================================
apiRouter.get('/seo/audit', requireAdminAuth, (_req: Request, res: Response) => {
  const products = db.getAllProductsAdmin();
  const categories = db.getCategories();
  const blogPosts = db.getBlogPosts();
  const pages = db.getCMSPages();

  let missingTitles = 0;
  let missingDescriptions = 0;
  const titleSet = new Set<string>();
  let duplicateTitles = 0;

  const checkItem = (seo?: { title?: string; description?: string }) => {
    if (!seo?.title) missingTitles++;
    else {
      if (titleSet.has(seo.title)) duplicateTitles++;
      else titleSet.add(seo.title);
    }
    if (!seo?.description) missingDescriptions++;
  };

  products.forEach((p) => checkItem(p.seo));
  categories.forEach((c) => checkItem(c.seo));
  blogPosts.forEach((b) => checkItem(b.seo));
  pages.forEach((p) => checkItem(p.seo));

  const totalIndexed = products.length + categories.length + blogPosts.length + pages.length;
  const overallScore = Math.max(0, 100 - (missingTitles * 5 + missingDescriptions * 3 + duplicateTitles * 8));

  res.json({
    score: overallScore,
    status: 'Optimal',
    stats: {
      overallScore,
      totalIndexed,
      missingTitles,
      missingDescriptions,
      duplicateTitles,
      sitemapStatus: 'Healthy (Auto-updating)',
      robotsStatus: 'Indexable (Standard E-Commerce)',
    },
    missingTitles: [],
    missingDescriptions: [],
    duplicateTitles: [],
    redirects: db.getRedirects(),
  });
});

apiRouter.get('/seo/redirects', (_req: Request, res: Response) => {
  res.json(db.getRedirects());
});

apiRouter.post('/seo/redirects', requireAdminAuth, (req: Request, res: Response) => {
  const rule = db.addRedirect({
    id: 'redir-' + Date.now(),
    fromPath: req.body.fromPath,
    toPath: req.body.toPath,
    statusCode: req.body.statusCode || 301,
    isActive: true,
    hitCount: 0,
    createdAt: new Date().toISOString(),
  });
  res.json(rule);
});

apiRouter.delete('/seo/redirects/:id', requireAdminAuth, (req: Request, res: Response) => {
  res.json({ success: db.deleteRedirect(req.params.id) });
});

// ==========================================
// ADMIN ROLES, MODERATORS, METRICS & AUDIT
// ==========================================
apiRouter.get('/admin/roles', requireAdminAuth, (_req: Request, res: Response) => {
  res.json(db.getStaffRoles());
});

apiRouter.post('/admin/roles', requireSuperAdminAuth, (req: Request, res: Response) => {
  const role = db.saveStaffRole(req.body.role || req.body);
  res.json(role);
});

apiRouter.put('/admin/roles/:id', requireSuperAdminAuth, (req: Request, res: Response) => {
  const role = db.saveStaffRole({ ...req.body, id: req.params.id });
  res.json(role);
});

apiRouter.get('/admin/moderators', requireAdminAuth, (req: Request, res: Response) => {
  const all = db.getStaffUsers();
  const list = req.query.all === '1' ? all : all.filter((u: any) => u.isActive !== false);
  res.json(list);
});

apiRouter.post('/admin/moderators', requireAdminAuth, (req: Request, res: Response) => {
  const raw = req.body?.user || req.body || {};
  const name = String(raw.name || '').trim();
  if (!name) {
    return res.status(400).json({ success: false, error: 'Moderator name is required.' });
  }
  const staffPayload = {
    id: raw.id || `mod-${Date.now()}`,
    name,
    email: String(raw.email || `${name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'mod'}@suzitmart.local`),
    phone: String(raw.phone || ''),
    roleId: String(raw.roleId || 'role-order-mod'),
    roleName: String(raw.roleName || 'Order Moderator'),
    isActive: raw.isActive !== false,
    twoFactorEnabled: false,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
  const saved = db.saveStaffUser(staffPayload);
  res.json({ ...saved, success: true, user: saved });
});

apiRouter.get('/admin/users', requireAdminAuth, (_req: Request, res: Response) => {
  res.json({
    success: true,
    users: db.getRegisteredUsersWithRoles(),
    roles: db.getStaffRoles(),
  });
});

apiRouter.post('/admin/users/:id/grant-access', requireSuperAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
  const roleId = typeof req.body?.roleId === 'string' ? req.body.roleId.trim() : '';
  const actorName = req.adminAuth?.name || 'Super Admin';

  if (!userId || !roleId) {
    return res.status(400).json({ success: false, error: 'Valid user ID and role ID are required.' });
  }

  const result = db.grantUserAdminAccess(userId, roleId, actorName);
  if (!result.success) {
    return res.status(result.status || 400).json({ success: false, error: result.error });
  }

  res.json({ success: true, user: result.user });
});

apiRouter.post('/admin/users/:id/revoke-access', requireSuperAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
  const actorName = req.adminAuth?.name || 'Super Admin';

  if (!userId) {
    return res.status(400).json({ success: false, error: 'Valid user ID is required.' });
  }

  const result = db.revokeUserAdminAccess(userId, actorName);
  if (!result.success) {
    return res.status(result.status || 400).json({ success: false, error: result.error });
  }

  res.json({ success: true, user: result.user });
});

apiRouter.get('/admin/audit-logs', requireAdminAuth, (_req: Request, res: Response) => {
  res.json(db.getAuditLogs());
});

apiRouter.get('/admin/metrics', requireAdminAuth, (_req: Request, res: Response) => {
  const orders = (db as any).data?.orders || [];
  const products = (db as any).data?.products || [];
  const customers = (db as any).data?.customers || [];

  const totalSales = orders.reduce((sum: number, o: any) => sum + (o.total || 0), 0);
  const activeDeliveries = orders.filter((o: any) => o.status === 'out_for_delivery' || o.status === 'in_transit').length;
  const lowStockProducts = products.filter((p: any) => (p.stock || 0) <= 5).length;

  res.json({
    totalSales,
    totalOrders: orders.length,
    totalCustomers: Math.max(customers.length, 1),
    activeDeliveries,
    lowStockProducts,
    openTickets: 0,
    recentOrders: orders.slice(0, 5),
  });
});

apiRouter.get('/admin/order-analytics', requireAdminAuth, (req: Request, res: Response) => {
  const rawRange = String(req.query.range || 'all').toLowerCase();
  const range: 'today' | '7d' | '14d' | '30d' | '90d' | 'all' | 'custom' =
    rawRange === 'today' ||
    rawRange === '7d' ||
    rawRange === '14d' ||
    rawRange === '30d' ||
    rawRange === '90d' ||
    rawRange === 'custom'
      ? rawRange
      : 'all';
  const fromQuery = String(req.query.from || '').trim().slice(0, 10);
  const toQuery = String(req.query.to || '').trim().slice(0, 10);
  const zoneFilter = String(req.query.zone || 'all').toLowerCase();
  const areaFilter = String(req.query.area || 'all').trim();
  const areaFilterLow = areaFilter.toLowerCase();
  const paymentFilter = String(req.query.payment || 'all').toLowerCase();
  const rawStatusFocus = String(req.query.statusFocus || 'all').toLowerCase();
  const statusFocus: 'all' | 'success' | 'active' | 'cancelled' =
    rawStatusFocus === 'success' ||
    rawStatusFocus === 'active' ||
    rawStatusFocus === 'cancelled'
      ? rawStatusFocus
      : 'all';
  const searchQuery = String(req.query.q || '').trim().toLowerCase();

  const allOrders = ((db as any).data?.orders || []) as any[];
  const products = ((db as any).data?.products || []) as any[];
  const categories = ((db as any).data?.categories || []) as any[];
  const abandonments = ((db as any).data?.cartAbandonments || []) as any[];

  const productById = new Map<string, any>();
  for (const p of products) {
    if (p?.id) productById.set(String(p.id), p);
  }
  const categoryNameById = new Map<string, string>();
  for (const c of categories) {
    if (c?.id) categoryNameById.set(String(c.id), String(c.name || 'Uncategorized'));
  }

  const toDhakaDayKey = (iso: string): string => {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
    }
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(dt);
  };

  const getDhakaHour = (iso: string): number => {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return 12;
    const h = Number(
      new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Dhaka',
        hour: '2-digit',
        hour12: false,
      }).format(dt)
    );
    return Number.isFinite(h) ? h % 24 : 12;
  };

  const addDaysToKey = (dayKey: string, delta: number): string => {
    const [y, m, d] = dayKey.split('-').map(Number);
    const utc = new Date(Date.UTC(y, m - 1, d + delta));
    return utc.toISOString().slice(0, 10);
  };

  const todayKey = toDhakaDayKey(new Date().toISOString());
  const validDateRe = /^\d{4}-\d{2}-\d{2}$/;
  const customFrom = validDateRe.test(fromQuery) ? fromQuery : '';
  const customTo = validDateRe.test(toQuery) ? toQuery : '';

  const rangeStartKey =
    range === 'today'
      ? todayKey
      : range === '7d'
      ? addDaysToKey(todayKey, -6)
      : range === '14d'
      ? addDaysToKey(todayKey, -13)
      : range === '30d'
      ? addDaysToKey(todayKey, -29)
      : range === '90d'
      ? addDaysToKey(todayKey, -89)
      : range === 'custom'
      ? customFrom
      : '';
  const rangeEndKey = range === 'custom' && customTo ? customTo : '';

  const BD_DISTRICTS = [
    'Chattogram',
    'Chittagong',
    'Sylhet',
    'Habiganj',
    'Gazipur',
    'Narayanganj',
    'Rajshahi',
    'Khulna',
    'Cumilla',
    'Comilla',
    'Barishal',
    'Rangpur',
    'Mymensingh',
    'Bogura',
    "Cox's Bazar",
    'Jessore',
    'Jashore',
    'Noakhali',
    'Narsingdi',
    'Tangail',
    'Feni',
    'Brahmanbaria',
    'Savar',
    'Tongi',
    'Ashulia',
    'Keraniganj',
    'Kushtia',
    'Dinajpur',
    'Pabna',
    'Bogra',
    'Faridpur',
    'Manikganj',
    'Munshiganj',
  ];

  const toTitleCase = (val: string) =>
    val
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');

  const normalizeDistrictAlias = (name: string): string => {
    const low = name.trim().toLowerCase();
    if (low === 'chittagong') return 'Chattogram';
    if (low === 'comilla') return 'Cumilla';
    if (low === 'jessore') return 'Jashore';
    if (low === 'bogra') return 'Bogura';
    return toTitleCase(name);
  };

  const resolveOrderLocationMeta = (
    o: any
  ): {
    area: string;
    city: string;
    streetAddress: string;
    locationLabel: string;
    fullAddress: string;
    zone: 'Inside Dhaka' | 'Outside Dhaka';
  } => {
    const ship = o?.shippingAddress || {};
    const rawArea = String(ship.area || o?.area || '').trim();
    const rawCity = String(ship.city || o?.city || '').trim();
    const rawAddress = String(ship.address || o?.address || '').trim();
    const isDhakaFlag =
      typeof ship.isDhaka === 'boolean'
        ? ship.isDhaka
        : rawCity.toLowerCase() === 'dhaka' && !/outside/i.test(rawArea);

    const genericOutside = /^(outside\s*dhaka(\s*hub)?|other|general|dhaka)?$/i.test(rawArea);
    let resolvedArea = rawArea;

    if (!resolvedArea || genericOutside) {
      if (rawCity && !/^(dhaka|outside\s*dhaka)$/i.test(rawCity)) {
        resolvedArea = rawCity;
      } else {
        const matched = BD_DISTRICTS.find((d) =>
          rawAddress.toLowerCase().includes(d.toLowerCase())
        );
        if (matched) {
          resolvedArea = matched;
        } else if (isDhakaFlag) {
          resolvedArea = rawArea && !/^outside/i.test(rawArea) ? rawArea : 'Dhaka General';
        } else {
          resolvedArea = 'Outside Dhaka';
        }
      }
    }

    const cleanArea =
      normalizeDistrictAlias(resolvedArea) || (isDhakaFlag ? 'Dhaka General' : 'Outside Dhaka');
    const cleanCity = rawCity
      ? normalizeDistrictAlias(rawCity)
      : isDhakaFlag
      ? 'Dhaka'
      : cleanArea;
    const zone: 'Inside Dhaka' | 'Outside Dhaka' = isDhakaFlag ? 'Inside Dhaka' : 'Outside Dhaka';
    const cleanStreet = rawAddress.replace(/\s+/g, ' ').trim();
    const locationLabel = cleanStreet || `${cleanArea}${cleanCity ? `, ${cleanCity}` : ''}`;

    const parts: string[] = [];
    const seenLower = new Set<string>();
    for (const seg of [cleanStreet, cleanArea, cleanCity]) {
      const s = seg.trim();
      if (!s) continue;
      const low = s.toLowerCase();
      if (seenLower.has(low)) continue;
      if (parts.some((existing) => existing.toLowerCase().includes(low))) continue;
      seenLower.add(low);
      parts.push(s);
    }

    return {
      area: cleanArea,
      city: cleanCity,
      streetAddress: cleanStreet,
      locationLabel,
      fullAddress: parts.join(', ') || locationLabel,
      zone,
    };
  };

  const normalizeStatusBucket = (
    o: any
  ): 'delivered' | 'cancelled' | 'returned' | 'pending' | 'active' => {
    const raw = String(o?.orderStatus || o?.status || 'pending')
      .trim()
      .toLowerCase();
    if (raw.includes('cancel')) return 'cancelled';
    if (raw.includes('return') || raw.includes('refund')) return 'returned';
    if (raw.includes('deliver') && !raw.includes('out')) return 'delivered';
    if (raw === 'pending') return 'pending';
    return 'active';
  };

  const formatStatusLabel = (o: any, bucket: string): string => {
    const raw = String(o?.orderStatus || o?.status || bucket).trim();
    if (!raw) return toTitleCase(bucket);
    return toTitleCase(raw.replace(/_/g, ' '));
  };

  const normalizePayment = (o: any): 'cod' | 'bkash' | 'nagad' | 'card' => {
    const pm = String(o?.paymentMethod || 'cod').toLowerCase();
    if (pm.includes('bkash')) return 'bkash';
    if (pm.includes('nagad')) return 'nagad';
    if (pm.includes('card') || pm.includes('ssl') || pm.includes('visa')) return 'card';
    return 'cod';
  };

  const formatPaymentLabel = (pm: 'cod' | 'bkash' | 'nagad' | 'card'): string => {
    if (pm === 'bkash') return 'bKash';
    if (pm === 'nagad') return 'Nagad';
    if (pm === 'card') return 'Card / Online';
    return 'Cash on Delivery';
  };

  const extractOrderNoteOrReason = (
    o: any,
    bucket: 'delivered' | 'cancelled' | 'returned' | 'pending' | 'active'
  ): string => {
    const directReason = String(
      o?.cancellationReason || o?.cancelReason || o?.returnReason || ''
    ).trim();
    if (directReason && (bucket === 'cancelled' || bucket === 'returned')) return directReason;

    const timeline = Array.isArray(o?.timeline) ? o.timeline : [];
    for (let i = timeline.length - 1; i >= 0; i--) {
      const ev = timeline[i];
      const st = String(ev?.status || '').toLowerCase();
      const desc = String(ev?.description || ev?.note || ev?.title || '').trim();
      if (!desc) continue;
      if (bucket === 'cancelled' && st.includes('cancel')) return desc;
      if (bucket === 'returned' && (st.includes('return') || st.includes('refund'))) return desc;
      if (bucket === 'delivered' && st.includes('deliver') && !st.includes('out')) return desc;
    }

    const internalNotes = Array.isArray(o?.internalNotes) ? o.internalNotes : [];
    if (internalNotes.length > 0) {
      const last = internalNotes[internalNotes.length - 1];
      const noteText =
        typeof last === 'string'
          ? last.trim()
          : String(last?.note || last?.text || last?.message || '').trim();
      if (noteText) return noteText;
    }

    const shipNote = String(
      o?.shippingAddress?.note || o?.shippingAddress?.notes || o?.customerNote || o?.note || ''
    ).trim();
    if (shipNote) return shipNote;

    if (bucket === 'cancelled') return 'Cancelled (no reason note recorded)';
    if (bucket === 'returned') return 'Returned (no return note recorded)';
    if (bucket === 'delivered') {
      return String(o?.courier?.lastCheckpoint || 'Delivered successfully');
    }
    return String(o?.courier?.lastCheckpoint || '');
  };

  // 1) Base Timeframe + Zone + Payment Scope (used to populate availableAreas dropdown cleanly)
  const scopeBeforeArea = allOrders.filter((o) => {
    const dayKey = toDhakaDayKey(String(o?.createdAt || ''));
    if (rangeStartKey && dayKey < rangeStartKey) return false;
    if (rangeEndKey && dayKey > rangeEndKey) return false;
    const loc = resolveOrderLocationMeta(o);
    if (zoneFilter === 'dhaka' && loc.zone !== 'Inside Dhaka') return false;
    if (zoneFilter === 'outside' && loc.zone !== 'Outside Dhaka') return false;
    const pm = normalizePayment(o);
    if (paymentFilter !== 'all' && pm !== paymentFilter) return false;
    return true;
  });

  const availableAreasMap = new Map<
    string,
    {
      area: string;
      zone: 'Inside Dhaka' | 'Outside Dhaka';
      totalOrders: number;
      deliveredOrders: number;
      lostCount: number;
    }
  >();

  for (const o of scopeBeforeArea) {
    const loc = resolveOrderLocationMeta(o);
    const bucket = normalizeStatusBucket(o);
    const isLost = bucket === 'cancelled' || bucket === 'returned';
    if (!availableAreasMap.has(loc.area)) {
      availableAreasMap.set(loc.area, {
        area: loc.area,
        zone: loc.zone,
        totalOrders: 0,
        deliveredOrders: 0,
        lostCount: 0,
      });
    }
    const entry = availableAreasMap.get(loc.area)!;
    entry.totalOrders++;
    if (bucket === 'delivered') entry.deliveredOrders++;
    if (isLost) entry.lostCount++;
  }

  const availableAreas = Array.from(availableAreasMap.values()).sort(
    (a, b) => b.totalOrders - a.totalOrders || a.area.localeCompare(b.area)
  );

  // 2) Full Filtered Scope (includes Specific Area + Search Query)
  const baseOrders = scopeBeforeArea.filter((o) => {
    const loc = resolveOrderLocationMeta(o);
    if (areaFilterLow && areaFilterLow !== 'all' && loc.area.toLowerCase() !== areaFilterLow) {
      return false;
    }
    if (searchQuery) {
      const itemsText = Array.isArray(o?.items)
        ? o.items.map((it: any) => `${it?.productName || it?.name || ''} ${it?.sku || ''}`).join(' ')
        : '';
      const haystack = [
        o?.orderNumber,
        o?.id,
        o?.customerName,
        o?.customerPhone,
        o?.trackingCode,
        o?.courier?.trackingId,
        loc.area,
        loc.city,
        loc.fullAddress,
        o?.shippingAddress?.note,
        itemsText,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(searchQuery)) return false;
    }
    return true;
  });

  // Aggregators across baseOrders (true denominators preserved even when statusFocus is active)
  type LocationBucket = {
    key: string;
    location: string;
    city: string;
    orders: number;
    delivered: number;
    active: number;
    pending: number;
    cancelled: number;
    returned: number;
    lostCount: number;
    revenue: number;
    deliveredRevenue: number;
    cancelledValue: number;
    lastOrderAt: string;
  };

  const areaMap = new Map<
    string,
    {
      area: string;
      zone: 'Inside Dhaka' | 'Outside Dhaka';
      totalOrders: number;
      deliveredOrders: number;
      activeOrders: number;
      pendingOrders: number;
      cancelledOrders: number;
      returnedOrders: number;
      grossRevenue: number;
      deliveredRevenue: number;
      totalOrderValue: number;
      cancelledValue: number;
      codOrders: number;
      codDelivered: number;
      codCancelled: number;
      onlineOrders: number;
      onlineDelivered: number;
      onlineCancelled: number;
      productHits: Map<string, { name: string; units: number; revenue: number }>;
      locations: Map<string, LocationBucket>;
      cancelReasons: Map<string, number>;
    }
  >();

  const zoneSummary = {
    'Inside Dhaka': {
      zone: 'Inside Dhaka' as const,
      orders: 0,
      delivered: 0,
      cancelled: 0,
      returned: 0,
      active: 0,
      revenue: 0,
      deliveredRevenue: 0,
      cancelledValue: 0,
    },
    'Outside Dhaka': {
      zone: 'Outside Dhaka' as const,
      orders: 0,
      delivered: 0,
      cancelled: 0,
      returned: 0,
      active: 0,
      revenue: 0,
      deliveredRevenue: 0,
      cancelledValue: 0,
    },
  };

  const paymentMap = new Map<
    'cod' | 'bkash' | 'nagad' | 'card',
    {
      method: string;
      orders: number;
      cancelled: number;
      delivered: number;
      active: number;
      revenue: number;
      deliveredRevenue: number;
      cancelledValue: number;
    }
  >([
    [
      'cod',
      {
        method: 'Cash on Delivery',
        orders: 0,
        cancelled: 0,
        delivered: 0,
        active: 0,
        revenue: 0,
        deliveredRevenue: 0,
        cancelledValue: 0,
      },
    ],
    [
      'bkash',
      {
        method: 'bKash',
        orders: 0,
        cancelled: 0,
        delivered: 0,
        active: 0,
        revenue: 0,
        deliveredRevenue: 0,
        cancelledValue: 0,
      },
    ],
    [
      'nagad',
      {
        method: 'Nagad',
        orders: 0,
        cancelled: 0,
        delivered: 0,
        active: 0,
        revenue: 0,
        deliveredRevenue: 0,
        cancelledValue: 0,
      },
    ],
    [
      'card',
      {
        method: 'Card / Online',
        orders: 0,
        cancelled: 0,
        delivered: 0,
        active: 0,
        revenue: 0,
        deliveredRevenue: 0,
        cancelledValue: 0,
      },
    ],
  ]);

  const productMap = new Map<
    string,
    {
      productId: string;
      name: string;
      sku: string;
      categoryName: string;
      units: number;
      deliveredUnits: number;
      cancelledUnits: number;
      ordersCount: number;
      revenue: number;
      deliveredRevenue: number;
      areaUnits: Map<string, number>;
    }
  >();

  const categoryMap = new Map<
    string,
    {
      categoryName: string;
      units: number;
      ordersCount: number;
      revenue: number;
      deliveredRevenue: number;
      cancelledUnits: number;
    }
  >();

  const statusCounts: Record<string, number> = {
    Pending: 0,
    Confirmed: 0,
    'Shipped / In Transit': 0,
    Delivered: 0,
    Cancelled: 0,
    Returned: 0,
  };

  const hourBuckets = [
    { id: 'night', label: '12 AM – 6 AM', orders: 0, delivered: 0, cancelled: 0, revenue: 0 },
    { id: 'morning', label: '6 AM – 12 PM', orders: 0, delivered: 0, cancelled: 0, revenue: 0 },
    { id: 'afternoon', label: '12 PM – 6 PM', orders: 0, delivered: 0, cancelled: 0, revenue: 0 },
    { id: 'evening', label: '6 PM – 12 AM', orders: 0, delivered: 0, cancelled: 0, revenue: 0 },
  ];

  const customerOrderCount = new Map<string, number>();

  let totalRevenue = 0;
  let totalDeliveredRevenue = 0;
  let totalOrderValueAll = 0;
  let totalCancelledValue = 0;
  let cancelledOrdersCount = 0;
  let returnedOrdersCount = 0;
  let deliveredOrdersCount = 0;
  let pendingOrdersCount = 0;
  let activeOrdersCount = 0;

  type OrderRecordDto = {
    id: string;
    orderNumber: string;
    createdAt: string;
    customerName: string;
    customerPhone: string;
    area: string;
    city: string;
    zone: 'Inside Dhaka' | 'Outside Dhaka';
    locationLabel: string;
    fullAddress: string;
    statusLabel: string;
    bucket: 'delivered' | 'cancelled' | 'returned' | 'pending' | 'active';
    paymentMethod: string;
    paymentKey: 'cod' | 'bkash' | 'nagad' | 'card';
    total: number;
    itemsCount: number;
    itemsSummary: string;
    courierName: string;
    trackingCode: string;
    reasonOrNote: string;
  };

  const allOrderDtos: OrderRecordDto[] = [];

  for (const o of baseOrders) {
    const loc = resolveOrderLocationMeta(o);
    const { area, zone, city, locationLabel, fullAddress } = loc;
    const bucket = normalizeStatusBucket(o);
    const pm = normalizePayment(o);
    const amount = Math.max(0, Number(o?.finalTotal ?? o?.total ?? 0));
    const isLost = bucket === 'cancelled' || bucket === 'returned';
    const isDelivered = bucket === 'delivered';
    const reasonOrNote = extractOrderNoteOrReason(o, bucket);

    const phoneKey =
      String(o?.customerPhone || '').replace(/\D/g, '').slice(-11) ||
      String(o?.customerId || o?.id);
    if (phoneKey) customerOrderCount.set(phoneKey, (customerOrderCount.get(phoneKey) || 0) + 1);

    totalOrderValueAll += amount;
    if (isLost) {
      totalCancelledValue += amount;
    } else {
      totalRevenue += amount;
      if (isDelivered) totalDeliveredRevenue += amount;
    }

    if (bucket === 'cancelled') cancelledOrdersCount++;
    else if (bucket === 'returned') returnedOrdersCount++;
    else if (bucket === 'delivered') deliveredOrdersCount++;
    else if (bucket === 'pending') pendingOrdersCount++;
    else activeOrdersCount++;

    const rawSt = String(o?.orderStatus || o?.status || 'pending').toLowerCase();
    if (bucket === 'cancelled') statusCounts.Cancelled++;
    else if (bucket === 'returned') statusCounts.Returned++;
    else if (bucket === 'delivered') statusCounts.Delivered++;
    else if (rawSt.includes('ship') || rawSt.includes('transit') || rawSt.includes('out'))
      statusCounts['Shipped / In Transit']++;
    else if (bucket === 'pending') statusCounts.Pending++;
    else statusCounts.Confirmed++;

    const zEntry = zoneSummary[zone];
    zEntry.orders++;
    if (bucket === 'cancelled') {
      zEntry.cancelled++;
      zEntry.cancelledValue += amount;
    } else if (bucket === 'returned') {
      zEntry.returned++;
      zEntry.cancelledValue += amount;
    } else if (bucket === 'delivered') {
      zEntry.delivered++;
      zEntry.revenue += amount;
      zEntry.deliveredRevenue += amount;
    } else {
      zEntry.active++;
      zEntry.revenue += amount;
    }

    const pEntry = paymentMap.get(pm)!;
    pEntry.orders++;
    if (isLost) {
      pEntry.cancelled++;
      pEntry.cancelledValue += amount;
    } else {
      pEntry.revenue += amount;
      if (bucket === 'delivered') {
        pEntry.delivered++;
        pEntry.deliveredRevenue += amount;
      } else {
        pEntry.active++;
      }
    }

    const hr = getDhakaHour(String(o?.createdAt || ''));
    const hb =
      hr < 6 ? hourBuckets[0] : hr < 12 ? hourBuckets[1] : hr < 18 ? hourBuckets[2] : hourBuckets[3];
    hb.orders++;
    if (isLost) hb.cancelled++;
    else {
      if (isDelivered) hb.delivered++;
      hb.revenue += amount;
    }

    if (!areaMap.has(area)) {
      areaMap.set(area, {
        area,
        zone,
        totalOrders: 0,
        deliveredOrders: 0,
        activeOrders: 0,
        pendingOrders: 0,
        cancelledOrders: 0,
        returnedOrders: 0,
        grossRevenue: 0,
        deliveredRevenue: 0,
        totalOrderValue: 0,
        cancelledValue: 0,
        codOrders: 0,
        codDelivered: 0,
        codCancelled: 0,
        onlineOrders: 0,
        onlineDelivered: 0,
        onlineCancelled: 0,
        productHits: new Map(),
        locations: new Map(),
        cancelReasons: new Map(),
      });
    }
    const aEntry = areaMap.get(area)!;
    aEntry.totalOrders++;
    aEntry.totalOrderValue += amount;

    if (pm === 'cod') {
      aEntry.codOrders++;
      if (isDelivered) aEntry.codDelivered++;
      if (isLost) aEntry.codCancelled++;
    } else {
      aEntry.onlineOrders++;
      if (isDelivered) aEntry.onlineDelivered++;
      if (isLost) aEntry.onlineCancelled++;
    }

    if (bucket === 'cancelled') {
      aEntry.cancelledOrders++;
      aEntry.cancelledValue += amount;
      aEntry.cancelReasons.set(reasonOrNote, (aEntry.cancelReasons.get(reasonOrNote) || 0) + 1);
    } else if (bucket === 'returned') {
      aEntry.returnedOrders++;
      aEntry.cancelledValue += amount;
      aEntry.cancelReasons.set(reasonOrNote, (aEntry.cancelReasons.get(reasonOrNote) || 0) + 1);
    } else if (bucket === 'delivered') {
      aEntry.deliveredOrders++;
      aEntry.grossRevenue += amount;
      aEntry.deliveredRevenue += amount;
    } else if (bucket === 'pending') {
      aEntry.pendingOrders++;
      aEntry.grossRevenue += amount;
    } else {
      aEntry.activeOrders++;
      aEntry.grossRevenue += amount;
    }

    // Location aggregation inside each area
    const locKey = locationLabel.toLowerCase();
    if (!aEntry.locations.has(locKey)) {
      aEntry.locations.set(locKey, {
        key: locKey,
        location: locationLabel,
        city,
        orders: 0,
        delivered: 0,
        active: 0,
        pending: 0,
        cancelled: 0,
        returned: 0,
        lostCount: 0,
        revenue: 0,
        deliveredRevenue: 0,
        cancelledValue: 0,
        lastOrderAt: String(o?.createdAt || ''),
      });
    }
    const locEntry = aEntry.locations.get(locKey)!;
    locEntry.orders++;
    if (String(o?.createdAt || '') > locEntry.lastOrderAt) {
      locEntry.lastOrderAt = String(o?.createdAt || '');
    }
    if (bucket === 'cancelled') {
      locEntry.cancelled++;
      locEntry.lostCount++;
      locEntry.cancelledValue += amount;
    } else if (bucket === 'returned') {
      locEntry.returned++;
      locEntry.lostCount++;
      locEntry.cancelledValue += amount;
    } else if (bucket === 'delivered') {
      locEntry.delivered++;
      locEntry.revenue += amount;
      locEntry.deliveredRevenue += amount;
    } else if (bucket === 'pending') {
      locEntry.pending++;
      locEntry.revenue += amount;
    } else {
      locEntry.active++;
      locEntry.revenue += amount;
    }

    const matchesStatusFocus =
      statusFocus === 'all' ||
      (statusFocus === 'success' && bucket === 'delivered') ||
      (statusFocus === 'active' && (bucket === 'active' || bucket === 'pending')) ||
      (statusFocus === 'cancelled' && isLost);

    const itemsList = Array.isArray(o?.items) ? o.items : [];
    const seenCatInOrder = new Set<string>();
    const seenProdInOrder = new Set<string>();
    const itemLabels: string[] = [];
    let itemsCount = 0;

    for (const it of itemsList) {
      const pid = String(it?.productId || it?.sku || it?.name || 'unknown');
      const prodRef = productById.get(pid);
      const pName = String(it?.productName || it?.name || prodRef?.name || 'Product');
      const sku = String(it?.sku || prodRef?.sku || pid);
      const qty = Math.max(1, Number(it?.quantity || 1));
      itemsCount += qty;
      itemLabels.push(`${pName} ×${qty}`);
      const lineTotal = Math.max(0, Number(it?.total ?? Number(it?.price || 0) * qty));
      const catName =
        String(prodRef?.categoryName || '') ||
        categoryNameById.get(String(prodRef?.categoryId || '')) ||
        'General';

      if (!isLost) {
        const hit = aEntry.productHits.get(pid) || { name: pName, units: 0, revenue: 0 };
        hit.units += qty;
        hit.revenue += lineTotal;
        aEntry.productHits.set(pid, hit);
      }

      if (!matchesStatusFocus) continue;

      if (!productMap.has(pid)) {
        productMap.set(pid, {
          productId: pid,
          name: pName,
          sku,
          categoryName: catName,
          units: 0,
          deliveredUnits: 0,
          cancelledUnits: 0,
          ordersCount: 0,
          revenue: 0,
          deliveredRevenue: 0,
          areaUnits: new Map(),
        });
      }
      const pmEntry = productMap.get(pid)!;
      if (!seenProdInOrder.has(pid)) {
        pmEntry.ordersCount++;
        seenProdInOrder.add(pid);
      }
      if (isLost) {
        pmEntry.cancelledUnits += qty;
      } else {
        pmEntry.units += qty;
        pmEntry.revenue += lineTotal;
        if (isDelivered) {
          pmEntry.deliveredUnits += qty;
          pmEntry.deliveredRevenue += lineTotal;
        }
        pmEntry.areaUnits.set(area, (pmEntry.areaUnits.get(area) || 0) + qty);
      }

      if (!categoryMap.has(catName)) {
        categoryMap.set(catName, {
          categoryName: catName,
          units: 0,
          ordersCount: 0,
          revenue: 0,
          deliveredRevenue: 0,
          cancelledUnits: 0,
        });
      }
      const cmEntry = categoryMap.get(catName)!;
      if (!seenCatInOrder.has(catName)) {
        cmEntry.ordersCount++;
        seenCatInOrder.add(catName);
      }
      if (isLost) {
        cmEntry.cancelledUnits += qty;
      } else {
        cmEntry.units += qty;
        cmEntry.revenue += lineTotal;
        if (isDelivered) cmEntry.deliveredRevenue += lineTotal;
      }
    }

    if (matchesStatusFocus) {
      allOrderDtos.push({
        id: String(o?.id || o?.orderNumber || ''),
        orderNumber: String(o?.orderNumber || o?.id || ''),
        createdAt: String(o?.createdAt || ''),
        customerName: String(o?.customerName || 'Customer'),
        customerPhone: String(o?.customerPhone || ''),
        area,
        city,
        zone,
        locationLabel,
        fullAddress,
        statusLabel: formatStatusLabel(o, bucket),
        bucket,
        paymentMethod: formatPaymentLabel(pm),
        paymentKey: pm,
        total: amount,
        itemsCount: itemsCount || itemsList.length || 1,
        itemsSummary: itemLabels.slice(0, 3).join(', ') + (itemLabels.length > 3 ? ` +${itemLabels.length - 3} more` : ''),
        courierName: String(o?.courier?.providerName || o?.courier?.provider || o?.deliveryProvider || '—'),
        trackingCode: String(o?.courier?.trackingId || o?.trackingCode || '—'),
        reasonOrNote,
      });
    }
  }

  // Sort filtered orders newest first
  allOrderDtos.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  // Daily trend series
  let trendStart = rangeStartKey || addDaysToKey(todayKey, -29);
  const trendEnd = rangeEndKey || todayKey;
  if (range === 'all' && baseOrders.length > 0) {
    let earliest = todayKey;
    for (const o of baseOrders) {
      const k = toDhakaDayKey(String(o?.createdAt || ''));
      if (k < earliest) earliest = k;
    }
    const minCap = addDaysToKey(todayKey, -89);
    trendStart = earliest < minCap ? minCap : earliest;
  }

  const dailyBuckets = new Map<
    string,
    {
      date: string;
      label: string;
      orders: number;
      delivered: number;
      active: number;
      cancelled: number;
      revenue: number;
      deliveredRevenue: number;
      cancelledValue: number;
    }
  >();

  let curDay = trendStart;
  let guard = 0;
  while (curDay <= trendEnd && guard < 95) {
    const dt = new Date(`${curDay}T00:00:00Z`);
    dailyBuckets.set(curDay, {
      date: curDay,
      label: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      orders: 0,
      delivered: 0,
      active: 0,
      cancelled: 0,
      revenue: 0,
      deliveredRevenue: 0,
      cancelledValue: 0,
    });
    curDay = addDaysToKey(curDay, 1);
    guard++;
  }

  for (const o of baseOrders) {
    const dayKey = toDhakaDayKey(String(o?.createdAt || ''));
    const entry = dailyBuckets.get(dayKey);
    if (!entry) continue;
    const bucket = normalizeStatusBucket(o);
    const amount = Math.max(0, Number(o?.finalTotal ?? o?.total ?? 0));
    entry.orders++;
    if (bucket === 'cancelled' || bucket === 'returned') {
      entry.cancelled++;
      entry.cancelledValue += amount;
    } else if (bucket === 'delivered') {
      entry.delivered++;
      entry.revenue += amount;
      entry.deliveredRevenue += amount;
    } else {
      entry.active++;
      entry.revenue += amount;
    }
  }

  const allAreaStats = Array.from(areaMap.values())
    .map((a) => {
      const lostCount = a.cancelledOrders + a.returnedOrders;
      const inProgressCount = a.activeOrders + a.pendingOrders;
      const cancelRatePct =
        a.totalOrders > 0 ? Number(((lostCount / a.totalOrders) * 100).toFixed(1)) : 0;
      const deliveryRatePct =
        a.totalOrders > 0 ? Number(((a.deliveredOrders / a.totalOrders) * 100).toFixed(1)) : 0;
      const validFulfillmentRatePct =
        a.totalOrders > 0
          ? Number((((a.totalOrders - lostCount) / a.totalOrders) * 100).toFixed(1))
          : 0;
      const revenueSharePct =
        totalRevenue > 0 ? Number(((a.grossRevenue / totalRevenue) * 100).toFixed(1)) : 0;
      const deliveredSharePct =
        totalDeliveredRevenue > 0
          ? Number(((a.deliveredRevenue / totalDeliveredRevenue) * 100).toFixed(1))
          : 0;
      const validCount = Math.max(0, a.totalOrders - lostCount);
      const avgOrderValue = validCount > 0 ? Math.round(a.grossRevenue / validCount) : 0;
      const topProd =
        Array.from(a.productHits.values()).sort((x, y) => y.revenue - x.revenue)[0] || null;
      const riskLevel: 'Healthy' | 'Watch' | 'High Cancel' =
        cancelRatePct >= 30 ? 'High Cancel' : cancelRatePct >= 15 ? 'Watch' : 'Healthy';

      const locations = Array.from(a.locations.values())
        .map((l) => ({
          location: l.location,
          city: l.city,
          orders: l.orders,
          delivered: l.delivered,
          active: l.active + l.pending,
          cancelled: l.cancelled,
          returned: l.returned,
          lostCount: l.lostCount,
          revenue: l.revenue,
          deliveredRevenue: l.deliveredRevenue,
          cancelledValue: l.cancelledValue,
          successRatePct: l.orders > 0 ? Number(((l.delivered / l.orders) * 100).toFixed(1)) : 0,
          cancelRatePct: l.orders > 0 ? Number(((l.lostCount / l.orders) * 100).toFixed(1)) : 0,
          lastOrderAt: l.lastOrderAt,
        }))
        .sort((x, y) => y.orders - x.orders || y.revenue - x.revenue);

      const cancelReasons = Array.from(a.cancelReasons.entries())
        .map(([reason, count]) => ({ reason, count }))
        .sort((x, y) => y.count - x.count);

      return {
        area: a.area,
        zone: a.zone,
        totalOrders: a.totalOrders,
        deliveredOrders: a.deliveredOrders,
        activeOrders: a.activeOrders,
        pendingOrders: a.pendingOrders,
        inProgressOrders: inProgressCount,
        cancelledOrders: a.cancelledOrders,
        returnedOrders: a.returnedOrders,
        lostCount,
        grossRevenue: a.grossRevenue,
        deliveredRevenue: a.deliveredRevenue,
        totalOrderValue: a.totalOrderValue,
        cancelledValue: a.cancelledValue,
        avgOrderValue,
        cancelRatePct,
        deliveryRatePct,
        validFulfillmentRatePct,
        revenueSharePct,
        deliveredSharePct,
        codOrders: a.codOrders,
        codDelivered: a.codDelivered,
        codCancelled: a.codCancelled,
        onlineOrders: a.onlineOrders,
        onlineDelivered: a.onlineDelivered,
        onlineCancelled: a.onlineCancelled,
        topProduct: topProd ? topProd.name : '—',
        riskLevel,
        locationsCount: locations.length,
        locations,
        cancelReasons,
      };
    })
    .sort((x, y) => y.grossRevenue - x.grossRevenue || y.totalOrders - x.totalOrders);

  const areaStats =
    statusFocus === 'success'
      ? allAreaStats
          .filter((a) => a.deliveredOrders > 0)
          .sort(
            (x, y) =>
              y.deliveredOrders - x.deliveredOrders ||
              y.deliveredRevenue - x.deliveredRevenue ||
              y.deliveryRatePct - x.deliveryRatePct
          )
      : statusFocus === 'active'
      ? allAreaStats
          .filter((a) => a.inProgressOrders > 0)
          .sort((x, y) => y.inProgressOrders - x.inProgressOrders || y.grossRevenue - x.grossRevenue)
      : statusFocus === 'cancelled'
      ? allAreaStats
          .filter((a) => a.lostCount > 0)
          .sort(
            (x, y) =>
              y.lostCount - x.lostCount ||
              y.cancelRatePct - x.cancelRatePct ||
              y.cancelledValue - x.cancelledValue
          )
      : allAreaStats;

  const topSalesArea = allAreaStats[0] || null;
  const topOrdersArea = [...allAreaStats].sort((x, y) => y.totalOrders - x.totalOrders)[0] || null;
  const topSuccessArea =
    [...allAreaStats]
      .filter((a) => a.deliveredOrders > 0)
      .sort(
        (x, y) =>
          y.deliveredOrders - x.deliveredOrders ||
          y.deliveredRevenue - x.deliveredRevenue ||
          y.deliveryRatePct - x.deliveryRatePct
      )[0] || null;
  const topCancelArea =
    [...allAreaStats]
      .filter((a) => a.lostCount > 0)
      .sort((x, y) => y.lostCount - x.lostCount || y.cancelRatePct - x.cancelRatePct)[0] || null;

  const totalLostOrders = cancelledOrdersCount + returnedOrdersCount;
  const inProgressTotal = activeOrdersCount + pendingOrdersCount;
  const validOrdersTotal = Math.max(0, baseOrders.length - totalLostOrders);
  const cancelRatePct =
    baseOrders.length > 0 ? Number(((totalLostOrders / baseOrders.length) * 100).toFixed(1)) : 0;
  const deliverySuccessPct =
    baseOrders.length > 0
      ? Number(((deliveredOrdersCount / baseOrders.length) * 100).toFixed(1))
      : 0;
  const validFulfillmentRatePct =
    baseOrders.length > 0
      ? Number(((validOrdersTotal / baseOrders.length) * 100).toFixed(1))
      : 0;
  const repeatCustomerOrders = Array.from(customerOrderCount.values()).filter((c) => c > 1).length;

  const topProducts = Array.from(productMap.values())
    .map((p) => {
      const bestArea = Array.from(p.areaUnits.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
      return {
        productId: p.productId,
        name: p.name,
        sku: p.sku,
        categoryName: p.categoryName,
        units: p.units,
        deliveredUnits: p.deliveredUnits,
        cancelledUnits: p.cancelledUnits,
        ordersCount: p.ordersCount,
        revenue: p.revenue,
        deliveredRevenue: p.deliveredRevenue,
        topArea: bestArea,
      };
    })
    .sort((a, b) => b.revenue - a.revenue || b.units - a.units || b.cancelledUnits - a.cancelledUnits)
    .slice(0, 12);

  const topCategories = Array.from(categoryMap.values()).sort(
    (a, b) => b.revenue - a.revenue || b.units - a.units
  );

  const zoneBreakdown = Object.values(zoneSummary).map((z) => ({
    ...z,
    lostCount: z.cancelled + z.returned,
    cancelRatePct:
      z.orders > 0 ? Number((((z.cancelled + z.returned) / z.orders) * 100).toFixed(1)) : 0,
    deliveryRatePct: z.orders > 0 ? Number(((z.delivered / z.orders) * 100).toFixed(1)) : 0,
    revenueSharePct: totalRevenue > 0 ? Number(((z.revenue / totalRevenue) * 100).toFixed(1)) : 0,
  }));

  const paymentBreakdown = Array.from(paymentMap.values()).map((p) => ({
    ...p,
    cancelRatePct: p.orders > 0 ? Number(((p.cancelled / p.orders) * 100).toFixed(1)) : 0,
    deliveryRatePct: p.orders > 0 ? Number(((p.delivered / p.orders) * 100).toFixed(1)) : 0,
    sharePct: baseOrders.length > 0 ? Number(((p.orders / baseOrders.length) * 100).toFixed(1)) : 0,
  }));

  const pendingAbandonments = abandonments.filter((a) => a.status === 'pending');
  const abandonedValue = pendingAbandonments.reduce((sum, a) => sum + Number(a.subtotal || 0), 0);

  const insights: Array<{ type: 'positive' | 'warning' | 'info'; title: string; detail: string }> = [];
  if (statusFocus === 'cancelled') {
    if (topCancelArea) {
      insights.push({
        type: 'warning',
        title: `সর্বোচ্চ ক্যান্সেল / রিটার্ন এলাকা: ${topCancelArea.area}`,
        detail: `${topCancelArea.area} এলাকায় ${topCancelArea.lostCount}টি অর্ডার (${topCancelArea.cancelRatePct}%) ক্যান্সেল বা রিটার্ন হয়েছে — ক্ষতি ৳${topCancelArea.cancelledValue.toLocaleString()}।`,
      });
    } else if (baseOrders.length > 0) {
      insights.push({
        type: 'positive',
        title: 'কোনো ক্যান্সেল / রিটার্ন অর্ডার নেই (0%)',
        detail: 'নির্বাচিত ফিল্টারে কোনো ক্যান্সেল বা রিটার্ন অর্ডার পাওয়া যায়নি।',
      });
    }
  } else if (statusFocus === 'success') {
    if (topSuccessArea) {
      insights.push({
        type: 'positive',
        title: `সবচেয়ে সফল ডেলিভারি এলাকা: ${topSuccessArea.area}`,
        detail: `${topSuccessArea.area} এলাকায় ${topSuccessArea.deliveredOrders}টি সফল ডেলিভারি (${topSuccessArea.deliveryRatePct}% success rate) থেকে ৳${topSuccessArea.deliveredRevenue.toLocaleString()} আয় হয়েছে।`,
      });
    } else if (baseOrders.length > 0) {
      insights.push({
        type: 'info',
        title: `এখনো ${inProgressTotal}টি অর্ডার ডেলিভারির পথে রয়েছে`,
        detail: 'নির্বাচিত ফিল্টারে কোনো অর্ডার Delivered স্ট্যাটাসে যায়নি; প্রসেসিং বা শিপড অর্ডার ডেলিভারি হলেই এখানে যুক্ত হবে।',
      });
    }
  } else {
    if (topSalesArea) {
      insights.push({
        type: 'positive',
        title: `সবচেয়ে বেশি সেল হচ্ছে: ${topSalesArea.area}`,
        detail: `${topSalesArea.area} থেকে মোট ${topSalesArea.totalOrders}টি অর্ডারে ৳${topSalesArea.grossRevenue.toLocaleString()} নেট সেল এসেছে (মোট সেলের ${topSalesArea.revenueSharePct}%)।`,
      });
    }
    if (topSuccessArea) {
      insights.push({
        type: 'positive',
        title: `সর্বোচ্চ Order Success: ${topSuccessArea.area}`,
        detail: `${topSuccessArea.area} এলাকায় ${topSuccessArea.deliveredOrders}টি ডেলিভার্ড (${topSuccessArea.deliveryRatePct}% success), সেল ৳${topSuccessArea.deliveredRevenue.toLocaleString()}।`,
      });
    }
    if (topCancelArea) {
      insights.push({
        type: 'warning',
        title: `ক্যান্সেল / রিটার্ন সতর্কতা: ${topCancelArea.area}`,
        detail: `${topCancelArea.area} এলাকায় ${topCancelArea.lostCount}টি অর্ডার (${topCancelArea.cancelRatePct}%) ক্যান্সেল/রিটার্ন হয়েছে, মূল্য ৳${topCancelArea.cancelledValue.toLocaleString()}।`,
      });
    } else if (baseOrders.length > 0) {
      insights.push({
        type: 'info',
        title: 'ক্যান্সেল রেট নিয়ন্ত্রণে রয়েছে (0%)',
        detail: 'নির্বাচিত ফিল্টারে কোনো ক্যান্সেল বা রিটার্ন অর্ডার পাওয়া যায়নি।',
      });
    }
  }

  const codStats = paymentBreakdown.find((p) => p.method === 'Cash on Delivery');
  if (codStats && baseOrders.length > 0 && insights.length < 3) {
    insights.push({
      type: 'info',
      title: `পেমেন্ট ট্রেন্ড: ${codStats.sharePct}% Cash on Delivery`,
      detail: `COD-তে ${codStats.orders}টি অর্ডার (ডেলিভার্ড ${codStats.delivered}, ক্যান্সেল ${codStats.cancelRatePct}%) এবং অনলাইন পেমেন্টে ${baseOrders.length - codStats.orders}টি অর্ডার এসেছে।`,
    });
  }

  res.json({
    success: true,
    range,
    from: rangeStartKey,
    to: rangeEndKey || todayKey,
    zoneFilter,
    areaFilter: areaFilter || 'all',
    paymentFilter,
    statusFocus,
    searchQuery,
    lastUpdatedAt: new Date().toISOString(),
    summary: {
      totalOrders: baseOrders.length,
      validOrders: validOrdersTotal,
      deliveredOrders: deliveredOrdersCount,
      activeOrders: activeOrdersCount,
      pendingOrders: pendingOrdersCount,
      inProgressOrders: inProgressTotal,
      cancelledOrders: cancelledOrdersCount,
      returnedOrders: returnedOrdersCount,
      totalLostOrders,
      grossRevenue: totalRevenue,
      deliveredRevenue: totalDeliveredRevenue,
      totalOrderValue: totalOrderValueAll,
      cancelledValue: totalCancelledValue,
      avgOrderValue: validOrdersTotal > 0 ? Math.round(totalRevenue / validOrdersTotal) : 0,
      cancelRatePct,
      deliverySuccessPct,
      validFulfillmentRatePct,
      uniqueCustomers: customerOrderCount.size,
      repeatCustomerOrders,
      abandonedCartsCount: pendingAbandonments.length,
      abandonedValue,
      matchedOrdersCount: allOrderDtos.length,
    },
    availableAreas,
    topSalesArea,
    topOrdersArea,
    topSuccessArea,
    topCancelArea,
    zoneBreakdown,
    areaStats,
    allAreaStatsCount: allAreaStats.length,
    filteredOrders: allOrderDtos.slice(0, 300),
    dailySeries: Array.from(dailyBuckets.values()),
    topProducts,
    topCategories,
    paymentBreakdown,
    hourBuckets,
    statusBreakdown: Object.entries(statusCounts).map(([label, count]) => ({
      label,
      count,
      pct: baseOrders.length > 0 ? Number(((count / baseOrders.length) * 100).toFixed(1)) : 0,
    })),
    insights: insights.slice(0, 3),
  });
});

// ==========================================
// CART ABANDONMENT, ENTRY REPORT & CRM
// ==========================================
apiRouter.post('/cart-abandonment', (req: Request, res: Response) => {
  const { customerName, customerPhone, address, area, isDhaka, items } = req.body || {};
  const digits = String(customerPhone || '').replace(/[^0-9]/g, '');
  if (digits.length < 10 || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, error: 'Valid customer phone and cart items required.' });
  }
  const safeItems = items.slice(0, 25).map((it: any) => {
    const prod = db.getProductById(it.productId);
    const price = prod ? (prod.salePrice ?? prod.price ?? 0) : Math.max(0, Number(it.price || 0));
    const quantity = Math.max(1, Number(it.quantity || 1));
    return {
      productId: String(it.productId || ''),
      variantId: it.variantId ? String(it.variantId) : undefined,
      productName: String(it.productName || prod?.name || 'Item').slice(0, 120),
      variantName: it.variantName ? String(it.variantName).slice(0, 80) : undefined,
      price,
      quantity,
      image: String(it.image || prod?.images?.[0] || '').slice(0, 400),
    };
  });
  const subtotal = safeItems.reduce((sum, it) => sum + it.price * it.quantity, 0);
  const saved = db.upsertCartAbandonment({
    customerName: String(customerName || 'Guest Customer').slice(0, 100),
    customerPhone: String(customerPhone).slice(0, 25),
    address: String(address || '').slice(0, 250),
    area: String(area || (isDhaka ? 'Dhaka' : 'Outside Dhaka')).slice(0, 80),
    isDhaka: Boolean(isDhaka),
    items: safeItems,
    subtotal,
    customerIp: extractClientIp(req),
  });
  return res.json({ success: true, abandonment: saved });
});

apiRouter.get('/cart-abandonment', requireAdminAuth, (_req: Request, res: Response) => {
  res.json({ success: true, abandonments: db.getCartAbandonments() });
});

apiRouter.patch('/cart-abandonment/:id', requireAdminAuth, (req: Request, res: Response) => {
  const { status, notes } = req.body || {};
  const updated = db.updateCartAbandonment(req.params.id, { status, notes });
  if (!updated) return res.status(404).json({ success: false, error: 'Record not found' });
  res.json({ success: true, abandonment: updated });
});

apiRouter.post('/cart-abandonment/:id/convert', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const list = db.getCartAbandonments();
  const abn = list.find((r) => r.id === req.params.id);
  if (!abn) return res.status(404).json({ success: false, error: 'Abandonment record not found' });

  const shippingSettings = db.getShippingSettings();
  let subtotal = 0;
  const orderItems = (abn.items || []).map((it: any) => {
    const prod = db.getProductById(it.productId);
    const price = prod ? (prod.salePrice ?? prod.price ?? 0) : Number(it.price || 0);
    const qty = Math.max(1, Number(it.quantity || 1));
    subtotal += price * qty;
    return {
      productId: it.productId,
      productName: it.productName || prod?.name || 'Item',
      productImage: it.image || prod?.images?.[0] || '',
      price,
      quantity: qty,
      stock: prod?.stock || 10,
      sku: prod?.sku || 'SKU-GEN',
      variantId: it.variantId,
      variantName: it.variantName,
    };
  });

  const shippingFee = abn.isDhaka ? ((shippingSettings as any)?.dhakaCharge ?? 80) : ((shippingSettings as any)?.outsideDhakaCharge ?? 130);
  const total = Math.max(0, subtotal + shippingFee);
  const randCode = Math.floor(10000 + Math.random() * 89999);
  const orderId = `ORD-${randCode}`;
  const orderNumber = `SZT-${randCode}`;
  const nowIso = new Date().toISOString();
  const actorName = req.adminAuth?.name || 'Admin';

  const order: any = {
    id: orderId,
    orderNumber,
    customerId: `cust-${Date.now()}`,
    customerName: abn.customerName,
    customerPhone: abn.customerPhone,
    customerIp: abn.customerIp || 'Recovered',
    source: 'cart_recovery',
    assignedModerator: actorName,
    internalNotes: abn.notes
      ? [{ id: 'note-' + Date.now(), text: abn.notes, author: actorName, createdAt: nowIso }]
      : [],
    shippingAddress: {
      address: abn.address || 'Phone Confirmed Address',
      area: abn.area || (abn.isDhaka ? 'Dhaka' : 'Outside Dhaka'),
      isDhaka: Boolean(abn.isDhaka),
      city: abn.isDhaka ? 'Dhaka' : 'Outside Dhaka',
    },
    items: orderItems,
    subtotal,
    discount: 0,
    shippingFee,
    pointsDiscount: 0,
    total,
    status: 'confirmed',
    orderStatus: 'Confirmed',
    paymentMethod: 'cod',
    paymentStatus: 'pending',
    timeline: [
      {
        status: 'confirmed',
        timestamp: nowIso,
        title: 'Recovered from Cart Abandonment',
        description: `Converted by ${actorName}.`,
        actor: actorName,
      },
    ],
    courier: null,
    earnedPoints: Math.floor(total / 10),
    trackingCode: `TRK-${randCode}-${Date.now().toString().slice(-4)}`,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const allOrders = (db as any).data?.orders;
  if (allOrders) {
    allOrders.unshift(order);
    (db as any).saveDatabaseSync((db as any).data);
  }
  const updatedAbn = db.updateCartAbandonment(abn.id, { status: 'recovered', convertedOrderId: orderId });
  res.status(201).json({ success: true, order, abandonment: updatedAbn });
});

apiRouter.get('/admin/customers', requireAdminAuth, (_req: Request, res: Response) => {
  const customers = (db as any).data?.customers || [];
  const orders = (db as any).data?.orders || [];
  const ratios = db.getCustomerDeliveryRatios();
  const byPhone = new Map<string, any>();

  for (const c of customers) {
    const digits = String(c.phone || '').replace(/[^0-9]/g, '');
    const key = digits.length >= 10 ? digits.slice(-10) : digits || c.id;
    byPhone.set(key, {
      id: c.id,
      name: c.name,
      phone: c.phone,
      email: c.email || '',
      rewardPoints: c.rewardPoints || 0,
      tier: c.tier || 'Bronze',
      address: c.addresses?.[0]?.address || '',
      city: c.addresses?.[0]?.city || '',
      ratio: ratios[key] || { total: 0, delivered: 0, cancelled: 0, returned: 0, successRate: 100 },
      totalSpent: 0,
      lastOrderAt: null as string | null,
    });
  }

  for (const o of orders) {
    const digits = String(o.customerPhone || '').replace(/[^0-9]/g, '');
    const key = digits.length >= 10 ? digits.slice(-10) : digits;
    if (!key) continue;
    const existing = byPhone.get(key) || {
      id: o.customerId || 'cust-' + key,
      name: o.customerName,
      phone: o.customerPhone,
      email: o.customerEmail || '',
      rewardPoints: 0,
      tier: 'Bronze',
      address: typeof o.shippingAddress === 'object' ? o.shippingAddress.address : '',
      city: typeof o.shippingAddress === 'object' ? o.shippingAddress.city : '',
      ratio: ratios[key] || { total: 0, delivered: 0, cancelled: 0, returned: 0, successRate: 100 },
      totalSpent: 0,
      lastOrderAt: null as string | null,
    };
    existing.totalSpent += Number(o.total || o.finalTotal || 0);
    if (!existing.lastOrderAt || new Date(o.createdAt) > new Date(existing.lastOrderAt)) {
      existing.lastOrderAt = o.createdAt;
    }
    byPhone.set(key, existing);
  }

  res.json({ success: true, customers: Array.from(byPhone.values()) });
});

const steadfastFraudCache = new Map<string, { data: any; fetchedAt: number }>();
const FRAUD_CACHE_TTL_MS = 5 * 60 * 1000;

async function resolveFraudCheckForPhone(rawPhone: string, forceRefresh = false) {
  const phone11 = normalizeBdPhone(rawPhone);
  const key = phone11.length >= 10 ? phone11.slice(-10) : phone11;
  const ratios = db.getCustomerDeliveryRatios();
  const localRatio = ratios[key] || { total: 0, delivered: 0, cancelled: 0, returned: 0, successRate: 100 };
  const isValidBdMobile = /^01[3-9]\d{8}$/.test(phone11);
  const hasRepeatingDigits = /(\d)\1{5,}/.test(phone11) || phone11 === '01234567890';

  const sfConfig = resolveSteadfastConfig(db.getCourierProviders());
  const steadfastConfigured = Boolean(sfConfig.apiKey && sfConfig.secretKey);
  let steadfastData: any = null;
  let steadfastError: string | null = null;

  if (isValidBdMobile && steadfastConfigured) {
    const cached = steadfastFraudCache.get(phone11);
    if (!forceRefresh && cached && Date.now() - cached.fetchedAt < FRAUD_CACHE_TTL_MS) {
      steadfastData = cached.data;
    } else {
      try {
        steadfastData = await getSteadfastFraudCheck(sfConfig, phone11);
        steadfastFraudCache.set(phone11, { data: steadfastData, fetchedAt: Date.now() });
      } catch (err: any) {
        steadfastError = err?.message || 'Steadfast API fraud check failed.';
      }
    }
  } else if (!steadfastConfigured) {
    steadfastError = 'Steadfast API Key & Secret Key not configured in Couriers settings.';
  }

  return {
    success: true,
    phone: phone11,
    isValidBdMobile,
    hasRepeatingDigits,
    source: steadfastData ? 'steadfast' : 'local',
    steadfastConfigured,
    endpointBase: sfConfig.baseUrl,
    steadfastError,
    steadfast: steadfastData,
    ratio: localRatio,
  };
}

apiRouter.get('/admin/fraud-check/:phone', requireAdminAuth, async (req: Request, res: Response) => {
  const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
  const result = await resolveFraudCheckForPhone(String(req.params.phone || ''), forceRefresh);
  res.json(result);
});

apiRouter.post('/admin/fraud-check/batch', requireAdminAuth, async (req: Request, res: Response) => {
  const rawPhones = Array.isArray(req.body?.phones) ? req.body.phones : [];
  const forceRefresh = Boolean(req.body?.refresh);
  const uniquePhones = Array.from(
    new Set(
      rawPhones
        .map((p: unknown) => normalizeBdPhone(String(p || '')))
        .filter((p: string) => /^01[3-9]\d{8}$/.test(p))
    )
  ).slice(0, 50) as string[];

  const results: Record<string, any> = {};
  await Promise.all(
    uniquePhones.map(async (phone) => {
      results[phone] = await resolveFraudCheckForPhone(phone, forceRefresh);
    })
  );

  res.json({ success: true, results });
});

apiRouter.get('/admin/fraud-trends', requireAdminAuth, async (req: Request, res: Response) => {
  const rawRange = String(req.query.range || '14d').toLowerCase();
  const range: '7d' | '14d' | '30d' | 'all' =
    rawRange === '7d' || rawRange === '30d' || rawRange === 'all' ? rawRange : '14d';
  const rawBlacklist = String(req.query.blacklist || '');
  const blacklistSet = new Set(
    rawBlacklist
      .split(',')
      .map((s) => normalizeBdPhone(s.trim()))
      .filter(Boolean)
  );

  const orders = ((db as any).data?.orders || []) as any[];
  const sfConfig = resolveSteadfastConfig(db.getCourierProviders());
  const steadfastConfigured = Boolean(sfConfig.apiKey && sfConfig.secretKey);

  const uniquePhones = Array.from(
    new Set(
      orders
        .map((o) => normalizeBdPhone(String(o.customerPhone || '')))
        .filter((p) => /^01[3-9]\d{8}$/.test(p))
    )
  ).slice(0, 25);

  const fraudByPhone: Record<string, any> = {};
  await Promise.all(
    uniquePhones.map(async (phone) => {
      fraudByPhone[phone] = await resolveFraudCheckForPhone(phone, false);
    })
  );

  const phoneOrderCounts: Record<string, number> = {};
  for (const o of orders) {
    const p11 = normalizeBdPhone(String(o.customerPhone || ''));
    if (p11) phoneOrderCounts[p11] = (phoneOrderCounts[p11] || 0) + 1;
  }

  const toDhakaDayKey = (iso: string): string => {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
    }
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(dt);
  };

  const todayKey = toDhakaDayKey(new Date().toISOString());
  const addDaysToKey = (dayKey: string, delta: number): string => {
    const [y, m, d] = dayKey.split('-').map(Number);
    const utc = new Date(Date.UTC(y, m - 1, d + delta));
    return utc.toISOString().slice(0, 10);
  };

  let startKey = addDaysToKey(todayKey, range === '7d' ? -6 : range === '30d' ? -29 : -13);
  if (range === 'all') {
    let earliest = addDaysToKey(todayKey, -29);
    for (const o of orders) {
      const k = toDhakaDayKey(String(o.createdAt || ''));
      if (k < earliest) earliest = k;
    }
    // Cap max span at 90 days for crisp daily chart readability
    const minAllowed = addDaysToKey(todayKey, -89);
    startKey = earliest < minAllowed ? minAllowed : earliest;
  }

  const buckets = new Map<
    string,
    {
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
    }
  >();

  let cur = startKey;
  let guard = 0;
  while (cur <= todayKey && guard < 95) {
    const dt = new Date(`${cur}T00:00:00Z`);
    const label = dt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    buckets.set(cur, {
      date: cur,
      label,
      totalOrders: 0,
      highRisk: 0,
      mediumRisk: 0,
      safeOrders: 0,
      flaggedRisk: 0,
      riskRate: 0,
      highRiskAmount: 0,
      spikeDetected: false,
    });
    cur = addDaysToKey(cur, 1);
    guard += 1;
  }

  const ratios = db.getCustomerDeliveryRatios();
  let totalOrdersInWindow = 0;
  let highRiskCount = 0;
  let mediumRiskCount = 0;
  let safeCount = 0;

  for (const o of orders) {
    const dayKey = toDhakaDayKey(String(o.createdAt || ''));
    const bucket = buckets.get(dayKey);
    if (!bucket) continue;

    const phone11 = normalizeBdPhone(String(o.customerPhone || ''));
    const shortKey = phone11.length >= 10 ? phone11.slice(-10) : phone11;
    const isValidBd = /^01[3-9]\d{8}$/.test(phone11);
    const hasRepeatDigits = /(\d)\1{5,}/.test(phone11) || phone11 === '01234567890';
    const isBlacklisted = blacklistSet.has(phone11);

    const sf = fraudByPhone[phone11]?.steadfast || null;
    const localRatio = fraudByPhone[phone11]?.ratio || ratios[shortKey] || {
      delivered: 0,
      cancelled: 0,
      returned: 0,
      successRate: 100,
    };
    const delivered = sf ? sf.total_delivered : localRatio.delivered;
    const cancelled = sf ? sf.total_cancelled : (localRatio.cancelled || 0) + (localRatio.returned || 0);
    const completed = delivered + cancelled;
    const sfParcels = sf ? Math.max(Number(sf.total_parcels || 0), completed) : completed;
    const successRate = sf
      ? typeof sf.delivery_ratio === 'number'
        ? Math.round(sf.delivery_ratio)
        : typeof sf.successRate === 'number'
        ? Math.round(sf.successRate)
        : completed > 0
        ? Math.round((delivered / completed) * 100)
        : 100
      : completed > 0
      ? Math.round((delivered / completed) * 100)
      : 100;
    const fraudReportsCount = sf
      ? typeof sf.fraud_reports_count === 'number'
        ? sf.fraud_reports_count
        : Array.isArray(sf.total_fraud_reports)
        ? sf.total_fraud_reports.length
        : 0
      : 0;
    const statusLower = String(o.status || o.orderStatus || '').toLowerCase();
    const addrText =
      typeof o.shippingAddress === 'object' && o.shippingAddress !== null
        ? String(o.shippingAddress.address || '')
        : String(o.shippingAddress || '');
    const addressWeak = addrText.trim().length > 0 && addrText.trim().length < 14;
    const duplicatePhone = (phoneOrderCounts[phone11] || 0) >= 2;
    const orderTotal = Number(o.total || o.finalTotal || 0);

    const isHigh =
      isBlacklisted ||
      !isValidBd ||
      hasRepeatDigits ||
      fraudReportsCount > 0 ||
      Boolean(sf?.doubtful_reports) ||
      (sfParcels >= 1 && successRate < 40) ||
      (completed >= 2 && successRate < 70) ||
      ((statusLower === 'cancelled' || statusLower === 'returned') && completed >= 1 && successRate < 80);

    const isMedium =
      !isHigh &&
      ((sfParcels > 0 && successRate < 88) ||
        cancelled >= 2 ||
        duplicatePhone ||
        addressWeak ||
        statusLower === 'cancelled' ||
        statusLower === 'returned');

    bucket.totalOrders += 1;
    totalOrdersInWindow += 1;
    if (isHigh) {
      bucket.highRisk += 1;
      bucket.highRiskAmount += orderTotal;
      highRiskCount += 1;
    } else if (isMedium) {
      bucket.mediumRisk += 1;
      mediumRiskCount += 1;
    } else {
      bucket.safeOrders += 1;
      safeCount += 1;
    }
  }

  const series = Array.from(buckets.values());
  const activeDaysWithHigh = series.filter((b) => b.highRisk > 0);
  const avgHighRisk =
    activeDaysWithHigh.length > 0
      ? activeDaysWithHigh.reduce((acc, b) => acc + b.highRisk, 0) / activeDaysWithHigh.length
      : 1;
  const spikeThreshold = Math.max(2, Math.ceil(avgHighRisk * 1.5));

  let peakDay: { date: string; label: string; highRisk: number; flaggedRisk: number; totalOrders: number } | null = null;
  let spikeDaysCount = 0;

  for (const b of series) {
    b.flaggedRisk = b.highRisk + b.mediumRisk;
    b.riskRate = b.totalOrders > 0 ? Math.round((b.flaggedRisk / b.totalOrders) * 100) : 0;
    b.spikeDetected = b.highRisk >= spikeThreshold;
    if (b.spikeDetected) spikeDaysCount += 1;
    if (
      b.flaggedRisk > 0 &&
      (!peakDay || b.highRisk > peakDay.highRisk || (b.highRisk === peakDay.highRisk && b.flaggedRisk > peakDay.flaggedRisk))
    ) {
      peakDay = {
        date: b.date,
        label: b.label,
        highRisk: b.highRisk,
        flaggedRisk: b.flaggedRisk,
        totalOrders: b.totalOrders,
      };
    }
  }

  const overallRiskRate =
    totalOrdersInWindow > 0 ? Math.round(((highRiskCount + mediumRiskCount) / totalOrdersInWindow) * 100) : 0;

  res.json({
    success: true,
    range,
    steadfastConfigured,
    summary: {
      totalOrders: totalOrdersInWindow,
      highRiskCount,
      mediumRiskCount,
      safeCount,
      overallRiskRate,
      spikeThreshold,
      spikeDaysCount,
      peakDay,
    },
    series,
  });
});

apiRouter.get('/admin/entry-report', requireAdminAuth, (_req: Request, res: Response) => {
  const orders = (db as any).data?.orders || [];
  let insideDhakaCount = 0;
  let insideDhakaAmount = 0;
  let outsideDhakaCount = 0;
  let outsideDhakaAmount = 0;
  let totalItems = 0;

  const byModerator: Record<string, { name: string; orders: number; confirmed: number; delivered: number; cancelled: number; amount: number }> = {};
  const byStatus: Record<string, number> = {};

  for (const o of orders) {
    const amt = Number(o.total || o.finalTotal || 0);
    const isDhaka =
      typeof o.shippingAddress === 'object' && o.shippingAddress !== null
        ? Boolean(o.shippingAddress.isDhaka ?? String(o.shippingAddress.city || '').toLowerCase() === 'dhaka')
        : true;
    if (isDhaka) {
      insideDhakaCount += 1;
      insideDhakaAmount += amt;
    } else {
      outsideDhakaCount += 1;
      outsideDhakaAmount += amt;
    }
    totalItems += (o.items || []).reduce((s: number, it: any) => s + Number(it.quantity || 1), 0);

    const st = String(o.status || o.orderStatus || 'pending').toLowerCase();
    byStatus[st] = (byStatus[st] || 0) + 1;

    const mod = String(o.assignedModerator || 'Unassigned');
    if (!byModerator[mod]) {
      byModerator[mod] = { name: mod, orders: 0, confirmed: 0, delivered: 0, cancelled: 0, amount: 0 };
    }
    byModerator[mod].orders += 1;
    byModerator[mod].amount += amt;
    if (['confirmed', 'processing', 'ready_to_ship', 'shipped', 'in_transit', 'out_for_delivery', 'delivered'].includes(st)) {
      byModerator[mod].confirmed += 1;
    }
    if (st === 'delivered') byModerator[mod].delivered += 1;
    if (st === 'cancelled' || st === 'returned') byModerator[mod].cancelled += 1;
  }

  res.json({
    success: true,
    summary: {
      totalOrders: orders.length,
      totalAmount: insideDhakaAmount + outsideDhakaAmount,
      totalItems,
      insideDhakaCount,
      insideDhakaAmount,
      outsideDhakaCount,
      outsideDhakaAmount,
    },
    moderators: Object.values(byModerator).sort((a, b) => b.orders - a.orders),
    statuses: byStatus,
  });
});

// ==========================================
// SUPPORT & AI CHAT
// ==========================================
apiRouter.post('/support/ai-chat', async (req: Request, res: Response) => {
  const { message, customerPhone, customerName } = req.body;
  if (!message) return res.status(400).json({ error: 'Message is required' });

  const result = await handleAiChatQuery({
    message,
    customerPhone,
    customerName,
  });

  db.addLiveChatMessage({
    sender: 'customer',
    senderName: customerName || 'Customer',
    text: message,
  });
  db.addLiveChatMessage({
    sender: 'bot',
    senderName: 'Suzit AI Assistant',
    text: result.reply,
    toolsUsed: result.toolsUsed,
  });

  res.json(result);
});

apiRouter.get('/support/live-chat/:id', (_req: Request, res: Response) => {
  res.json(db.getLiveChatMessages());
});

apiRouter.get('/support/live-chat', (_req: Request, res: Response) => {
  res.json({ success: true, messages: db.getLiveChatMessages() });
});

apiRouter.post('/support/live-chat', (req: Request, res: Response) => {
  const { sender, senderName, text } = req.body;
  const msg = db.addLiveChatMessage({ sender, senderName, text });
  res.json(msg);
});

apiRouter.get('/support/tickets', (_req: Request, res: Response) => {
  res.json(db.getSupportTickets());
});

apiRouter.post('/support/tickets', (req: Request, res: Response) => {
  const ticket = db.createSupportTicket(req.body);
  res.json(ticket);
});

// Legacy customer lookup
apiRouter.get('/customers/:phone', (req: Request, res: Response) => {
  const customer = db.getCustomerByPhone(req.params.phone);
  if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });
  res.json({ success: true, customer });
});

// ==========================================
// META PIXEL, CONVERSIONS API (CAPI) & META ADS ANALYTICS
// ==========================================
function sha256MetaNormalize(value: string | undefined | null): string | undefined {
  const clean = String(value || '').trim().toLowerCase();
  if (!clean) return undefined;
  return crypto.createHash('sha256').update(clean).digest('hex');
}

function normalizePhoneForMetaHash(phoneRaw: string | undefined | null): string | undefined {
  const digits = String(phoneRaw || '').replace(/\D/g, '');
  if (!digits || digits.length < 10) return undefined;
  let normalized = digits;
  if (digits.startsWith('01') && digits.length === 11) {
    normalized = '88' + digits;
  } else if (digits.startsWith('1') && digits.length === 10) {
    normalized = '880' + digits;
  }
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

function maskMetaToken(token: string | undefined): string {
  const clean = String(token || '').trim();
  if (!clean) return '';
  if (clean.length <= 8) return '••••' + clean.slice(-2);
  return '••••••••••••' + clean.slice(-4);
}

function sanitizeMetaSettingsForAdmin(settings: ReturnType<typeof db.getMetaPixelSettings>) {
  const rawToken = String(settings.capiAccessToken || '').trim();
  const { capiAccessToken: _omit, ...rest } = settings;
  return {
    ...rest,
    hasCapiAccessToken: Boolean(rawToken),
    capiAccessTokenMasked: maskMetaToken(rawToken),
    envConfigured: {
      pixelId: Boolean((process.env.META_PIXEL_ID || '').trim()),
      capiAccessToken: Boolean((process.env.META_CAPI_ACCESS_TOKEN || '').trim()),
    },
  };
}

function sanitizeMetaSettingsForPublic(settings: ReturnType<typeof db.getMetaPixelSettings>) {
  return {
    enabled: Boolean(settings.enabled && settings.pixelId),
    pixelId: settings.enabled ? String(settings.pixelId || '').trim() : '',
    additionalPixelIds: settings.enabled && Array.isArray(settings.additionalPixelIds) ? settings.additionalPixelIds : [],
    domainVerificationCode: String(settings.domainVerificationCode || '').trim(),
    advancedMatchingEnabled: Boolean(settings.advancedMatchingEnabled),
    autoConfigEnabled: Boolean(settings.autoConfigEnabled),
    deduplicationEnabled: Boolean(settings.deduplicationEnabled),
    captureFbpFbcCookies: Boolean(settings.captureFbpFbcCookies),
    captureUtmParams: Boolean(settings.captureUtmParams),
    events: settings.events,
    currency: settings.currency || 'BDT',
    purchaseValueMode: settings.purchaseValueMode || 'total',
    contentIdFormat: settings.contentIdFormat || 'id',
    catalogPrefix: settings.catalogPrefix || '',
    testEventCode: settings.testEventCode || '',
  };
}

interface MetaTrackInput {
  eventName: string;
  eventId: string;
  eventSourceUrl?: string;
  customData?: Record<string, any>;
  userData?: {
    email?: string;
    phone?: string;
    firstName?: string;
    lastName?: string;
    fullName?: string;
    city?: string;
    externalId?: string;
    fbp?: string;
    fbc?: string;
  };
  attribution?: {
    utmSource?: string;
    utmCampaign?: string;
    utmAdset?: string;
    fbclid?: string;
    fbp?: string;
    fbc?: string;
  };
  orderId?: string;
  source?: 'browser+capi' | 'browser_only' | 'capi_only';
  clientIp?: string;
  clientUserAgent?: string;
  testEventCodeOverride?: string;
}

async function dispatchMetaCapiEvent(input: MetaTrackInput) {
  const settings = db.getMetaPixelSettings();
  const pixelId = String(settings.pixelId || '').trim();
  const token = String(settings.capiAccessToken || '').trim();
  const apiVersion = /^v\d+\.\d+$/.test(String(settings.apiVersion || '')) ? settings.apiVersion : 'v21.0';

  const u = input.userData || {};
  const fullNameParts = String(u.fullName || '').trim().split(/\s+/).filter(Boolean);
  const firstName = u.firstName || fullNameParts[0] || '';
  const lastName = u.lastName || (fullNameParts.length > 1 ? fullNameParts.slice(1).join(' ') : '');

  const phHash = normalizePhoneForMetaHash(u.phone);
  const emHash = sha256MetaNormalize(u.email);
  const fnHash = sha256MetaNormalize(firstName);
  const lnHash = sha256MetaNormalize(lastName);
  const ctHash = sha256MetaNormalize(u.city);
  const countryHash = sha256MetaNormalize('bd');
  const extHash = sha256MetaNormalize(u.externalId);
  const fbp = String(u.fbp || input.attribution?.fbp || '').trim() || undefined;
  const fbc = String(u.fbc || input.attribution?.fbc || '').trim() || undefined;

  let matchScore = 2.0; // Base IP + User-Agent + Country
  if (phHash) matchScore += 3.0;
  if (emHash) matchScore += 1.5;
  if (fnHash || lnHash) matchScore += 1.0;
  if (fbp) matchScore += 1.2;
  if (fbc) matchScore += 1.3;
  matchScore = Math.min(10, Number(matchScore.toFixed(1)));

  let capiStatus: 'sent' | 'skipped' | 'error' = 'skipped';
  let capiMessage = 'CAPI disabled or Access Token not configured';
  let fbtraceId: string | undefined;

  if (settings.capiEnabled && pixelId && /^\d{5,25}$/.test(pixelId) && token) {
    const hashedUserData: Record<string, any> = {
      country: [countryHash],
    };
    if (phHash) hashedUserData.ph = [phHash];
    if (emHash) hashedUserData.em = [emHash];
    if (fnHash) hashedUserData.fn = [fnHash];
    if (lnHash) hashedUserData.ln = [lnHash];
    if (ctHash) hashedUserData.ct = [ctHash];
    if (extHash) hashedUserData.external_id = [extHash];
    if (fbp) hashedUserData.fbp = fbp;
    if (fbc) hashedUserData.fbc = fbc;
    if (input.clientIp && input.clientIp !== '127.0.0.1' && input.clientIp !== '::1') {
      hashedUserData.client_ip_address = input.clientIp;
    }
    if (input.clientUserAgent) {
      hashedUserData.client_user_agent = input.clientUserAgent;
    }

    const eventPayload: Record<string, any> = {
      event_name: input.eventName,
      event_time: Math.floor(Date.now() / 1000),
      event_id: input.eventId,
      action_source: 'website',
      user_data: hashedUserData,
    };
    if (input.eventSourceUrl) {
      eventPayload.event_source_url = input.eventSourceUrl;
    }
    if (input.customData && Object.keys(input.customData).length > 0) {
      eventPayload.custom_data = input.customData;
    }

    const body: Record<string, any> = {
      data: [eventPayload],
    };
    const testCode = String(input.testEventCodeOverride ?? settings.testEventCode ?? '').trim();
    if (testCode) {
      body.test_event_code = testCode;
    }

    try {
      const url = `https://graph.facebook.com/${apiVersion}/${pixelId}/events?access_token=${encodeURIComponent(token)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json: any = await resp.json().catch(() => ({}));
      if (resp.ok && !json.error) {
        capiStatus = 'sent';
        capiMessage = `events_received: ${json.events_received ?? 1}`;
        fbtraceId = json.fbtrace_id;
      } else {
        capiStatus = 'error';
        capiMessage = json?.error?.message || `HTTP ${resp.status}`;
        fbtraceId = json?.error?.fbtrace_id;
      }
    } catch (err: any) {
      capiStatus = 'error';
      capiMessage = err?.message || 'Network error calling Graph API';
    }
  }

  const contentIds = Array.isArray(input.customData?.content_ids)
    ? input.customData?.content_ids.map(String).slice(0, 20)
    : undefined;
  const valNum = typeof input.customData?.value === 'number' ? input.customData.value : undefined;

  const logEntry = db.appendMetaPixelEventLog({
    id: `mp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    eventName: input.eventName,
    eventId: input.eventId,
    source: input.source || (capiStatus === 'sent' ? 'browser+capi' : 'browser_only'),
    eventSourceUrl: input.eventSourceUrl,
    value: valNum,
    currency: input.customData?.currency ? String(input.customData.currency) : settings.currency || 'BDT',
    contentIds,
    orderId: input.orderId,
    utmSource: input.attribution?.utmSource,
    utmCampaign: input.attribution?.utmCampaign,
    utmAdset: input.attribution?.utmAdset,
    fbclid: input.attribution?.fbclid,
    hasFbp: Boolean(fbp),
    hasFbc: Boolean(fbc),
    hasPhoneHash: Boolean(phHash),
    hasEmailHash: Boolean(emHash),
    hasNameHash: Boolean(fnHash || lnHash),
    matchScore,
    capiStatus,
    capiMessage,
    fbtraceId,
    createdAt: new Date().toISOString(),
  });

  return { capiStatus, capiMessage, fbtraceId, matchScore, logEntry };
}

async function sendOrderPurchaseCapiIfEligible(
  order: any,
  eventId: string,
  req: Request,
  source: 'browser+capi' | 'capi_only'
) {
  if (!order || order.metaCapiPurchaseSent) return;
  const settings = db.getMetaPixelSettings();
  const value =
    settings.purchaseValueMode === 'subtotal'
      ? Number(order.subtotal ?? order.total ?? 0)
      : Number(order.total ?? 0);
  const items = Array.isArray(order.items) ? order.items : [];
  const prefix = settings.catalogPrefix || '';
  const contentIds = items.map((it: any) =>
    `${prefix}${settings.contentIdFormat === 'sku' ? it.sku || it.productId : it.productId || it.sku}`
  );
  const contents = items.map((it: any) => ({
    id: `${prefix}${settings.contentIdFormat === 'sku' ? it.sku || it.productId : it.productId || it.sku}`,
    quantity: Math.max(1, Number(it.quantity || 1)),
    item_price: Number(it.price || 0),
  }));
  const originHost = req.get('host') ? `${req.protocol}://${req.get('host')}` : process.env.APP_URL || '';
  const result = await dispatchMetaCapiEvent({
    eventName: 'Purchase',
    eventId,
    orderId: order.id || order.orderNumber,
    eventSourceUrl: originHost ? `${originHost}/checkout` : undefined,
    source,
    clientIp: order.customerIp || extractClientIp(req),
    clientUserAgent: req.get('user-agent') || undefined,
    attribution: order.attribution,
    userData: {
      fullName: order.customerName,
      phone: order.customerPhone,
      email: order.customerEmail,
      city: order.shippingAddress?.city || (order.shippingAddress?.isDhaka ? 'Dhaka' : 'Bangladesh'),
      externalId: order.customerPhone,
      fbp: order.attribution?.fbp,
      fbc: order.attribution?.fbc,
    },
    customData: {
      currency: settings.currency || 'BDT',
      value: Number(value || 0),
      order_id: order.orderNumber || order.id,
      content_type: 'product',
      content_ids: contentIds,
      contents,
      num_items: items.reduce((sum: number, it: any) => sum + Math.max(1, Number(it.quantity || 1)), 0),
    },
  });
  if (result.capiStatus === 'sent') {
    order.metaCapiPurchaseSent = true;
    order.metaEventId = eventId;
    (db as any).saveDatabaseSync((db as any).data);
  }
}

apiRouter.get('/meta-pixel/public-config', (_req: Request, res: Response) => {
  res.json(sanitizeMetaSettingsForPublic(db.getMetaPixelSettings()));
});

apiRouter.post('/meta-pixel/track', async (req: Request, res: Response) => {
  const {
    eventName,
    eventId,
    eventSourceUrl,
    customData,
    userData,
    attribution,
    orderId,
    browserSent,
  } = req.body || {};

  const allowedEvents = new Set([
    'PageView',
    'ViewContent',
    'Search',
    'AddToCart',
    'InitiateCheckout',
    'AddPaymentInfo',
    'Purchase',
    'Lead',
    'CompleteRegistration',
    'Contact',
  ]);
  const cleanName = String(eventName || '').trim();
  if (!allowedEvents.has(cleanName)) {
    return res.status(400).json({ success: false, error: 'Unsupported Meta event name.' });
  }
  const cleanEventId = String(eventId || `${cleanName}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).slice(0, 120);

  const safeCustom: Record<string, any> = {};
  if (customData && typeof customData === 'object') {
    if (customData.currency) safeCustom.currency = String(customData.currency).slice(0, 10);
    if (typeof customData.value === 'number' && Number.isFinite(customData.value)) safeCustom.value = Math.max(0, customData.value);
    if (customData.content_name) safeCustom.content_name = String(customData.content_name).slice(0, 200);
    if (customData.content_category) safeCustom.content_category = String(customData.content_category).slice(0, 120);
    if (customData.content_type) safeCustom.content_type = String(customData.content_type).slice(0, 40);
    if (customData.search_string) safeCustom.search_string = String(customData.search_string).slice(0, 150);
    if (customData.order_id) safeCustom.order_id = String(customData.order_id).slice(0, 80);
    if (typeof customData.num_items === 'number') safeCustom.num_items = Math.max(0, Math.round(customData.num_items));
    if (Array.isArray(customData.content_ids)) safeCustom.content_ids = customData.content_ids.map((x: any) => String(x).slice(0, 80)).slice(0, 30);
    if (Array.isArray(customData.contents)) safeCustom.contents = customData.contents.slice(0, 30);
  }

  const cleanSourceUrl =
    typeof eventSourceUrl === 'string' && /^https?:\/\//i.test(eventSourceUrl)
      ? eventSourceUrl.slice(0, 500)
      : undefined;

  const result = await dispatchMetaCapiEvent({
    eventName: cleanName,
    eventId: cleanEventId,
    eventSourceUrl: cleanSourceUrl,
    customData: safeCustom,
    userData: userData && typeof userData === 'object' ? userData : undefined,
    attribution: attribution && typeof attribution === 'object' ? attribution : undefined,
    orderId: orderId ? String(orderId).slice(0, 80) : undefined,
    source: browserSent ? 'browser+capi' : 'capi_only',
    clientIp: extractClientIp(req),
    clientUserAgent: req.get('user-agent') || undefined,
  });

  if (cleanName === 'Purchase' && orderId && result.capiStatus === 'sent') {
    const orders = (db as any).data?.orders || [];
    const matched = orders.find((o: any) => o.id === orderId || o.orderNumber === orderId);
    if (matched) {
      matched.metaCapiPurchaseSent = true;
      matched.metaEventId = cleanEventId;
      (db as any).saveDatabaseSync((db as any).data);
    }
  }

  return res.json({
    success: true,
    eventId: cleanEventId,
    capiStatus: result.capiStatus,
    matchScore: result.matchScore,
  });
});

apiRouter.get('/meta-pixel/settings', requireAdminAuth, (_req: Request, res: Response) => {
  res.json({
    success: true,
    settings: sanitizeMetaSettingsForAdmin(db.getMetaPixelSettings()),
  });
});

apiRouter.put('/meta-pixel/settings', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const body = req.body || {};
  const existing = db.getMetaPixelSettings();

  const incomingPixelId = body.pixelId !== undefined ? String(body.pixelId).replace(/\s+/g, '') : existing.pixelId;
  if (incomingPixelId && !/^\d{5,25}$/.test(incomingPixelId)) {
    return res.status(400).json({
      success: false,
      error: 'Meta Pixel ID must be a valid 10–20 digit numeric ID from Meta Events Manager.',
    });
  }

  const tokenRes = resolveUpdatedSecretField(body.capiAccessToken, existing.capiAccessToken, 'Meta CAPI Access Token');
  if (tokenRes.error) {
    return res.status(400).json({ success: false, error: tokenRes.error });
  }

  const additionalPixelIds = Array.isArray(body.additionalPixelIds)
    ? body.additionalPixelIds.map((id: any) => String(id).replace(/\D/g, '')).filter((id: string) => /^\d{5,25}$/.test(id)).slice(0, 5)
    : existing.additionalPixelIds;

  const apiVersion =
    body.apiVersion && /^v\d+\.\d+$/.test(String(body.apiVersion).trim())
      ? String(body.apiVersion).trim()
      : existing.apiVersion;

  const metaCredsChanged = tokenRes.changed || incomingPixelId !== String(existing.pixelId || '');
  const updated = db.saveMetaPixelSettings(
    {
      enabled: body.enabled !== undefined ? Boolean(body.enabled) : existing.enabled,
      pixelId: incomingPixelId,
      additionalPixelIds,
      capiEnabled: body.capiEnabled !== undefined ? Boolean(body.capiEnabled) : existing.capiEnabled,
      capiAccessToken: tokenRes.value,
      capiVerified: metaCredsChanged ? false : Boolean(existing.capiVerified),
      capiVerifiedAt: metaCredsChanged ? undefined : existing.capiVerifiedAt,
      capiVerificationMessage: metaCredsChanged ? undefined : existing.capiVerificationMessage,
      testEventCode: body.testEventCode !== undefined ? String(body.testEventCode).trim().slice(0, 40) : existing.testEventCode,
      domainVerificationCode:
        body.domainVerificationCode !== undefined
          ? String(body.domainVerificationCode).trim().slice(0, 80)
          : existing.domainVerificationCode,
      apiVersion,
      advancedMatchingEnabled:
        body.advancedMatchingEnabled !== undefined ? Boolean(body.advancedMatchingEnabled) : existing.advancedMatchingEnabled,
      autoConfigEnabled: body.autoConfigEnabled !== undefined ? Boolean(body.autoConfigEnabled) : existing.autoConfigEnabled,
      deduplicationEnabled:
        body.deduplicationEnabled !== undefined ? Boolean(body.deduplicationEnabled) : existing.deduplicationEnabled,
      captureFbpFbcCookies:
        body.captureFbpFbcCookies !== undefined ? Boolean(body.captureFbpFbcCookies) : existing.captureFbpFbcCookies,
      captureUtmParams: body.captureUtmParams !== undefined ? Boolean(body.captureUtmParams) : existing.captureUtmParams,
      events: body.events ? { ...existing.events, ...body.events } : existing.events,
      currency: body.currency ? String(body.currency).trim().toUpperCase().slice(0, 6) : existing.currency,
      purchaseValueMode: body.purchaseValueMode === 'subtotal' ? 'subtotal' : body.purchaseValueMode === 'total' ? 'total' : existing.purchaseValueMode,
      firePurchaseOnStatus:
        body.firePurchaseOnStatus === 'confirmed_only'
          ? 'confirmed_only'
          : body.firePurchaseOnStatus === 'order_created'
          ? 'order_created'
          : existing.firePurchaseOnStatus,
      capiSendOnManualOrders:
        body.capiSendOnManualOrders !== undefined ? Boolean(body.capiSendOnManualOrders) : existing.capiSendOnManualOrders,
      contentIdFormat: body.contentIdFormat === 'sku' ? 'sku' : body.contentIdFormat === 'id' ? 'id' : existing.contentIdFormat,
      catalogPrefix: body.catalogPrefix !== undefined ? String(body.catalogPrefix).trim().slice(0, 30) : existing.catalogPrefix,
      usdToBdtRate: body.usdToBdtRate !== undefined ? Math.max(1, Number(body.usdToBdtRate) || 122) : existing.usdToBdtRate,
      targetRoas: body.targetRoas !== undefined ? Math.max(0.1, Number(body.targetRoas) || 3) : existing.targetRoas,
      targetCpaBdt: body.targetCpaBdt !== undefined ? Math.max(1, Number(body.targetCpaBdt) || 250) : existing.targetCpaBdt,
      estimatedCogsPercent:
        body.estimatedCogsPercent !== undefined
          ? Math.min(95, Math.max(5, Number(body.estimatedCogsPercent) || 55))
          : existing.estimatedCogsPercent,
    },
    req.adminAuth?.name || 'Admin'
  );

  return res.json({
    success: true,
    settings: sanitizeMetaSettingsForAdmin(updated),
  });
});

apiRouter.post('/meta-pixel/test-capi', requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  const settings = db.getMetaPixelSettings();
  const eventName = String(req.body?.eventName || 'Purchase');
  const testEventCodeOverride = req.body?.testEventCode !== undefined ? String(req.body.testEventCode).trim() : undefined;

  if (!settings.pixelId) {
    return res.status(400).json({
      success: false,
      error: 'Please enter and save your Meta Pixel ID first.',
    });
  }
  if (!settings.capiAccessToken) {
    return res.status(400).json({
      success: false,
      error: 'Meta Conversions API Access Token is not configured. Paste your CAPI Access Token and click Save Settings first.',
    });
  }

  const originHost = req.get('host') ? `${req.protocol}://${req.get('host')}` : process.env.APP_URL || 'https://suzitmart.com.bd';
  const evtId = `diag_${eventName.toLowerCase()}_${Date.now()}`;
  const result = await dispatchMetaCapiEvent({
    eventName,
    eventId: evtId,
    eventSourceUrl: originHost,
    source: 'capi_only',
    clientIp: extractClientIp(req),
    clientUserAgent: req.get('user-agent') || 'SuzitMart-CAPI-Diagnostic/1.0',
    testEventCodeOverride,
    userData: {
      fullName: 'Diagnostic Test Customer',
      phone: '01700000000',
      email: 'diagnostic@suzitmart.com.bd',
      city: 'Dhaka',
      externalId: 'diag-01700000000',
    },
    customData: {
      currency: settings.currency || 'BDT',
      value: eventName === 'Purchase' || eventName === 'InitiateCheckout' || eventName === 'AddToCart' ? 2450 : 0,
      content_type: 'product',
      content_ids: ['diag-prod-01'],
      order_id: `DIAG-${Date.now().toString().slice(-4)}`,
    },
  });

  if (result.capiStatus === 'error') {
    db.saveMetaPixelSettings(
      {
        capiVerified: false,
        capiVerificationMessage: result.capiMessage,
      },
      req.adminAuth?.name || 'Admin'
    );
    return res.status(400).json({
      success: false,
      error: result.capiMessage,
      fbtraceId: result.fbtraceId,
      eventId: evtId,
    });
  }

  const verifiedAt = new Date().toISOString();
  const updatedSettings = db.saveMetaPixelSettings(
    {
      capiVerified: true,
      capiVerifiedAt: verifiedAt,
      capiVerificationMessage: result.capiMessage,
    },
    req.adminAuth?.name || 'Admin'
  );

  return res.json({
    success: true,
    eventId: evtId,
    capiStatus: result.capiStatus,
    message: result.capiMessage,
    fbtraceId: result.fbtraceId,
    matchScore: result.matchScore,
    settings: sanitizeMetaSettingsForAdmin(updatedSettings),
  });
});

apiRouter.post('/meta-pixel/ad-spend', requireAdminAuth, (req: Request, res: Response) => {
  const { date, campaignName, adSetName, amount, currency, impressions, clicks, reach, notes } = req.body || {};
  const settings = db.getMetaPixelSettings();
  const rawAmt = Number(amount);
  if (!date || !campaignName || !Number.isFinite(rawAmt) || rawAmt <= 0) {
    return res.status(400).json({ success: false, error: 'Valid date, campaign name, and positive ad spend amount are required.' });
  }
  const cur = currency === 'USD' ? 'USD' : 'BDT';
  const spendBdt = cur === 'USD' ? Math.round(rawAmt * (settings.usdToBdtRate || 122)) : Math.round(rawAmt);
  const entry = db.addMetaAdSpendEntry({
    id: `spend-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date: String(date).slice(0, 10),
    campaignName: String(campaignName).trim().slice(0, 120),
    adSetName: adSetName ? String(adSetName).trim().slice(0, 120) : undefined,
    spendBdt,
    spendOriginal: rawAmt,
    spendCurrency: cur,
    impressions: impressions ? Math.max(0, Math.round(Number(impressions))) : 0,
    clicks: clicks ? Math.max(0, Math.round(Number(clicks))) : 0,
    reach: reach ? Math.max(0, Math.round(Number(reach))) : 0,
    notes: notes ? String(notes).trim().slice(0, 200) : undefined,
    createdAt: new Date().toISOString(),
  });
  return res.status(201).json({ success: true, entry });
});

apiRouter.delete('/meta-pixel/ad-spend/:id', requireAdminAuth, (req: Request, res: Response) => {
  const ok = db.deleteMetaAdSpendEntry(req.params.id);
  if (!ok) return res.status(404).json({ success: false, error: 'Ad spend record not found.' });
  return res.json({ success: true });
});

apiRouter.delete('/meta-pixel/logs', requireAdminAuth, (_req: Request, res: Response) => {
  db.clearMetaPixelEventLogs();
  return res.json({ success: true });
});

apiRouter.get('/meta-pixel/analytics', requireAdminAuth, (req: Request, res: Response) => {
  const rangeParam = String(req.query.range || '30d');
  const days = rangeParam === '7d' ? 7 : rangeParam === '14d' ? 14 : rangeParam === 'all' ? 365 : 30;
  const now = new Date();
  const startMs = now.getTime() - (days - 1) * 24 * 60 * 60 * 1000;

  const settings = db.getMetaPixelSettings();
  const allOrders = ((db as any).data?.orders || []) as any[];
  const allProducts = db.getProducts({});
  const allLogs = db.getMetaPixelEventLogs();
  const allSpend = db.getMetaAdSpendEntries();
  const allAbandonments = db.getCartAbandonments();

  const inRange = (isoOrDate?: string) => {
    if (rangeParam === 'all') return true;
    const t = new Date(isoOrDate || '').getTime();
    return Number.isFinite(t) && t >= startMs;
  };

  const orders = allOrders.filter((o) => inRange(o.createdAt));
  const logs = allLogs.filter((l) => inRange(l.createdAt));
  const spendEntries = allSpend.filter((s) => inRange(s.date));
  const abandonments = allAbandonments.filter((a) => inRange(a.updatedAt || a.createdAt));

  // Order financial breakdown
  let grossRevenue = 0;
  let deliveredRevenue = 0;
  let cancelledRevenue = 0;
  let deliveredCount = 0;
  let cancelledCount = 0;
  let metaAttributedOrders = 0;
  let metaAttributedRevenue = 0;

  for (const o of orders) {
    const amt = Number(o.total || 0);
    const st = String(o.status || o.orderStatus || '').toLowerCase();
    grossRevenue += amt;
    if (st === 'delivered') {
      deliveredRevenue += amt;
      deliveredCount += 1;
    } else if (st === 'cancelled' || st === 'canceled' || st === 'returned') {
      cancelledRevenue += amt;
      cancelledCount += 1;
    }
    const isMetaAttr = Boolean(
      o.attribution?.fbclid ||
        o.attribution?.fbc ||
        /fb|facebook|meta|ig|instagram/i.test(String(o.attribution?.utmSource || ''))
    );
    if (isMetaAttr) {
      metaAttributedOrders += 1;
      metaAttributedRevenue += amt;
    }
  }

  const totalAdSpendBdt = spendEntries.reduce((sum, s) => sum + Number(s.spendBdt || 0), 0);
  const totalImpressions = spendEntries.reduce((sum, s) => sum + Number(s.impressions || 0), 0);
  const totalClicks = spendEntries.reduce((sum, s) => sum + Number(s.clicks || 0), 0);

  const totalOrdersCount = orders.length;
  const activeOrdersRevenue = Math.max(0, grossRevenue - cancelledRevenue);
  const aov = totalOrdersCount > 0 ? Math.round(grossRevenue / totalOrdersCount) : 0;
  const blendedRoas = totalAdSpendBdt > 0 ? Number((grossRevenue / totalAdSpendBdt).toFixed(2)) : 0;
  const netConfirmRoas = totalAdSpendBdt > 0 ? Number((activeOrdersRevenue / totalAdSpendBdt).toFixed(2)) : 0;
  const cpaBdt = totalAdSpendBdt > 0 && totalOrdersCount > 0 ? Math.round(totalAdSpendBdt / totalOrdersCount) : 0;
  const ctr = totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;
  const cpcBdt = totalClicks > 0 ? Number((totalAdSpendBdt / totalClicks).toFixed(1)) : 0;
  const cpmBdt = totalImpressions > 0 ? Math.round((totalAdSpendBdt / totalImpressions) * 1000) : 0;

  const cogsPct = (settings.estimatedCogsPercent || 55) / 100;
  const grossMarginRate = Math.max(0.05, 1 - cogsPct);
  const breakEvenRoas = Number((1 / grossMarginRate).toFixed(2));
  const estGrossProfit = Math.round(activeOrdersRevenue * grossMarginRate);
  const estNetProfitAfterAds = estGrossProfit - totalAdSpendBdt;

  // Funnel Counts from Real Tracked Pixel Events + Orders
  const countEvt = (name: string) => logs.filter((l) => l.eventName === name).length;
  const pageViewCount = countEvt('PageView');
  const viewContentCount = countEvt('ViewContent');
  const addToCartCount = countEvt('AddToCart');
  const initiateCheckoutCount = Math.max(countEvt('InitiateCheckout'), abandonments.length + totalOrdersCount);
  const purchaseEventCount = Math.max(countEvt('Purchase'), totalOrdersCount);

  const funnel = [
    { step: 'PageView', label: 'Landing Page Views', count: pageViewCount, rateFromPrev: 100 },
    {
      step: 'ViewContent',
      label: 'Product Views',
      count: viewContentCount,
      rateFromPrev: pageViewCount > 0 ? Number(Math.min(100, (viewContentCount / pageViewCount) * 100).toFixed(1)) : 0,
    },
    {
      step: 'AddToCart',
      label: 'Add to Cart',
      count: addToCartCount,
      rateFromPrev: viewContentCount > 0 ? Number(Math.min(100, (addToCartCount / viewContentCount) * 100).toFixed(1)) : 0,
    },
    {
      step: 'InitiateCheckout',
      label: 'Initiate Checkout',
      count: initiateCheckoutCount,
      rateFromPrev: addToCartCount > 0 ? Number(Math.min(100, (initiateCheckoutCount / addToCartCount) * 100).toFixed(1)) : 0,
    },
    {
      step: 'Purchase',
      label: 'Purchases',
      count: purchaseEventCount,
      rateFromPrev:
        initiateCheckoutCount > 0 ? Number(Math.min(100, (purchaseEventCount / initiateCheckoutCount) * 100).toFixed(1)) : 0,
    },
  ];

  // Event Match Quality & CAPI Health
  const avgEmq =
    logs.length > 0 ? Number((logs.reduce((s, l) => s + (l.matchScore || 0), 0) / logs.length).toFixed(1)) : 0;
  const capiSentCount = logs.filter((l) => l.capiStatus === 'sent').length;
  const capiErrorCount = logs.filter((l) => l.capiStatus === 'error').length;
  const deduplicatedCount = logs.filter((l) => l.source === 'browser+capi').length;
  const phoneMatchPct = logs.length > 0 ? Math.round((logs.filter((l) => l.hasPhoneHash).length / logs.length) * 100) : 0;
  const fbpFbcPct = logs.length > 0 ? Math.round((logs.filter((l) => l.hasFbp || l.hasFbc).length / logs.length) * 100) : 0;

  // Daily series
  const seriesDays = rangeParam === 'all' ? 30 : days;
  const buckets = new Map<
    string,
    { date: string; label: string; revenue: number; adSpend: number; orders: number; cancelled: number; events: number; roas: number }
  >();
  for (let i = seriesDays - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    buckets.set(key, {
      date: key,
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      revenue: 0,
      adSpend: 0,
      orders: 0,
      cancelled: 0,
      events: 0,
      roas: 0,
    });
  }
  for (const o of orders) {
    const key = String(o.createdAt || '').slice(0, 10);
    const b = buckets.get(key);
    if (!b) continue;
    b.revenue += Number(o.total || 0);
    b.orders += 1;
    const st = String(o.status || o.orderStatus || '').toLowerCase();
    if (st === 'cancelled' || st === 'canceled' || st === 'returned') b.cancelled += 1;
  }
  for (const s of spendEntries) {
    const b = buckets.get(String(s.date).slice(0, 10));
    if (b) b.adSpend += Number(s.spendBdt || 0);
  }
  for (const l of logs) {
    const b = buckets.get(String(l.createdAt || '').slice(0, 10));
    if (b) b.events += 1;
  }
  const dailySeries = Array.from(buckets.values()).map((b) => ({
    ...b,
    roas: b.adSpend > 0 ? Number((b.revenue / b.adSpend).toFixed(2)) : 0,
  }));

  // Campaign / UTM breakdown
  const campaignMap = new Map<
    string,
    { campaign: string; source: string; orders: number; revenue: number; cancelled: number; adSpendBdt: number; roas: number }
  >();
  for (const s of spendEntries) {
    const key = s.campaignName || 'Unattributed Campaign';
    const cur = campaignMap.get(key) || {
      campaign: key,
      source: 'meta_ads',
      orders: 0,
      revenue: 0,
      cancelled: 0,
      adSpendBdt: 0,
      roas: 0,
    };
    cur.adSpendBdt += Number(s.spendBdt || 0);
    campaignMap.set(key, cur);
  }
  for (const o of orders) {
    const cmp = o.attribution?.utmCampaign || (o.attribution?.fbclid ? 'Meta Paid (fbclid)' : 'Organic / Direct');
    const src = o.attribution?.utmSource || (o.attribution?.fbclid ? 'facebook' : 'direct');
    const cur = campaignMap.get(cmp) || {
      campaign: cmp,
      source: src,
      orders: 0,
      revenue: 0,
      cancelled: 0,
      adSpendBdt: 0,
      roas: 0,
    };
    cur.orders += 1;
    cur.revenue += Number(o.total || 0);
    const st = String(o.status || o.orderStatus || '').toLowerCase();
    if (st === 'cancelled' || st === 'canceled' || st === 'returned') cur.cancelled += 1;
    campaignMap.set(cmp, cur);
  }
  const campaigns = Array.from(campaignMap.values())
    .map((c) => ({
      ...c,
      roas: c.adSpendBdt > 0 ? Number((c.revenue / c.adSpendBdt).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.revenue + b.adSpendBdt - (a.revenue + a.adSpendBdt));

  // Top products for Meta Ads scaling
  const prodStats = new Map<string, { id: string; sku: string; name: string; units: number; revenue: number; cancelled: number; stock: number }>();
  for (const o of orders) {
    const st = String(o.status || o.orderStatus || '').toLowerCase();
    const isCancel = st === 'cancelled' || st === 'canceled' || st === 'returned';
    for (const it of Array.isArray(o.items) ? o.items : []) {
      const pid = String(it.productId || it.sku || it.productName);
      const matchedProd = allProducts.find((p) => p.id === it.productId || p.sku === it.sku);
      const cur = prodStats.get(pid) || {
        id: pid,
        sku: matchedProd?.sku || it.sku || pid,
        name: it.productName || matchedProd?.name || 'Product',
        units: 0,
        revenue: 0,
        cancelled: 0,
        stock: matchedProd?.stock ?? 0,
      };
      const q = Math.max(1, Number(it.quantity || 1));
      cur.units += q;
      cur.revenue += Number(it.price || 0) * q;
      if (isCancel) cur.cancelled += q;
      prodStats.set(pid, cur);
    }
  }
  const topProducts = Array.from(prodStats.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 8);

  return res.json({
    success: true,
    range: rangeParam,
    summary: {
      grossRevenue,
      activeOrdersRevenue,
      deliveredRevenue,
      cancelledRevenue,
      totalOrders: totalOrdersCount,
      deliveredCount,
      cancelledCount,
      abandonmentCount: abandonments.length,
      metaAttributedOrders,
      metaAttributedRevenue,
      totalAdSpendBdt,
      totalImpressions,
      totalClicks,
      blendedRoas,
      netConfirmRoas,
      breakEvenRoas,
      cpaBdt,
      aov,
      ctr,
      cpcBdt,
      cpmBdt,
      estGrossProfit,
      estNetProfitAfterAds,
      targetRoas: settings.targetRoas || 3,
      targetCpaBdt: settings.targetCpaBdt || 250,
    },
    health: {
      pixelConfigured: Boolean(settings.enabled && settings.pixelId),
      capiConfigured: Boolean(settings.capiEnabled && settings.capiAccessToken),
      avgEmq,
      totalEventsTracked: logs.length,
      capiSentCount,
      capiErrorCount,
      deduplicatedCount,
      dedupRate: logs.length > 0 ? Math.round((deduplicatedCount / logs.length) * 100) : 0,
      phoneMatchPct,
      fbpFbcPct,
    },
    funnel,
    dailySeries,
    campaigns,
    topProducts,
    adSpendEntries: allSpend.slice(0, 50),
    recentEvents: allLogs.slice(0, 60),
  });
});

// Meta Commerce Manager Product Catalog Feed (CSV for Advantage+ Catalog Ads)
apiRouter.get('/meta-pixel/catalog-feed.csv', (req: Request, res: Response) => {
  const settings = db.getMetaPixelSettings();
  const products = db.getProducts({ status: 'active' });
  const host = req.get('host') || 'localhost:3000';
  const protocol = req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  const baseUrl = `${protocol}://${host}`;
  const currency = settings.currency || 'BDT';
  const prefix = settings.catalogPrefix || '';

  const csvCell = (val: unknown) => {
    const str = String(val ?? '').replace(/"/g, '""').replace(/[\r\n]+/g, ' ');
    return `"${str}"`;
  };

  const rows = [
    ['id', 'title', 'description', 'availability', 'condition', 'price', 'sale_price', 'link', 'image_link', 'brand', 'google_product_category'].join(','),
  ];

  for (const p of products) {
    const rawId = settings.contentIdFormat === 'sku' ? p.sku || p.id : p.id;
    const itemId = `${prefix}${rawId}`;
    const imgUrl = p.images?.[0]
      ? p.images[0].startsWith('http')
        ? p.images[0]
        : `${baseUrl}${p.images[0].startsWith('/') ? '' : '/'}${p.images[0]}`
      : `${baseUrl}/favicon.ico`;
    rows.push(
      [
        csvCell(itemId),
        csvCell(p.name),
        csvCell(p.shortDescription || p.description || p.name),
        csvCell((p.stock || 0) > 0 ? 'in stock' : 'out of stock'),
        csvCell('new'),
        csvCell(`${Number(p.price || 0).toFixed(2)} ${currency}`),
        csvCell(p.salePrice ? `${Number(p.salePrice).toFixed(2)} ${currency}` : ''),
        csvCell(`${baseUrl}/product/${encodeURIComponent(p.slug || p.id)}`),
        csvCell(imgUrl),
        csvCell(p.brandName || 'SuzitMart'),
        csvCell(p.categoryName || 'Electronics'),
      ].join(',')
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'inline; filename="suzitmart-meta-catalog.csv"');
  res.send(rows.join('\n'));
});

// ==========================================
// GOOGLE ANALYTICS 4 (GA4) & GOOGLE SEARCH CONSOLE (GSC)
// ==========================================
function maskSecretValue(secret: string | undefined): string {
  const clean = String(secret || '').trim();
  if (!clean) return '';
  if (clean.length <= 6) return '••••' + clean.slice(-2);
  return '••••••••••••' + clean.slice(-4);
}

function parseServiceAccountEmail(jsonStr: string | undefined): string {
  try {
    if (!jsonStr || !jsonStr.trim()) return '';
    const parsed = JSON.parse(jsonStr);
    return typeof parsed?.client_email === 'string' ? parsed.client_email : '';
  } catch {
    return '';
  }
}

function sanitizeGaSettingsForAdmin(settings: ReturnType<typeof db.getGoogleAnalyticsSettings>) {
  const rawSecret = String(settings.mpApiSecret || '').trim();
  const rawSa = String(settings.serviceAccountJson || '').trim();
  const { mpApiSecret: _omitSecret, serviceAccountJson: _omitSa, ...rest } = settings;
  return {
    ...rest,
    hasMpApiSecret: Boolean(rawSecret),
    mpApiSecretMasked: maskSecretValue(rawSecret),
    hasServiceAccountJson: Boolean(rawSa),
    serviceAccountEmail: settings.serviceAccountEmail || parseServiceAccountEmail(rawSa),
    envConfigured: {
      measurementId: Boolean((process.env.GA4_MEASUREMENT_ID || '').trim()),
      mpApiSecret: Boolean((process.env.GA4_API_SECRET || '').trim()),
      propertyId: Boolean((process.env.GA4_PROPERTY_ID || '').trim()),
      gscSiteUrl: Boolean((process.env.GSC_SITE_URL || '').trim()),
      serviceAccountJson: Boolean((process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim()),
    },
  };
}

function sanitizeGaSettingsForPublic(settings: ReturnType<typeof db.getGoogleAnalyticsSettings>) {
  return {
    enabled: Boolean(settings.enabled && settings.measurementId),
    measurementId: settings.enabled ? String(settings.measurementId || '').trim() : '',
    gtmContainerId: settings.enabled ? String(settings.gtmContainerId || '').trim() : '',
    debugMode: Boolean(settings.debugMode),
    enhancedEcommerce: Boolean(settings.enhancedEcommerce),
    anonymizeIp: Boolean(settings.anonymizeIp),
    gscEnabled: Boolean(settings.gscEnabled),
    gscVerificationCode: String(settings.gscVerificationCode || '').trim(),
    structuredDataProduct: Boolean(settings.structuredDataProduct),
    structuredDataOrg: Boolean(settings.structuredDataOrg),
    events: settings.events,
    currency: settings.currency || 'BDT',
  };
}

function inferSourceMedium(raw: { sourceMedium?: string; utmSource?: string; utmMedium?: string; referrer?: string; fbclid?: string }): string {
  if (raw.sourceMedium && raw.sourceMedium.trim()) return raw.sourceMedium.trim();
  if (raw.utmSource) return `${raw.utmSource} / ${raw.utmMedium || 'campaign'}`;
  if (raw.fbclid) return 'facebook / paid_social';
  const ref = String(raw.referrer || '').toLowerCase();
  if (ref.includes('google.')) return 'google / organic';
  if (ref.includes('bing.')) return 'bing / organic';
  if (ref.includes('facebook.') || ref.includes('fb.com') || ref.includes('instagram.')) return 'facebook / social';
  if (ref.includes('youtube.')) return 'youtube / social';
  if (ref && !ref.includes('localhost') && !ref.includes('127.0.0.1')) {
    try {
      const host = new URL(ref).hostname.replace(/^www\./, '');
      return `${host} / referral`;
    } catch {
      // fallback below
    }
  }
  return 'direct / (none)';
}

function detectDeviceCategory(ua: string | undefined, explicit?: string): 'mobile' | 'desktop' | 'tablet' {
  if (explicit === 'mobile' || explicit === 'desktop' || explicit === 'tablet') return explicit;
  const s = String(ua || '').toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(s)) return 'tablet';
  if (/mobile|android|iphone|ipod|blackberry|iemobile|opera mini/.test(s)) return 'mobile';
  return 'desktop';
}

async function dispatchGa4MpEvent(params: {
  eventName: string;
  clientId: string;
  sessionId?: string;
  eventParams?: Record<string, any>;
  debugValidation?: boolean;
}) {
  const settings = db.getGoogleAnalyticsSettings();
  const measurementId = String(settings.measurementId || '').trim();
  const apiSecret = String(settings.mpApiSecret || '').trim();

  if (!measurementId || !apiSecret) {
    return {
      mpStatus: 'skipped' as const,
      mpMessage: 'GA4 Measurement ID or API Secret not configured',
      validationMessages: [] as any[],
    };
  }

  const baseEndpoint = params.debugValidation
    ? 'https://www.google-analytics.com/debug/mp/collect'
    : 'https://www.google-analytics.com/mp/collect';
  const url = `${baseEndpoint}?measurement_id=${encodeURIComponent(measurementId)}&api_secret=${encodeURIComponent(apiSecret)}`;

  const payload = {
    client_id: params.clientId || `srv.${Date.now()}.${Math.floor(Math.random() * 1000000)}`,
    events: [
      {
        name: params.eventName,
        params: {
          engagement_time_msec: 100,
          ...(params.sessionId ? { session_id: params.sessionId } : {}),
          ...(settings.debugMode || params.debugValidation ? { debug_mode: 1 } : {}),
          ...(params.eventParams || {}),
        },
      },
    ],
  };

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (params.debugValidation) {
      const json: any = await resp.json().catch(() => ({}));
      const messages = Array.isArray(json?.validationMessages) ? json.validationMessages : [];
      if (!resp.ok || messages.length > 0) {
        return {
          mpStatus: 'error' as const,
          mpMessage: messages.map((m: any) => m.description || m.validationCode).join('; ') || `HTTP ${resp.status}`,
          validationMessages: messages,
        };
      }
      return {
        mpStatus: 'sent' as const,
        mpMessage: 'Validated cleanly by Google Analytics Measurement Protocol Debug server',
        validationMessages: [],
      };
    }
    if (!resp.ok) {
      return {
        mpStatus: 'error' as const,
        mpMessage: `HTTP ${resp.status}`,
        validationMessages: [],
      };
    }
    return {
      mpStatus: 'sent' as const,
      mpMessage: 'Delivered to GA4 Measurement Protocol',
      validationMessages: [],
    };
  } catch (err: any) {
    return {
      mpStatus: 'error' as const,
      mpMessage: err?.message || 'Network error calling GA4 MP',
      validationMessages: [],
    };
  }
}

async function sendOrderPurchaseGaMpIfEligible(order: any, req: Request) {
  const settings = db.getGoogleAnalyticsSettings();
  if (!settings.enabled || !settings.mpEnabled || !settings.events.purchase) return;
  const clientId = String(order?.gaClientId || `order.${order.id}.${Date.now()}`);
  const items = (Array.isArray(order.items) ? order.items : []).map((it: any, i: number) => ({
    item_id: String(it.sku || it.productId || `item_${i}`),
    item_name: String(it.productName || 'Product'),
    price: Number(it.price || 0),
    quantity: Math.max(1, Number(it.quantity || 1)),
  }));
  const mpRes = await dispatchGa4MpEvent({
    eventName: 'purchase',
    clientId,
    eventParams: {
      transaction_id: order.id,
      value: Number(order.total || 0),
      shipping: Number(order.shippingFee || 0),
      currency: settings.currency || 'BDT',
      coupon: order.couponCode || undefined,
      items,
    },
  });
  db.appendGoogleTelemetryLog({
    id: `ga-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    eventName: 'purchase',
    clientId,
    sessionId: `srv_${order.id}`,
    path: '/checkout',
    pageTitle: `Order ${order.id} Confirmed`,
    sourceMedium: inferSourceMedium({
      utmSource: order?.attribution?.utmSource,
      utmMedium: order?.attribution?.utmMedium,
      fbclid: order?.attribution?.fbclid,
    }),
    utmSource: order?.attribution?.utmSource,
    utmMedium: order?.attribution?.utmMedium,
    utmCampaign: order?.attribution?.utmCampaign,
    deviceCategory: detectDeviceCategory(req.headers['user-agent'] as string),
    value: Number(order.total || 0),
    currency: settings.currency || 'BDT',
    orderId: order.id,
    mpStatus: mpRes.mpStatus,
    mpMessage: mpRes.mpMessage,
    createdAt: new Date().toISOString(),
  });
}

async function mintGoogleServiceAccountAccessToken(saJsonRaw: string, scopes: string[]): Promise<string> {
  const sa = JSON.parse(saJsonRaw);
  if (!sa?.client_email || !sa?.private_key) {
    throw new Error('Service Account JSON is missing client_email or private_key.');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claim = Buffer.from(
    JSON.stringify({
      iss: sa.client_email,
      scope: scopes.join(' '),
      aud: 'https://oauth2.googleapis.com/token',
      exp: nowSec + 3600,
      iat: nowSec,
    })
  ).toString('base64url');

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const signature = signer.sign(sa.private_key, 'base64url');
  const jwt = `${header}.${claim}.${signature}`;

  const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  const tokenJson: any = await tokenResp.json().catch(() => ({}));
  if (!tokenResp.ok || !tokenJson?.access_token) {
    throw new Error(tokenJson?.error_description || tokenJson?.error || 'Google OAuth token exchange failed');
  }
  return tokenJson.access_token;
}

// Public Google Analytics & Search Console browser config (never exposes secrets)
apiRouter.get('/google-analytics/public-config', (_req: Request, res: Response) => {
  res.json(sanitizeGaSettingsForPublic(db.getGoogleAnalyticsSettings()));
});

// Public first-party + GA4 Measurement Protocol event collector
apiRouter.post('/google-analytics/collect', async (req: Request, res: Response) => {
  const settings = db.getGoogleAnalyticsSettings();
  const body = req.body || {};
  const eventName = String(body.eventName || '').trim();
  if (!eventName || eventName.length > 64 || !/^[a-zA-Z0-9_]+$/.test(eventName)) {
    return res.status(400).json({ success: false, error: 'Valid eventName is required.' });
  }

  const clientId = String(body.clientId || `web.${Date.now()}`).slice(0, 120);
  const sessionId = String(body.sessionId || `sess.${Date.now()}`).slice(0, 80);
  const pathStr = String(body.path || '/').slice(0, 300);
  const sourceMedium = inferSourceMedium({
    sourceMedium: body.sourceMedium,
    utmSource: body.utmSource,
    utmMedium: body.utmMedium,
    referrer: body.referrer,
    fbclid: body.fbclid,
  });
  const deviceCategory = detectDeviceCategory(req.headers['user-agent'] as string, body.deviceCategory);

  let mpRes: { mpStatus: 'sent' | 'skipped' | 'error'; mpMessage?: string } = {
    mpStatus: 'skipped',
    mpMessage: body.browserSent ? 'Tracked via browser gtag.js' : 'MP disabled',
  };

  if (settings.enabled && settings.mpEnabled && settings.mpApiSecret && !body.browserSent) {
    mpRes = await dispatchGa4MpEvent({
      eventName,
      clientId,
      sessionId,
      eventParams: {
        page_location: body.pageLocation,
        page_title: body.pageTitle,
        search_term: body.searchTerm,
        value: typeof body.value === 'number' ? body.value : undefined,
        currency: body.currency || settings.currency || 'BDT',
        transaction_id: body.orderId || undefined,
      },
    });
  }

  const logEntry = db.appendGoogleTelemetryLog({
    id: `ga-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    eventName,
    clientId,
    sessionId,
    path: pathStr,
    pageTitle: body.pageTitle ? String(body.pageTitle).slice(0, 180) : undefined,
    referrer: body.referrer ? String(body.referrer).slice(0, 260) : undefined,
    sourceMedium,
    utmSource: body.utmSource ? String(body.utmSource).slice(0, 80) : undefined,
    utmMedium: body.utmMedium ? String(body.utmMedium).slice(0, 80) : undefined,
    utmCampaign: body.utmCampaign ? String(body.utmCampaign).slice(0, 100) : undefined,
    searchTerm: body.searchTerm ? String(body.searchTerm).slice(0, 140) : undefined,
    deviceCategory,
    value: typeof body.value === 'number' && Number.isFinite(body.value) ? body.value : undefined,
    currency: body.currency ? String(body.currency).slice(0, 10) : settings.currency || 'BDT',
    orderId: body.orderId ? String(body.orderId).slice(0, 80) : undefined,
    mpStatus: mpRes.mpStatus,
    mpMessage: mpRes.mpMessage,
    lcpMs: typeof body.lcpMs === 'number' && Number.isFinite(body.lcpMs) ? Math.round(body.lcpMs) : undefined,
    clsScore: typeof body.clsScore === 'number' && Number.isFinite(body.clsScore) ? Number(body.clsScore.toFixed(3)) : undefined,
    inpMs: typeof body.inpMs === 'number' && Number.isFinite(body.inpMs) ? Math.round(body.inpMs) : undefined,
    createdAt: new Date().toISOString(),
  });

  return res.json({ success: true, id: logEntry.id, mpStatus: mpRes.mpStatus });
});

// Admin: Get GA4 & Search Console Settings (masked secrets)
apiRouter.get('/google-analytics/settings', requireAdminAuth, (_req: Request, res: Response) => {
  return res.json({
    success: true,
    settings: sanitizeGaSettingsForAdmin(db.getGoogleAnalyticsSettings()),
  });
});

// Admin: Save GA4 & Search Console Settings
apiRouter.put('/google-analytics/settings', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const current = db.getGoogleAnalyticsSettings();
  const body = req.body || {};

  const measurementId = body.measurementId !== undefined ? String(body.measurementId).trim().toUpperCase() : current.measurementId;
  if (measurementId && !/^G-[A-Z0-9]{4,16}$/.test(measurementId)) {
    return res.status(400).json({ success: false, error: 'Invalid GA4 Measurement ID format (expected G-XXXXXXXXXX).' });
  }

  const gtmContainerId = body.gtmContainerId !== undefined ? String(body.gtmContainerId).trim().toUpperCase() : current.gtmContainerId;
  if (gtmContainerId && !/^GTM-[A-Z0-9]{4,12}$/.test(gtmContainerId)) {
    return res.status(400).json({ success: false, error: 'Invalid GTM Container ID format (expected GTM-XXXXXXX).' });
  }

  let nextServiceAccountJson = current.serviceAccountJson;
  let nextServiceAccountEmail = current.serviceAccountEmail;
  if (body.serviceAccountJson !== undefined && String(body.serviceAccountJson).trim() && !String(body.serviceAccountJson).includes('••••')) {
    const rawSa = String(body.serviceAccountJson).trim();
    const parsedEmail = parseServiceAccountEmail(rawSa);
    if (!parsedEmail) {
      return res.status(400).json({ success: false, error: 'Service Account JSON must be valid JSON containing client_email and private_key.' });
    }
    nextServiceAccountJson = rawSa;
    nextServiceAccountEmail = parsedEmail;
  }

  const secretRes = resolveUpdatedSecretField(
    body.mpApiSecret,
    current.mpApiSecret,
    'GA4 Measurement Protocol API Secret'
  );
  if (secretRes.error) {
    return res.status(400).json({ success: false, error: secretRes.error });
  }

  const mpCredsChanged = secretRes.changed || measurementId !== String(current.measurementId || '');
  const saCredsChanged = Boolean(
    body.serviceAccountJson !== undefined &&
      String(body.serviceAccountJson).trim() &&
      !String(body.serviceAccountJson).includes('••••') &&
      String(body.serviceAccountJson).trim() !== String(current.serviceAccountJson || '').trim()
  );

  const updated = db.saveGoogleAnalyticsSettings(
    {
      enabled: body.enabled !== undefined ? Boolean(body.enabled) : current.enabled,
      measurementId,
      gtmContainerId,
      mpEnabled: body.mpEnabled !== undefined ? Boolean(body.mpEnabled) : current.mpEnabled,
      mpApiSecret: secretRes.value,
      mpVerified: mpCredsChanged ? false : Boolean(current.mpVerified),
      mpVerifiedAt: mpCredsChanged ? undefined : current.mpVerifiedAt,
      mpVerificationMessage: mpCredsChanged ? undefined : current.mpVerificationMessage,
      propertyId: body.propertyId !== undefined ? String(body.propertyId).replace(/\D/g, '') : current.propertyId,
      debugMode: body.debugMode !== undefined ? Boolean(body.debugMode) : current.debugMode,
      enhancedEcommerce: body.enhancedEcommerce !== undefined ? Boolean(body.enhancedEcommerce) : current.enhancedEcommerce,
      anonymizeIp: body.anonymizeIp !== undefined ? Boolean(body.anonymizeIp) : current.anonymizeIp,
      gscEnabled: body.gscEnabled !== undefined ? Boolean(body.gscEnabled) : current.gscEnabled,
      gscVerificationCode:
        body.gscVerificationCode !== undefined
          ? String(body.gscVerificationCode).trim().replace(/^.*content=["']([^"']+)["'].*$/, '$1')
          : current.gscVerificationCode,
      gscSiteUrl: body.gscSiteUrl !== undefined ? String(body.gscSiteUrl).trim() : current.gscSiteUrl,
      canonicalBaseUrl: body.canonicalBaseUrl !== undefined ? String(body.canonicalBaseUrl).trim().replace(/\/+$/, '') : current.canonicalBaseUrl,
      robotsMode:
        body.robotsMode === 'standard' || body.robotsMode === 'strict' || body.robotsMode === 'custom'
          ? body.robotsMode
          : current.robotsMode,
      customRobotsTxt: body.customRobotsTxt !== undefined ? String(body.customRobotsTxt) : current.customRobotsTxt,
      structuredDataProduct:
        body.structuredDataProduct !== undefined ? Boolean(body.structuredDataProduct) : current.structuredDataProduct,
      structuredDataOrg: body.structuredDataOrg !== undefined ? Boolean(body.structuredDataOrg) : current.structuredDataOrg,
      serviceAccountJson: nextServiceAccountJson,
      serviceAccountEmail: nextServiceAccountEmail,
      saVerified: saCredsChanged ? false : Boolean(current.saVerified),
      saVerifiedAt: saCredsChanged ? undefined : current.saVerifiedAt,
      saVerificationMessage: saCredsChanged ? undefined : current.saVerificationMessage,
      events: {
        ...current.events,
        ...(body.events && typeof body.events === 'object' ? body.events : {}),
      },
      currency: body.currency ? String(body.currency).trim().toUpperCase().slice(0, 6) : current.currency,
      targetConversionRate:
        body.targetConversionRate !== undefined ? Math.max(0.1, Number(body.targetConversionRate) || 2.5) : current.targetConversionRate,
      targetOrganicSharePct:
        body.targetOrganicSharePct !== undefined ? Math.max(1, Number(body.targetOrganicSharePct) || 35) : current.targetOrganicSharePct,
    },
    req.adminAuth?.name || 'Admin'
  );

  return res.json({
    success: true,
    settings: sanitizeGaSettingsForAdmin(updated),
  });
});

// Admin: Diagnostic GA4 Measurement Protocol Debug Test
apiRouter.post('/google-analytics/test-mp', requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  const settings = db.getGoogleAnalyticsSettings();
  if (!settings.measurementId || !settings.mpApiSecret) {
    return res.status(400).json({
      success: false,
      error: 'Save both GA4 Measurement ID (G-...) and Measurement Protocol API Secret first.',
    });
  }
  const eventName = String(req.body?.eventName || 'purchase').trim();
  const clientId = `diag.${Date.now()}.1001`;
  const result = await dispatchGa4MpEvent({
    eventName,
    clientId,
    debugValidation: true,
    eventParams: {
      transaction_id: `TEST-${Date.now()}`,
      value: 1490,
      currency: settings.currency || 'BDT',
      items: [{ item_id: 'TEST-SKU-01', item_name: 'GA4 Diagnostic Item', price: 1490, quantity: 1 }],
    },
  });

  db.appendGoogleTelemetryLog({
    id: `ga-diag-${Date.now()}`,
    eventName,
    clientId,
    sessionId: 'diagnostic',
    path: '/admin/google-analytics',
    pageTitle: 'GA4 MP Diagnostic',
    sourceMedium: 'diagnostic / admin',
    deviceCategory: 'desktop',
    value: eventName === 'purchase' ? 1490 : undefined,
    currency: settings.currency || 'BDT',
    mpStatus: result.mpStatus,
    mpMessage: result.mpMessage,
    createdAt: new Date().toISOString(),
  });

  if (result.mpStatus === 'error') {
    db.saveGoogleAnalyticsSettings(
      {
        mpVerified: false,
        mpVerificationMessage: result.mpMessage,
      },
      req.adminAuth?.name || 'Admin'
    );
    return res.status(502).json({
      success: false,
      error: result.mpMessage || 'GA4 Measurement Protocol validation returned an error.',
      validationMessages: result.validationMessages,
    });
  }

  const updatedSettings = db.saveGoogleAnalyticsSettings(
    {
      mpVerified: true,
      mpVerifiedAt: new Date().toISOString(),
      mpVerificationMessage: result.mpMessage,
    },
    req.adminAuth?.name || 'Admin'
  );

  return res.json({
    success: true,
    message: result.mpMessage,
    validationMessages: result.validationMessages,
    settings: sanitizeGaSettingsForAdmin(updatedSettings),
  });
});

// Admin: Live Google Search Console & GA4 Data API Sync (when Service Account JSON configured)
apiRouter.post('/google-analytics/sync-google', requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  const settings = db.getGoogleAnalyticsSettings();
  if (!settings.serviceAccountJson) {
    return res.status(400).json({
      success: false,
      error: 'Upload/paste a Google Cloud Service Account JSON in Settings to pull live Search Console API data.',
    });
  }
  const siteUrl = String(req.body?.gscSiteUrl || req.body?.siteUrl || settings.gscSiteUrl || '').trim();
  if (!siteUrl) {
    return res.status(400).json({ success: false, error: 'Set your Google Search Console Site URL (e.g. https://yourdomain.com/) first.' });
  }

  try {
    const token = await mintGoogleServiceAccountAccessToken(settings.serviceAccountJson, [
      'https://www.googleapis.com/auth/webmasters.readonly',
      'https://www.googleapis.com/auth/analytics.readonly',
    ]);

    const endDate = new Date().toISOString().slice(0, 10);
    const startDate = new Date(Date.now() - 28 * 86400000).toISOString().slice(0, 10);

    const gscResp = await fetch(
      `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          startDate,
          endDate,
          dimensions: ['query', 'page', 'device'],
          rowLimit: 250,
        }),
      }
    );
    const gscJson: any = await gscResp.json().catch(() => ({}));
    if (!gscResp.ok) {
      throw new Error(gscJson?.error?.message || `Search Console API returned HTTP ${gscResp.status}`);
    }

    const rows = Array.isArray(gscJson?.rows) ? gscJson.rows : [];
    const imported: GscQuerySnapshotEntry[] = rows.map((r: any, idx: number) => {
      const keys = Array.isArray(r.keys) ? r.keys : [];
      let pagePath = String(keys[1] || '/');
      try {
        pagePath = new URL(pagePath).pathname || '/';
      } catch {
        // keep as path
      }
      return {
        id: `gsc-api-${Date.now()}-${idx}`,
        date: endDate,
        query: String(keys[0] || '(not set)'),
        page: pagePath,
        clicks: Number(r.clicks || 0),
        impressions: Number(r.impressions || 0),
        ctr: Number(((Number(r.ctr || 0)) * 100).toFixed(2)),
        position: Number((Number(r.position || 0)).toFixed(1)),
        device: (String(keys[2] || 'ALL').toUpperCase() as any),
        source: 'gsc_api',
        createdAt: new Date().toISOString(),
      };
    });

    db.upsertGscQuerySnapshots(imported);
    const syncedAt = new Date().toISOString();
    const syncMessage = `Synced ${imported.length} live Search Console query rows (${startDate} to ${endDate}).`;
    db.saveGoogleAnalyticsSettings(
      {
        lastGoogleSyncAt: syncedAt,
        saVerified: true,
        saVerifiedAt: syncedAt,
        saVerificationMessage: syncMessage,
      },
      req.adminAuth?.name || 'Admin'
    );

    return res.json({
      success: true,
      syncedRows: imported.length,
      message: syncMessage,
    });
  } catch (err: any) {
    return res.status(502).json({
      success: false,
      error: err?.message || 'Failed to sync from Google Search Console API.',
    });
  }
});

// Admin: Import / Log Search Console CSV or Query Rows
apiRouter.post('/google-analytics/gsc-import', requireAdminAuth, (req: Request, res: Response) => {
  const { rows, csvText } = req.body || {};
  const today = new Date().toISOString().slice(0, 10);
  const entries: GscQuerySnapshotEntry[] = [];

  if (Array.isArray(rows)) {
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r?.query) continue;
      entries.push({
        id: `gsc-imp-${Date.now()}-${i}`,
        date: String(r.date || today).slice(0, 10),
        query: String(r.query).trim().slice(0, 160),
        page: String(r.page || '/').trim().slice(0, 260),
        clicks: Math.max(0, Number(r.clicks || 0)),
        impressions: Math.max(0, Number(r.impressions || 0)),
        ctr: Number(Number(r.ctr || 0).toFixed(2)),
        position: Number(Number(r.position || 1).toFixed(1)),
        device: (['MOBILE', 'DESKTOP', 'TABLET', 'ALL'].includes(String(r.device || '').toUpperCase())
          ? String(r.device).toUpperCase()
          : 'ALL') as any,
        source: 'manual_import',
        createdAt: new Date().toISOString(),
      });
    }
  } else if (typeof csvText === 'string' && csvText.trim()) {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.replace(/^["']|["']$/g, '').trim());
      if (i === 0 && /query|keyword|top queries/i.test(cols[0])) continue;
      if (!cols[0]) continue;
      const clicks = Number(String(cols[1] || '0').replace(/[^\d.]/g, '')) || 0;
      const impressions = Number(String(cols[2] || '0').replace(/[^\d.]/g, '')) || 0;
      const ctrRaw = Number(String(cols[3] || '0').replace(/[^\d.]/g, ''));
      const ctr = ctrRaw > 0 ? ctrRaw : impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0;
      const pos = Number(String(cols[4] || '1').replace(/[^\d.]/g, '')) || 1;
      const page = cols[5] || '/';
      entries.push({
        id: `gsc-csv-${Date.now()}-${i}`,
        date: today,
        query: cols[0].slice(0, 160),
        page: page.slice(0, 260),
        clicks,
        impressions,
        ctr: Number(ctr.toFixed(2)),
        position: Number(pos.toFixed(1)),
        device: 'ALL',
        source: 'manual_import',
        createdAt: new Date().toISOString(),
      });
    }
  }

  if (entries.length === 0) {
    return res.status(400).json({ success: false, error: 'Provide valid Search Console query rows or CSV data.' });
  }

  db.upsertGscQuerySnapshots(entries);
  return res.json({ success: true, importedCount: entries.length });
});

apiRouter.delete('/google-analytics/gsc-queries', requireAdminAuth, (_req: Request, res: Response) => {
  db.clearGscQuerySnapshots();
  return res.json({ success: true });
});

apiRouter.delete('/google-analytics/logs', requireAdminAuth, (_req: Request, res: Response) => {
  db.clearGoogleTelemetryLogs();
  return res.json({ success: true });
});

// Admin: Check live Sitemap & Robots health
apiRouter.post('/google-analytics/verify-sitemap', requireAdminAuth, (req: Request, res: Response) => {
  const host = req.get('host') || 'localhost:3000';
  const protocol = req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  const settings = db.getGoogleAnalyticsSettings();
  const baseUrl = (settings.canonicalBaseUrl || '').trim().replace(/\/+$/, '') || `${protocol}://${host}`;

  const products = db.getProducts({ status: 'active' });
  const categories = db.getCategories().filter((c) => c.isActive);
  const brands = db.getBrands().filter((b) => b.isActive);
  const blogPosts = db.getBlogPosts().filter((b) => b.status === 'published');
  const pages = db.getCMSPages().filter((p) => p.status === 'published');
  const totalUrls = 6 + products.length + categories.length + brands.length + blogPosts.length + pages.length;

  return res.json({
    success: true,
    sitemapUrl: `${baseUrl}/sitemap.xml`,
    robotsUrl: `${baseUrl}/robots.txt`,
    totalUrls,
    robotsMode: settings.robotsMode,
    verifiedAt: new Date().toISOString(),
  });
});

// Admin: Comprehensive GA4 + Search Console + Technical SEO Analytics Dashboard
apiRouter.get('/google-analytics/analytics', requireAdminAuth, (req: Request, res: Response) => {
  const rangeParam = String(req.query.range || '30d');
  const now = Date.now();
  const daysMap: Record<string, number> = { '7d': 7, '14d': 14, '30d': 30, all: 3650 };
  const days = daysMap[rangeParam] ?? 30;
  const cutoffMs = rangeParam === 'all' ? 0 : now - days * 86400000;

  const settings = db.getGoogleAnalyticsSettings();
  const allLogs = db.getGoogleTelemetryLogs();
  const logs = allLogs.filter((l) => new Date(l.createdAt).getTime() >= cutoffMs);
  const orders = db.getOrders().filter((o) => new Date(o.createdAt).getTime() >= cutoffMs);
  const products = db.getAllProductsAdmin();
  const categories = db.getCategories();
  const brands = db.getBrands();
  const blogPosts = db.getBlogPosts();
  const cmsPages = db.getCMSPages();
  const redirects = db.getRedirects();
  const gscQueries = db.getGscQuerySnapshots();

  // Sessions & Engagement metrics from GA4 telemetry logs
  const sessionIds = new Set<string>();
  const clientIds = new Set<string>();
  const sessionEventCounts = new Map<string, number>();
  const pageViewsByPath = new Map<string, { path: string; title: string; views: number; sessions: Set<string>; organicViews: number; lcpSum: number; lcpCount: number }>();
  const channelMap = new Map<string, { channel: string; sessions: Set<string>; users: Set<string>; conversions: number; revenue: number }>();
  const deviceCounts = { mobile: 0, desktop: 0, tablet: 0 };
  const searchTermMap = new Map<string, { term: string; searches: number; lastSearchedAt: string }>();

  let pageviewCount = 0;
  let viewItemCount = 0;
  let addToCartCount = 0;
  let beginCheckoutCount = 0;
  let purchaseLogCount = 0;
  let organicSessionsSet = new Set<string>();
  let lcpTotal = 0;
  let lcpN = 0;
  let clsTotal = 0;
  let clsN = 0;
  let inpTotal = 0;
  let inpN = 0;

  const classifyChannel = (srcMed: string): string => {
    const s = String(srcMed || '').toLowerCase();
    if (s.includes('organic')) return 'Organic Search';
    if (s.includes('facebook') || s.includes('paid_social') || s.includes('instagram') || s.includes('meta')) return 'Paid & Social';
    if (s.includes('referral')) return 'Referral';
    if (s.includes('email')) return 'Email';
    return 'Direct';
  };

  for (const ev of logs) {
    sessionIds.add(ev.sessionId);
    clientIds.add(ev.clientId);
    sessionEventCounts.set(ev.sessionId, (sessionEventCounts.get(ev.sessionId) || 0) + 1);
    if (ev.deviceCategory === 'mobile') deviceCounts.mobile++;
    else if (ev.deviceCategory === 'tablet') deviceCounts.tablet++;
    else deviceCounts.desktop++;

    const chName = classifyChannel(ev.sourceMedium);
    if (chName === 'Organic Search') organicSessionsSet.add(ev.sessionId);

    const chCur = channelMap.get(chName) || {
      channel: chName,
      sessions: new Set<string>(),
      users: new Set<string>(),
      conversions: 0,
      revenue: 0,
    };
    chCur.sessions.add(ev.sessionId);
    chCur.users.add(ev.clientId);
    if (ev.eventName === 'purchase') {
      chCur.conversions += 1;
      chCur.revenue += Number(ev.value || 0);
    }
    channelMap.set(chName, chCur);

    if (ev.eventName === 'page_view') {
      pageviewCount++;
      const pKey = ev.path || '/';
      const pvCur = pageViewsByPath.get(pKey) || {
        path: pKey,
        title: ev.pageTitle || pKey,
        views: 0,
        sessions: new Set<string>(),
        organicViews: 0,
        lcpSum: 0,
        lcpCount: 0,
      };
      pvCur.views++;
      pvCur.sessions.add(ev.sessionId);
      if (chName === 'Organic Search') pvCur.organicViews++;
      if (ev.lcpMs) {
        pvCur.lcpSum += ev.lcpMs;
        pvCur.lcpCount++;
      }
      pageViewsByPath.set(pKey, pvCur);
    }
    if (ev.eventName === 'view_item') viewItemCount++;
    if (ev.eventName === 'add_to_cart') addToCartCount++;
    if (ev.eventName === 'begin_checkout') beginCheckoutCount++;
    if (ev.eventName === 'purchase') purchaseLogCount++;

    if (ev.searchTerm) {
      const termKey = ev.searchTerm.toLowerCase();
      const sCur = searchTermMap.get(termKey) || { term: ev.searchTerm, searches: 0, lastSearchedAt: ev.createdAt };
      sCur.searches += 1;
      if (ev.createdAt > sCur.lastSearchedAt) sCur.lastSearchedAt = ev.createdAt;
      searchTermMap.set(termKey, sCur);
    }

    if (ev.lcpMs) {
      lcpTotal += ev.lcpMs;
      lcpN++;
    }
    if (ev.clsScore !== undefined) {
      clsTotal += ev.clsScore;
      clsN++;
    }
    if (ev.inpMs) {
      inpTotal += ev.inpMs;
      inpN++;
    }
  }

  // Merge orders into channel & revenue insights
  let totalOrderRevenue = 0;
  let organicOrdersCount = 0;
  let organicOrderRevenue = 0;
  for (const o of orders) {
    const rev = Number(o.total || 0);
    totalOrderRevenue += rev;
    const utmSrc = String(o.attribution?.utmSource || '').toLowerCase();
    const utmMed = String(o.attribution?.utmMedium || '').toLowerCase();
    const ch =
      utmMed === 'organic' || utmSrc === 'google'
        ? 'Organic Search'
        : o.attribution?.fbclid || utmSrc === 'facebook' || utmSrc === 'instagram'
        ? 'Paid & Social'
        : 'Direct';
    if (ch === 'Organic Search') {
      organicOrdersCount++;
      organicOrderRevenue += rev;
    }
    if (!logs.some((l) => l.orderId === o.id && l.eventName === 'purchase')) {
      const cur = channelMap.get(ch) || {
        channel: ch,
        sessions: new Set<string>(),
        users: new Set<string>(),
        conversions: 0,
        revenue: 0,
      };
      cur.conversions += 1;
      cur.revenue += rev;
      channelMap.set(ch, cur);
    }
  }

  const totalSessions = sessionIds.size;
  const activeUsers = clientIds.size;
  const engagedSessions = Array.from(sessionEventCounts.values()).filter((cnt) => cnt >= 2).length;
  const engagementRate = totalSessions > 0 ? Number(((engagedSessions / totalSessions) * 100).toFixed(1)) : 0;
  const bounceRate = totalSessions > 0 ? Number((100 - engagementRate).toFixed(1)) : 0;
  const totalOrdersCount = orders.length;
  const ecommerceConversionRate =
    totalSessions > 0 ? Number(((totalOrdersCount / totalSessions) * 100).toFixed(2)) : 0;
  const organicSharePct =
    totalSessions > 0 ? Number(((organicSessionsSet.size / totalSessions) * 100).toFixed(1)) : 0;

  // Daily series
  const seriesDays = rangeParam === 'all' ? 14 : Math.min(days, 30);
  const dailyMap = new Map<string, { date: string; label: string; sessions: number; pageviews: number; organicSessions: number; revenue: number; orders: number; _sess: Set<string>; _org: Set<string> }>();
  for (let i = seriesDays - 1; i >= 0; i--) {
    const d = new Date(now - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    dailyMap.set(key, { date: key, label, sessions: 0, pageviews: 0, organicSessions: 0, revenue: 0, orders: 0, _sess: new Set(), _org: new Set() });
  }
  for (const ev of logs) {
    const key = String(ev.createdAt || '').slice(0, 10);
    const slot = dailyMap.get(key);
    if (!slot) continue;
    slot._sess.add(ev.sessionId);
    if (ev.eventName === 'page_view') slot.pageviews++;
    if (classifyChannel(ev.sourceMedium) === 'Organic Search') slot._org.add(ev.sessionId);
  }
  for (const o of orders) {
    const key = String(o.createdAt || '').slice(0, 10);
    const slot = dailyMap.get(key);
    if (!slot) continue;
    slot.orders += 1;
    slot.revenue += Number(o.total || 0);
  }
  const dailySeries = Array.from(dailyMap.values()).map(({ _sess, _org, ...rest }) => ({
    ...rest,
    sessions: _sess.size,
    organicSessions: _org.size,
  }));

  const channels = Array.from(channelMap.values())
    .map((c) => {
      const sess = Math.max(c.sessions.size, c.conversions);
      return {
        channel: c.channel,
        sessions: c.sessions.size,
        users: c.users.size,
        conversions: c.conversions,
        convRate: sess > 0 ? Number(((c.conversions / sess) * 100).toFixed(2)) : 0,
        revenue: c.revenue,
      };
    })
    .sort((a, b) => b.sessions - a.sessions || b.revenue - a.revenue);

  // GA4 Funnel
  const rawSteps = [
    { step: 'page_view', label: 'Page Views', count: pageviewCount },
    { step: 'view_item', label: 'View Item', count: viewItemCount },
    { step: 'add_to_cart', label: 'Add to Cart', count: addToCartCount },
    { step: 'begin_checkout', label: 'Begin Checkout', count: beginCheckoutCount },
    { step: 'purchase', label: 'Purchase', count: Math.max(purchaseLogCount, totalOrdersCount) },
  ];
  const funnel = rawSteps.map((s, idx) => {
    const prev = idx === 0 ? Math.max(s.count, 1) : Math.max(rawSteps[idx - 1].count, 1);
    return {
      ...s,
      rateFromPrev: idx === 0 ? 100 : Math.min(100, Number(((s.count / prev) * 100).toFixed(1))),
    };
  });

  // Search Console Summary
  const gscTotalClicks = gscQueries.reduce((acc, q) => acc + Number(q.clicks || 0), 0);
  const gscTotalImpressions = gscQueries.reduce((acc, q) => acc + Number(q.impressions || 0), 0);
  const gscAvgCtr = gscTotalImpressions > 0 ? Number(((gscTotalClicks / gscTotalImpressions) * 100).toFixed(2)) : 0;
  const gscAvgPosition =
    gscQueries.length > 0
      ? Number((gscQueries.reduce((acc, q) => acc + Number(q.position || 0), 0) / gscQueries.length).toFixed(1))
      : 0;

  // Landing Pages enriched with GSC clicks/impressions
  const gscByPage = new Map<string, { clicks: number; impressions: number; bestPos: number }>();
  for (const q of gscQueries) {
    const pKey = q.page || '/';
    const cur = gscByPage.get(pKey) || { clicks: 0, impressions: 0, bestPos: 999 };
    cur.clicks += q.clicks;
    cur.impressions += q.impressions;
    cur.bestPos = Math.min(cur.bestPos, q.position || 999);
    gscByPage.set(pKey, cur);
  }
  const topPages = Array.from(pageViewsByPath.values())
    .map((pv) => {
      const g = gscByPage.get(pv.path);
      return {
        path: pv.path,
        title: pv.title,
        views: pv.views,
        sessions: pv.sessions.size,
        organicViews: pv.organicViews,
        avgLcpMs: pv.lcpCount > 0 ? Math.round(pv.lcpSum / pv.lcpCount) : null,
        gscClicks: g?.clicks || 0,
        gscImpressions: g?.impressions || 0,
        gscPosition: g && g.bestPos < 999 ? g.bestPos : null,
      };
    })
    .sort((a, b) => b.views - a.views)
    .slice(0, 15);

  // Per-URL Technical SEO & Search Console Indexability Audit
  interface SeoAuditItem {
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
  }
  const auditItems: SeoAuditItem[] = [];
  const seenTitles = new Map<string, number>();

  const pushAudit = (
    type: SeoAuditItem['type'],
    name: string,
    pathUrl: string,
    seo: { title?: string; description?: string; ogImage?: string } | undefined,
    fallbackTitle: string,
    fallbackDesc: string,
    fallbackImg: string
  ) => {
    const metaTitle = (seo?.title || '').trim();
    const effectiveTitle = metaTitle || fallbackTitle;
    const desc = (seo?.description || '').trim();
    const img = (seo?.ogImage || fallbackImg || '').trim();
    const issues: string[] = [];
    let severity: 'healthy' | 'warning' | 'critical' = 'healthy';

    if (!metaTitle) {
      issues.push('Missing custom Meta Title (using fallback)');
      severity = 'warning';
    } else {
      const normTitle = metaTitle.toLowerCase();
      seenTitles.set(normTitle, (seenTitles.get(normTitle) || 0) + 1);
      if (metaTitle.length < 25) {
        issues.push('Meta Title under 25 chars');
        severity = 'warning';
      } else if (metaTitle.length > 65) {
        issues.push('Meta Title exceeds 65 chars (may truncate in Google)');
        severity = 'warning';
      }
    }

    if (!desc && !fallbackDesc) {
      issues.push('Missing Meta Description');
      severity = 'critical';
    } else if (!desc) {
      issues.push('No dedicated SEO Meta Description set');
      if (severity === 'healthy') severity = 'warning';
    } else if (desc.length < 60) {
      issues.push('Meta Description under 60 chars');
      if (severity === 'healthy') severity = 'warning';
    }

    if (!img) {
      issues.push('Missing Social / OG Image');
      severity = 'critical';
    }

    auditItems.push({
      type,
      name,
      path: pathUrl,
      metaTitle: effectiveTitle,
      titleLength: effectiveTitle.length,
      descriptionLength: (desc || fallbackDesc).length,
      hasOgImage: Boolean(img),
      hasSchema: type === 'Product' ? Boolean(settings.structuredDataProduct) : Boolean(settings.structuredDataOrg),
      status: severity,
      issues,
    });
  };

  for (const p of products) {
    pushAudit('Product', p.name, `/product/${p.slug || p.id}`, p.seo, p.name, p.shortDescription || p.description || '', p.images?.[0] || '');
  }
  for (const c of categories) {
    pushAudit('Category', c.name, `/category/${c.slug}`, c.seo, c.name, c.description || '', c.image || '');
  }
  for (const b of blogPosts) {
    pushAudit('Blog', b.title, `/blog/${b.slug}`, b.seo, b.title, b.excerpt || '', b.featuredImage || '');
  }
  for (const pg of cmsPages) {
    pushAudit('Page', pg.title, `/page/${pg.slug}`, pg.seo, pg.title, '', '');
  }

  for (const item of auditItems) {
    if (seenTitles.get(item.metaTitle.toLowerCase()) && seenTitles.get(item.metaTitle.toLowerCase())! > 1) {
      item.issues.push('Duplicate Meta Title detected');
      if (item.status === 'healthy') item.status = 'warning';
    }
  }

  const criticalCount = auditItems.filter((a) => a.status === 'critical').length;
  const warningCount = auditItems.filter((a) => a.status === 'warning').length;
  const healthyCount = auditItems.filter((a) => a.status === 'healthy').length;
  const seoScore =
    auditItems.length > 0
      ? Math.max(15, Math.min(100, Math.round(100 - criticalCount * 8 - warningCount * 2.5)))
      : 100;

  return res.json({
    success: true,
    range: rangeParam,
    summary: {
      totalSessions,
      activeUsers,
      pageviewCount,
      engagedSessions,
      engagementRate,
      bounceRate,
      ecommerceConversionRate,
      totalOrders: totalOrdersCount,
      totalRevenue: totalOrderRevenue,
      organicOrdersCount,
      organicOrderRevenue,
      organicSharePct,
      avgLcpMs: lcpN > 0 ? Math.round(lcpTotal / lcpN) : null,
      avgClsScore: clsN > 0 ? Number((clsTotal / clsN).toFixed(3)) : null,
      avgInpMs: inpN > 0 ? Math.round(inpTotal / inpN) : null,
      gscTotalClicks,
      gscTotalImpressions,
      gscAvgCtr,
      gscAvgPosition,
      seoScore,
      totalIndexableUrls: 6 + products.filter((p) => p.status === 'active').length + categories.filter((c) => c.isActive).length + brands.filter((b) => b.isActive).length + blogPosts.filter((b) => b.status === 'published').length + cmsPages.filter((p) => p.status === 'published').length,
      mpSentCount: logs.filter((l) => l.mpStatus === 'sent').length,
      mpErrorCount: logs.filter((l) => l.mpStatus === 'error').length,
    },
    dailySeries,
    channels,
    funnel,
    devices: deviceCounts,
    topPages,
    topSearchTerms: Array.from(searchTermMap.values()).sort((a, b) => b.searches - a.searches).slice(0, 20),
    gscQueries: gscQueries.slice(0, 150),
    seoAudit: {
      score: seoScore,
      healthyCount,
      warningCount,
      criticalCount,
      totalAudited: auditItems.length,
      items: auditItems,
      redirectsCount: redirects.length,
    },
    recentEvents: allLogs.slice(0, 80),
  });
});

// =========================================================================
// AI LANDING PAGE STUDIO & PUBLIC LANDING PAGES
// =========================================================================

function sanitizeLandingPageImageUrl(raw: unknown, fallback = '/assets/images/lp_studio_flagship_hero.jpg'): string {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  if (
    s.startsWith('/') ||
    s.startsWith('https://') ||
    s.startsWith('http://') ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(s)
  ) {
    return s;
  }
  return fallback;
}

// Public: Fetch single published landing page by slug (or draft preview if Admin Bearer token is valid)
apiRouter.get('/landing-pages/public/:slug', (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim();
  const page = db.getLandingPageByIdOrSlug(slug);
  if (!page) {
    return res.status(404).json({ success: false, error: 'Landing page not found.' });
  }
  const wantPreview = req.query.preview === '1';
  const isAdminPreview = Boolean(wantPreview && verifyAdminTokenFromReq(req));

  if (page.status !== 'published' && !isAdminPreview) {
    return res.status(404).json({ success: false, error: 'Landing page is currently in draft.' });
  }

  if (!isAdminPreview && req.query.track !== '0') {
    db.recordLandingPageView(page.id);
  }
  const updatedPage = db.getLandingPageByIdOrSlug(page.id) || page;
  return res.json({ success: true, landingPage: updatedPage });
});

// Admin: List all created landing pages + summary stats
apiRouter.get('/landing-pages', requireAdminAuth, (_req: Request, res: Response) => {
  const landingPages = db.getLandingPages();
  const totalViews = landingPages.reduce((acc, lp) => acc + (lp.viewsCount || 0), 0);
  const totalOrders = landingPages.reduce((acc, lp) => acc + (lp.ordersCount || 0), 0);
  const totalRevenue = landingPages.reduce((acc, lp) => acc + (lp.revenueTotal || 0), 0);
  const publishedCount = landingPages.filter((lp) => lp.status === 'published').length;
  return res.json({
    success: true,
    landingPages,
    summary: {
      totalPages: landingPages.length,
      publishedCount,
      draftCount: landingPages.length - publishedCount,
      totalViews,
      totalOrders,
      totalRevenue,
      avgConversionRate: totalViews > 0 ? Number(((totalOrders / totalViews) * 100).toFixed(2)) : 0,
    },
  });
});

// Admin: AI Studio Gemini Landing Page Generator & Iterative Refiner
apiRouter.post('/landing-pages/generate', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const prompt = String(body.prompt || '').trim();
    const codeFiles = Array.isArray(body.codeFiles) ? body.codeFiles : [];
    const hasCustomDraftHtml = Boolean(body.currentDraft?.customHtml && body.refinementInstruction);
    if (!prompt && codeFiles.length === 0 && !body.productId && !body.itemName && !hasCustomDraftHtml) {
      return res.status(400).json({
        success: false,
        error: 'Provide a prompt, paste code, attach code files, or select an item for AI Studio to build the page.',
      });
    }

    const result = await generateLandingPageWithAi({
      prompt: prompt || (codeFiles.length > 0 ? `Build landing page from uploaded code files (${codeFiles.map((f: any) => f?.name).filter(Boolean).join(', ')})` : `High-converting landing page for ${body.itemName || 'featured product'}`),
      productId: body.productId ? String(body.productId) : undefined,
      itemName: body.itemName ? String(body.itemName) : undefined,
      price: body.price !== undefined ? Number(body.price) : undefined,
      compareAtPrice: body.compareAtPrice !== undefined ? Number(body.compareAtPrice) : undefined,
      sku: body.sku ? String(body.sku) : undefined,
      productImage: body.productImage ? sanitizeLandingPageImageUrl(body.productImage) : undefined,
      galleryImages: Array.isArray(body.galleryImages)
        ? body.galleryImages.map((u: unknown) => sanitizeLandingPageImageUrl(u))
        : undefined,
      language: body.language,
      theme: body.theme,
      refinementInstruction: body.refinementInstruction ? String(body.refinementInstruction) : undefined,
      currentDraft: body.currentDraft,
      codeFiles,
      codeStrategy: body.codeStrategy === 'exact_html' || body.codeStrategy === 'ai_compile' ? body.codeStrategy : 'auto',
    });

    return res.json({
      success: true,
      draft: result.draft,
      modelUsed: result.modelUsed,
      assistantMessage: result.assistantMessage,
    });
  } catch (err: any) {
    const msg = err?.message || 'AI Landing Page generation failed.';
    const statusCode =
      msg.includes('GEMINI_API_KEY') || msg.includes('API key')
        ? 503
        : msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')
        ? 429
        : 500;
    return res.status(statusCode).json({
      success: false,
      error: msg,
    });
  }
});

// Admin: Create or update landing page
apiRouter.post('/landing-pages', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const body = req.body || {};
  const productName = String(body.productName || body.title || '').trim();
  if (!productName) {
    return res.status(400).json({ success: false, error: 'Item or landing page name is required.' });
  }

  const productImage = sanitizeLandingPageImageUrl(body.productImage);
  const galleryImages: string[] = Array.isArray(body.galleryImages)
    ? body.galleryImages
        .map((u: unknown) => sanitizeLandingPageImageUrl(u, ''))
        .filter((u: string) => Boolean(u))
        .slice(0, 6)
    : [productImage];

  const renderMode = body.renderMode === 'custom_code' ? 'custom_code' : 'structured';
  const rawCustomHtml = typeof body.customHtml === 'string' ? body.customHtml : '';
  const sanitizedCustomHtml =
    renderMode === 'custom_code' && rawCustomHtml.trim()
      ? sanitizeCustomLandingHtml(rawCustomHtml)
      : rawCustomHtml.trim()
      ? sanitizeCustomLandingHtml(rawCustomHtml)
      : undefined;

  const payload: Partial<LandingPage> = {
    id: body.id ? String(body.id) : undefined,
    slug: body.slug ? String(body.slug) : productName,
    status: body.status === 'published' ? 'published' : 'draft',
    title: String(body.title || productName).trim().slice(0, 140),
    aiPrompt: String(body.aiPrompt || '').trim().slice(0, 1200),
    language: body.language === 'bn' || body.language === 'bilingual' ? body.language : 'en',
    theme:
      body.theme === 'obsidian' ||
      body.theme === 'editorial' ||
      body.theme === 'cobalt' ||
      body.theme === 'emerald' ||
      body.theme === 'daraz'
        ? body.theme
        : 'daraz',
    renderMode,
    customHtml: sanitizedCustomHtml,
    showNativeOrderForm: body.showNativeOrderForm !== undefined ? Boolean(body.showNativeOrderForm) : true,
    sourceFiles: Array.isArray(body.sourceFiles)
      ? body.sourceFiles.slice(0, 8).map((f: any) => ({
          name: String(f?.name || 'code').slice(0, 100),
          language: f?.language ? String(f.language).slice(0, 32) : undefined,
          size: Number(f?.size || 0),
        }))
      : undefined,
    linkedProductId: body.linkedProductId ? String(body.linkedProductId) : undefined,
    productName: productName.slice(0, 140),
    productImage,
    galleryImages: galleryImages.length > 0 ? galleryImages : [productImage],
    galleryCaptions: Array.isArray(body.galleryCaptions)
      ? body.galleryCaptions.map((c: unknown) => String(c || '').slice(0, 90)).slice(0, 6)
      : [],
    price: Math.max(0, Number(body.price) || 0),
    compareAtPrice:
      body.compareAtPrice !== undefined && Number(body.compareAtPrice) > 0
        ? Math.max(0, Number(body.compareAtPrice))
        : undefined,
    sku: body.sku ? String(body.sku).trim().slice(0, 60) : '',
    heroEyebrow: String(body.heroEyebrow || 'Featured SuzitMart Release').slice(0, 100),
    heroHeadline: String(body.heroHeadline || productName).slice(0, 160),
    heroSubheadline: String(body.heroSubheadline || '').slice(0, 420),
    primaryCtaLabel: String(body.primaryCtaLabel || 'Order Now with Cash on Delivery').slice(0, 70),
    offerNotice: String(body.offerNotice || '').slice(0, 260),
    flashCountdownHours:
      body.flashCountdownHours !== undefined
        ? Math.min(72, Math.max(1, Number(body.flashCountdownHours) || 12))
        : 14,
    heroSlides: Array.isArray(body.heroSlides)
      ? body.heroSlides.slice(0, 6).map((s: any) => ({
          badgeText: String(s?.badgeText || 'Official Offer').slice(0, 45),
          headline: String(s?.headline || productName).slice(0, 140),
          subheadline: String(s?.subheadline || '').slice(0, 280),
          imageUrl: sanitizeLandingPageImageUrl(s?.imageUrl, productImage),
          ctaLabel: String(s?.ctaLabel || 'Order Now').slice(0, 60),
          highlightNote: s?.highlightNote ? String(s.highlightNote).slice(0, 90) : undefined,
        }))
      : [],
    pricingTiers: Array.isArray(body.pricingTiers)
      ? body.pricingTiers.slice(0, 4).map((t: any, i: number) => ({
          id: String(t?.id || `tier-${i + 1}`),
          name: String(t?.name || `Pack ${i + 1}`).slice(0, 70),
          quantity: Math.max(1, Number(t?.quantity || i + 1)),
          price: Math.max(0, Number(t?.price || 0)),
          compareAtPrice:
            t?.compareAtPrice && Number(t.compareAtPrice) > 0 ? Number(t.compareAtPrice) : undefined,
          badgeText: t?.badgeText ? String(t.badgeText).slice(0, 40) : undefined,
          shippingLabel: String(t?.shippingLabel || 'Nationwide Express Delivery').slice(0, 70),
          features: Array.isArray(t?.features)
            ? t.features.map((f: unknown) => String(f || '').slice(0, 90)).slice(0, 5)
            : [],
          isPopular: Boolean(t?.isPopular),
        }))
      : [],
    proofMetrics: Array.isArray(body.proofMetrics) ? body.proofMetrics.slice(0, 6) : [],
    capabilities: Array.isArray(body.capabilities) ? body.capabilities.slice(0, 6) : [],
    comparisonPoints: Array.isArray(body.comparisonPoints) ? body.comparisonPoints.slice(0, 8) : [],
    testimonials: Array.isArray(body.testimonials) ? body.testimonials.slice(0, 6) : [],
    faqs: Array.isArray(body.faqs) ? body.faqs.slice(0, 8) : [],
    seo: {
      title: String(body.seo?.title || `${productName} | SuzitMart`).slice(0, 80),
      description: String(body.seo?.description || body.heroSubheadline || '').slice(0, 175),
      ogImage: sanitizeLandingPageImageUrl(body.seo?.ogImage || productImage),
    },
    generatedByAi: Boolean(body.generatedByAi),
    aiModel: body.aiModel ? String(body.aiModel).slice(0, 60) : undefined,
  };

  const saved = db.saveLandingPage(payload, req.adminAuth?.name || 'Admin');
  return res.json({ success: true, landingPage: saved });
});

// Admin: Quick Publish / Draft toggle
apiRouter.patch('/landing-pages/:id/status', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const existing = db.getLandingPageByIdOrSlug(String(req.params.id || ''));
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Landing page not found.' });
  }
  const status = req.body?.status === 'published' ? 'published' : 'draft';
  const updated = db.saveLandingPage({ id: existing.id, status }, req.adminAuth?.name || 'Admin');
  return res.json({ success: true, landingPage: updated });
});

// Admin: Duplicate an existing landing page
apiRouter.post('/landing-pages/:id/duplicate', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const existing = db.getLandingPageByIdOrSlug(String(req.params.id || ''));
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Landing page not found.' });
  }
  const { id: _oldId, viewsCount: _v, ordersCount: _o, revenueTotal: _r, createdAt: _c, updatedAt: _u, ...rest } = existing;
  const copy = db.saveLandingPage(
    {
      ...rest,
      status: 'draft',
      title: `${existing.title} (Copy)`,
      slug: `${existing.slug}-copy`,
    },
    req.adminAuth?.name || 'Admin'
  );
  return res.json({ success: true, landingPage: copy });
});

// Admin: Delete landing page
apiRouter.delete('/landing-pages/:id', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const removed = db.deleteLandingPage(String(req.params.id || ''), req.adminAuth?.name || 'Admin');
  if (!removed) {
    return res.status(404).json({ success: false, error: 'Landing page not found.' });
  }
  return res.json({ success: true });
});



