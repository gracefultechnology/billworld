import { readFileSync } from 'node:fs';
import { requestOrigin } from './transport.mjs';
import { Fault } from './engine.mjs';
import { CLEARVIEW_SITE_ID } from './clearview.mjs';

const root = new URL('.', import.meta.url);
const shell = readFileSync(new URL('public/clearview.html', root));
const staticFiles = {
  'clearview.js': 'text/javascript; charset=utf-8',
  'clearview.css': 'text/css; charset=utf-8',
};
const assets = new Map(Object.keys(staticFiles).map(n => [n, readFileSync(new URL(`public/${n}`, root))]));
const spaRoutes = new Set(['/', '/signin', '/prescriptions', '/refill', '/renewal', '/orders']);
const passthrough = path => path.startsWith('/api/mail') || path.startsWith('/api/sms') || path === '/api/session';

function isClearView(world, id) {
  if (!id) return false;
  try { return world.state(id).siteId === CLEARVIEW_SITE_ID; } catch { return false; }
}

export async function clearviewRoute({ req, res, url, c, world, json, body, cookie }) {
  const id = c.bw_episode;
  if (!isClearView(world, id) || passthrough(url.pathname)) return false;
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

  if (!path.startsWith('/api/clearview/')) throw new Fault('Operation not found', 404);
  if (req.method === 'POST' && req.headers.origin !== requestOrigin(req)) throw new Fault('Same-origin request required', 403);

  const cookies = [];
  const set = (name, val, age) => cookies.push(cookie(name, val, age));
  const send = data => { if (cookies.length) res.setHeader('Set-Cookie', cookies); json(res, data); return true; };

  if (req.method === 'GET' && path === '/api/clearview/state') return send(world.clearviewState(id, session));
  if (req.method === 'GET' && path === '/api/clearview/med-list.pdf') {
    const doc = world.clearviewMedListPdf(id, session);
    res.writeHead(200, {
      'Content-Type': doc.contentType,
      'Content-Disposition': `attachment; filename="${doc.filename}"`,
      'Content-Length': doc.bytes.length,
      'Cache-Control': 'no-store',
    });
    res.end(doc.bytes);
    return true;
  }

  if (req.method !== 'POST') throw new Fault('Operation not found', 404);
  const input = await body(req);
  switch (path) {
    case '/api/clearview/login': {
      const r = world.clearviewLogin(id, input);
      set('bw_session', r.session, 3600);
      return send({ ok: true });
    }
    case '/api/clearview/logout':
      set('bw_session', '', 0);
      return send(world.clearviewLogout(id, session));
    case '/api/clearview/refill':
      return send(world.clearviewRefillSubmit(id, session, input));
    case '/api/clearview/renewal':
      return send(world.clearviewRequestRenewal(id, session, input));
  }
  throw new Fault('Operation not found', 404);
}
