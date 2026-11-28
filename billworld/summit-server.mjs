import { readFileSync } from 'node:fs';
import { requestOrigin } from './transport.mjs';
import { Fault } from './engine.mjs';
import { SUMMIT_SITE_ID } from './summit.mjs';

const root = new URL('.', import.meta.url);
const shell = readFileSync(new URL('public/summit.html', root));
const staticFiles = { 'summit.js': 'text/javascript; charset=utf-8', 'summit.css': 'text/css; charset=utf-8' };
const assets = new Map(Object.keys(staticFiles).map(n => [n, readFileSync(new URL(`public/${n}`, root))]));
const pages = new Set(['/', '/portal', '/signin']);
const passthrough = path => path.startsWith('/api/mail') || path.startsWith('/api/sms') || path === '/api/session';

function isSummit(world, id) {
  if (!id) return false;
  try { return world.state(id).siteId === SUMMIT_SITE_ID; } catch { return false; }
}

async function largeJsonBody(req, limit = 1024 * 1024) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > limit) throw new Fault('Upload payload too large', 413);
  }
  try { return JSON.parse(raw || '{}'); } catch { throw new Fault('Invalid JSON', 400); }
}

export async function summitRoute({ req, res, url, c, world, json, cookie }) {
  const id = c.bw_episode;
  if (!isSummit(world, id) || passthrough(url.pathname)) return false;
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
    if (!pages.has(path)) throw new Fault('Page not found', 404);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(shell);
    return true;
  }

  if (!path.startsWith('/api/summit/')) throw new Fault('Operation not found', 404);
  if (req.method === 'POST' && req.headers.origin !== requestOrigin(req)) throw new Fault('Same-origin request required', 403);

  const cookies = [];
  const set = (name, val, age) => cookies.push(cookie(name, val, age));
  const send = data => { if (cookies.length) res.setHeader('Set-Cookie', cookies); json(res, data); return true; };

  if (req.method === 'GET') {
    if (path === '/api/summit/state') return send(world.summitState(id, session));
    if (path === '/api/summit/avs') {
      const doc = world.summitDownloadAvs(id, session, url.searchParams.get('visitId'));
      res.writeHead(200, {
        'Content-Type': 'application/pdf',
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
  const input = await largeJsonBody(req);
  switch (path) {
    case '/api/summit/login': {
      const r = world.summitLogin(id, input);
      set('bw_session', r.session, 3600);
      return send({ ok: true });
    }
    case '/api/summit/logout': set('bw_session', '', 0); return send(world.summitLogout(id, session));
    case '/api/summit/patient': return send(world.summitSwitchPatient(id, session, input));
    case '/api/summit/appointments': return send(world.summitBookAppointment(id, session, input));
    case '/api/summit/reminders': return send(world.summitAddReminder(id, session, input));
    case '/api/summit/documents/upload': return send(world.summitUploadDocument(id, session, input));
    case '/api/summit/messages': return send(world.summitSendMessage(id, session, input));
    case '/api/summit/billing/pay': return send(world.summitPayClaim(id, session, input));
  }
  throw new Fault('Operation not found', 404);
}
