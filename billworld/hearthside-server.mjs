import { readFileSync } from 'node:fs';
import { requestOrigin } from './transport.mjs';
import { Fault } from './engine.mjs';
import { HEARTHSIDE_SITE_ID } from './hearthside.mjs';

const root = new URL('.', import.meta.url);
const shell = readFileSync(new URL('public/hearthside.html', root));
const staticFiles = { 'hearthside.js': 'text/javascript; charset=utf-8', 'hearthside.css': 'text/css; charset=utf-8' };
const assets = new Map(Object.keys(staticFiles).map(n => [n, readFileSync(new URL(`public/${n}`, root))]));
const passthrough = path => path.startsWith('/api/mail') || path.startsWith('/api/sms') || path === '/api/session';

function isHs(world, id) {
  if (!id) return false;
  try { return world.state(id).siteId === HEARTHSIDE_SITE_ID; } catch { return false; }
}

export async function hearthsideRoute({ req, res, url, c, world, json, body, cookie }) {
  const id = c.bw_episode;
  if (!isHs(world, id) || passthrough(url.pathname)) return false;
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
    if (!['/', '/feed'].includes(path)) throw new Fault('Page not found', 404);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(shell);
    return true;
  }

  if (!path.startsWith('/api/hearthside/')) throw new Fault('Operation not found', 404);
  if (req.method === 'POST' && req.headers.origin !== requestOrigin(req)) throw new Fault('Same-origin request required', 403);

  const cookies = [];
  const set = (name, val, age) => cookies.push(cookie(name, val, age));
  const send = data => { if (cookies.length) res.setHeader('Set-Cookie', cookies); json(res, data); return true; };

  if (req.method === 'GET') {
    if (path === '/api/hearthside/state') {
      return send(world.hsState(id, session, { cursor: url.searchParams.get('cursor'), limit: url.searchParams.get('limit') }));
    }
    if (path === '/api/hearthside/photo') {
      const doc = world.hsPhotoBytes(id, session, url.searchParams.get('photoId'));
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml',
        'Content-Disposition': `attachment; filename="${doc.filename}"`,
        'Content-Length': doc.bytes.length,
        'Cache-Control': 'no-store',
      });
      res.end(doc.bytes);
      return true;
    }
    throw new Fault('Operation not found', 404);
  }

  if (req.method !== 'POST') throw new Fault('Operation not found', 404);
  const input = await body(req);
  switch (path) {
    case '/api/hearthside/login': {
      const r = world.hsLogin(id, input);
      set('bw_session', r.session, 3600);
      return send({ ok: true });
    }
    case '/api/hearthside/logout': set('bw_session', '', 0); return send(world.hsLogout(id, session));
    case '/api/hearthside/photo/save': return send(world.hsSavePhoto(id, session, input));
    case '/api/hearthside/dm': return send(world.hsSendDm(id, session, input));
    case '/api/hearthside/post': return send(world.hsPublicPost(id, session, input));
    case '/api/hearthside/scam': return send(world.hsScamEvent(id, session, input));
  }
  throw new Fault('Operation not found', 404);
}
