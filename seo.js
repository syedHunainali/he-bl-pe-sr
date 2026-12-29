import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = (typeof import.meta !== 'undefined' && import.meta.url)
  ? path.dirname(fileURLToPath(import.meta.url))
  : (process.env.LAMBDA_TASK_ROOT || process.cwd());
const ROOT_DIR = path.resolve(__dirname, '.');

const SITE_URL = (process.env.SITE_URL || 'https://mubarakpansar.store').replace(/\/$/, '');
const DEFAULT_STORE_THUMBNAIL = `${SITE_URL}/uploads/mubarak-pansar-og-1200x630.png`;

const CATEGORY_IMAGES = {
  'dry-fruits': `${SITE_URL}/banners/collection-1.webp`,
  'herbal-tea': `${SITE_URL}/banners/collection-2.webp`,
  'honey': `${SITE_URL}/banners/collection-3.webp`,
  'seeds': `${SITE_URL}/banners/collection-4.webp`,
  'supplements': `${SITE_URL}/banners/collection-5.webp`,
  'essential-oils': `${SITE_URL}/banners/collection-6.webp`,
  'cold-pressed-oil': `${SITE_URL}/banners/Banner2.webp`,
  'herbs': `${SITE_URL}/banners/Banner1.webp`,
  'custom-formula': DEFAULT_STORE_THUMBNAIL
};

const CATEGORY_SLUGS = new Set([
  'dry-fruits',
  'herbal-tea',
  'honey',
  'seeds',
  'supplements',
  'custom-formula',
  'cold-pressed-oil',
  'essential-oils',
  'herbs'
]);

const NOINDEX_PATHS = new Set(['/cart', '/checkout', '/login', '/search', '/admin']);

const CATEGORY_META = {
  'dry-fruits': {
    h1: 'Dry Fruits',
    title: 'Dry Fruits Online in Karachi | Mubarak Pansar',
    desc: 'Order almonds, walnuts, pistachios, pecans and Medjool dates online in Karachi. Cash on delivery, free shipping above Rs. 2,000.'
  },
  'herbal-tea': {
    h1: 'Herbal Tea',
    title: 'Herbal Tea Online in Karachi | Mubarak Pansar',
    desc: 'Buy Moringa and other herbal teas online in Karachi, packed in 100 g. Cash on delivery across Pakistan, free shipping above Rs. 2,000.'
  },
  'honey': {
    h1: 'Honey',
    title: 'Natural Honey Online in Karachi | Mubarak Pansar',
    desc: 'Shop Sidr, Manuka, Thyme, Lavender and Wildflower honey online in Karachi. Cash on delivery across Pakistan, free shipping above Rs. 2,000.'
  },
  'seeds': {
    h1: 'Seeds',
    title: 'Herbal & Edible Seeds in Karachi | Mubarak Pansar',
    desc: 'Shop chia seeds, basil seeds (tukh malanga), flax seeds, kalonji, and culinary herbal seeds online from Mubarak Pansar Karachi, Pakistan.'
  },
  'supplements': {
    h1: 'Supplements',
    title: 'Herbal Supplements & Extracts | Mubarak Pansar',
    desc: 'Explore traditional herbal supplements, powders, and extracts prepared at Mubarak Pansar in Karachi with nationwide Cash on Delivery.'
  },
  'custom-formula': {
    h1: 'Create Your Custom Herbal Formula',
    title: 'Custom Herbal Formula Online | Mubarak Pansar Karachi',
    desc: 'Build a custom herbal formula online by selecting your herbs, powder or solid form, and exact gram weights at Mubarak Pansar Karachi.'
  },
  'cold-pressed-oil': {
    h1: 'Cold Pressed Oil',
    title: 'Cold Pressed Oils Online in Karachi | Mubarak Pansar',
    desc: 'Shop cold-pressed black sesame, castor, neem and rosehip oils online in Karachi. Cash on delivery across Pakistan, free shipping above Rs. 2,000.'
  },
  'essential-oils': {
    h1: 'Essential Oils',
    title: 'Essential Oils in Karachi & Pakistan | Mubarak Pansar',
    desc: 'Browse lavender, rosemary, tea tree, eucalyptus, frankincense, and citrus essential oils in 30ml, 60ml & 120ml bottles at Mubarak Pansar.'
  },
  'herbs': {
    h1: 'Herbs & Jari Booti',
    title: 'Herbs & Jari Booti Online in Pakistan | Mubarak Pansar',
    desc: 'Buy raw herbs, powders and jari booti online from a Karachi pansar store. Order by weight, pay on delivery, free shipping above Rs. 2,000.'
  }
};

let cachedHtml = '';

function resolveTemplatePath() {
  const candidates = [
    path.resolve(__dirname, 'index.html'),
    path.resolve(__dirname, '..', 'index.html'),
    path.resolve(__dirname, '../..', 'index.html'),
    process.env.LAMBDA_TASK_ROOT ? path.resolve(process.env.LAMBDA_TASK_ROOT, 'index.html') : '',
    path.resolve(process.cwd(), 'index.html')
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return path.join(ROOT_DIR, 'index.html');
}

function getBaseHtml() {
  if (!cachedHtml || process.env.NODE_ENV !== 'production') {
    cachedHtml = fs.readFileSync(resolveTemplatePath(), 'utf-8');
  }
  return cachedHtml;
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

const SSR_MISSING_IMG_SVG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='260' height='180' viewBox='0 0 260 180'%3E%3Crect width='260' height='180' fill='%23eef1ee'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23777' font-family='sans-serif' font-size='14'%3EMubarak Pansar%3C/text%3E%3C/svg%3E";

function formatProductUnitBadge(p) {
  if (p.hasVariants && Array.isArray(p.variants) && p.variants.length > 0) {
    return '';
  }
  const w = Number(p.weight || 0);
  if (!Number.isFinite(w) || w <= 0) return '';
  const unit = String(p.weightUnit || 'g').trim();
  if (unit === 'pc') return `<span class="product-weight">(${w} ${w === 1 ? 'pc' : 'pcs'})</span>`;
  if (unit === 'item' || unit === 'pack' || unit === 'bottle') {
    return `<span class="product-weight">(${w} ${escapeHtml(unit)}${w === 1 ? '' : 's'})</span>`;
  }
  return `<span class="product-weight">(${w}${escapeHtml(unit)})</span>`;
}

function getEffectiveProductPrice(p) {
  const hasVariants = p.hasVariants && Array.isArray(p.variants) && p.variants.length > 0;
  const firstVar = hasVariants ? p.variants[0] : null;
  return Number(firstVar ? (firstVar.salePrice ?? firstVar.originalPrice ?? firstVar.basePrice) : (p.salePrice ?? p.price ?? 0));
}

function buildProductSchemaObject(p, canonicalUrl) {
  const salePrice = getEffectiveProductPrice(p);
  const imgUrl = p.image && p.image.startsWith('http') ? p.image : `${SITE_URL}${p.image || '/banners/logo.png'}`;
  const cleanDesc = p.description
    ? p.description.replace(/["<>]/g, "'").slice(0, 155)
    : `Buy ${p.name} online from Mubarak Pansar in Karachi, Pakistan.`;
  const shippingCost = salePrice >= 2000 ? '0.00' : '200.00';

  return {
    '@type': 'Product',
    name: p.name,
    image: [imgUrl],
    description: cleanDesc,
    sku: p.id,
    brand: { '@type': 'Brand', name: 'Mubarak Pansar' },
    offers: {
      '@type': 'Offer',
      url: canonicalUrl,
      priceCurrency: 'PKR',
      price: salePrice.toFixed(2),
      priceValidUntil: '2027-12-31',
      itemCondition: 'https://schema.org/NewCondition',
      availability: 'https://schema.org/InStock',
      shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: {
          '@type': 'MonetaryAmount',
          value: shippingCost,
          currency: 'PKR'
        },
        shippingDestination: {
          '@type': 'DefinedRegion',
          addressCountry: 'PK'
        }
      },
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: 'PK',
        returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: 7,
        url: `${SITE_URL}/returns-policy`
      },
      seller: { '@type': 'Organization', name: 'Mubarak Pansar' }
    }
  };
}

function buildProductListSchema(products, listName) {
  if (!Array.isArray(products) || products.length === 0) return '';
  const payload = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: listName,
    itemListElement: products.map((p, index) => {
      const productUrl = `${SITE_URL}/product/${p.category}/${p.id}`;
      return {
        '@type': 'ListItem',
        position: index + 1,
        url: productUrl,
        item: buildProductSchemaObject(p, productUrl)
      };
    })
  };
  return `\n    <script type="application/ld+json">\n    ${JSON.stringify(payload)}\n    </script>`;
}

function buildBreadcrumbSchema(items) {
  const payload = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url
    }))
  };
  return `\n    <script type="application/ld+json">\n    ${JSON.stringify(payload)}\n    </script>`;
}

function buildWebPageSchema(title, description, canonicalUrl, imageUrl, extra = {}) {
  const payload = {
    '@context': 'https://schema.org',
    '@type': extra.pageType || 'WebPage',
    name: title,
    description,
    url: canonicalUrl,
    primaryImageOfPage: {
      '@type': 'ImageObject',
      url: imageUrl
    },
    isPartOf: {
      '@type': 'WebSite',
      name: 'Mubarak Pansar',
      url: `${SITE_URL}/`
    },
    ...extra.fields
  };
  return `\n    <script type="application/ld+json">\n    ${JSON.stringify(payload)}\n    </script>`;
}

function buildHomeSitelinksSchema() {
  const navItems = [
    { name: 'Dry Fruits', url: `${SITE_URL}/dry-fruits` },
    { name: 'Book Hakeem Appointment', url: `${SITE_URL}/book-appointment` },
    { name: 'Herbal Tea', url: `${SITE_URL}/herbal-tea` },
    { name: 'Pure Honey', url: `${SITE_URL}/honey` },
    { name: 'Seeds', url: `${SITE_URL}/seeds` },
    { name: 'Herbal Supplements', url: `${SITE_URL}/supplements` },
    { name: 'Cold Pressed Oil', url: `${SITE_URL}/cold-pressed-oil` },
    { name: 'Essential Oils', url: `${SITE_URL}/essential-oils` },
    { name: 'Herbs & Jari Booti', url: `${SITE_URL}/herbs` },
    { name: 'Custom Herbal Formula', url: `${SITE_URL}/custom-formula` },
    { name: 'Contact Us', url: `${SITE_URL}/contact` }
  ];
  const payload = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Mubarak Pansar Main Sections',
    itemListElement: navItems.map((item, idx) => ({
      '@type': 'SiteNavigationElement',
      position: idx + 1,
      name: item.name,
      url: item.url
    }))
  };
  return `\n    <script type="application/ld+json">\n    ${JSON.stringify(payload)}\n    </script>`;
}

function buildHomeFaqSchema() {
  const faqs = [
    {
      q: 'Does Mubarak Pansar deliver across Pakistan?',
      a: 'Yes. Mubarak Pansar delivers nationwide across Pakistan from Karachi (Gulshan-e-Iqbal Block 13C) via Cash on Delivery. Shipping is Rs. 200 below Rs. 2,000 and free on orders Rs. 2,000+.'
    },
    {
      q: 'Can I book a Hakeem consultation online?',
      a: 'Yes. You can book an online appointment with Hakeem Syed Asim Ali (Lecturer, Faculty of Eastern Medicine) Monday to Saturday, 6 PM to 9 PM.'
    },
    {
      q: 'Can I order custom herbal powder or jari booti mixes?',
      a: 'Yes. Use the Custom Herbal Formula Builder on mubarakpansar.store to select your herbs, powder or whole form, and exact gram weights.'
    },
    {
      q: 'Where is Mubarak Pansar located?',
      a: 'Mubarak Pansar is located at Gulshan-e-Iqbal Block 13C, Shop #1, Behind Al-Mustafa Hospital, Karachi 75300, Pakistan. Phone/WhatsApp: +92-345-2233930.'
    }
  ];
  const payload = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(item => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a
      }
    }))
  };
  return `\n    <script type="application/ld+json">\n    ${JSON.stringify(payload)}\n    </script>`;
}

function renderSsrProductCards(products) {
  if (!Array.isArray(products) || products.length === 0) {
    return '<p style="text-align: center; color: #666; padding: 20px 0;">No products found in this category.</p>';
  }

  return products.map(p => {
    const safeName = escapeHtml(p.name);
    const safeCat = escapeHtml(p.category);
    const safeId = escapeHtml(p.id);
    const url = `/${safeCat}`.startsWith('/product') ? '#' : `/product/${safeCat}/${safeId}`;
    const imgSrc = escapeHtml(p.image || '/banners/logo.png');
    const weightDisplay = formatProductUnitBadge(p);
    const hasVariants = p.hasVariants && Array.isArray(p.variants) && p.variants.length > 0;
    const firstVar = hasVariants ? p.variants[0] : null;
    const salePrice = Number(firstVar ? (firstVar.salePrice ?? firstVar.originalPrice ?? firstVar.basePrice) : (p.salePrice ?? p.price ?? 0));
    const origPrice = Number(firstVar ? (firstVar.originalPrice ?? firstVar.basePrice ?? salePrice) : (p.originalPrice ?? p.price ?? salePrice));
    const hasRealDiscount = salePrice > 0 && origPrice > salePrice;
    const discPct = hasRealDiscount ? Math.round(Number(p.discountPercent ?? ((origPrice - salePrice) / origPrice * 100))) : 0;
    const badgeHtml = discPct > 0 ? `<div class="discount-badge">${discPct}% OFF</div>` : '';
    const origPriceHtml = hasRealDiscount ? `<span class="price-original">Rs.${origPrice.toFixed(2)}</span>` : '';
    const sizesHtml = hasVariants
      ? `<div class="variant-size-selector">${p.variants.map((v, idx) => `<span class="size-option-btn${idx === 0 ? ' active' : ''}">${escapeHtml(v.size)}</span>`).join('')}</div>`
      : '';

    return `
      <div class="product-card" data-product-id="${safeId}">
        <div class="product-image">
          <a href="${url}" data-route="${url}">
            <img src="${imgSrc}" alt="${safeName} – Mubarak Pansar" width="260" height="180" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${SSR_MISSING_IMG_SVG}';" />
          </a>
          ${badgeHtml}
        </div>
        <div class="product-info">
          <h3><a href="${url}" data-route="${url}">${safeName}${weightDisplay}</a></h3>
          ${sizesHtml}
          <div class="product-price">
            <span class="price-sale">Rs.${salePrice.toFixed(2)}</span>
            ${origPriceHtml}
          </div>
          <a href="${url}" data-route="${url}" class="add-to-cart-btn" style="display:block; text-align:center; text-decoration:none;">VIEW PRODUCT</a>
        </div>
      </div>`;
  }).join('\n');
}

function injectDynamicCategoriesInHtml(html, categories = []) {
  const customCats = Array.isArray(categories)
    ? categories.filter(c => c && c.slug && !CATEGORY_SLUGS.has(c.slug))
    : [];
  if (customCats.length === 0) return html;

  const desktopLinks = customCats
    .map(c => `<li><a class="nav-link" href="/${escapeHtml(c.slug)}" data-route="/${escapeHtml(c.slug)}">${escapeHtml(String(c.name || c.slug).toUpperCase())}</a></li>`)
    .join('\n                    ');
  html = html.replace(
    '<li><a class="nav-link appointment-nav-link"',
    `${desktopLinks}\n                    <li><a class="nav-link appointment-nav-link"`
  );

  const mobileLinks = customCats
    .map(c => `<a class="mobile-menu-item" href="/${escapeHtml(c.slug)}" data-route="/${escapeHtml(c.slug)}" onclick="closeMobileMenu();">${escapeHtml(String(c.name || c.slug).toUpperCase())}</a>`)
    .join('\n                    ');
  html = html.replace(
    '<a class="mobile-menu-item" href="/contact"',
    `${mobileLinks}\n                    <a class="mobile-menu-item" href="/contact"`
  );

  const footerLinks = customCats
    .map(c => `<li><a href="/${escapeHtml(c.slug)}" data-route="/${escapeHtml(c.slug)}">${escapeHtml(c.name || c.slug)}</a></li>`)
    .join('\n                        ');
  html = html.replace(
    '<li><a href="/supplements" data-route="/supplements">Supplements</a></li>',
    `<li><a href="/supplements" data-route="/supplements">Supplements</a></li>\n                        ${footerLinks}`
  );

  const pageBlocks = customCats
    .filter(c => !html.includes(`id="${c.slug}-page"`))
    .map(c => `
        <div class="page hidden" id="${escapeHtml(c.slug)}-page">
            <div class="page-header">
                <div class="container">
                    <h2>${escapeHtml(c.name || c.slug)}</h2>
                </div>
            </div>
            <div class="page-content">
                <div class="container">
                    <div class="product-grid" id="${escapeHtml(c.slug)}-grid"></div>
                </div>
            </div>
        </div>`)
    .join('\n');
  if (pageBlocks) {
    html = html.replace('    </main>', `${pageBlocks}\n    </main>`);
  }

  return html;
}

function activateSubpageInHtml(html, pageId, customH1) {
  // Hide homepage and demote homepage H1 to H2 so the page keeps strictly 1 H1
  html = html.replace('<div class="page" id="home-page">', '<div class="page hidden" id="home-page">');
  html = html.replace(
    /<h1 class="home-primary-heading">([^<]*)<\/h1>/i,
    '<h2 class="home-primary-heading">$1</h2>'
  );

  // Unhide requested page container
  const targetMarker = `<div class="page hidden" id="${pageId}-page">`;
  html = html.replace(targetMarker, `<div class="page" id="${pageId}-page">`);

  // Promote active page header H2 -> H1 (product-detail already injects its own <h1>)
  if (pageId === 'product-detail') {
    return html;
  }
  if (pageId === 'appointment') {
    html = html.replace(
      '<h2>Book Appointment with Hakeem Syed Asim Ali</h2>',
      `<h1>${escapeHtml(customH1 || 'Book Consultation with Hakeem Syed Asim Ali')}</h1>`
    );
  } else {
    const pageStart = html.indexOf(`<div class="page" id="${pageId}-page">`);
    if (pageStart !== -1) {
      const before = html.slice(0, pageStart);
      let slice = html.slice(pageStart);
      if (customH1) {
        slice = slice.replace(/<h2([^>]*)>[^<]*<\/h2>/i, `<h1$1>${escapeHtml(customH1)}</h1>`);
      } else {
        slice = slice.replace(/<h2([^>]*)>([^<]*)<\/h2>/i, '<h1$1>$2</h1>');
      }
      html = before + slice;
    }
  }

  return html;
}

export function renderPageWithMeta(urlPath, store) {
  let html = getBaseHtml();
  const categories = store.getCategories ? store.getCategories() : [];
  html = injectDynamicCategoriesInHtml(html, categories);
  const cleanPath = urlPath.split('?')[0].replace(/\/$/, '') || '/';

  let title = 'Mubarak Pansar | Online Pansar Store in Karachi, Pakistan';
  let description = "Shop herbs, dry fruits, honey, cold-pressed oils and herbal teas from Karachi's online pansar store. Cash on delivery, free shipping above Rs. 2,000.";
  let canonicalUrl = `${SITE_URL}${cleanPath === '/' ? '/' : cleanPath}`;
  let ogImage = DEFAULT_STORE_THUMBNAIL;
  let structuredData = '';
  let isNoindex = NOINDEX_PATHS.has(cleanPath);
  let statusCode = 200;

  const maybeCatSlug = cleanPath.replace(/^\//, '');

  // Apply live CMS Announcement Bar from store.getSettings()
  const settings = store.getSettings ? store.getSettings() : null;
  if (settings && settings.announcementBar) {
    const bar = settings.announcementBar;
    const barText = escapeHtml(bar.text || 'Free Shipping For Orders Above Rs.2000');
    const bgStyle = bar.backgroundImage
      ? `background: url('${escapeHtml(bar.backgroundImage)}') center/cover no-repeat;`
      : `background: ${escapeHtml(bar.backgroundColor || '#1f7a24')};`;
    const displayStyle = bar.enabled === false ? 'display:none;' : '';
    const barHtml = `<div class="promo-announcement-bar" id="promo-announcement-bar" style="${bgStyle}${displayStyle}">
            <div class="marquee-container">
                <div class="marquee-text" style="color:${escapeHtml(bar.textColor || '#ffffff')};">
                    <span>${barText}</span>
                    <span>${barText}</span>
                    <span>${barText}</span>
                    <span>${barText}</span>
                </div>
            </div>
        </div>`;
    html = html.replace(/<div class="promo-announcement-bar">[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/i, barHtml);
  }

  const matchedCategory = categories.find(c => c.slug === maybeCatSlug);

  // 1. Homepage (/) -> Inject Featured Products + first 24 home-ordered SSR products
  if (cleanPath === '/') {
    const featuredProducts = store.getFeaturedProducts ? store.getFeaturedProducts() : [];
    if (featuredProducts.length > 0) {
      const ssrFeaturedGrid = renderSsrProductCards(featuredProducts);
      html = html.replace(
        '<section class="featured-products page-content hidden" id="featured-products-section">',
        '<section class="featured-products page-content" id="featured-products-section">'
      );
      html = html.replace(
        '<div class="product-grid" id="featured-products-grid"></div>',
        `<div class="product-grid" id="featured-products-grid">${ssrFeaturedGrid}</div>`
      );
    }

    const topAllProducts = store.getAllProducts().slice(0, 24);
    const ssrHomeGrid = renderSsrProductCards(topAllProducts);
    html = html.replace(
      '<div class="product-grid" id="all-products-grid"></div>',
      `<div class="product-grid" id="all-products-grid">${ssrHomeGrid}</div>`
    );

    const schemaMap = new Map();
    for (const p of [...featuredProducts, ...topAllProducts]) {
      if (p && p.id && !schemaMap.has(p.id)) schemaMap.set(p.id, p);
    }
    structuredData =
      buildProductListSchema(Array.from(schemaMap.values()).slice(0, 32), 'Mubarak Pansar Featured & Top Products') +
      buildHomeSitelinksSchema() +
      buildHomeFaqSchema();
  }
  // 2. Category & Custom Formula pages (/:slug, including admin-created custom categories)
  else if (CATEGORY_SLUGS.has(maybeCatSlug) || matchedCategory) {
    const meta = CATEGORY_META[maybeCatSlug] || {
      h1: matchedCategory?.name || maybeCatSlug.replace(/-/g, ' '),
      title: `${matchedCategory?.name || maybeCatSlug} Online in Karachi | Mubarak Pansar`,
      desc: `Shop authentic ${matchedCategory?.name || maybeCatSlug} online from Mubarak Pansar in Karachi with nationwide Cash on Delivery.`
    };
    title = meta.title;
    description = meta.desc;
    ogImage = CATEGORY_IMAGES[maybeCatSlug] || DEFAULT_STORE_THUMBNAIL;
    html = activateSubpageInHtml(html, maybeCatSlug, meta.h1);

    const catBreadcrumbs = buildBreadcrumbSchema([
      { name: 'Home', url: `${SITE_URL}/` },
      { name: meta.h1, url: canonicalUrl }
    ]);
    const catWebPage = buildWebPageSchema(title, description, canonicalUrl, ogImage, {
      pageType: 'CollectionPage'
    });

    if (maybeCatSlug !== 'custom-formula') {
      const catProducts = store.getProductsByCategory(maybeCatSlug);
      const ssrCatGrid = renderSsrProductCards(catProducts);
      html = html.replace(
        `<div class="product-grid" id="${maybeCatSlug}-grid"></div>`,
        `<div class="product-grid" id="${maybeCatSlug}-grid">${ssrCatGrid}</div>`
      );
      structuredData = buildProductListSchema(catProducts, meta.h1) + catBreadcrumbs + catWebPage;
    } else {
      structuredData = catBreadcrumbs + catWebPage;
    }
  }
  // 3. Product detail pages (/product/:category/:id)
  else if (cleanPath.startsWith('/product/')) {
    const parts = cleanPath.split('/').filter(Boolean);
    const prodId = parts[2];
    const product = store.getProductById(prodId);

    if (product) {
      const safeName = escapeHtml(product.name);
      const safeCat = escapeHtml(product.category);
      const cleanDescText = product.description
        ? product.description.replace(/["<>]/g, "'").slice(0, 155)
        : `Buy ${product.name} online from Mubarak Pansar in Karachi, Pakistan.`;
      const fullDesc = escapeHtml(product.description || `${product.name} available at Mubarak Pansar Karachi.`);

      const hasVariants = product.hasVariants && Array.isArray(product.variants) && product.variants.length > 0;
      const firstVariant = hasVariants ? product.variants[0] : null;
      const displaySalePrice = Number(firstVariant ? (firstVariant.salePrice ?? firstVariant.originalPrice ?? firstVariant.basePrice) : (product.salePrice ?? product.price ?? 0));
      const displayOrigPrice = Number(firstVariant ? (firstVariant.originalPrice ?? firstVariant.basePrice ?? displaySalePrice) : (product.originalPrice ?? product.price ?? displaySalePrice));
      const hasRealDiscount = displaySalePrice > 0 && displayOrigPrice > displaySalePrice;

      title = `${product.name} | Mubarak Pansar Karachi`;
      description = `${cleanDescText} Rs.${displaySalePrice.toFixed(2)}. Shipping: Rs. 200 below Rs. 2,000, free above Rs. 2,000.`;
      ogImage = product.image && product.image.startsWith('http')
        ? product.image
        : `${SITE_URL}${product.image || '/banners/logo.png'}`;

      const variantsHtml = hasVariants
        ? `<div class="variant-size-selector" data-product-id="${escapeHtml(product.id)}">
             ${product.variants.map((v, idx) => `<button type="button" class="size-option-btn ${idx === 0 ? 'active' : ''}" data-product-id="${escapeHtml(product.id)}" data-size="${escapeHtml(v.size)}" data-orig-price="${v.originalPrice}" data-sale-price="${v.salePrice ?? v.originalPrice}">${escapeHtml(v.size)}</button>`).join('')}
           </div>`
        : '';

      const productDetailHtml = `
        <a href="/${safeCat}" data-route="/${safeCat}" class="back-link">&larr; Back to ${safeCat.replace(/-/g, ' ')}</a>
        <div class="product-detail-container" data-product-id="${escapeHtml(product.id)}">
          <div class="product-detail-image">
            <img src="${escapeHtml(product.image || '/banners/logo.png')}" alt="${safeName} – Mubarak Pansar" loading="eager" decoding="async" />
          </div>
          <div class="product-detail-info">
            <h1>${safeName}${formatProductUnitBadge(product)}</h1>
            ${variantsHtml}
            <div class="product-price">
              <span class="price-sale">Rs.${displaySalePrice.toFixed(2)}</span>
              ${hasRealDiscount ? `<span class="price-original">Rs.${displayOrigPrice.toFixed(2)}</span>` : ''}
            </div>
            <p><strong>Availability:</strong> In Stock</p>
            <p class="product-shipping-note"><strong>Shipping:</strong> Rs. 200 on orders below Rs. 2,000 &bull; Free shipping on orders Rs. 2,000+</p>
            <p>${fullDesc}</p>
            <div class="quantity-controls" data-product-id="${escapeHtml(product.id)}">
              <button class="quantity-btn">-</button>
              <input type="number" class="quantity-input" value="1" min="1">
              <button class="quantity-btn">+</button>
            </div>
            <button class="btn-primary add-to-cart-btn" data-product-id="${escapeHtml(product.id)}" style="margin-top: 20px; width: auto;">ADD TO CART</button>
          </div>
        </div>`;

      html = activateSubpageInHtml(html, 'product-detail');
      html = html.replace(
        '<div class="container" id="product-detail-content"></div>',
        `<div class="container" id="product-detail-content">${productDetailHtml}</div>`
      );

      const productSchemaObj = {
        '@context': 'https://schema.org/',
        ...buildProductSchemaObject(product, canonicalUrl)
      };
      structuredData = `\n    <script type="application/ld+json">\n    ${JSON.stringify(productSchemaObj, null, 2)}\n    </script>`;
    } else {
      statusCode = 404;
      isNoindex = true;
      title = 'Product Not Found | Mubarak Pansar';
      description = 'The requested product could not be found at Mubarak Pansar.';
      html = activateSubpageInHtml(html, 'product-detail');
      html = html.replace(
        '<div class="container" id="product-detail-content"></div>',
        '<div class="container" id="product-detail-content"><h1>Product Not Found</h1><p>This item is no longer available. <a href="/">Return to Mubarak Pansar home</a>.</p></div>'
      );
    }
  }
  // 4. Book Appointment (/book-appointment)
  else if (cleanPath === '/book-appointment') {
    title = 'Book Hakeem Consultation in Karachi | Mubarak Pansar';
    description = 'Book an online consultation with Hakeem Syed Asim Ali, Faculty of Eastern Medicine. Monday to Saturday, 6 PM to 9 PM. Not for emergencies.';
    ogImage = `${SITE_URL}/banners/Banner3.webp`;
    html = activateSubpageInHtml(html, 'appointment', 'Book Consultation with Hakeem Syed Asim Ali');
    structuredData =
      buildBreadcrumbSchema([
        { name: 'Home', url: `${SITE_URL}/` },
        { name: 'Book Appointment', url: canonicalUrl }
      ]) +
      buildWebPageSchema(title, description, canonicalUrl, ogImage);
  }
  // 5. Contact Page (/contact)
  else if (cleanPath === '/contact') {
    title = 'Contact Mubarak Pansar | Gulshan-e-Iqbal Karachi';
    description = 'Visit Mubarak Pansar at Gulshan-e-Iqbal Block 13C, Shop #1, Behind Al-Mustafa Hospital, Karachi, or call +92-345-2233930.';
    html = activateSubpageInHtml(html, 'contact', 'Contact Mubarak Pansar');
    structuredData =
      buildBreadcrumbSchema([
        { name: 'Home', url: `${SITE_URL}/` },
        { name: 'Contact Us', url: canonicalUrl }
      ]) +
      buildWebPageSchema(title, description, canonicalUrl, ogImage, { pageType: 'ContactPage' });
  }
  // 5b. Store Policy Pages (/shipping-policy, /returns-policy, /privacy-policy, /terms)
  else if (['/shipping-policy', '/returns-policy', '/privacy-policy', '/terms'].includes(cleanPath)) {
    const policyMap = {
      '/shipping-policy': {
        id: 'shipping-policy',
        title: 'Shipping Policy | Mubarak Pansar',
        h1: 'Shipping Policy',
        desc: 'Nationwide Cash on Delivery shipping across Pakistan from Mubarak Pansar Karachi. Free shipping above Rs. 2,000; Rs. 200 standard delivery fee.'
      },
      '/returns-policy': {
        id: 'returns-policy',
        title: 'Returns & Refund Policy | Mubarak Pansar',
        h1: 'Returns & Refund Policy',
        desc: '7-day return and replacement eligibility for wrong, damaged, or defective items ordered from Mubarak Pansar Karachi.'
      },
      '/privacy-policy': {
        id: 'privacy-policy',
        title: 'Privacy Policy | Mubarak Pansar',
        h1: 'Privacy Policy',
        desc: 'How Mubarak Pansar collects, uses, and protects your order, consultation appointment, and account information.'
      },
      '/terms': {
        id: 'terms',
        title: 'Terms & Conditions | Mubarak Pansar',
        h1: 'Terms & Conditions',
        desc: 'Terms and conditions for shopping, Cash on Delivery pricing, and Hakeem herbal consultations on mubarakpansar.store.'
      }
    };
    const policyCfg = policyMap[cleanPath];
    title = policyCfg.title;
    description = policyCfg.desc;
    html = activateSubpageInHtml(html, policyCfg.id, policyCfg.h1);
  }
  // 6. Utility Non-Indexable Pages (/cart, /checkout, /login, /search)
  else if (NOINDEX_PATHS.has(cleanPath)) {
    const pageMap = {
      '/cart': { id: 'cart', title: 'Shopping Cart | Mubarak Pansar', h1: 'Shopping Cart' },
      '/checkout': { id: 'checkout', title: 'Checkout | Mubarak Pansar', h1: 'Checkout' },
      '/login': { id: 'login', title: 'Account Login | Mubarak Pansar', h1: 'Account Login' },
      '/search': { id: 'search-results', title: 'Search Products | Mubarak Pansar', h1: 'Search Results' },
      '/admin': { id: 'admin', title: 'Admin | Mubarak Pansar', h1: 'Admin' }
    };
    const cfg = pageMap[cleanPath];
    title = cfg.title;
    description = `${cfg.h1} at Mubarak Pansar. Browse our store and contact us in Karachi for help.`;
    html = activateSubpageInHtml(html, cfg.id, cfg.h1);
  } else {
    statusCode = 404;
    isNoindex = true;
    title = 'Page Not Found | Mubarak Pansar';
    description = 'This page could not be found. Visit Mubarak Pansar to browse herbs, honey, dry fruits, oils and herbal tea.';
    html = html.replace(
      /<main>[\s\S]*?<\/main>/i,
      '<main><section class="page" id="not-found-page"><div class="container"><h1>Page not found</h1><p>The page you requested could not be found. <a href="/">Return to Mubarak Pansar home</a>.</p></div></section></main>'
    );
  }

  // Update meta tags in <head>
  html = html.replace(/<title>.*?<\/title>/gis, `<title>${escapeHtml(title)}</title>`);
  html = html.replace(/<meta name="description" content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escapeHtml(description)}" />`);
  html = html.replace(/<meta name="thumbnail" content="[^"]*"\s*\/?>/i, `<meta name="thumbnail" content="${ogImage}" />`);
  html = html.replace(/<Attribute name="src" value="[^"]*"\s*\/>/i, `<Attribute name="src" value="${ogImage}" />`);
  html = html.replace(/<link rel="canonical" href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${canonicalUrl}" />`);
  html = html.replace(/<meta property="og:title" content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escapeHtml(title)}" />`);
  html = html.replace(/<meta property="og:description" content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${escapeHtml(description)}" />`);
  html = html.replace(/<meta property="og:url" content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${canonicalUrl}" />`);
  html = html.replace(/<meta property="og:image" content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${ogImage}" />`);
  html = html.replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${escapeHtml(title)}" />`);
  html = html.replace(/<meta name="twitter:description" content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${escapeHtml(description)}" />`);
  html = html.replace(/<meta name="twitter:image" content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${ogImage}" />`);

  if (isNoindex) {
    html = html.replace('</head>', '    <meta name="robots" content="noindex, nofollow" />\n</head>');
  }

  if (structuredData) {
    html = html.replace('</head>', `${structuredData}\n</head>`);
  }

  return { html, isNoindex, statusCode };
}

export function generateSitemapXml(store) {
  const products = store.getAllProducts();
  const categories = store.getCategories();
  const today = new Date().toISOString().split('T')[0];

  let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">

  <!-- Core Indexable Pages -->
  <url>
    <loc>${SITE_URL}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
    <image:image>
      <image:loc>${DEFAULT_STORE_THUMBNAIL}</image:loc>
      <image:title><![CDATA[Mubarak Pansar - Online Herbal & Dry Fruits Store]]></image:title>
    </image:image>
  </url>
  <url>
    <loc>${SITE_URL}/book-appointment</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
    <image:image>
      <image:loc>${SITE_URL}/banners/Banner3.webp</image:loc>
      <image:title><![CDATA[Book Hakeem Consultation - Mubarak Pansar]]></image:title>
    </image:image>
  </url>
  <url>
    <loc>${SITE_URL}/custom-formula</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
    <image:image>
      <image:loc>${DEFAULT_STORE_THUMBNAIL}</image:loc>
      <image:title><![CDATA[Custom Herbal Formula - Mubarak Pansar]]></image:title>
    </image:image>
  </url>
  <url>
    <loc>${SITE_URL}/contact</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
    <image:image>
      <image:loc>${DEFAULT_STORE_THUMBNAIL}</image:loc>
      <image:title><![CDATA[Contact Mubarak Pansar Karachi]]></image:title>
    </image:image>
  </url>
  <url>
    <loc>${SITE_URL}/shipping-policy</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>${SITE_URL}/returns-policy</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>${SITE_URL}/privacy-policy</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>${SITE_URL}/terms</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
`;

  // Category Pages (Clean canonical URLs)
  for (const cat of categories) {
    if (cat.slug === 'custom-formula') continue;
    const catImg = CATEGORY_IMAGES[cat.slug] || DEFAULT_STORE_THUMBNAIL;
    xml += `  <url>
    <loc>${SITE_URL}/${cat.slug}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
    <image:image>
      <image:loc>${catImg}</image:loc>
      <image:title><![CDATA[${cat.name || cat.slug} - Mubarak Pansar]]></image:title>
    </image:image>
  </url>\n`;
  }

  // Product Pages
  for (const p of products) {
    const imgUrl = p.image.startsWith('http') ? p.image : `${SITE_URL}${encodeURI(p.image)}`;
    xml += `  <url>
    <loc>${SITE_URL}/product/${p.category}/${p.id}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
    <image:image>
      <image:loc>${imgUrl}</image:loc>
      <image:title><![CDATA[${p.name}]]></image:title>
    </image:image>
  </url>\n`;
  }

  xml += `</urlset>`;
  return xml;
}

export function generateRobotsTxt() {
  return `User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/

Sitemap: ${SITE_URL}/sitemap.xml
`;
}
