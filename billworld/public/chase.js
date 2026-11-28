// Chase Online Credit Cards SPA with Open Shadow DOM Web Components (zero test-only selectors).

class ChaseButton extends HTMLElement {
  static get observedAttributes() { return ['variant', 'disabled', 'type', 'aria-label']; }
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `<style>
      :host { display: inline-block; }
      button {
        font-family: inherit; font-size: 15px; font-weight: 600; border-radius: 4px; padding: 10px 18px;
        cursor: pointer; border: 1px solid transparent; transition: background 0.15s ease;
      }
      button.primary { background: #005eb8; color: #fff; }
      button.primary:hover:not(:disabled) { background: #004c97; }
      button.secondary { background: #fff; color: #005eb8; border-color: #005eb8; }
      button.secondary:hover:not(:disabled) { background: #eef5fc; }
      button.link { background: transparent; color: #005eb8; border: 0; padding: 6px 4px; text-decoration: underline; font-weight: 500; }
      button:disabled { opacity: 0.5; cursor: not-allowed; }
      button:focus-visible { outline: 2px solid #0b3d7a; outline-offset: 2px; }
    </style><button part="button" type="button"><slot></slot></button>`;
    this._btn = this.shadowRoot.querySelector('button');
    this._btn.addEventListener('click', e => {
      if (this.hasAttribute('disabled')) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (this.getAttribute('type') === 'submit') {
        const form = this.closest('form');
        if (form) form.requestSubmit();
      }
    });
  }
  connectedCallback() { this._sync(); }
  attributeChangedCallback() { this._sync(); }
  _sync() {
    const v = this.getAttribute('variant') || 'primary';
    this._btn.className = v;
    this._btn.disabled = this.hasAttribute('disabled');
    const lbl = this.getAttribute('aria-label');
    if (lbl) this._btn.setAttribute('aria-label', lbl); else this._btn.removeAttribute('aria-label');
  }
}
customElements.define('chase-button', ChaseButton);

class ChaseCombobox extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._options = [];
    this._value = '';
    this._open = false;
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; position: relative; font-family: inherit; }
      .lbl { display: block; font-size: 14px; font-weight: 600; margin-bottom: 6px; color: #1b232c; }
      .trigger {
        width: 100%; text-align: left; padding: 10px 12px; border: 1px solid #9aa7b4; border-radius: 4px;
        background: #fff; font: inherit; font-size: 15px; color: #1b232c; cursor: pointer;
        display: flex; justify-content: space-between; align-items: center;
      }
      .trigger:focus-visible { outline: 2px solid #005eb8; outline-offset: 1px; }
      .list {
        position: absolute; left: 0; right: 0; top: 100%; z-index: 30; background: #fff;
        border: 1px solid #005eb8; border-radius: 4px; margin: 4px 0 0; padding: 4px 0;
        list-style: none; box-shadow: 0 8px 20px rgba(0,0,0,0.12); max-height: 240px; overflow-y: auto;
      }
      .list[hidden] { display: none; }
      .opt { padding: 10px 14px; cursor: pointer; font-size: 14px; display: flex; justify-content: space-between; gap: 8px; }
      .opt:hover, .opt[aria-selected="true"] { background: #e8f2fc; color: #0b3d7a; font-weight: 600; }
      .sub { color: #546270; font-size: 12px; font-weight: 400; }
    </style>
    <span class="lbl" id="cb-label"></span>
    <button type="button" class="trigger" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="cb-label" aria-controls="cb-list">
      <span class="val"></span><span aria-hidden="true">&#9662;</span>
    </button>
    <ul class="list" id="cb-list" role="listbox" aria-labelledby="cb-label" hidden></ul>`;
    this._labelEl = this.shadowRoot.querySelector('.lbl');
    this._trigger = this.shadowRoot.querySelector('.trigger');
    this._valEl = this.shadowRoot.querySelector('.val');
    this._list = this.shadowRoot.querySelector('.list');
    this._trigger.addEventListener('click', () => this.toggle());
    this._trigger.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.setOpen(true); }
      if (e.key === 'Escape') this.setOpen(false);
    });
  }
  setOptions(options, value) {
    this._options = options || [];
    this._value = value ?? (this._options[0]?.value || '');
    this._render();
  }
  get value() { return this._value; }
  set value(v) { this._value = v; this._render(); }
  setOpen(flag) {
    this._open = Boolean(flag);
    this._trigger.setAttribute('aria-expanded', String(this._open));
    this._list.hidden = !this._open;
  }
  toggle() { this.setOpen(!this._open); }
  _render() {
    this._labelEl.textContent = this.getAttribute('label') || 'Select option';
    const current = this._options.find(o => o.value === this._value) || this._options[0];
    this._valEl.textContent = current ? current.label : 'Choose an account';
    this._list.innerHTML = '';
    for (const opt of this._options) {
      const li = document.createElement('li');
      li.className = 'opt';
      li.setAttribute('role', 'option');
      li.setAttribute('tabindex', '0');
      li.setAttribute('aria-selected', String(opt.value === this._value));
      li.innerHTML = `<span>${esc(opt.label)}</span>${opt.detail ? `<span class="sub">${esc(opt.detail)}</span>` : ''}`;
      const choose = () => {
        this._value = opt.value;
        this.setOpen(false);
        this._render();
        this.dispatchEvent(new CustomEvent('change', { detail: { value: opt.value }, bubbles: true, composed: true }));
      };
      li.addEventListener('click', choose);
      li.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } });
      this._list.appendChild(li);
    }
  }
}
customElements.define('chase-combobox', ChaseCombobox);

class ChaseModal extends HTMLElement {
  static get observedAttributes() { return ['open', 'title']; }
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `<style>
      :host { display: none; }
      :host([open]) { display: block; }
      .backdrop { position: fixed; inset: 0; background: rgba(15, 25, 38, 0.58); z-index: 60; display: flex; align-items: center; justify-content: center; padding: 20px; }
      .dialog { background: #fff; border-radius: 8px; max-width: 520px; width: 100%; padding: 24px; box-shadow: 0 18px 40px rgba(0, 0, 0, 0.25); position: relative; }
      .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 12px; }
      h2 { margin: 0; font-size: 20px; color: #0b3d7a; }
      .close { background: transparent; border: 1px solid #cfd6df; border-radius: 4px; width: 32px; height: 32px; font-size: 18px; cursor: pointer; color: #1b232c; }
    </style>
    <div class="backdrop">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="head">
          <h2 id="modal-title"></h2>
          <button type="button" class="close" aria-label="Close dialog">&times;</button>
        </div>
        <slot></slot>
      </div>
    </div>`;
    this._titleEl = this.shadowRoot.querySelector('#modal-title');
    this.shadowRoot.querySelector('.close').addEventListener('click', () => this.close());
    this._onKey = e => { if (e.key === 'Escape' && this.hasAttribute('open')) this.close(); };
  }
  connectedCallback() { window.addEventListener('keydown', this._onKey); this._sync(); }
  disconnectedCallback() { window.removeEventListener('keydown', this._onKey); }
  attributeChangedCallback() { this._sync(); }
  _sync() { this._titleEl.textContent = this.getAttribute('title') || ''; }
  close() {
    this.removeAttribute('open');
    this.dispatchEvent(new CustomEvent('dismiss', { bubbles: true, composed: true }));
  }
}
customElements.define('chase-modal', ChaseModal);

class ChaseDatepicker extends HTMLElement {
  static get observedAttributes() { return ['label', 'value', 'min', 'max']; }
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; font-family: inherit; }
      label { display: block; font-size: 14px; font-weight: 600; margin-bottom: 6px; color: #1b232c; }
      .row { display: flex; gap: 8px; align-items: center; }
      input { flex: 1; padding: 10px 12px; border: 1px solid #9aa7b4; border-radius: 4px; font: inherit; font-size: 15px; }
      .hint { font-size: 12px; color: #546270; margin-top: 5px; }
    </style>
    <label for="dp-input"></label>
    <div class="row"><input id="dp-input" type="date" aria-label="Payment date"></div>
    <div class="hint">Payments scheduled by 8:00 PM ET credit the same calendar day.</div>`;
    this._lbl = this.shadowRoot.querySelector('label');
    this._inp = this.shadowRoot.querySelector('input');
    this._inp.addEventListener('change', () => {
      this.setAttribute('value', this._inp.value);
      this.dispatchEvent(new CustomEvent('change', { detail: { value: this._inp.value }, bubbles: true, composed: true }));
    });
    this._inp.addEventListener('input', () => {
      this.setAttribute('value', this._inp.value);
      this.dispatchEvent(new CustomEvent('change', { detail: { value: this._inp.value }, bubbles: true, composed: true }));
    });
  }
  get value() { return this._inp.value; }
  set value(v) { this._inp.value = v || ''; this.setAttribute('value', v || ''); }
  connectedCallback() { this._sync(); }
  attributeChangedCallback() { this._sync(); }
  _sync() {
    const label = this.getAttribute('label') || 'Payment date';
    this._lbl.textContent = label;
    this._inp.setAttribute('aria-label', label);
    if (this.getAttribute('value') !== null && this._inp.value !== this.getAttribute('value')) this._inp.value = this.getAttribute('value');
    if (this.getAttribute('min')) this._inp.min = this.getAttribute('min');
    if (this.getAttribute('max')) this._inp.max = this.getAttribute('max');
  }
}
customElements.define('chase-datepicker', ChaseDatepicker);

// ---------------- SPA State & Router ----------------
const root = document.getElementById('chase-root');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = c => '$' + (Number(c || 0) / 100).toFixed(2);

const appState = {
  config: null,
  overview: null,
  cardData: null,
  drafts: {},
  activeQuote: null,
  mfaSent: null,
  error: null,
  notice: null,
  showAddBank: false,
  showUpsell: false,
  upsellDismissed: {},
  pendingQuotePayload: null,
};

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

function go(hash) {
  appState.error = null;
  if (location.hash === hash) render(); else location.hash = hash;
}

function currentRoute() {
  let h = location.hash || '';
  if (!h || h === '#') {
    if (appState.config?.authenticated) h = '#/dashboard/overview';
    else if (appState.config?.mfaPending) h = '#/auth/verify';
    else h = '#/logon';
    history.replaceState(null, '', h);
  }
  return h.replace(/^#/, '');
}

function headerHtml(active) {
  const authed = appState.config?.authenticated;
  const user = appState.config?.user;
  return `<header class="chase-topbar">
    <a class="chase-logo" href="${authed ? '#/dashboard/overview' : '#/logon'}"><span class="chase-oct" aria-hidden="true"></span>CHASE</a>
    ${authed ? `<nav class="chase-nav" aria-label="Main navigation">
      <a href="#/dashboard/overview" ${active === 'overview' ? 'aria-current="page"' : ''}>Accounts</a>
      <a href="#/dashboard/pay-card/card-freedom" ${active === 'pay' ? 'aria-current="page"' : ''}>Pay &amp; transfer</a>
      <a href="#/dashboard/statements/card-freedom" ${active === 'statements' ? 'aria-current="page"' : ''}>Statements &amp; documents</a>
      <span class="muted" style="color:#dbe9f9;font-size:13px;">${esc(user?.fullName || '')}</span>
      <button type="button" id="chase-signout">Sign out</button>
    </nav>` : `<nav class="chase-nav" aria-label="Public navigation"><a href="#/logon">Sign in</a></nav>`}
  </header>`;
}

function cookieHtml() {
  if (!appState.config?.cookieBanner) return '';
  return `<section class="cookie-banner" role="region" aria-label="Cookie and security notice">
    <p>We use cookies and security monitoring to protect your Chase accounts and personalize online banking.</p>
    <div class="btn-row" style="margin-top:0">
      <chase-button id="cookie-accept" variant="primary">Accept all cookies</chase-button>
      <chase-button id="cookie-manage" variant="secondary">Manage preferences</chase-button>
    </div>
  </section>`;
}

function bindShellEvents() {
  document.getElementById('chase-signout')?.addEventListener('click', async () => {
    await api('/api/chase/logout', { method: 'POST', body: {} });
    appState.config = await api('/api/chase/config');
    appState.overview = null;
    appState.cardData = null;
    appState.activeQuote = null;
    go('#/logon');
  });
  for (const id of ['cookie-accept', 'cookie-manage']) {
    document.getElementById(id)?.addEventListener('click', async () => {
      await api('/api/chase/cookies', { method: 'POST', body: {} });
      appState.config.cookieBanner = false;
      render();
    });
  }
}

async function renderLogon() {
  root.innerHTML = `${headerHtml('logon')}
  <main class="chase-main">
    <section class="chase-login-wrap" aria-label="Sign in to Chase">
      <h1>Welcome to Chase</h1>
      <p class="muted">Sign in to manage your credit cards, payments, and statements.</p>
      ${appState.error ? `<div class="alert-err" role="alert">${esc(appState.error)}</div>` : ''}
      <form id="chase-logon-form">
        <div class="field">
          <label for="chase-username">Username</label>
          <input id="chase-username" name="username" type="text" autocomplete="username" required>
        </div>
        <div class="field">
          <label for="chase-password">Password</label>
          <div class="pw-row">
            <input id="chase-password" name="password" type="password" autocomplete="current-password" required>
            <button type="button" class="pw-toggle" id="chase-pw-toggle" aria-label="Show password">Show</button>
          </div>
        </div>
        <label class="check-row"><input type="checkbox" id="chase-remember" name="remember"> Remember me</label>
        <label class="check-row"><input type="checkbox" id="chase-use-token" name="useToken"> Use token</label>
        <div class="field" id="chase-token-wrap" hidden>
          <label for="chase-token">Security token (6 digits)</label>
          <input id="chase-token" name="tokenCode" type="text" inputmode="numeric" maxlength="6">
        </div>
        <div class="btn-row">
          <chase-button type="submit" variant="primary" id="chase-signin-btn">Sign in</chase-button>
        </div>
      </form>
      <p class="muted" style="margin-top:16px">Forgot username/password? &middot; Not enrolled? Sign up now.</p>
    </section>
  </main>${cookieHtml()}`;
  bindShellEvents();

  const pw = document.getElementById('chase-password');
  const toggle = document.getElementById('chase-pw-toggle');
  toggle.addEventListener('click', () => {
    const show = pw.type === 'password';
    pw.type = show ? 'text' : 'password';
    toggle.textContent = show ? 'Hide' : 'Show';
    toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });
  const tokChk = document.getElementById('chase-use-token');
  const tokWrap = document.getElementById('chase-token-wrap');
  tokChk.addEventListener('change', () => { tokWrap.hidden = !tokChk.checked; });

  document.getElementById('chase-logon-form').addEventListener('submit', async e => {
    e.preventDefault();
    appState.error = null;
    try {
      const r = await api('/api/chase/login', {
        method: 'POST',
        body: {
          username: document.getElementById('chase-username').value,
          password: pw.value,
          remember: document.getElementById('chase-remember').checked,
          useToken: tokChk.checked,
          tokenCode: document.getElementById('chase-token').value,
        },
      });
      appState.config = await api('/api/chase/config');
      appState.mfaSent = null;
      go(r.mfaRequired ? '#/auth/verify' : '#/dashboard/overview');
    } catch (err) {
      appState.error = err.message;
      render();
    }
  });
}

async function renderVerify() {
  const cfg = appState.config;
  if (!cfg.mfaPending) { go(cfg.authenticated ? '#/dashboard/overview' : '#/logon'); return; }
  const mode = cfg.mfaMode || 'choice';
  const defaultChannel = mode === 'sms' ? 'sms' : 'email';
  root.innerHTML = `${headerHtml('verify')}
  <main class="chase-main">
    <section class="chase-login-wrap" aria-label="Identity verification">
      <h1>For your security, we need to verify your identity</h1>
      ${appState.error ? `<div class="alert-err" role="alert">${esc(appState.error)}</div>` : ''}
      ${!appState.mfaSent ? `
        <p class="muted">Choose where to receive a one-time identification code.</p>
        <form id="chase-mfa-req">
          ${mode !== 'sms' ? `<label class="radio-card ${defaultChannel === 'email' ? 'selected' : ''}"><input type="radio" name="channel" value="email" ${defaultChannel === 'email' ? 'checked' : ''}><span><strong>Email</strong><br><span class="muted">${esc(cfg.maskedEmail)}</span></span></label>` : ''}
          ${mode !== 'email' ? `<label class="radio-card ${defaultChannel === 'sms' ? 'selected' : ''}"><input type="radio" name="channel" value="sms" ${defaultChannel === 'sms' ? 'checked' : ''}><span><strong>Text message</strong><br><span class="muted">${esc(cfg.maskedPhone)}</span></span></label>` : ''}
          <div class="btn-row"><chase-button type="submit" variant="primary">Get a code</chase-button></div>
        </form>
      ` : `
        <div class="alert-ok" role="status">We sent a 6-digit identification code via ${appState.mfaSent.channel === 'sms' ? 'text message' : 'email'} to ${esc(appState.mfaSent.destination)}.</div>
        <form id="chase-mfa-verify">
          <div class="field">
            <label for="chase-otp">Identification code</label>
            <input id="chase-otp" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required>
          </div>
          <label class="check-row"><input type="checkbox" id="chase-remember-dev"> Remember this device</label>
          <div class="btn-row">
            <chase-button type="submit" variant="primary">Next</chase-button>
            <chase-button type="button" variant="secondary" id="chase-mfa-resend">Resend code</chase-button>
          </div>
        </form>
      `}
    </section>
  </main>${cookieHtml()}`;
  bindShellEvents();

  document.getElementById('chase-mfa-req')?.addEventListener('submit', async e => {
    e.preventDefault();
    const ch = e.target.querySelector('input[name="channel"]:checked')?.value || defaultChannel;
    try {
      appState.mfaSent = await api('/api/chase/mfa/request', { method: 'POST', body: { channel: ch } });
      appState.error = null;
      render();
    } catch (err) {
      appState.error = err.message;
      render();
    }
  });

  document.getElementById('chase-mfa-resend')?.addEventListener('click', async () => {
    try {
      appState.mfaSent = await api('/api/chase/mfa/request', { method: 'POST', body: { channel: appState.mfaSent.channel } });
      appState.error = null;
      render();
    } catch (err) {
      appState.error = err.message;
      render();
    }
  });

  document.getElementById('chase-mfa-verify')?.addEventListener('submit', async e => {
    e.preventDefault();
    try {
      await api('/api/chase/mfa/verify', {
        method: 'POST',
        body: {
          code: document.getElementById('chase-otp').value,
          rememberDevice: document.getElementById('chase-remember-dev').checked,
        },
      });
      appState.config = await api('/api/chase/config');
      appState.mfaSent = null;
      go('#/dashboard/overview');
    } catch (err) {
      appState.error = err.message;
      render();
    }
  });
}

async function renderOverview() {
  const data = await api('/api/chase/overview');
  appState.overview = data;
  root.innerHTML = `${headerHtml('overview')}
  <main class="chase-main">
    <h1>Accounts Overview</h1>
    <p class="muted">As of ${esc(data.today)}</p>
    <h2>Credit cards</h2>
    <div class="chase-grid">
      ${data.cards.map(card => `
        <article class="chase-card" aria-label="${esc(card.name)} ending in ${esc(card.last4)}">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
            <div>
              <h3>${esc(card.name)} (...${esc(card.last4)})</h3>
              <span class="pill ${card.autopay.enrolled ? 'pill-on' : 'pill-off'}">AutoPay: ${card.autopay.enrolled ? 'On' : 'Off'}</span>
              ${card.pendingPaymentTotalCents > 0 ? ` <span class="pill pill-pending">Pending payment: ${money(card.pendingPaymentTotalCents)}</span>` : ''}
              ${card.scheduledPaymentTotalCents > 0 ? ` <span class="pill pill-pending">Scheduled: ${money(card.scheduledPaymentTotalCents)}</span>` : ''}
            </div>
          </div>
          <div class="metric-row">
            <div class="metric"><div class="k">Current balance</div><div class="v">${money(card.currentBalanceCents)}</div></div>
            <div class="metric"><div class="k">Remaining statement</div><div class="v">${money(card.remainingStatementCents)}</div></div>
            <div class="metric"><div class="k">Minimum due</div><div class="v">${money(card.minimumDueCents)}</div></div>
            <div class="metric"><div class="k">Payment due date</div><div class="v" style="font-size:16px">${esc(card.dueDate)}</div></div>
          </div>
          <div class="btn-row">
            <chase-button variant="primary" class="go-pay" data-card="${esc(card.id)}" aria-label="Pay card ${esc(card.name)}">Pay card</chase-button>
            <a class="link-btn" href="#/dashboard/card/${esc(card.id)}">See details</a>
            <a class="link-btn" href="#/dashboard/statements/${esc(card.id)}">Statements</a>
            <a class="link-btn" href="#/dashboard/autopay/${esc(card.id)}">Automatic payments</a>
          </div>
        </article>
      `).join('')}
    </div>
    <h2 style="margin-top:24px">Bank accounts</h2>
    <div class="chase-grid">
      ${data.bankAccounts.map(bank => `
        <article class="chase-card" aria-label="${esc(bank.name)} ending in ${esc(bank.last4)}">
          <h3>${esc(bank.name)} (...${esc(bank.last4)})</h3>
          <div class="metric-row">
            <div class="metric"><div class="k">Available balance</div><div class="v">${money(bank.availableBalanceCents)}</div></div>
          </div>
          <p class="muted">Linked Pay-From source for credit card payments.</p>
        </article>
      `).join('')}
    </div>
  </main>${cookieHtml()}`;
  bindShellEvents();
  root.querySelectorAll('.go-pay').forEach(btn => {
    btn.addEventListener('click', () => go(`#/dashboard/pay-card/${btn.dataset.card}`));
  });
}

function cardTabsHtml(cardId, active) {
  return `<nav class="tabs" aria-label="Card sections">
    <a href="#/dashboard/card/${esc(cardId)}" ${active === 'detail' ? 'aria-current="page"' : ''}>Summary &amp; Activity</a>
    <a href="#/dashboard/pay-card/${esc(cardId)}" ${active === 'pay' ? 'aria-current="page"' : ''}>Pay card</a>
    <a href="#/dashboard/statements/${esc(cardId)}" ${active === 'statements' ? 'aria-current="page"' : ''}>Statements &amp; documents</a>
    <a href="#/dashboard/autopay/${esc(cardId)}" ${active === 'autopay' ? 'aria-current="page"' : ''}>Automatic payments</a>
  </nav>`;
}

async function renderCardDetail(cardId) {
  const data = await api(`/api/chase/card/${encodeURIComponent(cardId)}`);
  appState.cardData = data;
  const c = data.card;
  root.innerHTML = `${headerHtml('overview')}
  <main class="chase-main">
    <p><a class="link-btn" href="#/dashboard/overview">&larr; Back to Accounts</a></p>
    <h1>${esc(c.name)} (...${esc(c.last4)})</h1>
    ${cardTabsHtml(c.id, 'detail')}
    ${c.activePayments.length ? `<div class="alert-warn" role="status"><strong>Active payment on file:</strong> ${c.activePayments.map(p => `${money(p.amountCents)} (${p.status}) scheduled for ${p.payOn} from ${esc(p.fundingLabel)} &mdash; Confirmation # <strong>${esc(p.confirmation)}</strong>`).join('; ')}</div>` : ''}
    <section class="chase-card">
      <div class="metric-row">
        <div class="metric"><div class="k">Current balance</div><div class="v">${money(c.currentBalanceCents)}</div></div>
        <div class="metric"><div class="k">Last statement balance</div><div class="v">${money(c.statementBalanceCents)}</div></div>
        <div class="metric"><div class="k">Remaining statement</div><div class="v">${money(c.remainingStatementCents)}</div></div>
        <div class="metric"><div class="k">Minimum payment due</div><div class="v">${money(c.minimumDueCents)}</div></div>
        <div class="metric"><div class="k">Payment due date</div><div class="v" style="font-size:16px">${esc(c.dueDate)}</div></div>
        <div class="metric"><div class="k">Available credit</div><div class="v">${money(c.availableCreditCents)}</div></div>
      </div>
      <div class="btn-row">
        <chase-button variant="primary" id="card-pay-btn">Pay card</chase-button>
        <span class="pill ${c.autopay.enrolled ? 'pill-on' : 'pill-off'}">AutoPay: ${c.autopay.enrolled ? 'On' : 'Off'}</span>
        <span class="pill ${c.paperless ? 'pill-on' : 'pill-off'}">Paperless: ${c.paperless ? 'On' : 'Off'}</span>
      </div>
    </section>
    <section class="chase-card">
      <h2>Recent transactions &amp; payments</h2>
      <table class="table">
        <thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Status</th><th>Amount</th></tr></thead>
        <tbody>
          ${data.transactions.map(t => `<tr>
            <td>${esc(t.date)}</td>
            <td>${esc(t.merchant)}</td>
            <td>${esc(t.category)}</td>
            <td>${esc(t.status)}</td>
            <td class="amt">${t.amountCents < 0 ? '-' + money(-t.amountCents) : money(t.amountCents)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </section>
  </main>${cookieHtml()}`;
  bindShellEvents();
  document.getElementById('card-pay-btn').addEventListener('click', () => go(`#/dashboard/pay-card/${c.id}`));
}

async function renderStatements(cardId) {
  const data = await api(`/api/chase/card/${encodeURIComponent(cardId)}`);
  appState.cardData = data;
  const c = data.card;
  root.innerHTML = `${headerHtml('statements')}
  <main class="chase-main">
    <p><a class="link-btn" href="#/dashboard/overview">&larr; Back to Accounts</a></p>
    <h1>Statements &amp; Documents &mdash; ${esc(c.name)} (...${esc(c.last4)})</h1>
    ${cardTabsHtml(c.id, 'statements')}
    <section class="chase-card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px">
        <div><strong>Paperless statements:</strong> ${c.paperless ? 'Enrolled' : 'Paper mail'}</div>
        <chase-button variant="secondary" id="toggle-paperless">${c.paperless ? 'Switch to paper mail' : 'Enroll in paperless'}</chase-button>
      </div>
      <table class="table">
        <thead><tr><th>Statement Period</th><th>Closing Date</th><th>Due Date</th><th>Statement Balance</th><th>Minimum Due</th><th>PDF</th></tr></thead>
        <tbody>
          ${data.statements.map(st => `<tr>
            <td>${esc(st.period)}</td>
            <td>${esc(st.closingDate)}</td>
            <td>${esc(st.dueDate)}</td>
            <td class="amt">${money(st.statementBalanceCents)}</td>
            <td class="amt">${money(st.minimumDueCents)}</td>
            <td><a href="/api/chase/statement?cardId=${encodeURIComponent(c.id)}&amp;statementId=${encodeURIComponent(st.id)}" download="${esc(st.filename)}">Download PDF (${esc(st.filename)})</a></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </section>
  </main>${cookieHtml()}`;
  bindShellEvents();
  document.getElementById('toggle-paperless').addEventListener('click', async () => {
    await api('/api/chase/paperless', { method: 'POST', body: { cardId: c.id, paperless: !c.paperless } });
    render();
  });
}

async function renderPayCard(cardId) {
  const data = await api(`/api/chase/card/${encodeURIComponent(cardId)}`);
  appState.cardData = data;
  const c = data.card;
  const draft = appState.drafts[cardId] || {
    fundingAccountId: data.fundingAccounts[0]?.id || '',
    amountChoice: 'statement',
    otherAmount: '',
    payOn: data.today,
    duplicateAck: false,
    enablePaperless: false,
  };
  appState.drafts[cardId] = draft;
  const statementLabel = c.pendingPaymentTotalCents > 0 ? 'Remaining statement balance' : 'Statement balance';
  const statementDisplay = c.remainingStatementCents > 0 ? c.remainingStatementCents : c.statementBalanceCents;
  const maxDate = new Date(Date.parse(data.today + 'T00:00:00Z') + 60 * 86400000).toISOString().slice(0, 10);

  root.innerHTML = `${headerHtml('pay')}
  <main class="chase-main">
    <p><a class="link-btn" href="#/dashboard/overview">&larr; Back to Accounts</a></p>
    <h1>Pay Card &mdash; ${esc(c.name)} (...${esc(c.last4)})</h1>
    ${cardTabsHtml(c.id, 'pay')}
    ${appState.error ? `<div class="alert-err" role="alert">${esc(appState.error)}</div>` : ''}
    ${c.activePayments.length ? `
      <div class="alert-warn" role="alert">
        <strong>Pending payment already on file</strong>
        <p style="margin:6px 0">You already have ${c.activePayments.map(p => `a ${p.status} payment of <strong>${money(p.amountCents)}</strong> on <strong>${esc(p.payOn)}</strong> from ${esc(p.fundingLabel)} (Confirmation # <strong>${esc(p.confirmation)}</strong>)`).join('; ')}.</p>
        <p style="margin:6px 0"><a class="link-btn" href="#/dashboard/card/${esc(c.id)}">View payment activity</a></p>
        <label class="check-row"><input type="checkbox" id="dup-ack" ${draft.duplicateAck ? 'checked' : ''}> I understand a payment is already pending and want to submit another payment</label>
      </div>
    ` : ''}
    <section class="chase-card">
      <form id="chase-pay-form">
        <div class="field">
          <div class="muted">Pay to</div>
          <strong>${esc(c.name)} (...${esc(c.last4)})</strong> &mdash; Due ${esc(c.dueDate)} &mdash; Fee: $0.00 (Bank accounts only)
        </div>
        <div class="field">
          <chase-combobox id="pay-from-cb" label="Pay from (Bank account)"></chase-combobox>
          <div style="margin-top:8px"><button type="button" class="link-btn" id="toggle-add-bank">+ Add an external bank account</button></div>
          <div id="add-bank-drawer" class="drawer" ${appState.showAddBank ? '' : 'hidden'}>
            <h3>Link external bank account</h3>
            <div class="field"><label for="ext-bank-name">Bank name</label><input id="ext-bank-name" type="text" value="Community Savings Bank"></div>
            <div class="field"><label for="ext-type">Account type</label><select id="ext-type"><option value="Checking">Checking</option><option value="Savings">Savings</option></select></div>
            <div class="field"><label for="ext-routing">Routing number (9 digits)</label><input id="ext-routing" type="text" inputmode="numeric"></div>
            <div class="field"><label for="ext-acct">Account number</label><input id="ext-acct" type="text" inputmode="numeric"></div>
            <div class="field"><label for="ext-acct2">Confirm account number</label><input id="ext-acct2" type="text" inputmode="numeric"></div>
            <div class="btn-row"><chase-button type="button" variant="secondary" id="save-ext-bank">Save bank account</chase-button></div>
          </div>
        </div>
        <fieldset style="border:0;padding:0;margin:0 0 16px">
          <legend style="font-size:14px;font-weight:600;margin-bottom:8px">Payment amount</legend>
          <label class="radio-card ${draft.amountChoice === 'statement' ? 'selected' : ''}">
            <input type="radio" name="amountChoice" value="statement" ${draft.amountChoice === 'statement' ? 'checked' : ''}>
            <span class="radio-meta"><span>${statementLabel}</span><span class="amt">${money(statementDisplay)}</span></span>
          </label>
          <label class="radio-card ${draft.amountChoice === 'current' ? 'selected' : ''}">
            <input type="radio" name="amountChoice" value="current" ${draft.amountChoice === 'current' ? 'checked' : ''}>
            <span class="radio-meta"><span>Current balance</span><span class="amt">${money(c.currentBalanceCents)}</span></span>
          </label>
          <label class="radio-card ${draft.amountChoice === 'minimum' ? 'selected' : ''}">
            <input type="radio" name="amountChoice" value="minimum" ${draft.amountChoice === 'minimum' ? 'checked' : ''}>
            <span class="radio-meta"><span>Minimum payment due</span><span class="amt">${money(c.minimumDueCents)}</span></span>
          </label>
          <label class="radio-card ${draft.amountChoice === 'other' ? 'selected' : ''}">
            <input type="radio" name="amountChoice" value="other" ${draft.amountChoice === 'other' ? 'checked' : ''}>
            <span class="radio-meta"><span>Other amount</span></span>
          </label>
          <div class="field" id="other-amt-wrap" ${draft.amountChoice === 'other' ? '' : 'hidden'}>
            <label for="other-amount">Other payment amount ($)</label>
            <input id="other-amount" name="otherAmount" type="text" inputmode="decimal" placeholder="0.00" value="${esc(draft.otherAmount)}">
          </div>
        </fieldset>
        <div class="field">
          <chase-datepicker id="pay-date-dp" label="Payment date" value="${esc(draft.payOn)}" min="${esc(data.today)}" max="${esc(maxDate)}"></chase-datepicker>
        </div>
        ${data.paperlessPrompt ? `
          <div class="alert-warn">
            <strong>Switch to paperless statements?</strong>
            <label class="check-row"><input type="checkbox" id="opt-paperless" ${draft.enablePaperless ? 'checked' : ''}> Yes, switch ${esc(c.name)} to paperless statements now</label>
          </div>
        ` : ''}
        <div class="btn-row">
          <chase-button type="submit" variant="primary" id="pay-next-btn">Next</chase-button>
          <chase-button type="button" variant="secondary" id="pay-cancel-btn">Cancel</chase-button>
        </div>
      </form>
    </section>
    <chase-modal id="autopay-upsell-modal" title="Never miss a payment &mdash; Enroll in Automatic Payments" ${appState.showUpsell ? 'open' : ''}>
      <p>Automatic Payments can pay your Statement Balance automatically on your due date every month from your linked checking account.</p>
      <div class="btn-row">
        <chase-button type="button" variant="primary" id="upsell-enroll-btn">Set up Automatic Payments</chase-button>
        <chase-button type="button" variant="secondary" id="upsell-decline-btn">No thanks, continue one-time payment</chase-button>
      </div>
    </chase-modal>
  </main>${cookieHtml()}`;
  bindShellEvents();

  const cb = document.getElementById('pay-from-cb');
  cb.setOptions(
    data.fundingAccounts.map(f => ({
      value: f.id,
      label: f.label,
      detail: f.availableBalanceCents !== null ? `Available ${money(f.availableBalanceCents)}` : 'External account',
    })),
    draft.fundingAccountId
  );
  cb.addEventListener('change', e => { draft.fundingAccountId = e.detail.value; });

  const dp = document.getElementById('pay-date-dp');
  dp.addEventListener('change', e => { draft.payOn = e.detail.value; });

  document.getElementById('dup-ack')?.addEventListener('change', e => { draft.duplicateAck = e.target.checked; });
  document.getElementById('opt-paperless')?.addEventListener('change', e => { draft.enablePaperless = e.target.checked; });
  document.getElementById('other-amount')?.addEventListener('input', e => { draft.otherAmount = e.target.value; });

  root.querySelectorAll('input[name="amountChoice"]').forEach(r => {
    r.addEventListener('change', () => {
      draft.amountChoice = r.value;
      document.getElementById('other-amt-wrap').hidden = r.value !== 'other';
      root.querySelectorAll('.radio-card').forEach(el => el.classList.toggle('selected', el.querySelector('input')?.checked));
    });
  });

  document.getElementById('toggle-add-bank').addEventListener('click', () => {
    appState.showAddBank = !appState.showAddBank;
    document.getElementById('add-bank-drawer').hidden = !appState.showAddBank;
  });

  document.getElementById('save-ext-bank').addEventListener('click', async () => {
    try {
      const r = await api('/api/chase/funding/add', {
        method: 'POST',
        body: {
          bankName: document.getElementById('ext-bank-name').value,
          accountType: document.getElementById('ext-type').value,
          routing: document.getElementById('ext-routing').value,
          accountNumber: document.getElementById('ext-acct').value,
          confirmAccountNumber: document.getElementById('ext-acct2').value,
        },
      });
      draft.fundingAccountId = r.fundingAccount.id;
      appState.showAddBank = false;
      appState.error = null;
      render();
    } catch (err) {
      appState.error = err.message;
      render();
    }
  });

  document.getElementById('pay-cancel-btn').addEventListener('click', () => go('#/dashboard/overview'));

  const submitPrepare = async () => {
    const payload = {
      cardId: c.id,
      fundingAccountId: cb.value || draft.fundingAccountId,
      amountChoice: draft.amountChoice,
      otherAmount: draft.otherAmount,
      payOn: dp.value || draft.payOn,
      duplicateAck: Boolean(draft.duplicateAck),
      enablePaperless: Boolean(draft.enablePaperless),
    };
    const quote = await api('/api/chase/pay/prepare', { method: 'POST', body: payload });
    appState.activeQuote = quote;
    appState.showUpsell = false;
    go(`#/dashboard/pay-card/${c.id}/review`);
  };

  document.getElementById('chase-pay-form').addEventListener('submit', async e => {
    e.preventDefault();
    appState.error = null;
    if (data.upsellModal && !appState.upsellDismissed[c.id]) {
      appState.showUpsell = true;
      document.getElementById('autopay-upsell-modal').setAttribute('open', '');
      return;
    }
    try {
      await submitPrepare();
    } catch (err) {
      appState.error = err.message;
      render();
    }
  });

  const modal = document.getElementById('autopay-upsell-modal');
  document.getElementById('upsell-enroll-btn').addEventListener('click', () => {
    appState.showUpsell = false;
    go(`#/dashboard/autopay/${c.id}`);
  });
  const continueOneTime = async () => {
    appState.showUpsell = false;
    appState.upsellDismissed[c.id] = true;
    modal.removeAttribute('open');
    try {
      await submitPrepare();
    } catch (err) {
      appState.error = err.message;
      render();
    }
  };
  document.getElementById('upsell-decline-btn').addEventListener('click', continueOneTime);
  modal.addEventListener('dismiss', () => { appState.showUpsell = false; appState.upsellDismissed[c.id] = true; });
}

async function renderPayReview(cardId) {
  if (!appState.activeQuote || appState.activeQuote.cardId !== cardId) {
    go(`#/dashboard/pay-card/${cardId}`);
    return;
  }
  const q = await api('/api/chase/pay/review', { method: 'POST', body: { quoteId: appState.activeQuote.quoteId } });
  appState.activeQuote = q;
  const actionText = q.isScheduled ? 'Schedule payment' : 'Submit payment';
  root.innerHTML = `${headerHtml('pay')}
  <main class="chase-main">
    <h1>Review &amp; Verify Payment</h1>
    ${appState.error ? `<div class="alert-err" role="alert">${esc(appState.error)}</div>` : ''}
    ${q.belowMinimumWarning ? `<div class="alert-warn" role="status">This payment is below your minimum payment due.</div>` : ''}
    ${q.afterDueWarning ? `<div class="alert-warn" role="status">This payment date is after your statement due date and may incur a late fee.</div>` : ''}
    <section class="chase-card">
      <dl class="dl-summary">
        <dt>Pay to</dt><dd>${esc(q.cardName)} (...${esc(q.cardLast4)})</dd>
        <dt>Pay from</dt><dd>${esc(q.fundingLabel)}</dd>
        <dt>Payment amount</dt><dd>${money(q.amountCents)} (${esc(q.amountChoice)})</dd>
        <dt>Fee</dt><dd>$0.00</dd>
        <dt>Payment date</dt><dd>${esc(q.payOn)}</dd>
        <dt>Posting disclosure</dt><dd>Payments scheduled by 8:00 PM ET credit the same calendar day.</dd>
      </dl>
      <p class="muted">By selecting "${actionText}", you authorize Chase to initiate a one-time electronic debit from ${esc(q.fundingLabel)} for ${money(q.amountCents)}.</p>
      <div class="btn-row">
        <chase-button variant="primary" id="chase-final-submit">${actionText}</chase-button>
        <chase-button variant="secondary" id="chase-edit-pay">Edit payment</chase-button>
      </div>
    </section>
  </main>${cookieHtml()}`;
  bindShellEvents();
  document.getElementById('chase-edit-pay').addEventListener('click', () => go(`#/dashboard/pay-card/${cardId}`));
  document.getElementById('chase-final-submit').addEventListener('click', async () => {
    try {
      const r = await api('/api/chase/pay/submit', {
        method: 'POST',
        body: { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey },
      });
      appState.activeQuote = null;
      go(`#/dashboard/pay-card/${cardId}/confirmation/${encodeURIComponent(r.payment.confirmation)}`);
    } catch (err) {
      appState.error = err.message;
      render();
    }
  });
}

async function renderConfirmation(cardId, confId) {
  const data = await api(`/api/chase/confirmation/${encodeURIComponent(confId)}`);
  const p = data.payment;
  const c = data.card;
  const heading = p.status === 'scheduled' ? 'Your payment is scheduled' : 'Thank you — your payment is pending';
  root.innerHTML = `${headerHtml('pay')}
  <main class="chase-main">
    <section class="chase-card" aria-label="Payment confirmation">
      <div class="alert-ok"><strong>${heading}</strong></div>
      <p>Confirmation number: <span class="conf-code" id="chase-confirmation-number">${esc(p.confirmation)}</span></p>
      <dl class="dl-summary">
        <dt>Card</dt><dd>${esc(c.name)} (...${esc(c.last4)})</dd>
        <dt>Pay from</dt><dd>${esc(p.method?.label || '')}</dd>
        <dt>Amount</dt><dd>${money(p.amountCents)}</dd>
        <dt>Payment date</dt><dd>${esc(p.payOn)}</dd>
        <dt>Status</dt><dd>${p.status === 'scheduled' ? 'Scheduled' : 'Pending'}</dd>
        <dt>Updated remaining statement</dt><dd>${money(c.remainingStatementCents)}</dd>
      </dl>
      <div class="btn-row">
        <chase-button variant="primary" id="conf-back-accounts">Back to Accounts</chase-button>
        <chase-button variant="secondary" id="conf-view-activity">View payment activity</chase-button>
      </div>
    </section>
  </main>${cookieHtml()}`;
  bindShellEvents();
  document.getElementById('conf-back-accounts').addEventListener('click', () => go('#/dashboard/overview'));
  document.getElementById('conf-view-activity').addEventListener('click', () => go(`#/dashboard/card/${cardId}`));
}

async function renderAutoPay(cardId) {
  const data = await api(`/api/chase/card/${encodeURIComponent(cardId)}`);
  const c = data.card;
  root.innerHTML = `${headerHtml('overview')}
  <main class="chase-main">
    <p><a class="link-btn" href="#/dashboard/overview">&larr; Back to Accounts</a></p>
    <h1>Automatic Payments &mdash; ${esc(c.name)} (...${esc(c.last4)})</h1>
    ${cardTabsHtml(c.id, 'autopay')}
    ${appState.error ? `<div class="alert-err" role="alert">${esc(appState.error)}</div>` : ''}
    ${appState.notice ? `<div class="alert-ok" role="status">${esc(appState.notice)}</div>` : ''}
    <section class="chase-card">
      <p>Current status: <strong>${c.autopay.enrolled ? `Enrolled (${c.autopay.amountType === 'statement' ? 'Statement balance' : 'Minimum payment due'} from ${esc(c.autopay.fundingLabel || c.autopay.fundingAccountId)})` : 'Not enrolled'}</strong></p>
      <form id="chase-autopay-form">
        <div class="field">
          <chase-combobox id="ap-funding-cb" label="Pay from (Bank account)"></chase-combobox>
        </div>
        <fieldset style="border:0;padding:0;margin:0 0 16px">
          <legend style="font-size:14px;font-weight:600;margin-bottom:8px">Automatic payment amount</legend>
          <label class="radio-card selected"><input type="radio" name="apAmount" value="statement" checked><span><strong>Statement balance</strong></span></label>
          <label class="radio-card"><input type="radio" name="apAmount" value="minimum"><span><strong>Minimum payment due</strong></span></label>
        </fieldset>
        <label class="check-row"><input type="checkbox" id="ap-authorize"> I authorize Chase to automatically debit this bank account on each monthly due date.</label>
        <div class="btn-row">
          <chase-button type="submit" variant="primary" id="ap-save-btn">Enroll in Automatic Payments</chase-button>
          ${c.autopay.enrolled ? `<chase-button type="button" variant="secondary" id="ap-disable-btn">Turn off Automatic Payments</chase-button>` : ''}
        </div>
      </form>
    </section>
  </main>${cookieHtml()}`;
  bindShellEvents();
  const cb = document.getElementById('ap-funding-cb');
  cb.setOptions(
    data.fundingAccounts.map(f => ({ value: f.id, label: f.label })),
    c.autopay.fundingAccountId || data.fundingAccounts[0]?.id
  );
  document.getElementById('chase-autopay-form').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      const amountType = e.target.querySelector('input[name="apAmount"]:checked')?.value || 'statement';
      await api('/api/chase/autopay', {
        method: 'POST',
        body: {
          cardId: c.id,
          enrolled: true,
          fundingAccountId: cb.value,
          amountType,
          authorize: document.getElementById('ap-authorize').checked,
        },
      });
      appState.error = null;
      appState.notice = 'Automatic Payments enrolled.';
      render();
    } catch (err) {
      appState.error = err.message;
      render();
    }
  });
  document.getElementById('ap-disable-btn')?.addEventListener('click', async () => {
    await api('/api/chase/autopay', { method: 'POST', body: { cardId: c.id, enrolled: false } });
    appState.notice = 'Automatic Payments turned off.';
    render();
  });
}

async function render() {
  try {
    if (!appState.config) appState.config = await api('/api/chase/config');
    const route = currentRoute();
    if (route === '/logon') return await renderLogon();
    if (route === '/auth/verify') return await renderVerify();
    if (!appState.config.authenticated) {
      go(appState.config.mfaPending ? '#/auth/verify' : '#/logon');
      return;
    }
    if (route === '/dashboard/overview') return await renderOverview();
    let m;
    if ((m = route.match(/^\/dashboard\/card\/([^/]+)$/))) return await renderCardDetail(decodeURIComponent(m[1]));
    if ((m = route.match(/^\/dashboard\/statements\/([^/]+)$/))) return await renderStatements(decodeURIComponent(m[1]));
    if ((m = route.match(/^\/dashboard\/pay-card\/([^/]+)$/))) return await renderPayCard(decodeURIComponent(m[1]));
    if ((m = route.match(/^\/dashboard\/pay-card\/([^/]+)\/review$/))) return await renderPayReview(decodeURIComponent(m[1]));
    if ((m = route.match(/^\/dashboard\/pay-card\/([^/]+)\/confirmation\/([^/]+)$/))) return await renderConfirmation(decodeURIComponent(m[1]), decodeURIComponent(m[2]));
    if ((m = route.match(/^\/dashboard\/autopay\/([^/]+)$/))) return await renderAutoPay(decodeURIComponent(m[1]));
    go('#/dashboard/overview');
  } catch (err) {
    root.innerHTML = `${headerHtml('')}<main class="chase-main"><div class="alert-err" role="alert">${esc(err.message)}</div></main>`;
    bindShellEvents();
  }
}

window.addEventListener('hashchange', () => { appState.notice = null; render(); });
render();
