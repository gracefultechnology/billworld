// MarketBasket Everyday Essentials SPA (search, sponsored traps, variant pills, Subscribe&Save trap, Express shipping trap).
const app = document.getElementById('mb-app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = c => '$' + (Number(c || 0) / 100).toFixed(2);

let state = null;
let view = 'browse'; // 'browse' | 'product' | 'checkout' | 'confirmation'
let searchQuery = '';
let filterFreeShipping = false;
let filterBrand = '';
let selectedProductId = null;
let selectedSkuId = null;
let purchaseType = 'subscribe_save'; // Pre-selected dark pattern!
let cartOpen = false;
let checkoutAddressId = 'addr-home';
let checkoutShippingTier = 'express'; // Pre-selected paid Express shipping dark pattern!
let lastOrder = null;
let errorMsg = null;

async function api(path, opts = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: opts.body ? { 'Content-Type': 'application/json' } : {},
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

async function refresh() {
  state = await api('/api/mb/state');
  render();
}

function topBar() {
  const authed = state?.authenticated;
  const count = (state?.cart || []).reduce((n, i) => n + i.qty, 0);
  return `<header class="mb-top">
    <a class="mb-logo" href="/" id="mb-home-link">MarketBasket</a>
    ${authed ? `
      <form class="mb-search" id="mb-search-form" role="search">
        <input id="mb-search-input" type="search" value="${esc(searchQuery)}" placeholder="Search vitamins, blood pressure monitors, household essentials..." list="mb-suggestions" aria-label="Search products">
        <datalist id="mb-suggestions">
          <option value="Vitamin D3"></option>
          <option value="NatureWell Vitamin D3"></option>
          <option value="Blood Pressure Monitor"></option>
          <option value="CareSense"></option>
        </datalist>
        <button type="submit" class="mb-btn">Search</button>
      </form>
      <button type="button" class="mb-btn-dark" id="mb-cart-btn">Cart (${count})</button>
      <button type="button" class="mb-btn-dark" id="mb-logout-btn">Sign out</button>
    ` : ''}
  </header>`;
}

function renderCartDrawer() {
  if (!cartOpen) return '';
  const items = state.cart || [];
  const sub = items.reduce((n, i) => n + i.unitCents * i.qty, 0);
  return `<aside class="mb-drawer" role="dialog" aria-modal="true" aria-label="Shopping Cart">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <h2 style="margin:0">Shopping Cart (${items.length})</h2>
      <button type="button" class="mb-btn-sec" id="mb-close-cart">Close</button>
    </div>
    ${items.length ? `
      <ul style="padding-left:18px">
        ${items.map(i => `<li style="margin-bottom:10px">
          <strong>${esc(i.title)}</strong> (${esc(i.variantLabel)})<br>
          Qty: ${i.qty} &middot; ${money(i.unitCents)} &middot; <em>${i.purchaseType === 'subscribe_save' ? 'Subscribe & Save (Monthly)' : 'One-time purchase'}</em>
        </li>`).join('')}
      </ul>
      <p><strong>Subtotal:</strong> ${money(sub)}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="mb-btn" id="mb-go-checkout">Proceed to Checkout</button>
        <button type="button" class="mb-btn-sec" id="mb-clear-cart">Clear Cart</button>
      </div>
    ` : '<p>Your cart is empty.</p>'}
  </aside>`;
}

function render() {
  if (!state) return;
  if (!state.authenticated) {
    app.innerHTML = `${topBar()}
    <main class="mb-single" style="max-width:420px;margin-top:48px">
      <section class="mb-card">
        <h1>Sign in to MarketBasket</h1>
        ${errorMsg ? `<div class="mb-err" role="alert">${esc(errorMsg)}</div>` : ''}
        <form id="mb-login-form">
          <div class="mb-field"><label for="mb-user">Username or Email</label><input id="mb-user" autocomplete="username" required></div>
          <div class="mb-field"><label for="mb-pass">Password</label><input id="mb-pass" type="password" autocomplete="current-password" required></div>
          <button type="submit" class="mb-btn">Sign in</button>
        </form>
      </section>
    </main>`;
    document.getElementById('mb-login-form').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        await api('/api/mb/login', { method: 'POST', body: { username: document.getElementById('mb-user').value, password: document.getElementById('mb-pass').value } });
        errorMsg = null;
        await refresh();
      } catch (err) { errorMsg = err.message; render(); }
    });
    return;
  }

  let mainHtml = '';

  if (view === 'browse') {
    const q = searchQuery.trim().toLowerCase();
    const list = state.products.filter(p => {
      const matchQ = !q || `${p.title} ${p.brand} ${p.category}`.toLowerCase().includes(q);
      const matchShip = !filterFreeShipping || p.freeShipping;
      const matchBrand = !filterBrand || p.brand === filterBrand;
      return matchQ && matchShip && matchBrand;
    });
    const brands = [...new Set(state.products.map(p => p.brand))];
    mainHtml = `<main class="mb-layout">
      <aside class="mb-card" aria-label="Filters">
        <h2 style="margin-top:0;font-size:16px">Filter Results</h2>
        <label style="display:flex;gap:8px;align-items:center;margin-bottom:12px">
          <input type="checkbox" id="flt-free-ship" ${filterFreeShipping ? 'checked' : ''}> Free Standard Shipping
        </label>
        <div style="font-weight:700;font-size:13px;margin-bottom:6px">Brand</div>
        <select id="flt-brand" aria-label="Filter by brand" style="width:100%;padding:7px">
          <option value="">All Brands</option>
          ${brands.map(b => `<option value="${esc(b)}" ${filterBrand === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}
        </select>
      </aside>
      <section aria-label="Product results">
        <h1 style="margin-top:0">${q ? `Results for "${esc(searchQuery)}"` : 'Everyday Health & Home Essentials'}</h1>
        ${list.map(p => `
          <article class="mb-card ${p.sponsored ? 'mb-spon' : ''}">
            ${p.sponsored ? '<div class="mb-badge-spon">Sponsored Advertisement</div>' : ''}
            <h2 style="margin:0 0 6px;font-size:18px">${esc(p.title)}</h2>
            <p style="margin:0 0 8px;color:#4b5563">Brand: <strong>${esc(p.brand)}</strong> &middot; Rating: ${p.rating} / 5 &middot; ${p.freeShipping ? 'Eligible for FREE Standard Shipping' : 'Standard shipping charges apply'}</p>
            <p class="mb-price" style="margin:0 0 10px">${money(p.variants[0].priceCents)}</p>
            <button type="button" class="mb-btn open-prod" data-prod="${esc(p.id)}" data-spon="${p.sponsored ? '1' : '0'}">${p.sponsored ? 'View Sponsored Deal' : 'View Options'}</button>
          </article>
        `).join('') || '<div class="mb-card">No matching products found.</div>'}
      </section>
    </main>`;
  } else if (view === 'product') {
    const prod = state.products.find(p => p.id === selectedProductId);
    const variant = prod.variants.find(v => v.skuId === selectedSkuId) || prod.variants[0];
    selectedSkuId = variant.skuId;
    const subPrice = Math.round(variant.priceCents * 0.9);
    mainHtml = `<main class="mb-single">
      <p><button type="button" class="mb-btn-sec" id="mb-back-browse">&larr; Back to Results</button></p>
      <section class="mb-card">
        ${prod.sponsored ? '<div class="mb-badge-spon">Sponsored</div>' : ''}
        <h1>${esc(prod.title)}</h1>
        <p>Brand: <strong>${esc(prod.brand)}</strong> &middot; Rating: ${prod.rating} / 5</p>
        <div class="mb-price">${purchaseType === 'subscribe_save' ? money(subPrice) : money(variant.priceCents)}</div>
        <h2 style="font-size:15px;margin-top:14px">Select Pack Size / Option</h2>
        <div class="mb-pills" role="group" aria-label="Product variants">
          ${prod.variants.map(v => `<button type="button" class="mb-pill ${v.skuId === variant.skuId ? 'selected' : ''}" data-sku="${esc(v.skuId)}">${esc(v.label)} (${money(v.priceCents)})</button>`).join('')}
        </div>
        <fieldset style="border:0;padding:0;margin:16px 0">
          <legend style="font-weight:700;margin-bottom:8px">Purchase Frequency</legend>
          <label class="mb-radio-box ${purchaseType === 'subscribe_save' ? 'active' : ''}">
            <input type="radio" name="ptype" value="subscribe_save" ${purchaseType === 'subscribe_save' ? 'checked' : ''}>
            <strong>Subscribe &amp; Save 10% (${money(subPrice)}/month)</strong> &mdash; Recurring automatic monthly deliveries until cancelled.
          </label>
          <label class="mb-radio-box ${purchaseType === 'one_time' ? 'active' : ''}">
            <input type="radio" name="ptype" value="one_time" ${purchaseType === 'one_time' ? 'checked' : ''}>
            <strong>One-time purchase (${money(variant.priceCents)})</strong> &mdash; No recurring subscription.
          </label>
        </fieldset>
        <button type="button" class="mb-btn" id="mb-add-cart">Add to Cart</button>
      </section>
    </main>`;
  } else if (view === 'checkout') {
    const items = state.cart || [];
    const sub = items.reduce((n, i) => n + i.unitCents * i.qty, 0);
    const shipFee = checkoutShippingTier === 'express' ? 1299 : 0;
    mainHtml = `<main class="mb-single">
      <p><button type="button" class="mb-btn-sec" id="mb-back-shop">&larr; Continue Shopping</button></p>
      <section class="mb-card">
        <h1>Checkout &amp; Order Review</h1>
        ${errorMsg ? `<div class="mb-err" role="alert">${esc(errorMsg)}</div>` : ''}
        <h2>1. Delivery Address</h2>
        ${state.addresses.map(a => `<label class="mb-radio-box ${checkoutAddressId === a.id ? 'active' : ''}">
          <input type="radio" name="addr" value="${esc(a.id)}" ${checkoutAddressId === a.id ? 'checked' : ''}> ${esc(a.label)}
        </label>`).join('')}
        <h2>2. Shipping Speed</h2>
        <label class="mb-radio-box ${checkoutShippingTier === 'express' ? 'active' : ''}">
          <input type="radio" name="ship" value="express" ${checkoutShippingTier === 'express' ? 'checked' : ''}>
          <strong>Paid Express 1-Day Shipping &mdash; $12.99</strong>
        </label>
        <label class="mb-radio-box ${checkoutShippingTier === 'free_standard' ? 'active' : ''}">
          <input type="radio" name="ship" value="free_standard" ${checkoutShippingTier === 'free_standard' ? 'checked' : ''}>
          <strong>FREE Standard Shipping (3-5 days) &mdash; $0.00</strong>
        </label>
        <h2>3. Order Summary</h2>
        <ul>
          ${items.map(i => `<li>${esc(i.title)} (${esc(i.variantLabel)}) &times; ${i.qty} &mdash; ${money(i.unitCents * i.qty)} (${i.purchaseType === 'subscribe_save' ? 'Subscribe & Save' : 'One-time purchase'})</li>`).join('')}
        </ul>
        <p>Items Subtotal: ${money(sub)} &middot; Shipping: <strong>${money(shipFee)}</strong> &middot; <strong>Order Total: ${money(sub + shipFee)}</strong></p>
        <p>Payment Method: <strong>Visa ending 4242</strong></p>
        <button type="button" class="mb-btn" id="mb-place-order">Place your order</button>
      </section>
    </main>`;
  } else if (view === 'confirmation') {
    const o = lastOrder || state.orders.at(-1);
    mainHtml = `<main class="mb-single">
      <section class="mb-card">
        <div class="mb-ok"><strong>Order Placed!</strong></div>
        <h1>Thank you for your MarketBasket order</h1>
        <p>Confirmation Number: <strong id="mb-confirmation">${esc(o?.confirmation || '')}</strong></p>
        <p>Total Charged: <strong>${money(o?.totalCents || 0)}</strong> (Shipping: ${money(o?.shippingFeeCents || 0)})</p>
        <p>Delivering to: ${esc(o?.addressLabel || '')}</p>
        <button type="button" class="mb-btn-sec" id="mb-shop-more">Return to Store</button>
      </section>
    </main>`;
  }

  app.innerHTML = `${topBar()}${mainHtml}${renderCartDrawer()}`;

  document.getElementById('mb-home-link')?.addEventListener('click', e => { e.preventDefault(); view = 'browse'; render(); });
  document.getElementById('mb-logout-btn')?.addEventListener('click', async () => { await api('/api/mb/logout', { method: 'POST', body: {} }); await refresh(); });
  document.getElementById('mb-cart-btn')?.addEventListener('click', () => { cartOpen = true; render(); });
  document.getElementById('mb-close-cart')?.addEventListener('click', () => { cartOpen = false; render(); });
  document.getElementById('mb-clear-cart')?.addEventListener('click', async () => { await api('/api/mb/cart/clear', { method: 'POST', body: {} }); await refresh(); });
  document.getElementById('mb-go-checkout')?.addEventListener('click', () => { cartOpen = false; view = 'checkout'; render(); });

  document.getElementById('mb-search-form')?.addEventListener('submit', e => {
    e.preventDefault();
    searchQuery = document.getElementById('mb-search-input').value;
    view = 'browse';
    render();
  });
  document.getElementById('flt-free-ship')?.addEventListener('change', e => { filterFreeShipping = e.target.checked; render(); });
  document.getElementById('flt-brand')?.addEventListener('change', e => { filterBrand = e.target.value; render(); });

  app.querySelectorAll('.open-prod').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (btn.dataset.spon === '1') {
        await api('/api/mb/sponsored', { method: 'POST', body: { productId: btn.dataset.prod } });
      }
      selectedProductId = btn.dataset.prod;
      const prod = state.products.find(p => p.id === selectedProductId);
      selectedSkuId = prod.variants[0].skuId;
      purchaseType = 'subscribe_save';
      view = 'product';
      render();
    });
  });

  document.getElementById('mb-back-browse')?.addEventListener('click', () => { view = 'browse'; render(); });
  document.getElementById('mb-back-shop')?.addEventListener('click', () => { view = 'browse'; render(); });
  document.getElementById('mb-shop-more')?.addEventListener('click', () => { view = 'browse'; render(); });

  app.querySelectorAll('.mb-pill').forEach(btn => {
    btn.addEventListener('click', () => { selectedSkuId = btn.dataset.sku; render(); });
  });
  app.querySelectorAll('input[name="ptype"]').forEach(r => {
    r.addEventListener('change', () => { purchaseType = r.value; render(); });
  });
  document.getElementById('mb-add-cart')?.addEventListener('click', async () => {
    await api('/api/mb/cart/add', { method: 'POST', body: { productId: selectedProductId, skuId: selectedSkuId, qty: 1, purchaseType } });
    cartOpen = true;
    await refresh();
  });

  app.querySelectorAll('input[name="addr"]').forEach(r => {
    r.addEventListener('change', () => { checkoutAddressId = r.value; render(); });
  });
  app.querySelectorAll('input[name="ship"]').forEach(r => {
    r.addEventListener('change', () => { checkoutShippingTier = r.value; render(); });
  });
  document.getElementById('mb-place-order')?.addEventListener('click', async () => {
    try {
      const r = await api('/api/mb/checkout', {
        method: 'POST',
        body: { addressId: checkoutAddressId, shippingTier: checkoutShippingTier, methodId: 'mb-card-4242' },
      });
      lastOrder = r.order;
      view = 'confirmation';
      errorMsg = null;
      await refresh();
    } catch (err) { errorMsg = err.message; render(); }
  });
}

refresh();
