// Dedicated Admin Panel Module (served only behind authenticated /admin route)
let currentUser = null;
let allProducts = [];
let storeSettings = null;
let cmsEditableSlides = [];
let adminsList = [];
let categoriesList = [];
let ordersList = [];
let appointmentsList = [];
let activityLog = [];

const modalEl = document.getElementById('custom-modal');
const modalMessageEl = document.getElementById('modal-message');
const confirmModalEl = document.getElementById('confirm-modal');
const confirmMessageEl = document.getElementById('confirm-message');
let confirmYesBtn = document.getElementById('confirm-yes-btn');
const editProductModalEl = document.getElementById('edit-product-modal');

function authFetch(url, options = {}) {
    const token = localStorage.getItem('admin_token');
    const headers = { ...(options.headers || {}) };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return fetch(url, { credentials: 'same-origin', ...options, headers });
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

function slugify(text) {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function showAlert(message) {
    if (modalMessageEl) modalMessageEl.textContent = message;
    modalEl?.classList.remove('hidden');
}

function showConfirm(message, onConfirm) {
    if (!confirmModalEl || !confirmMessageEl || !confirmYesBtn) return;
    confirmMessageEl.textContent = message;
    confirmModalEl.classList.remove('hidden');
    const newYesBtn = confirmYesBtn.cloneNode(true);
    confirmYesBtn.parentNode.replaceChild(newYesBtn, confirmYesBtn);
    confirmYesBtn = newYesBtn;
    confirmYesBtn.onclick = () => {
        onConfirm();
        confirmModalEl.classList.add('hidden');
    };
}

document.getElementById('modal-close-btn')?.addEventListener('click', () => modalEl?.classList.add('hidden'));
document.getElementById('confirm-no-btn')?.addEventListener('click', () => confirmModalEl?.classList.add('hidden'));
document.getElementById('edit-modal-close-btn')?.addEventListener('click', () => editProductModalEl?.classList.add('hidden'));

document.getElementById('admin-logout-btn')?.addEventListener('click', async () => {
    try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }); } catch {}
    localStorage.removeItem('currentUser');
    localStorage.removeItem('admin_token');
    window.location.href = '/login';
});

function isSuperAdmin() {
    return currentUser && currentUser.role === 'superadmin';
}

function renderTabs() {
    const adminTabsContainer = document.querySelector('.admin-tabs');
    if (!adminTabsContainer) return;
    const baseTabs = [
        ['orders', 'Orders'],
        ['appointments', 'Appointments'],
        ['products', 'Add Product'],
        ['manage', 'Manage Products'],
        ['discounts', 'Discounts & Sales'],
        ['cms', 'Banners & Store CMS']
    ];
    const superTabs = [
        ['admins', 'Manage Admins'],
        ['categories', 'Manage Categories'],
        ['activity', 'Activity Log']
    ];
    const tabs = isSuperAdmin() ? [...baseTabs, ...superTabs] : baseTabs;
    adminTabsContainer.innerHTML = tabs.map(([id, label], idx) =>
        `<div class="admin-tab ${idx === 0 ? 'active' : ''}" data-tab="${id}" onclick="showAdminContent('${id}')">${label}</div>`
    ).join('');
}

window.showAdminContent = function(contentType) {
    document.querySelectorAll('.admin-content').forEach(el => el.classList.add('hidden'));
    document.getElementById(`admin-${contentType}-content`)?.classList.remove('hidden');

    document.querySelectorAll('.admin-tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.tab === contentType);
    });

    if (contentType === 'manage') {
        renderAdminProductsList(document.getElementById('admin-product-search')?.value || '');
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
        loadOrders();
    } else if (contentType === 'appointments') {
        loadAppointments();
    }
};

async function loadOrders() {
    const res = await authFetch('/api/admin/orders');
    if (res.status === 401 || res.status === 403) { window.location.href = '/login?next=/admin'; return; }
    ordersList = await res.json();
    renderOrders(ordersList);
}

async function loadAppointments() {
    const res = await authFetch('/api/admin/appointments');
    if (res.status === 401 || res.status === 403) { window.location.href = '/login?next=/admin'; return; }
    appointmentsList = await res.json();
    renderAppointments(appointmentsList);
}

async function loadAdmins() {
    if (!isSuperAdmin()) return;
    const res = await authFetch('/api/admin/admins');
    if (res.ok) adminsList = await res.json();
}

async function loadCategories() {
    const res = await fetch('/api/categories');
    if (res.ok) {
        categoriesList = await res.json();
        populateProductCategorySelects();
    }
}

function populateProductCategorySelects() {
    const selects = [
        document.getElementById('product-category'),
        document.getElementById('edit-product-category'),
        document.getElementById('campaign-category')
    ].filter(Boolean);
    selects.forEach(select => {
        const selectedValue = select.value;
        select.replaceChildren();
        categoriesList.forEach(category => {
            const option = document.createElement('option');
            option.value = category.slug;
            option.textContent = category.name;
            select.appendChild(option);
        });
        if (selectedValue && categoriesList.some(category => category.slug === selectedValue)) {
            select.value = selectedValue;
        }
    });
}

async function loadActivityLog() {
    const res = await authFetch('/api/admin/activity');
    if (res.ok) activityLog = await res.json();
}

async function loadProducts() {
    const res = await fetch('/api/products');
    if (res.ok) allProducts = await res.json();
}

async function loadSettings() {
    const res = await fetch('/api/settings');
    if (res.ok) storeSettings = await res.json();
}

async function refreshAllData() {
    await Promise.allSettled([
        loadProducts(),
        loadSettings(),
        loadCategories(),
        loadOrders(),
        loadAppointments(),
        loadAdmins(),
        loadActivityLog()
    ]);
}

function renderOrders(orders) {
    const listEl = document.getElementById('orders-list');
    if (!listEl) return;
    if (!orders || orders.length === 0) {
        listEl.innerHTML = '<p style="padding: 20px 0; color: #888;">No orders received yet.</p>';
        return;
    }
    const fragment = document.createDocumentFragment();
    orders.forEach(order => {
        const orderCard = document.createElement('div');
        orderCard.className = 'order-record';
        orderCard.style.cssText = 'padding:16px;background:#fff;border:1px solid #e0e0e0;border-radius:8px;margin-bottom:15px;';
        const statusClass = order.status || 'pending';
        const itemsList = (order.items || []).map(i => {
            const unitPrice = i.salePrice || i.price || 0;
            const itemQty = i.quantity || 1;
            return `<li>${escapeHtml(i.name)} x ${itemQty} (Rs.${(unitPrice * itemQty).toFixed(2)})</li>`;
        }).join('');
        orderCard.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <h4>Order #${escapeHtml(order.id)}</h4>
                <span class="appointment-status ${escapeHtml(statusClass)}" style="text-transform:uppercase; font-size:12px; padding:4px 8px; border-radius:4px; font-weight:bold;">${escapeHtml(order.status)}</span>
            </div>
            <p><strong>Customer:</strong> ${escapeHtml(order.customer?.name || 'N/A')} | <strong>Phone:</strong> ${escapeHtml(order.customer?.phone || 'N/A')}</p>
            <p><strong>Address:</strong> ${escapeHtml(order.customer?.address || 'N/A')}</p>
            <p><strong>Payment Method:</strong> ${escapeHtml(order.paymentMethod || 'Cash on Delivery')}</p>
            <p><strong>Items:</strong></p>
            <ul style="margin-left: 20px; margin-bottom: 10px;">${itemsList || '<li>No items detail available</li>'}</ul>
            <p><strong>Total:</strong> Rs.${order.total ? Number(order.total).toFixed(2) : '0.00'}${order.shipping !== undefined ? ` (Shipping: Rs.${Number(order.shipping).toFixed(2)})` : ''}</p>
            <p style="font-size:12px; color:#888;">Placed on: ${new Date(order.date).toLocaleString()}</p>
            ${order.status !== 'fulfilled' ? `<button class="btn-primary btn-fulfillment" data-order-id="${escapeHtml(order.id)}" style="width:auto; padding:8px 16px; margin-top:8px;">Mark as Fulfilled</button>` : '<span style="color:#2d6a4f; font-weight:bold;">Order Completed</span>'}
        `;
        fragment.appendChild(orderCard);
    });
    listEl.innerHTML = '';
    listEl.appendChild(fragment);
}

function renderAppointments(appointments) {
    const listEl = document.getElementById('appointments-list');
    if (!listEl) return;
    if (!appointments || appointments.length === 0) {
        listEl.innerHTML = '<p style="padding: 20px 0; color: #888;">No appointments booked yet.</p>';
        return;
    }
    const fragment = document.createDocumentFragment();
    appointments.forEach(apt => {
        const aptCard = document.createElement('div');
        aptCard.className = 'appointment-record';
        aptCard.style.cssText = 'padding:16px;background:#fff;border:1px solid #e0e0e0;border-radius:8px;margin-bottom:15px;';
        const status = apt.status || 'pending';
        aptCard.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <h4>Appointment: ${escapeHtml(apt.name)}</h4>
                <span class="appointment-status ${escapeHtml(status)}" style="text-transform:uppercase; font-size:12px; padding:4px 8px; border-radius:4px; font-weight:bold;">${escapeHtml(status)}</span>
            </div>
            <p><strong>Date &amp; Time:</strong> ${escapeHtml(apt.date)} at ${escapeHtml(apt.time)}</p>
            <p><strong>Phone:</strong> ${escapeHtml(apt.phone)} | <strong>Email:</strong> ${escapeHtml(apt.email || 'N/A')}</p>
            ${apt.concern ? `<p><strong>Health Concern:</strong> ${escapeHtml(apt.concern)}</p>` : ''}
            <p style="font-size:12px; color:#888;">Booked on: ${new Date(apt.createdAt).toLocaleString()}</p>
            ${status !== 'completed' ? `
                <button class="btn-primary btn-fulfillment" data-appointment-id="${escapeHtml(apt.id)}" data-current-status="${escapeHtml(status)}" style="width:auto; padding:8px 16px; margin-top:8px;">
                    ${status === 'pending' ? 'Confirm Appointment' : 'Mark as Completed'}
                </button>
            ` : '<span style="color:#2d6a4f; font-weight:bold;">Consultation Completed</span>'}
        `;
        fragment.appendChild(aptCard);
    });
    listEl.innerHTML = '';
    listEl.appendChild(fragment);
}

function renderAdminProductsList(searchQuery) {
    const adminProductsListEl = document.getElementById('admin-products-list');
    if (!adminProductsListEl) return;
    const searchInput = document.getElementById('admin-product-search');
    const query = (typeof searchQuery === 'string' ? searchQuery : (searchInput?.value || '')).trim().toLowerCase();
    const countEl = document.getElementById('admin-products-count');
    const clearBtn = document.getElementById('admin-product-search-clear');
    if (clearBtn && searchInput) clearBtn.style.display = searchInput.value ? 'block' : 'none';

    if (allProducts.length === 0) {
        adminProductsListEl.innerHTML = '<p style="padding: 20px; text-align: center; color: #888;">No products found.</p>';
        if (countEl) countEl.textContent = '0';
        return;
    }

    let productsToRender = allProducts.slice().sort((a, b) => {
        const aOrder = Number.isInteger(a.homeOrder) && a.homeOrder > 0 ? a.homeOrder : Number.MAX_SAFE_INTEGER;
        const bOrder = Number.isInteger(b.homeOrder) && b.homeOrder > 0 ? b.homeOrder : Number.MAX_SAFE_INTEGER;
        return aOrder - bOrder || (a.name || '').localeCompare(b.name || '');
    });
    if (query) {
        productsToRender = productsToRender.filter(p =>
            (p.name || '').toLowerCase().includes(query) ||
            (p.category || '').toLowerCase().includes(query) ||
            (p.id || '').toLowerCase().includes(query) ||
            (p.description || '').toLowerCase().includes(query)
        );
    }
    if (countEl) countEl.textContent = query ? `${productsToRender.length} of ${allProducts.length}` : `${allProducts.length}`;

    if (productsToRender.length === 0) {
        adminProductsListEl.innerHTML = `<div style="padding: 30px; text-align: center; color: #888; background: #fafafa; border-radius: 8px; border: 1px dashed #ccc; margin-top: 10px;">
            <p style="font-size: 16px; margin-bottom: 8px;">No products match "<strong>${escapeHtml(query)}</strong>"</p>
            <button type="button" onclick="clearAdminProductSearch()" style="padding: 6px 14px; background: #7BC142; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-size: 13px;">Clear Search</button>
        </div>`;
        return;
    }

    const fragment = document.createDocumentFragment();
    productsToRender.forEach(product => {
        const productItem = document.createElement('div');
        productItem.className = 'admin-product-item';
        let variantsInfo = '';
        if (product.hasVariants && Array.isArray(product.variants) && product.variants.length > 0) {
            variantsInfo = ` | Options: ${product.variants.map(v => `${v.size}: Rs.${v.basePrice ?? v.originalPrice}`).join(', ')}`;
        } else if (product.weight > 0) {
            const unit = product.weightUnit || (['cold-pressed-oil', 'essential-oils'].includes(product.category) ? 'ml' : 'g');
            variantsInfo = ` | Qty/Wt: ${product.weight} ${unit}`;
        }
        const cleanImg = product.image ? (product.image.startsWith('http') || product.image.startsWith('/') ? product.image : `/images/${product.image}`) : '/banners/logo.png';
        productItem.innerHTML = `
            <div class="admin-product-info">
                <img src="${escapeHtml(cleanImg)}" alt="${escapeHtml(product.name)}" class="admin-product-thumbnail" onerror="this.onerror=null;this.src='/banners/logo.png';">
                <div>
                    <h4>${escapeHtml(product.name)}</h4>
                    <p>Base Price: Rs.${(product.basePrice ?? product.originalPrice ?? product.price ?? 0).toFixed(2)} | Category: ${escapeHtml(product.category)}${escapeHtml(variantsInfo)}</p>
                    <p style="font-size:12px; color:#888;">ID: ${escapeHtml(product.id)}</p>
                    <p style="font-size:12px; color:#1b4332; font-weight:600;">Home position: ${product.homeOrder || 'Not numbered'} &bull; ${product.featured ? 'Featured on home' : 'Not featured'}</p>
                </div>
            </div>
            <div class="admin-product-actions">
                <button class="btn-edit" data-product-id="${escapeHtml(product.id)}">Edit</button>
                <button class="btn-delete" data-product-id="${escapeHtml(product.id)}">Delete</button>
            </div>
        `;
        fragment.appendChild(productItem);
    });
    adminProductsListEl.innerHTML = '';
    adminProductsListEl.appendChild(fragment);
}

window.clearAdminProductSearch = function() {
    const input = document.getElementById('admin-product-search');
    if (input) input.value = '';
    const clearBtn = document.getElementById('admin-product-search-clear');
    if (clearBtn) clearBtn.style.display = 'none';
    renderAdminProductsList('');
};

function openEditModal(product) {
    const isOil = product.category === 'cold-pressed-oil' || product.category === 'essential-oils';
    const defaultUnit = product.weightUnit || (isOil ? 'ml' : 'g');

    document.getElementById('edit-product-id').value = product.id;
    document.getElementById('edit-product-name').value = product.name;
    document.getElementById('edit-product-price').value = product.basePrice ?? product.price ?? product.originalPrice;
    document.getElementById('edit-product-weight').value = product.weight || 0;
    const editUnitEl = document.getElementById('edit-product-weight-unit');
    if (editUnitEl) editUnitEl.value = defaultUnit;
    document.getElementById('edit-product-category').value = product.category;
    document.getElementById('edit-product-home-order').value = product.homeOrder || '';
    document.getElementById('edit-product-featured').checked = Boolean(product.featured);
    document.getElementById('edit-product-description').value = product.description;

    const filename = product.image ? (product.image.startsWith('/banners/') || product.image.startsWith('/uploads/') ? product.image : product.image.split('/').pop()) : '';
    document.getElementById('edit-product-image-filename').value = filename;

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

    const editOilSection = document.getElementById('edit-oil-variants-section');
    const editVariantsToggle = document.getElementById('edit-enable-variants-toggle');
    const hasVariants = isOil || (Array.isArray(product.variants) && product.variants.length > 0);
    if (editVariantsToggle) editVariantsToggle.checked = hasVariants;

    if (editOilSection) {
        editOilSection.classList.toggle('hidden', !hasVariants);
        const v = product.variants || [];
        const refBase = product.basePrice ?? product.price ?? 500;
        const firstUnit = v[0]?.unit || defaultUnit;
        const editVarUnitEl = document.getElementById('edit-variant-unit');
        if (editVarUnitEl) editVarUnitEl.value = firstUnit;

        document.getElementById('edit-variant-size-1').value = v[0]?.size || (isOil ? '30ml' : `1 ${firstUnit}`);
        document.getElementById('edit-variant-price-1').value = v[0]?.basePrice ?? v[0]?.originalPrice ?? (isOil ? Math.round(refBase * 0.65) : refBase);
        document.getElementById('edit-variant-size-2').value = v[1]?.size || (isOil ? '60ml' : '');
        document.getElementById('edit-variant-price-2').value = v[1]?.basePrice ?? v[1]?.originalPrice ?? (isOil ? refBase : '');
        document.getElementById('edit-variant-size-3').value = v[2]?.size || (isOil ? '120ml' : '');
        document.getElementById('edit-variant-price-3').value = v[2]?.basePrice ?? v[2]?.originalPrice ?? (isOil ? Math.round(refBase * 1.85) : '');
    }
    editProductModalEl?.classList.remove('hidden');
}

async function convertFileToWebpAndUpload(file, folder = 'images', maxDim = 1200) {
    const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = e => resolve(e.target.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
    const img = new Image();
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = dataUrl; });
    const canvas = document.createElement('canvas');
    let { width, height } = img;
    if (width > maxDim || height > maxDim) {
        if (width > height) { height = Math.round((height * maxDim) / width); width = maxDim; }
        else { width = Math.round((width * maxDim) / height); height = maxDim; }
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
    return { ...data, webpBase64 };
}

async function processProductImageUpload(fileInput, filenameInputEl, previewImgEl, previewTextEl) {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { showAlert('Please select a valid image file.'); return; }
    showAlert('Optimizing image to WebP and uploading...');
    try {
        const result = await convertFileToWebpAndUpload(file, 'images', 1200);
        if (previewImgEl) { previewImgEl.src = result.webpBase64; previewImgEl.style.display = 'block'; }
        if (previewTextEl) previewTextEl.style.display = 'none';
        if (filenameInputEl) filenameInputEl.value = result.filename;
        showAlert('Image converted to WebP and uploaded successfully!');
    } catch (err) {
        showAlert(err.message || 'Failed to upload image to server.');
        if (previewTextEl) previewTextEl.textContent = 'Error';
    }
}

function updateDiscountPreviewCalculator() {
    const base = parseFloat(document.getElementById('campaign-preview-base')?.value) || 1000;
    const markup = Math.max(0, parseFloat(document.getElementById('campaign-markup')?.value) || 0);
    const disc = Math.max(0, Math.min(95, parseFloat(document.getElementById('campaign-discount')?.value) || 0));
    const displayedOrig = Math.round(base * (1 + markup / 100) * 100) / 100;
    const finalSale = Math.round(displayedOrig * (1 - disc / 100) * 100) / 100;
    const outEl = document.getElementById('campaign-preview-result');
    if (outEl) {
        outEl.innerHTML = `Real Base Price: <strong>Rs.${base.toFixed(2)}</strong> &rarr; Displayed Original (Strikethrough): <del>Rs.${displayedOrig.toFixed(2)}</del> (+${markup}%) &rarr; Final Sale Price: <strong style="color:#2d6a4f;">Rs.${finalSale.toFixed(2)}</strong> <span style="background:#7BC142; color:#fff; padding:2px 6px; border-radius:4px; font-size:11px;">${disc}% OFF</span>`;
    }
}

function renderDiscountCampaignPanel() {
    const camp = storeSettings?.discountCampaign || { active: false, name: 'Standard Store Pricing', scope: 'all', markupPercent: 0, discountPercent: 0 };
    const statusEl = document.getElementById('discount-campaign-status');
    if (statusEl) {
        if (camp.active) {
            statusEl.innerHTML = `<strong>Active Campaign:</strong> ${escapeHtml(camp.name)} | Scope: <strong>${escapeHtml(camp.scope === 'category' ? camp.targetCategory : 'All Products')}</strong> | Increment: <strong>+${camp.markupPercent}%</strong> | Discount: <strong>${camp.discountPercent}% OFF</strong>`;
            statusEl.style.background = '#f0fdf4';
            statusEl.style.borderColor = '#7BC142';
        } else {
            statusEl.innerHTML = `<strong>Current Mode:</strong> Standard Store Pricing (No active sale; regular catalog prices shown).`;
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
    if (nameEl) nameEl.value = camp.active ? camp.name : 'Seasonal Sale';
    if (scopeEl) scopeEl.value = camp.scope || 'all';
    if (catEl && camp.targetCategory) catEl.value = camp.targetCategory;
    if (catGroupEl) catGroupEl.classList.toggle('hidden', (scopeEl?.value || 'all') !== 'category');
    if (markupEl) markupEl.value = camp.active ? camp.markupPercent : 0;
    if (discountEl) discountEl.value = camp.active ? camp.discountPercent : 10;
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

function ensureDynamicSection(id) {
    let container = document.getElementById(id);
    if (!container) {
        const panel = document.querySelector('.admin-panel');
        container = document.createElement('div');
        container.className = 'admin-content hidden';
        container.id = id;
        panel.appendChild(container);
    }
    return container;
}

function renderAdminManagement() {
    const container = ensureDynamicSection('admin-admins-content');
    container.innerHTML = `
        <h2 style="margin-bottom: 20px;">Manage Administrators</h2>
        <div class="admin-section">
            <h3>Add New Administrator</h3>
            <form id="add-admin-form">
                <div class="form-group"><label>Admin Name</label><input type="text" id="new-admin-name" required></div>
                <div class="form-group"><label>Admin Email</label><input type="email" id="new-admin-email" required></div>
                <div class="form-group"><label>Password</label><input type="password" id="new-admin-password" required minlength="6"></div>
                <button type="submit" class="btn-primary">Create Admin</button>
            </form>
        </div>
        <div class="admin-section" style="margin-top: 25px;">
            <h3>Current Admins (${adminsList.length}/4)</h3>
            <div id="admins-list">
                ${adminsList.length === 0 ? '<p>No sub-admins configured yet.</p>' : ''}
                ${adminsList.map(a => `
                    <div class="admin-item" style="display:flex; justify-content:space-between; align-items:center; padding:12px; background:#fff; border:1px solid #eee; border-radius:8px; margin-bottom:8px;">
                        <div>
                            <strong>${escapeHtml(a.name)}</strong> (${escapeHtml(a.email)})
                            <div style="font-size:12px; color:${a.active ? '#2d6a4f' : '#d90429'};">${a.active ? 'Active' : 'Deactivated'}</div>
                        </div>
                        <div>
                            <button class="btn-toggle-admin btn-secondary" data-admin-id="${escapeHtml(a.id)}" data-active="${a.active}">${a.active ? 'Deactivate' : 'Activate'}</button>
                            <button class="btn-delete" data-admin-id="${escapeHtml(a.id)}" style="margin-left:8px;">Remove</button>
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
        const res = await authFetch('/api/admin/admins', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, name, password })
        });
        const data = await res.json();
        if (!res.ok) { showAlert(data.error || 'Failed to add admin'); return; }
        await loadAdmins();
        showAlert('Admin added successfully!');
        renderAdminManagement();
    });
}

function renderCategoryManagement() {
    const container = ensureDynamicSection('admin-categories-content');
    container.innerHTML = `
        <h2 style="margin-bottom: 20px;">Manage Categories</h2>
        <div class="admin-section">
            <h3>Add New Category</h3>
            <form id="add-category-form">
                <div class="form-group"><label>Category Name</label><input type="text" id="new-category-name" required placeholder="e.g. Organic Seeds"></div>
                <div class="form-group"><label>Category Slug (URL)</label><input type="text" id="new-category-slug" required placeholder="e.g. organic-seeds"></div>
                <button type="submit" class="btn-primary">Add Category</button>
            </form>
        </div>
        <div class="admin-section" style="margin-top: 25px;">
            <h3>Active Categories</h3>
            <div id="categories-list">
                ${categoriesList.map(cat => `
                    <div class="category-item" style="display:flex; justify-content:space-between; align-items:center; padding:10px 14px; background:#fff; border:1px solid #eee; border-radius:6px; margin-bottom:8px;">
                        <div><strong>${escapeHtml(cat.name)}</strong> <span style="color:#888; font-size:13px;">(/${escapeHtml(cat.slug)})</span></div>
                        <button class="btn-delete" data-category-id="${escapeHtml(cat.id || cat.slug)}">Delete</button>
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
        const res = await authFetch('/api/admin/categories', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, slug })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) { showAlert(data.error || 'Failed to add category.'); return; }
        await loadCategories();
        showAlert('Category added successfully!');
        renderCategoryManagement();
    });
}

function renderActivityLog() {
    const container = ensureDynamicSection('admin-activity-content');
    container.innerHTML = `
        <h2 style="margin-bottom: 20px;">System Activity Audit Log</h2>
        <div class="activity-log" style="max-height: 500px; overflow-y: auto;">
            ${activityLog.length === 0 ? '<p>No activities recorded yet.</p>' : ''}
            ${activityLog.map(item => `
                <div class="activity-item" style="padding:10px; border-bottom:1px solid #eee;">
                    <strong>${escapeHtml(item.action.replace(/_/g, ' '))}</strong> - <span>${escapeHtml(item.details)}</span>
                    <div style="font-size:12px; color:#888;">By: ${escapeHtml(item.performedBy)} | ${new Date(item.date).toLocaleString()}</div>
                </div>
            `).join('')}
        </div>
    `;
}

// Event Wiring
function syncCategoryVariantDefaults(catValue, unitSelectId, varUnitSelectId, toggleId, sectionId) {
    const isOil = ['cold-pressed-oil', 'essential-oils'].includes(catValue);
    const unitEl = document.getElementById(unitSelectId);
    const varUnitEl = document.getElementById(varUnitSelectId);
    const toggleEl = document.getElementById(toggleId);
    const sectionEl = document.getElementById(sectionId);
    if (unitEl) unitEl.value = isOil ? 'ml' : 'g';
    if (varUnitEl) varUnitEl.value = isOil ? 'ml' : (unitEl?.value || 'g');
    if (toggleEl) toggleEl.checked = isOil;
    if (sectionEl) sectionEl.classList.toggle('hidden', !(toggleEl ? toggleEl.checked : isOil));
}

function applyVariantUnitPreset(prefix, unit) {
    const presets = {
        ml: ['30ml', '60ml', '120ml'],
        L: ['0.5L', '1L', '2L'],
        g: ['100g', '250g', '500g'],
        kg: ['0.5kg', '1kg', '2kg'],
        pc: ['1 pc', '3 pcs', '6 pcs'],
        item: ['1 item', '2 items', '5 items'],
        pack: ['1 pack', '2 packs', '4 packs']
    };
    const vals = presets[unit];
    if (!vals) return;
    [1, 2, 3].forEach((idx, i) => {
        const el = document.getElementById(`${prefix}variant-size-${idx}`);
        if (el) el.value = vals[i];
    });
}

document.getElementById('product-category')?.addEventListener('change', (e) => {
    syncCategoryVariantDefaults(e.target.value, 'product-weight-unit', 'variant-unit', 'enable-variants-toggle', 'oil-variants-section');
});
document.getElementById('edit-product-category')?.addEventListener('change', (e) => {
    syncCategoryVariantDefaults(e.target.value, 'edit-product-weight-unit', 'edit-variant-unit', 'edit-enable-variants-toggle', 'edit-oil-variants-section');
});
document.getElementById('enable-variants-toggle')?.addEventListener('change', (e) => {
    document.getElementById('oil-variants-section')?.classList.toggle('hidden', !e.target.checked);
});
document.getElementById('edit-enable-variants-toggle')?.addEventListener('change', (e) => {
    document.getElementById('edit-oil-variants-section')?.classList.toggle('hidden', !e.target.checked);
});
document.getElementById('variant-unit')?.addEventListener('change', (e) => {
    applyVariantUnitPreset('', e.target.value);
});
document.getElementById('edit-variant-unit')?.addEventListener('change', (e) => {
    applyVariantUnitPreset('edit-', e.target.value);
});

document.addEventListener('change', async (e) => {
    if (e.target.id === 'product-image-file') {
        await processProductImageUpload(e.target, document.getElementById('product-image-filename'), document.getElementById('product-image-preview-img'), document.getElementById('product-image-preview-text'));
    } else if (e.target.id === 'edit-product-image-file') {
        await processProductImageUpload(e.target, document.getElementById('edit-product-image-filename'), document.getElementById('edit-product-image-preview-img'), document.getElementById('edit-product-image-preview-text'));
    } else if (e.target.id === 'campaign-scope') {
        document.getElementById('campaign-category-group')?.classList.toggle('hidden', e.target.value !== 'category');
    } else if (e.target.id === 'cms-bar-bg-file' && e.target.files?.[0]) {
        try {
            showAlert('Optimizing & uploading announcement banner...');
            const res = await convertFileToWebpAndUpload(e.target.files[0], 'banners', 1600);
            const bgInput = document.getElementById('cms-bar-bg-image');
            if (bgInput) bgInput.value = res.url;
            showAlert('Announcement banner uploaded as WebP! Click Save Announcement Bar to apply.');
        } catch (err) { showAlert(err.message || 'Upload failed.'); }
    } else if (e.target.classList.contains('cms-slide-desktop-file') && e.target.files?.[0]) {
        const idx = parseInt(e.target.dataset.slideIdx);
        try {
            const res = await convertFileToWebpAndUpload(e.target.files[0], 'banners', 1600);
            if (cmsEditableSlides[idx]) cmsEditableSlides[idx].desktopImage = res.url;
            renderHeroSlidesEditorList();
            showAlert('Desktop slide uploaded as WebP! Click Save Hero Slider Banners to publish.');
        } catch (err) { showAlert(err.message || 'Upload failed.'); }
    } else if (e.target.classList.contains('cms-slide-mobile-file') && e.target.files?.[0]) {
        const idx = parseInt(e.target.dataset.slideIdx);
        try {
            const res = await convertFileToWebpAndUpload(e.target.files[0], 'banners', 1200);
            if (cmsEditableSlides[idx]) cmsEditableSlides[idx].mobileImage = res.url;
            renderHeroSlidesEditorList();
            showAlert('Mobile slide uploaded as WebP! Click Save Hero Slider Banners to publish.');
        } catch (err) { showAlert(err.message || 'Upload failed.'); }
    }
});

document.addEventListener('input', (e) => {
    if (e.target.id === 'admin-product-search') {
        renderAdminProductsList(e.target.value);
    } else if (['campaign-preview-base', 'campaign-markup', 'campaign-discount'].includes(e.target.id)) {
        updateDiscountPreviewCalculator();
    } else if (e.target.dataset?.slideIdx !== undefined && cmsEditableSlides[parseInt(e.target.dataset.slideIdx)]) {
        const slide = cmsEditableSlides[parseInt(e.target.dataset.slideIdx)];
        if (e.target.classList.contains('cms-slide-desktop-url')) slide.desktopImage = e.target.value;
        if (e.target.classList.contains('cms-slide-mobile-url')) slide.mobileImage = e.target.value;
        if (e.target.classList.contains('cms-slide-cta-text')) slide.ctaText = e.target.value;
        if (e.target.classList.contains('cms-slide-cta-url')) slide.ctaUrl = e.target.value;
    }
});

document.addEventListener('click', async (e) => {
    if (e.target.classList.contains('btn-edit')) {
        const prod = allProducts.find(p => p.id === e.target.dataset.productId);
        if (prod) openEditModal(prod);
    } else if (e.target.classList.contains('cms-remove-slide-btn')) {
        cmsEditableSlides.splice(parseInt(e.target.dataset.slideIdx), 1);
        renderHeroSlidesEditorList();
    } else if (e.target.id === 'cms-add-slide-btn') {
        cmsEditableSlides.push({ id: `slide-${Date.now()}`, desktopImage: '/banners/Banner1.webp', mobileImage: '/banners/MBanner1.webp', alt: 'Mubarak Pansar Banner', ctaText: 'Shop Now', ctaUrl: '/herbs', ctaClass: 'btn' });
        renderHeroSlidesEditorList();
    } else if (e.target.id === 'cms-bar-clear-bg') {
        const el = document.getElementById('cms-bar-bg-image');
        if (el) el.value = '';
    } else if (e.target.id === 'cms-save-slides-btn') {
        const res = await authFetch('/api/admin/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ heroSlides: cmsEditableSlides }) });
        const data = await res.json();
        if (res.ok && data.success) { storeSettings = data.settings; showAlert('Hero slider banners saved and updated!'); }
        else showAlert(data.error || 'Failed to save hero slides.');
    } else if (e.target.id === 'reset-discount-btn') {
        const res = await authFetch('/api/admin/discounts/reset', { method: 'POST' });
        const data = await res.json();
        if (res.ok && data.success) {
            if (!storeSettings) storeSettings = {};
            storeSettings.discountCampaign = data.discountCampaign;
            await loadProducts();
            renderDiscountCampaignPanel();
            showAlert('All product prices reset to regular catalog pricing (0% markup / 0% discount)!');
        } else showAlert(data.error || 'Failed to reset discount campaign.');
    } else if (e.target.classList.contains('btn-delete')) {
        if (e.target.dataset.productId) {
            const prodId = e.target.dataset.productId;
            showConfirm('Are you sure you want to delete this product?', async () => {
                const res = await authFetch(`/api/admin/products/${prodId}`, { method: 'DELETE' });
                if (res.ok) {
                    showAlert('Product deleted successfully!');
                    await loadProducts();
                    showAdminContent('manage');
                } else showAlert('Failed to delete product.');
            });
        } else if (e.target.dataset.adminId) {
            const admId = e.target.dataset.adminId;
            showConfirm('Are you sure you want to remove this admin?', async () => {
                const res = await authFetch(`/api/admin/admins/${admId}`, { method: 'DELETE' });
                if (res.ok) { await loadAdmins(); showAlert('Admin removed successfully!'); renderAdminManagement(); }
                else showAlert('Failed to remove admin.');
            });
        } else if (e.target.dataset.categoryId) {
            const catId = e.target.dataset.categoryId;
            showConfirm('Are you sure you want to delete this category?', async () => {
                const res = await authFetch(`/api/admin/categories/${catId}`, { method: 'DELETE' });
                if (res.ok) { await loadCategories(); showAlert('Category deleted successfully!'); renderCategoryManagement(); }
                else showAlert('Failed to delete category.');
            });
        }
    } else if (e.target.classList.contains('btn-toggle-admin')) {
        const admId = e.target.dataset.adminId;
        const currentActive = e.target.dataset.active === 'true';
        const res = await authFetch(`/api/admin/admins/${admId}/toggle`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active: !currentActive })
        });
        if (res.ok) { await loadAdmins(); showAlert(`Admin ${!currentActive ? 'activated' : 'deactivated'} successfully!`); renderAdminManagement(); }
        else showAlert('Failed to update admin status.');
    } else if (e.target.classList.contains('btn-fulfillment') && !e.target.disabled) {
        if (e.target.dataset.orderId) {
            const orderId = e.target.dataset.orderId;
            const res = await authFetch(`/api/admin/orders/${orderId}`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'fulfilled' })
            });
            if (res.ok) { showAlert(`Order #${orderId} marked as fulfilled.`); await loadOrders(); }
            else showAlert('Failed to update order status.');
        } else if (e.target.dataset.appointmentId) {
            const aptId = e.target.dataset.appointmentId;
            const newStatus = e.target.dataset.currentStatus === 'pending' ? 'confirmed' : 'completed';
            const res = await authFetch(`/api/admin/appointments/${aptId}`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: newStatus })
            });
            if (res.ok) { showAlert(`Appointment #${aptId} marked as ${newStatus}.`); await loadAppointments(); }
            else showAlert('Failed to update appointment status.');
        }
    }
});

function normalizeImageInput(raw) {
    let image = (raw || '').trim();
    if (!image) return '/banners/logo.png';
    if (!image.startsWith('http://') && !image.startsWith('https://') && !image.startsWith('/banners/') && !image.startsWith('/uploads/')) {
        return `/images/${image.replace(/^(\/?images\/)+/i, '').replace(/^\/+/, '')}`;
    }
    return image;
}

function collectVariantPayload(prefix, price, category, fallbackUnit) {
    const toggleEl = document.getElementById(`${prefix}enable-variants-toggle`);
    const isOil = category === 'cold-pressed-oil' || category === 'essential-oils';
    const enabled = toggleEl ? toggleEl.checked : isOil;
    if (!enabled) return [];

    const unit = document.getElementById(`${prefix}variant-unit`)?.value || fallbackUnit || (isOil ? 'ml' : 'g');
    const defaults = isOil ? [Math.round(price * 0.65), price, Math.round(price * 1.85)] : [price, 0, 0];
    const items = [];
    for (const idx of [1, 2, 3]) {
        const sizeVal = (document.getElementById(`${prefix}variant-size-${idx}`)?.value || '').trim();
        const rawPrice = parseFloat(document.getElementById(`${prefix}variant-price-${idx}`)?.value);
        const resolvedPrice = Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : (isOil ? defaults[idx - 1] : 0);
        if (sizeVal && resolvedPrice > 0) {
            items.push({ size: sizeVal, unit, price: resolvedPrice, originalPrice: resolvedPrice });
        }
    }
    return items;
}

document.getElementById('add-product-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const category = document.getElementById('product-category').value;
    const price = parseFloat(document.getElementById('product-price').value) || 0;
    const weightUnit = document.getElementById('product-weight-unit')?.value || 'g';
    const variants = collectVariantPayload('', price, category, weightUnit);
    const payload = {
        name: document.getElementById('product-name').value,
        price,
        weight: parseFloat(document.getElementById('product-weight').value) || 0,
        weightUnit,
        category,
        homeOrder: document.getElementById('product-home-order').value || null,
        featured: document.getElementById('product-featured').checked,
        image: normalizeImageInput(document.getElementById('product-image-filename').value),
        description: document.getElementById('product-description').value,
        variants
    };
    const res = await authFetch('/api/admin/products', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json();
    if (res.ok && data.success) {
        showAlert('Product added successfully!');
        e.target.reset();
        syncCategoryVariantDefaults(document.getElementById('product-category')?.value || 'dry-fruits', 'product-weight-unit', 'variant-unit', 'enable-variants-toggle', 'oil-variants-section');
        const addImgPreview = document.getElementById('product-image-preview-img');
        const addTextPreview = document.getElementById('product-image-preview-text');
        if (addImgPreview) { addImgPreview.src = ''; addImgPreview.style.display = 'none'; }
        if (addTextPreview) { addTextPreview.style.display = 'block'; addTextPreview.textContent = 'No Image'; }
        await loadProducts();
        showAdminContent('manage');
    } else showAlert(data.error || 'Failed to add product.');
});

document.getElementById('edit-product-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-product-id').value;
    const category = document.getElementById('edit-product-category').value;
    const price = parseFloat(document.getElementById('edit-product-price').value) || 0;
    const weightUnit = document.getElementById('edit-product-weight-unit')?.value || 'g';
    const variants = collectVariantPayload('edit-', price, category, weightUnit);
    const payload = {
        name: document.getElementById('edit-product-name').value,
        price,
        weight: parseFloat(document.getElementById('edit-product-weight').value) || 0,
        weightUnit,
        category,
        homeOrder: document.getElementById('edit-product-home-order').value || null,
        featured: document.getElementById('edit-product-featured').checked,
        image: normalizeImageInput(document.getElementById('edit-product-image-filename').value),
        description: document.getElementById('edit-product-description').value,
        variants
    };
    const res = await authFetch(`/api/admin/products/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json();
    if (res.ok && data.success) {
        showAlert('Product updated successfully!');
        editProductModalEl?.classList.add('hidden');
        await loadProducts();
        showAdminContent('manage');
    } else showAlert(data.error || 'Failed to update product.');
});

document.getElementById('bulk-add-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const file = document.getElementById('csv-file-input')?.files[0];
    const statusEl = document.getElementById('bulk-upload-status');
    if (!file) { showAlert('Please select a CSV file.'); return; }
    const reader = new FileReader();
    reader.onload = async (event) => {
        const lines = event.target.result.trim().split(/\r?\n/);
        if (lines.length < 2) { if (statusEl) { statusEl.textContent = 'CSV file is empty or has no data rows.'; statusEl.style.color = 'red'; } return; }
        const headers = lines[0].split(',').map(h => h.trim());
        const products = [];
        for (let i = 1; i < lines.length; i++) {
            const values = lines[i].split(',');
            if (values.length !== headers.length) continue;
            const p = {};
            for (let j = 0; j < headers.length; j++) p[headers[j]] = values[j].trim();
            const category = p.category;
            const price = parseFloat(p.price) || 0;
            let variants = [];
            if (category === 'cold-pressed-oil' || category === 'essential-oils') {
                variants = [
                    { size: '30ml', unit: 'ml', price: Math.round(price * 0.65), originalPrice: Math.round(price * 0.65) },
                    { size: '60ml', unit: 'ml', price, originalPrice: price },
                    { size: '120ml', unit: 'ml', price: Math.round(price * 1.85), originalPrice: Math.round(price * 1.85) }
                ];
            }
            products.push({ name: p.name, price, weight: parseInt(p.weight) || 0, category, description: p.description || '', image: `/images/${p.image_filename}`, variants });
        }
        const res = await authFetch('/api/admin/products/bulk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ products }) });
        const data = await res.json();
        if (res.ok) {
            if (statusEl) { statusEl.textContent = `${data.count} products added successfully!`; statusEl.style.color = 'green'; }
            e.target.reset();
            await loadProducts();
        } else if (statusEl) {
            statusEl.textContent = data.error || 'Failed to add products from CSV.';
            statusEl.style.color = 'red';
        }
    };
    reader.readAsText(file);
});

document.getElementById('discount-campaign-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        active: true,
        name: document.getElementById('campaign-name')?.value || 'Sale',
        scope: document.getElementById('campaign-scope')?.value || 'all',
        targetCategory: document.getElementById('campaign-category')?.value || '',
        markupPercent: parseFloat(document.getElementById('campaign-markup')?.value) || 0,
        discountPercent: parseFloat(document.getElementById('campaign-discount')?.value) || 0
    };
    const res = await authFetch('/api/admin/discounts/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json();
    if (res.ok && data.success) {
        if (!storeSettings) storeSettings = {};
        storeSettings.discountCampaign = data.discountCampaign;
        await loadProducts();
        renderDiscountCampaignPanel();
        showAlert(`Campaign "${payload.name}" applied! (+${payload.markupPercent}% increment, ${payload.discountPercent}% OFF)`);
    } else showAlert(data.error || 'Failed to apply discount campaign.');
});

document.getElementById('cms-announcement-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const announcementBar = {
        enabled: document.getElementById('cms-bar-enabled')?.checked !== false,
        text: document.getElementById('cms-bar-text')?.value || 'Free Shipping For Orders Above Rs.2000',
        backgroundColor: document.getElementById('cms-bar-bg')?.value || '#1f7a24',
        textColor: document.getElementById('cms-bar-color')?.value || '#ffffff',
        backgroundImage: document.getElementById('cms-bar-bg-image')?.value.trim() || ''
    };
    const res = await authFetch('/api/admin/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ announcementBar }) });
    const data = await res.json();
    if (res.ok && data.success) { storeSettings = data.settings; showAlert('Top announcement strip saved and published!'); }
    else showAlert(data.error || 'Failed to save announcement bar.');
});

document.getElementById('cms-store-config-form')?.addEventListener('submit', async (e) => {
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
    const res = await authFetch('/api/admin/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ storeConfig }) });
    const data = await res.json();
    if (res.ok && data.success) { storeSettings = data.settings; showAlert('Store details saved successfully!'); }
    else showAlert(data.error || 'Failed to save store details.');
});

// Boot Admin Session
document.addEventListener('DOMContentLoaded', async () => {
    try {
        const res = await authFetch('/api/auth/me');
        const auth = await res.json();
        if (!auth.authenticated || !['admin', 'superadmin'].includes(auth.user?.role)) {
            window.location.href = '/login?next=/admin';
            return;
        }
        currentUser = auth.user;
        const label = document.getElementById('admin-user-label');
        if (label) label.textContent = `${currentUser.name} (${currentUser.role})`;
        renderTabs();
        await refreshAllData();
        showAdminContent('orders');
    } catch {
        window.location.href = '/login?next=/admin';
    }
});
