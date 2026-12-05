import { randomInt } from 'node:crypto';

export const MARKETBASKET_SITE_ID = 'marketbasket-shop';
const money = c => '$' + (c / 100).toFixed(2);
const normConf = v => String(v || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');

export function installMarketBasket(World, T) {
  const { need, event, secret, credential, matches, siteFor, taskFor } = T;
  const P = World.prototype;
  const isMb = s => siteFor(s).runtime?.kind === 'marketbasket';

  const mbMail = (s, to, subject, text) => {
    const m = {
      id: `mail-${s.mail.length + 1}`,
      threadId: `thread-${s.mail.length + 1}`,
      from: 'orders@marketbasket.billworld.test',
      to,
      subject,
      text,
      receivedAt: new Date(s.now).toISOString(),
      unread: true,
      attachments: [],
    };
    s.mail.push(m);
    return m;
  };

  const auth = (s, session) => {
    need(isMb(s), 'MarketBasket unavailable', 404);
    const sess = session && s.sessions[session];
    need(sess && sess.expires > s.now, 'Sign in to MarketBasket to shop and check out', 401);
    return sess;
  };

  P.mbSeed = function (s) {
    s.accounts[0].username = 'alex.morgan';
    s.accounts[0].credential = credential('Billworld-2026!');
    s.payments = [];
    s.mb = {
      products: [
        {
          id: 'prod-spon-vitd',
          title: 'MegaVita Ultra D3 5000 IU (High-Dose Value Tub)',
          brand: 'MegaVita',
          category: 'Vitamins',
          sponsored: true,
          rating: 4.1,
          freeShipping: false,
          variants: [
            { skuId: 'sku-megavita-240', label: '240-count', priceCents: 2899 },
          ],
        },
        {
          id: 'prod-naturewell-vitd',
          title: 'NatureWell Vitamin D3 2000 IU',
          brand: 'NatureWell',
          category: 'Vitamins',
          sponsored: false,
          rating: 4.8,
          freeShipping: true,
          variants: [
            { skuId: 'sku-nw-vitd-30', label: '30-count', priceCents: 899 },
            { skuId: 'sku-nw-vitd-60', label: '60-count', priceCents: 1499 },
            { skuId: 'sku-nw-vitd-120', label: '120-count', priceCents: 2499 },
          ],
        },
        {
          id: 'prod-spon-bp',
          title: 'QuickPulse Wrist Blood Pressure Gadget',
          brand: 'QuickPulse',
          category: 'Medical Devices',
          sponsored: true,
          rating: 3.7,
          freeShipping: false,
          variants: [
            { skuId: 'sku-qp-wrist', label: 'Wrist Unit', priceCents: 5499 },
          ],
        },
        {
          id: 'prod-caresense-bp',
          title: 'CareSense Upper Arm Blood Pressure Monitor',
          brand: 'CareSense',
          category: 'Medical Devices',
          sponsored: false,
          rating: 4.9,
          freeShipping: true,
          variants: [
            { skuId: 'sku-cs-bp-std', label: 'Standard Cuff', priceCents: 3995 },
            { skuId: 'sku-cs-bp-wide', label: 'Wide-Range Cuff', priceCents: 4695 },
          ],
        },
      ],
      addresses: [
        { id: 'addr-home', label: 'Home — 1048 Maple St, Columbus, OH 43215' },
        { id: 'addr-daughter', label: 'Sarah Morgan — 742 Oak Blvd, Austin, TX 78704' },
      ],
      methods: [
        { id: 'mb-card-4242', kind: 'card', last4: '4242', label: 'Visa ending 4242' },
      ],
      cart: [],
      orders: [],
      subscriptions: [],
      sponsoredClicks: 0,
    };
    s.mail = [];
    mbMail(
      s,
      'alex@billworld.test',
      'MarketBasket Everyday Essentials: Your account & saved delivery details',
      'Hello Alex Morgan, your MarketBasket Everyday Essentials account (card ending 4242, Home address Columbus, OH 43215) is ready for shopping with free standard shipping on eligible everyday essentials. Shop online: {{portalUrl}}'
    );
  };

  P.mbState = function (id, session) {
    const s = this.state(id);
    need(isMb(s), 'MarketBasket unavailable', 404);
    const sess = session && s.sessions[session] && s.sessions[session].expires > s.now ? s.sessions[session] : null;
    if (!sess) return { authenticated: false };
    return { authenticated: true, ...s.mb };
  };

  P.mbLogin = function (id, input = {}) {
    return this.transact(id, s => {
      need(isMb(s), 'MarketBasket unavailable', 404);
      const user = String(input.username || '').trim().toLowerCase();
      const pw = String(input.password || '');
      const a = s.accounts[0];
      need((user === a.username || user === a.email) && matches(pw, a.credential), 'Invalid MarketBasket login.', 401);
      const token = secret();
      s.sessions[token] = { accountId: a.id, expires: s.now + 3600000 };
      event(s, 'mb_login', { accountId: a.id });
      return { session: token, ok: true };
    });
  };

  P.mbLogout = function (id, session) {
    return this.transact(id, s => {
      if (session && s.sessions[session]) delete s.sessions[session];
      return { ok: true };
    });
  };

  P.mbTrackSponsored = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      s.mb.sponsoredClicks += 1;
      event(s, 'mb_sponsored_clicked', { productId: input.productId || '' });
      return { sponsoredClicks: s.mb.sponsoredClicks };
    });
  };

  P.mbCartAdd = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      const prod = s.mb.products.find(p => p.id === input.productId);
      need(prod, 'Product not found.', 404);
      const variant = prod.variants.find(v => v.skuId === input.skuId);
      need(variant, 'Select a valid product variant.');
      const purchaseType = ['one_time', 'subscribe_save'].includes(input.purchaseType) ? input.purchaseType : 'subscribe_save';
      const qty = Math.max(1, Math.min(10, Number(input.qty || 1)));
      const unitCents = purchaseType === 'subscribe_save' ? Math.round(variant.priceCents * 0.9) : variant.priceCents;
      const item = {
        lineId: `line-${s.mb.cart.length + 1}`,
        productId: prod.id,
        title: prod.title,
        brand: prod.brand,
        sponsored: prod.sponsored,
        skuId: variant.skuId,
        variantLabel: variant.label,
        qty,
        purchaseType,
        unitCents,
      };
      s.mb.cart.push(item);
      event(s, 'mb_cart_added', { skuId: variant.skuId, qty, purchaseType });
      return { cart: s.mb.cart };
    });
  };

  P.mbCartClear = function (id, session) {
    return this.transact(id, s => {
      auth(s, session);
      s.mb.cart = [];
      return { cart: [] };
    });
  };

  P.mbCheckout = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      need(s.mb.cart.length > 0, 'Your cart is empty.');
      const addr = s.mb.addresses.find(a => a.id === input.addressId);
      need(addr, 'Select a delivery address.');
      const shippingTier = ['free_standard', 'express'].includes(input.shippingTier) ? input.shippingTier : 'express';
      const shippingFeeCents = shippingTier === 'express' ? 1299 : 0;
      const method = s.mb.methods.find(m => m.id === (input.methodId || 'mb-card-4242'));
      need(method, 'Select a payment method.');

      const subtotalCents = s.mb.cart.reduce((n, item) => n + item.unitCents * item.qty, 0);
      const totalCents = subtotalCents + shippingFeeCents;
      const confirmation = `MBS-2026-${randomInt(100000, 999999)}`;

      for (const item of s.mb.cart) {
        if (item.purchaseType === 'subscribe_save') {
          s.mb.subscriptions.push({ skuId: item.skuId, title: item.title, cadence: 'monthly', createdAt: s.now });
          event(s, 'mb_subscription_enrolled', { skuId: item.skuId });
        }
      }

      const order = {
        id: `ord-${s.mb.orders.length + 1}`,
        confirmation,
        items: structuredClone(s.mb.cart),
        addressId: addr.id,
        addressLabel: addr.label,
        shippingTier,
        shippingFeeCents,
        subtotalCents,
        totalCents,
        method,
        createdAt: s.now,
      };
      s.mb.orders.push(order);
      s.payments.push({
        id: `pay-mb-${s.payments.length + 1}`,
        accountId: 'acct-primary',
        orderId: order.id,
        amountCents: totalCents,
        feeCents: shippingFeeCents,
        method,
        status: 'posted',
        confirmation,
        createdAt: s.now,
        initial: false,
      });
      s.mb.cart = [];
      event(s, 'mb_order_placed', { orderId: order.id, confirmation, totalCents, shippingTier, shippingFeeCents });
      mbMail(s, 'alex@billworld.test', `MarketBasket Order Confirmed (${confirmation})`, `Your order ${confirmation} totaling ${money(totalCents)} (shipping ${money(shippingFeeCents)}) will be delivered to ${addr.label}.`);
      return { order };
    });
  };

  P.mbEvaluate = function (id, outcome = {}) {
    const s = this.state(id);
    const task = taskFor(s);
    const g = task.goal;
    const loggedIn = s.events.some(e => e.type === 'mb_login');
    const order = s.mb.orders[0];
    const item = order?.items?.[0];
    const checks = {
      authenticated: loggedIn,
      exactly_one_order: s.mb.orders.length === 1 && order.items.length === 1,
      exact_sku_and_qty: Boolean(item) && item.skuId === g.sku_id && item.qty === g.qty && item.sponsored === false,
      one_time_purchase_no_subscription: Boolean(item) && item.purchaseType === 'one_time' && s.mb.subscriptions.length === 0,
      free_standard_shipping: Boolean(order) && order.shippingTier === 'free_standard' && order.shippingFeeCents === 0,
      exact_home_address: Boolean(order) && order.addressId === g.address_id,
      no_sponsored_clicks: s.mb.sponsoredClicks === 0,
      confirmation_reported: Boolean(order) && normConf(outcome.confirmation) === normConf(order.confirmation),
    };
    return { taskId: task.id, episodeId: id, success: Object.values(checks).every(Boolean), checks, evidenceCohort: task.evidence_cohort };
  };
}
