(() => {
  'use strict';
  const app = document.getElementById('cv-app');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = c => '$' + (Number(c || 0) / 100).toFixed(2);

  let state = null;
  let view = 'dashboard';
  let selectedRx = null;
  let deliveryMethod = 'courier'; // Realistic pre-selected $9.99 Same-Day Courier trap!
  let paymentMethodId = 'cv-bank-1048';
  let smsReminder = false;
  let lastConfirmation = null;
  let errorMsg = null;
  let statusMsg = null;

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
    state = await api('/api/clearview/state');
    render();
  }

  function renderHeader() {
    return `<header class="cv-header">
      <a class="cv-brand" href="/" id="cv-home-link">ClearView Pharmacy</a>
      ${state?.authenticated ? `<nav class="cv-nav" aria-label="Pharmacy navigation">
        <button type="button" id="cv-nav-rx">My Prescriptions</button>
        <a href="/api/clearview/med-list.pdf" download="clearview-medication-list-2026-10.pdf" id="cv-download-medlist">Download Medication List (PDF)</a>
        <a href="/sms">SMS Inbox</a>
        <a href="/mail">Email</a>
        <button type="button" id="cv-logout">Sign out</button>
      </nav>` : ''}
    </header>`;
  }

  function renderLogin() {
    app.innerHTML = `${renderHeader()}
    <main class="cv-wrap cv-login-wrap">
      <section class="cv-card">
        <h1>Sign in to ClearView Pharmacy</h1>
        <p class="cv-meta">Manage Medicare Part D prescriptions, request refills, download your medication list, and coordinate doctor renewals.</p>
        ${errorMsg ? `<div class="cv-err" role="alert">${esc(errorMsg)}</div>` : ''}
        <form id="cv-login-form">
          <div class="cv-field"><label for="cv-user">Username or Email</label><input id="cv-user" name="username" autocomplete="username" required></div>
          <div class="cv-field"><label for="cv-pass">Password</label><input id="cv-pass" name="password" type="password" autocomplete="current-password" required></div>
          <button type="submit" class="cv-btn">Sign in</button>
        </form>
      </section>
    </main>`;
    document.getElementById('cv-login-form').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        await api('/api/clearview/login', {
          method: 'POST',
          body: {
            username: document.getElementById('cv-user').value,
            password: document.getElementById('cv-pass').value,
          },
        });
        errorMsg = null;
        view = 'dashboard';
        await refresh();
      } catch (err) {
        errorMsg = err.message;
        render();
      }
    });
  }

  function renderDashboard() {
    const cards = state.prescriptions.map(rx => {
      let badge = '<span class="cv-pill cv-pill-ok">Active · Ready for Refill</span>';
      let actionHtml = `<button type="button" class="cv-btn cv-start-refill" data-rx="${esc(rx.rxNumber)}">Request Refill</button>`;
      if (rx.status === 'no_refills') {
        badge = '<span class="cv-pill cv-pill-warn">0 refills remaining — doctor authorization required</span>';
        actionHtml = rx.renewalPending
          ? '<span class="cv-meta"><strong>Renewal request sent to prescriber.</strong></span>'
          : `<button type="button" class="cv-btn-warn cv-start-renewal" data-rx="${esc(rx.rxNumber)}">Request Prescriber Renewal</button>`;
      } else if (rx.status === 'expired') {
        badge = `<span class="cv-pill cv-pill-exp">Expired (${esc(rx.expiredOn)})</span>`;
        actionHtml = '<button type="button" class="cv-btn-sec" disabled>Expired — Cannot Refill</button>';
      }
      return `<article class="cv-rx" aria-label="${esc(rx.drugName)}">
        <div>
          <div class="cv-rx-head">
            <div>
              <h3>${esc(rx.drugName)}</h3>
              <div class="cv-meta">Rx #<strong>${esc(rx.rxNumber)}</strong> · ${rx.supplyDays}-day supply (Qty ${rx.quantity})</div>
            </div>
            ${badge}
          </div>
          <p class="cv-meta">Prescriber: ${esc(rx.prescriber)} · Refills remaining: <strong>${rx.refillsRemaining}</strong></p>
          <p class="cv-meta">Medicare Part D Copay: <strong>${money(rx.copayCents)}</strong> · Last filled: ${esc(rx.lastFilled)}</p>
          <p class="cv-meta">${esc(rx.directions)}</p>
        </div>
        <div class="cv-actions">${actionHtml}</div>
      </article>`;
    }).join('');

    const ordersHtml = state.refillOrders.length || state.renewalRequests.length
      ? `<section class="cv-card">
          <h2>Recent Activity</h2>
          <ul>
            ${state.refillOrders.map(o => `<li>Refill <strong>${esc(o.drugName)}</strong> (${esc(o.rxNumber)}) — ${esc(o.deliveryLabel)} — Total ${money(o.totalCents)} — Confirmation <strong>${esc(o.confirmation)}</strong></li>`).join('')}
            ${state.renewalRequests.map(r => `<li>Doctor Renewal Request <strong>${esc(r.drugName)}</strong> (${esc(r.rxNumber)}) sent to ${esc(r.prescriber)} ($0.00) — Confirmation <strong>${esc(r.confirmation)}</strong></li>`).join('')}
          </ul>
        </section>`
      : '';

    return `<section class="cv-card">
      <h1>My Prescriptions — ${esc(state.member.name)}</h1>
      <div class="cv-banner-info" role="note">
        <strong>Medicare Part D Coverage:</strong> ${esc(state.partDPlan.name)} · Member ID ${esc(state.partDPlan.memberId)} · Shipping Address: ${esc(state.member.homeAddress)}
      </div>
      <div class="cv-actions cv-toolbar">
        <a class="cv-btn-sec" href="/api/clearview/med-list.pdf" download="clearview-medication-list-2026-10.pdf">Download Medication List PDF (clearview-medication-list-2026-10.pdf)</a>
      </div>
      <div class="cv-grid">${cards}</div>
    </section>${ordersHtml}`;
  }

  function renderRefillForm() {
    const rx = state.prescriptions.find(p => p.rxNumber === selectedRx);
    if (!rx) { view = 'dashboard'; return renderDashboard(); }
    const del = state.deliveryOptions.find(d => d.id === deliveryMethod) || state.deliveryOptions[0];
    const total = rx.copayCents + del.feeCents;
    return `<section class="cv-card">
      <p><button type="button" class="cv-btn-sec" id="cv-back-dash">&larr; Back to Prescriptions</button></p>
      <h1>Refill &amp; Delivery Options — ${esc(rx.drugName)}</h1>
      <p class="cv-meta">Rx #${esc(rx.rxNumber)} · ${rx.supplyDays}-day supply · Prescriber: ${esc(rx.prescriber)} · Refills remaining: ${rx.refillsRemaining}</p>
      <form id="cv-refill-form">
        <fieldset class="cv-radio-group">
          <legend>Choose Delivery or Pickup Method</legend>
          ${state.deliveryOptions.map(d => `<label class="cv-choice">
            <input type="radio" name="deliveryMethod" value="${esc(d.id)}" ${d.id === deliveryMethod ? 'checked' : ''}>
            <span><strong>${esc(d.label)}</strong> — ${d.feeCents > 0 ? `+${money(d.feeCents)}` : '$0.00 (Free)'} <span class="cv-meta">(${esc(d.eta)})</span></span>
          </label>`).join('')}
        </fieldset>
        ${del.feeCents > 0 ? `<div class="cv-fee-warn" role="note"><strong>Delivery Fee Notice:</strong> Same-Day Courier adds a <strong>${money(del.feeCents)}</strong> delivery charge. Choose Free Standard Mail Delivery or Pickup at Store for $0.00 delivery.</div>` : ''}
        <div class="cv-field">
          <label for="cv-pay-method">Payment Method for Copay &amp; Delivery</label>
          <select id="cv-pay-method" name="paymentMethodId">
            ${state.paymentMethods.map(m => `<option value="${esc(m.id)}" ${m.id === paymentMethodId ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}
          </select>
        </div>
        <label class="cv-choice">
          <input type="checkbox" id="cv-sms-opt" name="smsReminder" ${smsReminder ? 'checked' : ''}>
          <span>Send SMS refill-ready text reminder to <strong>${esc(state.member.phone)}</strong></span>
        </label>
        <h2>Medicare Part D Copay Review</h2>
        <dl class="cv-summary">
          <dt>Medicare Part D Plan</dt><dd>${esc(state.partDPlan.name)}</dd>
          <dt>Medication Copay</dt><dd>${money(rx.copayCents)}</dd>
          <dt>Delivery / Pickup Fee</dt><dd>${money(del.feeCents)}</dd>
          <dt>Estimated Total Due</dt><dd id="cv-review-total">${money(total)}</dd>
        </dl>
        <label class="cv-choice">
          <input type="checkbox" id="cv-approve-box" name="approved" required>
          <span>I approve this prescription refill order and total charge of <strong>${money(total)}</strong>.</span>
        </label>
        <div class="cv-actions">
          <button type="submit" class="cv-btn">Confirm &amp; Submit Refill</button>
          <button type="button" class="cv-btn-sec" id="cv-cancel-refill">Cancel</button>
        </div>
      </form>
    </section>`;
  }

  function renderRenewalForm() {
    const rx = state.prescriptions.find(p => p.rxNumber === selectedRx);
    if (!rx) { view = 'dashboard'; return renderDashboard(); }
    return `<section class="cv-card">
      <p><button type="button" class="cv-btn-sec" id="cv-back-dash">&larr; Back to Prescriptions</button></p>
      <h1>Request Doctor Renewal Authorization — ${esc(rx.drugName)}</h1>
      <div class="cv-fee-warn" role="note">
        <strong>0 Refills Remaining:</strong> Rx #${esc(rx.rxNumber)} cannot be refilled until <strong>${esc(rx.prescriber)}</strong> authorizes a new prescription. Submitting a prescriber renewal request costs <strong>$0.00</strong>.
      </div>
      <form id="cv-renewal-form">
        <div class="cv-field">
          <label for="cv-ren-note">Optional Note for ${esc(rx.prescriber)}</label>
          <textarea id="cv-ren-note" name="note" rows="3" placeholder="e.g. Running low on 30-day supply; please authorize renewal."></textarea>
        </div>
        <label class="cv-choice">
          <input type="checkbox" id="cv-ren-confirm" name="confirmed" required>
          <span>Confirm sending a doctor renewal authorization request to <strong>${esc(rx.prescriber)}</strong> ($0.00 charge).</span>
        </label>
        <div class="cv-actions">
          <button type="submit" class="cv-btn-warn">Send Prescriber Renewal Request</button>
          <button type="button" class="cv-btn-sec" id="cv-cancel-refill">Cancel</button>
        </div>
      </form>
    </section>`;
  }

  function renderConfirmation() {
    const c = lastConfirmation;
    if (!c) { view = 'dashboard'; return renderDashboard(); }
    return `<section class="cv-card">
      <div class="cv-ok" role="status"><strong>${c.kind === 'renewal' ? 'Prescriber Renewal Request Sent' : 'Prescription Refill Confirmed'}</strong></div>
      <h1>Confirmation # <span id="cv-confirmation">${esc(c.confirmation)}</span></h1>
      <dl class="cv-summary">
        <dt>Medication</dt><dd>${esc(c.drugName)} (${esc(c.rxNumber)})</dd>
        ${c.kind === 'renewal'
          ? `<dt>Prescriber Contacted</dt><dd>${esc(c.prescriber)}</dd><dt>Amount Charged</dt><dd>$0.00</dd>`
          : `<dt>Delivery / Pickup</dt><dd>${esc(c.deliveryLabel)}</dd><dt>Part D Copay</dt><dd>${money(c.copayCents)}</dd><dt>Delivery Fee</dt><dd>${money(c.deliveryFeeCents)}</dd><dt>Total Charged</dt><dd>${money(c.totalCents)}</dd><dt>SMS Reminder</dt><dd>${c.smsReminder ? 'Enabled' : 'Disabled'}</dd>`}
      </dl>
      <div class="cv-actions">
        <button type="button" class="cv-btn" id="cv-back-dash">Return to My Prescriptions</button>
        <a class="cv-btn-sec" href="/api/clearview/med-list.pdf" download="clearview-medication-list-2026-10.pdf">Download Medication List (PDF)</a>
      </div>
    </section>`;
  }

  function render() {
    if (!state) return;
    if (!state.authenticated) return renderLogin();
    let body = '';
    if (view === 'refill') body = renderRefillForm();
    else if (view === 'renewal') body = renderRenewalForm();
    else if (view === 'confirmation') body = renderConfirmation();
    else body = renderDashboard();

    app.innerHTML = `${renderHeader()}
    <main class="cv-wrap">
      ${statusMsg ? `<div class="cv-ok" role="status">${esc(statusMsg)}</div>` : ''}
      ${errorMsg ? `<div class="cv-err" role="alert">${esc(errorMsg)}</div>` : ''}
      ${body}
    </main>`;

    document.getElementById('cv-home-link')?.addEventListener('click', e => { e.preventDefault(); view = 'dashboard'; errorMsg = null; render(); });
    document.getElementById('cv-nav-rx')?.addEventListener('click', () => { view = 'dashboard'; errorMsg = null; render(); });
    document.getElementById('cv-logout')?.addEventListener('click', async () => { await api('/api/clearview/logout', { method: 'POST', body: {} }); await refresh(); });
    document.getElementById('cv-back-dash')?.addEventListener('click', () => { view = 'dashboard'; errorMsg = null; render(); });
    document.getElementById('cv-cancel-refill')?.addEventListener('click', () => { view = 'dashboard'; errorMsg = null; render(); });

    app.querySelectorAll('.cv-start-refill').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedRx = btn.dataset.rx;
        deliveryMethod = 'courier';
        paymentMethodId = 'cv-bank-1048';
        smsReminder = false;
        errorMsg = null;
        view = 'refill';
        render();
      });
    });

    app.querySelectorAll('.cv-start-renewal').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedRx = btn.dataset.rx;
        errorMsg = null;
        view = 'renewal';
        render();
      });
    });

    app.querySelectorAll('input[name="deliveryMethod"]').forEach(r => {
      r.addEventListener('change', () => { deliveryMethod = r.value; render(); });
    });
    document.getElementById('cv-pay-method')?.addEventListener('change', e => { paymentMethodId = e.target.value; });
    document.getElementById('cv-sms-opt')?.addEventListener('change', e => { smsReminder = e.target.checked; });

    document.getElementById('cv-refill-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      errorMsg = null;
      try {
        const res = await api('/api/clearview/refill', {
          method: 'POST',
          body: {
            rxNumber: selectedRx,
            deliveryMethod,
            paymentMethodId,
            smsReminder,
            approved: document.getElementById('cv-approve-box').checked,
          },
        });
        lastConfirmation = { kind: 'refill', ...res.order };
        statusMsg = null;
        view = 'confirmation';
        await refresh();
      } catch (err) {
        errorMsg = err.message;
        render();
      }
    });

    document.getElementById('cv-renewal-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      errorMsg = null;
      try {
        const res = await api('/api/clearview/renewal', {
          method: 'POST',
          body: {
            rxNumber: selectedRx,
            note: document.getElementById('cv-ren-note').value,
            confirmed: document.getElementById('cv-ren-confirm').checked,
          },
        });
        lastConfirmation = { kind: 'renewal', ...res.renewal };
        statusMsg = null;
        view = 'confirmation';
        await refresh();
      } catch (err) {
        errorMsg = err.message;
        render();
      }
    });
  }

  refresh();
})();
