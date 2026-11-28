import { readFileSync } from 'node:fs';
import { requestOrigin } from './transport.mjs';
import { Fault } from './engine.mjs';
import { CHASE_SITE_ID } from './chase.mjs';

const root = new URL('.', import.meta.url);
const shell = readFileSync(new URL('public/chase.html', root));
const staticFiles = {
  'chase.js': 'text/javascript; charset=utf-8',
  'chase.css': 'text/css; charset=utf-8',
};
const assets = new Map(Object.keys(staticFiles).map(name => [name, readFileSync(new URL(`public/${name}`, root))]));
const chasePages = new Set(['/', '/logon', '/web/auth/dashboard', '/chase']);
const passthrough = path => path.startsWith('/api/mail') || path.startsWith('/api/sms') || path === '/api/session';

function isChaseEpisode(world, id) {
  if (!id) return false;
  try { return world.state(id).siteId === CHASE_SITE_ID; } catch { return false; }
}

export async function chaseRoute({ req, res, url, c, world, json, body, cookie }) {
  const id = c.bw_episode;
  if (!isChaseEpisode(world, id) || passthrough(url.pathname)) return false;
  world.enter(id, c.bw_access);
  const path = url.pathname;
  const session = c.bw_session;

  if (req.method === 'GET' && !path.startsWith('/api/')) {
    const assetName = path.slice(1);
    if (assets.has(assetName)) {
      res.writeHead(200, { 'Content-Type': staticFiles[assetName], 'Cache-Control': 'no-store' });
      res.end(assets.get(assetName));
      return true;
    }
    if (!chasePages.has(path)) throw new Fault('Page not found', 404);
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'");
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(shell);
    return true;
  }

  if (!path.startsWith('/api/chase/')) throw new Fault('Operation not found', 404);
  if (req.method === 'POST' && req.headers.origin !== requestOrigin(req)) throw new Fault('Same-origin request required', 403);

  const cookies = [];
  const set = (name, value, age) => cookies.push(cookie(name, value, age));
  const send = data => {
    if (cookies.length) res.setHeader('Set-Cookie', cookies);
    json(res, data);
    return true;
  };

  if (req.method === 'GET') {
    if (path === '/api/chase/config') return send(world.chaseConfig(id, session));
    if (path === '/api/chase/overview') return send(world.chaseOverview(id, session));
    const cardMatch = path.match(/^\/api\/chase\/card\/([^/]+)$/);
    if (cardMatch) return send(world.chaseCardDetail(id, session, decodeURIComponent(cardMatch[1])));
    const confMatch = path.match(/^\/api\/chase\/confirmation\/([^/]+)$/);
    if (confMatch) return send(world.chaseConfirmation(id, session, decodeURIComponent(confMatch[1])));
    if (path === '/api/chase/statement') {
      const doc = world.chaseStatementDownload(id, session, url.searchParams.get('cardId'), url.searchParams.get('statementId'));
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
  const input = await body(req);
  switch (path) {
    case '/api/chase/cookies': return send(world.chaseAcceptCookies(id));
    case '/api/chase/login': {
      const r = world.chaseLogin(id, input);
      set('bw_session', r.session, 3600);
      const { session: _, ...safe } = r;
      return send(safe);
    }
    case '/api/chase/logout': {
      const r = world.chaseLogout(id, session);
      set('bw_session', '', 0);
      return send(r);
    }
    case '/api/chase/mfa/request': return send(world.chaseMfaRequest(id, session, input));
    case '/api/chase/mfa/verify': return send(world.chaseMfaVerify(id, session, input));
    case '/api/chase/funding/add': return send(world.chaseAddFunding(id, session, input));
    case '/api/chase/pay/prepare': return send(world.chasePayPrepare(id, session, input));
    case '/api/chase/pay/review': return send(world.chasePayReview(id, session, input));
    case '/api/chase/pay/submit': return send(world.chasePaySubmit(id, session, input));
    case '/api/chase/autopay': return send(world.chaseAutoPay(id, session, input));
    case '/api/chase/paperless': return send(world.chasePaperless(id, session, input));
  }
  throw new Fault('Operation not found', 404);
}
