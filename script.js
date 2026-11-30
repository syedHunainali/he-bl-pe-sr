// --- CONSTANTS ---
const DISCOUNT_RATE = 0.07;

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
            '/login': () => showPage('login'),
            '/admin': () => showPage('admin'),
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
    return fetch(url, { ...options, headers });
}

// --- ADMIN SYSTEM ---
class AdminSystem {
    constructor() {
        this.admins = [];
        this.activityLog = [];
        this.categories = [];
        this.orders = [];
        this.appointments = [];
    }

    async initialize() {
        await Promise.allSettled([
            this.loadCategories(),
            this.loadAdmins(),
            this.loadActivityLog(),
            this.loadOrders(),
            this.loadAppointments()
        ]);
    }

    async loadAdmins() {
        if (!this.isAdmin()) return;
        try {
            const res = await authFetch('/api/admin/admins');
            if (res.ok) {
                this.admins = await res.json();
            }
        } catch (error) {
            console.error("Error loading admins:", error);
        }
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
    }

    async loadActivityLog() {
        if (!this.isAdmin()) return;
        try {
            const res = await authFetch('/api/admin/activity');
            if (res.ok) {
                this.activityLog = await res.json();
            }
        } catch (error) {
            console.error("Error loading activity log:", error);
        }
    }

    async loadOrders() {
        try {
            const res = await authFetch('/api/admin/orders');
            if (res.ok) {
                this.orders = await res.json();
                renderOrders(this.orders);
            } else if (res.status === 401 || res.status === 403) {
                renderOrders([]);
            }
        } catch (error) {
            console.error("Error loading orders:", error);
            renderOrders([]);
        }
    }

    async loadAppointments() {
        try {
            const res = await authFetch('/api/admin/appointments');
            if (res.ok) {
                this.appointments = await res.json();
                renderAppointments(this.appointments);
            } else if (res.status === 401 || res.status === 403) {
                renderAppointments([]);
            }
        } catch (error) {
            console.error("Error loading appointments:", error);
            renderAppointments([]);
        }
    }

    async addAdmin(email, name, password) {
        try {
            const res = await authFetch('/api/admin/admins', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, name, password })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to add admin');
            await this.loadAdmins();
            return data.admin;
        } catch (error) {
            console.error("Error adding admin:", error);
            throw error;
        }
    }

    async removeAdmin(adminId) {
        try {
            const res = await authFetch(`/api/admin/admins/${adminId}`, { method: 'DELETE' });
            if (!res.ok) throw new Error('Failed to remove admin');
            await this.loadAdmins();
        } catch (error) {
            console.error("Error removing admin:", error);
            throw error;
        }
    }

    async toggleAdminStatus(adminId, active) {
        try {
            const res = await authFetch(`/api/admin/admins/${adminId}/toggle`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ active })
            });
            if (!res.ok) throw new Error('Failed to update admin status');
            await this.loadAdmins();
        } catch (error) {
            console.error("Error toggling admin status:", error);
            throw error;
        }
    }

    async addCategory(name, slug) {
        try {
            const res = await authFetch('/api/admin/categories', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, slug })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to add category');
            await this.loadCategories();
            return data.category;
        } catch (error) {
            console.error("Error adding category:", error);
            throw error;
        }
    }

    async deleteCategory(categoryId) {
        try {
            const res = await authFetch(`/api/admin/categories/${categoryId}`, { method: 'DELETE' });
            if (!res.ok) throw new Error('Failed to delete category');
            await this.loadCategories();
        } catch (error) {
            console.error("Error deleting category:", error);
            throw error;
        }
    }

    async assignOrderToAdmin(orderId, adminEmail) {
        try {
            const res = await authFetch(`/api/admin/orders/${orderId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ assignedTo: adminEmail })
            });
            if (!res.ok) throw new Error('Failed to assign order');
            await this.loadOrders();
        } catch (error) {
            console.error("Error assigning order:", error);
            throw error;
        }
    }

    isSuperAdmin() {
        return currentUser && currentUser.role === 'superadmin';
    }

    isAdmin() {
        return currentUser && (currentUser.role === 'superadmin' || currentUser.role === 'admin');
    }
}

const adminSystem = new AdminSystem();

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
    requestAnimationFrame(() => {
        elements.pages.forEach(page => page.classList.add('hidden'));
        const targetPage = document.getElementById(pageId + '-page');
        if (targetPage) {
            targetPage.classList.remove('hidden');
            syncSingleH1(pageId);
            if (!['cart', 'checkout', 'product-detail', 'order-success', 'login', 'admin', 'search-results', 'appointment', 'contact'].includes(pageId)) {
                lastViewedCategory = pageId;
            }
        }
        window.scrollTo(0, 0);

        if (pageId === 'home') ensureHomeRendered();
        if (document.getElementById(`${pageId}-grid`)) ensureCategoryRendered(pageId);
        if (pageId === 'checkout') renderCheckoutPage();
        if (pageId === 'admin') {
            renderAdminProductsList();
            renderAdminPanel();
        }
        if (pageId === 'appointment') setMinimumAppointmentDate();
        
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

        const weightDisplay = p.weight ? `<span class="product-weight">(${p.weight}g)</span>` : '';
        
        // Oil 3-Size (ml) Variants Handling
        let variantSelectorHtml = '';
        let initialSalePrice = p.salePrice;
        let initialOrigPrice = p.originalPrice;
        let initialSize = '';

        if (p.hasVariants && Array.isArray(p.variants) && p.variants.length > 0) {
            const firstVariant = p.variants[0];
            initialSalePrice = firstVariant.salePrice || (firstVariant.originalPrice * (1 - DISCOUNT_RATE));
            initialOrigPrice = firstVariant.originalPrice;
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
                                data-sale-price="${v.salePrice || (v.originalPrice * (1 - DISCOUNT_RATE))}">
                            ${v.size}
                        </button>
                    `).join('')}
                </div>
            `;
        }

        const discPct = Math.round(Number(p.discountPercent ?? (DISCOUNT_RATE * 100)));
        const badgeHtml = discPct > 0 ? `<div class="discount-badge">${discPct}% OFF</div>` : '';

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
                    <span class="price-original">Rs.${initialOrigPrice.toFixed(2)}</span>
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
        elements.productDetailContentEl.innerHTML = '<p>Product not found.</p>';
        return;
    }
    
    const weightDisplay = product.weight ? `<span class="product-weight">(${product.weight}g)</span>` : '';
    
    // Oil 3-Size Variants for Detail Page
    let variantSelectorHtml = '';
    let initialSalePrice = product.salePrice;
    let initialOrigPrice = product.originalPrice;
    let initialSize = '';

    if (product.hasVariants && Array.isArray(product.variants) && product.variants.length > 0) {
        const firstVariant = product.variants[0];
        initialSalePrice = firstVariant.salePrice || (firstVariant.originalPrice * (1 - DISCOUNT_RATE));
        initialOrigPrice = firstVariant.originalPrice;
        initialSize = firstVariant.size;

        variantSelectorHtml = `
            <div class="product-detail-variants">
                <label>Select Bottle Size:</label>
                <div class="variant-size-selector" data-product-id="${product.id}" style="justify-content: flex-start;">
                    ${product.variants.map((v, i) => `
                        <button type="button" class="size-option-btn ${i === 0 ? 'active' : ''}" 
                                data-product-id="${product.id}"
                                data-size="${v.size}" 
                                data-orig-price="${v.originalPrice}" 
                                data-sale-price="${v.salePrice || (v.originalPrice * (1 - DISCOUNT_RATE))}">
                            ${v.size}
                        </button>
                    `).join('')}
                </div>
            </div>
        `;
    }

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
                     <span class="price-original">Rs.${initialOrigPrice.toFixed(2)}</span>
                </div>
                <p><strong>Availability:</strong> In Stock</p>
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

// Render Admin Panel
async function renderAdminPanel() {
    if (!currentUser || !adminSystem.isAdmin()) {
        showAlert("Please log in as an administrator.");
        router.navigate('/login');
        return;
    }
    
    const isSuperAdmin = adminSystem.isSuperAdmin();
    const adminTabsContainer = document.querySelector('.admin-tabs');
    if (adminTabsContainer) {
        if (isSuperAdmin) {
            adminTabsContainer.innerHTML = `
                <div class="admin-tab active" data-tab="orders" onclick="showAdminContent('orders')">Orders</div>
                <div class="admin-tab" data-tab="appointments" onclick="showAdminContent('appointments')">Appointments</div>
                <div class="admin-tab" data-tab="products" onclick="showAdminContent('products')">Add Product</div>
                <div class="admin-tab" data-tab="manage" onclick="showAdminContent('manage')">Manage Products</div>
                <div class="admin-tab" data-tab="discounts" onclick="showAdminContent('discounts')">Discounts &amp; Sales</div>
                <div class="admin-tab" data-tab="cms" onclick="showAdminContent('cms')">Banners &amp; Store CMS</div>
                <div class="admin-tab" data-tab="admins" onclick="showAdminContent('admins')">Manage Admins</div>
                <div class="admin-tab" data-tab="categories" onclick="showAdminContent('categories')">Manage Categories</div>
                <div class="admin-tab" data-tab="activity" onclick="showAdminContent('activity')">Activity Log</div>
            `;
        } else {
            adminTabsContainer.innerHTML = `
                <div class="admin-tab active" data-tab="orders" onclick="showAdminContent('orders')">Orders</div>
                <div class="admin-tab" data-tab="appointments" onclick="showAdminContent('appointments')">Appointments</div>
                <div class="admin-tab" data-tab="products" onclick="showAdminContent('products')">Add Product</div>
                <div class="admin-tab" data-tab="manage" onclick="showAdminContent('manage')">Manage Products</div>
                <div class="admin-tab" data-tab="discounts" onclick="showAdminContent('discounts')">Discounts &amp; Sales</div>
                <div class="admin-tab" data-tab="cms" onclick="showAdminContent('cms')">Banners &amp; Store CMS</div>
            `;
        }
    }
    
    showAdminContent('orders');
}

window.showAdminContent = function(contentType) {
    document.querySelectorAll('.admin-content').forEach(el => el.classList.add('hidden'));
    const targetContent = document.getElementById(`admin-${contentType}-content`);
    if (targetContent) {
        targetContent.classList.remove('hidden');
    }
    
    document.querySelectorAll('.admin-tab').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.admin-tab').forEach(tab => {
        if (tab.dataset.tab === contentType || tab.getAttribute('onclick')?.includes(contentType)) {
            tab.classList.add('active');
        }
    });

    if (contentType === 'manage') {
        const searchInput = document.getElementById('admin-product-search');
        renderAdminProductsList(searchInput ? searchInput.value : '');
    } else if (contentType === 'discounts') {
        renderDiscountCampaignPanel();
    } else if (contentType === 'cms') {
        renderStoreCmsPanel();
    } else if (contentType === 'admins') {
        renderAdminManagement();
    } else if (contentType === 'categories') {
        renderCategoryManagement();
    } else if (contentType === 'activity') {
        renderActivityLog();
    } else if (contentType === 'orders') {
        adminSystem.loadOrders();
    } else if (contentType === 'appointments') {
        adminSystem.loadAppointments();
    }
};

function renderAdminManagement() {
    let container = document.getElementById('admin-admins-content');
    if (!container) {
        const panel = document.querySelector('.admin-panel');
        container = document.createElement('div');
        container.className = 'admin-content hidden';
        container.id = 'admin-admins-content';
        panel.appendChild(container);
    }

    container.innerHTML = `
        <h3 style="margin-bottom: 20px;">Manage Administrators</h3>
        <div class="admin-section">
            <h4>Add New Administrator</h4>
            <form id="add-admin-form">
                <div class="form-group">
                    <label>Admin Name</label>
                    <input type="text" id="new-admin-name" required>
                </div>
                <div class="form-group">
                    <label>Admin Email</label>
                    <input type="email" id="new-admin-email" required>
                </div>
                <div class="form-group">
                    <label>Password</label>
                    <input type="password" id="new-admin-password" required minlength="6">
                </div>
                <button type="submit" class="btn-primary">Create Admin</button>
            </form>
        </div>
        <div class="admin-section" style="margin-top: 25px;">
            <h4>Current Admins (${adminSystem.admins.length}/4)</h4>
            <div id="admins-list">
                ${adminSystem.admins.length === 0 ? '<p>No sub-admins configured yet.</p>' : ''}
                ${adminSystem.admins.map(a => `
                    <div class="admin-item" style="display:flex; justify-content:space-between; align-items:center; padding:12px; background:#fff; border:1px solid #eee; border-radius:8px; margin-bottom:8px;">
                        <div>
                            <strong>${a.name}</strong> (${a.email})
                            <div style="font-size:12px; color:${a.active ? '#2d6a4f' : '#d90429'};">${a.active ? '● Active' : '○ Deactivated'}</div>
                        </div>
                        <div>
                            <button class="btn-toggle-admin btn-secondary" data-admin-id="${a.id}" data-active="${a.active}">${a.active ? 'Deactivate' : 'Activate'}</button>
                            <button class="btn-delete" data-admin-id="${a.id}" style="margin-left:8px;">Remove</button>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;

    document.getElementById('add-admin-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('new-admin-name').value;
        const email = document.getElementById('new-admin-email').value;
        const password = document.getElementById('new-admin-password').value;

        try {
            await adminSystem.addAdmin(email, name, password);
            showAlert('Admin added successfully!');
            renderAdminManagement();
        } catch (error) {
            showAlert(error.message);
        }
    });
}

function renderCategoryManagement() {
    let container = document.getElementById('admin-categories-content');
    if (!container) {
        const panel = document.querySelector('.admin-panel');
        container = document.createElement('div');
        container.className = 'admin-content hidden';
        container.id = 'admin-categories-content';
        panel.appendChild(container);
    }

    container.innerHTML = `
        <h3 style="margin-bottom: 20px;">Manage Categories</h3>
        <div class="admin-section">
            <h4>Add New Category</h4>
            <form id="add-category-form">
                <div class="form-group">
                    <label>Category Name</label>
                    <input type="text" id="new-category-name" required placeholder="e.g. Organic Seeds">
                </div>
                <div class="form-group">
                    <label>Category Slug (URL)</label>
                    <input type="text" id="new-category-slug" required placeholder="e.g. organic-seeds">
                </div>
                <button type="submit" class="btn-primary">Add Category</button>
            </form>
        </div>
        <div class="admin-section" style="margin-top: 25px;">
            <h4>Active Categories</h4>
            <div id="categories-list">
                ${adminSystem.categories.map(cat => `
                    <div class="category-item" style="display:flex; justify-content:space-between; align-items:center; padding:10px 14px; background:#fff; border:1px solid #eee; border-radius:6px; margin-bottom:8px;">
                        <div><strong>${cat.name}</strong> <span style="color:#888; font-size:13px;">(/category/${cat.slug})</span></div>
                        <button class="btn-delete" data-category-id="${cat.id || cat.slug}">Delete</button>
                    </div>
                `).join('')}
            </div>
        </div>
    `;

    document.getElementById('new-category-name')?.addEventListener('input', (e) => {
        const slugEl = document.getElementById('new-category-slug');
        if (slugEl) slugEl.value = slugify(e.target.value);
    });

    document.getElementById('add-category-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('new-category-name').value;
        const slug = document.getElementById('new-category-slug').value;
        try {
            await adminSystem.addCategory(name, slug);
            showAlert('Category added successfully!');
            renderCategoryManagement();
        } catch (err) {
            showAlert('Failed to add category.');
        }
    });
}

function renderActivityLog() {
    let container = document.getElementById('admin-activity-content');
    if (!container) {
        const panel = document.querySelector('.admin-panel');
        container = document.createElement('div');
        container.className = 'admin-content hidden';
        container.id = 'admin-activity-content';
        panel.appendChild(container);
    }

    container.innerHTML = `
        <h3 style="margin-bottom: 20px;">System Activity Audit Log</h3>
        <div class="activity-log" style="max-height: 500px; overflow-y: auto;">
            ${adminSystem.activityLog.length === 0 ? '<p>No activities recorded yet.</p>' : ''}
            ${adminSystem.activityLog.map(item => `
                <div class="activity-item" style="padding:10px; border-bottom:1px solid #eee;">
                    <strong>${item.action.replace(/_/g, ' ')}</strong> - <span>${item.details}</span>
                    <div style="font-size:12px; color:#888;">By: ${item.performedBy} | ${new Date(item.date).toLocaleString()}</div>
                </div>
            `).join('')}
        </div>
    `;
}

function renderOrders(orders) {
    const listEl = document.getElementById('orders-list');
    if (!listEl) return;

    if (!adminSystem.isAdmin()) {
        listEl.innerHTML = `
            <div style="padding: 24px; background: #fff8e1; border: 1.5px solid #ffe082; border-radius: 10px; text-align: center; margin: 20px 0;">
                <h4 style="color: #b45309; margin-bottom: 8px;">Administrator Session Required</h4>
                <p style="color: #666; margin-bottom: 16px;">Please log in with your administrator account to view previous customer orders.</p>
                <button onclick="showPage('login')" class="btn-primary" style="display: inline-block; width: auto; padding: 10px 24px; border-radius: 6px; cursor: pointer;">Log In to Admin Panel</button>
            </div>
        `;
        return;
    }

    if (!orders || orders.length === 0) {
        listEl.innerHTML = '<p style="padding: 20px 0; color: #888;">No orders received yet.</p>';
        return;
    }

    const fragment = createDocumentFragment();
    orders.forEach(order => {
        const orderCard = document.createElement('div');
        orderCard.className = 'order-record';
        orderCard.style.padding = '16px';
        orderCard.style.background = '#fff';
        orderCard.style.border = '1px solid #e0e0e0';
        orderCard.style.borderRadius = '8px';
        orderCard.style.marginBottom = '15px';

        const statusClass = order.status || 'pending';
        const itemsList = (order.items || []).map(i => {
            const unitPrice = i.salePrice || i.price || 0;
            const itemQty = i.quantity || 1;
            return `<li>${i.name} x ${itemQty} (Rs.${(unitPrice * itemQty).toFixed(2)})</li>`;
        }).join('');

        orderCard.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <h4>Order #${order.id}</h4>
                <span class="appointment-status ${statusClass}" style="text-transform:uppercase; font-size:12px; padding:4px 8px; border-radius:4px; font-weight:bold;">${order.status}</span>
            </div>
            <p><strong>Customer:</strong> ${order.customer?.name || 'N/A'} | <strong>Phone:</strong> ${order.customer?.phone || 'N/A'}</p>
            <p><strong>Address:</strong> ${order.customer?.address || 'N/A'}</p>
            <p><strong>Payment Method:</strong> ${order.paymentMethod || 'Cash on Delivery'}</p>
            <p><strong>Items:</strong></p>
            <ul style="margin-left: 20px; margin-bottom: 10px;">${itemsList || '<li>No items detail available</li>'}</ul>
            <p><strong>Total:</strong> Rs.${order.total ? order.total.toFixed(2) : '0.00'}</p>
            <p style="font-size:12px; color:#888;">Placed on: ${new Date(order.date).toLocaleString()}</p>
            ${order.status !== 'fulfilled' ? `
                <button class="btn-primary btn-fulfillment" data-order-id="${order.id}" style="width:auto; padding:8px 16px; margin-top:8px;">Mark as Fulfilled</button>
            ` : '<span style="color:#2d6a4f; font-weight:bold;">Order Completed</span>'}
        `;
        fragment.appendChild(orderCard);
    });

    listEl.innerHTML = '';
    listEl.appendChild(fragment);
}

function renderAppointments(appointments) {
    const listEl = document.getElementById('appointments-list');
    if (!listEl) return;

    if (!adminSystem.isAdmin()) {
        listEl.innerHTML = `
            <div style="padding: 24px; background: #fff8e1; border: 1.5px solid #ffe082; border-radius: 10px; text-align: center; margin: 20px 0;">
                <h4 style="color: #b45309; margin-bottom: 8px;">Administrator Session Required</h4>
                <p style="color: #666; margin-bottom: 16px;">Please log in with your administrator account to view consultation bookings.</p>
                <button onclick="showPage('login')" class="btn-primary" style="display: inline-block; width: auto; padding: 10px 24px; border-radius: 6px; cursor: pointer;">Log In to Admin Panel</button>
            </div>
        `;
        return;
    }

    if (!appointments || appointments.length === 0) {
        listEl.innerHTML = '<p style="padding: 20px 0; color: #888;">No appointments booked yet.</p>';
        return;
    }

    const fragment = createDocumentFragment();
    appointments.forEach(apt => {
        const aptCard = document.createElement('div');
        aptCard.className = 'appointment-record';
        aptCard.style.padding = '16px';
        aptCard.style.background = '#fff';
        aptCard.style.border = '1px solid #e0e0e0';
        aptCard.style.borderRadius = '8px';
        aptCard.style.marginBottom = '15px';

        const status = apt.status || 'pending';

        aptCard.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <h4>Appointment: ${apt.name}</h4>
                <span class="appointment-status ${status}" style="text-transform:uppercase; font-size:12px; padding:4px 8px; border-radius:4px; font-weight:bold;">${status}</span>
            </div>
            <p><strong>Date & Time:</strong> ${apt.date} at ${apt.time}</p>
            <p><strong>Phone:</strong> ${apt.phone} | <strong>Email:</strong> ${apt.email || 'N/A'}</p>
            ${apt.concern ? `<p><strong>Health Concern:</strong> ${apt.concern}</p>` : ''}
            <p style="font-size:12px; color:#888;">Booked on: ${new Date(apt.createdAt).toLocaleString()}</p>
            ${status !== 'completed' ? `
                <button class="btn-primary btn-fulfillment" data-appointment-id="${apt.id}" data-current-status="${status}" style="width:auto; padding:8px 16px; margin-top:8px;">
                    ${status === 'pending' ? 'Confirm Appointment' : 'Mark as Completed'}
                </button>
            ` : '<span style="color:#2d6a4f; font-weight:bold;">Consultation Completed</span>'}
        `;
        fragment.appendChild(aptCard);
    });

    listEl.innerHTML = '';
    listEl.appendChild(fragment);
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

function renderAdminProductsList(searchQuery) {
    const adminProductsListEl = document.getElementById('admin-products-list');
    if (!adminProductsListEl) return;

    const searchInput = document.getElementById('admin-product-search');
    const query = (typeof searchQuery === 'string' ? searchQuery : (searchInput?.value || '')).trim().toLowerCase();

    const countEl = document.getElementById('admin-products-count');
    const clearBtn = document.getElementById('admin-product-search-clear');
    if (clearBtn && searchInput) {
        clearBtn.style.display = searchInput.value ? 'block' : 'none';
    }

    if (allProducts.length === 0) {
        adminProductsListEl.innerHTML = '<p style="padding: 20px; text-align: center; color: #888;">No products found.</p>';
        if (countEl) countEl.textContent = '0';
        return;
    }

    let productsToRender = allProducts.slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    if (query) {
        productsToRender = productsToRender.filter(p => {
            const name = (p.name || '').toLowerCase();
            const cat = (p.category || '').toLowerCase();
            const id = (p.id || '').toLowerCase();
            const desc = (p.description || '').toLowerCase();
            return name.includes(query) || cat.includes(query) || id.includes(query) || desc.includes(query);
        });
    }

    if (countEl) {
        countEl.textContent = query ? `${productsToRender.length} of ${allProducts.length}` : `${allProducts.length}`;
    }

    if (productsToRender.length === 0) {
        adminProductsListEl.innerHTML = `<div style="padding: 30px; text-align: center; color: #888; background: #fafafa; border-radius: 8px; border: 1px dashed #ccc; margin-top: 10px;">
            <p style="font-size: 16px; margin-bottom: 8px;">No products match "<strong>${escapeHtml(query)}</strong>"</p>
            <button type="button" onclick="clearAdminProductSearch()" style="padding: 6px 14px; background: #7BC142; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-size: 13px;">Clear Search</button>
        </div>`;
        return;
    }

    const fragment = createDocumentFragment();
    productsToRender.forEach(product => {
        const productItem = document.createElement('div');
        productItem.className = 'admin-product-item';
        
        let variantsInfo = '';
        if (product.hasVariants && Array.isArray(product.variants) && product.variants.length > 0) {
            variantsInfo = ` | Sizes: ${product.variants.map(v => `${v.size}: Rs.${v.originalPrice}`).join(', ')}`;
        }

        const cleanImg = product.image ? (product.image.startsWith('http') || product.image.startsWith('/') ? product.image : `/images/${product.image}`) : '/images/placeholder.webp';

        productItem.innerHTML = `
            <div class="admin-product-info">
                <img src="${cleanImg}" alt="${escapeHtml(product.name)}" class="admin-product-thumbnail" onerror="this.onerror=null;this.src='/banners/logo.png';">
                <div>
                    <h4>${escapeHtml(product.name)}</h4>
                    <p>Base Price: Rs.${(product.originalPrice || product.price || 0).toFixed(2)} | Category: ${escapeHtml(product.category)}${variantsInfo}</p>
                    <p style="font-size:12px; color:#888;">ID: ${escapeHtml(product.id)}</p>
                </div>
            </div>
            <div class="admin-product-actions">
                <button class="btn-edit" data-product-id="${product.id}">Edit</button>
                <button class="btn-delete" data-product-id="${product.id}">Delete</button>
            </div>
        `;
        fragment.appendChild(productItem);
    });
    
    adminProductsListEl.innerHTML = '';
    adminProductsListEl.appendChild(fragment);
}

window.clearAdminProductSearch = function() {
    const input = document.getElementById('admin-product-search');
    if (input) {
        input.value = '';
    }
    const clearBtn = document.getElementById('admin-product-search-clear');
    if (clearBtn) clearBtn.style.display = 'none';
    renderAdminProductsList('');
};

document.addEventListener('input', function(e) {
    if (e.target && e.target.id === 'admin-product-search') {
        renderAdminProductsList(e.target.value);
    }
});

// Edit Modal
function openEditModal(product) {
    document.getElementById('edit-product-id').value = product.id;
    document.getElementById('edit-product-name').value = product.name;
    document.getElementById('edit-product-price').value = product.originalPrice;
    document.getElementById('edit-product-weight').value = product.weight || '';
    document.getElementById('edit-product-category').value = product.category;
    document.getElementById('edit-product-description').value = product.description;
    
    const filename = product.image ? product.image.split('/').pop() : '';
    document.getElementById('edit-product-image-filename').value = filename;

    // Populate image preview in Edit Modal
    const editImgPreview = document.getElementById('edit-product-image-preview-img');
    const editTextPreview = document.getElementById('edit-product-image-preview-text');
    if (editImgPreview && product.image) {
        editImgPreview.src = product.image.startsWith('http') || product.image.startsWith('/') ? product.image : `/${product.image}`;
        editImgPreview.style.display = 'block';
        if (editTextPreview) editTextPreview.style.display = 'none';
    } else if (editTextPreview) {
        editTextPreview.style.display = 'block';
        if (editImgPreview) editImgPreview.style.display = 'none';
    }

    // Oil 3-Size Variants handling in Edit Modal
    if (elements.editOilVariantsSection) {
        if (product.category === 'cold-pressed-oil' || product.category === 'essential-oils') {
            elements.editOilVariantsSection.classList.remove('hidden');
            const v = product.variants || [];
            document.getElementById('edit-variant-size-1').value = v[0]?.size || '30ml';
            document.getElementById('edit-variant-price-1').value = v[0]?.originalPrice || Math.round(product.originalPrice * 0.65);
            document.getElementById('edit-variant-size-2').value = v[1]?.size || '60ml';
            document.getElementById('edit-variant-price-2').value = v[1]?.originalPrice || product.originalPrice;
            document.getElementById('edit-variant-size-3').value = v[2]?.size || '120ml';
            document.getElementById('edit-variant-price-3').value = v[2]?.originalPrice || Math.round(product.originalPrice * 1.85);
        } else {
            elements.editOilVariantsSection.classList.add('hidden');
        }
    }

    elements.editProductModalEl.classList.remove('hidden');
}

// Toggle Oil Variants input in Add Product form based on category
if (elements.productCategorySelect) {
    elements.productCategorySelect.addEventListener('change', (e) => {
        const cat = e.target.value;
        if (cat === 'cold-pressed-oil' || cat === 'essential-oils') {
            elements.oilVariantsSection?.classList.remove('hidden');
        } else {
            elements.oilVariantsSection?.classList.add('hidden');
        }
    });
}

if (elements.editProductCategorySelect) {
    elements.editProductCategorySelect.addEventListener('change', (e) => {
        const cat = e.target.value;
        if (cat === 'cold-pressed-oil' || cat === 'essential-oils') {
            elements.editOilVariantsSection?.classList.remove('hidden');
        } else {
            elements.editOilVariantsSection?.classList.add('hidden');
        }
    });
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

function ensureHomeRendered(force = false) {
    if (!allProducts.length) return;
    if (force || homeRenderedCount === 0) {
        const batch = allProducts.slice(0, homeVisibleCount);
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
        welcomeMessage = `<span>Welcome, ${currentUser.name}</span>`;
        if (adminSystem.isAdmin()) {
            welcomeMessage += ` <a href="/admin" data-route="/admin" rel="nofollow">Admin Panel</a>`;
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
        await fetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {}
    currentUser = null;
    localStorage.removeItem('currentUser');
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
}

function renderCartPage() {
    if (!elements.cartViewContainerEl) return;
    
    if (cart.length === 0) {
        elements.cartViewContainerEl.innerHTML = '<p class="cart-empty-message" style="text-align:center; padding:40px 0; color:#888;">Your cart is currently empty.</p>';
        return;
    }
    
    const total = cart.reduce((sum, item) => sum + (item.salePrice * item.quantity), 0);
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
                <p><span>Shipping</span> <span>${total >= 2000 ? 'Free' : 'Rs.200'}</span></p>
                <hr>
                <p class="total"><span>Total</span> <span>Rs.${(total + (total < 2000 ? 200 : 0)).toFixed(2)}</span></p>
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
    // 0. Admin Tab switching
    const adminTab = e.target.closest('.admin-tab');
    if (adminTab) {
        const onclickAttr = adminTab.getAttribute('onclick');
        const match = onclickAttr ? onclickAttr.match(/showAdminContent\('([^']+)'\)/) : null;
        const targetType = match ? match[1] : adminTab.dataset.tab;
        if (targetType) {
            showAdminContent(targetType);
        }
        return;
    }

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
                if (origPriceEl) origPriceEl.textContent = `Rs.${origPrice.toFixed(2)}`;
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
        }
        return;
    }
    
    // 4. Remove from cart
    if (e.target.classList.contains('remove-from-cart-btn')) {
        removeFromCart(e.target.dataset.productId);
        return;
    }
    
    // 5. Admin delete actions
    if (e.target.classList.contains('btn-delete')) {
        if (e.target.dataset.productId) {
            const prodId = e.target.dataset.productId;
            showConfirm('Are you sure you want to delete this product?', async () => {
                try {
                    const res = await authFetch(`/api/admin/products/${prodId}`, { method: 'DELETE' });
                    if (res.ok) {
                        showAlert('Product deleted successfully!');
                        await initializeStore(true);
                        showAdminContent('manage');
                    } else {
                        showAlert('Failed to delete product.');
                    }
                } catch (err) {
                    showAlert('Failed to delete product.');
                }
            });
        } else if (e.target.dataset.adminId) {
            showConfirm('Are you sure you want to remove this admin?', async () => {
                try {
                    await adminSystem.removeAdmin(e.target.dataset.adminId);
                    showAlert('Admin removed successfully!');
                    renderAdminManagement();
                } catch (error) {
                    showAlert('Failed to remove admin');
                }
            });
        } else if (e.target.dataset.categoryId) {
            showConfirm('Are you sure you want to delete this category?', async () => {
                try {
                    await adminSystem.deleteCategory(e.target.dataset.categoryId);
                    showAlert('Category deleted successfully!');
                    renderCategoryManagement();
                    await initializeStore(true);
                } catch (error) {
                    showAlert('Failed to delete category');
                }
            });
        }
        return;
    }

    // 6. Admin edit product
    if (e.target.classList.contains('btn-edit')) {
        const product = allProducts.find(p => p.id === e.target.dataset.productId);
        if (product) openEditModal(product);
        return;
    }

    // 7. Toggle admin status
    if (e.target.classList.contains('btn-toggle-admin')) {
        const adminId = e.target.dataset.adminId;
        const currentActive = e.target.dataset.active === 'true';
        try {
            await adminSystem.toggleAdminStatus(adminId, !currentActive);
            showAlert(`Admin ${!currentActive ? 'activated' : 'deactivated'} successfully!`);
            renderAdminManagement();
        } catch (error) {
            showAlert('Failed to update admin status');
        }
        return;
    }

    // 8. Custom Formula remove herb
    if (e.target.classList.contains('remove-herb-btn')) {
        removeHerbFromFormula(parseInt(e.target.dataset.index));
        return;
    }
    
    // 9. Fulfillment button (Orders & Appointments)
    if (e.target.classList.contains('btn-fulfillment') && !e.target.disabled) {
        if (e.target.dataset.orderId) {
            const orderId = e.target.dataset.orderId;
            try {
                const res = await authFetch(`/api/admin/orders/${orderId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: 'fulfilled' })
                });
                if (res.ok) {
                    showAlert(`Order #${orderId} marked as fulfilled.`);
                    await adminSystem.loadOrders();
                } else {
                    showAlert("Failed to update order status.");
                }
            } catch (error) {
                showAlert("Failed to update order status.");
            }
        } else if (e.target.dataset.appointmentId) {
            const appointmentId = e.target.dataset.appointmentId;
            const currentStatus = e.target.dataset.currentStatus;
            let newStatus = (currentStatus === 'pending') ? 'confirmed' : 'completed';
            
            try {
                const res = await authFetch(`/api/admin/appointments/${appointmentId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: newStatus })
                });
                if (res.ok) {
                    showAlert(`Appointment #${appointmentId} marked as ${newStatus}.`);
                    await adminSystem.loadAppointments();
                } else {
                    showAlert("Failed to update appointment status.");
                }
            } catch (error) {
                showAlert("Failed to update appointment status.");
            }
        }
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

        if (res.ok) {
            cart = [];
            saveCart();
            updateCartDisplay();
            elements.checkoutFormEl.reset();
            router.navigate('/order-success');
        } else {
            showAlert('There was a problem placing your order. Please try again.');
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

// --- DIRECT IMAGE UPLOAD & WEBP CONVERTER ---
async function processAndUploadImage(fileInputEl, filenameInputEl, previewImgEl, previewTextEl) {
    const file = fileInputEl?.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
        showAlert('Please select a valid image file (PNG, JPG, or WEBP).');
        return;
    }

    try {
        if (previewTextEl) {
            previewTextEl.textContent = 'Optimizing...';
            previewTextEl.style.display = 'block';
        }

        // 1. Read file as Data URL
        const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = e => resolve(e.target.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });

        // 2. Load into offscreen Image
        const img = new Image();
        await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
            img.src = dataUrl;
        });

        // 3. Canvas WebP Conversion & Resizing (Max 1200px)
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const maxDim = 1200;

        if (width > maxDim || height > maxDim) {
            if (width > height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
            } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
            }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        // Convert directly to WebP (Quality 0.85)
        const webpBase64 = canvas.toDataURL('image/webp', 0.85);

        // Immediate visual preview
        if (previewImgEl) {
            previewImgEl.src = webpBase64;
            previewImgEl.style.display = 'block';
        }
        if (previewTextEl) {
            previewTextEl.style.display = 'none';
        }

        // 4. Send WebP payload to backend
        const cleanName = file.name.replace(/\.[^.]+$/, '');
        const res = await authFetch('/api/admin/upload-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                imageBase64: webpBase64,
                filename: cleanName
            })
        });

        const data = await res.json();
        if (res.ok && data.success) {
            if (filenameInputEl) {
                filenameInputEl.value = data.filename;
            }
            showAlert('Image converted to WebP and uploaded successfully!');
        } else {
            showAlert(data.error || 'Failed to upload image to server.');
        }
    } catch (err) {
        console.error('Image upload failed:', err);
        showAlert('Failed to process image. Please try again.');
        if (previewTextEl) previewTextEl.textContent = 'Error';
    }
}

// Attach image upload listeners
document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'product-image-file') {
        processAndUploadImage(
            e.target,
            document.getElementById('product-image-filename'),
            document.getElementById('product-image-preview-img'),
            document.getElementById('product-image-preview-text')
        );
    } else if (e.target && e.target.id === 'edit-product-image-file') {
        processAndUploadImage(
            e.target,
            document.getElementById('edit-product-image-filename'),
            document.getElementById('edit-product-image-preview-img'),
            document.getElementById('edit-product-image-preview-text')
        );
    }
});

// Add Product Form Submission
elements.addProductFormEl?.addEventListener('submit', async function (e) {
    e.preventDefault();
    const name = document.getElementById('product-name').value;
    const price = parseFloat(document.getElementById('product-price').value) || 0;
    const weight = parseInt(document.getElementById('product-weight').value) || 0;
    const category = document.getElementById('product-category').value;
    const imageFilename = document.getElementById('product-image-filename').value;
    const description = document.getElementById('product-description').value;

    let image = (imageFilename || '').trim();
    if (image) {
        if (!image.startsWith('http://') && !image.startsWith('https://') && !image.startsWith('/banners/') && !image.startsWith('/uploads/')) {
            const cleanName = image.replace(/^(\/?images\/)+/i, '').replace(/^\/+/, '');
            image = `/images/${cleanName}`;
        }
    } else {
        image = '/images/placeholder.webp';
    }

    // Read Oil Variants if applicable
    let variants = [];
    if (category === 'cold-pressed-oil' || category === 'essential-oils') {
        const s1 = document.getElementById('variant-size-1')?.value || '30ml';
        const p1 = parseFloat(document.getElementById('variant-price-1')?.value) || Math.round(price * 0.65);
        const s2 = document.getElementById('variant-size-2')?.value || '60ml';
        const p2 = parseFloat(document.getElementById('variant-price-2')?.value) || price;
        const s3 = document.getElementById('variant-size-3')?.value || '120ml';
        const p3 = parseFloat(document.getElementById('variant-price-3')?.value) || Math.round(price * 1.85);

        variants = [
            { size: s1, unit: 'ml', price: p1, originalPrice: p1 },
            { size: s2, unit: 'ml', price: p2, originalPrice: p2 },
            { size: s3, unit: 'ml', price: p3, originalPrice: p3 }
        ];
    }

    const newProductData = {
        name,
        price,
        weight,
        category,
        image,
        description,
        variants
    };

    try {
        const res = await authFetch('/api/admin/products', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newProductData)
        });
        if (res.ok) {
            showAlert('Product added successfully!');
            elements.addProductFormEl.reset();
            const addImgPreview = document.getElementById('product-image-preview-img');
            const addTextPreview = document.getElementById('product-image-preview-text');
            if (addImgPreview) { addImgPreview.src = ''; addImgPreview.style.display = 'none'; }
            if (addTextPreview) { addTextPreview.style.display = 'block'; addTextPreview.textContent = 'No Image'; }
            await initializeStore(true);
            showAdminContent('manage');
        } else {
            showAlert('Failed to add product.');
        }
    } catch (err) {
        showAlert('Failed to add product.');
    }
});

// Edit Product Form Submission
elements.editProductFormEl?.addEventListener('submit', async function (e) {
    e.preventDefault();
    const id = document.getElementById('edit-product-id').value;
    const name = document.getElementById('edit-product-name').value;
    const price = parseFloat(document.getElementById('edit-product-price').value) || 0;
    const weight = parseInt(document.getElementById('edit-product-weight').value) || 0;
    const category = document.getElementById('edit-product-category').value;
    const imageFilename = document.getElementById('edit-product-image-filename').value;
    const description = document.getElementById('edit-product-description').value;

    let image = (imageFilename || '').trim();
    if (image) {
        if (!image.startsWith('http://') && !image.startsWith('https://') && !image.startsWith('/banners/') && !image.startsWith('/uploads/')) {
            const cleanName = image.replace(/^(\/?images\/)+/i, '').replace(/^\/+/, '');
            image = `/images/${cleanName}`;
        }
    } else {
        image = '/images/placeholder.webp';
    }

    let variants = [];
    if (category === 'cold-pressed-oil' || category === 'essential-oils') {
        const s1 = document.getElementById('edit-variant-size-1')?.value || '30ml';
        const p1 = parseFloat(document.getElementById('edit-variant-price-1')?.value) || Math.round(price * 0.65);
        const s2 = document.getElementById('edit-variant-size-2')?.value || '60ml';
        const p2 = parseFloat(document.getElementById('edit-variant-price-2')?.value) || price;
        const s3 = document.getElementById('edit-variant-size-3')?.value || '120ml';
        const p3 = parseFloat(document.getElementById('edit-variant-price-3')?.value) || Math.round(price * 1.85);

        variants = [
            { size: s1, unit: 'ml', price: p1, originalPrice: p1 },
            { size: s2, unit: 'ml', price: p2, originalPrice: p2 },
            { size: s3, unit: 'ml', price: p3, originalPrice: p3 }
        ];
    }

    const updatedData = {
        name,
        price,
        weight,
        category,
        image,
        description,
        variants
    };

    try {
        const res = await authFetch(`/api/admin/products/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedData)
        });
        if (res.ok) {
            showAlert('Product updated successfully!');
            elements.editProductModalEl.classList.add('hidden');
            await initializeStore(true);
            showAdminContent('manage');
        } else {
            showAlert('Failed to update product.');
        }
    } catch (err) {
        showAlert('Failed to update product.');
    }
});

// Bulk Upload CSV
elements.bulkAddFormEl?.addEventListener('submit', function (e) {
    e.preventDefault();
    const file = elements.csvFileInputEl.files[0];
    if (!file) {
        showAlert('Please select a CSV file.');
        return;
    }

    const reader = new FileReader();
    reader.onload = async function(event) {
        const csvText = event.target.result;
        const lines = csvText.trim().split(/\r?\n/);
        
        if (lines.length < 2) {
            elements.bulkUploadStatusEl.textContent = "CSV file is empty or has no data rows.";
            elements.bulkUploadStatusEl.style.color = 'red';
            return;
        }

        const headers = lines[0].split(',').map(h => h.trim());
        const products = [];
        
        for (let i = 1; i < lines.length; i++) {
            const values = lines[i].split(',');
            if (values.length !== headers.length) continue;
            
            const p = {};
            for (let j = 0; j < headers.length; j++) {
                p[headers[j]] = values[j].trim();
            }

            const category = p.category;
            const price = parseFloat(p.price) || 0;
            let variants = [];

            if (category === 'cold-pressed-oil' || category === 'essential-oils') {
                variants = [
                    { size: '30ml', unit: 'ml', price: Math.round(price * 0.65), originalPrice: Math.round(price * 0.65) },
                    { size: '60ml', unit: 'ml', price: price, originalPrice: price },
                    { size: '120ml', unit: 'ml', price: Math.round(price * 1.85), originalPrice: Math.round(price * 1.85) }
                ];
            }

            products.push({
                name: p.name,
                price: price,
                weight: parseInt(p.weight) || 0,
                category: category,
                description: p.description || '',
                image: `/images/${p.image_filename}`,
                variants
            });
        }

        try {
            const res = await authFetch('/api/admin/products/bulk', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ products })
            });
            const data = await res.json();
            if (res.ok) {
                elements.bulkUploadStatusEl.textContent = `${data.count} products added successfully!`;
                elements.bulkUploadStatusEl.style.color = 'green';
                elements.bulkAddFormEl.reset();
                await initializeStore(true);
            } else {
                elements.bulkUploadStatusEl.textContent = "Failed to add products from CSV.";
                elements.bulkUploadStatusEl.style.color = 'red';
            }
        } catch (err) {
            elements.bulkUploadStatusEl.textContent = "An error occurred during bulk upload.";
            elements.bulkUploadStatusEl.style.color = 'red';
        }
    };
    reader.readAsText(file);
});

// Secure Login Form
elements.loginFormEl?.addEventListener('submit', async function (e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    try {
        const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (res.ok && data.success) {
            currentUser = data.user;
            localStorage.setItem('currentUser', JSON.stringify(currentUser));
            if (data.token) localStorage.setItem('admin_token', data.token);
            updateAuthControls();
            showAlert(`Welcome, ${currentUser.name}!`);
            if (currentUser.role === 'admin' || currentUser.role === 'superadmin') {
                router.navigate('/admin');
                await adminSystem.loadOrders();
                await adminSystem.loadAppointments();
                setTimeout(() => showAdminContent('orders'), 100);
            } else {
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

// --- STORE CMS & CAMPAIGN DISCOUNTS STATE ---
let storeSettings = null;
let cmsEditableSlides = [];

async function convertFileToWebpAndUpload(file, folder = 'banners') {
    const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = e => resolve(e.target.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
    const img = new Image();
    await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = dataUrl;
    });
    const canvas = document.createElement('canvas');
    let width = img.width;
    let height = img.height;
    const maxDim = 1600;
    if (width > maxDim || height > maxDim) {
        if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
        } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
        }
    }
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(img, 0, 0, width, height);
    const webpBase64 = canvas.toDataURL('image/webp', 0.85);
    const cleanName = file.name.replace(/\.[^.]+$/, '');
    const res = await authFetch('/api/admin/upload-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: webpBase64, filename: cleanName, folder })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Upload failed');
    return data.url;
}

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

function updateDiscountPreviewCalculator() {
    const base = parseFloat(document.getElementById('campaign-preview-base')?.value) || 0;
    const markup = parseFloat(document.getElementById('campaign-markup')?.value) || 0;
    const discount = parseFloat(document.getElementById('campaign-discount')?.value) || 0;
    const out = document.getElementById('campaign-preview-result');
    if (!out) return;

    const shownOrig = Math.round(base * (1 + markup / 100) * 100) / 100;
    const finalSale = Math.round(shownOrig * (1 - discount / 100) * 100) / 100;
    out.innerHTML = `Real Base Price: <strong>Rs.${base.toFixed(2)}</strong> &rarr; Displayed Original (Strikethrough): <del>Rs.${shownOrig.toFixed(2)}</del> (+${markup}%) &rarr; Final Sale Price: <strong style="color:#1b6b1f; font-size:16px;">Rs.${finalSale.toFixed(2)}</strong> <span style="background:#7BC142;color:#fff;padding:2px 8px;border-radius:10px;font-size:12px;">${discount}% OFF</span>`;
}

function renderDiscountCampaignPanel() {
    const camp = storeSettings?.discountCampaign || { active: false, name: 'Standard Store Discount', scope: 'all', markupPercent: 0, discountPercent: 7 };
    const statusEl = document.getElementById('discount-campaign-status');
    if (statusEl) {
        if (camp.active) {
            statusEl.innerHTML = `<strong>Active Campaign:</strong> ${escapeHtml(camp.name)} | Scope: <strong>${escapeHtml(camp.scope === 'category' ? camp.targetCategory : 'All Products')}</strong> | Increment: <strong>+${camp.markupPercent}%</strong> | Discount: <strong>${camp.discountPercent}% OFF</strong>`;
            statusEl.style.background = '#f0fdf4';
            statusEl.style.borderColor = '#7BC142';
        } else {
            statusEl.innerHTML = `<strong>Current Mode:</strong> Standard Store Pricing (0% Increment, Default 7% OFF across products).`;
            statusEl.style.background = '#f9fafb';
            statusEl.style.borderColor = '#e5e7eb';
        }
    }

    const nameEl = document.getElementById('campaign-name');
    const scopeEl = document.getElementById('campaign-scope');
    const catGroupEl = document.getElementById('campaign-category-group');
    const catEl = document.getElementById('campaign-category');
    const markupEl = document.getElementById('campaign-markup');
    const discountEl = document.getElementById('campaign-discount');

    if (nameEl) nameEl.value = camp.active ? camp.name : '12.12 Sale';
    if (scopeEl) scopeEl.value = camp.scope || 'all';
    if (catEl && camp.targetCategory) catEl.value = camp.targetCategory;
    if (catGroupEl) catGroupEl.classList.toggle('hidden', (scopeEl?.value || 'all') !== 'category');
    if (markupEl) markupEl.value = camp.active ? camp.markupPercent : 10;
    if (discountEl) discountEl.value = camp.active ? camp.discountPercent : 20;

    updateDiscountPreviewCalculator();
}

function renderHeroSlidesEditorList() {
    const listEl = document.getElementById('cms-hero-slides-list');
    if (!listEl) return;
    if (!Array.isArray(cmsEditableSlides) || cmsEditableSlides.length === 0) {
        listEl.innerHTML = '<p style="color:#888;">No slides added. Click "+ Add New Slide" to add a banner.</p>';
        return;
    }

    listEl.innerHTML = cmsEditableSlides.map((s, idx) => `
        <div class="cms-slide-editor-card" data-slide-idx="${idx}" style="border:1px solid #e0e0e0; border-radius:8px; padding:14px; margin-bottom:14px; background:#fafafa;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                <strong>Slide #${idx + 1}</strong>
                <button type="button" class="btn-delete cms-remove-slide-btn" data-slide-idx="${idx}" style="border:none; padding:6px 12px;">Remove</button>
            </div>
            <div class="admin-product-form">
                <div class="form-group">
                    <label>Desktop Banner Image (.webp)</label>
                    <input type="file" accept="image/*" class="cms-slide-desktop-file" data-slide-idx="${idx}" style="margin-bottom:6px;" />
                    <input type="text" class="cms-slide-desktop-url" data-slide-idx="${idx}" value="${escapeHtml(s.desktopImage || '')}" placeholder="/banners/Banner1.webp" />
                </div>
                <div class="form-group">
                    <label>Mobile Banner Image (.webp)</label>
                    <input type="file" accept="image/*" class="cms-slide-mobile-file" data-slide-idx="${idx}" style="margin-bottom:6px;" />
                    <input type="text" class="cms-slide-mobile-url" data-slide-idx="${idx}" value="${escapeHtml(s.mobileImage || '')}" placeholder="/banners/MBanner1.webp" />
                </div>
                <div class="form-group">
                    <label>Button Text</label>
                    <input type="text" class="cms-slide-cta-text" data-slide-idx="${idx}" value="${escapeHtml(s.ctaText || '')}" placeholder="Shop Now" />
                </div>
                <div class="form-group">
                    <label>Target Page URL</label>
                    <input type="text" class="cms-slide-cta-url" data-slide-idx="${idx}" value="${escapeHtml(s.ctaUrl || '/')}" placeholder="/herbs or /honey" />
                </div>
            </div>
        </div>`).join('');
}

function renderStoreCmsPanel() {
    const s = storeSettings || {};
    const bar = s.announcementBar || {};
    const sc = s.storeConfig || {};

    const enabledEl = document.getElementById('cms-bar-enabled');
    const textEl = document.getElementById('cms-bar-text');
    const bgEl = document.getElementById('cms-bar-bg');
    const colorEl = document.getElementById('cms-bar-color');
    const bgImgEl = document.getElementById('cms-bar-bg-image');

    if (enabledEl) enabledEl.checked = bar.enabled !== false;
    if (textEl) textEl.value = bar.text || 'Free Shipping For Orders Above Rs.2000';
    if (bgEl) bgEl.value = bar.backgroundColor || '#1f7a24';
    if (colorEl) colorEl.value = bar.textColor || '#ffffff';
    if (bgImgEl) bgImgEl.value = bar.backgroundImage || '';

    cmsEditableSlides = JSON.parse(JSON.stringify(s.heroSlides || []));
    renderHeroSlidesEditorList();

    const mapFields = {
        'cms-store-name': sc.storeName || 'Mubarak Pansar',
        'cms-store-phone': sc.phone || '+92-345-2233930',
        'cms-store-address': sc.address || 'Gulshan-e-Iqbal Block 13C, Shop #1, Behind Al-Mustafa Hospital, Karachi 75300, Pakistan',
        'cms-store-hours': sc.storeHours || 'Mon–Sat, 12:00 PM – 9:00 PM',
        'cms-consultation-hours': sc.consultationHours || 'Mon–Sat: 6 PM - 9 PM',
        'cms-hakeem-name': sc.hakeemName || 'Hakeem Syed Asim Ali',
        'cms-hakeem-title': sc.hakeemTitle || 'Lecturer, Faculty of Eastern Medicine',
        'cms-tooltip-text': sc.appointmentTooltipText || 'Book a herbal consultation appointment with Hakeem Syed Asim Ali.',
        'cms-shipping-note': sc.shippingNote || 'You will pay in cash when your order is delivered. Free shipping applies on orders above Rs. 2,000.'
    };
    for (const [id, val] of Object.entries(mapFields)) {
        const el = document.getElementById(id);
        if (el) el.value = val;
    }
}

// Event wiring for Discount Campaign & CMS forms
document.addEventListener('change', async function (e) {
    if (e.target.id === 'campaign-scope') {
        document.getElementById('campaign-category-group')?.classList.toggle('hidden', e.target.value !== 'category');
    } else if (e.target.id === 'cms-bar-bg-file' && e.target.files?.[0]) {
        try {
            showAlert('Optimizing & uploading announcement banner...');
            const url = await convertFileToWebpAndUpload(e.target.files[0], 'banners');
            const bgInput = document.getElementById('cms-bar-bg-image');
            if (bgInput) bgInput.value = url;
            showAlert('Announcement banner uploaded as WebP! Click Save Announcement Bar to apply.');
        } catch (err) {
            showAlert(err.message || 'Upload failed.');
        }
    } else if (e.target.classList.contains('cms-slide-desktop-file') && e.target.files?.[0]) {
        const idx = parseInt(e.target.dataset.slideIdx);
        try {
            const url = await convertFileToWebpAndUpload(e.target.files[0], 'banners');
            if (cmsEditableSlides[idx]) cmsEditableSlides[idx].desktopImage = url;
            renderHeroSlidesEditorList();
            showAlert('Desktop slide uploaded as WebP! Click Save Hero Slider Banners to publish.');
        } catch (err) {
            showAlert(err.message || 'Upload failed.');
        }
    } else if (e.target.classList.contains('cms-slide-mobile-file') && e.target.files?.[0]) {
        const idx = parseInt(e.target.dataset.slideIdx);
        try {
            const url = await convertFileToWebpAndUpload(e.target.files[0], 'banners');
            if (cmsEditableSlides[idx]) cmsEditableSlides[idx].mobileImage = url;
            renderHeroSlidesEditorList();
            showAlert('Mobile slide uploaded as WebP! Click Save Hero Slider Banners to publish.');
        } catch (err) {
            showAlert(err.message || 'Upload failed.');
        }
    }
});

document.addEventListener('input', function (e) {
    if (['campaign-preview-base', 'campaign-markup', 'campaign-discount'].includes(e.target.id)) {
        updateDiscountPreviewCalculator();
    }
    const idx = e.target.dataset?.slideIdx;
    if (idx !== undefined && cmsEditableSlides[parseInt(idx)]) {
        const slide = cmsEditableSlides[parseInt(idx)];
        if (e.target.classList.contains('cms-slide-desktop-url')) slide.desktopImage = e.target.value;
        if (e.target.classList.contains('cms-slide-mobile-url')) slide.mobileImage = e.target.value;
        if (e.target.classList.contains('cms-slide-cta-text')) slide.ctaText = e.target.value;
        if (e.target.classList.contains('cms-slide-cta-url')) slide.ctaUrl = e.target.value;
    }
});

document.addEventListener('click', async function (e) {
    if (e.target.id === 'reset-discount-btn') {
        try {
            const res = await authFetch('/api/admin/discounts/reset', { method: 'POST' });
            const data = await res.json();
            if (res.ok && data.success) {
                if (!storeSettings) storeSettings = {};
                storeSettings.discountCampaign = data.discountCampaign;
                await initializeStore(true);
                renderDiscountCampaignPanel();
                showAlert('All product prices reset to default (0% markup / 7% OFF)!');
            }
        } catch (err) {
            showAlert('Failed to reset discount campaign.');
        }
    } else if (e.target.id === 'cms-bar-clear-bg') {
        const bgInput = document.getElementById('cms-bar-bg-image');
        if (bgInput) bgInput.value = '';
    } else if (e.target.id === 'cms-add-slide-btn') {
        cmsEditableSlides.push({
            id: `slide-${Date.now()}`,
            desktopImage: '/banners/Banner1.webp',
            mobileImage: '/banners/MBanner1.webp',
            alt: 'Mubarak Pansar Promotional Banner',
            ctaText: 'Shop Now',
            ctaUrl: '/herbs',
            ctaClass: 'btn'
        });
        renderHeroSlidesEditorList();
    } else if (e.target.classList.contains('cms-remove-slide-btn')) {
        const idx = parseInt(e.target.dataset.slideIdx);
        cmsEditableSlides.splice(idx, 1);
        renderHeroSlidesEditorList();
    } else if (e.target.id === 'cms-save-slides-btn') {
        try {
            const res = await authFetch('/api/admin/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ heroSlides: cmsEditableSlides })
            });
            const data = await res.json();
            if (res.ok && data.success) {
                applyStoreSettingsToUI(data.settings);
                showAlert('Hero slider banners saved and updated!');
            } else {
                showAlert('Failed to save hero slides.');
            }
        } catch (err) {
            showAlert('Failed to save hero slides.');
        }
    }
});

document.getElementById('discount-campaign-form')?.addEventListener('submit', async function (e) {
    e.preventDefault();
    const payload = {
        active: true,
        name: document.getElementById('campaign-name')?.value || 'Sale',
        scope: document.getElementById('campaign-scope')?.value || 'all',
        targetCategory: document.getElementById('campaign-category')?.value || '',
        markupPercent: parseFloat(document.getElementById('campaign-markup')?.value) || 0,
        discountPercent: parseFloat(document.getElementById('campaign-discount')?.value) || 0
    };
    try {
        const res = await authFetch('/api/admin/discounts/apply', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (res.ok && data.success) {
            if (!storeSettings) storeSettings = {};
            storeSettings.discountCampaign = data.discountCampaign;
            await initializeStore(true);
            renderDiscountCampaignPanel();
            showAlert(`Campaign "${payload.name}" applied! (+${payload.markupPercent}% increment, ${payload.discountPercent}% OFF)`);
        } else {
            showAlert(data.error || 'Failed to apply discount campaign.');
        }
    } catch (err) {
        showAlert('Failed to apply discount campaign.');
    }
});

document.getElementById('cms-announcement-form')?.addEventListener('submit', async function (e) {
    e.preventDefault();
    const announcementBar = {
        enabled: document.getElementById('cms-bar-enabled')?.checked !== false,
        text: document.getElementById('cms-bar-text')?.value || 'Free Shipping For Orders Above Rs.2000',
        backgroundColor: document.getElementById('cms-bar-bg')?.value || '#1f7a24',
        textColor: document.getElementById('cms-bar-color')?.value || '#ffffff',
        backgroundImage: document.getElementById('cms-bar-bg-image')?.value.trim() || ''
    };
    try {
        const res = await authFetch('/api/admin/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ announcementBar })
        });
        const data = await res.json();
        if (res.ok && data.success) {
            applyStoreSettingsToUI(data.settings);
            showAlert('Top announcement strip saved and published!');
        } else {
            showAlert('Failed to save announcement bar.');
        }
    } catch (err) {
        showAlert('Failed to save announcement bar.');
    }
});

document.getElementById('cms-store-config-form')?.addEventListener('submit', async function (e) {
    e.preventDefault();
    const storeConfig = {
        storeName: document.getElementById('cms-store-name')?.value || 'Mubarak Pansar',
        phone: document.getElementById('cms-store-phone')?.value || '+92-345-2233930',
        address: document.getElementById('cms-store-address')?.value || '',
        storeHours: document.getElementById('cms-store-hours')?.value || '',
        consultationHours: document.getElementById('cms-consultation-hours')?.value || '',
        hakeemName: document.getElementById('cms-hakeem-name')?.value || '',
        hakeemTitle: document.getElementById('cms-hakeem-title')?.value || '',
        appointmentTooltipText: document.getElementById('cms-tooltip-text')?.value || '',
        shippingNote: document.getElementById('cms-shipping-note')?.value || ''
    };
    try {
        const res = await authFetch('/api/admin/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ storeConfig })
        });
        const data = await res.json();
        if (res.ok && data.success) {
            applyStoreSettingsToUI(data.settings);
            showAlert('Store details saved successfully!');
        } else {
            showAlert('Failed to save store details.');
        }
    } catch (err) {
        showAlert('Failed to save store details.');
    }
});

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
        allProducts = await res.json();
        try {
            localStorage.setItem('cached_products', JSON.stringify(allProducts));
        } catch { /* ignore storage quota */ }
    } catch (error) {
        console.warn("Serving cached products due to network notice:", error);
        const cached = localStorage.getItem('cached_products');
        if (cached) {
            allProducts = JSON.parse(cached);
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
    if (adminSystem.isAdmin()) {
        renderAdminProductsList();
    }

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
elements.editModalCloseBtn?.addEventListener('click', () => elements.editProductModalEl?.classList.add('hidden'));

// Initialize on DOMContentLoaded
document.addEventListener('DOMContentLoaded', async () => {
    await initializeStore();

    showSlides(desktopSlideIndex);
    resetDesktopSlideInterval();
    rotateMobileSlides();
    setInterval(rotateMobileSlides, 5000);

    if (elements.appointmentTooltip) {
        setTimeout(() => {
            elements.appointmentTooltip.classList.add('show');
            setTimeout(() => {
                elements.appointmentTooltip.classList.remove('show');
            }, 14000);
        }, 2000);
    }
});
