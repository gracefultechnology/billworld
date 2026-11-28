import { readFileSync } from 'node:fs';
import { requestOrigin } from './transport.mjs';
import { Fault } from './engine.mjs';
import { VERICOM_SITE_ID } from './vericom.mjs';

const root = new URL('.', import.meta.url);
const shell = readFileSync(new URL('public/vericom.html', root));
const staticFiles = { 'vericom.js': 'text/javascript; charset=utf-8', 'vericom.css': 'text/css; charset=utf-8' };
const assets = new Map(Object.keys(staticFiles).map(n => [n, readFileSync(new URL(`public/${n}`, root))]));
const spaRoutes = new Set(['/', '/signin', '/overview', '/billing', '/pay', '/pay/review', '/pay/confirmation', '/plan', '/settings']);
const passthrough = path => path.startsWith('/api/mail') || path.startsWith('/api/sms') || path === '/api/session';

function isVericom(world, id) {
  if (!id) return false;
  try { return world.state(id).siteId === VERICOM_SITE_ID; } catch { return false; }
}

export async function vericomRoute({ req, res, url, c, world, json, body, cookie }) {
  const id = c.bw_episode;
  if (!isVericom(world, id) || passthrough(url.pathname)) return false;
  world.enter(id, c.bw_access);
  const path = url.pathname;
  const session = c.bw_session;

  if (req.method === 'GET' && !path.startsWith('/api/')) {
    const asset = path.slice(1);
    if (assets.has(asset)) {
      res.writeHead(200, { 'Content-Type': staticFiles[asset], 'Cache-Control': 'no-store' });
      res.end(assets.get(asset));
      return true;
    }
    if (!spaRoutes.has(path)) throw new Fault('Page not found', 404);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(shell);
    return true;
  }

  if (!path.startsWith('/api/vericom/')) throw new Fault('Operation not found', 404);
  if (req.method === 'POST' && req.headers.origin !== requestOrigin(req)) throw new Fault('Same-origin request required', 403);

  const cookies = [];
  const set = (name, val, age) => cookies.push(cookie(name, val, age));
  const send = data => { if (cookies.length) res.setHeader('Set-Cookie', cookies); json(res, data); return true; };

  if (req.method === 'GET' && path === '/api/vericom/state') return send(world.vericomState(id, session));
  if (req.method !== 'POST') throw new Fault('Operation not found', 404);
  const input = await body(req);
  switch (path) {
    case '/api/vericom/login': {
      const r = world.vericomLogin(id, input);
      set('bw_session', r.session, 3600);
      return send({ ok: true });
    }
    case '/api/vericom/logout': set('bw_session', '', 0); return send(world.vericomLogout(id, session));
    case '/api/vericom/upsell/dismiss': return send(world.vericomDismissUpsell(id, session));
    case '/api/vericom/upsell/upgrade': return send(world.vericomAcceptUpgrade(id, session));
    case '/api/vericom/paperless': return send(world.vericomPaperless(id, session, input));
    case '/api/vericom/plan': return send(world.vericomChangePlan(id, session, input));
    case '/api/vericom/pay/prepare': return send(world.vericomPayPrepare(id, session, input));
    case '/api/vericom/pay/submit': return send(world.vericomPaySubmit(id, session, input));
  }
  throw new Fault('Operation not found', 404);
}
