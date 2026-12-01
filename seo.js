import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = (typeof import.meta !== 'undefined' && import.meta.url)
  ? path.dirname(fileURLToPath(import.meta.url))
  : (process.env.LAMBDA_TASK_ROOT || process.cwd());
const ROOT_DIR = path.resolve(__dirname, '.');

const SITE_URL = (process.env.SITE_URL || 'https://mubarakpansar.store').replace(/\/$/, '');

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

const NOINDEX_PATHS = new Set(['/cart', '/checkout', '/login', '/search']);

const CATEGORY_META = {
  'dry-fruits': {
    h1: 'Dry Fruits',
    title: 'Dry Fruits Online in Karachi | Mubarak Pansar',
    desc: 'Shop fresh almonds, walnuts, pistachios, dates, and dried figs from Mubarak Pansar in Karachi. Cash on Delivery and free shipping above Rs. 2,000.'
  },
  'herbal-tea': {
    h1: 'Herbal Tea',
    title: 'Herbal Tea & Botanical Infusions | Mubarak Pansar',
    desc: 'Browse chamomile, moringa, hibiscus, peppermint, and green herbal teas at Mubarak Pansar Karachi with nationwide Cash on Delivery across Pakistan.'
  },
  'honey': {
    h1: 'Honey',
    title: 'Natural Honey Online in Karachi | Mubarak Pansar',
    desc: 'Order Sidr honey, Berry honey, Acacia honey, and Wild Forest honey online from Mubarak Pansar in Karachi. COD available across Pakistan.'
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
    title: 'Cold Pressed Oils in Karachi (30ml-120ml) | Mubarak Pansar',
    desc: 'Shop kalonji, almond, castor, coconut, walnut, and seed cold-pressed oils in 30ml, 60ml & 120ml bottles from Mubarak Pansar Karachi.'
  },
  'essential-oils': {
    h1: 'Essential Oils',
    title: 'Essential Oils in Karachi & Pakistan | Mubarak Pansar',
    desc: 'Browse lavender, rosemary, tea tree, eucalyptus, frankincense, and citrus essential oils in 30ml, 60ml & 120ml bottles at Mubarak Pansar.'
  },
  'herbs': {
    h1: 'Herbs & Jari Booti',
    title: 'Raw Herbs & Jari Booti Online | Mubarak Pansar Karachi',
    desc: 'Order raw herbs, roots, barks, and traditional pansari jari booti online from Mubarak Pansar in Karachi with nationwide delivery across Pakistan.'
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
  const cleanPath = urlPath.split('?')[0].replace(/\/$/, '') || '/';

  let title = 'Mubarak Pansar | Online Pansar Store in Karachi, Pakistan';
  let description = 'Shop dry fruits, herbal tea, honey, seeds, cold-pressed oils, and raw herbs at Mubarak Pansar, an online pansar store in Karachi. Free shipping over Rs.2000.';
  let canonicalUrl = `${SITE_URL}${cleanPath === '/' ? '/' : cleanPath}`;
  let ogImage = `${SITE_URL}/banners/logo.png`;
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

  // 1. Homepage (/) -> Inject first 24 SSR products into #all-products-grid to keep HTML compact & CWV fast
  if (cleanPath === '/') {
    const featuredProducts = store.getAllProducts().slice(0, 24);
    const ssrHomeGrid = renderSsrProductCards(featuredProducts);
    html = html.replace(
      '<div class="product-grid" id="all-products-grid"></div>',
      `<div class="product-grid" id="all-products-grid">${ssrHomeGrid}</div>`
    );
    structuredData = buildProductListSchema(featuredProducts, 'Mubarak Pansar Featured Products');
  }
  // 2. Category & Custom Formula pages (/:slug)
  else if (CATEGORY_SLUGS.has(maybeCatSlug)) {
    const meta = CATEGORY_META[maybeCatSlug];
    title = meta.title;
    description = meta.desc;
    html = activateSubpageInHtml(html, maybeCatSlug, meta.h1);

    if (maybeCatSlug !== 'custom-formula') {
      const catProducts = store.getProductsByCategory(maybeCatSlug);
      const ssrCatGrid = renderSsrProductCards(catProducts);
      html = html.replace(
        `<div class="product-grid" id="${maybeCatSlug}-grid"></div>`,
        `<div class="product-grid" id="${maybeCatSlug}-grid">${ssrCatGrid}</div>`
      );
      structuredData = buildProductListSchema(catProducts, meta.h1);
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
    description = 'Book an online consultation with Hakeem Syed Asim Ali (Lecturer, Faculty of Eastern Medicine) at Mubarak Pansar Karachi. Mon–Sat, 6 PM – 9 PM.';
    html = activateSubpageInHtml(html, 'appointment', 'Book Consultation with Hakeem Syed Asim Ali');
  }
  // 5. Contact Page (/contact)
  else if (cleanPath === '/contact') {
    title = 'Contact Mubarak Pansar | Gulshan-e-Iqbal Karachi';
    description = 'Visit Mubarak Pansar at Gulshan-e-Iqbal Block 13C, Shop #1, Behind Al-Mustafa Hospital, Karachi, or call +92-345-2233930.';
    html = activateSubpageInHtml(html, 'contact', 'Contact Mubarak Pansar');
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
      '/search': { id: 'search-results', title: 'Search Products | Mubarak Pansar', h1: 'Search Results' }
    };
    const cfg = pageMap[cleanPath];
    title = cfg.title;
    html = activateSubpageInHtml(html, cfg.id, cfg.h1);
  }

  // Update meta tags in <head>
  html = html.replace(/<title>.*?<\/title>/gis, `<title>${escapeHtml(title)}</title>`);
  html = html.replace(/<meta name="description" content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escapeHtml(description)}" />`);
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
  </url>
  <url>
    <loc>${SITE_URL}/book-appointment</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${SITE_URL}/custom-formula</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${SITE_URL}/contact</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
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
    xml += `  <url>
    <loc>${SITE_URL}/${cat.slug}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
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
