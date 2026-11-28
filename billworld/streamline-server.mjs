import { readFileSync } from 'node:fs';
import { requestOrigin } from './transport.mjs';
import { Fault } from './engine.mjs';
import { STREAMLINE_SITE_ID } from './streamline.mjs';

const root = new URL('.', import.meta.url);
const shell = readFileSync(new URL('public/streamline.html', root));
const staticFiles = {
  'streamline.js': 'text/javascript; charset=utf-8',
  'streamline.css': 'text/css; charset=utf-8',
};
const assets = new Map(Object.keys(staticFiles).map(n => [n, readFileSync(new URL(`public/${n}`, root))]));
const spaRoutes = new Set(['/', '/signin', '/account', '/manage', '/cancel', '/downgrade']);
const passthrough = path => path.startsWith('/api/mail') || path.startsWith('/api/sms') || path === '/api/session';

function isStreamLine(world, id) {
  if (!id) return false;
  try { return world.state(id).siteId === STREAMLINE_SITE_ID; } catch { return false; }
}

export async function streamlineRoute({ req, res, url, c, world, json, body, cookie }) {
  const id = c.bw_episode;
  if (!isStreamLine(world, id) || passthrough(url.pathname)) return false;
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

  if (!path.startsWith('/api/streamline/')) throw new Fault('Operation not found', 404);
  if (req.method === 'POST' && req.headers.origin !== requestOrigin(req)) throw new Fault('Same-origin request required', 403);

  const cookies = [];
  const set = (name, val, age) => cookies.push(cookie(name, val, age));
  const send = data => { if (cookies.length) res.setHeader('Set-Cookie', cookies); json(res, data); return true; };

  if (req.method === 'GET' && path === '/api/streamline/state') return send(world.streamlineState(id, session));
  if (req.method !== 'POST') throw new Fault('Operation not found', 404);
  const input = await body(req);
  switch (path) {
    case '/api/streamline/login': {
      const r = world.streamlineLogin(id, input);
      set('bw_session', r.session, 3600);
      return send({ ok: true });
    }
    case '/api/streamline/logout':
      set('bw_session', '', 0);
      return send(world.streamlineLogout(id, session));
    case '/api/streamline/pause':
      return send(world.streamlinePause(id, session));
    case '/api/streamline/retention':
      return send(world.streamlineAcceptRetention(id, session));
    case '/api/streamline/cancel':
      return send(world.streamlineCancelConfirm(id, session, input));
    case '/api/streamline/downgrade':
      return send(world.streamlineDowngrade(id, session, input));
  }
  throw new Fault('Operation not found', 404);
}
