import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { apiRouter, handleSteadfastWebhookRequest } from './server/routes';
import { db } from './server/db';
import dotenv from 'dotenv';

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Steadfast Webhook: keep raw body BEFORE express.json() for exact HMAC-SHA256 signature verification
  app.post('/steadfast/webhook', express.raw({ type: '*/*', limit: '2mb' }), handleSteadfastWebhookRequest);
  app.post('/api/webhooks/steadfast', express.raw({ type: '*/*', limit: '2mb' }), handleSteadfastWebhookRequest);

  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  // Request logger & security headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    next();
  });

  // Dynamic 301 / 302 Redirect Interceptor
  app.use((req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/@') || req.path.includes('.')) {
      return next();
    }
    const redirects = db.getRedirects();
    const match = redirects.find((r) => r.isActive && r.fromPath.toLowerCase() === req.path.toLowerCase());
    if (match) {
      db.recordRedirectHit(match.id);
      return res.redirect(match.statusCode, match.toPath);
    }
    next();
  });

  // Dynamic Technical SEO: sitemap.xml
  app.get('/sitemap.xml', (req, res) => {
    const host = req.get('host') || 'localhost:3000';
    const protocol = req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    const gaSettings = db.getGoogleAnalyticsSettings();
    const baseUrl = (gaSettings.canonicalBaseUrl || '').trim().replace(/\/+$/, '') || `${protocol}://${host}`;

    const products = db.getProducts({ status: 'active' });
    const categories = db.getCategories().filter((c) => c.isActive);
    const brands = db.getBrands().filter((b) => b.isActive);
    const blogPosts = db.getBlogPosts().filter((b) => b.status === 'published');
    const pages = db.getCMSPages().filter((p) => p.status === 'published');

    const urls: Array<{ loc: string; changefreq: string; priority: string; lastmod?: string }> = [
      { loc: `${baseUrl}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${baseUrl}/shop`, changefreq: 'daily', priority: '0.9' },
      { loc: `${baseUrl}/gifts`, changefreq: 'weekly', priority: '0.8' },
      { loc: `${baseUrl}/rewards`, changefreq: 'weekly', priority: '0.7' },
      { loc: `${baseUrl}/blog`, changefreq: 'daily', priority: '0.8' },
      { loc: `${baseUrl}/support`, changefreq: 'monthly', priority: '0.6' },
    ];

    categories.forEach((c) => {
      urls.push({ loc: `${baseUrl}/category/${c.slug}`, changefreq: 'weekly', priority: '0.8' });
    });

    brands.forEach((b) => {
      urls.push({ loc: `${baseUrl}/brand/${b.slug}`, changefreq: 'weekly', priority: '0.7' });
    });

    products.forEach((p) => {
      urls.push({ loc: `${baseUrl}/product/${p.slug}`, changefreq: 'daily', priority: '0.9', lastmod: p.updatedAt });
    });

    blogPosts.forEach((b) => {
      urls.push({ loc: `${baseUrl}/blog/${b.slug}`, changefreq: 'weekly', priority: '0.7', lastmod: b.publishedAt });
    });

    pages.forEach((p) => {
      urls.push({ loc: `${baseUrl}/page/${p.slug}`, changefreq: 'monthly', priority: '0.5', lastmod: p.updatedAt });
    });

    const landingPages = db.getLandingPages().filter((lp) => lp.status === 'published');
    landingPages.forEach((lp) => {
      urls.push({ loc: `${baseUrl}/lp/${lp.slug}`, changefreq: 'weekly', priority: '0.85', lastmod: lp.updatedAt });
    });

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    ${u.lastmod ? `<lastmod>${u.lastmod.split('T')[0]}</lastmod>` : ''}
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;

    res.header('Content-Type', 'application/xml');
    res.send(xml);
  });

  // Dynamic Technical SEO: robots.txt
  app.get('/robots.txt', (req, res) => {
    const host = req.get('host') || 'localhost:3000';
    const protocol = req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    const gaSettings = db.getGoogleAnalyticsSettings();
    const baseUrl = (gaSettings.canonicalBaseUrl || '').trim().replace(/\/+$/, '') || `${protocol}://${host}`;

    if (gaSettings.robotsMode === 'custom' && gaSettings.customRobotsTxt?.trim()) {
      res.header('Content-Type', 'text/plain');
      return res.send(gaSettings.customRobotsTxt.trim() + '\n');
    }

    if (gaSettings.robotsMode === 'strict') {
      res.header('Content-Type', 'text/plain');
      return res.send(`User-agent: *\nDisallow: /\n\nSitemap: ${baseUrl}/sitemap.xml\n`);
    }

    const content = `User-agent: *
Allow: /
Allow: /shop
Allow: /product/
Allow: /category/
Allow: /brand/
Allow: /gifts
Allow: /rewards
Allow: /blog/
Allow: /page/
Allow: /lp/
Disallow: /admin
Disallow: /cart
Disallow: /checkout
Disallow: /account
Disallow: /api/

Sitemap: ${baseUrl}/sitemap.xml
`;
    res.header('Content-Type', 'text/plain');
    res.send(content);
  });

  // Mount API Router
  app.use('/api', apiRouter);

  // Health check endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      platform: 'SuzitMart Production Engine',
      version: '1.0.0',
    });
  });

  // Serve static assets from dist and public
  app.use(express.static(path.join(process.cwd(), 'dist')));
  app.use(express.static(path.join(process.cwd(), 'public')));

  // Vite Middleware for SPA and asset serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SuzitMart Server active on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal error starting server:', err);
  process.exit(1);
});
