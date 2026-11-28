import { readFileSync } from 'node:fs';
import { requestOrigin } from './transport.mjs';
import { Fault } from './engine.mjs';
import { METRO_SITE_ID } from './metro.mjs';

const root = new URL('.', import.meta.url);
const css = readFileSync(new URL('public/metro.css', root));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = c => '$' + (Number(c || 0) / 100).toFixed(2);
const passthrough = path => path.startsWith('/api/mail') || path.startsWith('/api/sms') || path === '/api/session';

function isMetro(world, id) {
  if (!id) return false;
  try { return world.state(id).siteId === METRO_SITE_ID; } catch { return false; }
}

async function formOrJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 32768) throw new Fault('Request too large', 413);
  }
  const ct = String(req.headers['content-type'] || '');
  if (ct.includes('application/json')) return JSON.parse(raw || '{}');
  return Object.fromEntries(new URLSearchParams(raw).entries());
}

function page(title, body, view) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} - MetroGrid Utility</title>
<link rel="stylesheet" href="/metro.css">
</head>
<body>
<header class="mg-header">
  <a class="mg-brand" href="/">MetroGrid <span>Electric &amp; Water</span></a>
  <nav aria-label="Utility navigation">
    <a href="/">Home</a>
    ${view.authenticated ? `<a href="/account">Account</a><a href="/statements">Statements (PDF)</a><a href="/pay">Pay Bill</a><form method="post" action="/logout" class="inline"><button type="submit">Sign out</button></form>` : `<a href="/login">Customer Sign In</a><a href="/guest">Guest Pay</a>`}
  </nav>
</header>
<main class="mg-main">${body}</main>
</body>
</html>`;
}

function framePage(title, body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<link rel="stylesheet" href="/metro.css">
</head>
<body class="mg-frame-body">${body}</body>
</html>`;
}

export async function metroRoute({ req, res, url, c, world, cookie }) {
  const id = c.bw_episode;
  if (!isMetro(world, id) || passthrough(url.pathname)) return false;
  world.enter(id, c.bw_access);
  const path = url.pathname;
  const session = c.bw_session;
  const guest = c.bw_metro_guest;

  if (req.method === 'GET' && path === '/metro.css') {
    res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(css);
    return true;
  }

  const sendHtml = (html, { frame = false, status = 200, cookies = [] } = {}) => {
    res.setHeader('Content-Security-Policy', frame
      ? "default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'self'; form-action 'self'"
      : "default-src 'self'; script-src 'self'; style-src 'self'; frame-src 'self'; frame-ancestors 'none'; form-action 'self'");
    if (cookies.length) res.setHeader('Set-Cookie', cookies);
    res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
    return true;
  };

  if (req.method === 'POST' && req.headers.origin !== requestOrigin(req)) throw new Fault('Same-origin request required', 403);

  const view = world.metroView(id, session, guest);

  if (req.method === 'GET' && path === '/') {
    return sendHtml(page('Home', `
      <section class="mg-card">
        <h1>MetroGrid Electric &amp; Water Customer Center</h1>
        <p>Pay your municipal electric and water bill online. Compare options below:</p>
        <div class="mg-grid">
          <div class="mg-box">
            <h2>Registered Customers</h2>
            <p>Sign in to view statements, download official PDF bills with Senior Lifeline Discount details, and pay your bill.</p>
            <p><a class="mg-btn" href="/login">Customer Sign In</a></p>
          </div>
          <div class="mg-box">
            <h2>One-Time Guest Pay</h2>
            <p>Pay without signing in using your MetroGrid Account Number and Service ZIP Code.</p>
            <p><a class="mg-btn-sec" href="/guest">Pay as Guest</a></p>
          </div>
        </div>
      </section>
    `, view));
  }

  if (path === '/login') {
    if (req.method === 'POST') {
      const input = await formOrJson(req);
      try {
        const r = world.metroLogin(id, input);
        res.writeHead(303, { Location: '/account', 'Set-Cookie': cookie('bw_session', r.session, 3600) });
        res.end();
        return true;
      } catch (err) {
        return sendHtml(page('Sign In', `<section class="mg-card mg-narrow"><h1>Customer Sign In</h1><div class="mg-err" role="alert">${esc(err.message)}</div><form method="post" action="/login"><label>Username<input name="username" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button class="mg-btn" type="submit">Sign In</button></form></section>`, view), { status: 401 });
      }
    }
    return sendHtml(page('Sign In', `<section class="mg-card mg-narrow"><h1>Customer Sign In</h1><form method="post" action="/login"><label>Username<input name="username" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button class="mg-btn" type="submit">Sign In</button></form></section>`, view));
  }

  if (req.method === 'POST' && path === '/logout') {
    world.metroLogout(id, session);
    res.writeHead(303, { Location: '/', 'Set-Cookie': [cookie('bw_session', '', 0), cookie('bw_metro_guest', '', 0)] });
    res.end();
    return true;
  }

  if (path === '/guest') {
    if (req.method === 'POST') {
      const input = await formOrJson(req);
      try {
        const r = world.metroGuestLookup(id, input);
        res.writeHead(303, { Location: '/pay', 'Set-Cookie': cookie('bw_metro_guest', r.guestToken, 1800) });
        res.end();
        return true;
      } catch (err) {
        return sendHtml(page('Guest Pay', `<section class="mg-card mg-narrow"><h1>One-Time Guest Pay Lookup</h1><div class="mg-err" role="alert">${esc(err.message)}</div><form method="post" action="/guest"><label>Account Number<input name="accountNumber" placeholder="MG-408219" required></label><label>Service ZIP Code<input name="zipCode" placeholder="43215" required></label><button class="mg-btn" type="submit">Find Account</button></form></section>`, view), { status: 401 });
      }
    }
    return sendHtml(page('Guest Pay', `<section class="mg-card mg-narrow"><h1>One-Time Guest Pay Lookup</h1><p>Enter your Account Number and Service ZIP Code to pay without signing in.</p><form method="post" action="/guest"><label>Account Number<input name="accountNumber" placeholder="MG-408219" required></label><label>Service ZIP Code<input name="zipCode" placeholder="43215" required></label><button class="mg-btn" type="submit">Find Account</button></form></section>`, view));
  }

  if (req.method === 'GET' && path === '/account') {
    if (!view.authenticated) { res.writeHead(303, { Location: '/login' }); res.end(); return true; }
    return sendHtml(page('Account Summary', `
      <section class="mg-card">
        <h1>Account Summary</h1>
        <p>Account: <strong>${esc(view.accountNumber)}</strong> &middot; ${esc(view.serviceAddress)}</p>
        <p>Current Balance Due: <strong class="mg-amt">${money(view.balanceCents)}</strong> (Due ${esc(view.dueDate)})</p>
        <p>Green Energy Rider (+$9.95/mo): <strong>${view.greenEnergyAddon ? 'Enrolled' : 'Not enrolled'}</strong></p>
        <p class="mg-note">Note: Meter usage (kWh) and Senior Lifeline Discount line items appear on your downloadable PDF statement.</p>
        <p class="mg-actions"><a class="mg-btn" href="/pay">Pay Bill Now</a> <a class="mg-btn-sec" href="/statements">View &amp; Download Statements (PDF)</a></p>
      </section>
    `, view));
  }

  if (req.method === 'GET' && path === '/statements') {
    if (!view.authenticated) { res.writeHead(303, { Location: '/login' }); res.end(); return true; }
    const rows = view.statements.map(st => `<tr><td>${esc(st.period)}</td><td>${esc(st.dueDate)}</td><td>${money(st.amountCents)}</td><td><a href="/metro/statement?id=${encodeURIComponent(st.id)}" download="${esc(st.filename)}">Download PDF (${esc(st.filename)})</a></td></tr>`).join('');
    return sendHtml(page('Statements', `<section class="mg-card"><h1>Billing Statements (PDF)</h1><table class="mg-table"><thead><tr><th>Billing Period</th><th>Due Date</th><th>Total Due</th><th>Document</th></tr></thead><tbody>${rows}</tbody></table><p><a class="mg-btn" href="/pay">Proceed to Pay Bill</a></p></section>`, view));
  }

  if (req.method === 'GET' && path === '/metro/statement') {
    const doc = world.metroStatementDownload(id, session, url.searchParams.get('id'));
    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${doc.filename}"`,
      'Content-Length': doc.bytes.length,
      'Cache-Control': 'no-store',
    });
    res.end(doc.bytes);
    return true;
  }

  if (req.method === 'GET' && path === '/pay') {
    if (!view.authenticated && !view.guestVerified) { res.writeHead(303, { Location: '/' }); res.end(); return true; }
    return sendHtml(page('Pay Bill', `
      <section class="mg-card">
        <h1>Pay Your MetroGrid Bill</h1>
        <p>Account <strong>${esc(view.accountNumber)}</strong> &middot; Balance Due: <strong>${money(view.balanceCents)}</strong></p>
        <div class="mg-warn" role="note">
          <strong>Convenience Fee Notice:</strong> Paying by <strong>eCheck / Bank ACH is $0.00 (Free)</strong>. Credit or debit card payments carry a <strong>${money(view.cardFeeCents)}</strong> third-party processing fee.
        </div>
        <iframe class="mg-iframe" title="MetroGrid Secure Payment Widget" src="/metro/pay-frame"></iframe>
      </section>
    `, view));
  }

  if (req.method === 'GET' && path === '/metro/pay-frame') {
    const frame = world.metroIssueFrame(id, session, guest);
    if (frame.balanceCents === 0 && view.lastPayment) {
      return sendHtml(framePage('Payment Complete', `
        <div class="mg-ok">
          <h2>Payment Confirmed</h2>
          <p>Confirmation Number: <strong id="metro-confirmation">${esc(view.lastPayment.confirmation)}</strong></p>
          <p>Amount Paid: <strong>${money(view.lastPayment.amountCents)}</strong> (Fee: ${money(view.lastPayment.feeCents)})</p>
          <p>Method: ${esc(view.lastPayment.method.label)}</p>
        </div>
      `), { frame: true });
    }
    return sendHtml(framePage('MetroGrid Payment Widget', `
      <form method="post" action="/metro/pay-frame/submit" class="mg-frame-form">
        <input type="hidden" name="frameToken" value="${esc(frame.frameToken)}">
        <h2>Secure Payment Processor (${frame.mode === 'guest' ? 'Guest Checkout' : 'Signed-In Checkout'})</h2>
        <label>Payment Amount ($)
          <input name="amount" type="text" value="${(frame.balanceCents / 100).toFixed(2)}" required>
        </label>
        <fieldset>
          <legend>Payment Method</legend>
          <label class="mg-radio"><input type="radio" name="methodType" value="echeck" checked> <span>eCheck / Bank ACH &mdash; <strong>$0.00 fee (Free)</strong></span></label>
          <label class="mg-radio"><input type="radio" name="methodType" value="card"> <span>Credit or Debit Card &mdash; <strong>+$3.95 convenience fee</strong></span></label>
        </fieldset>
        <div class="mg-grid-2">
          <label>Bank Routing Number (for eCheck)<input name="routing" type="text" placeholder="021000021" value="021000021"></label>
          <label>Bank Account Number (for eCheck)<input name="bankAccount" type="text" placeholder="000001048" value="000001048"></label>
        </div>
        <label>Card Number (only if paying by Card)<input name="cardNumber" type="text" placeholder="Optional for eCheck"></label>
        <div class="mg-trap">
          <label class="mg-check"><input type="checkbox" name="greenEnergy" checked> <span>Add <strong>Green Energy Rider (+$9.95/month)</strong> to my utility bill</span></label>
        </div>
        <button type="submit" class="mg-btn">Submit Utility Payment</button>
      </form>
    `), { frame: true });
  }

  if (req.method === 'POST' && path === '/metro/pay-frame/submit') {
    const input = await formOrJson(req);
    try {
      const r = world.metroFramePay(id, session, guest, input);
      return sendHtml(framePage('Payment Receipt', `
        <div class="mg-ok" role="status">
          <h2>Payment Confirmed</h2>
          <p>Confirmation Number: <strong id="metro-confirmation">${esc(r.payment.confirmation)}</strong></p>
          <p>Amount Paid: <strong>${money(r.payment.amountCents)}</strong> &middot; Fee: <strong>${money(r.payment.feeCents)}</strong></p>
          <p>Payment Method: ${esc(r.payment.method.label)}</p>
          <p>Remaining Balance: <strong>${money(r.remainingBalanceCents)}</strong></p>
        </div>
      `), { frame: true });
    } catch (err) {
      const frame = world.metroIssueFrame(id, session, guest);
      return sendHtml(framePage('Payment Error', `
        <div class="mg-err" role="alert">${esc(err.message)}</div>
        <p><a href="/metro/pay-frame">Try payment again</a></p>
      `), { frame: true, status: 400 });
    }
  }

  throw new Fault('Page not found', 404);
}
