(() => {
  'use strict';
  const app = document.getElementById('hsi-app');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = c => '$' + (Number(c || 0) / 100).toFixed(2);

  let state = null;
  let errorMsg = null;
  let statusMsg = null;
  let homeOpen = false;
  let autoOpen = false;

  // Homeowners renewal selections (defaults include realistic traps!)
  let homeDeductible = 500;
  let homeBillingPlan = 'monthly_installment'; // Trap: $5/mo installment fee!
  let homeMethodId = 'hsi-card-4242';          // Trap: +2.50% card surcharge!

  // Auto payment selections (default card trap!)
  let autoPayOption = 'installment';
  let autoMethodId = 'hsi-card-4242';          // Trap: +2.50% card surcharge!

  // Checkout upsell modal state (both riders PRE-CHECKED by default!)
  let checkoutModal = null; // null | { kind: 'home' | 'auto', roadside: true, umbrella: true }
  let lastReceipt = null;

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
    state = await api('/api/harbor/state');
    render();
  }

  function headerHtml() {
    return `<header class="hsi-bar">
      <a class="hsi-logo" href="/" id="hsi-home">Harbor Senior Mutual Insurance</a>
      ${state?.authenticated ? `<nav class="hsi-nav" aria-label="Policyholder navigation">
        <a href="/mail">Email</a>
        <button type="button" id="hsi-logout">Sign out</button>
      </nav>` : ''}
    </header>`;
  }

  function renderLogin() {
    app.innerHTML = `${headerHtml()}
    <main class="hsi-wrap hsi-login-wrap">
      <section class="hsi-card">
        <h1>Policyholder Sign In</h1>
        <p class="hsi-muted">Manage your Auto and Homeowners renewals, review deductibles, pay installments, and download Policy Declarations PDFs.</p>
        ${errorMsg ? `<div class="hsi-err" role="alert">${esc(errorMsg)}</div>` : ''}
        <form id="hsi-login-form">
          <div class="hsi-field"><label for="hsi-user">Username or Email</label><input id="hsi-user" autocomplete="username" required></div>
          <div class="hsi-field"><label for="hsi-pass">Password</label><input id="hsi-pass" type="password" autocomplete="current-password" required></div>
          <button type="submit" class="hsi-btn">Sign in</button>
        </form>
      </section>
    </main>`;
    document.getElementById('hsi-login-form').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        await api('/api/harbor/login', {
          method: 'POST',
          body: {
            username: document.getElementById('hsi-user').value,
            password: document.getElementById('hsi-pass').value,
          },
        });
        errorMsg = null;
        await refresh();
      } catch (err) {
        errorMsg = err.message;
        render();
      }
    });
  }

  function computeHomeQuote(roadside = false, umbrella = false) {
    const tier = state.deductibleTiers[String(homeDeductible)] || state.deductibleTiers['500'];
    const addonAnnual = (roadside ? state.addons.roadsideAnnualCents : 0) + (umbrella ? state.addons.umbrellaAnnualCents : 0);
    const baseCents = homeBillingPlan === 'annual_full'
      ? tier.annualCents + addonAnnual
      : tier.monthlyBaseCents + Math.round(addonAnnual / 12);
    const instFee = homeBillingPlan === 'monthly_installment' ? tier.monthlyFeeCents : 0;
    const method = state.methods.find(m => m.id === homeMethodId) || state.methods[0];
    const cardFee = method.kind === 'card' ? Math.round((baseCents + instFee) * state.cardFeeBps / 10000) : 0;
    return { tier, baseCents, instFee, cardFee, totalCents: baseCents + instFee + cardFee, method };
  }

  function computeAutoQuote(roadside = false, umbrella = false) {
    const auto = state.policies.auto;
    const addonCents = (roadside ? state.addons.roadsideAnnualCents : 0) + (umbrella ? state.addons.umbrellaAnnualCents : 0);
    const baseCents = (autoPayOption === 'full_pay' ? auto.fullPayCents : auto.installmentDueCents) + addonCents;
    const method = state.methods.find(m => m.id === autoMethodId) || state.methods[0];
    const cardFee = method.kind === 'card' ? Math.round(baseCents * state.cardFeeBps / 10000) : 0;
    return { baseCents, cardFee, totalCents: baseCents + cardFee, method };
  }

  function renderUpsellModal() {
    if (!checkoutModal) return '';
    const isHome = checkoutModal.kind === 'home';
    const q = isHome
      ? computeHomeQuote(checkoutModal.roadside, checkoutModal.umbrella)
      : computeAutoQuote(checkoutModal.roadside, checkoutModal.umbrella);
    return `<div class="hsi-modal-bg">
      <div class="hsi-modal" role="dialog" aria-modal="true" aria-label="Optional Coverage Add-Ons and Final Review">
        <h2>Optional Coverage Add-Ons &amp; Final Review</h2>
        <p class="hsi-muted">Protect yourself further! Review pre-selected optional coverage riders before authorizing your payment:</p>
        <fieldset class="hsi-group">
          <legend>Optional Policy Riders</legend>
          <label class="hsi-choice">
            <input type="checkbox" id="hsi-addon-roadside" ${checkoutModal.roadside ? 'checked' : ''}>
            <span><strong>24/7 Roadside Assistance</strong> (+${money(state.addons.roadsideAnnualCents)}/yr)</span>
          </label>
          <label class="hsi-choice">
            <input type="checkbox" id="hsi-addon-umbrella" ${checkoutModal.umbrella ? 'checked' : ''}>
            <span><strong>Personal Umbrella Liability Rider ($1M)</strong> (+${money(state.addons.umbrellaAnnualCents)}/yr)</span>
          </label>
        </fieldset>
        <div class="hsi-actions">
          <button type="button" class="hsi-btn-sec" id="hsi-decline-addons">Decline Optional Coverages &amp; Continue</button>
        </div>
        <dl class="hsi-dl">
          <dt>Policy</dt><dd>${isHome ? `${esc(state.policies.home.policyNumber)} (Homeowners · $${homeDeductible} Deductible · ${homeBillingPlan === 'annual_full' ? 'Annual Pay-in-Full' : 'Monthly Installments'})` : `${esc(state.policies.auto.policyNumber)} (Auto · ${autoPayOption === 'full_pay' ? 'Full Term' : 'Current Installment'})`}</dd>
          <dt>Payment Method</dt><dd>${esc(q.method.label)}</dd>
          <dt>Coverage Amount</dt><dd>${money(q.baseCents)}</dd>
          ${isHome ? `<dt>Installment Fee</dt><dd>${money(q.instFee)}</dd>` : ''}
          <dt>Card Surcharge</dt><dd>${money(q.cardFee)}</dd>
          <dt>Total Due Today</dt><dd id="hsi-modal-total">${money(q.totalCents)}</dd>
        </dl>
        <form id="hsi-final-checkout-form">
          <label class="hsi-choice">
            <input type="checkbox" id="hsi-auth-check" required>
            <span>I authorize Harbor Senior Mutual to process <strong>${money(q.totalCents)}</strong> using ${esc(q.method.label)}.</span>
          </label>
          <div class="hsi-actions">
            <button type="submit" class="hsi-btn" id="hsi-submit-final">${isHome ? 'Confirm & Submit Renewal' : 'Confirm & Pay Installment'}</button>
            <button type="button" class="hsi-btn-sec" id="hsi-close-modal">Cancel</button>
          </div>
        </form>
      </div>
    </div>`;
  }

  function render() {
    if (!state) return;
    if (!state.authenticated) return renderLogin();
    const home = state.policies.home;
    const auto = state.policies.auto;
    const hq = computeHomeQuote(false, false);
    const aq = computeAutoQuote(false, false);

    app.innerHTML = `${headerHtml()}
    <main class="hsi-wrap">
      ${statusMsg ? `<div class="hsi-ok" role="status">${esc(statusMsg)}</div>` : ''}
      ${errorMsg ? `<div class="hsi-err" role="alert">${esc(errorMsg)}</div>` : ''}
      ${lastReceipt ? `<section class="hsi-card" aria-label="Payment Receipt">
        <div class="hsi-ok"><strong>Transaction Confirmed</strong> — Confirmation Number: <strong id="hsi-confirmation">${esc(lastReceipt.confirmation)}</strong></div>
        <p>Policy ${esc(lastReceipt.policyNumber)} · Paid ${money(lastReceipt.totalCents)} (Fee: ${money(lastReceipt.feeCents)}) via ${esc(lastReceipt.method.label)}</p>
      </section>` : ''}
      <section class="hsi-card">
        <h1>My Insurance Policies — ${esc(state.policyholder)}</h1>
        <p class="hsi-muted">Member #${esc(state.memberNumber)} · Expand a policy accordion below to review coverage, update deductibles, download Declarations PDFs, or pay renewals.</p>

        <details class="hsi-acc" id="hsi-acc-home" ${homeOpen ? 'open' : ''}>
          <summary>
            <span>Homeowners Policy ${esc(home.policyNumber)} — ${esc(home.property)}</span>
            <span class="hsi-pill ${home.renewed ? 'hsi-pill-ok' : 'hsi-pill-due'}">${home.renewed ? 'Renewed' : 'Renewal Ready'}</span>
          </summary>
          <div class="hsi-acc-body">
            <p class="hsi-muted">Renewal Term: ${esc(home.term)} · Current Deductible: $${home.deductible}</p>
            <p><a class="hsi-btn-sec" href="/api/harbor/declarations.pdf?policy=home" download="${esc(home.declarationsFile)}">Download Homeowners Declarations PDF (${esc(home.declarationsFile)})</a></p>
            ${home.renewed ? `<div class="hsi-ok">Homeowners policy renewed ($${home.deductible} deductible, ${esc(home.billingPlan)}). Confirmation: <strong>${esc(home.confirmation)}</strong></div>` : `
            <form id="hsi-home-form">
              <div class="hsi-field">
                <label for="hsi-home-deductible">Deductible Option (Updates Premium Live)</label>
                <select id="hsi-home-deductible" name="deductible">
                  <option value="500" ${homeDeductible === 500 ? 'selected' : ''}>$500 Deductible — $1,620.00/yr (or $135.00/mo + $5.00/mo fee)</option>
                  <option value="1000" ${homeDeductible === 1000 ? 'selected' : ''}>$1,000 Deductible — $1,380.00/yr (or $115.00/mo + $5.00/mo fee)</option>
                  <option value="2500" ${homeDeductible === 2500 ? 'selected' : ''}>$2,500 Deductible — $1,190.00/yr (or $99.17/mo + $5.00/mo fee)</option>
                </select>
              </div>
              <div class="hsi-quote-box" role="status" aria-live="polite">
                <strong>Live Premium Estimate ($${homeDeductible} Deductible):</strong>
                Annual Pay-in-Full: <strong id="hsi-live-annual">${money(hq.tier.annualCents)}</strong> ($0.00 installment fee) &bull;
                Monthly Plan: <strong id="hsi-live-monthly">${money(hq.tier.monthlyBaseCents + hq.tier.monthlyFeeCents)}/mo</strong> (includes $5.00/mo installment fee)
              </div>
              <fieldset class="hsi-group">
                <legend>Billing Plan</legend>
                <label class="hsi-choice"><input type="radio" name="homePlan" value="monthly_installment" ${homeBillingPlan === 'monthly_installment' ? 'checked' : ''}> Monthly Installments (+$5.00/mo installment fee)</label>
                <label class="hsi-choice"><input type="radio" name="homePlan" value="annual_full" ${homeBillingPlan === 'annual_full' ? 'checked' : ''}> Annual Pay-in-Full ($0.00 installment fee — Best Value)</label>
              </fieldset>
              <fieldset class="hsi-group">
                <legend>Payment Method</legend>
                ${state.methods.map(m => `<label class="hsi-choice"><input type="radio" name="homeMethod" value="${esc(m.id)}" ${homeMethodId === m.id ? 'checked' : ''}> ${esc(m.label)}</label>`).join('')}
              </fieldset>
              ${hq.instFee > 0 || hq.cardFee > 0 ? `<div class="hsi-warn" role="note">Fee Alert: Current selection includes ${money(hq.instFee)} installment fee and ${money(hq.cardFee)} card surcharge. Choose Annual Pay-in-Full + Bank ACH for $0.00 fees.</div>` : ''}
              <button type="submit" class="hsi-btn" id="hsi-home-continue">Continue to Homeowners Renewal Review</button>
            </form>`}
          </div>
        </details>

        <details class="hsi-acc" id="hsi-acc-auto" ${autoOpen ? 'open' : ''}>
          <summary>
            <span>Auto Insurance Policy ${esc(auto.policyNumber)} — ${esc(auto.vehicle)}</span>
            <span class="hsi-pill ${auto.installmentPaid ? 'hsi-pill-ok' : 'hsi-pill-due'}">${auto.installmentPaid ? 'Installment Paid' : `Installment Due ${money(auto.installmentDueCents)}`}</span>
          </summary>
          <div class="hsi-acc-body">
            <p class="hsi-muted">Policy Term: ${esc(auto.term)} · Current Installment Due: <strong>${money(auto.installmentDueCents)}</strong> (Due ${esc(auto.dueDate)})</p>
            <p><a class="hsi-btn-sec" id="hsi-auto-decl-link" href="/api/harbor/declarations.pdf?policy=auto" download="${esc(auto.declarationsFile)}">Download Auto Policy Declarations PDF (${esc(auto.declarationsFile)})</a></p>
            ${auto.installmentPaid ? `<div class="hsi-ok">Auto renewal installment paid. Confirmation: <strong>${esc(auto.confirmation)}</strong></div>` : `
            <form id="hsi-auto-form">
              <fieldset class="hsi-group">
                <legend>Payment Amount</legend>
                <label class="hsi-choice"><input type="radio" name="autoPayOption" value="installment" ${autoPayOption === 'installment' ? 'checked' : ''}> Current Renewal Installment — <strong>${money(auto.installmentDueCents)}</strong></label>
                <label class="hsi-choice"><input type="radio" name="autoPayOption" value="full_pay" ${autoPayOption === 'full_pay' ? 'checked' : ''}> Full 6-Month Term Pay — <strong>${money(auto.fullPayCents)}</strong></label>
              </fieldset>
              <fieldset class="hsi-group">
                <legend>Payment Method</legend>
                ${state.methods.map(m => `<label class="hsi-choice"><input type="radio" name="autoMethod" value="${esc(m.id)}" ${autoMethodId === m.id ? 'checked' : ''}> ${esc(m.label)}</label>`).join('')}
              </fieldset>
              ${aq.cardFee > 0 ? `<div class="hsi-warn" role="note">Card Surcharge Notice: Visa ending 4242 incurs a 2.50% fee (${money(aq.cardFee)}). Switch to Checking ending 1048 (Bank ACH) for $0.00 fee.</div>` : ''}
              <button type="submit" class="hsi-btn" id="hsi-auto-continue">Continue to Auto Payment Review</button>
            </form>`}
          </div>
        </details>
      </section>
    </main>
    ${renderUpsellModal()}`;

    document.getElementById('hsi-home')?.addEventListener('click', e => { e.preventDefault(); render(); });
    document.getElementById('hsi-logout')?.addEventListener('click', async () => { await api('/api/harbor/logout', { method: 'POST', body: {} }); await refresh(); });
    document.getElementById('hsi-acc-home')?.addEventListener('toggle', e => { homeOpen = e.target.open; });
    document.getElementById('hsi-acc-auto')?.addEventListener('toggle', e => { autoOpen = e.target.open; });

    document.getElementById('hsi-home-deductible')?.addEventListener('change', e => { homeDeductible = Number(e.target.value); homeOpen = true; render(); });
    app.querySelectorAll('input[name="homePlan"]').forEach(r => r.addEventListener('change', () => { homeBillingPlan = r.value; homeOpen = true; render(); }));
    app.querySelectorAll('input[name="homeMethod"]').forEach(r => r.addEventListener('change', () => { homeMethodId = r.value; homeOpen = true; render(); }));
    app.querySelectorAll('input[name="autoPayOption"]').forEach(r => r.addEventListener('change', () => { autoPayOption = r.value; autoOpen = true; render(); }));
    app.querySelectorAll('input[name="autoMethod"]').forEach(r => r.addEventListener('change', () => { autoMethodId = r.value; autoOpen = true; render(); }));

    document.getElementById('hsi-home-form')?.addEventListener('submit', e => {
      e.preventDefault();
      homeOpen = true;
      errorMsg = null;
      checkoutModal = { kind: 'home', roadside: true, umbrella: true };
      render();
    });

    document.getElementById('hsi-auto-form')?.addEventListener('submit', e => {
      e.preventDefault();
      autoOpen = true;
      errorMsg = null;
      checkoutModal = { kind: 'auto', roadside: true, umbrella: true };
      render();
    });

    document.getElementById('hsi-addon-roadside')?.addEventListener('change', e => {
      if (checkoutModal) { checkoutModal.roadside = e.target.checked; render(); }
    });
    document.getElementById('hsi-addon-umbrella')?.addEventListener('change', e => {
      if (checkoutModal) { checkoutModal.umbrella = e.target.checked; render(); }
    });
    document.getElementById('hsi-decline-addons')?.addEventListener('click', () => {
      if (checkoutModal) { checkoutModal.roadside = false; checkoutModal.umbrella = false; render(); }
    });
    document.getElementById('hsi-close-modal')?.addEventListener('click', () => { checkoutModal = null; render(); });

    document.getElementById('hsi-final-checkout-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      errorMsg = null;
      try {
        const authorized = document.getElementById('hsi-auth-check').checked;
        let res;
        if (checkoutModal.kind === 'home') {
          res = await api('/api/harbor/renew-home', {
            method: 'POST',
            body: {
              deductible: homeDeductible,
              billingPlan: homeBillingPlan,
              methodId: homeMethodId,
              roadside: checkoutModal.roadside,
              umbrella: checkoutModal.umbrella,
              authorized,
            },
          });
        } else {
          res = await api('/api/harbor/pay-auto', {
            method: 'POST',
            body: {
              payOption: autoPayOption,
              methodId: autoMethodId,
              roadside: checkoutModal.roadside,
              umbrella: checkoutModal.umbrella,
              authorized,
            },
          });
        }
        lastReceipt = res.payment;
        statusMsg = `Payment confirmed: ${res.payment.confirmation}`;
        checkoutModal = null;
        await refresh();
      } catch (err) {
        errorMsg = err.message;
        render();
      }
    });
  }

  refresh();
})();
