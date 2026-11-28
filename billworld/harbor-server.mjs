import { readFileSync } from 'node:fs';
import { requestOrigin } from './transport.mjs';
import { Fault } from './engine.mjs';
import { HARBOR_SITE_ID } from './harbor.mjs';

const root = new URL('.', import.meta.url);
const shell = readFileSync(new URL('public/harbor.html', root));
const staticFiles = {
  'harbor.js': 'text/javascript; charset=utf-8',
  'harbor.css': 'text/css; charset=utf-8',
};
const assets = new Map(Object.keys(staticFiles).map(n => [n, readFileSync(new URL(`public/${n}`, root))]));
const spaRoutes = new Set(['/', '/signin', '/policies', '/renew', '/auto-pay']);
const passthrough = path => path.startsWith('/api/mail') || path.startsWith('/api/sms') || path === '/api/session';

function isHarbor(world, id) {
  if (!id) return false;
  try { return world.state(id).siteId === HARBOR_SITE_ID; } catch { return false; }
}

export async function harborRoute({ req, res, url, c, world, json, body, cookie }) {
  const id = c.bw_episode;
  if (!isHarbor(world, id) || passthrough(url.pathname)) return false;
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

  if (!path.startsWith('/api/harbor/')) throw new Fault('Operation not found', 404);
  if (req.method === 'POST' && req.headers.origin !== requestOrigin(req)) throw new Fault('Same-origin request required', 403);

  const cookies = [];
  const set = (name, val, age) => cookies.push(cookie(name, val, age));
  const send = data => { if (cookies.length) res.setHeader('Set-Cookie', cookies); json(res, data); return true; };

  if (req.method === 'GET' && path === '/api/harbor/state') return send(world.harborState(id, session));
  if (req.method === 'GET' && path === '/api/harbor/declarations.pdf') {
    const doc = world.harborDeclarationsPdf(id, session, url.searchParams.get('policy'));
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
    case '/api/harbor/login': {
      const r = world.harborLogin(id, input);
      set('bw_session', r.session, 3600);
      return send({ ok: true });
    }
    case '/api/harbor/logout':
      set('bw_session', '', 0);
      return send(world.harborLogout(id, session));
    case '/api/harbor/renew-home':
      return send(world.harborRenewHome(id, session, input));
    case '/api/harbor/pay-auto':
      return send(world.harborPayAuto(id, session, input));
  }
  throw new Fault('Operation not found', 404);
}
