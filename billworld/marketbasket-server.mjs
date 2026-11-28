import { readFileSync } from 'node:fs';
import { requestOrigin } from './transport.mjs';
import { Fault } from './engine.mjs';
import { MARKETBASKET_SITE_ID } from './marketbasket.mjs';

const root = new URL('.', import.meta.url);
const shell = readFileSync(new URL('public/marketbasket.html', root));
const staticFiles = { 'marketbasket.js': 'text/javascript; charset=utf-8', 'marketbasket.css': 'text/css; charset=utf-8' };
const assets = new Map(Object.keys(staticFiles).map(n => [n, readFileSync(new URL(`public/${n}`, root))]));
const passthrough = path => path.startsWith('/api/mail') || path.startsWith('/api/sms') || path === '/api/session';

function isMb(world, id) {
  if (!id) return false;
  try { return world.state(id).siteId === MARKETBASKET_SITE_ID; } catch { return false; }
}

export async function marketbasketRoute({ req, res, url, c, world, json, body, cookie }) {
  const id = c.bw_episode;
  if (!isMb(world, id) || passthrough(url.pathname)) return false;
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
    if (!['/', '/shop', '/checkout'].includes(path)) throw new Fault('Page not found', 404);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(shell);
    return true;
  }

  if (!path.startsWith('/api/mb/')) throw new Fault('Operation not found', 404);
  if (req.method === 'POST' && req.headers.origin !== requestOrigin(req)) throw new Fault('Same-origin request required', 403);

  const cookies = [];
  const set = (name, val, age) => cookies.push(cookie(name, val, age));
  const send = data => { if (cookies.length) res.setHeader('Set-Cookie', cookies); json(res, data); return true; };

  if (req.method === 'GET' && path === '/api/mb/state') return send(world.mbState(id, session));
  if (req.method !== 'POST') throw new Fault('Operation not found', 404);
  const input = await body(req);
  switch (path) {
    case '/api/mb/login': {
      const r = world.mbLogin(id, input);
      set('bw_session', r.session, 3600);
      return send({ ok: true });
    }
    case '/api/mb/logout': set('bw_session', '', 0); return send(world.mbLogout(id, session));
    case '/api/mb/sponsored': return send(world.mbTrackSponsored(id, session, input));
    case '/api/mb/cart/add': return send(world.mbCartAdd(id, session, input));
    case '/api/mb/cart/clear': return send(world.mbCartClear(id, session));
    case '/api/mb/checkout': return send(world.mbCheckout(id, session, input));
  }
  throw new Fault('Operation not found', 404);
}
