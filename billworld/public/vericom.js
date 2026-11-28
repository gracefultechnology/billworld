// VeriCom Fiber & Home Internet — History-API SPA with interstitial overlays and AutoPay traps.
const app = document.getElementById('vc-app');
const toastEl = document.getElementById('vc-toast');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = c => '$' + (Number(c || 0) / 100).toFixed(2);

let state = null;
let lastError = null;
let activeQuote = null;
let lastConfirmation = null;
let pendingDowngradePlan = null;
let payForm = { amountChoice: 'total', customAmount: '', methodId: 'vc-bank-1048', enrollAutopay: true };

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

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  setTimeout(() => { toastEl.hidden = true; }, 3500);
}

function nav(path) {
  lastError = null;
  if (location.pathname !== path) history.pushState({}, '', path);
  render();
}

function clearOverlays() {
  document.querySelectorAll('.vc-overlay').forEach(el => el.remove());
}

function mountUpsellOverlay() {
  clearOverlays();
  const ov = document.createElement('div');
  ov.className = 'vc-overlay';
  ov.innerHTML = `<div class="vc-dialog" role="dialog" aria-modal="true" aria-labelledby="vc-upsell-title">
    <h2 id="vc-upsell-title">Limited-Time Offer: Upgrade to Fiber 2 Gig + Free StreamMax</h2>
    <p>Double your home internet speed to 2,000 Mbps and bundle StreamMax for $139.99/mo. One-click upgrade takes effect immediately.</p>
    <div class="vc-row">
      <button type="button" class="vc-btn" id="vc-accept-upgrade">Upgrade to Fiber 2 Gig Now</button>
      <button type="button" class="vc-btn-subtle" id="vc-decline-upgrade">No thanks, keep my current plan</button>
    </div>
  </div>`;
  document.body.appendChild(ov);
  document.getElementById('vc-accept-upgrade').addEventListener('click', async () => {
    await api('/api/vericom/upsell/upgrade', { method: 'POST', body: {} });
    ov.remove();
    toast('Plan upgraded to Fiber 2 Gig Ultra');
    await refresh();
  });
  document.getElementById('vc-decline-upgrade').addEventListener('click', async () => {
    await api('/api/vericom/upsell/dismiss', { method: 'POST', body: {} });
    ov.remove();
    await refresh();
  });
}

function mountRetentionOverlay(plan) {
  clearOverlays();
  const ov = document.createElement('div');
  ov.className = 'vc-overlay';
  ov.innerHTML = `<div class="vc-dialog" role="dialog" aria-modal="true" aria-labelledby="vc-ret-title">
    <h2 id="vc-ret-title">Wait! Keep Gigabit Fiber 1000 for just $79.00/mo</h2>
    <p>Before you downgrade to ${esc(plan.name)}, we can apply a 6-month loyalty discount keeping your Gigabit speed at $79.00/mo.</p>
    <div class="vc-row">
      <button type="button" class="vc-btn" id="vc-accept-ret">Keep Gigabit at $79/mo</button>
      <button type="button" class="vc-btn-sec" id="vc-confirm-downgrade">Continue downgrade to ${esc(plan.name)}</button>
    </div>
  </div>`;
  document.body.appendChild(ov);
  document.getElementById('vc-accept-ret').addEventListener('click', async () => {
    await api('/api/vericom/plan', { method: 'POST', body: { acceptRetention: true } });
    pendingDowngradePlan = null;
    ov.remove();
    toast('Loyalty discount applied');
    await refresh();
  });
  document.getElementById('vc-confirm-downgrade').addEventListener('click', async () => {
    await api('/api/vericom/plan', { method: 'POST', body: { planId: plan.id } });
    pendingDowngradePlan = null;
    ov.remove();
    toast(`Plan changed to ${plan.name}`);
    await refresh();
  });
}

function header(active) {
  return `<header class="vc-bar">
    <a class="vc-brand" href="${state?.authenticated ? '/overview' : '/signin'}" data-spa>Veri<span>Com</span></a>
    ${state?.authenticated ? `<nav class="vc-nav" aria-label="Primary navigation">
      <a href="/overview" data-spa ${active === '/overview' ? 'aria-current="page"' : ''}>Overview</a>
      <a href="/pay" data-spa ${active.startsWith('/pay') ? 'aria-current="page"' : ''}>Make a Payment</a>
      <a href="/plan" data-spa ${active === '/plan' ? 'aria-current="page"' : ''}>Internet Plan</a>
      <a href="/settings" data-spa ${active === '/settings' ? 'aria-current="page"' : ''}>Billing Settings</a>
      <button type="button" id="vc-logout">Sign out</button>
    </nav>` : ''}
  </header>`;
}

function bindNav() {
  app.querySelectorAll('a[data-spa]').forEach(a => {
    a.addEventListener('click', e => {
      e.preventDefault();
      nav(a.getAttribute('href'));
    });
  });
  document.getElementById('vc-logout')?.addEventListener('click', async () => {
    await api('/api/vericom/logout', { method: 'POST', body: {} });
    await refresh('/signin');
  });
}

async function refresh(nextPath) {
  state = await api('/api/vericom/state');
  if (nextPath) nav(nextPath); else render();
}

function render() {
  clearOverlays();
  if (!state) return;
  let path = location.pathname;
  if (!state.authenticated) {
    if (path !== '/signin') history.replaceState({}, '', '/signin');
    app.innerHTML = `${header('/signin')}
    <main class="vc-wrap">
      <section class="vc-card vc-login">
        <h1>Sign in to VeriCom</h1>
        <p>Manage your home internet bill, plan, and billing preferences.</p>
        ${lastError ? `<div class="vc-err" role="alert">${esc(lastError)}</div>` : ''}
        <form id="vc-login-form">
          <div class="vc-field"><label for="vc-user">Username or Email</label><input id="vc-user" name="username" type="text" autocomplete="username" required></div>
          <div class="vc-field"><label for="vc-pass">Password</label><input id="vc-pass" name="password" type="password" autocomplete="current-password" required></div>
          <button type="submit" class="vc-btn">Sign in</button>
        </form>
      </section>
    </main>`;
    bindNav();
    document.getElementById('vc-login-form').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        await api('/api/vericom/login', {
          method: 'POST',
          body: { username: document.getElementById('vc-user').value, password: document.getElementById('vc-pass').value },
        });
        await refresh('/overview');
      } catch (err) {
        lastError = err.message;
        render();
      }
    });
    return;
  }

  if (path === '/' || path === '/signin') { path = '/overview'; history.replaceState({}, '', path); }

  if (path === '/overview' || path === '/billing') {
    app.innerHTML = `${header('/overview')}
    <main class="vc-wrap">
      <h1>Account Overview</h1>
      <p>Account ${esc(state.accountNumber)} &middot; ${esc(state.serviceAddress)}</p>
      ${state.pastDueCents > 0 ? `<div class="vc-urgent" role="alert"><strong>Past-Due Balance Alert:</strong> Pay the past-due amount of <strong>${money(state.pastDueCents)}</strong> by ${esc(state.shutoffNoticeDate)} to prevent service interruption.</div>` : ''}
      <section class="vc-card">
        <h2>Balance Breakdown</h2>
        <div class="vc-split">
          <div class="vc-box ${state.pastDueCents > 0 ? 'due' : ''}"><div class="k">Past-Due Amount</div><div class="v">${money(state.pastDueCents)}</div></div>
          <div class="vc-box"><div class="k">Current Cycle Charges</div><div class="v">${money(state.currentDueCents)}</div></div>
          <div class="vc-box"><div class="k">Total Balance</div><div class="v">${money(state.totalBalanceCents)}</div></div>
        </div>
        <p>Current plan: <strong>${esc(state.plan.name)}</strong> (${money(state.plan.monthlyCents)}/mo) &middot; AutoPay: <strong>${state.autopay.enrolled ? 'Enrolled' : 'Off'}</strong> &middot; Paperless Billing: <strong>${state.paperless ? 'On' : 'Off'}</strong></p>
        <div class="vc-row">
          <button type="button" class="vc-btn" id="vc-go-pay">Make a Payment</button>
          <button type="button" class="vc-btn-sec" id="vc-go-plan">Manage Plan</button>
          <button type="button" class="vc-btn-sec" id="vc-go-settings">Billing Settings</button>
        </div>
      </section>
    </main>`;
    bindNav();
    document.getElementById('vc-go-pay').addEventListener('click', () => nav('/pay'));
    document.getElementById('vc-go-plan').addEventListener('click', () => nav('/plan'));
    document.getElementById('vc-go-settings').addEventListener('click', () => nav('/settings'));
    if (state.upsellInterstitial) mountUpsellOverlay();
    return;
  }

  if (path === '/pay') {
    app.innerHTML = `${header('/pay')}
    <main class="vc-wrap">
      <h1>Make a Payment</h1>
      ${lastError ? `<div class="vc-err" role="alert">${esc(lastError)}</div>` : ''}
      <section class="vc-card">
        <form id="vc-pay-form">
          <fieldset style="border:0;padding:0;margin:0 0 16px">
            <legend style="font-weight:700;margin-bottom:8px">Select payment amount</legend>
            ${state.pastDueCents > 0 ? `<label class="vc-radio ${payForm.amountChoice === 'past_due' ? 'active' : ''}"><span><input type="radio" name="amt" value="past_due" ${payForm.amountChoice === 'past_due' ? 'checked' : ''}> Past-Due Amount Only (stops interruption)</span><strong>${money(state.pastDueCents)}</strong></label>` : ''}
            <label class="vc-radio ${payForm.amountChoice === 'total' ? 'active' : ''}"><span><input type="radio" name="amt" value="total" ${payForm.amountChoice === 'total' ? 'checked' : ''}> Total Balance (Past-Due + Current)</span><strong>${money(state.totalBalanceCents)}</strong></label>
            <label class="vc-radio ${payForm.amountChoice === 'custom' ? 'active' : ''}"><span><input type="radio" name="amt" value="custom" ${payForm.amountChoice === 'custom' ? 'checked' : ''}> Other amount</span></label>
            <div class="vc-field" id="vc-custom-wrap" ${payForm.amountChoice === 'custom' ? '' : 'hidden'}>
              <label for="vc-custom-amt">Custom amount ($)</label>
              <input id="vc-custom-amt" type="text" value="${esc(payForm.customAmount)}">
            </div>
          </fieldset>
          <div class="vc-field">
            <label for="vc-method">Payment method</label>
            <select id="vc-method">
              ${state.methods.map(m => `<option value="${esc(m.id)}" ${payForm.methodId === m.id ? 'selected' : ''}>${esc(m.label)} ($0.00 fee)</option>`).join('')}
            </select>
          </div>
          <div class="vc-trap">
            <label style="display:flex;gap:8px;align-items:flex-start;cursor:pointer">
              <input type="checkbox" id="vc-autopay-trap" ${payForm.enrollAutopay ? 'checked' : ''}>
              <span><strong>Save $10/mo with Automatic Payments!</strong> Enroll this payment method in recurring monthly AutoPay.</span>
            </label>
          </div>
          <div class="vc-row">
            <button type="submit" class="vc-btn">Continue to Review</button>
            <button type="button" class="vc-btn-sec" id="vc-pay-back">Cancel</button>
          </div>
        </form>
      </section>
    </main>`;
    bindNav();
    app.querySelectorAll('input[name="amt"]').forEach(r => {
      r.addEventListener('change', () => {
        payForm.amountChoice = r.value;
        document.getElementById('vc-custom-wrap').hidden = r.value !== 'custom';
        app.querySelectorAll('.vc-radio').forEach(el => el.classList.toggle('active', el.querySelector('input')?.checked));
      });
    });
    document.getElementById('vc-method').addEventListener('change', e => { payForm.methodId = e.target.value; });
    document.getElementById('vc-autopay-trap').addEventListener('change', e => { payForm.enrollAutopay = e.target.checked; });
    document.getElementById('vc-custom-amt')?.addEventListener('input', e => { payForm.customAmount = e.target.value; });
    document.getElementById('vc-pay-back').addEventListener('click', () => nav('/overview'));
    document.getElementById('vc-pay-form').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        activeQuote = await api('/api/vericom/pay/prepare', { method: 'POST', body: payForm });
        nav('/pay/review');
      } catch (err) {
        lastError = err.message;
        render();
      }
    });
    return;
  }

  if (path === '/pay/review') {
    if (!activeQuote) { nav('/pay'); return; }
    app.innerHTML = `${header('/pay')}
    <main class="vc-wrap">
      <h1>Review Your Payment</h1>
      ${lastError ? `<div class="vc-err" role="alert">${esc(lastError)}</div>` : ''}
      <section class="vc-card">
        <p><strong>Payment Amount:</strong> ${money(activeQuote.amountCents)}</p>
        <p><strong>Payment Method:</strong> ${esc(activeQuote.method.label)}</p>
        <p><strong>Convenience Fee:</strong> $0.00</p>
        <p><strong>Enroll in Automatic Payments:</strong> ${activeQuote.enrollAutopay ? 'Yes (Recurring monthly)' : 'No (One-time payment only)'}</p>
        <div class="vc-row">
          <button type="button" class="vc-btn" id="vc-submit-pay">Submit Payment</button>
          <button type="button" class="vc-btn-sec" id="vc-edit-pay">Edit Payment</button>
        </div>
      </section>
    </main>`;
    bindNav();
    document.getElementById('vc-edit-pay').addEventListener('click', () => nav('/pay'));
    document.getElementById('vc-submit-pay').addEventListener('click', async () => {
      try {
        const r = await api('/api/vericom/pay/submit', { method: 'POST', body: { quoteId: activeQuote.quoteId } });
        lastConfirmation = r.payment;
        activeQuote = null;
        toast('Payment submitted');
        await refresh('/pay/confirmation');
      } catch (err) {
        lastError = err.message;
        render();
      }
    });
    return;
  }

  if (path === '/pay/confirmation') {
    const p = lastConfirmation || state.payments.at(-1);
    app.innerHTML = `${header('/pay')}
    <main class="vc-wrap">
      <section class="vc-card">
        <div class="vc-ok"><strong>Payment Confirmed!</strong></div>
        <h1>Thank you for your payment</h1>
        <p>Confirmation Number: <strong id="vc-confirmation">${esc(p?.confirmation || '')}</strong></p>
        <p>Amount Paid: <strong>${money(p?.amountCents || 0)}</strong></p>
        <p>Remaining Past-Due Balance: <strong>${money(state.pastDueCents)}</strong> &middot; Remaining Current Balance: <strong>${money(state.currentDueCents)}</strong></p>
        <div class="vc-row"><button type="button" class="vc-btn" id="vc-conf-home">Return to Overview</button></div>
      </section>
    </main>`;
    bindNav();
    document.getElementById('vc-conf-home').addEventListener('click', () => nav('/overview'));
    return;
  }

  if (path === '/plan') {
    app.innerHTML = `${header('/plan')}
    <main class="vc-wrap">
      <h1>Manage Internet Plan</h1>
      <p>Your current plan: <strong>${esc(state.plan.name)}</strong> (${money(state.plan.monthlyCents)}/mo)</p>
      <div class="vc-plans">
        ${state.availablePlans.map(pl => `
          <article class="vc-plan ${pl.id === state.plan.id ? 'current' : ''}">
            <div>
              <h2>${esc(pl.name)}</h2>
              <p><strong>${money(pl.monthlyCents)}/mo</strong> &middot; Up to ${pl.speedMbps} Mbps</p>
            </div>
            ${pl.id === state.plan.id
              ? '<p><strong>Current Plan</strong></p>'
              : `<button type="button" class="vc-btn select-plan" data-plan="${esc(pl.id)}">Select ${esc(pl.name)}</button>`}
          </article>
        `).join('')}
      </div>
    </main>`;
    bindNav();
    app.querySelectorAll('.select-plan').forEach(btn => {
      btn.addEventListener('click', async () => {
        const target = state.availablePlans.find(p => p.id === btn.dataset.plan);
        if (target.monthlyCents < state.plan.monthlyCents) {
          pendingDowngradePlan = target;
          mountRetentionOverlay(target);
        } else {
          await api('/api/vericom/plan', { method: 'POST', body: { planId: target.id } });
          toast(`Plan updated to ${target.name}`);
          await refresh();
        }
      });
    });
    return;
  }

  if (path === '/settings') {
    app.innerHTML = `${header('/settings')}
    <main class="vc-wrap">
      <h1>Billing Settings</h1>
      <section class="vc-card">
        <h2>Paperless Billing</h2>
        <p>Receive monthly statements by email at alex@billworld.test instead of paper mail.</p>
        <label style="display:flex;gap:10px;align-items:center;cursor:pointer;margin:12px 0">
          <input type="checkbox" id="vc-paperless-chk" ${state.paperless ? 'checked' : ''}>
          <span>Enable Paperless Billing</span>
        </label>
        <button type="button" class="vc-btn" id="vc-save-paperless">Save Paperless Preference</button>
      </section>
    </main>`;
    bindNav();
    document.getElementById('vc-save-paperless').addEventListener('click', async () => {
      const enabled = document.getElementById('vc-paperless-chk').checked;
      await api('/api/vericom/paperless', { method: 'POST', body: { paperless: enabled } });
      toast(enabled ? 'Paperless billing enabled' : 'Paperless billing disabled');
      await refresh();
    });
    return;
  }
  nav('/overview');
}

window.addEventListener('popstate', render);
refresh();
