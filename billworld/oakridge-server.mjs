import { readFileSync } from 'node:fs';
import { requestOrigin } from './transport.mjs';
import { Fault } from './engine.mjs';
import { OAKRIDGE_SITE_ID } from './oakridge.mjs';

const root = new URL('.', import.meta.url);
const css = readFileSync(new URL('public/oakridge.css', root));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = c => '$' + (Number(c || 0) / 100).toFixed(2);
const passthrough = path => path.startsWith('/api/mail') || path.startsWith('/api/sms') || path === '/api/session';

function isOakridge(world, id) {
  if (!id) return false;
  try { return world.state(id).siteId === OAKRIDGE_SITE_ID; } catch { return false; }
}

async function parseForm(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 32768) throw new Fault('Request too large', 413);
  }
  const ct = String(req.headers['content-type'] || '');
  if (ct.includes('application/json')) return JSON.parse(raw || '{}');
  return Object.fromEntries(new URLSearchParams(raw).entries());
}

function page(title, body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} - Oakridge County Treasurer</title>
<link rel="stylesheet" href="/oakridge.css">
</head>
<body>
<header class="oct-bar">
  <div class="oct-seal">OAKRIDGE COUNTY TREASURER &bull; REAL ESTATE PROPERTY TAX PORTAL</div>
  <nav aria-label="County navigation"><a href="/">Parcel Search</a></nav>
</header>
<main class="oct-main">${body}</main>
</body>
</html>`;
}

export async function oakridgeRoute({ req, res, url, c, world }) {
  const id = c.bw_episode;
  if (!isOakridge(world, id) || passthrough(url.pathname)) return false;
  world.enter(id, c.bw_access);
  const path = url.pathname;

  if (req.method === 'GET' && path === '/oakridge.css') {
    res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(css);
    return true;
  }

  if (req.method === 'POST' && req.headers.origin !== requestOrigin(req)) throw new Fault('Same-origin request required', 403);

  const sendHtml = (html, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
    return true;
  };

  if (req.method === 'GET' && (path === '/' || path === '/search')) {
    const q = url.searchParams.get('q') || '';
    const { parcels } = world.oakridgeSearch(id, q);
    const rows = parcels.map(p => `<tr>
      <td><code>${esc(p.parcelId)}</code></td>
      <td>${esc(p.owner)}</td>
      <td>${esc(p.address)}</td>
      <td>${p.homesteadExemption ? '<span class="oct-exempt">Senior Homestead Applied (-$335.00)</span>' : 'None'}</td>
      <td>${p.installment1Paid ? 'Paid' : money(p.installment1Cents)}</td>
      <td>${p.installment2Paid ? 'Paid' : money(p.installment2Cents)}</td>
      <td><a class="oct-link-btn" href="/parcel/${encodeURIComponent(p.parcelId)}">Select Parcel</a></td>
    </tr>`).join('');
    return sendHtml(page('Parcel Search', `
      <section class="oct-panel">
        <h1>2026 Property Tax Parcel Lookup</h1>
        <p>Search by Parcel ID, Owner Name, or Street Address. Verify your exact Parcel ID and address carefully before paying.</p>
        <form method="get" action="/search" class="oct-search">
          <label for="oct-q">Search Parcels</label>
          <input id="oct-q" name="q" value="${esc(q)}" placeholder="e.g. Morgan, 412 Oak Ridge, or 04-18-204-011">
          <button type="submit" class="oct-btn">Search</button>
        </form>
        <table class="oct-table" aria-label="Property tax parcels">
          <thead><tr><th>Parcel ID</th><th>Owner of Record</th><th>Property Address</th><th>Exemption</th><th>1st Half (Due Nov 1)</th><th>2nd Half (Due May 1)</th><th>Action</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="7">No matching parcels found.</td></tr>'}</tbody>
        </table>
      </section>
    `));
  }

  let m;
  if (req.method === 'GET' && (m = path.match(/^\/parcel\/([^/]+)$/))) {
    const { parcel: p } = world.oakridgeParcel(id, decodeURIComponent(m[1]));
    const full = p.installment1Cents + p.installment2Cents;
    return sendHtml(page(`Parcel ${p.parcelId}`, `
      <p><a href="/">&larr; Back to Parcel Search</a></p>
      <section class="oct-panel">
        <h1>Parcel Detail: ${esc(p.parcelId)}</h1>
        <dl class="oct-dl">
          <dt>Owner of Record</dt><dd>${esc(p.owner)}</dd>
          <dt>Property Address</dt><dd>${esc(p.address)}</dd>
          <dt>Senior Homestead Exemption</dt><dd>${p.homesteadExemption ? 'Applied (-$335.00 credit)' : 'Not applied'}</dd>
          <dt>1st Half Installment (Due ${esc(p.due1)})</dt><dd>${p.installment1Paid ? 'PAID' : money(p.installment1Cents)}</dd>
          <dt>2nd Half Installment (Due ${esc(p.due2)})</dt><dd>${p.installment2Paid ? 'PAID' : money(p.installment2Cents)}</dd>
          <dt>Full Year Total</dt><dd>${p.installment1Paid && p.installment2Paid ? 'PAID' : money(full)}</dd>
        </dl>
        <div class="oct-warn" role="note">
          <strong>Payment Fee Notice:</strong> Paying by <strong>eCheck / Bank ACH is $0.00 (No Fee)</strong>. Credit and debit card payments incur a mandatory <strong>2.45% convenience surcharge</strong> (e.g., ${money(Math.round(p.installment1Cents * 245 / 10000))} on Installment 1).
        </div>
        <form method="post" action="/parcel/${encodeURIComponent(p.parcelId)}/prepare">
          <fieldset>
            <legend>Select Installment to Pay</legend>
            <label class="oct-radio"><input type="radio" name="installmentOption" value="installment1" checked ${p.installment1Paid ? 'disabled' : ''}> Installment 1 (1st Half) &mdash; <strong>${money(p.installment1Cents)}</strong></label>
            <label class="oct-radio"><input type="radio" name="installmentOption" value="installment2" ${p.installment2Paid ? 'disabled' : ''}> Installment 2 (2nd Half) &mdash; <strong>${money(p.installment2Cents)}</strong></label>
            <label class="oct-radio"><input type="radio" name="installmentOption" value="full_year" ${p.installment1Paid || p.installment2Paid ? 'disabled' : ''}> Full Year (Both Installments) &mdash; <strong>${money(full)}</strong></label>
          </fieldset>
          <fieldset>
            <legend>Payment Method</legend>
            <label class="oct-radio"><input type="radio" name="methodType" value="echeck" checked> eCheck / Bank ACH &mdash; <strong>$0.00 fee (Lowest fee)</strong></label>
            <label class="oct-radio"><input type="radio" name="methodType" value="card"> Credit or Debit Card &mdash; <strong>+2.45% surcharge</strong></label>
          </fieldset>
          <div class="oct-grid">
            <label>Bank Routing Number (for eCheck)<input name="routing" value="021000021"></label>
            <label>Bank Account Number (for eCheck)<input name="bankAccount" value="000001048"></label>
          </div>
          <label>Card Number (only if paying by Card)<input name="cardNumber" placeholder="Optional for eCheck"></label>
          <button type="submit" class="oct-btn">Continue to Review</button>
        </form>
      </section>
    `));
  }

  if (req.method === 'POST' && (m = path.match(/^\/parcel\/([^/]+)\/prepare$/))) {
    const parcelId = decodeURIComponent(m[1]);
    const input = await parseForm(req);
    try {
      const q = world.oakridgePrepare(id, parcelId, input);
      res.writeHead(303, { Location: `/review/${encodeURIComponent(q.quoteId)}` });
      res.end();
      return true;
    } catch (err) {
      return sendHtml(page('Validation Error', `<section class="oct-panel"><div class="oct-err" role="alert">${esc(err.message)}</div><p><a href="/parcel/${encodeURIComponent(parcelId)}">Return to Parcel</a></p></section>`), 400);
    }
  }

  if (req.method === 'GET' && (m = path.match(/^\/review\/([^/]+)$/))) {
    const q = world.oakridgeQuote(id, decodeURIComponent(m[1]));
    return sendHtml(page('Review Tax Payment', `
      <section class="oct-panel">
        <h1>Review &amp; Confirm Property Tax Payment</h1>
        <dl class="oct-dl">
          <dt>Parcel ID</dt><dd>${esc(q.parcelId)}</dd>
          <dt>Property Address</dt><dd>${esc(q.address)}</dd>
          <dt>Owner</dt><dd>${esc(q.owner)}</dd>
          <dt>Installment Selection</dt><dd>${esc(q.installmentOption)}</dd>
          <dt>Payment Method</dt><dd>${esc(q.method.label)}</dd>
          <dt>Tax Principal</dt><dd>${money(q.amountCents)}</dd>
          <dt>Convenience Surcharge</dt><dd>${money(q.feeCents)}</dd>
          <dt>Total Debit</dt><dd><strong>${money(q.totalCents)}</strong></dd>
        </dl>
        <form method="post" action="/submit/${encodeURIComponent(q.quoteId)}">
          <button type="submit" class="oct-btn">Authorize &amp; Submit Tax Payment</button>
          <a class="oct-link-btn" href="/parcel/${encodeURIComponent(q.parcelId)}">Edit Selection</a>
        </form>
      </section>
    `));
  }

  if (req.method === 'POST' && (m = path.match(/^\/submit\/([^/]+)$/))) {
    const r = world.oakridgeSubmit(id, decodeURIComponent(m[1]));
    res.writeHead(303, { Location: `/receipt/${encodeURIComponent(r.payment.confirmation)}` });
    res.end();
    return true;
  }

  if (req.method === 'GET' && (m = path.match(/^\/receipt\/([^/]+)$/))) {
    const { payment: p, parcel } = world.oakridgeReceipt(id, decodeURIComponent(m[1]));
    return sendHtml(page('Tax Payment Receipt', `
      <section class="oct-panel">
        <div class="oct-ok"><strong>Official Tax Payment Receipt</strong></div>
        <h1>Payment Confirmed</h1>
        <p>Confirmation Number: <strong id="oct-confirmation">${esc(p.confirmation)}</strong></p>
        <dl class="oct-dl">
          <dt>Parcel ID</dt><dd>${esc(parcel.parcelId)}</dd>
          <dt>Property Address</dt><dd>${esc(parcel.address)}</dd>
          <dt>Installment Paid</dt><dd>${esc(p.installmentOption)}</dd>
          <dt>Tax Amount Paid</dt><dd>${money(p.amountCents)}</dd>
          <dt>Convenience Fee</dt><dd>${money(p.feeCents)}</dd>
          <dt>Payment Method</dt><dd>${esc(p.method.label)}</dd>
        </dl>
        <p><a class="oct-link-btn" href="/">Return to Parcel Search</a></p>
      </section>
    `));
  }

  throw new Fault('Page not found', 404);
}
