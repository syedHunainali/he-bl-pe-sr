import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getStore } from '@netlify/blobs';
import { assertPqEncryptionReady, decryptJson, encryptJson, getPqEncryptionStatus, isPqEncryptionEnabled } from './pq-crypto.js';

const __dirname = (typeof import.meta !== 'undefined' && import.meta.url)
  ? path.dirname(fileURLToPath(import.meta.url))
  : path.resolve(process.env.LAMBDA_TASK_ROOT || process.cwd(), 'data');
const IS_SERVERLESS = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT);

const READ_DATA_DIRS = [
  path.resolve(__dirname, '../data'),
  path.resolve(__dirname, 'data'),
  process.env.LAMBDA_TASK_ROOT ? path.resolve(process.env.LAMBDA_TASK_ROOT, 'data') : '',
  path.resolve(process.cwd(), 'data')
].filter(Boolean);

const DATA_DIR = READ_DATA_DIRS.find(d => fs.existsSync(d)) || READ_DATA_DIRS[0];
const WRITE_DATA_DIR = IS_SERVERLESS ? '/tmp/mubarak-pansar-data' : DATA_DIR;

if (!fs.existsSync(WRITE_DATA_DIR)) {
  try {
    fs.mkdirSync(WRITE_DATA_DIR, { recursive: true });
  } catch (err) {
    console.warn('Could not create data dir:', err.message);
  }
}

const DISCOUNT_RATE = 0;
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || '';
const FIREBASE_API_KEY = process.env.FIREBASE_API_KEY || '';
const pendingBlobWrites = new Set();

function getDataBlobStore() {
  if (!IS_SERVERLESS && !process.env.NETLIFY_BLOBS_CONTEXT) return null;
  try {
    return getStore('mubarak-pansar-data');
  } catch (err) {
    console.warn('Netlify Blobs data store init warning:', err.message);
    return null;
  }
}

export async function saveMediaBlob(key, buffer, contentType = 'image/webp') {
  if (!IS_SERVERLESS && !process.env.NETLIFY_BLOBS_CONTEXT) return false;
  try {
    const mediaStore = getStore('mubarak-pansar-media');
    await mediaStore.set(key, buffer, { metadata: { contentType } });
    return true;
  } catch (err) {
    console.warn('Netlify Blobs media write warning:', err.name, err.message);
    return false;
  }
}

export async function getMediaBlob(key) {
  if (!IS_SERVERLESS && !process.env.NETLIFY_BLOBS_CONTEXT) return null;
  try {
    const mediaStore = getStore('mubarak-pansar-media');
    const entry = await mediaStore.getWithMetadata(key, { type: 'arrayBuffer' });
    if (!entry || !entry.data) return null;
    return {
      buffer: Buffer.from(entry.data),
      contentType: entry.metadata?.contentType || 'image/webp'
    };
  } catch (err) {
    console.warn('Netlify Blobs media read warning:', err.name, err.message);
    return null;
  }
}

function readJsonFile(filename, defaultValue = []) {
  const candidates = [
    path.join(WRITE_DATA_DIR, filename),
    ...READ_DATA_DIRS.map(d => path.join(d, filename))
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf-8');
        return JSON.parse(content);
      }
    } catch (err) {
      console.error(`Error reading ${filename}:`, err.message);
    }
  }
  return defaultValue;
}

function trackPendingWrite(promise) {
  pendingBlobWrites.add(promise);
  promise.finally(() => pendingBlobWrites.delete(promise));
  return promise;
}

function writeJsonFile(filename, data) {
  const filePath = path.join(WRITE_DATA_DIR, filename);
  try {
    if (!fs.existsSync(WRITE_DATA_DIR)) {
      fs.mkdirSync(WRITE_DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error(`Error writing ${filename}:`, err.message);
  }

  const blobStore = getDataBlobStore();
  if (blobStore) {
    trackPendingWrite(
      blobStore.setJSON(filename, data).catch(err => {
        console.warn(`Netlify Blobs write warning (${filename}):`, err.message);
      })
    );
  }
}

// Ensure default categories exist
const DEFAULT_CATEGORIES = [
  { id: 'dry-fruits', name: 'Dry Fruits', slug: 'dry-fruits' },
  { id: 'herbal-tea', name: 'Herbal Tea', slug: 'herbal-tea' },
  { id: 'honey', name: 'Honey', slug: 'honey' },
  { id: 'seeds', name: 'Seeds', slug: 'seeds' },
  { id: 'supplements', name: 'Supplements', slug: 'supplements' },
  { id: 'custom-formula', name: 'Custom Formula', slug: 'custom-formula' },
  { id: 'cold-pressed-oil', name: 'Cold Pressed Oil', slug: 'cold-pressed-oil' },
  { id: 'essential-oils', name: 'Essential Oils', slug: 'essential-oils' },
  { id: 'herbs', name: 'Herbs', slug: 'herbs' }
];

const DEFAULT_SETTINGS = {
  discountCampaign: {
    active: false,
    name: 'Standard Store Pricing',
    scope: 'all', // 'all' | 'category' | 'products'
    targetCategory: '',
    targetProductIds: [],
    markupPercent: 0,
    discountPercent: 0,
    updatedAt: null
  },
  announcementBar: {
    enabled: true,
    text: '12.12 MEGA SALE IS LIVE! Shop Pure Dry Fruits, Honey, Herbal Teas & Oils | Free Shipping Above Rs. 2,000',
    backgroundColor: '#1f7a24',
    textColor: '#ffffff',
    backgroundImage: ''
  },
  heroSlides: [
    {
      id: 'slide-12-12',
      desktopImage: '/banners/Banner-12-12.jpg',
      mobileImage: '/banners/MBanner-12-12.jpg',
      alt: 'Mubarak Pansar 12.12 Mega Sale Banner',
      ctaText: 'Shop 12.12 Deals',
      ctaUrl: '/dry-fruits',
      ctaClass: 'btn'
    },
    {
      id: 'slide-1',
      desktopImage: '/banners/Banner1.webp',
      mobileImage: '/banners/MBanner1.webp',
      alt: 'Mubarak Pansar Herbal Shampoo and Remedies Banner',
      ctaText: 'Shop Now',
      ctaUrl: '/herbs',
      ctaClass: 'btn'
    },
    {
      id: 'slide-2',
      desktopImage: '/banners/Banner2.webp',
      mobileImage: '/banners/MBanner2.webp',
      alt: 'Mubarak Hair Oil Herbal Formulation Banner',
      ctaText: 'Order Now',
      ctaUrl: '/cold-pressed-oil',
      ctaClass: 'btn btn-secondary'
    },
    {
      id: 'slide-3',
      desktopImage: '/banners/Banner3.webp',
      mobileImage: '/banners/MBanner3.webp',
      alt: 'Hakeem Syed Asim Ali Herbal Consultation Banner',
      ctaText: 'Book Your Appointment Now',
      ctaUrl: '/book-appointment',
      ctaClass: 'btn'
    }
  ],
  storeConfig: {
    storeName: 'Mubarak Pansar',
    address: 'Gulshan-e-Iqbal Block 13C, Shop #1, Behind Al-Mustafa Hospital, Karachi 75300, Pakistan',
    phone: '+92-345-2233930',
    storeHours: 'Mon–Sat, 12:00 PM – 9:00 PM',
    consultationHours: 'Mon–Sat: 6 PM - 9 PM',
    freeShippingThreshold: 2000,
    shippingNote: 'Pay in cash on delivery. Shipping is Rs. 200 for orders below Rs. 2,000 and free on orders Rs. 2,000 and above.',
    hakeemName: 'Hakeem Syed Asim Ali',
    hakeemTitle: 'Lecturer, Faculty of Eastern Medicine',
    showFloatingAppointmentBtn: true,
    appointmentTooltipText: 'Book a herbal consultation appointment with Hakeem Syed Asim Ali.'
  }
};

export class DataStore {
  constructor() {
    assertPqEncryptionReady();
    this.products = readJsonFile('products_cache.json', []);
    this.orders = this.decryptStoredOrders(readJsonFile('orders.json', []));
    this.appointments = readJsonFile('appointments.json', []);
    this.categories = readJsonFile('categories.json', DEFAULT_CATEGORIES);
    this.admins = readJsonFile('admins.json', []);
    this.activityLog = readJsonFile('activity.json', []);
    const savedSettings = readJsonFile('settings.json', null);
    this.settings = savedSettings ? this.mergeSettings(DEFAULT_SETTINGS, savedSettings) : JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    if (!savedSettings) {
      writeJsonFile('settings.json', this.settings);
    }

    // Ensure all products are normalized with prices, discount, and oil variants
    this.normalizeAllProducts();

    // Trigger initial background sync with Firestore if configured (non-serverless)
    this._initPromise = null;
    this._lastProductsRev = null;
    this._lastSettingsRev = null;
    this._lastCategoriesRev = null;
    this._lastMetaCheckAt = 0;
    this._metaCheckPromise = null;
    if (!IS_SERVERLESS) {
      this.syncAllFromFirestore().catch(err => {
        console.warn('Firestore initial sync notice:', err.message);
      });
    }

    const pqStatus = getPqEncryptionStatus();
    if (!pqStatus.enabled) console.warn('[SECURITY] PQ order encryption is disabled; set PQ_ENCRYPTION_REQUIRED=true after configuring the key.');
  }

  decryptStoredOrders(orders) {
    if (!Array.isArray(orders)) return [];
    return orders.map(order => {
      if (!order?.encryptedPayload) return order;
      const decrypted = decryptJson(order.encryptedPayload);
      return { ...decrypted, id: order.id || decrypted.id };
    });
  }

  writeOrdersToStorage() {
    const storedOrders = isPqEncryptionEnabled()
      ? this.orders.map(order => ({ id: order.id, encryptedPayload: encryptJson(order) }))
      : this.orders;
    writeJsonFile('orders.json', storedOrders);
  }

  async saveStoreMetaToFirestore({ productsChanged = false, settingsChanged = false, categoriesChanged = false } = {}) {
    if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY) return;
    const rev = String(Date.now());
    const fields = {};
    const maskParams = [];
    if (productsChanged) {
      this._lastProductsRev = rev;
      fields.productsRev = { stringValue: rev };
      maskParams.push('updateMask.fieldPaths=productsRev');
    }
    if (settingsChanged) {
      this._lastSettingsRev = rev;
      fields.settingsRev = { stringValue: rev };
      fields.settingsJson = { stringValue: JSON.stringify(this.settings) };
      maskParams.push('updateMask.fieldPaths=settingsRev', 'updateMask.fieldPaths=settingsJson');
    }
    if (categoriesChanged) {
      this._lastCategoriesRev = rev;
      fields.categoriesRev = { stringValue: rev };
      fields.categoriesJson = { stringValue: JSON.stringify(this.categories) };
      maskParams.push('updateMask.fieldPaths=categoriesRev', 'updateMask.fieldPaths=categoriesJson');
    }
    if (maskParams.length === 0) return;
    this._lastMetaCheckAt = Date.now();
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/store_config/meta?${maskParams.join('&')}&key=${FIREBASE_API_KEY}`;
      await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields })
      });
    } catch (err) {
      console.warn('Firestore store_config meta write warning:', err.message);
    }
  }

  async syncStoreMetaFromFirestore(isColdBoot = false) {
    if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY) return;
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/store_config/meta?key=${FIREBASE_API_KEY}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      this._lastMetaCheckAt = Date.now();
      if (!res.ok) return;
      const doc = await res.json();
      const f = doc.fields || {};
      const remoteSettingsRev = f.settingsRev?.stringValue || null;
      const remoteProductsRev = f.productsRev?.stringValue || null;
      const remoteCategoriesRev = f.categoriesRev?.stringValue || null;
      const settingsRaw = f.settingsJson?.stringValue || '';
      const categoriesRaw = f.categoriesJson?.stringValue || '';

      let needNormalize = false;
      if (remoteSettingsRev && remoteSettingsRev !== this._lastSettingsRev) {
        this._lastSettingsRev = remoteSettingsRev;
        if (settingsRaw) {
          try {
            const parsed = JSON.parse(settingsRaw);
            this.settings = this.mergeSettings(DEFAULT_SETTINGS, parsed);
            needNormalize = true;
          } catch { /* ignore */ }
        }
      }

      if (remoteCategoriesRev && remoteCategoriesRev !== this._lastCategoriesRev) {
        this._lastCategoriesRev = remoteCategoriesRev;
        if (categoriesRaw) {
          try {
            const parsedCats = JSON.parse(categoriesRaw);
            if (Array.isArray(parsedCats) && parsedCats.length > 0) {
              this.categories = parsedCats;
              writeJsonFile('categories.json', this.categories);
            }
          } catch { /* ignore */ }
        }
      }

      if (!isColdBoot && remoteProductsRev && remoteProductsRev !== this._lastProductsRev) {
        this._lastProductsRev = remoteProductsRev;
        await this.syncFromFirestore();
        needNormalize = false;
      } else if (isColdBoot && remoteProductsRev) {
        this._lastProductsRev = remoteProductsRev;
      }

      if (needNormalize) {
        this.normalizeAllProducts();
      }
    } catch (err) {
      console.warn('Firestore store_config meta sync notice:', err.message);
    }
  }

  async syncFreshIfNeeded() {
    if (!IS_SERVERLESS) return;
    if (Date.now() - this._lastMetaCheckAt < 1000) return;
    if (!this._metaCheckPromise) {
      this._metaCheckPromise = this.syncStoreMetaFromFirestore(false).finally(() => {
        this._metaCheckPromise = null;
      });
    }
    return this._metaCheckPromise;
  }

  async ensureInitialized() {
    if (!IS_SERVERLESS) return;
    if (!this._initPromise) {
      this._initPromise = (async () => {
        const blobStore = getDataBlobStore();
        if (blobStore) {
          const keys = [
            ['products_cache.json', v => { if (Array.isArray(v) && v.length) this.products = v; }],
            ['categories.json', v => { if (Array.isArray(v) && v.length) this.categories = v; }],
            ['orders.json', v => { if (Array.isArray(v)) this.orders = this.decryptStoredOrders(v); }],
            ['appointments.json', v => { if (Array.isArray(v)) this.appointments = v; }],
            ['admins.json', v => { if (Array.isArray(v)) this.admins = v; }],
            ['activity.json', v => { if (Array.isArray(v)) this.activityLog = v; }],
            ['settings.json', v => { if (v && typeof v === 'object') this.settings = this.mergeSettings(DEFAULT_SETTINGS, v); }]
          ];
          await Promise.allSettled(
            keys.map(async ([key, apply]) => {
              try {
                const val = await blobStore.get(key, { type: 'json' });
                if (val !== null) apply(val);
              } catch { /* ignore */ }
            })
          );
        }
        await Promise.allSettled([
          this.syncStoreMetaFromFirestore(true),
          this.syncFromFirestore(),
          this.syncOrdersFromFirestore(),
          this.syncAppointmentsFromFirestore()
        ]);
        this.normalizeAllProducts();
      })();
    }
    return this._initPromise;
  }

  async flushPendingSaves() {
    if (pendingBlobWrites.size === 0) return;
    await Promise.allSettled(Array.from(pendingBlobWrites));
  }

  mergeSettings(defaults, saved) {
    return {
      discountCampaign: { ...defaults.discountCampaign, ...(saved.discountCampaign || {}) },
      announcementBar: { ...defaults.announcementBar, ...(saved.announcementBar || {}) },
      heroSlides: Array.isArray(saved.heroSlides) && saved.heroSlides.length > 0 ? saved.heroSlides : defaults.heroSlides,
      storeConfig: { ...defaults.storeConfig, ...(saved.storeConfig || {}) }
    };
  }

  getDiscountRatesForProduct(p) {
    const camp = this.settings?.discountCampaign;
    if (camp && camp.active) {
      const matches =
        camp.scope === 'all' ||
        (camp.scope === 'category' && p.category === camp.targetCategory) ||
        (camp.scope === 'products' && Array.isArray(camp.targetProductIds) && camp.targetProductIds.includes(p.id));
      if (matches) {
        return {
          markupPct: Math.max(0, parseFloat(camp.markupPercent) || 0),
          discountPct: Math.min(95, Math.max(0, parseFloat(camp.discountPercent) ?? 7)),
          campaignName: camp.name || 'Sale'
        };
      }
    }
    return {
      markupPct: 0,
      discountPct: DISCOUNT_RATE * 100,
      campaignName: ''
    };
  }

  async syncAllFromFirestore() {
    await Promise.allSettled([
      this.syncFromFirestore(),
      this.syncOrdersFromFirestore(),
      this.syncAppointmentsFromFirestore()
    ]);
  }

  isOilCategory(category) {
    return category === 'cold-pressed-oil' || category === 'essential-oils';
  }

  normalizeProduct(p) {
    const basePrice = parseFloat(p.basePrice ?? p.price ?? 0);
    const { markupPct, discountPct } = this.getDiscountRatesForProduct(p);
    const originalPrice = Math.round(basePrice * (1 + markupPct / 100) * 100) / 100;
    const salePrice = Math.round(originalPrice * (1 - discountPct / 100) * 100) / 100;
    const weight = parseFloat(p.weight || 0) || 0;
    const isOil = this.isOilCategory(p.category);
    const weightUnit = (typeof p.weightUnit === 'string' && p.weightUnit.trim())
      ? p.weightUnit.trim()
      : (isOil ? 'ml' : 'g');
    const gramsForFormula = weightUnit === 'kg' ? weight * 1000 : (weightUnit === 'g' ? weight : 0);
    const pricePerGram = gramsForFormula > 0 ? (salePrice / gramsForFormula) : 0;

    // Clean image path to eliminate double /images/ or missing slashes
    let cleanImage = (p.image || '').trim();
    if (cleanImage && !cleanImage.startsWith('http://') && !cleanImage.startsWith('https://') && !cleanImage.startsWith('/banners/') && !cleanImage.startsWith('/uploads/')) {
      const cleanName = cleanImage.replace(/^(\/?images\/)+/i, '').replace(/^\/+/, '');
      cleanImage = `/images/${cleanName}`;
    }

    let variants = p.variants;
    // If explicit variants exist on any category (oil, kg/g/pc/item), preserve them without overwriting unit
    if (Array.isArray(variants) && variants.length > 0) {
      variants = variants.map(v => {
        const vBase = parseFloat(v.basePrice ?? v.originalPrice ?? v.price ?? 0);
        const vOrig = Math.round(vBase * (1 + markupPct / 100));
        const vSale = Math.round(vOrig * (1 - discountPct / 100));
        const vUnit = (typeof v.unit === 'string' && v.unit.trim()) ? v.unit.trim() : weightUnit;
        const rawSize = String(v.size || '').trim();
        return {
          size: rawSize || `1 ${vUnit}`,
          unit: vUnit,
          basePrice: vBase,
          originalPrice: vOrig,
          salePrice: vSale
        };
      });
    } else if (isOil) {
      // Auto-generate standard 3 sizes (30ml, 60ml, 120ml) only if an oil has no variants yet
      const refBase = basePrice > 0 ? basePrice : 500;
      const ratios = [
        { size: '30ml', factor: 0.65 },
        { size: '60ml', factor: 1.0 },
        { size: '120ml', factor: 1.85 }
      ];
      variants = ratios.map(r => {
        const vBase = Math.round(refBase * r.factor);
        const vOrig = Math.round(vBase * (1 + markupPct / 100));
        const vSale = Math.round(vOrig * (1 - discountPct / 100));
        return {
          size: r.size,
          unit: 'ml',
          basePrice: vBase,
          originalPrice: vOrig,
          salePrice: vSale
        };
      });
    }

    const parsedHomeOrder = Number(p.homeOrder);
    const homeOrder = (Number.isInteger(parsedHomeOrder) && parsedHomeOrder > 0) ? parsedHomeOrder : null;

    return {
      ...p,
      price: basePrice,
      basePrice,
      weight,
      weightUnit,
      featured: Boolean(p.featured),
      homeOrder,
      image: cleanImage || p.image,
      originalPrice,
      salePrice,
      discountPercent: discountPct,
      markupPercent: markupPct,
      pricePerGram,
      hasVariants: Array.isArray(variants) && variants.length > 0,
      variants: variants || []
    };
  }

  normalizeAllProducts() {
    this.products = this.products.map(p => this.normalizeProduct(p));
  }

  async syncFromFirestore() {
    if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY) return;
    try {
      let all = [];
      let pageToken = '';
      let fetchCount = 0;
      do {
        const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/products?pageSize=100&key=${FIREBASE_API_KEY}${pageToken ? '&pageToken=' + pageToken : ''}`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeout);

        if (!res.ok) break;
        const data = await res.json();
        if (data.documents) {
          for (const d of data.documents) {
            const id = d.name.split('/').pop();
            const f = d.fields || {};
            let desc = f.description?.stringValue || '';
            if (desc.startsWith('"') && desc.endsWith('"')) {
              desc = desc.slice(1, -1);
            }
            let img = f.image?.stringValue || '/banners/logo.png';
            if (!img.startsWith('/')) img = '/' + img;

            const rawOrder = parseInt(f.homeOrder?.integerValue || f.homeOrder?.doubleValue || 0, 10);
            const p = {
              id: id,
              name: f.name?.stringValue || '',
              category: f.category?.stringValue || '',
              price: parseFloat(f.price?.integerValue || f.price?.doubleValue || 0),
              weight: parseFloat(f.weight?.doubleValue || f.weight?.integerValue || 0),
              weightUnit: f.weightUnit?.stringValue || '',
              featured: Boolean(f.featured?.booleanValue),
              homeOrder: rawOrder > 0 ? rawOrder : null,
              description: desc,
              image: img,
              addedAt: d.createTime || new Date().toISOString()
            };

            if (f.variants?.arrayValue?.values) {
              p.variants = f.variants.arrayValue.values.map(v => {
                const vf = v.mapValue?.fields || {};
                return {
                  size: vf.size?.stringValue || String(vf.size?.integerValue || ''),
                  unit: vf.unit?.stringValue || 'ml',
                  price: parseFloat(vf.price?.integerValue || vf.price?.doubleValue || 0)
                };
              });
            }
            all.push(this.normalizeProduct(p));
          }
        }
        pageToken = data.nextPageToken || '';
        fetchCount++;
      } while (pageToken && fetchCount < 10);

      if (all.length > 0) {
        this.products = all;
        writeJsonFile('products_cache.json', this.products);
        console.log(`Synced ${this.products.length} products from Firestore successfully.`);
      }
    } catch (err) {
      console.warn('Firestore sync skipped or unavailable; serving cached products:', err.message);
    }
  }

  async syncOrdersFromFirestore() {
    if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY) return;
    try {
      let orders = [];
      let hasPlaintextOrders = false;
      let pageToken = '';
      do {
        const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/orders?pageSize=100&key=${FIREBASE_API_KEY}${pageToken ? '&pageToken=' + pageToken : ''}`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeout);

        if (!res.ok) break;
        const data = await res.json();
        if (data.documents) {
          for (const d of data.documents) {
            const id = d.name.split('/').pop();
            const f = d.fields || {};

            const encryptedFields = f.encryptedPayload?.mapValue?.fields;
            if (encryptedFields) {
              const decrypted = decryptJson({
                version: Number(encryptedFields.version?.integerValue || 0),
                algorithm: encryptedFields.algorithm?.stringValue || '',
                keyId: encryptedFields.keyId?.stringValue || '',
                kemCiphertext: encryptedFields.kemCiphertext?.stringValue || '',
                iv: encryptedFields.iv?.stringValue || '',
                authTag: encryptedFields.authTag?.stringValue || '',
                ciphertext: encryptedFields.ciphertext?.stringValue || ''
              });
              orders.push({
                ...decrypted,
                id,
                date: f.date?.stringValue || decrypted.date,
                status: f.status?.stringValue || decrypted.status || 'pending',
                assignedTo: f.assignedTo?.stringValue || decrypted.assignedTo || null,
                fulfilledAt: f.fulfilledAt?.stringValue || decrypted.fulfilledAt || null,
                fulfilledBy: f.fulfilledBy?.stringValue || decrypted.fulfilledBy || null
              });
              continue;
            }

            hasPlaintextOrders = true;
            
            const customerField = f.customer?.mapValue?.fields || {};
            const customer = {
              name: customerField.name?.stringValue || '',
              email: customerField.email?.stringValue || '',
              phone: customerField.phone?.stringValue || '',
              address: customerField.address?.stringValue || ''
            };

            let items = [];
            if (f.items?.arrayValue?.values) {
              items = f.items.arrayValue.values.map(v => {
                const itemFields = v.mapValue?.fields || {};
                return {
                  id: itemFields.id?.stringValue || '',
                  name: itemFields.name?.stringValue || '',
                  price: parseFloat(itemFields.price?.integerValue || itemFields.price?.doubleValue || 0),
                  originalPrice: parseFloat(itemFields.originalPrice?.integerValue || itemFields.originalPrice?.doubleValue || 0),
                  salePrice: parseFloat(itemFields.salePrice?.integerValue || itemFields.salePrice?.doubleValue || 0),
                  quantity: parseInt(itemFields.quantity?.integerValue || 1),
                  category: itemFields.category?.stringValue || '',
                  image: itemFields.image?.stringValue || ''
                };
              });
            }

            orders.push({
              id,
              date: f.date?.stringValue || d.createTime || new Date().toISOString(),
              customer,
              items,
              paymentMethod: f.paymentMethod?.stringValue || 'Cash on Delivery',
              subtotal: parseFloat(f.subtotal?.integerValue || f.subtotal?.doubleValue || 0),
              shipping: parseFloat(f.shipping?.integerValue || f.shipping?.doubleValue || 0),
              total: parseFloat(f.total?.integerValue || f.total?.doubleValue || 0),
              status: f.status?.stringValue || 'pending',
              assignedTo: f.assignedTo?.stringValue || null,
              fulfilledAt: f.fulfilledAt?.stringValue || null,
              fulfilledBy: f.fulfilledBy?.stringValue || null
            });
          }
        }
        pageToken = data.nextPageToken || '';
      } while (pageToken);

      if (orders.length > 0) {
        orders.sort((a, b) => new Date(b.date) - new Date(a.date));
        this.orders = orders;
        this.writeOrdersToStorage();
        if (isPqEncryptionEnabled() && hasPlaintextOrders) {
          await Promise.allSettled(this.orders.map(order => this.saveOrderToFirestore(order)));
        }
        console.log(`Synced ${this.orders.length} orders from Firestore successfully.`);
      }
    } catch (err) {
      console.warn('Orders sync notice:', err.message);
    }
  }

  async syncAppointmentsFromFirestore() {
    if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY) return;
    try {
      let appointments = [];
      let pageToken = '';
      do {
        const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/appointments?pageSize=100&key=${FIREBASE_API_KEY}${pageToken ? '&pageToken=' + pageToken : ''}`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeout);

        if (!res.ok) break;
        const data = await res.json();
        if (data.documents) {
          for (const d of data.documents) {
            const id = d.name.split('/').pop();
            const f = d.fields || {};
            appointments.push({
              id,
              name: f.name?.stringValue || '',
              phone: f.phone?.stringValue || '',
              email: f.email?.stringValue || '',
              date: f.date?.stringValue || '',
              time: f.time?.stringValue || '',
              concern: f.concern?.stringValue || '',
              status: f.status?.stringValue || 'pending',
              createdAt: f.createdAt?.stringValue || d.createTime || new Date().toISOString()
            });
          }
        }
        pageToken = data.nextPageToken || '';
      } while (pageToken);

      if (appointments.length > 0) {
        appointments.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        this.appointments = appointments;
        writeJsonFile('appointments.json', this.appointments);
        console.log(`Synced ${this.appointments.length} appointments from Firestore successfully.`);
      }
    } catch (err) {
      console.warn('Appointments sync notice:', err.message);
    }
  }

  // --- Products CRUD & Homepage Ordering ---
  getHomeOrderedProducts(list = this.products) {
    const numbered = [];
    const rest = [];
    for (const p of list) {
      if (p.homeOrder && p.homeOrder > 0) {
        numbered.push(p);
      } else {
        rest.push(p);
      }
    }
    numbered.sort((a, b) => a.homeOrder - b.homeOrder);
    return [...numbered, ...rest];
  }

  getAllProducts() {
    return this.getHomeOrderedProducts(this.products);
  }

  getFeaturedProducts() {
    return this.getHomeOrderedProducts(this.products.filter(p => p.featured));
  }

  getProductById(id) {
    return this.products.find(p => p.id === id);
  }

  getProductsByCategory(category) {
    if (!category || category === 'home' || category === 'all') {
      return this.getAllProducts();
    }
    return this.getHomeOrderedProducts(this.products.filter(p => p.category === category));
  }

  applyOrderExchange(targetProduct, requestedOrder) {
    const cleanTargetOrder = (requestedOrder !== undefined && requestedOrder !== null && requestedOrder !== '' && Number(requestedOrder) > 0)
      ? Math.floor(Number(requestedOrder))
      : null;

    const oldOrder = targetProduct.homeOrder && targetProduct.homeOrder > 0 ? targetProduct.homeOrder : null;
    if (cleanTargetOrder === oldOrder) {
      return { swappedWith: null };
    }

    let swappedWith = null;
    if (cleanTargetOrder !== null) {
      const occupant = this.products.find(p => p.id !== targetProduct.id && p.homeOrder === cleanTargetOrder);
      if (occupant) {
        if (oldOrder !== null) {
          occupant.homeOrder = oldOrder;
        } else {
          const maxOrder = this.products.reduce((max, p) => Math.max(max, p.homeOrder || 0), 0);
          occupant.homeOrder = maxOrder + 1;
        }
        swappedWith = occupant;
      }
    }

    targetProduct.homeOrder = cleanTargetOrder;
    return { swappedWith };
  }

  updateProductHomeDisplay(id, { featured, homeOrder }, performedBy = 'admin') {
    const index = this.products.findIndex(p => p.id === id);
    if (index === -1) return null;

    const target = this.products[index];
    if (featured !== undefined) {
      target.featured = Boolean(featured);
    }

    let swappedWith = null;
    if (homeOrder !== undefined) {
      const result = this.applyOrderExchange(target, homeOrder);
      swappedWith = result.swappedWith;
    }

    target.updatedAt = new Date().toISOString();
    this.products[index] = this.normalizeProduct(target);
    const updatedTarget = this.products[index];

    if (swappedWith) {
      const occIdx = this.products.findIndex(p => p.id === swappedWith.id);
      if (occIdx !== -1) {
        this.products[occIdx].updatedAt = new Date().toISOString();
        this.products[occIdx] = this.normalizeProduct(this.products[occIdx]);
        swappedWith = this.products[occIdx];
        trackPendingWrite(this.saveProductToFirestore(swappedWith).catch(() => {}));
      }
    }

    writeJsonFile('products_cache.json', this.products);
    trackPendingWrite(this.saveProductToFirestore(updatedTarget).catch(() => {}));
    trackPendingWrite(this.saveStoreMetaToFirestore({ productsChanged: true }).catch(() => {}));

    const summary = swappedWith
      ? `Set "${updatedTarget.name}" to #${updatedTarget.homeOrder} (exchanged with "${swappedWith.name}", now #${swappedWith.homeOrder})`
      : `Updated homepage display for "${updatedTarget.name}" (featured=${updatedTarget.featured}, #${updatedTarget.homeOrder ?? 'none'})`;
    this.logActivity('HOME_DISPLAY_UPDATED', summary, performedBy);

    return { product: updatedTarget, swappedWith };
  }

  searchProducts(query) {
    if (!query) return [];
    const q = query.toLowerCase().trim();
    return this.products.filter(p => 
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.description && p.description.toLowerCase().includes(q)) ||
      (p.category && p.category.toLowerCase().includes(q))
    );
  }

  addProduct(productData, performedBy = 'admin') {
    const id = productData.id || `prod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newProduct = this.normalizeProduct({
      id,
      ...productData,
      homeOrder: null,
      addedAt: new Date().toISOString(),
      addedBy: performedBy
    });

    this.products.unshift(newProduct);
    let swappedWith = null;
    if (productData.homeOrder !== undefined && productData.homeOrder !== null && productData.homeOrder !== '') {
      const swapRes = this.applyOrderExchange(this.products[0], productData.homeOrder);
      swappedWith = swapRes.swappedWith;
      this.products[0] = this.normalizeProduct(this.products[0]);
      if (swappedWith) {
        const occIdx = this.products.findIndex(p => p.id === swappedWith.id);
        if (occIdx !== -1) {
          this.products[occIdx] = this.normalizeProduct(this.products[occIdx]);
          trackPendingWrite(this.saveProductToFirestore(this.products[occIdx]).catch(() => {}));
        }
      }
    }

    writeJsonFile('products_cache.json', this.products);
    this.logActivity('PRODUCT_ADDED', `Product "${newProduct.name}" added`, performedBy);

    // Persist to Firestore if configured
    trackPendingWrite(this.saveProductToFirestore(this.products[0]).catch(() => {}));
    trackPendingWrite(this.saveStoreMetaToFirestore({ productsChanged: true }).catch(() => {}));
    return this.products[0];
  }

  updateProduct(id, productData, performedBy = 'admin') {
    const index = this.products.findIndex(p => p.id === id);
    if (index === -1) return null;

    const existing = this.products[index];
    const requestedHomeOrder = productData.homeOrder;
    const merged = {
      ...existing,
      ...productData,
      homeOrder: existing.homeOrder ?? null,
      id,
      updatedAt: new Date().toISOString()
    };
    if (productData.price !== undefined) {
      merged.basePrice = parseFloat(productData.price);
    }
    if (Array.isArray(productData.variants)) {
      merged.variants = productData.variants.map(v => ({
        ...v,
        basePrice: parseFloat(v.originalPrice || v.price || 0)
      }));
    }

    if (requestedHomeOrder !== undefined) {
      const swapRes = this.applyOrderExchange(merged, requestedHomeOrder);
      if (swapRes.swappedWith) {
        const occIdx = this.products.findIndex(p => p.id === swapRes.swappedWith.id);
        if (occIdx !== -1) {
          this.products[occIdx] = this.normalizeProduct(this.products[occIdx]);
          trackPendingWrite(this.saveProductToFirestore(this.products[occIdx]).catch(() => {}));
        }
      }
    }

    const updated = this.normalizeProduct(merged);

    this.products[index] = updated;
    writeJsonFile('products_cache.json', this.products);
    this.logActivity('PRODUCT_UPDATED', `Product "${updated.name}" updated`, performedBy);

    trackPendingWrite(this.saveProductToFirestore(updated).catch(() => {}));
    trackPendingWrite(this.saveStoreMetaToFirestore({ productsChanged: true }).catch(() => {}));
    return updated;
  }

  deleteProduct(id, performedBy = 'admin') {
    const index = this.products.findIndex(p => p.id === id);
    if (index === -1) return false;

    const removed = this.products.splice(index, 1)[0];
    writeJsonFile('products_cache.json', this.products);
    this.logActivity('PRODUCT_DELETED', `Product "${removed.name}" deleted`, performedBy);

    trackPendingWrite(this.deleteProductFromFirestore(id).catch(() => {}));
    trackPendingWrite(this.saveStoreMetaToFirestore({ productsChanged: true }).catch(() => {}));
    return true;
  }

  bulkAddProducts(productsArray, performedBy = 'admin') {
    let count = 0;
    for (const item of productsArray) {
      if (item.name && item.category) {
        const id = `prod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const normalized = this.normalizeProduct({
          id,
          ...item,
          addedAt: new Date().toISOString(),
          addedBy: performedBy
        });
        this.products.unshift(normalized);
        count++;
      }
    }
    writeJsonFile('products_cache.json', this.products);
    this.logActivity('BULK_PRODUCTS_ADDED', `${count} products added via bulk upload`, performedBy);
    trackPendingWrite(this.saveStoreMetaToFirestore({ productsChanged: true }).catch(() => {}));
    return count;
  }

  async saveProductToFirestore(p) {
    if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY) return;
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/products/${p.id}?key=${FIREBASE_API_KEY}`;
      const weightVal = Number(p.weight || 0);
      const fields = {
        name: { stringValue: p.name || '' },
        category: { stringValue: p.category || '' },
        price: { integerValue: String(Math.round(p.basePrice ?? p.price ?? 0)) },
        weight: Number.isInteger(weightVal) ? { integerValue: String(weightVal) } : { doubleValue: weightVal },
        weightUnit: { stringValue: p.weightUnit || (this.isOilCategory(p.category) ? 'ml' : 'g') },
        featured: { booleanValue: Boolean(p.featured) },
        homeOrder: { integerValue: String(p.homeOrder && p.homeOrder > 0 ? p.homeOrder : 0) },
        description: { stringValue: p.description || '' },
        image: { stringValue: p.image || '' }
      };

      if (p.hasVariants && Array.isArray(p.variants)) {
        fields.variants = {
          arrayValue: {
            values: p.variants.map(v => ({
              mapValue: {
                fields: {
                  size: { stringValue: String(v.size || '') },
                  unit: { stringValue: String(v.unit || 'ml') },
                  price: { integerValue: String(Math.round(v.basePrice ?? v.originalPrice ?? v.price ?? 0)) }
                }
              }
            }))
          }
        };
      }

      await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields })
      });
    } catch (err) {
      console.warn('Firestore write warning:', err.message);
    }
  }

  async deleteProductFromFirestore(id) {
    if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY) return;
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/products/${id}?key=${FIREBASE_API_KEY}`;
      await fetch(url, { method: 'DELETE' });
    } catch (err) {
      console.warn('Firestore delete warning:', err.message);
    }
  }

  // --- Orders CRUD ---
  getOrders() {
    return this.orders;
  }

  addOrder(orderData) {
    const id = `order_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newOrder = {
      id,
      date: new Date().toISOString(),
      status: 'pending',
      assignedTo: null,
      ...orderData
    };
    this.orders.unshift(newOrder);
    this.writeOrdersToStorage();
    this.logActivity('ORDER_CREATED', `New order #${id} placed for Rs.${newOrder.total}`, newOrder.customer?.email || 'guest');
    trackPendingWrite(this.saveOrderToFirestore(newOrder).catch(err => {
      console.warn('Firestore order write warning:', err.message);
    }));
    return newOrder;
  }

  updateOrderStatus(orderId, status, assignedTo = undefined, performedBy = 'admin') {
    const order = this.orders.find(o => o.id === orderId);
    if (!order) return null;

    if (status) order.status = status;
    if (assignedTo !== undefined) order.assignedTo = assignedTo;
    order.updatedAt = new Date().toISOString();
    if (status === 'fulfilled') {
      order.fulfilledAt = new Date().toISOString();
      order.fulfilledBy = performedBy;
    }

    this.writeOrdersToStorage();
    this.logActivity('ORDER_UPDATED', `Order #${orderId} marked as ${status}`, performedBy);

    // Sync status change to Firestore
    trackPendingWrite(this.saveOrderStatusToFirestore(orderId, status, assignedTo, performedBy).catch(err => {
      console.warn('Firestore order status sync warning:', err.message);
    }));
    return order;
  }

  async saveOrderToFirestore(order) {
    if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY) return;

    const numberField = (value) => {
      const number = Number(value || 0);
      return Number.isInteger(number)
        ? { integerValue: String(number) }
        : { doubleValue: String(number) };
    };
    const stringField = (value) => ({ stringValue: String(value ?? '') });
    const nullableStringField = (value) => value === null || value === undefined
      ? { nullValue: 'NULL_VALUE' }
      : stringField(value);
    const itemFields = (item) => ({
      id: stringField(item.id),
      originalProductId: nullableStringField(item.originalProductId),
      name: stringField(item.name),
      category: stringField(item.category),
      variantSize: nullableStringField(item.variantSize),
      quantity: numberField(item.quantity),
      salePrice: numberField(item.salePrice),
      originalPrice: numberField(item.originalPrice),
      lineTotal: numberField(item.lineTotal),
      image: stringField(item.image),
      isCustomFormula: { booleanValue: Boolean(item.isCustomFormula) }
    });

    let fields;
    if (isPqEncryptionEnabled()) {
      const envelope = encryptJson(order);
      fields = {
        date: stringField(order.date),
        status: stringField(order.status || 'pending'),
        encryption: stringField(envelope.algorithm),
        encryptedPayload: {
          mapValue: {
            fields: {
              version: numberField(envelope.version),
              algorithm: stringField(envelope.algorithm),
              keyId: stringField(envelope.keyId),
              kemCiphertext: stringField(envelope.kemCiphertext),
              iv: stringField(envelope.iv),
              authTag: stringField(envelope.authTag),
              ciphertext: stringField(envelope.ciphertext)
            }
          }
        }
      };
    } else {
      fields = {
        date: stringField(order.date),
        status: stringField(order.status || 'pending'),
        assignedTo: nullableStringField(order.assignedTo),
        paymentMethod: stringField(order.paymentMethod || 'Cash on Delivery'),
        subtotal: numberField(order.subtotal),
        shipping: numberField(order.shipping),
        total: numberField(order.total),
        customer: {
          mapValue: {
            fields: {
              name: stringField(order.customer?.name),
              email: stringField(order.customer?.email),
              phone: stringField(order.customer?.phone),
              address: stringField(order.customer?.address)
            }
          }
        },
        items: {
          arrayValue: {
            values: Array.isArray(order.items)
              ? order.items.map(item => ({ mapValue: { fields: itemFields(item) } }))
              : []
          }
        }
      };
    }

    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/orders/${encodeURIComponent(order.id)}?key=${encodeURIComponent(FIREBASE_API_KEY)}`;
    const response = await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields })
    });
    if (!response.ok) {
      throw new Error(`Firestore order write failed with status ${response.status}`);
    }
  }

  async saveOrderStatusToFirestore(orderId, status, assignedTo, performedBy) {
    if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY) return;
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/orders/${encodeURIComponent(orderId)}?updateMask.fieldPaths=status&updateMask.fieldPaths=assignedTo&updateMask.fieldPaths=fulfilledBy&updateMask.fieldPaths=fulfilledAt&key=${encodeURIComponent(FIREBASE_API_KEY)}`;
      const fields = {
        status: { stringValue: status || 'pending' },
        assignedTo: assignedTo === null || assignedTo === undefined
          ? { nullValue: 'NULL_VALUE' }
          : { stringValue: String(assignedTo) },
        fulfilledBy: { stringValue: performedBy || 'admin' },
        fulfilledAt: { stringValue: new Date().toISOString() }
      };
      const response = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields })
      });
      if (!response.ok) {
        throw new Error(`Firestore order status write failed with status ${response.status}`);
      }
    } catch (err) {
      throw err;
    }
  }

  // --- Appointments CRUD ---
  getAppointments() {
    return this.appointments;
  }

  addAppointment(appointmentData) {
    const id = `apt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newAppointment = {
      id,
      createdAt: new Date().toISOString(),
      status: 'pending',
      ...appointmentData
    };
    this.appointments.unshift(newAppointment);
    writeJsonFile('appointments.json', this.appointments);
    this.logActivity('APPOINTMENT_BOOKED', `Appointment booked for ${newAppointment.name} on ${newAppointment.date}`, newAppointment.email || 'guest');
    return newAppointment;
  }

  updateAppointmentStatus(id, status, performedBy = 'admin') {
    const appointment = this.appointments.find(a => a.id === id);
    if (!appointment) return null;

    appointment.status = status;
    appointment.updatedAt = new Date().toISOString();
    writeJsonFile('appointments.json', this.appointments);
    this.logActivity('APPOINTMENT_UPDATED', `Appointment #${id} updated to ${status}`, performedBy);

    // Sync status change to Firestore
    this.saveAppointmentStatusToFirestore(id, status).catch(() => {});
    return appointment;
  }

  async saveAppointmentStatusToFirestore(appointmentId, status) {
    if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY) return;
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/appointments/${appointmentId}?updateMask.fieldPaths=status&key=${FIREBASE_API_KEY}`;
      const fields = {
        status: { stringValue: status }
      };
      await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields })
      });
    } catch (err) {
      console.warn('Firestore appointment status sync warning:', err.message);
    }
  }

  // --- Categories ---
  getCategories() {
    return this.categories;
  }

  addCategory(name, slug, performedBy = 'admin') {
    const cleanName = String(name || '').trim().slice(0, 60);
    const cleanSlug = String(slug || cleanName)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const RESERVED_SLUGS = new Set([
      'home', 'all', 'admin', 'api', 'cart', 'checkout', 'login', 'search',
      'contact', 'book-appointment', 'appointment', 'product', 'category',
      'shipping-policy', 'returns-policy', 'privacy-policy', 'terms', 'health'
    ]);

    if (!cleanName || !cleanSlug) {
      return { error: 'Valid category name and URL slug are required' };
    }
    if (RESERVED_SLUGS.has(cleanSlug)) {
      return { error: `Category slug "${cleanSlug}" is reserved` };
    }
    if (this.categories.some(c => c.slug === cleanSlug || c.id === cleanSlug)) {
      return { error: `Category "${cleanSlug}" already exists` };
    }

    const newCat = {
      id: cleanSlug,
      name: cleanName,
      slug: cleanSlug,
      addedAt: new Date().toISOString()
    };
    this.categories.push(newCat);
    writeJsonFile('categories.json', this.categories);
    trackPendingWrite(this.saveStoreMetaToFirestore({ categoriesChanged: true }).catch(() => {}));
    this.logActivity('CATEGORY_ADDED', `Category "${cleanName}" (/${cleanSlug}) added`, performedBy);
    return { category: newCat };
  }

  deleteCategory(categoryId, performedBy = 'admin') {
    const idx = this.categories.findIndex(c => c.id === categoryId || c.slug === categoryId);
    if (idx === -1) return false;
    const removed = this.categories.splice(idx, 1)[0];
    writeJsonFile('categories.json', this.categories);
    trackPendingWrite(this.saveStoreMetaToFirestore({ categoriesChanged: true }).catch(() => {}));
    this.logActivity('CATEGORY_DELETED', `Category "${removed.name}" deleted`, performedBy);
    return true;
  }

  // --- Admins ---
  getAdmins() {
    return this.admins;
  }

  addAdmin(name, email, passwordHash, performedBy = 'superadmin') {
    const newAdmin = {
      id: `admin_${Date.now()}`,
      name,
      email,
      password: passwordHash,
      role: 'admin',
      active: true,
      addedBy: performedBy,
      addedAt: new Date().toISOString()
    };
    this.admins.push(newAdmin);
    writeJsonFile('admins.json', this.admins);
    this.logActivity('ADMIN_ADDED', `Admin ${name} (${email}) added`, performedBy);
    return newAdmin;
  }

  removeAdmin(adminId, performedBy = 'superadmin') {
    const idx = this.admins.findIndex(a => a.id === adminId);
    if (idx === -1) return false;
    const removed = this.admins.splice(idx, 1)[0];
    writeJsonFile('admins.json', this.admins);
    this.logActivity('ADMIN_REMOVED', `Admin ${removed.name} removed`, performedBy);
    return true;
  }

  toggleAdminStatus(adminId, active, performedBy = 'superadmin') {
    const admin = this.admins.find(a => a.id === adminId);
    if (!admin) return null;
    admin.active = active;
    writeJsonFile('admins.json', this.admins);
    this.logActivity(active ? 'ADMIN_ACTIVATED' : 'ADMIN_DEACTIVATED', `Admin ${admin.name} ${active ? 'activated' : 'deactivated'}`, performedBy);
    return admin;
  }

  // --- Store Settings, Discount Campaigns & Banner CMS ---
  getSettings() {
    return this.settings;
  }

  updateSettings(partialSettings, performedBy = 'admin') {
    if (partialSettings.announcementBar) {
      this.settings.announcementBar = {
        ...this.settings.announcementBar,
        ...partialSettings.announcementBar
      };
    }
    if (Array.isArray(partialSettings.heroSlides)) {
      this.settings.heroSlides = partialSettings.heroSlides.filter(s => s && s.desktopImage);
    }
    if (partialSettings.storeConfig) {
      this.settings.storeConfig = {
        ...this.settings.storeConfig,
        ...partialSettings.storeConfig
      };
    }
    writeJsonFile('settings.json', this.settings);
    trackPendingWrite(this.saveStoreMetaToFirestore({ settingsChanged: true }).catch(() => {}));
    this.logActivity('SETTINGS_UPDATED', 'Store banners/settings updated', performedBy);
    return this.settings;
  }

  updateDiscountCampaign(campaignData, performedBy = 'admin') {
    this.settings.discountCampaign = {
      active: campaignData.active !== false,
      name: String(campaignData.name || 'Sale Campaign').slice(0, 80),
      scope: ['all', 'category', 'products'].includes(campaignData.scope) ? campaignData.scope : 'all',
      targetCategory: String(campaignData.targetCategory || ''),
      targetProductIds: Array.isArray(campaignData.targetProductIds) ? campaignData.targetProductIds : [],
      markupPercent: Math.max(0, Math.min(300, parseFloat(campaignData.markupPercent) || 0)),
      discountPercent: Math.max(0, Math.min(90, parseFloat(campaignData.discountPercent) ?? 7)),
      updatedAt: new Date().toISOString()
    };
    writeJsonFile('settings.json', this.settings);
    this.normalizeAllProducts();
    writeJsonFile('products_cache.json', this.products);
    trackPendingWrite(this.saveStoreMetaToFirestore({ settingsChanged: true }).catch(() => {}));
    const c = this.settings.discountCampaign;
    this.logActivity(
      'DISCOUNT_CAMPAIGN_UPDATED',
      `Campaign "${c.name}" (${c.active ? 'ACTIVE' : 'INACTIVE'}): +${c.markupPercent}% markup, ${c.discountPercent}% OFF on scope=${c.scope}${c.targetCategory ? ':' + c.targetCategory : ''}`,
      performedBy
    );
    return this.settings.discountCampaign;
  }

  resetDiscountCampaign(performedBy = 'admin') {
    this.settings.discountCampaign = {
      ...DEFAULT_SETTINGS.discountCampaign,
      updatedAt: new Date().toISOString()
    };
    writeJsonFile('settings.json', this.settings);
    this.normalizeAllProducts();
    writeJsonFile('products_cache.json', this.products);
    trackPendingWrite(this.saveStoreMetaToFirestore({ settingsChanged: true }).catch(() => {}));
    this.logActivity('DISCOUNT_CAMPAIGN_RESET', 'Reset all products to standard pricing (0% markup and 0% discount)', performedBy);
    return this.settings.discountCampaign;
  }

  // --- Activity Log ---
  getActivityLogs() {
    return this.activityLog;
  }

  logActivity(action, details, performedBy = 'system') {
    const entry = {
      id: `log_${Date.now()}`,
      action,
      details,
      performedBy,
      date: new Date().toISOString()
    };
    this.activityLog.unshift(entry);
    if (this.activityLog.length > 500) {
      this.activityLog = this.activityLog.slice(0, 500);
    }
    writeJsonFile('activity.json', this.activityLog);
  }
}

export const store = new DataStore();
