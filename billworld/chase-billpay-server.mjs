import { readFileSync } from 'node:fs';
import { requestOrigin } from './transport.mjs';
import { Fault } from './engine.mjs';
import { CHASE_BILLPAY_SITE_ID } from './chase-billpay.mjs';

const root = new URL('.', import.meta.url);
const readPublic = name => readFileSync(new URL(`public/chase-billpay/${name}`, root));

const pageAssets = {
  frontpage: readPublic('frontpage.html'),
  signin: readPublic('signin.html'),
  logonbox: readPublic('logonbox.html'),
  dashboard: readPublic('dashboard.html'),
};

const staticMime = {
  'chase-billpay.css': 'text/css; charset=utf-8',
  'mds-components.js': 'text/javascript; charset=utf-8',
  'frontpage.js': 'text/javascript; charset=utf-8',
  'logonbox.js': 'text/javascript; charset=utf-8',
  'dashboard.js': 'text/javascript; charset=utf-8',
};

const staticFiles = new Map(Object.keys(staticMime).map(name => [name, readPublic(name)]));
const passthrough = path => path.startsWith('/api/mail') || path.startsWith('/api/sms') || path === '/api/session';

function isChaseBillPayEpisode(world, id) {
  if (!id) return false;
  try { return world.state(id).siteId === CHASE_BILLPAY_SITE_ID; } catch { return false; }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderStubPage(slug) {
  const safeSlug = escapeHtml(slug);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Chase Online - Outside Bill Pay Workflow</title>
<link rel="stylesheet" href="/chase-billpay/chase-billpay.css">
</head>
<body class="chbp-stub-body">
  <header class="chbp-fdic-bar">
    <svg width="37" height="15" viewBox="0 0 37 15" fill="none" aria-hidden="true"><path d="M3.8711 14.977H0V0.0625H7.96295V3.96059H3.8711V6.37487H7.72658V10.274H3.8711V14.977Z" fill="#32383E"/><path d="M20.6759 7.51212C20.6759 0.680709 14.8211 0.0625 12.3975 0.0625H8.49512V14.9628H12.3975L12.3914 11.0779V3.89887C14.7924 3.89887 16.832 4.82724 16.832 7.48839C16.832 10.1495 14.7924 11.0779 12.3914 11.0779L12.3975 14.9628C15.4138 14.9628 20.6759 14.3578 20.6759 7.51212Z" fill="#32383E"/><path d="M25.2168 0.0307617H21.3457V14.9764H25.2168V0.0307617Z" fill="#32383E"/><path d="M33.1206 11.0312C31.2609 11.0312 29.7222 9.44509 29.7222 7.50026C29.7222 5.55544 31.2609 3.9693 33.1206 3.9693C34.816 3.9693 35.7025 4.91297 36.2866 6.15624V0.80441C36.2866 0.80441 34.5725 0 32.9754 0C29.4279 0 25.584 3.41544 25.584 7.50026C25.584 12.5013 29.2505 15 32.9754 15C34.572 15 36.2866 14.1961 36.2866 14.1961V8.89123C35.5876 10.1524 34.8069 11.0312 33.1206 11.0312Z" fill="#32383E"/></svg>
    <span>FDIC-Insured — Backed by the full faith and credit of the U.S. Government</span>
  </header>
  <main class="chbp-stub-wrap" role="alert">
    <div class="chbp-stub-card">
      <div class="chbp-stub-badge">Off-path navigation error</div>
      <h1>This link is outside your Bill Pay workflow — go back to continue</h1>
      <p>The page <code>/stub/${safeSlug}</code> is not part of the Chase Bill Pay workflow and has been recorded as an off-path detour.</p>
      <div class="chbp-stub-actions">
        <a class="chbp-btn-navy" href="/web/auth/dashboard#/dashboard/overview">Return to Chase Online</a>
        <a class="chbp-btn-light" href="/">Return to Chase.com home</a>
      </div>
    </div>
  </main>
</body>
</html>`;
}

export async function chaseBillPayRoute({ req, res, url, c, world, json, body, cookie }) {
  const id = c.bw_episode;
  if (!isChaseBillPayEpisode(world, id) || passthrough(url.pathname)) return false;
  world.enter(id, c.bw_access);
  const path = url.pathname;
  const session = c.bw_session;

  if (req.method === 'GET' && !path.startsWith('/api/')) {
    if (path.startsWith('/chase-billpay/')) {
      const name = path.slice('/chase-billpay/'.length);
      if (staticFiles.has(name)) {
        res.writeHead(200, { 'Content-Type': staticMime[name], 'Cache-Control': 'no-store' });
        res.end(staticFiles.get(name));
        return true;
      }
      throw new Fault('Asset not found', 404);
    }

    if (path.startsWith('/stub/')) {
      const slug = decodeURIComponent(path.slice('/stub/'.length));
      world.chaseBillPayStubVisit(id, slug, req.headers.referer || '');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'"
      );
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(renderStubPage(slug));
      return true;
    }

    if (path === '/') {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'"
      );
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(pageAssets.frontpage);
      return true;
    }

    if (path === '/web/auth/logon' || path === '/logon') {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; form-action 'self'"
      );
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(pageAssets.signin);
      return true;
    }

    if (path === '/web/auth/logonbox') {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; form-action 'self'"
      );
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(pageAssets.logonbox);
      return true;
    }

    if (path === '/web/auth/dashboard') {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'"
      );
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(pageAssets.dashboard);
      return true;
    }

    throw new Fault('Page not found', 404);
  }

  if (!path.startsWith('/api/chase-billpay/')) throw new Fault('Operation not found', 404);
  if (req.method === 'POST' && req.headers.origin !== requestOrigin(req)) throw new Fault('Same-origin request required', 403);

  const cookies = [];
  const set = (name, value, age) => cookies.push(cookie(name, value, age));
  const send = data => {
    if (cookies.length) res.setHeader('Set-Cookie', cookies);
    json(res, data);
    return true;
  };

  if (req.method === 'GET') {
    if (path === '/api/chase-billpay/config') return send(world.chaseBillPayConfig(id, session));
    if (path === '/api/chase-billpay/overview') return send(world.chaseBillPayOverview(id, session));
    if (path === '/api/chase-billpay/payment-hub') return send(world.chaseBillPayPaymentHub(id, session));
    if (path === '/api/chase-billpay/paybills') return send(world.chaseBillPayIndex(id, session));
    const confMatch = path.match(/^\/api\/chase-billpay\/confirmation\/([^/]+)$/);
    if (confMatch) return send(world.chaseBillPayConfirmation(id, session, decodeURIComponent(confMatch[1])));
    throw new Fault('Operation not found', 404);
  }

  if (req.method !== 'POST') throw new Fault('Operation not found', 404);
  const input = await body(req);
  switch (path) {
    case '/api/chase-billpay/login': {
      const r = world.chaseBillPayLogin(id, input);
      set('bw_session', r.session, 3600);
      const { session: _, ...safe } = r;
      return send(safe);
    }
    case '/api/chase-billpay/logout': {
      const r = world.chaseBillPayLogout(id, session);
      set('bw_session', '', 0);
      return send(r);
    }
    case '/api/chase-billpay/mfa/request': return send(world.chaseBillPayMfaRequest(id, session, input));
    case '/api/chase-billpay/mfa/verify': return send(world.chaseBillPayMfaVerify(id, session, input));
    case '/api/chase-billpay/mfa/mobile-approve': return send(world.chaseBillPayMfaMobileApprove(id, session));
    case '/api/chase-billpay/payments/prepare': return send(world.chaseBillPayPrepare(id, session, input));
    case '/api/chase-billpay/payments/review': return send(world.chaseBillPayReview(id, session, input));
    case '/api/chase-billpay/payments/submit': return send(world.chaseBillPaySubmit(id, session, input));
    case '/api/chase-billpay/confirmation/close': return send(world.chaseBillPayCloseConfirmation(id, session, input));
  }
  throw new Fault('Operation not found', 404);
}
