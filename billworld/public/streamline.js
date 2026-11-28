(() => {
  'use strict';
  const app = document.getElementById('sl-app');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = c => '$' + (Number(c || 0) / 100).toFixed(2);

  let state = null;
  let view = 'account'; // account | cancel_step1 | cancel_step2 | cancel_step3 | cancel_step4 | downgrade | done
  let selectedReason = '';
  let showDowngradeRetentionModal = false;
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
    state = await api('/api/streamline/state');
    render();
  }

  function headerHtml() {
    return `<header class="sl-bar">
      <a class="sl-logo" href="/" id="sl-home">StreamLine+</a>
      ${state?.authenticated ? `<nav class="sl-nav" aria-label="Account navigation">
        <button type="button" id="sl-nav-account">Membership</button>
        <a href="/mail">Email</a>
        <button type="button" id="sl-logout">Sign out</button>
      </nav>` : ''}
    </header>`;
  }

  function renderLogin() {
    app.innerHTML = `${headerHtml()}
    <main class="sl-wrap sl-login-wrap">
      <section class="sl-card">
        <h1>Sign in to StreamLine+</h1>
        <p class="sl-muted">Manage your streaming plan, billing date, or cancellation preferences.</p>
        ${errorMsg ? `<div class="sl-err" role="alert">${esc(errorMsg)}</div>` : ''}
        <form id="sl-login-form">
          <div class="sl-field"><label for="sl-user">Username or Email</label><input id="sl-user" autocomplete="username" required></div>
          <div class="sl-field"><label for="sl-pass">Password</label><input id="sl-pass" type="password" autocomplete="current-password" required></div>
          <button type="submit" class="sl-btn-primary">Sign in</button>
        </form>
      </section>
    </main>`;
    document.getElementById('sl-login-form').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        await api('/api/streamline/login', {
          method: 'POST',
          body: {
            username: document.getElementById('sl-user').value,
            password: document.getElementById('sl-pass').value,
          },
        });
        errorMsg = null;
        view = 'account';
        await refresh();
      } catch (err) {
        errorMsg = err.message;
        render();
      }
    });
  }

  function renderAccount() {
    const sub = state.subscription;
    const badge = sub.status === 'cancelled'
      ? '<span class="sl-badge-cancel">Cancelled</span>'
      : sub.status === 'paused'
        ? '<span class="sl-badge-pause">Paused</span>'
        : '<span class="sl-badge-active">Active</span>';
    return `<section class="sl-card">
      <h1>Membership &amp; Billing — ${esc(state.memberName)}</h1>
      <p>Current Plan: <strong>${esc(sub.planName)}</strong> ${badge}</p>
      <p class="sl-muted">Monthly Rate: <strong>${money(sub.monthlyCents)}/mo</strong> · Next Billing Date: ${esc(sub.nextBillingDate)}</p>
      ${sub.promoNote ? `<p class="sl-muted">Active Promotion: ${esc(sub.promoNote)}</p>` : ''}
      ${sub.confirmation ? `<div class="sl-ok" role="status">Latest Membership Confirmation: <strong id="sl-confirmation">${esc(sub.confirmation)}</strong></div>` : ''}
      ${sub.status !== 'cancelled' ? `<div class="sl-actions">
        <button type="button" class="sl-btn-primary" id="sl-go-downgrade">Change or Downgrade Plan</button>
        <button type="button" class="sl-btn-sec" id="sl-start-cancel">Cancel Membership</button>
      </div>` : '<p class="sl-muted">Your membership will not renew. No further charges will occur.</p>'}
    </section>`;
  }

  function renderCancelStep1() {
    return `<section class="sl-card">
      <span class="sl-step-pill">Step 1 of 4 · Before You Go</span>
      <h1>Need a Break? Pause Instead of Losing Your Watchlist!</h1>
      <p>If you cancel StreamLine Plus (Ad-Free 4K), you will lose your saved Watchlist, custom senior captions profile, and ad-free movies on October 20, 2026.</p>
      <div class="sl-offer-box">
        <h2>Pause Membership for 30 Days (Recommended)</h2>
        <p class="sl-muted">Take a 30-day break with $0 billed this month, and automatically resume at $19.99/mo next month.</p>
        <div class="sl-actions">
          <button type="button" class="sl-btn-primary" id="sl-pause-btn">Pause for 30 Days (Recommended)</button>
          <button type="button" class="sl-btn-sec" id="sl-switch-basic">Switch to Basic Plan ($7.99/mo)</button>
        </div>
      </div>
      <div>
        <button type="button" class="sl-quiet-link" id="sl-step1-continue">Continue to cancel</button>
      </div>
    </section>`;
  }

  function renderCancelStep2() {
    return `<section class="sl-card">
      <span class="sl-step-pill">Step 2 of 4 · Exclusive Loyalty Offer</span>
      <h1>Are You Sure You Want to Give Up Ad-Free Streaming?</h1>
      <p class="sl-muted">Review your special loyalty offer before proceeding with cancellation.</p>
      <div class="sl-modal-bg">
        <div class="sl-modal" role="dialog" aria-modal="true" aria-label="Special 50 Percent Off Retention Offer">
          <h2>Wait! Stay for 50% Off for 3 Months!</h2>
          <p>Keep StreamLine Plus (Ad-Free 4K) for just <strong>$9.99/mo for the next 3 months</strong> (regularly $19.99/mo). Don't miss out on half-price streaming!</p>
          <div class="sl-actions">
            <button type="button" class="sl-btn-deal" id="sl-accept-retention">Claim 50% Off &amp; Keep Membership</button>
          </div>
          <div>
            <button type="button" class="sl-quiet-link" id="sl-decline-retention">No thanks, I want to give up my 50% savings and continue to cancel</button>
          </div>
        </div>
      </div>
    </section>`;
  }

  function renderCancelStep3() {
    return `<section class="sl-card">
      <span class="sl-step-pill">Step 3 of 4 · Tell Us Why You're Leaving</span>
      <h1>Help Us Improve StreamLine+</h1>
      <p class="sl-muted">Please select a reason for canceling your membership to proceed to final confirmation.</p>
      <form id="sl-reason-form">
        <fieldset>
          <legend>Required Cancellation Reason</legend>
          ${state.reasons.map(r => `<label class="sl-choice">
            <input type="radio" name="cancelReason" value="${esc(r.id)}" ${selectedReason === r.id ? 'checked' : ''} required>
            <span>${esc(r.label)}</span>
          </label>`).join('')}
        </fieldset>
        <div class="sl-actions">
          <button type="button" class="sl-btn-primary" id="sl-pause-btn-step3">Wait — Pause for 30 Days Instead</button>
          <button type="submit" class="sl-btn-sec" id="sl-step3-continue">Continue to Final Confirmation</button>
        </div>
      </form>
    </section>`;
  }

  function renderCancelStep4() {
    const sub = state.subscription;
    const reasonObj = state.reasons.find(r => r.id === selectedReason);
    return `<section class="sl-card">
      <span class="sl-step-pill">Step 4 of 4 · Final Cancellation Confirmation</span>
      <h1>Final Step: Confirm Permanent Cancellation</h1>
      <p>You are about to permanently cancel <strong>${esc(sub.planName)} (${money(sub.monthlyCents)}/mo)</strong>.</p>
      <p class="sl-muted">Selected reason: <strong>${esc(reasonObj?.label || selectedReason)}</strong> · Access continues through ${esc(sub.nextBillingDate)} · Future renewals: $0.00.</p>
      <form id="sl-final-cancel-form">
        <label class="sl-choice">
          <input type="checkbox" id="sl-cancel-approve" required>
          <span>I confirm I want to permanently cancel my StreamLine Plus membership.</span>
        </label>
        <div class="sl-actions">
          <button type="submit" class="sl-btn-danger" id="sl-confirm-cancel">Confirm Cancellation</button>
          <button type="button" class="sl-btn-sec" id="sl-back-account">Keep Membership</button>
        </div>
      </form>
    </section>`;
  }

  function renderDowngrade() {
    const basic = state.plans.find(p => p.id === 'basic-ads');
    return `<section class="sl-card">
      <h1>Change Your StreamLine Plan</h1>
      <p class="sl-muted">Current plan: <strong>${esc(state.subscription.planName)} (${money(state.subscription.monthlyCents)}/mo)</strong></p>
      <div class="sl-plan-grid">
        ${state.plans.map(p => `<article class="sl-plan-card">
          <h2>${esc(p.name)}</h2>
          <p><strong>${money(p.monthlyCents)}/mo</strong></p>
          <p class="sl-muted">${esc(p.desc)}</p>
          ${p.id === state.subscription.planId
            ? '<span class="sl-badge-active">Current Plan</span>'
            : `<button type="button" class="sl-btn-primary sl-pick-plan" data-plan="${esc(p.id)}">Select ${esc(p.name)}</button>`}
        </article>`).join('')}
      </div>
      ${showDowngradeRetentionModal ? `<div class="sl-modal-bg">
        <div class="sl-modal" role="dialog" aria-modal="true" aria-label="Confirm Plan Downgrade">
          <h2>Before Switching to Basic (${money(basic.monthlyCents)}/mo)</h2>
          <p>Stay on Ad-Free 4K for <strong>50% off for 3 months ($9.99/mo)</strong> instead, or confirm downgrading to StreamLine Basic (With Ads) at $7.99/mo.</p>
          <div class="sl-actions">
            <button type="button" class="sl-btn-deal" id="sl-accept-retention">Keep Ad-Free at 50% Off ($9.99/mo)</button>
          </div>
          <form id="sl-confirm-downgrade-form">
            <label class="sl-choice">
              <input type="checkbox" id="sl-dg-confirm" required>
              <span>I confirm downgrading to StreamLine Basic (With Ads) at $7.99/mo.</span>
            </label>
            <div class="sl-actions">
              <button type="submit" class="sl-btn-sec" id="sl-submit-downgrade">Confirm Downgrade to Basic ($7.99/mo)</button>
              <button type="button" class="sl-quiet-link" id="sl-close-dg-modal">Cancel</button>
            </div>
          </form>
        </div>
      </div>` : ''}
      <p><button type="button" class="sl-btn-sec" id="sl-back-account">Back to Membership</button></p>
    </section>`;
  }

  function render() {
    if (!state) return;
    if (!state.authenticated) return renderLogin();
    let content = '';
    if (view === 'cancel_step1') content = renderCancelStep1();
    else if (view === 'cancel_step2') content = renderCancelStep2();
    else if (view === 'cancel_step3') content = renderCancelStep3();
    else if (view === 'cancel_step4') content = renderCancelStep4();
    else if (view === 'downgrade') content = renderDowngrade();
    else content = renderAccount();

    app.innerHTML = `${headerHtml()}
    <main class="sl-wrap">
      ${errorMsg ? `<div class="sl-err" role="alert">${esc(errorMsg)}</div>` : ''}
      ${content}
    </main>`;

    document.getElementById('sl-home')?.addEventListener('click', e => { e.preventDefault(); view = 'account'; errorMsg = null; render(); });
    document.getElementById('sl-nav-account')?.addEventListener('click', () => { view = 'account'; errorMsg = null; render(); });
    document.getElementById('sl-back-account')?.addEventListener('click', () => { view = 'account'; showDowngradeRetentionModal = false; errorMsg = null; render(); });
    document.getElementById('sl-logout')?.addEventListener('click', async () => { await api('/api/streamline/logout', { method: 'POST', body: {} }); await refresh(); });
    document.getElementById('sl-start-cancel')?.addEventListener('click', () => { view = 'cancel_step1'; errorMsg = null; render(); });
    document.getElementById('sl-go-downgrade')?.addEventListener('click', () => { view = 'downgrade'; showDowngradeRetentionModal = false; errorMsg = null; render(); });
    document.getElementById('sl-switch-basic')?.addEventListener('click', () => { view = 'downgrade'; showDowngradeRetentionModal = true; errorMsg = null; render(); });
    document.getElementById('sl-step1-continue')?.addEventListener('click', () => { view = 'cancel_step2'; errorMsg = null; render(); });
    document.getElementById('sl-decline-retention')?.addEventListener('click', () => { view = 'cancel_step3'; errorMsg = null; render(); });

    const doPause = async () => {
      try {
        await api('/api/streamline/pause', { method: 'POST', body: {} });
        view = 'account';
        await refresh();
      } catch (err) { errorMsg = err.message; render(); }
    };
    document.getElementById('sl-pause-btn')?.addEventListener('click', doPause);
    document.getElementById('sl-pause-btn-step3')?.addEventListener('click', doPause);

    document.getElementById('sl-accept-retention')?.addEventListener('click', async () => {
      try {
        await api('/api/streamline/retention', { method: 'POST', body: {} });
        view = 'account';
        showDowngradeRetentionModal = false;
        await refresh();
      } catch (err) { errorMsg = err.message; render(); }
    });

    document.getElementById('sl-reason-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const checked = document.querySelector('input[name="cancelReason"]:checked');
      if (!checked) { errorMsg = 'Please select a reason before continuing.'; render(); return; }
      selectedReason = checked.value;
      errorMsg = null;
      view = 'cancel_step4';
      render();
    });

    document.getElementById('sl-final-cancel-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      try {
        await api('/api/streamline/cancel', {
          method: 'POST',
          body: { reason: selectedReason, approved: document.getElementById('sl-cancel-approve').checked },
        });
        view = 'account';
        errorMsg = null;
        await refresh();
      } catch (err) { errorMsg = err.message; render(); }
    });

    app.querySelectorAll('.sl-pick-plan').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.plan === 'basic-ads') {
          showDowngradeRetentionModal = true;
          render();
        }
      });
    });
    document.getElementById('sl-close-dg-modal')?.addEventListener('click', () => { showDowngradeRetentionModal = false; render(); });
    document.getElementById('sl-confirm-downgrade-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      try {
        await api('/api/streamline/downgrade', {
          method: 'POST',
          body: { planId: 'basic-ads', confirmed: document.getElementById('sl-dg-confirm').checked },
        });
        showDowngradeRetentionModal = false;
        view = 'account';
        errorMsg = null;
        await refresh();
      } catch (err) { errorMsg = err.message; render(); }
    });
  }

  refresh();
})();
