function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseCurrencyToCents(raw) {
  const s = String(raw ?? '').trim().replace(/^\$/, '').replace(/,/g, '').trim();
  if (!s) return 0;
  const m = s.match(/^(\d{1,7})(?:\.(\d{0,2}))?$/);
  if (!m) return NaN;
  const whole = Number(m[1]);
  const frac = (m[2] || '').padEnd(2, '0');
  return whole * 100 + Number(frac);
}

function formatCents(cents) {
  const safe = Number.isFinite(cents) && cents >= 0 ? Math.round(cents) : 0;
  const dollars = Math.floor(safe / 100).toLocaleString('en-US');
  const rem = String(safe % 100).padStart(2, '0');
  return `$${dollars}.${rem}`;
}

function isoToUsDate(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso || '';
  return `${m[2]}/${m[3]}/${m[1]}`;
}

function usToIsoDate(raw) {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const mm = Number(m[1]);
  const dd = Number(m[2]);
  const yyyy = Number(m[3]);
  const dt = new Date(Date.UTC(yyyy, mm - 1, dd));
  if (dt.getUTCFullYear() !== yyyy || dt.getUTCMonth() !== mm - 1 || dt.getUTCDate() !== dd) return null;
  return `${String(yyyy).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

class MdsNavigationBar extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      nav { display: flex; align-items: center; gap: 30px; overflow-x: auto; }
    </style><nav role="menubar" aria-label="Chase navigation"><slot></slot></nav>`;
  }
}
customElements.define('mds-navigation-bar', MdsNavigationBar);

class MdsNavigationBarItem extends HTMLElement {
  static get observedAttributes() { return ['text', 'href', 'selected']; }
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `<style>
      :host { display: inline-flex; position: relative; }
      a {
        position: relative;
        display: inline-flex;
        align-items: center;
        padding: 10px 2px 13px;
        color: rgba(255, 255, 255, 0.92);
        text-decoration: none;
        font-family: inherit;
        font-size: 15px;
        font-weight: 500;
        white-space: nowrap;
        cursor: pointer;
      }
      a:hover { color: #FFFFFF; }
      a[aria-current="page"] { color: #FFFFFF; font-weight: 600; }
      a[aria-current="page"]::after {
        content: "";
        position: absolute;
        left: 50%;
        bottom: 0;
        transform: translateX(-50%);
        width: 0;
        height: 0;
        border-left: 7px solid transparent;
        border-right: 7px solid transparent;
        border-bottom: 7px solid #FFFFFF;
      }
      a:focus-visible { outline: 2px solid #7CC0FF; outline-offset: 2px; border-radius: 2px; }
    </style><a role="menuitem" part="link"></a>`;
    this._link = this.shadowRoot.querySelector('a');
    this._link.addEventListener('click', e => {
      const href = this.getAttribute('href') || '#';
      if (href.startsWith('#')) {
        e.preventDefault();
        window.location.hash = href;
      }
      this.dispatchEvent(new CustomEvent('mds-nav-click', { detail: { href }, bubbles: true, composed: true }));
    });
  }
  connectedCallback() { this._sync(); }
  attributeChangedCallback() { this._sync(); }
  _sync() {
    this._link.textContent = this.getAttribute('text') || this.textContent.trim();
    this._link.setAttribute('href', this.getAttribute('href') || '#');
    if (this.getAttribute('selected') === 'true') {
      this._link.setAttribute('aria-current', 'page');
    } else {
      this._link.removeAttribute('aria-current');
    }
  }
}
customElements.define('mds-navigation-bar-item', MdsNavigationBarItem);

class MdsButton extends HTMLElement {
  static get observedAttributes() {
    return ['text', 'variant', 'small', 'inactive', 'disabled', 'type', 'accessible-text', 'icon-type', 'icon-position'];
  }
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `<style>
      :host { display: inline-block; }
      button {
        font-family: inherit;
        font-size: 15px;
        font-weight: 600;
        border-radius: 5px;
        padding: 10px 22px;
        min-height: 40px;
        cursor: pointer;
        border: 1px solid transparent;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        transition: background 0.14s ease, border-color 0.14s ease;
        white-space: nowrap;
      }
      button.navy { background: #0D2C6B; color: #FFFFFF; min-width: 148px; }
      button.navy:hover:not(:disabled) { background: #071E4A; }
      button.navy-compact { background: #0D2C6B; color: #FFFFFF; padding: 7px 14px; min-height: 34px; font-size: 14px; }
      button.navy-compact:hover:not(:disabled) { background: #071E4A; }
      button.primary { background: #125AB5; color: #FFFFFF; min-width: 120px; }
      button.primary:hover:not(:disabled) { background: #0D4796; }
      button.secondary { background: #EDF3FA; color: #0E4E9E; min-width: 148px; }
      button.secondary:hover:not(:disabled) { background: #DFEAFA; }
      button.secondary-compact { background: #EDF3FA; color: #0E4E9E; padding: 7px 14px; min-height: 34px; font-size: 14px; }
      button.secondary-compact:hover:not(:disabled) { background: #DFEAFA; }
      button.tertiary {
        background: transparent;
        color: #005EB8;
        border: 0;
        padding: 4px 6px;
        min-height: auto;
        font-weight: 600;
        font-size: 14px;
      }
      button.tertiary:hover:not(:disabled) { text-decoration: underline; }
      button.small { font-size: 14px; padding: 6px 12px; min-height: 32px; min-width: auto; }
      button:disabled { opacity: 0.48; cursor: not-allowed; }
      button:focus-visible { outline: 2px solid #005EB8; outline-offset: 2px; }
      .ico { display: inline-flex; align-items: center; }
    </style><button part="button" type="button"><span class="ico-start ico"></span><span class="lbl"><slot></slot></span><span class="ico-end ico"></span></button>`;
    this._btn = this.shadowRoot.querySelector('button');
    this._lbl = this.shadowRoot.querySelector('.lbl');
    this._icoStart = this.shadowRoot.querySelector('.ico-start');
    this._icoEnd = this.shadowRoot.querySelector('.ico-end');
    this._btn.addEventListener('click', e => {
      if (this._isDisabled()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (this.getAttribute('type') === 'submit') {
        const form = this.closest('form');
        if (form) form.requestSubmit();
      }
    });
  }
  _isDisabled() {
    return this.hasAttribute('disabled') || this.getAttribute('inactive') === 'true';
  }
  connectedCallback() { this._sync(); }
  attributeChangedCallback() { this._sync(); }
  _iconSvg(type) {
    if (type === 'ico_info_tip_filled') {
      return '<svg width="16" height="16" viewBox="0 0 24 24" fill="#0E55B3" aria-hidden="true"><circle cx="12" cy="12" r="10"/><rect x="11" y="10" width="2" height="7" fill="#fff"/><circle cx="12" cy="7.2" r="1.2" fill="#fff"/></svg>';
    }
    if (type === 'ico_close_circle') {
      return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0E55B3" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="9" y1="9" x2="15" y2="15"/><line x1="15" y1="9" x2="9" y2="15"/></svg>';
    }
    if (type === 'ico_chevron_right') {
      return '<svg width="12" height="12" viewBox="0 0 24 24" fill="#0E55B3" aria-hidden="true"><path d="M8 5l8 7-8 7z"/></svg>';
    }
    if (type === 'ico_chevron_down') {
      return '<svg width="12" height="12" viewBox="0 0 24 24" fill="#0E55B3" aria-hidden="true"><path d="M5 8l7 8 7-8z"/></svg>';
    }
    if (type === 'ico_printer') {
      return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0E55B3" stroke-width="1.8" aria-hidden="true"><path d="M6 9V3h12v6"/><rect x="4" y="9" width="16" height="8" rx="1.5"/><path d="M7 14h10v7H7z" fill="#fff"/></svg>';
    }
    return '';
  }
  _sync() {
    const variant = this.getAttribute('variant') || 'primary';
    const small = this.getAttribute('small') === 'true' ? ' small' : '';
    this._btn.className = `${variant}${small}`;
    this._btn.disabled = this._isDisabled();
    const text = this.getAttribute('text');
    if (text !== null) {
      this._lbl.textContent = text;
    }
    const acc = this.getAttribute('accessible-text');
    if (acc) this._btn.setAttribute('aria-label', acc);
    else this._btn.removeAttribute('aria-label');

    const iconType = this.getAttribute('icon-type') || '';
    const pos = this.getAttribute('icon-position') || 'leading';
    const svg = this._iconSvg(iconType);
    this._icoStart.innerHTML = pos === 'trailing' ? '' : svg;
    this._icoEnd.innerHTML = pos === 'trailing' ? svg : '';
  }
}
customElements.define('mds-button', MdsButton);

class MdsLink extends HTMLElement {
  static get observedAttributes() { return ['text', 'href', 'start-icon', 'end-icon', 'is-button', 'underline', 'accessible-text']; }
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `<style>
      :host { display: inline-block; }
      a, button {
        font-family: inherit;
        font-size: 14.5px;
        font-weight: 500;
        color: #005EB8;
        text-decoration: none;
        background: transparent;
        border: 0;
        padding: 2px 0;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      a:hover, button:hover { text-decoration: underline; }
      .underline { text-decoration: underline; }
      a:focus-visible, button:focus-visible { outline: 2px solid #005EB8; outline-offset: 2px; border-radius: 2px; }
      .ico { display: inline-flex; align-items: center; }
    </style><span id="host"></span>`;
    this._host = this.shadowRoot.getElementById('host');
  }
  connectedCallback() { this._render(); }
  attributeChangedCallback() { this._render(); }
  _icon(name) {
    if (name === 'ico_add_circle') {
      return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#005EB8" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>';
    }
    if (name === 'ico_chevron_right') {
      return '<svg width="13" height="13" viewBox="0 0 32 32" fill="#005EB8" aria-hidden="true"><path d="m11.097 29.63-2.482-2.467 10.989-11.059L8.556 5.039l2.477-2.473 13.511 13.532z"/></svg>';
    }
    if (name === 'ico_recurring') {
      return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#005EB8" stroke-width="1.8" aria-hidden="true"><path d="M21 12a9 9 0 0 1-15.5 6.3"/><path d="M3 12a9 9 0 0 1 15.5-6.3"/><polyline points="17 2 19 6 15 7"/><polyline points="7 22 5 18 9 17"/></svg>';
    }
    return '';
  }
  _render() {
    const isBtn = this.getAttribute('is-button') === 'true';
    const text = this.getAttribute('text') || this.textContent.trim();
    const href = this.getAttribute('href') || '#';
    const acc = this.getAttribute('accessible-text') || '';
    const underline = this.getAttribute('underline') === 'true' ? 'underline' : '';
    const start = this._icon(this.getAttribute('start-icon'));
    const end = this._icon(this.getAttribute('end-icon'));
    const inner = `${start ? `<span class="ico">${start}</span>` : ''}<span>${esc(text)}</span>${end ? `<span class="ico">${end}</span>` : ''}`;
    if (isBtn) {
      this._host.innerHTML = `<button type="button" part="link" class="${underline}"${acc ? ` aria-label="${esc(acc)}"` : ''}>${inner}</button>`;
    } else {
      this._host.innerHTML = `<a href="${esc(href)}" part="link" class="${underline}"${acc ? ` aria-label="${esc(acc)}"` : ''}>${inner}</a>`;
    }
    const el = this._host.firstElementChild;
    el.addEventListener('click', e => {
      if (!isBtn && href.startsWith('#')) {
        e.preventDefault();
        window.location.hash = href;
      }
      this.dispatchEvent(new CustomEvent('mds-link-click', { detail: { href, text }, bubbles: true, composed: true }));
    });
  }
}
customElements.define('mds-link', MdsLink);

class MdsAccordion extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      .wrap { display: flex; flex-direction: column; gap: 14px; }
    </style><div class="wrap"><slot></slot></div>`;
  }
}
customElements.define('mds-accordion', MdsAccordion);

class MdsAccordionItem extends HTMLElement {
  static get observedAttributes() { return ['expanded', 'label', 'secondary-text', 'meta-text', 'icon-type']; }
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      .card {
        background: #FFFFFF;
        border: 1px solid #DCE2E8;
        border-radius: 3px;
      }
      .card.expanded {
        border-color: #C4CDD6;
      }
      .head-btn {
        width: 100%;
        border: 1px dashed transparent;
        background: #FFFFFF;
        padding: 15px 18px;
        display: flex;
        align-items: center;
        gap: 12px;
        cursor: pointer;
        text-align: left;
        font-family: inherit;
      }
      .card.expanded .head-btn,
      .head-btn:focus-visible {
        border-color: #6E7B88;
        outline: none;
      }
      .caret {
        display: inline-flex;
        align-items: center;
        color: #164C96;
        transition: transform 0.14s ease;
        flex-shrink: 0;
      }
      .card.expanded .caret { transform: rotate(90deg); }
      .status-ico { display: inline-flex; align-items: center; flex-shrink: 0; }
      .title {
        font-size: 16.5px;
        font-weight: 700;
        color: #141414;
      }
      .secondary {
        font-size: 14px;
        color: #4A5560;
        margin-left: 28px;
      }
      .meta {
        font-size: 13.5px;
        font-weight: 600;
        color: #0D2C6B;
        margin-left: auto;
      }
      .body[hidden] { display: none; }
    </style>
    <div class="card">
      <button type="button" class="head-btn" part="header" aria-expanded="false">
        <span class="caret" aria-hidden="true">
          <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor"><path d="M3 1.5 9.5 6 3 10.5z"/></svg>
        </span>
        <span class="status-ico" aria-hidden="true"></span>
        <span class="title"></span>
        <span class="secondary"></span>
        <span class="meta"></span>
      </button>
      <div class="body" part="panel" hidden><slot></slot></div>
    </div>`;
    this._card = this.shadowRoot.querySelector('.card');
    this._btn = this.shadowRoot.querySelector('.head-btn');
    this._statusIco = this.shadowRoot.querySelector('.status-ico');
    this._title = this.shadowRoot.querySelector('.title');
    this._secondary = this.shadowRoot.querySelector('.secondary');
    this._meta = this.shadowRoot.querySelector('.meta');
    this._body = this.shadowRoot.querySelector('.body');
    this._btn.addEventListener('click', () => {
      const next = this.getAttribute('expanded') !== 'true';
      this.setAttribute('expanded', String(next));
      this.dispatchEvent(new CustomEvent('mds-toggle', { detail: { expanded: next }, bubbles: true, composed: true }));
    });
  }
  connectedCallback() { this._sync(); }
  attributeChangedCallback() { this._sync(); }
  _sync() {
    const exp = this.getAttribute('expanded') === 'true';
    this._card.classList.toggle('expanded', exp);
    this._btn.setAttribute('aria-expanded', String(exp));
    this._body.hidden = !exp;
    this._title.textContent = (this.getAttribute('label') || '').trim();
    const sec = this.getAttribute('secondary-text') || '';
    this._secondary.textContent = sec;
    this._secondary.style.display = sec ? 'inline' : 'none';
    const meta = this.getAttribute('meta-text') || '';
    this._meta.textContent = meta;
    this._meta.style.display = meta ? 'inline' : 'none';
    if (this.getAttribute('icon-type') === 'check-circle') {
      this._statusIco.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10.5" fill="#3E856B"/><path d="M7.5 12.2 10.6 15.3 16.8 9" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      this._statusIco.style.display = 'inline-flex';
    } else {
      this._statusIco.innerHTML = '';
      this._statusIco.style.display = 'none';
    }
  }
}
customElements.define('mds-accordion-item', MdsAccordionItem);

class MdsTextInput extends HTMLElement {
  static get observedAttributes() {
    return ['label', 'placeholder', 'value', 'currency-symbol', 'maxlength', 'show-count', 'helper-text', 'error-message', 'variant', 'inputmode', 'autocomplete', 'type'];
  }
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._internalValue = '';
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; font-family: inherit; }
      label { display: block; font-size: 14px; font-weight: 400; color: #32383E; margin-bottom: 6px; }
      label.hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); }
      input {
        width: 100%;
        height: 44px;
        border: 1px solid #8E9AA6;
        border-radius: 3px;
        padding: 0 12px;
        font-family: inherit;
        font-size: 16px;
        color: #141414;
        background: #FFFFFF;
        box-sizing: border-box;
      }
      input.line { border: 0; border-bottom: 1px solid #768799; border-radius: 0; padding: 6px 2px; height: 38px; }
      input:focus { outline: none; border-color: #005EB8; box-shadow: 0 0 0 1px #005EB8; }
      input.line:focus { box-shadow: none; border-bottom: 2px solid #005EB8; }
      input.error { border-color: #8C1D40; }
      .meta-line { font-size: 12.5px; color: #525D67; margin-top: 6px; line-height: 1.45; }
      .err-line { font-size: 12.5px; color: #8C1D40; margin-top: 6px; font-weight: 600; }
      .err-line[hidden], .meta-line[hidden] { display: none; }
    </style>
    <label for="inp"></label>
    <input id="inp" part="input" type="text">
    <div class="meta-line" id="count-line" hidden></div>
    <div class="meta-line" id="helper-line" hidden></div>
    <div class="err-line" id="err-line" role="alert" hidden></div>`;
    this._label = this.shadowRoot.querySelector('label');
    this._input = this.shadowRoot.querySelector('input');
    this._countLine = this.shadowRoot.getElementById('count-line');
    this._helperLine = this.shadowRoot.getElementById('helper-line');
    this._errLine = this.shadowRoot.getElementById('err-line');

    this._input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        const form = this.closest('form');
        if (form) {
          e.preventDefault();
          form.requestSubmit();
        }
      }
    });

    this._input.addEventListener('focus', () => {
      if (this._isCurrency() && this._input.value.trim() === '$0.00') {
        this._input.value = '';
      }
    });

    this._input.addEventListener('input', () => {
      if (this._isCurrency()) {
        let raw = this._input.value;
        if (/^\$0\.00.+/.test(raw)) {
          raw = raw.slice(5);
          this._input.value = raw;
        }
        this._internalValue = raw;
        const cents = parseCurrencyToCents(raw);
        this.dispatchEvent(new CustomEvent('mds-input', { detail: { value: raw, cents }, bubbles: true, composed: true }));
      } else {
        this._internalValue = this._input.value;
        this._updateCount();
        this.dispatchEvent(new CustomEvent('mds-input', { detail: { value: this._internalValue }, bubbles: true, composed: true }));
      }
    });

    this._input.addEventListener('blur', () => {
      if (this._isCurrency()) {
        const cents = parseCurrencyToCents(this._input.value);
        if (Number.isFinite(cents) && cents > 0) {
          this._input.value = formatCents(cents);
        } else if (!this._input.value.trim() || cents === 0) {
          this._input.value = '$0.00';
        }
        this._internalValue = this._input.value;
        this.dispatchEvent(new CustomEvent('mds-change', { detail: { value: this._internalValue, cents: parseCurrencyToCents(this._internalValue) }, bubbles: true, composed: true }));
      } else {
        this._internalValue = this._input.value;
        this.dispatchEvent(new CustomEvent('mds-change', { detail: { value: this._internalValue }, bubbles: true, composed: true }));
      }
    });
  }
  _isCurrency() { return Boolean(this.getAttribute('currency-symbol')); }
  get value() { return this._input.value; }
  set value(v) {
    const str = v == null ? '' : String(v);
    this._internalValue = str;
    this._input.value = str;
    this._updateCount();
  }
  get cents() { return parseCurrencyToCents(this._input.value); }
  focus() { this._input.focus(); }
  connectedCallback() { this._sync(); }
  attributeChangedCallback(name, oldVal, newVal) {
    if (name === 'value' && newVal !== null && this._input.value !== newVal) {
      this._input.value = newVal;
      this._internalValue = newVal;
    }
    this._sync();
  }
  _updateCount() {
    const max = Number(this.getAttribute('maxlength'));
    if (this.getAttribute('show-count') === 'true' && max > 0) {
      const rem = Math.max(0, max - this._input.value.length);
      this._countLine.textContent = `${rem} of ${max} characters remaining.`;
      this._countLine.hidden = false;
    } else {
      this._countLine.hidden = true;
    }
  }
  _sync() {
    const lbl = this.getAttribute('label') || '';
    this._label.textContent = lbl;
    this._label.classList.toggle('hidden', !lbl);
    if (lbl) this._input.setAttribute('aria-label', lbl);
    this._input.placeholder = this.getAttribute('placeholder') || (this._isCurrency() ? '$0.00' : '');
    this._input.type = this.getAttribute('type') || 'text';
    const im = this.getAttribute('inputmode') || (this._isCurrency() ? 'decimal' : '');
    if (im) this._input.setAttribute('inputmode', im);
    const ac = this.getAttribute('autocomplete');
    if (ac) this._input.setAttribute('autocomplete', ac);
    const max = this.getAttribute('maxlength');
    if (max) this._input.setAttribute('maxlength', max);
    this._input.classList.toggle('line', this.getAttribute('variant') === 'line');

    const err = this.getAttribute('error-message') || '';
    this._input.classList.toggle('error', Boolean(err));
    this._errLine.textContent = err;
    this._errLine.hidden = !err;

    const helper = this.getAttribute('helper-text') || '';
    this._helperLine.textContent = helper;
    this._helperLine.hidden = !helper;
    this._updateCount();
  }
}
customElements.define('mds-text-input', MdsTextInput);

class MdsSelectOption extends HTMLElement {
  static get observedAttributes() { return ['label', 'secondary-text', 'value', 'selected']; }
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `<style>:host { display: none; }</style><slot></slot>`;
  }
  attributeChangedCallback() {
    const parent = this.closest('mds-select');
    if (parent && typeof parent._renderOptions === 'function') parent._renderOptions();
  }
}
customElements.define('mds-select-option', MdsSelectOption);

class MdsSelect extends HTMLElement {
  static get observedAttributes() { return ['label', 'variant', 'value', 'inline-label']; }
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._open = false;
    this._value = '';
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; position: relative; font-family: inherit; }
      .wrap.inline { display: flex; align-items: center; gap: 12px; }
      .lbl { display: block; font-size: 14px; font-weight: 400; color: #32383E; margin-bottom: 6px; white-space: nowrap; }
      .wrap.inline .lbl { margin-bottom: 0; color: #4A5560; }
      .ctrl { position: relative; flex: 1; }
      .trigger {
        width: 100%;
        border: 1px solid #8E9AA6;
        border-radius: 3px;
        background: #FFFFFF;
        padding: 9px 12px;
        min-height: 44px;
        font-family: inherit;
        font-size: 15px;
        color: #141414;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        text-align: left;
      }
      .trigger.line {
        border: 0;
        border-bottom: 1px solid #768799;
        border-radius: 0;
        padding: 6px 2px;
        min-height: 36px;
        background: transparent;
      }
      .trigger:focus-visible { outline: 2px solid #005EB8; outline-offset: 1px; }
      .val-stack { display: flex; flex-direction: column; gap: 3px; }
      .val-primary { font-size: 15px; color: #141414; }
      .val-secondary { font-size: 15px; color: #141414; }
      .chev { color: #32383E; flex-shrink: 0; display: inline-flex; }
      .listbox {
        position: absolute;
        left: 0;
        right: 0;
        top: calc(100% + 2px);
        z-index: 40;
        background: #FFFFFF;
        border: 1px solid #005EB8;
        border-radius: 4px;
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.14);
        margin: 0;
        padding: 4px 0;
        list-style: none;
        max-height: 240px;
        overflow-y: auto;
      }
      .listbox[hidden] { display: none; }
      .opt {
        padding: 10px 14px;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 2px;
        font-size: 14.5px;
        color: #141414;
      }
      .opt:hover, .opt[aria-selected="true"] { background: #EAF3FC; color: #0B3D7A; font-weight: 600; }
      .opt-sub { font-size: 13px; color: #4A5560; font-weight: 400; }
    </style>
    <div class="wrap">
      <span class="lbl" id="sel-lbl"></span>
      <div class="ctrl">
        <button type="button" class="trigger" part="trigger" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="sel-lbl" aria-controls="sel-list">
          <span class="val-stack"><span class="val-primary"></span><span class="val-secondary"></span></span>
          <span class="chev" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
          </span>
        </button>
        <ul class="listbox" id="sel-list" role="listbox" aria-labelledby="sel-lbl" hidden></ul>
      </div>
    </div>
    <slot></slot>`;
    this._wrap = this.shadowRoot.querySelector('.wrap');
    this._lbl = this.shadowRoot.getElementById('sel-lbl');
    this._trigger = this.shadowRoot.querySelector('.trigger');
    this._valPrimary = this.shadowRoot.querySelector('.val-primary');
    this._valSecondary = this.shadowRoot.querySelector('.val-secondary');
    this._list = this.shadowRoot.getElementById('sel-list');
    this._slot = this.shadowRoot.querySelector('slot');

    this._trigger.addEventListener('click', () => this.setOpen(!this._open));
    this._trigger.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.setOpen(true);
      } else if (e.key === 'Escape') {
        this.setOpen(false);
      }
    });
    this._slot.addEventListener('slotchange', () => this._renderOptions());
    this._onDocClick = e => {
      if (this._open && !e.composedPath().includes(this)) this.setOpen(false);
    };
  }
  connectedCallback() {
    document.addEventListener('click', this._onDocClick);
    this._renderOptions();
  }
  disconnectedCallback() {
    document.removeEventListener('click', this._onDocClick);
  }
  attributeChangedCallback() { this._renderOptions(); }
  get value() { return this._value; }
  set value(v) {
    this._value = String(v ?? '');
    this.setAttribute('value', this._value);
    this._renderOptions();
  }
  setOpen(open) {
    this._open = Boolean(open);
    this._trigger.setAttribute('aria-expanded', String(this._open));
    this._list.hidden = !this._open;
  }
  _options() {
    return [...this.querySelectorAll('mds-select-option')].map(el => ({
      el,
      value: el.getAttribute('value') || el.getAttribute('label') || '',
      label: el.getAttribute('label') || el.textContent.trim(),
      secondary: el.getAttribute('secondary-text') || '',
      selected: el.getAttribute('selected') === 'true',
    }));
  }
  _renderOptions() {
    const label = this.getAttribute('label') || '';
    this._lbl.textContent = label;
    this._lbl.style.display = label ? 'block' : 'none';
    this._wrap.classList.toggle('inline', this.getAttribute('inline-label') === 'true');
    this._trigger.classList.toggle('line', this.getAttribute('variant') === 'line');

    const opts = this._options();
    if (!this._value) {
      const explicit = this.getAttribute('value');
      const sel = opts.find(o => (explicit ? o.value === explicit : o.selected)) || opts[0];
      this._value = sel ? sel.value : '';
    }
    const current = opts.find(o => o.value === this._value) || opts[0];
    this._valPrimary.textContent = current ? current.label : '';
    this._valSecondary.textContent = current ? current.secondary : '';
    this._valSecondary.style.display = current && current.secondary ? 'block' : 'none';

    this._list.innerHTML = '';
    for (const opt of opts) {
      const li = document.createElement('li');
      li.className = 'opt';
      li.setAttribute('role', 'option');
      li.setAttribute('tabindex', '0');
      li.setAttribute('aria-selected', String(opt.value === this._value));
      li.innerHTML = `<span>${esc(opt.label)}</span>${opt.secondary ? `<span class="opt-sub">${esc(opt.secondary)}</span>` : ''}`;
      const choose = () => {
        this._value = opt.value;
        this.setAttribute('value', opt.value);
        for (const o of opts) o.el.setAttribute('selected', String(o.value === opt.value));
        this.setOpen(false);
        this._renderOptions();
        this.dispatchEvent(new CustomEvent('mds-change', { detail: { value: opt.value, label: opt.label }, bubbles: true, composed: true }));
        this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
      };
      li.addEventListener('click', choose);
      li.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); }
        if (e.key === 'Escape') this.setOpen(false);
      });
      this._list.appendChild(li);
    }
  }
}
customElements.define('mds-select', MdsSelect);

class MdsDatepicker extends HTMLElement {
  static get observedAttributes() { return ['label', 'selected-date', 'min-date', 'max-date', 'name']; }
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._open = false;
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; position: relative; font-family: inherit; }
      label { display: block; font-size: 14px; font-weight: 400; color: #32383E; margin-bottom: 6px; }
      .box {
        display: flex;
        align-items: center;
        height: 44px;
        border: 1px solid #8E9AA6;
        border-radius: 3px;
        background: #FFFFFF;
        padding: 0 8px 0 11px;
      }
      .box:focus-within { border-color: #005EB8; box-shadow: 0 0 0 1px #005EB8; }
      input {
        width: 100%;
        min-width: 0;
        border: 0;
        outline: none;
        font-family: inherit;
        font-size: 15px;
        color: #141414;
        background: transparent;
      }
      .cal-btn {
        border: 0;
        background: transparent;
        color: #0E55B3;
        cursor: pointer;
        padding: 4px;
        display: inline-flex;
        align-items: center;
        flex-shrink: 0;
      }
      .pop {
        position: absolute;
        left: 0;
        top: calc(100% + 4px);
        z-index: 45;
        background: #FFFFFF;
        border: 1px solid #C4CDD6;
        border-radius: 6px;
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.16);
        padding: 12px;
        width: 248px;
      }
      .pop[hidden] { display: none; }
      .pop-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; font-size: 14px; font-weight: 600; }
      .pop-head button { border: 0; background: #EDF3FA; color: #0E55B3; border-radius: 4px; padding: 3px 8px; cursor: pointer; font-weight: 700; }
      .grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; text-align: center; font-size: 12.5px; }
      .dow { color: #6B747E; font-weight: 600; padding: 3px 0; }
      .day { border: 0; background: transparent; padding: 6px 0; border-radius: 4px; cursor: pointer; font: inherit; color: #141414; }
      .day:hover { background: #EAF3FC; color: #0E55B3; }
      .day.selected { background: #0D2C6B; color: #FFFFFF; font-weight: 700; }
    </style>
    <label for="dp-input"></label>
    <div class="box">
      <input id="dp-input" part="input" type="text" placeholder="mm/dd/yyyy">
      <button type="button" class="cal-btn" aria-label="Choose date">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <rect x="3" y="4" width="18" height="17" rx="2"/>
          <line x1="3" y1="9" x2="21" y2="9"/>
          <line x1="8" y1="2" x2="8" y2="6"/>
          <line x1="16" y1="2" x2="16" y2="6"/>
        </svg>
      </button>
    </div>
    <div class="pop" hidden></div>`;
    this._lbl = this.shadowRoot.querySelector('label');
    this._input = this.shadowRoot.getElementById('dp-input');
    this._calBtn = this.shadowRoot.querySelector('.cal-btn');
    this._pop = this.shadowRoot.querySelector('.pop');
    this._viewYear = 2026;
    this._viewMonth = 10;

    this._calBtn.addEventListener('click', () => {
      this._open = !this._open;
      if (this._open) this._renderCalendar();
      this._pop.hidden = !this._open;
    });

    const commit = () => {
      const iso = usToIsoDate(this._input.value);
      if (iso) {
        const disp = isoToUsDate(iso);
        this._input.value = disp;
        this.setAttribute('selected-date', disp);
        this.dispatchEvent(new CustomEvent('mds-change', { detail: { isoDate: iso, displayDate: disp }, bubbles: true, composed: true }));
        this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
      }
    };
    this._input.addEventListener('change', commit);
    this._input.addEventListener('blur', commit);
    this._onDocClick = e => {
      if (this._open && !e.composedPath().includes(this)) {
        this._open = false;
        this._pop.hidden = true;
      }
    };
  }
  connectedCallback() {
    document.addEventListener('click', this._onDocClick);
    this._sync();
  }
  disconnectedCallback() {
    document.removeEventListener('click', this._onDocClick);
  }
  attributeChangedCallback() { this._sync(); }
  get value() { return usToIsoDate(this._input.value) || ''; }
  get displayValue() { return this._input.value; }
  set value(v) {
    const iso = usToIsoDate(v);
    const disp = iso ? isoToUsDate(iso) : String(v || '');
    this._input.value = disp;
    this.setAttribute('selected-date', disp);
  }
  _sync() {
    const lbl = this.getAttribute('label') || 'Date';
    this._lbl.textContent = lbl;
    this._input.setAttribute('aria-label', lbl);
    const sel = this.getAttribute('selected-date') || '';
    if (sel) {
      const iso = usToIsoDate(sel);
      const disp = iso ? isoToUsDate(iso) : sel;
      if (this._input.value !== disp) this._input.value = disp;
      if (iso) {
        const [y, m] = iso.split('-').map(Number);
        this._viewYear = y;
        this._viewMonth = m - 1;
      }
    }
  }
  _renderCalendar() {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const first = new Date(Date.UTC(this._viewYear, this._viewMonth, 1));
    const startDow = first.getUTCDay();
    const daysInMonth = new Date(Date.UTC(this._viewYear, this._viewMonth + 1, 0)).getUTCDate();
    const currentIso = this.value;
    let cells = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => `<div class="dow">${d}</div>`).join('');
    for (let i = 0; i < startDow; i++) cells += '<div></div>';
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${this._viewYear}-${String(this._viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells += `<button type="button" class="day${iso === currentIso ? ' selected' : ''}" data-iso="${iso}">${d}</button>`;
    }
    this._pop.innerHTML = `
      <div class="pop-head">
        <button type="button" class="prev" aria-label="Previous month">&lsaquo;</button>
        <span>${months[this._viewMonth]} ${this._viewYear}</span>
        <button type="button" class="next" aria-label="Next month">&rsaquo;</button>
      </div>
      <div class="grid">${cells}</div>`;
    this._pop.querySelector('.prev').addEventListener('click', () => {
      this._viewMonth -= 1;
      if (this._viewMonth < 0) { this._viewMonth = 11; this._viewYear -= 1; }
      this._renderCalendar();
    });
    this._pop.querySelector('.next').addEventListener('click', () => {
      this._viewMonth += 1;
      if (this._viewMonth > 11) { this._viewMonth = 0; this._viewYear += 1; }
      this._renderCalendar();
    });
    this._pop.querySelectorAll('.day').forEach(btn => {
      btn.addEventListener('click', () => {
        const iso = btn.dataset.iso;
        const disp = isoToUsDate(iso);
        this._input.value = disp;
        this.setAttribute('selected-date', disp);
        this._open = false;
        this._pop.hidden = true;
        this.dispatchEvent(new CustomEvent('mds-change', { detail: { isoDate: iso, displayDate: disp }, bubbles: true, composed: true }));
        this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
      });
    });
  }
}
customElements.define('mds-datepicker', MdsDatepicker);

class MdsSearchBox extends HTMLElement {
  static get observedAttributes() { return ['placeholder', 'input-value']; }
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; font-family: inherit; }
      .box {
        display: flex;
        align-items: center;
        gap: 10px;
        height: 44px;
        border: 1px solid #8E9AA6;
        border-radius: 3px;
        padding: 0 12px;
        background: #FFFFFF;
      }
      .box:focus-within { border-color: #005EB8; box-shadow: 0 0 0 1px #005EB8; }
      .ico { color: #525D67; display: inline-flex; flex-shrink: 0; }
      input {
        width: 100%;
        border: 0;
        outline: none;
        font-family: inherit;
        font-size: 15px;
        color: #141414;
        background: transparent;
      }
      .clear {
        border: 0;
        background: transparent;
        color: #525D67;
        cursor: pointer;
        font-size: 18px;
        padding: 0 2px;
      }
      .clear[hidden] { display: none; }
    </style>
    <div class="box">
      <span class="ico" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.5" y2="16.5"/></svg>
      </span>
      <input type="search" part="input" aria-label="Search for existing payees">
      <button type="button" class="clear" aria-label="Clear search" hidden>&times;</button>
    </div>`;
    this._input = this.shadowRoot.querySelector('input');
    this._clear = this.shadowRoot.querySelector('.clear');
    const emit = () => {
      this._clear.hidden = !this._input.value;
      this.setAttribute('input-value', this._input.value);
      this.dispatchEvent(new CustomEvent('mds-search', { detail: { value: this._input.value }, bubbles: true, composed: true }));
    };
    this._input.addEventListener('input', emit);
    this._clear.addEventListener('click', () => {
      this._input.value = '';
      emit();
      this._input.focus();
    });
  }
  get value() { return this._input.value; }
  set value(v) {
    this._input.value = String(v ?? '');
    this._clear.hidden = !this._input.value;
  }
  connectedCallback() { this._sync(); }
  attributeChangedCallback() { this._sync(); }
  _sync() {
    this._input.placeholder = this.getAttribute('placeholder') || 'Search';
    const val = this.getAttribute('input-value');
    if (val !== null && this._input.value !== val) {
      this._input.value = val;
      this._clear.hidden = !val;
    }
  }
}
customElements.define('mds-search-box', MdsSearchBox);

export { parseCurrencyToCents, formatCents, isoToUsDate, usToIsoDate };
