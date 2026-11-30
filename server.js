import 'dotenv/config';
import dns from 'dns';
dns.setDefaultResultOrder('ipv4first');

import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

import { store, saveMediaBlob, getMediaBlob } from './data/store.js';
import { renderPageWithMeta, generateSitemapXml, generateRobotsTxt } from './seo.js';

const __dirname = (typeof import.meta !== 'undefined' && import.meta.url)
  ? path.dirname(fileURLToPath(import.meta.url))
  : (process.env.LAMBDA_TASK_ROOT || process.cwd());
const IS_SERVERLESS = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT);

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || (() => {
  console.warn('[SECURITY] JWT_SECRET not found in environment; using ephemeral runtime key.');
  return crypto.randomBytes(32).toString('hex');
})();
const SUPER_ADMIN_EMAIL = (process.env.SUPER_ADMIN_EMAIL || '').toLowerCase().trim();
const SUPER_ADMIN_PASSWORD = process.env.SUPER_ADMIN_PASSWORD || '';
const ADMIN_SECONDARY_EMAIL = (process.env.ADMIN_SECONDARY_EMAIL || '').toLowerCase().trim();
const ADMIN_SECONDARY_PASSWORD = process.env.ADMIN_SECONDARY_PASSWORD || '';

function safeSecretEqual(input, expected) {
  if (!input || !expected) return false;
  const a = Buffer.from(String(input));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Trust proxy for Hostinger/Cloudflare/Nginx reverse proxy
app.set('trust proxy', 1);

// Gzip Compression for high Core Web Vitals score (skip on serverless where Netlify Edge handles compression)
if (!IS_SERVERLESS) {
  app.use(compression());
}

// Hydrate store once per cold start and sync across serverless Lambda containers
app.use(async (req, res, next) => {
  if (!/^\/(images|banners|uploads|styles\.css|script\.js|favicon\.ico|health)/.test(req.path)) {
    await store.ensureInitialized();
    if (IS_SERVERLESS) {
      await store.syncFreshIfNeeded();
    }
  }
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  }
  next();
});

// Security Headers (Configured to not block store images, fonts, Google Tag Manager)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'", "*"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://www.googletagmanager.com", "https://*.google-analytics.com", "https://*.analytics.google.com", "https://*.googleadservices.com", "https://*.doubleclick.net", "https://*.googleapis.com", "https://*.gstatic.com", "https://*.google.com"],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        imgSrc: ["'self'", "data:", "blob:", "https:", "http:"],
        connectSrc: ["'self'", "*"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        objectSrc: ["'none'"],
        frameSrc: ["'self'", "*"]
      }
    },
    crossOriginEmbedderPolicy: false,
    xContentTypeOptions: true,
    xFrameOptions: { action: 'sameorigin' },
    hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
  })
);

app.use(cors());
app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Anti-Slowloris / Request Timeout Protection (30s) in persistent Node server
app.use((req, res, next) => {
  if (!IS_SERVERLESS && typeof req.socket?.setTimeout === 'function') {
    req.setTimeout(30000, () => {
      if (!res.headersSent) {
        res.status(408).json({ error: 'Request Timeout' });
      }
    });
  }
  next();
});

// XSS Sanitizer & HTTP Parameter Pollution Protection
function sanitizePayload(val) {
  if (typeof val === 'string') {
    return val
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/javascript:[^"']*/gi, '')
      .replace(/on\w+\s*=\s*["'][^"']*["']/gi, '')
      .replace(/on\w+\s*=\s*[^>\s]+/gi, '')
      .trim();
  }
  if (Array.isArray(val)) {
    return val.map(sanitizePayload);
  }
  if (val !== null && typeof val === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(val)) {
      clean[k.replace(/[^\w.-]/g, '')] = sanitizePayload(v);
    }
    return clean;
  }
  return val;
}

app.use((req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizePayload(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    for (const k of Object.keys(req.query)) {
      if (Array.isArray(req.query[k])) {
        req.query[k] = req.query[k][req.query[k].length - 1];
      }
    }
    req.query = sanitizePayload(req.query);
  }
  next();
});

// SEO Normalizer: Remove duplicate /index.html and trailing slashes to eliminate Search Console "Page with redirect"
app.use((req, res, next) => {
  // 1. Force HTTPS and non-www in production behind reverse proxies
  if (process.env.NODE_ENV === 'production') {
    const isHttp = req.headers['x-forwarded-proto'] === 'http';
    const host = req.headers.host || '';
    if (isHttp || host.startsWith('www.')) {
      const cleanHost = host.replace(/^www\./, '');
      return res.redirect(301, `https://${cleanHost}${req.url}`);
    }
  }

  // 2. Consolidate /index.html to /
  if (req.path === '/index.html') {
    return res.redirect(301, '/');
  }

  // 3. Trailing slash normalizer (301 redirect /path/ to /path)
  if (req.path.length > 1 && req.path.endsWith('/')) {
    const query = req.url.slice(req.path.length);
    const safePath = req.path.slice(0, -1);
    return res.redirect(301, safePath + query);
  }
  next();
});

// Serve Static Assets with caching
const staticOptions = {
  maxAge: process.env.NODE_ENV === 'production' ? '7d' : 0,
  etag: true
};
app.use('/banners', express.static(path.join(__dirname, 'banners'), staticOptions));
app.use('/images', express.static(path.join(__dirname, 'images'), staticOptions));
app.use('/images/images', express.static(path.join(__dirname, 'images'), staticOptions));
const uploadsDir = path.join(__dirname, 'uploads');
if (!IS_SERVERLESS && !fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir, staticOptions));
const codeOptions = {
  maxAge: 0,
  etag: true,
  setHeaders: (res) => {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  }
};
app.use('/styles.css', express.static(path.join(__dirname, 'styles.css'), codeOptions));
app.use('/script.js', express.static(path.join(__dirname, 'script.js'), codeOptions));
app.use('/favicon.ico', express.static(path.join(__dirname, 'banners/mubarak_pansar_favicon.ico'), staticOptions));

// --- Rate Limiting by Client IP ---
function createIpRateLimiter(windowMs, max, errorMessage) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) =>
      req.headers['x-nf-client-connection-ip'] ||
      (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.ip ||
      '127.0.0.1',
    validate: false,
    message: { error: errorMessage }
  });
}

const authLimiter = createIpRateLimiter(15 * 60 * 1000, 10, 'Too many login attempts from this IP. Please try again after 15 minutes.');
const orderLimiter = createIpRateLimiter(15 * 60 * 1000, 10, 'Too many orders placed from this IP. Please wait 15 minutes before submitting again.');
const appointmentLimiter = createIpRateLimiter(15 * 60 * 1000, 5, 'Too many appointment requests from this IP. Please try again later.');
const adminWriteLimiter = createIpRateLimiter(15 * 60 * 1000, 100, 'Admin action rate limit reached. Please wait before submitting more changes.');
const apiLimiter = createIpRateLimiter(5 * 60 * 1000, 250, 'Too many requests from this IP. Please slow down.');

app.use('/api/', apiLimiter);

// --- Auth Middleware ---
function authenticateToken(req, res, next) {
  const token = req.cookies.admin_token || (req.headers.authorization && req.headers.authorization.split(' ')[1]);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Invalid or expired session' });
  }
}

// --- Health Check for Hostinger/PM2 ---
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'healthy', uptime: process.uptime(), productsCount: store.getAllProducts().length });
});

// --- Dynamic Sitemap & Robots ---
app.get('/sitemap.xml', (req, res) => {
  try {
    const xml = generateSitemapXml(store);
    res.header('Content-Type', 'application/xml');
    res.header('Cache-Control', 'public, max-age=3600');
    res.send(xml);
  } catch (err) {
    console.error('Error generating sitemap:', err);
    res.status(500).send('Error generating sitemap');
  }
});

app.get('/robots.txt', (req, res) => {
  const txt = generateRobotsTxt();
  res.header('Content-Type', 'text/plain');
  res.send(txt);
});

// ==========================================
// REST API ROUTES
// ==========================================

// 1. Get Products
app.get('/api/products', (req, res) => {
  const { category, q } = req.query;
  if (q) {
    return res.json(store.searchProducts(q));
  }
  if (category && category !== 'home' && category !== 'all') {
    return res.json(store.getProductsByCategory(category));
  }
  res.json(store.getAllProducts());
});

// 2. Get Single Product
app.get('/api/products/:id', (req, res) => {
  const product = store.getProductById(req.params.id);
  if (!product) {
    return res.status(404).json({ error: 'Product not found' });
  }
  res.json(product);
});

// 3. Get Categories
app.get('/api/categories', (req, res) => {
  res.json(store.getCategories());
});

// 3b. Get Public Storefront Settings (Banners, Announcement Bar, Store NAP, Discount Metadata)
app.get('/api/settings', (req, res) => {
  res.json(store.getSettings());
});

// 4. Create Order (Public Checkout with Rate Limiter)
app.post('/api/orders', orderLimiter, async (req, res) => {
  const { customer, items, paymentMethod, total } = req.body;
  if (!customer || !items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Invalid order data' });
  }

  const newOrder = store.addOrder({
    customer,
    items,
    paymentMethod: paymentMethod || 'Cash on Delivery',
    total: parseFloat(total) || 0
  });

  await store.flushPendingSaves();
  res.status(201).json({ success: true, orderId: newOrder.id });
});

// 5. Create Appointment (Public Booking with Rate Limiter)
app.post('/api/appointments', appointmentLimiter, async (req, res) => {
  const { name, phone, email, date, time, concern } = req.body;
  if (!name || !phone || !date || !time) {
    return res.status(400).json({ error: 'Missing required appointment fields' });
  }

  const newAppointment = store.addAppointment({
    name,
    phone,
    email: email || '',
    date,
    time,
    concern: concern || ''
  });

  await store.flushPendingSaves();
  res.status(201).json({ success: true, appointmentId: newAppointment.id });
});

// 6. Auth Login Endpoint
app.post('/api/auth/login', authLimiter, async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required' });
  }

  const cleanEmail = email.toLowerCase().trim();

  // Check Super Admin from server-side .env secrets only
  const isPrimarySuperAdmin = SUPER_ADMIN_EMAIL && SUPER_ADMIN_PASSWORD &&
    cleanEmail === SUPER_ADMIN_EMAIL && safeSecretEqual(password, SUPER_ADMIN_PASSWORD);
  const isSecondarySuperAdmin = ADMIN_SECONDARY_EMAIL && ADMIN_SECONDARY_PASSWORD &&
    cleanEmail === ADMIN_SECONDARY_EMAIL && safeSecretEqual(password, ADMIN_SECONDARY_PASSWORD);

  if (isPrimarySuperAdmin || isSecondarySuperAdmin) {
    const user = { name: 'Super Admin', email: cleanEmail, role: 'superadmin' };
    const token = jwt.sign(user, JWT_SECRET, { expiresIn: '7d' });

    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.cookie('admin_token', token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    return res.json({ success: true, user, token });
  }

  // Check Sub-Admins in store
  const admins = store.getAdmins();
  const foundAdmin = admins.find(a => a.email.toLowerCase() === cleanEmail && a.active);
  if (foundAdmin) {
    const match = await bcrypt.compare(password, foundAdmin.password).catch(() => false);
    // Support plaintext check fallback for initially migrated admins
    if (match || foundAdmin.password === password) {
      const user = { name: foundAdmin.name, email: foundAdmin.email, role: 'admin' };
      const token = jwt.sign(user, JWT_SECRET, { expiresIn: '7d' });

      const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
      res.cookie('admin_token', token, {
        httpOnly: true,
        secure: isHttps,
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000
      });

      return res.json({ success: true, user, token });
    }
  }

  res.status(401).json({ error: 'Invalid email or password' });
});

// 7. Check Current Auth
app.get('/api/auth/me', (req, res) => {
  const token = req.cookies.admin_token || (req.headers.authorization && req.headers.authorization.split(' ')[1]);
  if (!token) {
    return res.json({ authenticated: false });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    res.json({ authenticated: true, user: decoded, token });
  } catch (err) {
    res.json({ authenticated: false });
  }
});

// 8. Auth Logout
app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('admin_token');
  res.json({ success: true });
});

// ==========================================
// PROTECTED ADMIN API ROUTES
// ==========================================

// Add Product (with Oil 3-Size Variants support)
app.post('/api/admin/products', authenticateToken, adminWriteLimiter, async (req, res) => {
  const productData = req.body;
  if (!productData.name || !productData.category) {
    return res.status(400).json({ error: 'Product name and category are required' });
  }

  const added = store.addProduct(productData, req.user.email);
  await store.flushPendingSaves();
  res.status(201).json({ success: true, product: added });
});

// Update Product
app.put('/api/admin/products/:id', authenticateToken, adminWriteLimiter, async (req, res) => {
  const updated = store.updateProduct(req.params.id, req.body, req.user.email);
  if (!updated) {
    return res.status(404).json({ error: 'Product not found' });
  }
  await store.flushPendingSaves();
  res.json({ success: true, product: updated });
});

// Delete Product
app.delete('/api/admin/products/:id', authenticateToken, adminWriteLimiter, async (req, res) => {
  const deleted = store.deleteProduct(req.params.id, req.user.email);
  if (!deleted) {
    return res.status(404).json({ error: 'Product not found' });
  }
  await store.flushPendingSaves();
  res.json({ success: true });
});

// Direct Image Upload & WebP Storage (Protected with Rate Limit & Path Traversal Guards)
app.post('/api/admin/upload-image', authenticateToken, adminWriteLimiter, async (req, res) => {
  try {
    const { imageBase64, filename, folder } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: 'Image data is required' });
    }

    const matches = imageBase64.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
      return res.status(400).json({ error: 'Invalid image format. Base64 data expected.' });
    }

    const buffer = Buffer.from(matches[2], 'base64');
    const safeBase = (filename || 'product')
      .toLowerCase()
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[^a-z0-9_-]/g, '_')
      .slice(0, 35);

    const finalFilename = `${safeBase}_${Date.now()}.webp`;
    const targetSubdir = folder === 'banners' ? 'banners' : 'images';

    if (IS_SERVERLESS) {
      const [primarySaved] = await Promise.all([
        saveMediaBlob(`${targetSubdir}/${finalFilename}`, buffer, 'image/webp'),
        saveMediaBlob(`uploads/${finalFilename}`, buffer, 'image/webp')
      ]);
      if (!primarySaved) {
        return res.status(500).json({ error: 'Failed to persist uploaded image to Netlify Blobs' });
      }
    } else {
      // Path traversal verification
      const targetDir = path.resolve(__dirname, targetSubdir);
      const targetFilePath = path.resolve(targetDir, finalFilename);
      const targetUploadsPath = path.resolve(uploadsDir, finalFilename);

      if (!targetFilePath.startsWith(targetDir) || !targetUploadsPath.startsWith(uploadsDir)) {
        return res.status(400).json({ error: 'Illegal file path traversal detected' });
      }

      if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(targetFilePath, buffer);

      if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
      fs.writeFileSync(targetUploadsPath, buffer);
    }

    res.json({
      success: true,
      filename: finalFilename,
      url: `/${targetSubdir}/${finalFilename}`,
      uploadsUrl: `/uploads/${finalFilename}`,
      relativePath: `${targetSubdir}/${finalFilename}`
    });
  } catch (err) {
    console.error('Image upload error:', err);
    res.status(500).json({ error: 'Failed to process and save image' });
  }
});

// Bulk Upload Products via CSV
app.post('/api/admin/products/bulk', authenticateToken, adminWriteLimiter, async (req, res) => {
  const { products } = req.body;
  if (!Array.isArray(products) || products.length === 0) {
    return res.status(400).json({ error: 'No products provided' });
  }

  const count = store.bulkAddProducts(products, req.user.email);
  await store.flushPendingSaves();
  res.json({ success: true, count });
});

// Get Orders
app.get('/api/admin/orders', authenticateToken, (req, res) => {
  res.json(store.getOrders());
});

// Update Order Status
app.put('/api/admin/orders/:id', authenticateToken, (req, res) => {
  const { status, assignedTo } = req.body;
  const updated = store.updateOrderStatus(req.params.id, status, assignedTo, req.user.email);
  if (!updated) {
    return res.status(404).json({ error: 'Order not found' });
  }
  res.json({ success: true, order: updated });
});

// Get Appointments
app.get('/api/admin/appointments', authenticateToken, (req, res) => {
  res.json(store.getAppointments());
});

// Update Appointment Status
app.put('/api/admin/appointments/:id', authenticateToken, (req, res) => {
  const { status } = req.body;
  const updated = store.updateAppointmentStatus(req.params.id, status, req.user.email);
  if (!updated) {
    return res.status(404).json({ error: 'Appointment not found' });
  }
  res.json({ success: true, appointment: updated });
});

// Categories Admin
app.post('/api/admin/categories', authenticateToken, (req, res) => {
  const { name, slug } = req.body;
  if (!name || !slug) {
    return res.status(400).json({ error: 'Name and slug required' });
  }
  const cat = store.addCategory(name, slug, req.user.email);
  res.json({ success: true, category: cat });
});

app.delete('/api/admin/categories/:id', authenticateToken, (req, res) => {
  const deleted = store.deleteCategory(req.params.id, req.user.email);
  res.json({ success: deleted });
});

// Admins Management (Super Admin only)
app.get('/api/admin/admins', authenticateToken, (req, res) => {
  if (req.user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Super Admin only' });
  }
  res.json(store.getAdmins().map(({ password, ...safeAdmin }) => safeAdmin));
});

app.post('/api/admin/admins', authenticateToken, async (req, res) => {
  if (req.user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Super Admin only' });
  }
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password required' });
  }

  const hash = await bcrypt.hash(password, 10);
  const newAdmin = store.addAdmin(name, email, hash, req.user.email);
  res.json({ success: true, admin: newAdmin });
});

app.delete('/api/admin/admins/:id', authenticateToken, (req, res) => {
  if (req.user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Super Admin only' });
  }
  const removed = store.removeAdmin(req.params.id, req.user.email);
  res.json({ success: removed });
});

app.put('/api/admin/admins/:id/toggle', authenticateToken, (req, res) => {
  if (req.user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Super Admin only' });
  }
  const { active } = req.body;
  const updated = store.toggleAdminStatus(req.params.id, active, req.user.email);
  res.json({ success: true, admin: updated });
});

// Activity Logs
app.get('/api/admin/activity', authenticateToken, (req, res) => {
  res.json(store.getActivityLogs());
});

// Store CMS Settings (Announcement Bar, Hero Slides, Contact & Store Info)
app.put('/api/admin/settings', authenticateToken, adminWriteLimiter, async (req, res) => {
  const updated = store.updateSettings(req.body || {}, req.user.email);
  await store.flushPendingSaves();
  res.json({ success: true, settings: updated });
});

// Automated Discount & Markup Campaign Engine
app.post('/api/admin/discounts/apply', authenticateToken, adminWriteLimiter, async (req, res) => {
  const campaign = store.updateDiscountCampaign(req.body || {}, req.user.email);
  await store.flushPendingSaves();
  res.json({ success: true, discountCampaign: campaign, productsCount: store.getAllProducts().length });
});

app.post('/api/admin/discounts/reset', authenticateToken, adminWriteLimiter, async (req, res) => {
  const campaign = store.resetDiscountCampaign(req.user.email);
  await store.flushPendingSaves();
  res.json({ success: true, discountCampaign: campaign, productsCount: store.getAllProducts().length });
});

// Dynamic media fallback from Netlify Blobs for images uploaded via Admin Panel after deploy
app.get(['/images/:filename', '/banners/:filename', '/uploads/:filename'], async (req, res, next) => {
  if (!IS_SERVERLESS) return next();
  const folder = req.path.split('/')[1];
  const media = await getMediaBlob(`${folder}/${req.params.filename}`);
  if (!media) return next();
  res.setHeader('Content-Type', media.contentType);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  return res.send(media.buffer);
});

// ==========================================
// LEGACY ROUTE 301 REDIRECTS (SEO CONSOLIDATION)
// ==========================================
app.get('/category/:slug', (req, res) => {
  res.redirect(301, `/${encodeURIComponent(req.params.slug)}`);
});

app.get('/appointment', (req, res) => {
  res.redirect(301, '/book-appointment');
});

// ==========================================
// FRONTEND & SEO ROUTE HANDLER (SSR Meta & Content Injection)
// ==========================================
app.get('*', (req, res) => {
  if (
    req.path.startsWith('/api/') ||
    req.path.startsWith('/_backup') ||
    req.path.startsWith('/data/') ||
    req.path.startsWith('/.') ||
    /\.(webp|png|jpg|jpeg|gif|ico|css|js|svg|woff2?|json|env|md|log|bak|txt)$/i.test(req.path)
  ) {
    return res.status(404).send('Not Found');
  }
  try {
    const { html, isNoindex, statusCode } = renderPageWithMeta(req.path, store);
    res.header('Content-Type', 'text/html; charset=UTF-8');
    res.header('Cache-Control', 'no-cache, must-revalidate');
    if (isNoindex) {
      res.header('X-Robots-Tag', 'noindex, nofollow');
    }
    res.status(statusCode || 200).send(html);
  } catch (err) {
    console.error('Render error:', err);
    // Fail-safe: Always serve index.html directly so the site NEVER goes down
    res.sendFile(path.join(__dirname, 'index.html'));
  }
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  if (req.path.startsWith('/api/')) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
  res.status(500).send('Internal Server Error');
});

// Start Server only in persistent Node environments (not Netlify Functions)
if (!IS_SERVERLESS) {
  app.listen(PORT, () => {
    console.log(`===============================================`);
    console.log(`Mubarak Pansar Server running on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'production'}`);
    console.log(`Loaded ${store.getAllProducts().length} products`);
    console.log(`===============================================`);
  });
}

export { app };
export default app;
