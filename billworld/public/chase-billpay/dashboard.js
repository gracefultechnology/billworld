import { parseCurrencyToCents, formatCents, isoToUsDate } from './mds-components.js';

const root = document.getElementById('chase-billpay-root');

const CHASE_WORDMARK_WHITE = `<svg width="122" height="23" viewBox="0 0 126 24" fill="none" aria-hidden="true">
  <path fill-rule="evenodd" clip-rule="evenodd" d="M79.748 2.8623V21.1256H95.371L93.4007 17.912H83.3234V13.283H93.0805V10.1847H83.3234V6.00381H93.3792L95.3238 2.8623H79.748Z" fill="#FFFFFF"/>
  <path fill-rule="evenodd" clip-rule="evenodd" d="M5.80737 2.8623C2.10304 2.8623 0.230469 5.18516 0.230469 8.57403V15.3895C0.230469 19.3042 2.64022 21.1334 5.78589 21.1334L16.958 21.129L14.8877 17.7911H6.47776C4.69006 17.7911 3.91116 17.1266 3.91116 15.0612V8.87465C3.91116 6.87682 4.56866 6.09699 6.52718 6.09699H14.9758L16.9633 2.8623H5.80737Z" fill="#FFFFFF"/>
  <path fill-rule="evenodd" clip-rule="evenodd" d="M64.1257 2.85743C61.9846 2.85743 59.7929 4.18747 59.7929 7.60075V8.47709C59.7929 12.0335 61.9029 13.3912 64.014 13.4079H71.4216C72.194 13.4079 72.8161 13.5366 72.8161 14.8777V16.4296C72.7957 17.6376 72.2145 17.9116 71.3969 17.9116H61.6505L59.6522 21.1252H71.6268C74.5135 21.1252 76.4721 19.6432 76.4721 16.2166V14.9598C76.4721 11.6508 74.6478 10.0811 71.8277 10.0811H64.7542C63.97 10.0811 63.4231 9.86703 63.4231 8.66123L63.4221 7.39997C63.4221 6.37831 63.8013 6.00559 64.7145 6.00559L73.9893 5.99894L75.9317 2.85632L64.1257 2.85743Z" fill="#FFFFFF"/>
  <path fill-rule="evenodd" clip-rule="evenodd" d="M46.2947 2.86829L37.9019 21.1305H41.8662L43.5014 17.3645H52.6182L54.2437 21.1305H58.2263L49.8228 2.86829H46.2947ZM48.0491 6.66094L51.2753 14.2507H44.8454L48.0491 6.66094Z" fill="#FFFFFF"/>
  <path fill-rule="evenodd" clip-rule="evenodd" d="M110.243 0C109.786 0 109.422 0.380486 109.422 0.851933V6.78663H124.616L117.695 0H110.243Z" fill="#FFFFFF"/>
  <path fill-rule="evenodd" clip-rule="evenodd" d="M125.173 8.58806C125.173 8.11661 124.809 7.73834 124.35 7.73834H118.605V23.4259L125.173 16.2832V8.58806Z" fill="#FFFFFF"/>
  <path fill-rule="evenodd" clip-rule="evenodd" d="M116.853 24C117.304 24 117.678 23.6195 117.678 23.1503V17.2156H102.482L109.399 23.9989L116.853 24Z" fill="#FFFFFF"/>
  <path fill-rule="evenodd" clip-rule="evenodd" d="M101.924 15.4182C101.924 15.8841 102.295 16.2623 102.747 16.2623H108.497V0.573669L101.93 7.72082L101.924 15.4182Z" fill="#FFFFFF"/>
  <path fill-rule="evenodd" clip-rule="evenodd" d="M32.3789 2.8623V10.1082H22.6035V2.8623H19.0453V21.1334H22.6035V13.283H32.3789V21.1334H35.9468V2.8623H32.3789Z" fill="#FFFFFF"/>
</svg>`;

const CHASE_OCTAGON_WHITE = `<svg width="26" height="26" viewBox="101 0 25 24" fill="none" aria-hidden="true">
  <path fill-rule="evenodd" clip-rule="evenodd" d="M110.243 0C109.786 0 109.422 0.380486 109.422 0.851933V6.78663H124.616L117.695 0H110.243Z" fill="#FFFFFF"/>
  <path fill-rule="evenodd" clip-rule="evenodd" d="M125.173 8.58806C125.173 8.11661 124.809 7.73834 124.35 7.73834H118.605V23.4259L125.173 16.2832V8.58806Z" fill="#FFFFFF"/>
  <path fill-rule="evenodd" clip-rule="evenodd" d="M116.853 24C117.304 24 117.678 23.6195 117.678 23.1503V17.2156H102.482L109.399 23.9989L116.853 24Z" fill="#FFFFFF"/>
  <path fill-rule="evenodd" clip-rule="evenodd" d="M101.924 15.4182C101.924 15.8841 102.295 16.2623 102.747 16.2623H108.497V0.573669L101.93 7.72082L101.924 15.4182Z" fill="#FFFFFF"/>
</svg>`;

const MOBILE_PHONE_SVG = `<svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
  <path d="M15.0895 4.39898L4.3981 15.0904C3.08593 16.4026 3.08593 18.53 4.3981 19.8422L28.1569 43.601C29.469 44.9131 31.5965 44.9131 32.9086 43.601L43.6001 32.9095C44.9123 31.5974 44.9123 29.4699 43.6001 28.1578L19.8413 4.39897C18.5291 3.08681 16.4017 3.08681 15.0895 4.39898Z" fill="#EAF6FF"/>
  <path d="M31.56 3.84009H16.44C14.5843 3.84009 13.08 5.34441 13.08 7.20009V40.8001C13.08 42.6558 14.5843 44.1601 16.44 44.1601H31.56C33.4157 44.1601 34.92 42.6558 34.92 40.8001V7.20009C34.92 5.34441 33.4157 3.84009 31.56 3.84009Z" fill="#002F6C"/>
  <path d="M31.56 5.52002H16.44C15.5122 5.52002 14.76 6.27218 14.76 7.20002V40.8C14.76 41.7279 15.5122 42.48 16.44 42.48H31.56C32.4878 42.48 33.24 41.7279 33.24 40.8V7.20002C33.24 6.27218 32.4878 5.52002 31.56 5.52002Z" fill="#FFFFFF"/>
  <path d="M33.24 20.6399V40.7999C33.24 41.2455 33.063 41.6728 32.7479 41.9878C32.4329 42.3029 32.0056 42.4799 31.56 42.4799H16.44C15.9944 42.4799 15.5671 42.3029 15.2521 41.9878C14.937 41.6728 14.76 41.2455 14.76 40.7999V39.1199L33.24 20.6399Z" fill="#EAF6FF"/>
  <path d="M26.52 37.4399H21.48C21.0161 37.4399 20.64 37.816 20.64 38.2799C20.64 38.7439 21.0161 39.1199 21.48 39.1199H26.52C26.9839 39.1199 27.36 38.7439 27.36 38.2799C27.36 37.816 26.9839 37.4399 26.52 37.4399Z" fill="#002F6C"/>
  <path d="M29.88 8.87988H18.12V16.4399H29.88V8.87988Z" fill="#3F9CF3"/>
  <path d="M22.32 19.8H18.12V23.16H22.32V19.8Z" fill="#3F9CF3"/>
  <path d="M29.88 26.52H18.12V29.88H29.88V26.52Z" fill="#FFB619"/>
  <path d="M29.88 29.88H24L27.36 26.52H29.88V29.88Z" fill="#FF9D4D"/>
</svg>`;

const app = {
  config: null,
  mfaStep: 'mobile_prompt', // 'mobile_prompt' | 'mobile_waiting' | 'choose_method' | 'enter_code'
  mfaChannel: 'sms',
  mfaDestination: '',
  mfaError: '',
  mfaQrOpen: false,
  mfaHelpOpen: false,
  mfaResent: false,
  mfaPollTimer: null,
  mfaPollBusy: false,

  overviewData: null,
  hubData: null,
  hubStatusFilter: 'All',
  paybillsData: null,
  searchQuery: '',
  categoryFilter: 'ALL',
  sortOrder: 'recent',
  expandedPayees: new Set(),
  revealedAccounts: new Set(),
  drafts: {}, // payeeId -> { amountRaw, cents, sendOn, deliverBy, memo, fundingAccountId }
  activeQuote: null,
  submittingPayment: false,
  lastConfirmation: null,
  confirmationData: null,
  confirmationExpanded: false,
  cancellationPolicyOpen: false,
  activityExpandedId: null,
  pageError: '',
};

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function addBusinessDaysIso(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  let added = 0;
  while (added < days) {
    dt.setUTCDate(dt.getUTCDate() + 1);
    const wd = dt.getUTCDay();
    if (wd !== 0 && wd !== 6) added += 1;
  }
  return dt.toISOString().slice(0, 10);
}

function formatLongDate(isoDate) {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate || '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0));
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

async function apiGet(path) {
  const res = await fetch(path, { credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function apiPost(path, payload = {}) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function currentRoute() {
  return (window.location.hash || '#/dashboard/overview').replace(/^#/, '');
}

function goHash(hash) {
  if (window.location.hash === hash) renderRoute();
  else window.location.hash = hash;
}

function renderNavyHeader(activeNav) {
  return `
    <header class="chbp-navy-header">
      <div class="chbp-navy-top">
        <div class="chbp-navy-left">
          <a class="chbp-navy-menu-btn" href="/stub/dashboard-menu" aria-label="Main menu">
            <svg width="20" height="20" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
              <path d="M4.077 7.932h24v2h-24zm0 7.013h24v2h-24zm0 7.069h24v2h-24z"/>
            </svg>
          </a>
          <a href="#/dashboard/overview" aria-label="Chase Online overview">${CHASE_WORDMARK_WHITE}</a>
        </div>
        <div class="chbp-navy-right">
          <a class="chbp-navy-icon-link" href="/stub/header-search" aria-label="Search Chase">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.5" y2="16.5"/></svg>
          </a>
          <a class="chbp-navy-icon-link" href="/stub/header-help" aria-label="Help and support">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2.9-1.2 1.8"/><circle cx="12" cy="17" r="0.8" fill="currentColor"/></svg>
          </a>
          <a class="chbp-navy-icon-link" href="/stub/header-profile" aria-label="Profile and settings">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="9.5" r="2.8"/><path d="M7.2 18.2c1.2-2 2.8-3 4.8-3s3.6 1 4.8 3"/></svg>
          </a>
          <button type="button" id="chbp-signout-btn" class="chbp-signout-btn">Sign out</button>
        </div>
      </div>
      <div class="chbp-navy-nav-row">
        <mds-navigation-bar>
          <mds-navigation-bar-item id="nav-accounts" text="Accounts" href="#/dashboard/overview" selected="${activeNav === 'accounts'}"></mds-navigation-bar-item>
          <mds-navigation-bar-item id="nav-pay-transfer" text="Pay & transfer" href="#/dashboard/paymentHub" selected="${activeNav === 'pay'}"></mds-navigation-bar-item>
          <mds-navigation-bar-item id="nav-collect" text="Collect & deposit" href="/stub/collect-and-deposit" selected="false"></mds-navigation-bar-item>
          <mds-navigation-bar-item id="nav-investments" text="Investments" href="/stub/investments" selected="false"></mds-navigation-bar-item>
          <mds-navigation-bar-item id="nav-access" text="Access & security" href="/stub/access-and-security" selected="false"></mds-navigation-bar-item>
        </mds-navigation-bar>
      </div>
    </header>
  `;
}

function renderPayBillsSubnav(activeTab) {
  return `
    <div class="chbp-paybills-bar">
      <div class="chbp-paybills-bar-inner">
        <div class="chbp-paybills-green-badge">Pay bills</div>
        <nav class="chbp-paybills-tabs" aria-label="Pay bills navigation">
          <a id="tab-schedule-payment" class="chbp-paybills-tab${activeTab === 'schedule' ? ' active' : ''}" href="#/dashboard/manageMultipleBills/payments/index">Schedule payment</a>
          <a id="tab-payment-activity" class="chbp-paybills-tab${activeTab === 'activity' ? ' active' : ''}" href="#/dashboard/manageMultipleBills/activity">Payment activity</a>
          <a class="chbp-paybills-tab" href="/stub/manage-payees">Manage payees</a>
          <a class="chbp-paybills-tab" href="/stub/billpay-external-accounts">External accounts</a>
        </nav>
      </div>
    </div>
  `;
}

function bindSignOut() {
  document.getElementById('chbp-signout-btn')?.addEventListener('click', async () => {
    try { await apiPost('/api/chase-billpay/logout'); } catch {}
    window.location.href = '/web/auth/logon';
  });
}

/* ==================== 2FA / CONFIRM YOUR IDENTITY ==================== */
function stopMfaPolling() {
  if (app.mfaPollTimer) {
    clearInterval(app.mfaPollTimer);
    app.mfaPollTimer = null;
  }
  app.mfaPollBusy = false;
}

function startMfaPolling() {
  if (app.mfaPollTimer) return;
  const poll = async () => {
    if (app.mfaPollBusy || app.mfaStep !== 'mobile_waiting') return;
    app.mfaPollBusy = true;
    try {
      const status = await apiGet('/api/chase-billpay/mfa/status');
      if (app.mfaStep !== 'mobile_waiting') return;
      if (status.authenticated || status.mfaVerified) {
        stopMfaPolling();
        app.config = await apiGet('/api/chase-billpay/config');
        goHash('#/dashboard/overview');
      }
    } catch (err) {
      if (err.status === 401) {
        stopMfaPolling();
        window.location.href = '/web/auth/logon';
      }
    } finally {
      app.mfaPollBusy = false;
    }
  };
  app.mfaPollTimer = setInterval(poll, 500);
}

function renderMfa() {
  document.title = 'Confirm Your Identity - chase.com';
  document.body.classList.add('chbp-white-canvas');
  if (app.mfaStep !== 'mobile_waiting') stopMfaPolling();
  const cfg = app.config || {};
  const device = cfg.deviceName || 'Registered iPhone';
  const maskedPhone = cfg.maskedPhone || '(***) ***-0194';
  const maskedEmail = cfg.maskedEmail || 'm•••@billworld.test';
  const errBanner = app.mfaError ? `<div class="chbp-alert-error" role="alert">${esc(app.mfaError)}</div>` : '';

  let content = '';
  if (app.mfaStep === 'mobile_prompt') {
    content = `
      <div class="chbp-mfa-hero">
        ${MOBILE_PHONE_SVG}
        <h1>Sign into our mobile app</h1>
      </div>
      <p class="chbp-mfa-copy">Answer the questions in our mobile app to confirm it's you.</p>
      <div class="chbp-mfa-meta-label">Sign in on</div>
      <div class="chbp-mfa-meta-value">${esc(device)}</div>

      <div class="chbp-mfa-qr-card">
        <button type="button" id="mfa-qr-toggle" class="chbp-mfa-qr-toggle" aria-expanded="${app.mfaQrOpen}">
          <span aria-hidden="true">${app.mfaQrOpen ? '▾' : '▸'}</span>
          <span>Or scan the QR code</span>
        </button>
        ${app.mfaQrOpen ? `
          <div class="chbp-mfa-qr-body">
            <svg width="112" height="112" viewBox="0 0 112 112" aria-label="Verification QR code" style="display:block;margin-bottom:8px;border:1px solid #d5dce2;padding:6px">
              <rect x="6" y="6" width="28" height="28" fill="#141414"/><rect x="12" y="12" width="16" height="16" fill="#fff"/><rect x="16" y="16" width="8" height="8" fill="#141414"/>
              <rect x="78" y="6" width="28" height="28" fill="#141414"/><rect x="84" y="12" width="16" height="16" fill="#fff"/><rect x="88" y="16" width="8" height="8" fill="#141414"/>
              <rect x="6" y="78" width="28" height="28" fill="#141414"/><rect x="12" y="84" width="16" height="16" fill="#fff"/><rect x="16" y="88" width="8" height="8" fill="#141414"/>
              <rect x="44" y="14" width="10" height="10" fill="#141414"/><rect x="60" y="22" width="8" height="8" fill="#141414"/>
              <rect x="44" y="44" width="24" height="24" fill="#141414"/><rect x="50" y="50" width="12" height="12" fill="#fff"/><rect x="54" y="54" width="4" height="4" fill="#141414"/>
              <rect x="78" y="48" width="10" height="18" fill="#141414"/><rect x="94" y="62" width="12" height="12" fill="#141414"/>
              <rect x="46" y="82" width="18" height="8" fill="#141414"/><rect x="74" y="84" width="24" height="16" fill="#141414"/>
            </svg>
            <div>Point your ${esc(device)} camera at this code to open Chase mobile verification, or choose <strong>Try a different method</strong>.</div>
          </div>` : ''}
      </div>

      <div class="chbp-mfa-links">
        <div>
          <mds-link id="mfa-help-link" text="Having trouble?" is-button="true"></mds-link>
          ${app.mfaHelpOpen ? `<div class="chbp-mfa-help-box">If you don't have your registered mobile app nearby, choose <strong>Try a different method</strong> to get a 6-digit text message or email code.</div>` : ''}
        </div>
        <div>
          <mds-link id="mfa-diff-method" text="Try a different method" end-icon="ico_chevron_right" is-button="true"></mds-link>
        </div>
      </div>

      ${errBanner}

      <div class="chbp-mfa-actions">
        <mds-button id="mfa-cancel-btn" variant="secondary" text="Cancel"></mds-button>
        <mds-button id="mfa-mobile-next-btn" variant="primary" text="Next"></mds-button>
      </div>
    `;
  } else if (app.mfaStep === 'mobile_waiting') {
    content = `
      <div class="chbp-mfa-hero">
        ${MOBILE_PHONE_SVG}
        <h1>We sent a notification to your registered phone</h1>
      </div>
      <p class="chbp-mfa-copy">Open the Chase mobile app on <strong>${esc(device)}</strong> and answer the prompts to confirm it's you.</p>
      <div class="chbp-mfa-notice" role="status" aria-live="polite">
        ${app.mfaResent ? '<strong>Another notification was sent.</strong> ' : ''}Waiting for approval on <strong>${esc(device)}</strong>. This page will continue automatically once you confirm in the Chase mobile app.
      </div>
      ${errBanner}
      <div class="chbp-mfa-links">
        <div><mds-link id="mfa-resend-push" text="Get another notification" is-button="true"></mds-link></div>
        <div><mds-link id="mfa-diff-method" text="Try a different method" end-icon="ico_chevron_right" is-button="true"></mds-link></div>
      </div>
      <div class="chbp-mfa-actions">
        <mds-button id="mfa-back-mobile" variant="secondary" text="Cancel"></mds-button>
      </div>
    `;
  } else if (app.mfaStep === 'choose_method') {
    content = `
      <div class="chbp-mfa-hero">
        ${MOBILE_PHONE_SVG}
        <h1>Choose how to confirm your identity</h1>
      </div>
      <p class="chbp-mfa-copy">Select how you'd like to receive a one-time identification code.</p>
      ${errBanner}
      <div class="chbp-mfa-method-list">
        <button type="button" id="mfa-choose-sms" class="chbp-mfa-method-card selected">
          <div>
            <div class="chbp-mfa-method-title">Get a text</div>
            <div class="chbp-mfa-method-sub">Send a 6-digit code to ${esc(maskedPhone)}</div>
          </div>
          <span aria-hidden="true" style="color:#0E55B3;font-size:20px">&rsaquo;</span>
        </button>
        <button type="button" id="mfa-choose-email" class="chbp-mfa-method-card">
          <div>
            <div class="chbp-mfa-method-title">Get an email</div>
            <div class="chbp-mfa-method-sub">Send a 6-digit code to ${esc(maskedEmail)}</div>
          </div>
          <span aria-hidden="true" style="color:#0E55B3;font-size:20px">&rsaquo;</span>
        </button>
        <button type="button" id="mfa-choose-mobile" class="chbp-mfa-method-card">
          <div>
            <div class="chbp-mfa-method-title">Sign into our mobile app</div>
            <div class="chbp-mfa-method-sub">Approve on ${esc(device)}</div>
          </div>
          <span aria-hidden="true" style="color:#0E55B3;font-size:20px">&rsaquo;</span>
        </button>
      </div>
      <div class="chbp-mfa-actions">
        <mds-button id="mfa-back-prompt" variant="secondary" text="Back"></mds-button>
      </div>
    `;
  } else if (app.mfaStep === 'enter_code') {
    content = `
      <div class="chbp-mfa-hero">
        ${MOBILE_PHONE_SVG}
        <h1>Enter your code</h1>
      </div>
      <p class="chbp-mfa-copy">We sent a 6-digit identification code to <strong>${esc(app.mfaDestination || maskedPhone)}</strong>.</p>
      ${app.mfaResent ? `<div class="chbp-mfa-notice" role="status">A new identification code has been sent.</div>` : ''}
      ${errBanner}
      <form id="mfa-code-form" novalidate>
        <div style="margin: 22px 0 18px">
          <mds-text-input
            id="mfa-otp-input"
            label="Identification code"
            placeholder="6-digit code"
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength="6"
          ></mds-text-input>
        </div>
        <div class="chbp-mfa-links" style="margin-bottom:24px">
          <div><mds-link id="mfa-resend-code" text="Request a new code" is-button="true"></mds-link></div>
          <div><mds-link id="mfa-diff-method" text="Try a different method" end-icon="ico_chevron_right" is-button="true"></mds-link></div>
        </div>
        <div class="chbp-mfa-actions">
          <mds-button id="mfa-cancel-btn" variant="secondary" text="Cancel"></mds-button>
          <mds-button id="mfa-verify-next-btn" variant="primary" type="submit" text="Next"></mds-button>
        </div>
      </form>
    `;
  }

  root.innerHTML = `
    <header class="chbp-mfa-bar" aria-label="Chase">${CHASE_OCTAGON_WHITE}</header>
    <main class="chbp-mfa-main">
      <div class="chbp-mfa-eyebrow">Confirm Your Identity</div>
      ${content}
    </main>
  `;

  document.getElementById('mfa-qr-toggle')?.addEventListener('click', () => {
    app.mfaQrOpen = !app.mfaQrOpen;
    renderMfa();
  });
  document.getElementById('mfa-help-link')?.addEventListener('mds-link-click', () => {
    app.mfaHelpOpen = !app.mfaHelpOpen;
    renderMfa();
  });
  document.getElementById('mfa-diff-method')?.addEventListener('mds-link-click', () => {
    stopMfaPolling();
    app.mfaError = '';
    app.mfaResent = false;
    app.mfaStep = 'choose_method';
    renderMfa();
  });
  document.getElementById('mfa-cancel-btn')?.addEventListener('click', async () => {
    stopMfaPolling();
    try { await apiPost('/api/chase-billpay/logout'); } catch {}
    window.location.href = '/web/auth/logon';
  });
  document.getElementById('mfa-back-mobile')?.addEventListener('click', () => {
    stopMfaPolling();
    app.mfaError = '';
    app.mfaStep = 'mobile_prompt';
    renderMfa();
  });
  document.getElementById('mfa-back-prompt')?.addEventListener('click', () => {
    stopMfaPolling();
    app.mfaError = '';
    app.mfaStep = 'mobile_prompt';
    renderMfa();
  });

  document.getElementById('mfa-mobile-next-btn')?.addEventListener('click', async () => {
    app.mfaError = '';
    try {
      await apiPost('/api/chase-billpay/mfa/request', { channel: 'mobile_push' });
      app.mfaStep = 'mobile_waiting';
      app.mfaResent = false;
      renderMfa();
    } catch (e) {
      app.mfaError = e.message;
      renderMfa();
    }
  });

  document.getElementById('mfa-resend-push')?.addEventListener('mds-link-click', async () => {
    app.mfaError = '';
    try {
      await apiPost('/api/chase-billpay/mfa/request', { channel: 'mobile_push' });
      app.mfaResent = true;
      renderMfa();
    } catch (e) {
      app.mfaError = e.message;
      renderMfa();
    }
  });

  if (app.mfaStep === 'mobile_waiting') {
    startMfaPolling();
  }

  const requestCode = async channel => {
    app.mfaError = '';
    try {
      const r = await apiPost('/api/chase-billpay/mfa/request', { channel });
      app.mfaChannel = channel;
      app.mfaDestination = r.destination;
      app.mfaStep = 'enter_code';
      app.mfaResent = false;
      renderMfa();
      document.getElementById('mfa-otp-input')?.focus();
    } catch (e) {
      app.mfaError = e.message;
      renderMfa();
    }
  };

  document.getElementById('mfa-choose-sms')?.addEventListener('click', () => requestCode('sms'));
  document.getElementById('mfa-choose-email')?.addEventListener('click', () => requestCode('email'));
  document.getElementById('mfa-choose-mobile')?.addEventListener('click', async () => {
    app.mfaError = '';
    try {
      await apiPost('/api/chase-billpay/mfa/request', { channel: 'mobile_push' });
      app.mfaStep = 'mobile_waiting';
      app.mfaResent = false;
      renderMfa();
    } catch (e) {
      app.mfaError = e.message;
      renderMfa();
    }
  });

  document.getElementById('mfa-resend-code')?.addEventListener('mds-link-click', async () => {
    app.mfaError = '';
    try {
      const r = await apiPost('/api/chase-billpay/mfa/request', { channel: app.mfaChannel });
      app.mfaDestination = r.destination;
      app.mfaResent = true;
      renderMfa();
    } catch (e) {
      app.mfaError = e.message;
      renderMfa();
    }
  });

  document.getElementById('mfa-code-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    app.mfaError = '';
    const otpEl = document.getElementById('mfa-otp-input');
    const code = String(otpEl?.value || '').trim();
    try {
      await apiPost('/api/chase-billpay/mfa/verify', { code });
      app.config = await apiGet('/api/chase-billpay/config');
      goHash('#/dashboard/overview');
    } catch (err) {
      app.mfaError = err.message;
      renderMfa();
    }
  });
}

/* ==================== ACCOUNTS OVERVIEW ==================== */
async function renderOverview() {
  document.title = 'Accounts - chase.com';
  document.body.classList.remove('chbp-white-canvas');
  app.overviewData = await apiGet('/api/chase-billpay/overview');
  const acct = app.overviewData.account;

  const exploreItems = [
    ['Checking', 'explore-checking', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="12" rx="2"/><line x1="6" y1="10" x2="14" y2="10"/><line x1="6" y1="14" x2="11" y2="14"/></svg>'],
    ['Credit cards', 'explore-credit-cards', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/></svg>'],
    ['Loans & financing', 'explore-loans', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><text x="12" y="16" text-anchor="middle" fill="currentColor" stroke="none" font-size="11" font-weight="700">$</text></svg>'],
    ['Savings & CDs', 'explore-savings', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 13c0-4 3-7 7-7s7 3 7 7c0 3-2 5-4 6v2h-6v-2c-2-1-4-3-4-6z"/></svg>'],
    ['Retirement', 'explore-retirement', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 12V4a8 8 0 0 1 8 8h-8z" fill="#3F9CF3" stroke="none"/></svg>'],
    ['Home loans', 'explore-home-loans', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 11 12 4l8 7v9H4z"/></svg>'],
    ['See your offers', 'explore-offers', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="7" width="16" height="12" rx="2"/><path d="M8 7V5a4 4 0 0 1 8 0v2"/></svg>'],
    ['Knowledge center', 'explore-knowledge', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 10 12 5l10 5-10 5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/></svg>'],
  ];

  root.innerHTML = `
    ${renderNavyHeader('accounts')}
    <div class="chbp-subnav-bar">
      <div class="chbp-subnav-inner">
        <a class="chbp-subnav-pill" href="#/dashboard/overview">Overview</a>
        <a class="chbp-subnav-link" href="/stub/statements-documents">Statements &amp; documents</a>
        <a class="chbp-subnav-link" href="/stub/profile-settings">Profile &amp; settings</a>
      </div>
    </div>

    <main class="chbp-page-wrap">
      <h1 class="chbp-greeting">Good afternoon</h1>

      <div class="chbp-overview-grid">
        <div>
          <section class="chbp-card" aria-label="Bank accounts">
            <div class="chbp-card-header">
              <span>Bank accounts</span>
              <div style="display:flex;align-items:center;gap:14px">
                <a href="/stub/print-bank-accounts" aria-label="Print bank accounts" style="color:#0E55B3;display:inline-flex">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 9V3h12v6"/><rect x="4" y="9" width="16" height="8" rx="1.5"/><path d="M7 14h10v7H7z" fill="#fff"/></svg>
                </a>
                <span aria-hidden="true" style="color:#32383E">&and;</span>
              </div>
            </div>
            <div class="chbp-card-subhead">PERSONAL</div>
            <div class="chbp-account-row">
              <div class="chbp-account-top">
                <a class="chbp-account-link" href="/stub/account-detail-4812">
                  <span>${esc(acct.name)}</span>
                  <span aria-hidden="true">&rsaquo;</span>
                </a>
                <div class="chbp-account-actions">
                  <mds-button id="overview-transfer-btn" variant="navy-compact" text="Transfer money"></mds-button>
                  <mds-button id="overview-more-btn" variant="secondary-compact" text="More ▾"></mds-button>
                </div>
              </div>
              <div class="chbp-account-balances">
                <div>
                  <div class="chbp-balance-main" id="overview-available-balance">${esc(acct.availableBalanceFormatted)}</div>
                  <span class="chbp-balance-caption">Available balance</span>
                </div>
                <div>
                  <div class="chbp-balance-secondary" id="overview-present-balance">${esc(acct.presentBalanceFormatted)}</div>
                  <span class="chbp-balance-caption">Present balance</span>
                </div>
              </div>
            </div>
          </section>

          <section class="chbp-card">
            <a href="/stub/overview-pending-approvals" style="display:flex;justify-content:space-between;align-items:center;padding:18px 20px;text-decoration:none;color:#141414;font-weight:600">
              <span>Pending approvals (0)</span>
              <span aria-hidden="true" style="color:#0E55B3">&rsaquo;</span>
            </a>
          </section>

          <section class="chbp-card">
            <div class="chbp-card-header">
              <span>External accounts</span>
              <span aria-hidden="true">&and;</span>
            </div>
            <div class="chbp-card-body-center">
              <p style="margin:0 0 18px">Link your external accounts to better organize your money, budget and plan for the future.</p>
              <a class="chbp-btn-light" href="/stub/link-external-account">Link account</a>
            </div>
          </section>

          <section class="chbp-card">
            <a href="/stub/overview-cashback-offer" style="display:flex;align-items:center;gap:18px;padding:18px 20px;text-decoration:none;color:#141414">
              <div style="width:82px;height:52px;border-radius:6px;background:linear-gradient(135deg,#1A2433,#3B4E6B);color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;flex-shrink:0">CHASE</div>
              <div>
                <div style="font-size:16px;font-weight:600;margin-bottom:4px">Earn $200 cash back bonus</div>
                <div style="font-size:13.5px;color:#525D67">Explore Chase Freedom Unlimited rewards on everyday purchases.</div>
              </div>
            </a>
          </section>
        </div>

        <aside>
          <section class="chbp-card">
            <div class="chbp-card-header"><span>See your free credit score</span></div>
            <a class="chbp-credit-row" href="/stub/credit-journey">
              <svg width="44" height="32" viewBox="0 0 44 32" fill="none" aria-hidden="true">
                <path d="M6 26a16 16 0 0 1 32 0" stroke="#D9534F" stroke-width="5" stroke-dasharray="12 40"/>
                <path d="M6 26a16 16 0 0 1 32 0" stroke="#F0AD4E" stroke-width="5" stroke-dasharray="0 13 13 40"/>
                <path d="M6 26a16 16 0 0 1 32 0" stroke="#3E856B" stroke-width="5" stroke-dasharray="0 27 25 40"/>
                <line x1="22" y1="26" x2="31" y2="15" stroke="#141414" stroke-width="2.2" stroke-linecap="round"/>
              </svg>
              <span style="flex:1;font-size:14px;line-height:1.45">Get credit and identity monitoring with Chase Credit Journey<sup>&reg;</sup>.</span>
              <span aria-hidden="true" style="color:#5B6670;font-size:18px">&rsaquo;</span>
            </a>
          </section>

          <section class="chbp-card">
            <div class="chbp-card-header"><span>Explore products</span></div>
            <div class="chbp-explore-grid">
              ${exploreItems.map(([label, slug, svg]) => `
                <a class="chbp-explore-tile" href="/stub/${slug}">
                  <span class="chbp-explore-circle" aria-hidden="true">${svg}</span>
                  <span>${esc(label)}</span>
                </a>
              `).join('')}
            </div>
          </section>
        </aside>
      </div>
    </main>
  `;

  bindSignOut();
  document.getElementById('overview-transfer-btn')?.addEventListener('click', () => {
    window.location.href = '/stub/transfer-money';
  });
  document.getElementById('overview-more-btn')?.addEventListener('click', () => {
    window.location.href = '/stub/account-more';
  });
}

/* ==================== PAYMENT OPTIONS / HUB ==================== */
async function renderPaymentHub() {
  document.title = 'Payment options - chase.com';
  document.body.classList.remove('chbp-white-canvas');
  app.hubData = await apiGet('/api/chase-billpay/payment-hub');
  paintPaymentHub();
}

function paintPaymentHub() {
  const rows = app.hubData.recentPayments.filter(r =>
    app.hubStatusFilter === 'All' || r.status === app.hubStatusFilter
  );

  root.innerHTML = `
    ${renderNavyHeader('pay')}
    <div class="chbp-subnav-bar">
      <div class="chbp-subnav-inner">
        <span class="chbp-subnav-title">Payment center</span>
        <a class="chbp-subnav-pill" href="#/dashboard/paymentHub">Pay</a>
        <a class="chbp-subnav-link" href="/stub/hub-transfer">Transfer</a>
        <a class="chbp-subnav-link" href="/stub/hub-activity">Activity</a>
        <a class="chbp-subnav-link" href="/stub/hub-recipients">Recipients &#9662;</a>
        <a class="chbp-subnav-link" href="/stub/hub-settings">Settings &#9662;</a>
      </div>
    </div>

    <main class="chbp-page-wrap">
      <div class="chbp-hub-head">
        <h1>Payment options</h1>
        <mds-link href="/stub/learn-payment-methods" text="Learn more about these payment methods"></mds-link>
      </div>

      <section class="chbp-hub-cards" aria-label="Payment methods">
        <article class="chbp-hub-card">
          <div class="chbp-hub-card-body">
            <div class="chbp-hub-card-icon">
              <svg width="46" height="36" viewBox="0 0 46 36" fill="none" aria-hidden="true">
                <rect x="3" y="4" width="32" height="20" rx="2" fill="#88C97E"/>
                <rect x="8" y="9" width="34" height="22" rx="2" fill="#1C5EB5"/>
                <circle cx="25" cy="20" r="6" fill="#FFFFFF"/>
                <text x="25" y="24" text-anchor="middle" fill="#1C5EB5" font-size="11" font-weight="700">$</text>
              </svg>
            </div>
            <h2>ACH Payment Services</h2>
            <div class="chbp-hub-card-sub">Pay vendors &amp; employees</div>
            <div class="chbp-hub-ach-list">
              <div>Real-time &#9432;</div>
              <div>Same-day ACH &#9432;</div>
              <div>Standard ACH &#9432;</div>
            </div>
          </div>
          <div class="chbp-hub-card-footer">
            <mds-link href="/stub/ach-schedule-payments" text="Schedule payments"></mds-link>
            <mds-link href="/stub/ach-more" text="More ▾"></mds-link>
          </div>
        </article>

        <article class="chbp-hub-card">
          <div class="chbp-hub-card-body">
            <div class="chbp-hub-card-icon">
              <svg width="40" height="42" viewBox="0 0 40 42" fill="none" aria-hidden="true">
                <rect x="6" y="4" width="28" height="34" rx="2" fill="#2A75D3"/>
                <path d="M6 38 34 12v26H6z" fill="#144D9C"/>
                <text x="14" y="18" fill="#FFFFFF" font-size="11" font-weight="700">$</text>
                <line x1="12" y1="24" x2="28" y2="24" stroke="#B6D6FB" stroke-width="2"/>
                <line x1="12" y1="29" x2="24" y2="29" stroke="#B6D6FB" stroke-width="2"/>
              </svg>
            </div>
            <h2>Bill Pay</h2>
            <div class="chbp-hub-card-sub">Pay bills &amp; pay Chase</div>
            <dl class="chbp-hub-specs">
              <dt>Delivery time</dt><dd>1 to 5 business days</dd>
              <dt>Standard fee</dt><dd>No additional fees</dd>
              <dt>Daily limit</dt><dd>$100,000.00</dd>
            </dl>
          </div>
          <div class="chbp-hub-card-footer">
            <mds-link id="hub-pay-bills-link" href="#/dashboard/manageMultipleBills/payments/index" text="Pay bills"></mds-link>
            <mds-link href="/stub/billpay-add-recipient" text="Add recipient"></mds-link>
          </div>
        </article>

        <article class="chbp-hub-card">
          <div class="chbp-hub-card-body">
            <div class="chbp-hub-card-icon">
              <svg width="48" height="36" viewBox="0 0 48 36" fill="none" aria-hidden="true">
                <line x1="6" y1="12" x2="15" y2="12" stroke="#F0A81C" stroke-width="2.5" stroke-linecap="round"/>
                <line x1="4" y1="18" x2="14" y2="18" stroke="#F0A81C" stroke-width="2.5" stroke-linecap="round"/>
                <line x1="7" y1="24" x2="15" y2="24" stroke="#F0A81C" stroke-width="2.5" stroke-linecap="round"/>
                <circle cx="30" cy="18" r="12" fill="#2A75D3"/>
                <text x="30" y="23" text-anchor="middle" fill="#FFFFFF" font-size="15" font-weight="700">$</text>
              </svg>
            </div>
            <h2>Zelle<sup>&reg;</sup></h2>
            <div class="chbp-hub-card-sub">Pay people &amp; small businesses</div>
            <dl class="chbp-hub-specs">
              <dt>Delivery time</dt><dd>In moments</dd>
              <dt>Standard fee</dt><dd>No additional fees</dd>
              <dt>Daily limit</dt><dd><span style="border-bottom:1px dashed #6B747E">Varies</span></dd>
            </dl>
          </div>
          <div class="chbp-hub-card-footer">
            <mds-link href="/stub/zelle-send-money" text="Send money"></mds-link>
            <mds-link href="/stub/zelle-request-split" text="Request & split"></mds-link>
          </div>
        </article>

        <article class="chbp-hub-card">
          <div class="chbp-hub-card-body">
            <div class="chbp-hub-card-icon">
              <svg width="44" height="40" viewBox="0 0 44 40" fill="none" aria-hidden="true">
                <polygon points="22,4 4,14 40,14" fill="#1C5EB5"/>
                <rect x="8" y="16" width="4" height="14" fill="#2A75D3"/>
                <rect x="16" y="16" width="4" height="14" fill="#2A75D3"/>
                <rect x="24" y="16" width="4" height="14" fill="#2A75D3"/>
                <rect x="32" y="16" width="4" height="14" fill="#2A75D3"/>
                <rect x="5" y="31" width="34" height="4" fill="#0D2C6B"/>
              </svg>
            </div>
            <h2>Wires &amp; global transfers</h2>
            <div class="chbp-hub-card-sub">Send money almost anywhere</div>
            <dl class="chbp-hub-specs">
              <dt>Delivery time</dt><dd>1 to 5 business days</dd>
              <dt>Standard fee</dt><dd>$0 to $40</dd>
              <dt>Daily limit</dt><dd>$50,000.00</dd>
            </dl>
          </div>
          <div class="chbp-hub-card-footer">
            <mds-link href="/stub/wire-schedule" text="Schedule wire"></mds-link>
            <mds-link href="/stub/wire-add-recipient" text="Add recipient"></mds-link>
          </div>
        </article>
      </section>

      <div class="chbp-hub-bottom-grid">
        <section class="chbp-card">
          <div class="chbp-track-head">
            <div>
              <h2>Track your payments</h2>
              <div class="chbp-track-sub">Review your recent activity for +/- 7 days</div>
            </div>
            <div style="width:190px">
              <mds-select id="hub-status-select" label="Status" inline-label="true" value="${esc(app.hubStatusFilter)}">
                <mds-select-option label="All" value="All" selected="${app.hubStatusFilter === 'All'}"></mds-select-option>
                <mds-select-option label="Scheduled" value="Scheduled" selected="${app.hubStatusFilter === 'Scheduled'}"></mds-select-option>
                <mds-select-option label="Completed" value="Completed" selected="${app.hubStatusFilter === 'Completed'}"></mds-select-option>
              </mds-select>
            </div>
          </div>
          <table class="chbp-table">
            <thead>
              <tr>
                <th>Recipient</th>
                <th>Send on</th>
                <th>Status</th>
                <th>Amount</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(r => `
                <tr>
                  <td>${esc(r.payeeLabel)}</td>
                  <td>${esc(formatLongDate(r.sendOn))}</td>
                  <td>${esc(r.status)}</td>
                  <td>${esc(r.amountFormatted)}</td>
                  <td><mds-link href="#/dashboard/manageMultipleBills/activity" text="See details"></mds-link></td>
                </tr>
              `).join('') || `<tr><td colspan="5" style="color:#5B6670">No payments match this status filter.</td></tr>`}
            </tbody>
          </table>
        </section>

        <aside class="chbp-card">
          <div class="chbp-card-header"><span>Tasks</span></div>
          <div class="chbp-tasks-list">
            <a class="chbp-tasks-item" href="/stub/hub-pending-approvals"><span>Pending approvals (0)</span><span aria-hidden="true">&rsaquo;</span></a>
            <a class="chbp-tasks-item" href="/stub/hub-ebills-to-pay"><span>eBills to pay (0)</span><span aria-hidden="true">&rsaquo;</span></a>
          </div>
        </aside>
      </div>
    </main>
  `;

  bindSignOut();
  document.getElementById('hub-status-select')?.addEventListener('mds-change', e => {
    app.hubStatusFilter = e.detail.value;
    paintPaymentHub();
  });
}

/* ==================== PAY BILLS: SCHEDULE PAYMENT ==================== */
function ensureDrafts(data) {
  for (const p of data.payees) {
    if (!app.drafts[p.id]) {
      app.drafts[p.id] = {
        amountRaw: '$0.00',
        cents: 0,
        sendOn: data.defaultSendOn,
        deliverBy: data.defaultDeliverBy,
        memo: '',
        fundingAccountId: data.account.id,
      };
    } else {
      app.drafts[p.id].fundingAccountId = data.account.id;
    }
  }
  if (app.expandedPayees.size === 0 && data.payees.length > 0) {
    app.expandedPayees.add(data.payees[0].id);
  }
}

function updateStickyTotals() {
  const entries = Object.values(app.drafts).filter(d => Number.isFinite(d.cents) && d.cents > 0);
  const count = entries.length;
  const total = entries.reduce((sum, d) => sum + d.cents, 0);
  const countEl = document.getElementById('sticky-payment-count');
  const totalEl = document.getElementById('sticky-payment-total');
  if (countEl) countEl.textContent = String(count);
  if (totalEl) totalEl.textContent = formatCents(total);
}

function renderPayBillsPayeeList() {
  const data = app.paybillsData;
  const acct = data.account;
  const q = app.searchQuery.trim().toLowerCase();
  let list = data.payees.filter(p => {
    const matchesSearch = !q || p.name.toLowerCase().includes(q) || p.label.toLowerCase().includes(q) || p.last4.includes(q);
    const matchesCat = app.categoryFilter === 'ALL' || p.category === app.categoryFilter;
    return matchesSearch && matchesCat;
  });
  if (app.sortOrder === 'alpha') {
    list = [...list].sort((a, b) => a.name.localeCompare(b.name));
  } else {
    list = [...list].sort((a, b) => b.lastPaidAt.localeCompare(a.lastPaidAt));
  }

  const container = document.getElementById('paybills-accordion-wrap');
  if (!container) return;

  container.innerHTML = `
    <mds-accordion>
      ${list.map((p, idx) => {
        const d = app.drafts[p.id];
        const expanded = app.expandedPayees.has(p.id);
        const revealed = app.revealedAccounts.has(p.id);
        return `
          <mds-accordion-item
            id="payee-accordion-${p.id}"
            data-payee-id="${p.id}"
            expanded="${expanded}"
            heading-level="2"
            label="${esc(p.label)}"
          >
            <div class="chbp-payee-meta">
              <div>
                <span class="chbp-meta-lbl">Payee name</span>
                <span class="chbp-meta-val">${esc(p.shortName)}</span>
              </div>
              <div>
                <span class="chbp-meta-lbl">Account number</span>
                <span class="chbp-meta-val">
                  <span id="acct-num-${p.id}">${esc(revealed ? p.accountNumber : p.maskedAccount)}</span>
                  <mds-button class="toggle-acct-btn" data-payee-id="${p.id}" variant="tertiary" small="true" text="${revealed ? 'Hide' : 'Show'}" accessible-text="${revealed ? 'Hide' : 'Show'} full account number"></mds-button>
                </span>
              </div>
              <div>
                <span class="chbp-meta-lbl">Pay-to address</span>
                <span class="chbp-meta-val">${esc(p.address)}</span>
              </div>
              <div>
                <span class="chbp-meta-lbl">Delivery method</span>
                <span class="chbp-meta-val">
                  <span>${esc(p.deliveryMethod)}</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="#0E55B3" aria-hidden="true"><circle cx="12" cy="12" r="10"/><rect x="11" y="10" width="2" height="7" fill="#fff"/><circle cx="12" cy="7.2" r="1.2" fill="#fff"/></svg>
                </span>
              </div>
            </div>

            <div class="chbp-payee-form">
              <div class="chbp-payee-inputs-row">
                <div>
                  <mds-select id="payFrom_${p.id}" data-payee-id="${p.id}" label="Pay from" variant="box" value="${esc(acct.id)}">
                    <mds-select-option
                      value="${esc(acct.id)}"
                      label="${esc(acct.name)}"
                      secondary-text="${esc(acct.availableBalanceFormatted)}"
                      selected="true"
                    ></mds-select-option>
                  </mds-select>
                </div>

                <div>
                  <mds-datepicker
                    id="sendOn_${p.id}"
                    name="transactionInitiationDate"
                    data-payee-id="${p.id}"
                    label="Send on"
                    selected-date="${esc(isoToUsDate(d.sendOn))}"
                  ></mds-datepicker>
                  <div class="chbp-recurring-wrap">
                    <mds-link href="/stub/recurring-payment-${p.id}" start-icon="ico_recurring" end-icon="ico_chevron_right" text="Set up a recurring payment"></mds-link>
                  </div>
                </div>

                <div>
                  <mds-datepicker
                    id="deliverBy_${p.id}"
                    name="transactionDueDate"
                    data-payee-id="${p.id}"
                    label="Deliver by"
                    selected-date="${esc(isoToUsDate(d.deliverBy))}"
                  ></mds-datepicker>
                </div>

                <div>
                  <mds-text-input
                    id="amount_${p.id}"
                    data-payee-id="${p.id}"
                    label="Payment amount"
                    variant="box"
                    currency-symbol="$"
                    value="${esc(d.amountRaw)}"
                    placeholder="$0.00"
                  ></mds-text-input>
                </div>
              </div>

              <div class="chbp-payee-memo-row">
                <div class="chbp-memo-cell">
                  <mds-text-input
                    id="memo_${p.id}"
                    data-payee-id="${p.id}"
                    label="Message to recipient (optional)"
                    variant="box"
                    maxlength="80"
                    show-count="true"
                    helper-text="Your check will include this note."
                    value="${esc(d.memo)}"
                  ></mds-text-input>
                  <div class="chbp-remove-row">
                    <mds-button class="remove-payment-btn" data-payee-id="${p.id}" variant="tertiary" icon-type="ico_close_circle" text="Remove payment"></mds-button>
                  </div>
                </div>
              </div>
            </div>
          </mds-accordion-item>
        `;
      }).join('')}
    </mds-accordion>
  `;

  container.querySelectorAll('mds-accordion-item').forEach(el => {
    el.addEventListener('mds-toggle', e => {
      const pid = el.dataset.payeeId;
      if (e.detail.expanded) app.expandedPayees.add(pid);
      else app.expandedPayees.delete(pid);
    });
  });

  container.querySelectorAll('.toggle-acct-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.payeeId;
      if (app.revealedAccounts.has(pid)) app.revealedAccounts.delete(pid);
      else app.revealedAccounts.add(pid);
      renderPayBillsPayeeList();
    });
  });

  for (const p of list) {
    const amtEl = document.getElementById(`amount_${p.id}`);
    amtEl?.addEventListener('mds-input', e => {
      app.drafts[p.id].amountRaw = e.detail.value;
      app.drafts[p.id].cents = Number.isFinite(e.detail.cents) ? e.detail.cents : 0;
      updateStickyTotals();
    });
    amtEl?.addEventListener('mds-change', e => {
      app.drafts[p.id].amountRaw = e.detail.value;
      app.drafts[p.id].cents = Number.isFinite(e.detail.cents) ? e.detail.cents : 0;
      updateStickyTotals();
    });

    const memoEl = document.getElementById(`memo_${p.id}`);
    memoEl?.addEventListener('mds-input', e => {
      app.drafts[p.id].memo = e.detail.value;
    });
    memoEl?.addEventListener('mds-change', e => {
      app.drafts[p.id].memo = e.detail.value;
    });

    const sendEl = document.getElementById(`sendOn_${p.id}`);
    const delivEl = document.getElementById(`deliverBy_${p.id}`);
    sendEl?.addEventListener('mds-change', e => {
      app.drafts[p.id].sendOn = e.detail.isoDate;
      const nextDeliver = addBusinessDaysIso(e.detail.isoDate, p.deliveryBusinessDays || 5);
      app.drafts[p.id].deliverBy = nextDeliver;
      if (delivEl) delivEl.value = nextDeliver;
    });
    delivEl?.addEventListener('mds-change', e => {
      app.drafts[p.id].deliverBy = e.detail.isoDate;
    });
  }

  container.querySelectorAll('.remove-payment-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.payeeId;
      app.drafts[pid].amountRaw = '$0.00';
      app.drafts[pid].cents = 0;
      app.drafts[pid].memo = '';
      renderPayBillsPayeeList();
      updateStickyTotals();
    });
  });

  updateStickyTotals();
}

async function renderPayBillsIndex() {
  document.title = 'Pay Bills - chase.com';
  document.body.classList.remove('chbp-white-canvas');
  app.paybillsData = await apiGet('/api/chase-billpay/paybills');
  ensureDrafts(app.paybillsData);

  root.innerHTML = `
    ${renderNavyHeader('pay')}
    ${renderPayBillsSubnav('schedule')}

    <div class="chbp-paybills-toolbar-wrap">
      <div class="chbp-paybills-toolbar">
        <mds-search-box id="payee-search-input-box" placeholder="Search for existing payees" input-value="${esc(app.searchQuery)}"></mds-search-box>
        <mds-select id="header-payeeCategories" label="Filter by" inline-label="true" variant="line" value="${esc(app.categoryFilter)}">
          <mds-select-option label="All payees (name)" value="ALL" selected="${app.categoryFilter === 'ALL'}"></mds-select-option>
          <mds-select-option label="Utilities" value="Utilities" selected="${app.categoryFilter === 'Utilities'}"></mds-select-option>
          <mds-select-option label="Telecom" value="Telecom" selected="${app.categoryFilter === 'Telecom'}"></mds-select-option>
        </mds-select>
        <mds-select id="header-payeeSort" label="Sort by" inline-label="true" variant="line" value="${esc(app.sortOrder)}">
          <mds-select-option label="Most recently paid" value="recent" selected="${app.sortOrder === 'recent'}"></mds-select-option>
          <mds-select-option label="Payee name (A-Z)" value="alpha" selected="${app.sortOrder === 'alpha'}"></mds-select-option>
        </mds-select>
      </div>
      <div class="chbp-paybills-add-row">
        <mds-link href="/stub/add-new-payee" start-icon="ico_add_circle" text="Add a new payee"></mds-link>
      </div>
    </div>

    <main class="chbp-paybills-main">
      ${app.pageError ? `<div class="chbp-alert-error" role="alert">${esc(app.pageError)}</div>` : ''}
      <div class="chbp-section-kicker">MY BILL PAY PAYEES</div>
      <div id="paybills-accordion-wrap"></div>
    </main>

    <div class="chbp-sticky-footer">
      <div class="chbp-sticky-footer-inner">
        <div class="chbp-sticky-totals">
          <div>Number of payments <strong id="sticky-payment-count">0</strong></div>
          <div>Total amount <strong id="sticky-payment-total">$0.00</strong></div>
        </div>
        <div class="chbp-sticky-actions">
          <mds-button id="paybills-cancel-btn" variant="secondary" text="Cancel"></mds-button>
          <mds-button id="paybills-next-btn" variant="navy" text="Next"></mds-button>
        </div>
      </div>
    </div>
  `;

  bindSignOut();
  renderPayBillsPayeeList();

  document.getElementById('payee-search-input-box')?.addEventListener('mds-search', e => {
    app.searchQuery = e.detail.value;
    renderPayBillsPayeeList();
  });
  document.getElementById('header-payeeCategories')?.addEventListener('mds-change', e => {
    app.categoryFilter = e.detail.value;
    renderPayBillsPayeeList();
  });
  document.getElementById('header-payeeSort')?.addEventListener('mds-change', e => {
    app.sortOrder = e.detail.value;
    renderPayBillsPayeeList();
  });

  document.getElementById('paybills-cancel-btn')?.addEventListener('click', () => {
    app.pageError = '';
    goHash('#/dashboard/paymentHub');
  });

  document.getElementById('paybills-next-btn')?.addEventListener('click', async () => {
    app.pageError = '';
    // Read latest values directly from live <mds-text-input> elements in case blur hasn't fired
    for (const p of app.paybillsData.payees) {
      const amtEl = document.getElementById(`amount_${p.id}`);
      const memoEl = document.getElementById(`memo_${p.id}`);
      const sendEl = document.getElementById(`sendOn_${p.id}`);
      const delivEl = document.getElementById(`deliverBy_${p.id}`);
      if (amtEl) {
        app.drafts[p.id].amountRaw = amtEl.value;
        app.drafts[p.id].cents = parseCurrencyToCents(amtEl.value);
      }
      if (memoEl) app.drafts[p.id].memo = memoEl.value;
      if (sendEl && sendEl.value) app.drafts[p.id].sendOn = sendEl.value;
      if (delivEl && delivEl.value) app.drafts[p.id].deliverBy = delivEl.value;
    }

    const payments = app.paybillsData.payees
      .map(payee => ({ payee, d: app.drafts[payee.id] }))
      .filter(({ d }) => Number.isFinite(d.cents) && d.cents > 0)
      .map(({ payee, d }) => ({
        payeeId: payee.id,
        fundingAccountId: d.fundingAccountId || app.paybillsData.account.id,
        amountCents: d.cents,
        sendOn: d.sendOn,
        deliverBy: d.deliverBy,
        memo: d.memo,
      }));

    if (payments.length === 0) {
      app.pageError = 'Enter a payment amount greater than $0.00 for at least one payee.';
      renderPayBillsIndex();
      return;
    }

    try {
      const quote = await apiPost('/api/chase-billpay/payments/prepare', { payments });
      app.activeQuote = await apiPost('/api/chase-billpay/payments/review', { quoteId: quote.quoteId });
      goHash('#/dashboard/manageMultipleBills/payments/verify');
    } catch (e) {
      app.pageError = e.message;
      renderPayBillsIndex();
    }
  });
}

/* ==================== PAY BILLS: REVIEW ==================== */
function renderPayBillsVerify() {
  document.title = 'Pay Bills - Review - chase.com';
  document.body.classList.add('chbp-white-canvas');
  if (!app.activeQuote) {
    goHash('#/dashboard/manageMultipleBills/payments/index');
    return;
  }
  const q = app.activeQuote;

  root.innerHTML = `
    ${renderNavyHeader('pay')}
    ${renderPayBillsSubnav('schedule')}

    <main class="chbp-review-wrap">
      ${app.pageError ? `<div class="chbp-alert-error" role="alert">${esc(app.pageError)}</div>` : ''}
      <h1 class="chbp-review-title">Does everything look OK?</h1>

      <div class="chbp-review-kpis">
        <div>
          <div class="chbp-review-kpi-label">Number of payments</div>
          <div class="chbp-review-kpi-val" id="verify-payment-count">${q.paymentCount}</div>
        </div>
        <div>
          <div class="chbp-review-kpi-label">Total amount</div>
          <div class="chbp-review-kpi-val" id="verify-total-amount">${esc(q.totalAmountFormatted)}</div>
        </div>
      </div>

      ${q.items.map(item => {
        const revealed = app.revealedAccounts.has(`verify-${item.payeeId}`);
        return `
          <section class="chbp-review-item" aria-label="Payment to ${esc(item.payeeName)}">
            <div class="chbp-review-item-head">
              <h2>${esc(item.payeeName)}</h2>
              <div class="chbp-review-item-controls">
                <mds-button class="verify-edit-btn" data-payee-id="${item.payeeId}" variant="tertiary" text="Edit"></mds-button>
                <span class="chbp-review-pipe" aria-hidden="true"></span>
                <mds-button class="verify-remove-btn" data-payee-id="${item.payeeId}" variant="tertiary" text="Remove"></mds-button>
              </div>
            </div>

            <div class="chbp-review-meta">
              <div>Payee name: <strong>${esc(item.payeeShortName)}</strong></div>
              <div>
                Account number: <strong>${esc(revealed ? item.payeeAccountNumber : item.payeeMaskedAccount)}</strong>
                <mds-button class="verify-show-acct" data-payee-id="${item.payeeId}" variant="tertiary" small="true" text="${revealed ? 'Hide' : 'Show'}"></mds-button>
              </div>
              <div>Pay-to address: <strong>${esc(item.payeeAddress)}</strong></div>
              ${item.memo ? `<div>Message to recipient: <strong>${esc(item.memo)}</strong></div>` : ''}
            </div>

            <div class="chbp-review-grid">
              <div>
                <div class="chbp-review-grid-lbl">Pay from</div>
                <div class="chbp-review-grid-val">${esc(item.fundingLabel)}</div>
              </div>
              <div>
                <div class="chbp-review-grid-lbl">Amount</div>
                <div class="chbp-review-grid-val">${esc(item.amountFormatted)}</div>
              </div>
              <div>
                <div class="chbp-review-grid-lbl">Send on</div>
                <div class="chbp-review-grid-val">${esc(formatLongDate(item.sendOn))}</div>
              </div>
              <div>
                <div class="chbp-review-grid-lbl">Deliver by</div>
                <div class="chbp-review-grid-val">${esc(formatLongDate(item.deliverBy))}</div>
              </div>
              <div>
                <div class="chbp-review-grid-lbl">Delivery method</div>
                <div class="chbp-review-grid-val">${esc(item.deliveryMethod)}</div>
              </div>
            </div>
          </section>
        `;
      }).join('')}

      <div class="chbp-review-actions">
        <mds-button id="verify-cancel-all-btn" variant="secondary" text="Cancel all"></mds-button>
        <div class="chbp-review-actions-right">
          <mds-button id="verify-back-btn" variant="secondary" text="Back"></mds-button>
          <mds-button id="schedule-payment-btn" variant="navy" text="Schedule payment"></mds-button>
        </div>
      </div>
    </main>
  `;

  bindSignOut();

  root.querySelectorAll('.verify-show-acct').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = `verify-${btn.dataset.payeeId}`;
      if (app.revealedAccounts.has(key)) app.revealedAccounts.delete(key);
      else app.revealedAccounts.add(key);
      renderPayBillsVerify();
    });
  });

  root.querySelectorAll('.verify-edit-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      app.expandedPayees.add(btn.dataset.payeeId);
      goHash('#/dashboard/manageMultipleBills/payments/index');
    });
  });

  root.querySelectorAll('.verify-remove-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.payeeId;
      if (app.drafts[pid]) {
        app.drafts[pid].amountRaw = '$0.00';
        app.drafts[pid].cents = 0;
        app.drafts[pid].memo = '';
      }
      app.activeQuote = null;
      goHash('#/dashboard/manageMultipleBills/payments/index');
    });
  });

  document.getElementById('verify-cancel-all-btn')?.addEventListener('click', () => {
    app.drafts = {};
    app.activeQuote = null;
    goHash('#/dashboard/manageMultipleBills/payments/index');
  });

  document.getElementById('verify-back-btn')?.addEventListener('click', () => {
    goHash('#/dashboard/manageMultipleBills/payments/index');
  });

  const scheduleBtn = document.getElementById('schedule-payment-btn');
  scheduleBtn?.addEventListener('click', async () => {
    if (!app.activeQuote || app.submittingPayment) return;
    app.submittingPayment = true;
    app.pageError = '';
    scheduleBtn.setAttribute('disabled', '');
    try {
      const res = await apiPost('/api/chase-billpay/payments/submit', {
        quoteId: app.activeQuote.quoteId,
        idempotencyKey: app.activeQuote.idempotencyKey,
      });
      app.lastConfirmation = res.payments[0]?.confirmation || null;
      app.confirmationExpanded = false;
      app.cancellationPolicyOpen = false;
      app.activeQuote = null;
      goHash('#/dashboard/manageMultipleBills/payments/confirmation');
    } catch (e) {
      app.pageError = e.message;
      renderPayBillsVerify();
    } finally {
      app.submittingPayment = false;
    }
  });
}

/* ==================== PAY BILLS: CONFIRMATION ==================== */
async function renderPayBillsConfirmation() {
  document.title = 'Pay Bills - Scheduled payment summary - chase.com';
  document.body.classList.add('chbp-white-canvas');
  if (!app.lastConfirmation) {
    goHash('#/dashboard/manageMultipleBills/payments/index');
    return;
  }
  app.confirmationData = await apiGet(`/api/chase-billpay/confirmation/${encodeURIComponent(app.lastConfirmation)}`);
  paintPayBillsConfirmation();
}

function paintPayBillsConfirmation() {
  const d = app.confirmationData;
  const first = d.payments[0];

  root.innerHTML = `
    ${renderNavyHeader('pay')}
    ${renderPayBillsSubnav('schedule')}

    <main class="chbp-confirm-wrap">
      <div class="chbp-confirm-head">
        <h1>Scheduled payment summary</h1>
        <mds-button id="confirm-print-btn" variant="tertiary" icon-type="ico_printer" accessible-text="Print this page"></mds-button>
      </div>

      <div>
        <mds-button
          id="view-cancellation-policy"
          variant="tertiary"
          icon-type="ico_info_tip_filled"
          icon-position="trailing"
          text="See our cancellation policy"
        ></mds-button>
        ${app.cancellationPolicyOpen ? `
          <div class="chbp-policy-box">
            You can cancel or edit a scheduled Bill Pay payment before 11:59 PM ET on the Send on date from Payment activity.
          </div>` : ''}
      </div>

      <div class="chbp-expand-row">
        <mds-button
          id="confirm-expand-all"
          variant="tertiary"
          icon-type="${app.confirmationExpanded ? 'ico_chevron_down' : 'ico_chevron_right'}"
          text="${app.confirmationExpanded ? 'Collapse all' : 'Expand all'}"
        ></mds-button>
      </div>

      <mds-accordion>
        <mds-accordion-item
          id="confirm-summary-accordion"
          expanded="${app.confirmationExpanded}"
          icon-type="check-circle"
          label="We scheduled a payment."
          secondary-text="Total amount: ${esc(d.totalAmountFormatted)}"
          meta-text="Confirmation #: ${esc(first.confirmation)}"
        >
          ${d.payments.map(p => `
            <div class="chbp-confirm-detail-grid">
              <div>
                <span class="chbp-meta-lbl">Payee</span>
                <strong>${esc(p.payeeLabel)}</strong>
              </div>
              <div>
                <span class="chbp-meta-lbl">Confirmation number</span>
                <strong id="chbp-confirmation-number">${esc(p.confirmation)}</strong>
              </div>
              <div>
                <span class="chbp-meta-lbl">Amount</span>
                <strong>${esc(p.amountFormatted)}</strong>
              </div>
              <div>
                <span class="chbp-meta-lbl">Pay from</span>
                <strong>${esc(p.fundingLabel)}</strong>
              </div>
              <div>
                <span class="chbp-meta-lbl">Send on / Deliver by</span>
                <strong>${esc(formatLongDate(p.sendOn))} / ${esc(formatLongDate(p.deliverBy))}</strong>
              </div>
              <div>
                <span class="chbp-meta-lbl">Delivery method</span>
                <strong>${esc(p.deliveryMethod)}</strong>
              </div>
              ${p.memo ? `
                <div style="grid-column: 1 / -1">
                  <span class="chbp-meta-lbl">Message to recipient</span>
                  <strong>${esc(p.memo)}</strong>
                </div>` : ''}
            </div>
          `).join('')}
        </mds-accordion-item>
      </mds-accordion>

      <div class="chbp-confirm-close-row">
        <mds-button id="close-confirmation-btn" variant="navy" text="Close"></mds-button>
      </div>
    </main>
  `;

  bindSignOut();

  document.getElementById('confirm-print-btn')?.addEventListener('click', () => {
    window.print?.();
  });
  document.getElementById('view-cancellation-policy')?.addEventListener('click', () => {
    app.cancellationPolicyOpen = !app.cancellationPolicyOpen;
    paintPayBillsConfirmation();
  });
  document.getElementById('confirm-expand-all')?.addEventListener('click', () => {
    app.confirmationExpanded = !app.confirmationExpanded;
    paintPayBillsConfirmation();
  });
  document.getElementById('confirm-summary-accordion')?.addEventListener('mds-toggle', e => {
    app.confirmationExpanded = e.detail.expanded;
    const expandBtn = document.getElementById('confirm-expand-all');
    if (expandBtn) {
      expandBtn.setAttribute('text', app.confirmationExpanded ? 'Collapse all' : 'Expand all');
      expandBtn.setAttribute('icon-type', app.confirmationExpanded ? 'ico_chevron_down' : 'ico_chevron_right');
    }
  });
  document.getElementById('close-confirmation-btn')?.addEventListener('click', async () => {
    await apiPost('/api/chase-billpay/confirmation/close', { confirmation: app.lastConfirmation });
    app.drafts = {};
    app.pageError = '';
    goHash('#/dashboard/manageMultipleBills/payments/index');
  });
}

/* ==================== PAY BILLS: PAYMENT ACTIVITY ==================== */
async function renderPayBillsActivity() {
  document.title = 'Pay Bills - Payment activity - chase.com';
  document.body.classList.remove('chbp-white-canvas');
  app.paybillsData = await apiGet('/api/chase-billpay/paybills');
  paintPayBillsActivity();
}

function paintPayBillsActivity() {
  const acct = app.paybillsData.account;
  const activity = app.paybillsData.activity || [];

  root.innerHTML = `
    ${renderNavyHeader('pay')}
    ${renderPayBillsSubnav('activity')}

    <main class="chbp-page-wrap">
      <div class="chbp-hub-head">
        <h1>Payment activity</h1>
        <div style="font-size:14.5px;color:#32383E">
          ${esc(acct.name)} available balance: <strong id="activity-available-balance">${esc(acct.availableBalanceFormatted)}</strong>
        </div>
      </div>

      <section class="chbp-card">
        <table class="chbp-table">
          <thead>
            <tr>
              <th>Payee</th>
              <th>Send on</th>
              <th>Deliver by</th>
              <th>Status</th>
              <th>Amount</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${activity.map(p => `
              <tr>
                <td><strong>${esc(p.payeeLabel)}</strong></td>
                <td>${esc(formatLongDate(p.sendOn))}</td>
                <td>${esc(formatLongDate(p.deliverBy))}</td>
                <td>${esc(p.status)}</td>
                <td>${esc(p.amountFormatted)}</td>
                <td>
                  <mds-button class="activity-detail-btn" data-pay-id="${p.id}" variant="tertiary" small="true" text="${app.activityExpandedId === p.id ? 'Hide details' : 'See details'}"></mds-button>
                </td>
              </tr>
              ${app.activityExpandedId === p.id ? `
                <tr>
                  <td colspan="6" style="padding:0">
                    <div class="chbp-activity-detail">
                      <div><span class="chbp-meta-lbl">Confirmation #</span><strong>${esc(p.confirmation)}</strong></div>
                      <div><span class="chbp-meta-lbl">Pay from</span><strong>${esc(p.fundingLabel)}</strong></div>
                      <div><span class="chbp-meta-lbl">Delivery method</span><strong>${esc(p.deliveryMethod)}</strong></div>
                      <div><span class="chbp-meta-lbl">Message</span><strong>${esc(p.memo || '—')}</strong></div>
                    </div>
                  </td>
                </tr>` : ''}
            `).join('')}
          </tbody>
        </table>
      </section>
    </main>
  `;

  bindSignOut();
  root.querySelectorAll('.activity-detail-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.payId;
      app.activityExpandedId = app.activityExpandedId === pid ? null : pid;
      paintPayBillsActivity();
    });
  });
}

/* ==================== ROUTER ==================== */
async function renderRoute() {
  try {
    app.config = await apiGet('/api/chase-billpay/config');
  } catch {
    window.location.href = '/web/auth/logon';
    return;
  }

  if (!app.config.authenticated && !app.config.mfaPending) {
    window.location.href = '/web/auth/logon';
    return;
  }

  if (app.config.mfaPending) {
    if (currentRoute() !== '/dashboard/mfa') {
      window.location.hash = '#/dashboard/mfa';
      return;
    }
    renderMfa();
    return;
  }

  stopMfaPolling();
  const route = currentRoute();
  if (route === '/dashboard/mfa') {
    goHash('#/dashboard/overview');
    return;
  }

  try {
    if (route === '/dashboard/paymentHub') {
      await renderPaymentHub();
    } else if (route === '/dashboard/manageMultipleBills/payments/index') {
      await renderPayBillsIndex();
    } else if (route === '/dashboard/manageMultipleBills/payments/verify') {
      renderPayBillsVerify();
    } else if (route === '/dashboard/manageMultipleBills/payments/confirmation') {
      await renderPayBillsConfirmation();
    } else if (route === '/dashboard/manageMultipleBills/activity') {
      await renderPayBillsActivity();
    } else {
      await renderOverview();
    }
  } catch (err) {
    if (err.status === 401) {
      window.location.href = '/web/auth/logon';
      return;
    }
    root.innerHTML = `<div class="chbp-page-wrap"><div class="chbp-alert-error">${esc(err.message)}</div></div>`;
  }
}

window.addEventListener('hashchange', renderRoute);
document.addEventListener('DOMContentLoaded', renderRoute);
