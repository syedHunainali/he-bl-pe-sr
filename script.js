// --- CONSTANTS ---
const DISCOUNT_RATE = 0;
let activePageId = 'home';
let activeDetailProduct = null;

function getWhatsAppDigits() {
    const rawPhone = storeSettings?.storeConfig?.phone || '+92-345-2233930';
    const digits = String(rawPhone).replace(/[^\d]/g, '');
    return digits.startsWith('0') ? `92${digits.slice(1)}` : (digits || '923452233930');
}

function updateWhatsAppFloatingButton(pageId = activePageId, productOverride = null) {
    const waBtn = document.getElementById('floating-whatsapp-btn');
    if (!waBtn) return;

    const waNumber = getWhatsAppDigits();
    let msg = 'Assalam-o-Alaikum Mubarak Pansar, I would like to place an order. Please guide me.';

    if (pageId === 'product-detail') {
        const detailEl = document.querySelector('#product-detail-page .product-detail-container');
        const product = productOverride || activeDetailProduct;
        if (product || detailEl) {
            const pName = product?.name || detailEl?.querySelector('h1')?.textContent?.trim() || 'Product';
            const selSize = detailEl?.dataset.selectedSize || '';
            const qty = Math.max(1, parseInt(detailEl?.querySelector('.quantity-input')?.value || '1', 10));
            const unitPrice = parseFloat(detailEl?.dataset.selectedSalePrice || product?.salePrice || 0);
            const sizePart = selSize ? ` (${selSize})` : '';
            const pricePart = unitPrice > 0 ? ` - Rs.${(unitPrice * qty).toFixed(2)}` : '';
            msg = `Assalam-o-Alaikum Mubarak Pansar, I want to order: ${pName}${sizePart} x${qty}${pricePart}. Link: ${window.location.href}`;
        }
    } else if ((pageId === 'cart' || pageId === 'checkout') && Array.isArray(cart) && cart.length > 0) {
        const subtotal = cart.reduce((sum, item) => sum + (item.salePrice * item.quantity), 0);
        const shipping = subtotal >= 2000 ? 0 : 200;
        const total = subtotal + shipping;
        const lines = cart.slice(0, 6).map(item => `- ${item.name} x${item.quantity} (Rs.${(item.salePrice * item.quantity).toFixed(2)})`).join('\n');
        const moreText = cart.length > 6 ? `\n...and ${cart.length - 6} more item(s)` : '';
        msg = `Assalam-o-Alaikum Mubarak Pansar, I would like to order:\n${lines}${moreText}\nSubtotal: Rs.${subtotal.toFixed(2)}\nShipping: ${shipping === 0 ? 'Free' : `Rs.${shipping.toFixed(2)}`}\nTotal: Rs.${total.toFixed(2)}`;
    }

    waBtn.href = `https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`;
}

// --- URL ROUTER ---
class Router {
    constructor() {
        this.routes = {
            '/': () => this.showHome(),
            '/dry-fruits': () => this.showCategory('dry-fruits'),
            '/herbal-tea': () => this.showCategory('herbal-tea'),
            '/honey': () => this.showCategory('honey'),
            '/seeds': () => this.showCategory('seeds'),
            '/supplements': () => this.showCategory('supplements'),
            '/custom-formula': () => this.showCategory('custom-formula'),
            '/cold-pressed-oil': () => this.showCategory('cold-pressed-oil'),
            '/essential-oils': () => this.showCategory('essential-oils'),
            '/herbs': () => this.showCategory('herbs'),
            '/category/:category': (params) => this.showCategory(params.category),
            '/product/:category/:id': (params) => this.showProduct(params.category, params.id),
            '/cart': () => showPage('cart'),
            '/checkout': () => showPage('checkout'),
            '/book-appointment': () => showPage('appointment'),
            '/appointment': () => showPage('appointment'),
            '/contact': () => showPage('contact'),
            '/shipping-policy': () => showPage('shipping-policy'),
            '/returns-policy': () => showPage('returns-policy'),
            '/privacy-policy': () => showPage('privacy-policy'),
            '/terms': () => showPage('terms'),
            '/login': () => showPage('login'),
            '/search': () => this.handleSearch()
        };
        
        window.addEventListener('popstate', () => this.handleRoute());
        document.addEventListener('click', (e) => {
            const link = e.target.closest('[data-route]');
            if (link) {
                e.preventDefault();
                this.navigate(link.getAttribute('data-route'));
            }
        });
    }

    navigate(path, replace = false) {
        if (replace) {
            window.history.replaceState({}, '', path);
        } else {
            window.history.pushState({}, '', path);
        }
        this.handleRoute();
    }

    handleRoute() {
        const path = window.location.pathname.replace(/\/$/, '') || '/';
        
        for (const [route, handler] of Object.entries(this.routes)) {
            const params = this.matchRoute(route, path);
            if (params) {
                handler(params);
                return;
            }
        }

        const slug = path.replace(/^\//, '');
        if (slug && adminSystem.categories.some(c => c.slug === slug)) {
            this.showCategory(slug);
            return;
        }
        
        // Fallback: Show home without force redirecting
        this.showHome();
    }

    matchRoute(route, path) {
        const routeParts = route.split('/').filter(p => p);
        const pathParts = path.split('/').filter(p => p);
        
        if (routeParts.length !== pathParts.length) return null;
        
        const params = {};
        for (let i = 0; i < routeParts.length; i++) {
            if (routeParts[i].startsWith(':')) {
                params[routeParts[i].slice(1)] = decodeURIComponent(pathParts[i]);
            } else if (routeParts[i] !== pathParts[i]) {
                return null;
            }
        }
        
        return params;
    }

    showHome() {
        showPage('home');
    }

    showCategory(category) {
        showPage(category);
    }

    showProduct(category, id) {
        const product = allProducts.find(p => p.id === id);
        if (product) {
            renderProductDetailPage(product);
            showPage('product-detail');
        } else {
            showPage('home');
        }
    }

    handleSearch() {
        const query = new URLSearchParams(window.location.search).get('q');
        if (query) {
            if (elements.searchInputEl) elements.searchInputEl.value = query;
            performSearch(query);
        }
    }
}

const router = new Router();

// --- AUTH FETCH HELPER ---
function authFetch(url, options = {}) {
    const token = localStorage.getItem('admin_token');
    const headers = { ...(options.headers || {}) };
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    return fetch(url, { credentials: 'same-origin', ...options, headers });
}

// --- STOREFRONT CATEGORY & AUTH STATE ---
class StoreSession {
    constructor() {
        this.categories = [];
    }

    async initialize() {
        await this.loadCategories();
    }

    async loadCategories() {
        try {
            const res = await fetch('/api/categories');
            if (res.ok) {
                this.categories = await res.json();
            }
        } catch (error) {
            console.error("Error loading categories:", error);
            this.categories = [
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
        }
        syncDynamicCategoriesToDOM(this.categories);
    }

    isSuperAdmin() {
        return currentUser && currentUser.role === 'superadmin';
    }

    isAdmin() {
        return currentUser && (currentUser.role === 'superadmin' || currentUser.role === 'admin');
    }
}

const adminSystem = new StoreSession();

// --- STATE MANAGEMENT ---
let allProducts = [];
let cart = JSON.parse(localStorage.getItem('mp_cart') || '[]');
let customFormula = [];
let lastViewedCategory = 'home';
let currentUser = null;
let desktopSlideIndex = 1;
let desktopSlideInterval;
let mobileSlideIndex = 0;
let lastScrollY = 0;

// --- CACHED DOM ELEMENTS ---
const elements = {
    pages: document.querySelectorAll('.page'),
    cartTotalHeaderEl: document.getElementById('cart-total-header'),
    cartItemCountBadgeEl: document.querySelector('.cart-item-count-badge'),
    cartViewContainerEl: document.getElementById('cart-view-container'),
    checkoutFormEl: document.getElementById('checkout-form-element'),
    productDetailContentEl: document.getElementById('product-detail-content'),
    searchInputEl: document.getElementById('search-input'),
    mobileSearchInputEl: document.getElementById('mobile-search-input'),
    authControlsDesktopEl: document.getElementById('auth-controls-desktop'),
    authControlsMobileEl: document.getElementById('auth-controls-mobile'),
    loginFormEl: document.getElementById('login-form'),
    signupFormEl: document.getElementById('signup-form'),
    ordersListEl: document.getElementById('orders-list'),
    appointmentsListEl: document.getElementById('appointments-list'),
    addProductFormEl: document.getElementById('add-product-form'),
    appointmentFormEl: document.getElementById('appointment-form'),
    modalEl: document.getElementById('custom-modal'),
    modalMessageEl: document.getElementById('modal-message'),
    modalCloseBtn: document.getElementById('modal-close-btn'),
    confirmModalEl: document.getElementById('confirm-modal'),
    confirmMessageEl: document.getElementById('confirm-message'),
    confirmYesBtn: document.getElementById('confirm-yes-btn'),
    confirmNoBtn: document.getElementById('confirm-no-btn'),
    editProductModalEl: document.getElementById('edit-product-modal'),
    editProductFormEl: document.getElementById('edit-product-form'),
    editModalCloseBtn: document.getElementById('edit-modal-close-btn'),
    mainHeader: document.getElementById('main-header'),
    mobileSearchOverlay: document.getElementById('mobile-search-overlay'),
    mobileMenuOverlay: document.getElementById('mobile-menu-overlay'),
    mobileMenuSidebar: document.getElementById('mobile-menu-sidebar'),
    herbNameInput: document.getElementById('herb-name'),
    herbQuantityInput: document.getElementById('herb-quantity'),
    addHerbBtn: document.getElementById('add-herb-btn'),
    herbSuggestionsEl: document.getElementById('herb-suggestions'),
    formulaItemsListEl: document.getElementById('formula-items-list'),
    formulaTotalEl: document.getElementById('formula-total'),
    totalWeightEl: document.getElementById('total-weight'),
    totalPriceEl: document.getElementById('total-price'),
    addFormulaToCartBtn: document.getElementById('add-formula-to-cart-btn'),
    herbFormEl: document.getElementById('herb-form'),
    bulkAddFormEl: document.getElementById('bulk-add-form'),
    csvFileInputEl: document.getElementById('csv-file-input'),
    bulkUploadStatusEl: document.getElementById('bulk-upload-status'),
    appointmentTooltip: document.getElementById('appointment-tooltip'),
    oilVariantsSection: document.getElementById('oil-variants-section'),
    editOilVariantsSection: document.getElementById('edit-oil-variants-section'),
    productCategorySelect: document.getElementById('product-category'),
    editProductCategorySelect: document.getElementById('edit-product-category')
};

// --- UTILITY FUNCTIONS ---
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

function createDocumentFragment() {
    return document.createDocumentFragment();
}

function slugify(text) {
    return text.toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
}

// --- NAVIGATION FUNCTIONS ---
window.navigateTo = function(path) {
    router.navigate(path);
};

function syncSingleH1(activePageId) {
    // Keep strictly one active H1 in the DOM at any time
    document.querySelectorAll('main .page h1').forEach(h1 => {
        const pageEl = h1.closest('.page');
        if (!pageEl || pageEl.id !== activePageId + '-page') {
            const h2 = document.createElement('h2');
            Array.from(h1.attributes).forEach(attr => h2.setAttribute(attr.name, attr.value));
            h2.innerHTML = h1.innerHTML;
            h1.replaceWith(h2);
        }
    });

    const targetPage = document.getElementById(activePageId + '-page');
    if (targetPage && !targetPage.querySelector('h1')) {
        const targetHeading = targetPage.querySelector('.home-primary-heading, .page-header h2, .appointment-container h2, .auth-container h2');
        if (targetHeading && targetHeading.tagName.toLowerCase() === 'h2') {
            const h1 = document.createElement('h1');
            Array.from(targetHeading.attributes).forEach(attr => h1.setAttribute(attr.name, attr.value));
            h1.innerHTML = targetHeading.innerHTML;
            targetHeading.replaceWith(h1);
        }
    }
}

window.showPage = function(pageId) {
    activePageId = pageId;
    if (pageId !== 'product-detail') activeDetailProduct = null;
    requestAnimationFrame(() => {
        elements.pages.forEach(page => page.classList.add('hidden'));
        const targetPage = document.getElementById(pageId + '-page');
        if (targetPage) {
            targetPage.classList.remove('hidden');
            syncSingleH1(pageId);
            if (!['cart', 'checkout', 'product-detail', 'order-success', 'login', 'admin', 'search-results', 'appointment', 'contact', 'shipping-policy', 'returns-policy', 'privacy-policy', 'terms'].includes(pageId)) {
                lastViewedCategory = pageId;
            }
        }
        window.scrollTo(0, 0);

        if (pageId === 'home') ensureHomeRendered();
        if (document.getElementById(`${pageId}-grid`)) ensureCategoryRendered(pageId);
        if (pageId === 'checkout') renderCheckoutPage();
        if (pageId === 'appointment') setMinimumAppointmentDate();
        updateWhatsAppFloatingButton(pageId);

        closeMobileSearch();
        closeMobileMenu();
    });
};

window.showProductPage = function(productId) {
    const product = allProducts.find(p => p.id === productId);
    if (product) {
        router.navigate(`/product/${product.category}/${product.id}`);
    }
};

// --- RENDER FUNCTIONS ---
const MISSING_IMAGE_DATA_URI = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='260' height='180' viewBox='0 0 260 180'%3E%3Crect width='260' height='180' fill='%23eef1ee'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23777' font-family='sans-serif' font-size='14'%3EMubarak Pansar%3C/text%3E%3C/svg%3E";
const HOME_PAGE_BATCH_SIZE = 24;
let homeVisibleCount = HOME_PAGE_BATCH_SIZE;
let homeRenderedCount = 0;
const renderedCategoryGrids = new Set();

function formatProductUnitBadge(p) {
    if (p.hasVariants && Array.isArray(p.variants) && p.variants.length > 0) {
        return '';
    }
    const w = Number(p.weight || 0);
    if (!Number.isFinite(w) || w <= 0) return '';
    const unit = String(p.weightUnit || 'g').trim();
    if (unit === 'pc') return `<span class="product-weight">(${w} ${w === 1 ? 'pc' : 'pcs'})</span>`;
    if (unit === 'item' || unit === 'pack' || unit === 'bottle') {
        return `<span class="product-weight">(${w} ${unit}${w === 1 ? '' : 's'})</span>`;
    }
    return `<span class="product-weight">(${w}${unit})</span>`;
}

function syncDynamicProductSchema(product, activePrice) {
    if (!product) return;
    const price = Number(activePrice ?? product.salePrice ?? product.price ?? 0);
    const origin = window.location.origin || 'https://mubarakpansar.store';
    const url = `${origin}/product/${product.category}/${product.id}`;
    const imgUrl = product.image && product.image.startsWith('http')
        ? product.image
        : `${origin}${product.image || '/banners/logo.png'}`;

    const schema = {
        '@context': 'https://schema.org/',
        '@type': 'Product',
        name: product.name,
        image: [imgUrl],
        description: (product.description || `Buy ${product.name} online from Mubarak Pansar.`).slice(0, 155),
        sku: product.id,
        brand: { '@type': 'Brand', name: 'Mubarak Pansar' },
        offers: {
            '@type': 'Offer',
            url,
            priceCurrency: 'PKR',
            price: price.toFixed(2),
            priceValidUntil: '2027-12-31',
            itemCondition: 'https://schema.org/NewCondition',
            availability: 'https://schema.org/InStock',
            shippingDetails: {
                '@type': 'OfferShippingDetails',
                shippingRate: {
                    '@type': 'MonetaryAmount',
                    value: price >= 2000 ? '0.00' : '200.00',
                    currency: 'PKR'
                },
                shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'PK' }
            },
            hasMerchantReturnPolicy: {
                '@type': 'MerchantReturnPolicy',
                applicableCountry: 'PK',
                returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
                merchantReturnDays: 7,
                url: `${origin}/returns-policy`
            },
            seller: { '@type': 'Organization', name: 'Mubarak Pansar' }
        }
    };

    let scriptEl = document.getElementById('dynamic-product-schema');
    if (!scriptEl) {
        scriptEl = document.createElement('script');
        scriptEl.type = 'application/ld+json';
        scriptEl.id = 'dynamic-product-schema';
        document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify(schema);
}

function renderProducts(productsToRender, containerId, append = false) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (productsToRender.length === 0 && !append) {
        container.innerHTML = '<p style="text-align: center; color: #888; padding: 20px 0;">No products found in this category.</p>';
        return;
    }

    const fragment = createDocumentFragment();
    
    productsToRender.forEach(p => {
        const productCard = document.createElement('div');
        productCard.className = 'product-card';
        productCard.dataset.productId = p.id;

        const weightDisplay = formatProductUnitBadge(p);
        
        // Oil 3-Size (ml) Variants Handling
        let variantSelectorHtml = '';
        let initialSalePrice = p.salePrice;
        let initialOrigPrice = p.originalPrice;
        let initialSize = '';

        if (p.hasVariants && Array.isArray(p.variants) && p.variants.length > 0) {
            const firstVariant = p.variants[0];
            initialSalePrice = Number(firstVariant.salePrice ?? firstVariant.originalPrice ?? firstVariant.basePrice ?? 0);
            initialOrigPrice = Number(firstVariant.originalPrice ?? firstVariant.basePrice ?? initialSalePrice);
            initialSize = firstVariant.size;

            productCard.dataset.selectedSize = initialSize;
            productCard.dataset.selectedSalePrice = initialSalePrice;
            productCard.dataset.selectedOrigPrice = initialOrigPrice;

            variantSelectorHtml = `
                <div class="variant-size-selector" data-product-id="${p.id}">
                    ${p.variants.map((v, i) => `
                        <button type="button" class="size-option-btn ${i === 0 ? 'active' : ''}" 
                                data-product-id="${p.id}"
                                data-size="${v.size}" 
                                data-orig-price="${v.originalPrice}" 
                                data-sale-price="${v.salePrice ?? v.originalPrice}">
                            ${v.size}
                        </button>
                    `).join('')}
                </div>
            `;
        }

        const hasRealDiscount = initialSalePrice > 0 && initialOrigPrice > initialSalePrice;
        const discPct = hasRealDiscount ? Math.round(Number(p.discountPercent ?? ((initialOrigPrice - initialSalePrice) / initialOrigPrice * 100))) : 0;
        const badgeHtml = discPct > 0 ? `<div class="discount-badge">${discPct}% OFF</div>` : '';
        const origPriceHtml = hasRealDiscount ? `<span class="price-original">Rs.${initialOrigPrice.toFixed(2)}</span>` : '';

        productCard.innerHTML = `
            <div class="product-image">
                <a href="/product/${p.category}/${p.id}" data-route="/product/${p.category}/${p.id}">
                    <img src="${p.image}" alt="${p.name} – Mubarak Pansar" width="260" height="180" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${MISSING_IMAGE_DATA_URI}';">
                </a>
                ${badgeHtml}
            </div>
            <div class="product-info">
                <h3><a href="/product/${p.category}/${p.id}" data-route="/product/${p.category}/${p.id}">${p.name}${weightDisplay}</a></h3>
                
                ${variantSelectorHtml}

                <div class="product-price">
                    <span class="price-sale">Rs.${initialSalePrice.toFixed(2)}</span>
                    ${origPriceHtml}
                </div>
                <div class="quantity-controls" data-product-id="${p.id}">
                    <button class="quantity-btn">-</button>
                    <input type="number" class="quantity-input" value="1" min="1">
                    <button class="quantity-btn">+</button>
                </div>
                <button class="btn-primary add-to-cart-btn" data-product-id="${p.id}">ADD TO CART</button>
            </div>
        `;
        fragment.appendChild(productCard);
    });
    
    if (!append) container.innerHTML = '';
    container.appendChild(fragment);
}

function renderProductDetailPage(product) {
    if (!product) {
        activeDetailProduct = null;
        elements.productDetailContentEl.innerHTML = '<p>Product not found.</p>';
        return;
    }

    activeDetailProduct = product;
    const weightDisplay = formatProductUnitBadge(product);
    
    // Size / Unit Variants for Detail Page
    let variantSelectorHtml = '';
    let initialSalePrice = Number(product.salePrice ?? product.price ?? 0);
    let initialOrigPrice = Number(product.originalPrice ?? product.price ?? initialSalePrice);
    let initialSize = '';

    if (product.hasVariants && Array.isArray(product.variants) && product.variants.length > 0) {
        const firstVariant = product.variants[0];
        initialSalePrice = Number(firstVariant.salePrice ?? firstVariant.originalPrice ?? firstVariant.basePrice ?? 0);
        initialOrigPrice = Number(firstVariant.originalPrice ?? firstVariant.basePrice ?? initialSalePrice);
        initialSize = firstVariant.size;
        const variantLabel = (product.category === 'cold-pressed-oil' || product.category === 'essential-oils')
            ? 'Select Bottle Size:'
            : 'Select Option / Size:';

        variantSelectorHtml = `
            <div class="product-detail-variants">
                <label>${variantLabel}</label>
                <div class="variant-size-selector" data-product-id="${product.id}" style="justify-content: flex-start;">
                    ${product.variants.map((v, i) => `
                        <button type="button" class="size-option-btn ${i === 0 ? 'active' : ''}" 
                                data-product-id="${product.id}"
                                data-size="${v.size}" 
                                data-orig-price="${v.originalPrice}" 
                                data-sale-price="${v.salePrice ?? v.originalPrice}">
                            ${v.size}
                        </button>
                    `).join('')}
                </div>
            </div>
        `;
    }

    const hasRealDiscount = initialSalePrice > 0 && initialOrigPrice > initialSalePrice;
    const origPriceHtml = hasRealDiscount ? `<span class="price-original">Rs.${initialOrigPrice.toFixed(2)}</span>` : '';

    elements.productDetailContentEl.innerHTML = `
        <a href="/${product.category}" data-route="/${product.category}" class="back-link">&larr; Back to ${product.category.replace(/-/g, ' ')}</a>
        <div class="product-detail-container" data-product-id="${product.id}" 
             data-selected-size="${initialSize}" 
             data-selected-sale-price="${initialSalePrice}" 
             data-selected-orig-price="${initialOrigPrice}">
            <div class="product-detail-image">
                <img src="${product.image}" alt="${product.name} – Mubarak Pansar" width="400" height="400" loading="eager" decoding="async" onerror="this.onerror=null;this.src='${MISSING_IMAGE_DATA_URI}';">
            </div>
            <div class="product-detail-info">
                <h1>${product.name}${weightDisplay}</h1>
                
                ${variantSelectorHtml}

                <div class="product-price">
                     <span class="price-sale">Rs.${initialSalePrice.toFixed(2)}</span>
                     ${origPriceHtml}
                </div>
                <p><strong>Availability:</strong> In Stock</p>
                <p class="product-shipping-note"><strong>Shipping:</strong> Rs. 200 on orders below Rs. 2,000 &bull; Free shipping on orders Rs. 2,000+</p>
                <p>${product.description || 'No description available.'}</p>
                <div class="quantity-controls" data-product-id="${product.id}">
                    <button class="quantity-btn">-</button>
                    <input type="number" class="quantity-input" value="1" min="1">
                    <button class="quantity-btn">+</button>
                </div>
                <button class="btn-primary add-to-cart-btn" data-product-id="${product.id}" style="margin-top: 20px; width: auto;">ADD TO CART</button>
            </div>
        </div>
    `;
    updateWhatsAppFloatingButton('product-detail', product);
    syncDynamicProductSchema(product, initialSalePrice);
}

// Update navigation links to use clean router
function updateNavigationLinks() {
    document.querySelectorAll('a[onclick*="showPage"]').forEach(link => {
        const match = link.getAttribute('onclick')?.match(/showPage\('([^']+)'\)/);
        if (match) {
            const page = match[1];
            const routePath = page === 'home' ? '/' : (page === 'appointment' ? '/book-appointment' : `/${page}`);
            link.setAttribute('href', routePath);
            link.setAttribute('data-route', routePath);
            link.removeAttribute('onclick');
        }
    });
}

// Enhanced search with URL
function performSearch(query) {
    const q = query.toLowerCase().trim();
    const results = allProducts.filter(p =>
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q))
    );
    
    renderProducts(results, 'search-results-grid');
    showPage('search-results');
    const titleEl = document.getElementById('search-results-title');
    if (titleEl) titleEl.textContent = `Results for "${query}"`;
}

const handleSearch = debounce(() => {
    const query = elements.searchInputEl ? elements.searchInputEl.value.trim() : '';
    if (query.length > 0) {
        router.navigate(`/search?q=${encodeURIComponent(query)}`);
    }
}, 300);

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function updateLoadMoreButton() {
    const wrap = document.getElementById('all-products-load-more-wrap');
    if (!wrap) return;
    if (allProducts.length <= homeVisibleCount) {
        wrap.innerHTML = '';
        return;
    }
    const remaining = allProducts.length - homeVisibleCount;
    wrap.innerHTML = `<button type="button" id="load-more-products-btn" class="btn-primary" style="width: auto; min-width: 240px; padding: 12px 26px;">Load More Products (${remaining} remaining)</button>`;
    document.getElementById('load-more-products-btn')?.addEventListener('click', () => {
        const nextEnd = Math.min(allProducts.length, homeVisibleCount + HOME_PAGE_BATCH_SIZE);
        const nextSlice = allProducts.slice(homeVisibleCount, nextEnd);
        homeVisibleCount = nextEnd;
        homeRenderedCount = nextEnd;
        renderProducts(nextSlice, 'all-products-grid', true);
        updateLoadMoreButton();
    });
}

function sortProductsByHomeOrder(products) {
    return products.slice().sort((firstProduct, secondProduct) => {
        const firstOrder = Number(firstProduct.homeOrder) > 0 ? Number(firstProduct.homeOrder) : Number.MAX_SAFE_INTEGER;
        const secondOrder = Number(secondProduct.homeOrder) > 0 ? Number(secondProduct.homeOrder) : Number.MAX_SAFE_INTEGER;
        return firstOrder - secondOrder;
    });
}

function syncDynamicCategoriesToDOM(categories) {
    if (!Array.isArray(categories) || categories.length === 0) return;
    const desktopMenu = document.querySelector('.nav-menu');
    const desktopApptLi = desktopMenu?.querySelector('.appointment-nav-link')?.closest('li');
    const mobileMenu = document.querySelector('.mobile-menu-items');
    const mobileContactEl = mobileMenu?.querySelector('a[href="/contact"]');
    const footerCatUl = document.querySelector('.footer-col:nth-child(2) ul');
    const mainEl = document.querySelector('main');

    categories.forEach(cat => {
        if (!cat?.slug) return;
        const slug = cat.slug;
        const label = cat.name || slug;

        if (desktopMenu && !desktopMenu.querySelector(`a[href="/${slug}"]`)) {
            const li = document.createElement('li');
            li.innerHTML = `<a class="nav-link" href="/${escapeHtml(slug)}" data-route="/${escapeHtml(slug)}">${escapeHtml(label.toUpperCase())}</a>`;
            if (desktopApptLi) desktopMenu.insertBefore(li, desktopApptLi);
            else desktopMenu.appendChild(li);
        }

        if (mobileMenu && !mobileMenu.querySelector(`a[href="/${slug}"]`)) {
            const a = document.createElement('a');
            a.className = 'mobile-menu-item';
            a.href = `/${slug}`;
            a.setAttribute('data-route', `/${slug}`);
            a.setAttribute('onclick', 'closeMobileMenu();');
            a.textContent = label.toUpperCase();
            if (mobileContactEl) mobileMenu.insertBefore(a, mobileContactEl);
            else mobileMenu.appendChild(a);
        }

        if (footerCatUl && !footerCatUl.querySelector(`a[href="/${slug}"]`)) {
            const li = document.createElement('li');
            li.innerHTML = `<a href="/${escapeHtml(slug)}" data-route="/${escapeHtml(slug)}">${escapeHtml(label)}</a>`;
            footerCatUl.appendChild(li);
        }

        if (mainEl && !document.getElementById(`${slug}-page`)) {
            const pageDiv = document.createElement('div');
            pageDiv.className = 'page hidden';
            pageDiv.id = `${slug}-page`;
            pageDiv.innerHTML = `
                <div class="page-header">
                    <div class="container">
                        <h2>${escapeHtml(label)}</h2>
                    </div>
                </div>
                <div class="page-content">
                    <div class="container">
                        <div class="product-grid" id="${escapeHtml(slug)}-grid"></div>
                    </div>
                </div>
            `;
            mainEl.appendChild(pageDiv);
        }
    });

    if (typeof elements !== 'undefined' && elements) {
        elements.pages = document.querySelectorAll('.page');
    }
}

function ensureHomeRendered(force = false) {
    if (!allProducts.length) return;
    const featuredSection = document.getElementById('featured-products-section');
    const featuredProducts = sortProductsByHomeOrder(allProducts.filter(p => p.featured));
    if (featuredSection) {
        if (featuredProducts.length > 0) {
            featuredSection.classList.remove('hidden');
            renderProducts(featuredProducts, 'featured-products-grid', false);
        } else {
            featuredSection.classList.add('hidden');
        }
    }

    if (force || homeRenderedCount === 0) {
        const batch = sortProductsByHomeOrder(allProducts).slice(0, homeVisibleCount);
        renderProducts(batch, 'all-products-grid', false);
        homeRenderedCount = batch.length;
    }
    updateLoadMoreButton();
}

function ensureCategoryRendered(categorySlug) {
    if (!categorySlug || renderedCategoryGrids.has(categorySlug)) return;
    const catProducts = allProducts.filter(p => p.category === categorySlug);
    renderProducts(catProducts, `${categorySlug}-grid`, false);
    renderedCategoryGrids.add(categorySlug);
}

function renderAllGrids() {
    renderedCategoryGrids.clear();
    homeRenderedCount = 0;

    const currentPath = window.location.pathname.replace(/\/$/, '') || '/';
    const slug = currentPath.replace(/^\//, '');
    if (currentPath === '/') {
        ensureHomeRendered(true);
    } else if (document.getElementById(`${slug}-grid`)) {
        ensureCategoryRendered(slug);
    } else {
        ensureHomeRendered(true);
    }
}

function setMinimumAppointmentDate() {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const minDate = tomorrow.toISOString().split('T')[0];
    const dateInput = document.getElementById('appointment-date');
    if (dateInput) dateInput.setAttribute('min', minDate);
}

// Auth controls display
function updateAuthControls() {
    let welcomeMessage = '';
    const defaultLogin = `<a href="/login" data-route="/login" rel="nofollow">Login</a>`;

    if (currentUser) {
        welcomeMessage = `<span>Welcome, ${escapeHtml(currentUser.name)}</span>`;
        if (adminSystem.isAdmin()) {
            welcomeMessage += ` <a href="/admin" rel="nofollow">Admin Panel</a>`;
        }
        welcomeMessage += ` <button type="button" onclick="logout()" style="background:none;border:none;color:green;font-weight:bold;font-size:14px;cursor:pointer;padding:0;">Logout</button>`;
    } else {
        welcomeMessage = defaultLogin;
    }

    if (elements.authControlsDesktopEl) elements.authControlsDesktopEl.innerHTML = welcomeMessage;
    if (elements.authControlsMobileEl) elements.authControlsMobileEl.innerHTML = welcomeMessage;
}

window.logout = async function () {
    try {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } catch (e) {}
    currentUser = null;
    localStorage.removeItem('currentUser');
    localStorage.removeItem('admin_token');
    updateAuthControls();
    router.navigate('/');
    showAlert("You have been logged out.");
};

function showAlert(message) {
    if (elements.modalMessageEl) elements.modalMessageEl.textContent = message;
    if (elements.modalEl) elements.modalEl.classList.remove('hidden');
}

function showConfirm(message, onConfirm) {
    elements.confirmMessageEl.textContent = message;
    elements.confirmModalEl.classList.remove('hidden');

    const newYesBtn = elements.confirmYesBtn.cloneNode(true);
    elements.confirmYesBtn.parentNode.replaceChild(newYesBtn, elements.confirmYesBtn);
    elements.confirmYesBtn = newYesBtn;

    elements.confirmYesBtn.onclick = () => {
        onConfirm();
        elements.confirmModalEl.classList.add('hidden');
    };
}

// --- CART FUNCTIONS ---
function addToCart(productId, quantity = 1, variantSize = null, variantPrice = null, variantOrigPrice = null) {
    const product = allProducts.find(p => p.id === productId);
    if (!product) return;

    let itemKey = productId;
    let displayName = product.name;
    let salePrice = product.salePrice;
    let originalPrice = product.originalPrice;

    if (variantSize) {
        itemKey = `${productId}_${variantSize}`;
        displayName = `${product.name} (${variantSize})`;
        if (variantPrice !== null && !isNaN(variantPrice)) {
            salePrice = parseFloat(variantPrice);
        }
        if (variantOrigPrice !== null && !isNaN(variantOrigPrice)) {
            originalPrice = parseFloat(variantOrigPrice);
        }
    }

    const existingItem = cart.find(item => item.id === itemKey);
    if (existingItem) {
        existingItem.quantity += quantity;
    } else {
        cart.push({
            ...product,
            id: itemKey,
            originalProductId: product.id,
            name: displayName,
            variantSize: variantSize,
            salePrice: salePrice,
            originalPrice: originalPrice,
            quantity: quantity
        });
    }
    
    saveCart();
    updateCartDisplay();
    showAlert(`${displayName} added to cart!`);
}

function removeFromCart(productId) {
    cart = cart.filter(item => item.id !== productId);
    saveCart();
    updateCartDisplay();
}

function saveCart() {
    localStorage.setItem('mp_cart', JSON.stringify(cart));
}

function updateCartDisplay() {
    renderCartPage();
    const total = cart.reduce((sum, item) => sum + (item.salePrice * item.quantity), 0);
    if (elements.cartTotalHeaderEl) elements.cartTotalHeaderEl.textContent = total.toFixed(2);
    const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
    if (elements.cartItemCountBadgeEl) elements.cartItemCountBadgeEl.textContent = totalItems;
    if (activePageId === 'cart' || activePageId === 'checkout') {
        updateWhatsAppFloatingButton(activePageId);
    }
}

function renderCartPage() {
    if (!elements.cartViewContainerEl) return;
    
    if (cart.length === 0) {
        elements.cartViewContainerEl.innerHTML = `
            <p class="cart-empty-message" style="text-align:center; padding:32px 0 14px; color:#666;">Your cart is currently empty.</p>
            <div class="cart-shipping-banner">Shipping Rate: <strong>Rs. 200</strong> flat delivery on orders below Rs. 2,000 &bull; <strong>Free Shipping</strong> on orders Rs. 2,000 and above.</div>
        `;
        return;
    }
    
    const total = cart.reduce((sum, item) => sum + (item.salePrice * item.quantity), 0);
    const shippingFee = total >= 2000 ? 0 : 200;
    const remainingForFree = Math.max(0, 2000 - total);
    const cartItemsHtml = cart.map(item => `
        <div class="cart-item">
            <div class="cart-item-details">
                <div class="cart-item-image">
                    <img src="${item.image}" alt="${item.name}" width="60" height="60" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${MISSING_IMAGE_DATA_URI}';">
                </div>
                <div class="cart-item-info">
                    <h4>${item.name}</h4>
                    <p class="cart-item-price">Rs.${item.salePrice.toFixed(2)} x ${item.quantity}</p>
                </div>
            </div>
            <div class="cart-item-actions">
                <strong>Rs.${(item.salePrice * item.quantity).toFixed(2)}</strong>
                <button class="remove-from-cart-btn" data-product-id="${item.id}">Remove</button>
            </div>
        </div>
    `).join('');
    
    elements.cartViewContainerEl.innerHTML = `
        <div class="cart-container">
            <div class="cart-items">${cartItemsHtml}</div>
            <div class="cart-summary">
                <h3>Order Summary</h3>
                <p><span>Subtotal</span> <span>Rs.${total.toFixed(2)}</span></p>
                <p><span>Shipping</span> <span>${shippingFee === 0 ? 'Free' : `Rs.${shippingFee.toFixed(2)}`}</span></p>
                <div class="cart-shipping-banner">
                    ${shippingFee === 0
                        ? 'You qualify for Free Shipping! (Orders below Rs. 2,000 carry a Rs. 200 shipping fee.)'
                        : `Orders below Rs. 2,000 carry a flat Rs. 200 shipping fee. Add Rs.${remainingForFree.toFixed(2)} more for Free Shipping.`}
                </div>
                <hr>
                <p class="total"><span>Total</span> <span>Rs.${(total + shippingFee).toFixed(2)}</span></p>
                <button class="btn-primary" onclick="navigateTo('/checkout')">Proceed to Checkout</button>
            </div>
        </div>
    `;
}

function renderCheckoutPage() {
    const guestEmailGroup = document.getElementById('guest-email-group');
    const emailInput = document.getElementById('email');

    if (!currentUser) {
        guestEmailGroup?.classList.remove('hidden');
        if (emailInput) emailInput.required = true;
    } else {
        guestEmailGroup?.classList.add('hidden');
        if (emailInput) emailInput.required = false;
    }

    const summaryContainer = document.getElementById('checkout-summary-container');
    if (!summaryContainer) return;
    
    if (cart.length === 0) {
        showAlert("Your cart is empty. Add items before checking out.");
        router.navigate('/cart');
        return;
    }
    
    const subtotal = cart.reduce((sum, item) => sum + (item.salePrice * item.quantity), 0);
    const shipping = subtotal >= 2000 ? 0 : 200;
    const total = subtotal + shipping;
    
    const summaryItemsHtml = cart.map(item => `
        <div class="summary-item">
            <span>${item.name} (x${item.quantity})</span>
            <span>Rs.${(item.salePrice * item.quantity).toFixed(2)}</span>
        </div>
    `).join('');
    
    summaryContainer.innerHTML = `
        ${summaryItemsHtml}
        <div class="summary-item" style="margin-top: 10px;">
            <span>Subtotal</span>
            <span>Rs.${subtotal.toFixed(2)}</span>
        </div>
        <div class="summary-item">
            <span>Shipping</span>
            <span>Rs.${shipping.toFixed(2)}</span>
        </div>
        <div class="summary-total">
            <span>Total</span>
            <span>Rs.${total.toFixed(2)}</span>
        </div>
    `;
}

window.showPaymentContent = function (method) {
    document.querySelectorAll('.payment-content').forEach(el => el.classList.add('hidden'));
    document.getElementById(`${method}-content`)?.classList.remove('hidden');
    document.querySelectorAll('.payment-tab').forEach(el => el.classList.remove('active'));
    document.querySelector(`.payment-tab[onclick="showPaymentContent('${method}')"]`)?.classList.add('active');
};

// --- GLOBAL EVENT DELEGATION ---
document.addEventListener('click', async function (e) {
    // 1. Variant size selector button on product cards or detail page
    if (e.target.classList.contains('size-option-btn')) {
        const btn = e.target;
        const selector = btn.closest('.variant-size-selector');
        if (selector) {
            selector.querySelectorAll('.size-option-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const size = btn.dataset.size;
            const origPrice = parseFloat(btn.dataset.origPrice);
            const salePrice = parseFloat(btn.dataset.salePrice);

            // Update product card or detail container dataset and visible prices
            const card = btn.closest('.product-card, .product-detail-container');
            if (card) {
                card.dataset.selectedSize = size;
                card.dataset.selectedSalePrice = salePrice;
                card.dataset.selectedOrigPrice = origPrice;

                const salePriceEl = card.querySelector('.price-sale');
                const origPriceEl = card.querySelector('.price-original');
                if (salePriceEl) salePriceEl.textContent = `Rs.${salePrice.toFixed(2)}`;
                if (origPriceEl) {
                    if (origPrice > salePrice && salePrice > 0) {
                        origPriceEl.textContent = `Rs.${origPrice.toFixed(2)}`;
                        origPriceEl.style.display = '';
                    } else {
                        origPriceEl.style.display = 'none';
                    }
                }
                if (card.classList.contains('product-detail-container')) {
                    updateWhatsAppFloatingButton('product-detail');
                    if (activeDetailProduct) syncDynamicProductSchema(activeDetailProduct, salePrice);
                }
            }
        }
        return;
    }

    // 2. Add to cart button
    if (e.target.classList.contains('add-to-cart-btn')) {
        const productId = e.target.dataset.productId;
        const card = e.target.closest('.product-card, .product-detail-container');
        const quantityInput = card ? card.querySelector('.quantity-input') : null;
        const quantity = quantityInput ? parseInt(quantityInput.value) || 1 : 1;

        const selectedSize = card?.dataset.selectedSize || null;
        const selectedSalePrice = card?.dataset.selectedSalePrice ? parseFloat(card.dataset.selectedSalePrice) : null;
        const selectedOrigPrice = card?.dataset.selectedOrigPrice ? parseFloat(card.dataset.selectedOrigPrice) : null;

        addToCart(productId, quantity, selectedSize, selectedSalePrice, selectedOrigPrice);
        return;
    }
    
    // 3. Quantity controls
    if (e.target.classList.contains('quantity-btn')) {
        const input = e.target.parentNode.querySelector('.quantity-input');
        if (input) {
            let value = parseInt(input.value) || 1;
            if (e.target.textContent === '+') value++;
            else if (value > 1) value--;
            input.value = value;
            if (e.target.closest('.product-detail-container')) {
                updateWhatsAppFloatingButton('product-detail');
            }
        }
        return;
    }
    
    // 4. Remove from cart
    if (e.target.classList.contains('remove-from-cart-btn')) {
        removeFromCart(e.target.dataset.productId);
        return;
    }

    // 5. Custom Formula remove herb
    if (e.target.classList.contains('remove-herb-btn')) {
        removeHerbFromFormula(parseInt(e.target.dataset.index));
        return;
    }
});

// --- FORM SUBMISSIONS ---

// Checkout Submission
elements.checkoutFormEl?.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (cart.length === 0) {
        showAlert('Your cart is empty.');
        return;
    }

    const subtotal = cart.reduce((sum, item) => sum + (item.salePrice * item.quantity), 0);
    const shipping = subtotal >= 2000 ? 0 : 200;
    const total = subtotal + shipping;

    const newOrder = {
        customer: {
            name: document.getElementById('fullName').value,
            email: currentUser ? currentUser.email : document.getElementById('email')?.value || '',
            phone: document.getElementById('phone').value,
            address: document.getElementById('address').value,
        },
        items: cart,
        paymentMethod: document.querySelector('.payment-tab.active')?.textContent || 'Cash on Delivery',
        total: total
    };

    try {
        const res = await fetch('/api/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newOrder)
        });
        const data = await res.json().catch(() => ({}));

        if (res.ok && data.success) {
            cart = [];
            saveCart();
            updateCartDisplay();
            elements.checkoutFormEl.reset();
            router.navigate('/order-success');
        } else {
            showAlert(data.error || 'There was a problem placing your order. Please try again.');
        }
    } catch (error) {
        console.error("Error creating order:", error);
        showAlert('There was a problem placing your order. Please try again.');
    }
});

// Appointment Form Submission
elements.appointmentFormEl?.addEventListener('submit', async function (e) {
    e.preventDefault();
    const formData = {
        name: document.getElementById('appointment-name').value,
        phone: document.getElementById('appointment-phone').value,
        email: document.getElementById('appointment-email').value,
        date: document.getElementById('appointment-date').value,
        time: document.getElementById('appointment-time').value,
        concern: document.getElementById('appointment-concern').value
    };

    const appointmentDateTime = new Date(`${formData.date}T${formData.time}`);
    if (appointmentDateTime <= new Date()) {
        showAlert("Please select a future date and time for your appointment.");
        return;
    }

    try {
        const res = await fetch('/api/appointments', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(formData)
        });
        const data = await res.json();
        if (res.ok && data.success) {
            showAlert(`Appointment booked successfully! Booking reference: ${data.appointmentId.substring(0, 8).toUpperCase()}`);
            elements.appointmentFormEl.reset();
            setMinimumAppointmentDate();
            router.navigate('/');
        } else {
            showAlert("Failed to book appointment. Please try again.");
        }
    } catch (error) {
        console.error("Error booking appointment:", error);
        showAlert("Failed to book appointment. Please try again.");
    }
});

// Secure Login Form
elements.loginFormEl?.addEventListener('submit', async function (e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    try {
        const res = await fetch('/api/auth/login', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (res.ok && data.success) {
            currentUser = data.user;
            localStorage.setItem('currentUser', JSON.stringify(currentUser));
            if (data.token) localStorage.setItem('admin_token', data.token);
            updateAuthControls();
            if (currentUser.role === 'admin' || currentUser.role === 'superadmin') {
                const nextParam = new URLSearchParams(window.location.search).get('next');
                const safeTarget = nextParam && nextParam.startsWith('/admin') ? nextParam : '/admin';
                window.location.href = safeTarget;
            } else {
                showAlert(`Welcome, ${currentUser.name}!`);
                router.navigate('/');
            }
        } else {
            showAlert(data.error || "Invalid email or password.");
        }
    } catch (err) {
        showAlert("Login request failed. Please check your connection.");
    }
});

// Customer Signup (Local Storage)
elements.signupFormEl?.addEventListener('submit', function (e) {
    e.preventDefault();
    const name = document.getElementById('signup-name').value;
    const email = document.getElementById('signup-email').value;
    const password = document.getElementById('signup-password').value;
    
    let users = JSON.parse(localStorage.getItem('users')) || [];
    if (users.some(u => u.email === email)) {
        showAlert("An account with this email already exists.");
        return;
    }
    
    const newUser = { name, email, password, role: 'customer' };
    users.push(newUser);
    localStorage.setItem('users', JSON.stringify(users));
    showAlert("Signup successful! Please login.");
    toggleAuthForms();
});

window.toggleAuthForms = function () {
    elements.loginFormEl?.classList.toggle('hidden');
    elements.signupFormEl?.classList.toggle('hidden');
    elements.loginFormEl?.reset();
    elements.signupFormEl?.reset();
};

// --- CUSTOM FORMULA BUILDER ---
function renderFormulaItems() {
    if (!elements.formulaItemsListEl) return;
    if (customFormula.length === 0) {
        elements.formulaItemsListEl.innerHTML = '<p>Your formula is empty.</p>';
        elements.formulaTotalEl?.classList.add('hidden');
        return;
    }

    elements.formulaItemsListEl.innerHTML = '';
    let totalWeight = 0;
    let totalPrice = 0;

    customFormula.forEach((item, index) => {
        const formulaItemEl = document.createElement('div');
        formulaItemEl.className = 'formula-item';
        const priceNote = item.pricePerGram === 0 ? ' (Custom - Price TBD)' : '';
        formulaItemEl.innerHTML = `
            <span>${item.name} - ${item.quantity}g${priceNote}</span>
            <button class="remove-herb-btn" data-index="${index}">×</button>
        `;
        elements.formulaItemsListEl.appendChild(formulaItemEl);
        totalWeight += item.quantity;
        totalPrice += item.pricePerGram * item.quantity;
    });

    if (elements.totalWeightEl) elements.totalWeightEl.textContent = totalWeight;
    if (elements.totalPriceEl) elements.totalPriceEl.textContent = totalPrice.toFixed(2);
    elements.formulaTotalEl?.classList.remove('hidden');
}

function addHerbToFormula() {
    const name = elements.herbNameInput.value.trim();
    const quantity = parseInt(elements.herbQuantityInput.value);

    if (!name || !(quantity > 0)) {
        showAlert('Please enter an herb name and a valid quantity.');
        return;
    }

    const herbProduct = allProducts.find(p => p.name.toLowerCase() === name.toLowerCase() && p.pricePerGram > 0);
    
    let pricePerGram = 0;
    let displayName = name;

    if (herbProduct) {
        pricePerGram = herbProduct.pricePerGram;
        displayName = herbProduct.name;
    }

    const existingHerb = customFormula.find(item => item.name.toLowerCase() === displayName.toLowerCase());
    if (existingHerb) {
        existingHerb.quantity += quantity;
    } else {
        customFormula.push({
            productId: herbProduct ? herbProduct.id : null,
            name: displayName,
            quantity: quantity,
            pricePerGram: pricePerGram
        });
    }

    renderFormulaItems();
    elements.herbNameInput.value = '';
    elements.herbQuantityInput.value = '10';
    elements.herbSuggestionsEl.innerHTML = '';
    elements.herbNameInput.focus();
}

function removeHerbFromFormula(index) {
    customFormula.splice(index, 1);
    renderFormulaItems();
}

function addFormulaToCart() {
    if (customFormula.length === 0) {
        showAlert('Your formula is empty.');
        return;
    }

    const selectedForm = elements.herbFormEl.value || 'Not Specified';
    const totalPrice = customFormula.reduce((sum, item) => sum + (item.pricePerGram * item.quantity), 0);
    
    const description = `Form: ${selectedForm}. Ingredients: ` + customFormula.map(item => {
        const priceNote = item.pricePerGram === 0 ? ' (Custom/Price TBD)' : '';
        return `${item.name} (${item.quantity}g)${priceNote}`;
    }).join(', ');

    const formulaProduct = {
        id: `custom-formula-${Date.now()}`,
        isCustomFormula: true,
        formulaIngredients: customFormula.map(item => ({
            productId: item.productId || null,
            name: item.name,
            quantity: item.quantity
        })),
        name: `Custom Formula (${selectedForm})`,
        description: description,
        salePrice: totalPrice,
        originalPrice: totalPrice,
        quantity: 1,
        image: '/banners/collection-5.webp'
    };

    cart.push(formulaProduct);
    saveCart();
    updateCartDisplay();
    showAlert('Custom formula added to cart!');
    
    customFormula = [];
    renderFormulaItems();
}

function showHerbSuggestions() {
    const input = elements.herbNameInput.value.toLowerCase();
    elements.herbSuggestionsEl.innerHTML = '';
    if (input.length === 0) return;

    const suggestions = allProducts.filter(p => p.pricePerGram > 0 && p.name.toLowerCase().startsWith(input));
    
    suggestions.forEach(suggestion => {
        const suggestionEl = document.createElement('div');
        suggestionEl.className = 'suggestion-item';
        suggestionEl.textContent = suggestion.name;
        suggestionEl.onclick = () => {
            elements.herbNameInput.value = suggestion.name;
            elements.herbSuggestionsEl.innerHTML = '';
        };
        elements.herbSuggestionsEl.appendChild(suggestionEl);
    });
}

elements.herbNameInput?.addEventListener('input', showHerbSuggestions);
elements.addHerbBtn?.addEventListener('click', addHerbToFormula);
elements.addFormulaToCartBtn?.addEventListener('click', addFormulaToCart);

// --- MOBILE AND SLIDER FUNCTIONS ---
window.openMobileSearch = function () {
    if (elements.mobileSearchOverlay) elements.mobileSearchOverlay.style.display = 'block';
    document.body.style.overflow = 'hidden';
    elements.mobileSearchInputEl?.focus();
};

window.closeMobileSearch = function () {
    if (elements.mobileSearchOverlay) elements.mobileSearchOverlay.style.display = 'none';
    document.body.style.overflow = '';
    if (elements.mobileSearchInputEl) elements.mobileSearchInputEl.value = '';
    const resGrid = document.getElementById('mobile-search-results-grid');
    if (resGrid) resGrid.innerHTML = '';
};

window.openMobileMenu = function () {
    if (elements.mobileMenuOverlay) elements.mobileMenuOverlay.style.display = 'block';
    document.body.style.overflow = 'hidden';
    setTimeout(() => {
        elements.mobileMenuSidebar?.classList.add('open');
    }, 10);
};

window.closeMobileMenu = function () {
    elements.mobileMenuSidebar?.classList.remove('open');
    document.body.style.overflow = '';
    setTimeout(() => {
        if (elements.mobileMenuOverlay) elements.mobileMenuOverlay.style.display = 'none';
    }, 300);
};

const handleMobileSearch = debounce(() => {
    const query = elements.mobileSearchInputEl?.value.toLowerCase().trim() || '';
    const resultsGrid = document.getElementById('mobile-search-results-grid');
    if (!resultsGrid) return;

    if (query.length === 0) {
        resultsGrid.innerHTML = '';
        return;
    }

    const results = allProducts.filter(p =>
        (p.name && p.name.toLowerCase().includes(query)) ||
        (p.description && p.description.toLowerCase().includes(query))
    );

    renderProducts(results, 'mobile-search-results-grid');
}, 300);

elements.mobileSearchInputEl?.addEventListener('input', handleMobileSearch);

window.closeAppointmentTooltip = function () {
    if (elements.appointmentTooltip) {
        elements.appointmentTooltip.classList.remove('show');
    }
};

window.plusSlides = function (n) {
    showSlides(desktopSlideIndex += n);
    resetDesktopSlideInterval();
};

window.currentSlideDot = function (n) {
    showSlides(desktopSlideIndex = n);
    resetDesktopSlideInterval();
};

function showSlides(n) {
    const sliderEl = document.getElementById('desktop-slider');
    if (!sliderEl) return;

    const slides = sliderEl.getElementsByClassName("slide");
    const dots = sliderEl.getElementsByClassName("dot");
    if (slides.length === 0) return;

    if (n > slides.length) { desktopSlideIndex = 1 }
    if (n < 1) { desktopSlideIndex = slides.length }

    Array.from(slides).forEach(slide => slide.style.display = "none");
    Array.from(dots).forEach(dot => dot.classList.remove("active-dot"));
    
    slides[desktopSlideIndex - 1].style.display = "block";
    if (dots[desktopSlideIndex - 1]) dots[desktopSlideIndex - 1].classList.add("active-dot");
}

function resetDesktopSlideInterval() {
    clearInterval(desktopSlideInterval);
    desktopSlideInterval = setInterval(() => plusSlides(1), 5000);
}

function rotateMobileSlides() {
    const sliderEl = document.getElementById('mobile-slider');
    if (!sliderEl) return;
    const slides = sliderEl.getElementsByClassName("slide");
    if (slides.length === 0) return;

    Array.from(slides).forEach(slide => slide.style.display = "none");
    mobileSlideIndex++;
    if (mobileSlideIndex > slides.length) { mobileSlideIndex = 1 }
    slides[mobileSlideIndex - 1].style.display = "block";
}

function handleScroll() {
    if (window.innerWidth <= 768) {
        requestAnimationFrame(() => {
            const currentScrollY = window.scrollY;
            if (currentScrollY > lastScrollY && currentScrollY > 100) {
                elements.mainHeader?.classList.add('hidden-mobile');
            } else {
                elements.mainHeader?.classList.remove('hidden-mobile');
            }
            lastScrollY = currentScrollY;
        });
    }
}

let ticking = false;
window.addEventListener('scroll', () => {
    if (!ticking) {
        requestAnimationFrame(() => {
            handleScroll();
            ticking = false;
        });
        ticking = true;
    }
}, { passive: true });

window.addEventListener('resize', debounce(() => {
    if (window.innerWidth > 768) {
        elements.mainHeader?.classList.remove('hidden-mobile');
        closeMobileSearch();
        closeMobileMenu();
    }
}, 250));

// --- STORE CMS DISPLAY STATE ---
let storeSettings = null;

function applyStoreSettingsToUI(settings) {
    if (!settings) return;
    storeSettings = settings;

    // 1. Top Announcement Bar
    const barEl = document.getElementById('promo-announcement-bar');
    if (barEl && settings.announcementBar) {
        const bar = settings.announcementBar;
        barEl.style.display = bar.enabled === false ? 'none' : '';
        if (bar.backgroundImage) {
            barEl.style.background = `url('${bar.backgroundImage}') center/cover no-repeat`;
        } else {
            barEl.style.background = bar.backgroundColor || '#1f7a24';
        }
        const marqueeTextEl = barEl.querySelector('.marquee-text');
        if (marqueeTextEl) {
            marqueeTextEl.style.color = bar.textColor || '#ffffff';
            const txt = escapeHtml(bar.text || 'Free Shipping For Orders Above Rs.2000');
            marqueeTextEl.innerHTML = `<span>${txt}</span><span>${txt}</span><span>${txt}</span><span>${txt}</span>`;
        }
    }

    // 2. Hero Slider Banners (Desktop & Mobile) — skip DOM rebuild if identical to SSR HTML
    if (Array.isArray(settings.heroSlides) && settings.heroSlides.length > 0) {
        const desktopSlider = document.getElementById('desktop-slider');
        const mobileSlider = document.getElementById('mobile-slider');
        const existingDesktopSrcs = desktopSlider
            ? Array.from(desktopSlider.querySelectorAll('.slide img')).map(img => img.getAttribute('src') || '')
            : [];
        const incomingDesktopSrcs = settings.heroSlides.map(s => s.desktopImage || '');
        const existingCtas = desktopSlider
            ? Array.from(desktopSlider.querySelectorAll('.slide-content a')).map(a => `${a.getAttribute('href') || ''}|${a.textContent || ''}`)
            : [];
        const incomingCtas = settings.heroSlides.filter(s => s.ctaText).map(s => `${s.ctaUrl || '/herbs'}|${s.ctaText}`);
        const desktopMatches = existingDesktopSrcs.length === incomingDesktopSrcs.length &&
            existingDesktopSrcs.every((v, i) => v === incomingDesktopSrcs[i]) &&
            existingCtas.length === incomingCtas.length &&
            existingCtas.every((v, i) => v === incomingCtas[i]);

        if (desktopSlider && !desktopMatches) {
            const slidesHtml = settings.heroSlides.map((s, idx) => `
                <div class="slide" style="${idx === 0 ? 'display: block;' : ''}">
                    <img alt="${escapeHtml(s.alt || 'Mubarak Pansar Banner')}" src="${escapeHtml(s.desktopImage)}" width="1400" height="500" ${idx === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" />
                    ${s.ctaText ? `<div class="slide-content"><a class="${escapeHtml(s.ctaClass || 'btn')}" href="${escapeHtml(s.ctaUrl || '/herbs')}" data-route="${escapeHtml(s.ctaUrl || '/herbs')}">${escapeHtml(s.ctaText)}</a></div>` : ''}
                </div>`).join('');
            const dotsHtml = settings.heroSlides.map((_, idx) => `<span class="dot" onclick="currentSlideDot(${idx + 1})"></span>`).join('');
            desktopSlider.innerHTML = `${slidesHtml}<a class="prev" onclick="plusSlides(-1)" aria-label="Previous Slide">&lsaquo;</a><a class="next" onclick="plusSlides(1)" aria-label="Next Slide">&rsaquo;</a><div class="dots-container">${dotsHtml}</div>`;
            desktopSlideIndex = 1;
            showSlides(1);
        }

        const existingMobileSrcs = mobileSlider
            ? Array.from(mobileSlider.querySelectorAll('.slide img')).map(img => img.getAttribute('src') || '')
            : [];
        const incomingMobileSrcs = settings.heroSlides.map(s => s.mobileImage || s.desktopImage || '');
        const mobileMatches = existingMobileSrcs.length === incomingMobileSrcs.length &&
            existingMobileSrcs.every((v, i) => v === incomingMobileSrcs[i]);

        if (mobileSlider && !mobileMatches) {
            const mSlidesHtml = settings.heroSlides.map((s, idx) => `
                <div class="slide" style="${idx === 0 ? 'display: block;' : ''}">
                    <a href="${escapeHtml(s.ctaUrl || '/')}" data-route="${escapeHtml(s.ctaUrl || '/')}">
                        <img alt="${escapeHtml(s.alt || 'Mubarak Pansar Mobile Banner')}" src="${escapeHtml(s.mobileImage || s.desktopImage)}" width="720" height="400" ${idx === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" />
                    </a>
                </div>`).join('');
            mobileSlider.innerHTML = mSlidesHtml;
            mobileSlideIndex = 1;
        }
    }

    // 3. Store NAP, Shipping & Hakeem Config
    if (settings.storeConfig) {
        const sc = settings.storeConfig;
        const floatBtn = document.querySelector('.floating-appointment-btn');
        if (floatBtn) floatBtn.style.display = sc.showFloatingAppointmentBtn === false ? 'none' : 'flex';
        const tooltipH4 = document.querySelector('#appointment-tooltip h4');
        const tooltipP = document.querySelector('#appointment-tooltip p');
        if (tooltipH4 && sc.hakeemName) tooltipH4.textContent = sc.hakeemName;
        if (tooltipP && sc.appointmentTooltipText) tooltipP.textContent = sc.appointmentTooltipText;
        const codNote = document.querySelector('#cod-content p');
        if (codNote && sc.shippingNote) codNote.textContent = sc.shippingNote;
    }
}

async function loadStoreSettings() {
    try {
        const res = await fetch('/api/settings');
        if (res.ok) {
            const data = await res.json();
            applyStoreSettingsToUI(data);
        }
    } catch (e) {
        console.warn('Settings load notice:', e.message);
    }
}

// --- INITIALIZE STORE ---
async function verifyAuthSession() {
    try {
        const authRes = await authFetch('/api/auth/me');
        const authData = await authRes.json();
        if (authData.authenticated) {
            currentUser = authData.user;
            localStorage.setItem('currentUser', JSON.stringify(currentUser));
            if (authData.token) localStorage.setItem('admin_token', authData.token);
        } else {
            const loggedInUser = JSON.parse(localStorage.getItem('currentUser') || 'null');
            if (loggedInUser && loggedInUser.role === 'customer') {
                currentUser = loggedInUser;
            } else {
                currentUser = null;
                localStorage.removeItem('currentUser');
                localStorage.removeItem('admin_token');
            }
        }
    } catch (error) {
        console.warn("Auth check fallback:", error);
    }
    updateAuthControls();
}

async function fetchCatalogProducts() {
    try {
        const res = await fetch('/api/products');
        if (!res.ok) throw new Error('API fetch error');
        allProducts = sortProductsByHomeOrder(await res.json());
        try {
            localStorage.setItem('cached_products', JSON.stringify(allProducts));
        } catch { /* ignore storage quota */ }
    } catch (error) {
        console.warn("Serving cached products due to network notice:", error);
        const cached = localStorage.getItem('cached_products');
        if (cached) {
            allProducts = sortProductsByHomeOrder(JSON.parse(cached));
        }
    }
}

async function initializeStore(forceRefetch = false) {
    const tasks = [loadStoreSettings(), adminSystem.initialize(), fetchCatalogProducts()];
    if (!forceRefetch) {
        tasks.push(verifyAuthSession());
    }
    await Promise.all(tasks);

    renderAllGrids();

    if (!forceRefetch) {
        updateCartDisplay();
        updateNavigationLinks();
        router.handleRoute();
    }
}

// Modal and Close Event Listeners
elements.searchInputEl?.addEventListener('input', handleSearch);
elements.modalCloseBtn?.addEventListener('click', () => elements.modalEl?.classList.add('hidden'));
elements.confirmNoBtn?.addEventListener('click', () => elements.confirmModalEl?.classList.add('hidden'));

// Initialize on DOMContentLoaded
document.addEventListener('DOMContentLoaded', async () => {
    await initializeStore();

    showSlides(desktopSlideIndex);
    resetDesktopSlideInterval();
    rotateMobileSlides();
    setInterval(rotateMobileSlides, 5000);
    updateWhatsAppFloatingButton(activePageId);
});
