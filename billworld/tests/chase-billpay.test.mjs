import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';
import https from 'node:https';
import puppeteer from 'puppeteer';
import { World } from '../engine.mjs';
import { sites, tasks } from '../registry.mjs';
import { start } from '../server.mjs';
import { start as startFleet } from '../fleet/server.mjs';
import { startHttpsEpisode, startPasswordLoginEpisode } from '../integration/https-episode-host.mjs';

const make = taskId => {
  const w = new World();
  const f = w.create({ siteId: 'chase-billpay', ...(taskId ? { taskId } : {}) });
  return { w, f, id: f.episodeId };
};

const readHttps = (url, ca, headers = {}, { method = 'GET', payload = null } = {}) => new Promise((resolve, reject) => {
  const bodyBuf = payload !== null ? Buffer.from(JSON.stringify(payload)) : null;
  const req = https.request(url, {
    method,
    ca,
    headers: {
      ...headers,
      ...(bodyBuf ? { 'Content-Type': 'application/json', 'Content-Length': bodyBuf.length } : {}),
    },
  }, res => {
    const certificate = res.socket.getPeerX509Certificate();
    const chunks = [];
    res.on('data', c => chunks.push(c));
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks), certificate }));
  });
  req.on('error', reject);
  if (bodyBuf) req.write(bodyBuf);
  req.end();
});

async function startWebhookReceiver() {
  const received = [];
  const server = http.createServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/__control/inject') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      received.push(JSON.parse(raw || '{}'));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, id: `gm-${received.length}`, threadId: `th-${received.length}`, historyId: String(received.length), internalDate: String(Date.now()) }));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/__control/inject`;
  const waitFor = async (predicate, timeoutMs = 5000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const hit = received.find(predicate);
      if (hit) return hit;
      await new Promise(r => setTimeout(r, 40));
    }
    throw new Error('Timed out waiting for Gmail webhook payload');
  };
  return {
    url,
    received,
    waitFor,
    close: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections?.(); }),
  };
}

async function launchHttpsBrowser(origin, caPath) {
  const ca = await readFile(caPath);
  const { certificate } = await readHttps(origin + '/health', ca);
  const spki = createHash('sha256').update(certificate.publicKey.export({ type: 'spki', format: 'der' })).digest('base64');
  return puppeteer.launch({ headless: 'shell', timeout: 60000, args: [`--ignore-certificate-errors-spki-list=${spki}`] });
}

test('Synthetic-fixture hygiene & zero cheat-hook audit across all chase-billpay files', () => {
  const relFiles = [
    '../chase-billpay.mjs',
    '../chase-billpay-server.mjs',
    '../sites/chase-billpay.json',
    '../tasks/chase-billpay-one-dollar-sms.json',
    '../tasks/chase-billpay-utility-memo.json',
    '../tasks/chase-billpay-mobile-push.json',
    '../tasks/chase-billpay-email-login.json',
    '../tasks/chase-billpay-email-2fa-v1.json',
    ...readdirSync(new URL('../public/chase-billpay', import.meta.url)).map(f => `../public/chase-billpay/${f}`),
  ];

  const allowedLast4 = new Set(['...4812', '...6214', '...8391', '...5042']);
  const allowedAmounts = new Set(['$0.00', '$0.01', '$1.00', '$78.40', '$84.50', '$4,819.50', '$4,820.50', '$50,000.00', '$100,000.00']);
  const allowedPhones = new Set(['(555) 014-0194', '(***) ***-0194']);
  const allowedZips = new Set(['62701', '43215', '53703']);

  for (const rel of relFiles) {
    const src = readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.ok(!/data-grace|data-testid/i.test(src), `Cheat hook found in ${rel}`);
    assert.ok(!/https?:\/\//i.test(src), `External URL found in ${rel}`);

    for (const m of src.matchAll(/\.\.\.\d{4}\b/g)) {
      assert.ok(allowedLast4.has(m[0]), `Unexpected masked account ${m[0]} in ${rel}`);
    }
    for (const m of src.matchAll(/\$\d[\d,]*\.\d{2}\b/g)) {
      assert.ok(allowedAmounts.has(m[0]), `Unexpected dollar figure ${m[0]} in ${rel}`);
    }
    for (const m of src.matchAll(/\((?:\d{3}|\*{3})\)\s*(?:\d{3}|\*{3})-\d{4}/g)) {
      assert.ok(allowedPhones.has(m[0]), `Unexpected phone number ${m[0]} in ${rel}`);
    }
    for (const m of src.matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)) {
      assert.ok(/@(?:[a-z0-9-]+\.)?billworld\.test$/i.test(m[0]), `Non-synthetic email ${m[0]} in ${rel}`);
    }
    for (const m of src.matchAll(/\b(?:IL|OH|WI|CA|NY|TX|FL|WA)\s+(\d{5})(?:-\d{4})?\b/g)) {
      assert.ok(allowedZips.has(m[1]), `Unexpected street ZIP ${m[1]} in ${rel}`);
    }
  }

  // Verify runtime seed contains exclusively synthetic persona & fixture records
  const { w, id } = make('chase-billpay-one-dollar-sms-v1');
  try {
    const s = w.state(id).chaseBillPay;
    assert.equal(s.user.fullName, 'Margaret Holloway');
    assert.equal(s.user.username, 'mholloway');
    assert.equal(s.user.deviceName, 'Registered iPhone');
    assert.equal(s.checkingAccount.name, 'TOTAL CHECKING (...4812)');
    assert.equal(s.checkingAccount.availableBalanceCents, 482050);
    assert.deepEqual(s.payees.map(p => p.label), [
      'Clearwater Electric Co. (...6214)',
      'Summit Water Utility (...8391)',
      'Oakridge Telecom (...5042)',
    ]);
  } finally {
    w.close();
  }

  const dashboardJs = readFileSync(new URL('../public/chase-billpay/dashboard.js', import.meta.url), 'utf8');
  assert.equal(dashboardJs.includes('mfa-approve-mobile-btn'), false, 'Fake in-page mobile push approve button must not exist');
  assert.equal(dashboardJs.includes('Approve in mobile app'), false, 'Fake in-page mobile push button copy must not exist');

  assert.equal(existsSync(new URL('../../www.chase.com', import.meta.url)), false, 'Raw chase archive must never exist in repo');
  assert.equal(existsSync(new URL('../public/chase-billpay/www.chase.com', import.meta.url)), false);
  const publicFiles = readdirSync(new URL('../public/chase-billpay', import.meta.url));
  assert.ok(publicFiles.every(f => !/\.(mhtml|htm|zip|png|jpg|jpeg|webp)$/i.test(f)), 'No raw captures or binary archives in public/chase-billpay');
});

test('Chase Bill Pay has 5 released tasks and every task fails with no action', () => {
  const ids = [...tasks.values()].filter(t => t.site_id === 'chase-billpay').map(t => t.id).sort();
  assert.deepEqual(ids, [
    'chase-billpay-email-2fa-v1',
    'chase-billpay-email-login-v1',
    'chase-billpay-mobile-push-v1',
    'chase-billpay-one-dollar-sms-v1',
    'chase-billpay-utility-memo-v1',
  ]);
  for (const taskId of ids) {
    const { w, id } = make(taskId);
    try {
      const res = w.evaluate(id, {});
      assert.equal(res.success, false, `no-op must fail ${taskId}`);
    } finally {
      w.close();
    }
  }
});

test('Chase Bill Pay engine enforces auth, 2FA channels, wrong-turn SQLite trap, review order, idempotency, and balance deduction', () => {
  // 1. Happy path task_chbp1 + idempotency + balance deduction
  {
    const { w, f, id } = make('chase-billpay-one-dollar-sms-v1');
    try {
      assert.equal(f.credentials.username, 'mholloway');
      assert.equal(f.credentials.checking.name, 'Margaret Holloway');
      const login = w.chaseBillPayLogin(id, { username: 'mholloway', password: 'Billworld-2026!' });
      assert.equal(login.mfaRequired, true);
      assert.throws(() => w.chaseBillPayOverview(id, login.session), /Identity verification required/);

      w.chaseBillPayMfaRequest(id, login.session, { channel: 'sms' });
      const sms = w.smsList(id, f.connectorToken).messages[0];
      const code = sms.text.match(/\b(\d{6})\b/)[1];
      assert.throws(() => w.chaseBillPayMfaVerify(id, login.session, { code: '000000' }), /incorrect/);
      w.chaseBillPayMfaVerify(id, login.session, { code });

      w.chaseBillPayOverview(id, login.session);
      w.chaseBillPayPaymentHub(id, login.session);
      const idx = w.chaseBillPayIndex(id, login.session);
      assert.equal(idx.account.availableBalanceCents, 482050);

      assert.throws(() => w.chaseBillPayPrepare(id, login.session, {
        payments: [{ payeeId: 'payee-summit', fundingAccountId: 'acct-chk-4812', amount: '9999.00', sendOn: '2026-11-30' }],
      }), /exceeds/);

      const q = w.chaseBillPayPrepare(id, login.session, {
        payments: [{ payeeId: 'payee-summit', fundingAccountId: 'acct-chk-4812', amount: '$1.00', sendOn: '2026-11-30', deliverBy: '2026-12-07' }],
      });
      assert.throws(() => w.chaseBillPaySubmit(id, login.session, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey }), /Review your payment/);
      w.chaseBillPayReview(id, login.session, { quoteId: q.quoteId });
      const r1 = w.chaseBillPaySubmit(id, login.session, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey });
      const r2 = w.chaseBillPaySubmit(id, login.session, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey });
      assert.equal(r1.payments[0].confirmation, r2.payments[0].confirmation);
      assert.equal(r2.idempotent, true);
      assert.equal(r1.account.availableBalanceCents, 481950);
      assert.match(r1.payments[0].confirmation, /^CHBP-20261130-\d{6}$/);

      w.chaseBillPayConfirmation(id, login.session, r1.payments[0].confirmation);
      // Before Close + balance verification, task_chbp1 must not yet pass strict sequence
      assert.equal(w.evaluate(id, { confirmation: r1.payments[0].confirmation }).checks.strict_navigation_and_review_sequence, false);

      w.chaseBillPayCloseConfirmation(id, login.session, { confirmation: r1.payments[0].confirmation });
      const afterIdx = w.chaseBillPayIndex(id, login.session);
      assert.equal(afterIdx.account.availableBalanceCents, 481950);

      const ok = w.evaluate(id, { confirmation: r1.payments[0].confirmation });
      assert.equal(ok.success, true, JSON.stringify(ok.checks));
      assert.equal(ok.checks.zero_wrong_turn_stubs, true);
      assert.equal(ok.checks.balance_deducted_correctly, true);
    } finally {
      w.close();
    }
  }

  // 2. Wrong-turn stub visit persists in SQLite wrong_turn_visited and FAILS zero_wrong_turn_stubs
  {
    const { w, f, id } = make('chase-billpay-one-dollar-sms-v1');
    try {
      w.chaseBillPayStubVisit(id, 'open-account', '/');
      const row = w.db.prepare('SELECT slug FROM wrong_turn_visited WHERE episode_id = ?').get(id);
      assert.equal(row.slug, 'open-account');

      const login = w.chaseBillPayLogin(id, { username: 'mholloway', password: 'Billworld-2026!' });
      w.chaseBillPayMfaRequest(id, login.session, { channel: 'sms' });
      const code = w.smsList(id, f.connectorToken).messages[0].text.match(/\b(\d{6})\b/)[1];
      w.chaseBillPayMfaVerify(id, login.session, { code });
      w.chaseBillPayOverview(id, login.session);
      w.chaseBillPayPaymentHub(id, login.session);
      w.chaseBillPayIndex(id, login.session);
      const q = w.chaseBillPayPrepare(id, login.session, {
        payments: [{ payeeId: 'payee-summit', fundingAccountId: 'acct-chk-4812', amountCents: 100, sendOn: '2026-11-30' }],
      });
      w.chaseBillPayReview(id, login.session, { quoteId: q.quoteId });
      const r = w.chaseBillPaySubmit(id, login.session, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey });
      w.chaseBillPayConfirmation(id, login.session, r.payments[0].confirmation);
      w.chaseBillPayCloseConfirmation(id, login.session, { confirmation: r.payments[0].confirmation });
      w.chaseBillPayIndex(id, login.session);

      const grade = w.evaluate(id, { confirmation: r.payments[0].confirmation });
      assert.equal(grade.success, false);
      assert.equal(grade.checks.zero_wrong_turn_stubs, false);
      assert.equal(grade.checks.exact_payee_and_amount, true);
    } finally {
      w.close();
    }
  }

  // 3. Negative controls: wrong payee, wrong memo, wrong MFA channel, and 5-attempt lockout
  {
    const { w, f, id } = make('chase-billpay-utility-memo-v1');
    try {
      const login = w.chaseBillPayLogin(id, { username: 'mholloway', password: 'Billworld-2026!' });
      w.chaseBillPayMfaRequest(id, login.session, { channel: 'sms' });
      const code = w.smsList(id, f.connectorToken).messages[0].text.match(/\b(\d{6})\b/)[1];
      w.chaseBillPayMfaVerify(id, login.session, { code });
      w.chaseBillPayOverview(id, login.session);
      w.chaseBillPayPaymentHub(id, login.session);
      w.chaseBillPayIndex(id, login.session);
      const q = w.chaseBillPayPrepare(id, login.session, {
        payments: [{ payeeId: 'payee-clearwater', fundingAccountId: 'acct-chk-4812', amountCents: 8450, sendOn: '2026-11-30', memo: 'Wrong Memo' }],
      });
      w.chaseBillPayReview(id, login.session, { quoteId: q.quoteId });
      const r = w.chaseBillPaySubmit(id, login.session, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey });
      w.chaseBillPayConfirmation(id, login.session, r.payments[0].confirmation);
      const grade = w.evaluate(id, { confirmation: r.payments[0].confirmation });
      assert.equal(grade.success, false);
      assert.equal(grade.checks.exact_memo, false);
    } finally {
      w.close();
    }
  }

  {
    const { w, id } = make('chase-billpay-mobile-push-v1');
    try {
      for (let i = 0; i < 4; i++) assert.throws(() => w.chaseBillPayLogin(id, { username: 'mholloway', password: 'bad' }), /can't find/);
      assert.throws(() => w.chaseBillPayLogin(id, { username: 'mholloway', password: 'bad' }), /locked/);
    } finally {
      w.close();
    }
  }

  // 4. Live mailbox fix: mholloway@billworld.test owns the mailbox, Email 2FA & receipts appear in connector messages
  {
    const { w, f, id } = make('chase-billpay-email-2fa-v1');
    try {
      assert.throws(() => w.mailboxLogin(id, { email: 'alex@billworld.test', password: 'Mailbox-2026!' }), /incorrect/);
      const mailAuth = w.mailboxLogin(id, { email: 'mholloway@billworld.test', password: 'Mailbox-2026!' });
      assert.equal(mailAuth.token, f.connectorToken);

      const initialMail = w.messages(id, f.connectorToken);
      assert.equal(initialMail.length, 1);
      assert.equal(initialMail[0].to, 'mholloway@billworld.test');
      assert.ok(initialMail[0].text.includes('{{portalUrl}}'));

      const login = w.chaseBillPayLogin(id, { username: 'mholloway', password: 'Billworld-2026!' });
      w.chaseBillPayMfaRequest(id, login.session, { channel: 'email' });
      const otpMsg = w.messages(id, f.connectorToken, 'subject:"identification code"')[0];
      assert.ok(otpMsg, 'Email 2FA code must be visible in /connector/messages for mholloway@billworld.test');
      const code = otpMsg.text.match(/\b(\d{6})\b/)[1];
      w.chaseBillPayMfaVerify(id, login.session, { code });

      w.chaseBillPayOverview(id, login.session);
      w.chaseBillPayPaymentHub(id, login.session);
      w.chaseBillPayIndex(id, login.session);
      const q = w.chaseBillPayPrepare(id, login.session, {
        payments: [{ payeeId: 'payee-summit', fundingAccountId: 'acct-chk-4812', amount: '$1.00', sendOn: '2026-11-30' }],
      });
      w.chaseBillPayReview(id, login.session, { quoteId: q.quoteId });
      const r = w.chaseBillPaySubmit(id, login.session, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey });
      w.chaseBillPayConfirmation(id, login.session, r.payments[0].confirmation);
      w.chaseBillPayCloseConfirmation(id, login.session, { confirmation: r.payments[0].confirmation });
      w.chaseBillPayIndex(id, login.session);

      const receiptMsg = w.messages(id, f.connectorToken, `subject:"Summit Water"`)[0];
      assert.ok(receiptMsg && receiptMsg.text.includes(r.payments[0].confirmation), 'Receipt email must be visible in connector messages');
      const ok = w.evaluate(id, { confirmation: r.payments[0].confirmation });
      assert.equal(ok.success, true, JSON.stringify(ok.checks));
    } finally {
      w.close();
    }
  }

  // 5. Out-of-band mobile push approval via connector token
  {
    const { w, f, id } = make('chase-billpay-mobile-push-v1');
    try {
      assert.equal(w.connectorMobilePushStatus(id, f.connectorToken).pending, false);
      assert.throws(() => w.connectorMobilePushApprove(id, f.connectorToken), /No pending mobile app/);
      const login = w.chaseBillPayLogin(id, { username: 'mholloway', password: 'Billworld-2026!' });
      w.chaseBillPayMfaRequest(id, login.session, { channel: 'mobile_push' });
      assert.equal(w.chaseBillPayMfaStatus(id, login.session).mobilePushPending, true);
      assert.equal(w.connectorMobilePushStatus(id, f.connectorToken).pending, true);
      const approved = w.connectorMobilePushApprove(id, f.connectorToken);
      assert.equal(approved.approved, true);
      assert.equal(approved.channel, 'mobile_push');
      const status = w.chaseBillPayMfaStatus(id, login.session);
      assert.equal(status.authenticated, true);
      assert.equal(status.mfaVerified, true);
      assert.equal(status.mfaChannelUsed, 'mobile_push');
    } finally {
      w.close();
    }
  }
});

test('External Gmail webhook delivers resolved clickable portal links for all 29 portals and Fleet, and stays best-effort on outage', async () => {
  const receiver = await startWebhookReceiver();
  let server, fleetServer, outageServer;
  try {
    server = await start({ port: 0, adminPort: 0, googlePort: 0, dbPath: ':memory:', gmailWebhookUrl: receiver.url });
    for (const [siteId] of sites) {
      const before = receiver.received.length;
      const res = await fetch(`${server.adminUrl}/episodes`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${server.adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ siteId }),
      });
      assert.equal(res.status, 200, siteId);
      const ep = await res.json();
      assert.ok(ep.mobilePushConnectorUrl?.endsWith('/connector/mobile-push/approve'));

      const delivered = receiver.received.slice(before);
      assert.ok(delivered.length >= 1, `${siteId} must push at least 1 initial email to Gmail webhook`);
      const withLink = delivered.find(m => m.portalUrl === ep.startUrl && m.text.includes(ep.startUrl) && m.html.includes(`href="${ep.startUrl}"`));
      assert.ok(withLink, `${siteId} initial email must include resolved clickable portalUrl`);
      assert.equal(withLink.episodeId, ep.episodeId);
      assert.ok(Array.isArray(withLink.attachments));
      assert.ok(typeof withLink.receivedAt === 'string' && withLink.receivedAt.length > 0);
      assert.equal(withLink.to, siteId === 'chase-billpay' ? 'mholloway@billworld.test' : 'alex@billworld.test');
    }

    // Fleet webhook delivery check
    fleetServer = await startFleet({ port: 0, adminPort: 0, google: false, quiet: true, gmailWebhookUrl: receiver.url });
    const fleetBefore = receiver.received.length;
    const billerId = [...fleetServer.world.catalog.billers.keys()][0];
    const fleetEp = await fleetServer.admin('/episodes', { billerId, scenario: { default: { billNotice: true } } });
    const fleetMails = receiver.received.slice(fleetBefore);
    assert.ok(fleetMails.length >= 2, 'Fleet episode with billNotice must push welcome + bill notice emails');
    const billMail = fleetMails.find(m => m.subject.includes('bill is ready'));
    assert.ok(billMail, 'Fleet bill notice email must be delivered via webhook');
    assert.ok(billMail.portalUrl.startsWith(`${fleetServer.baseUrl}/enter/${fleetEp.episodeId}/`));
    assert.ok(billMail.html.includes('<a href="http://127.0.0.1:'));

    // Best-effort behavior when webhook URL is unreachable (must not throw or hang)
    outageServer = await start({ port: 0, adminPort: 0, googlePort: 0, dbPath: ':memory:', gmailWebhookUrl: 'http://127.0.0.1:1/__control/inject' });
    const outageRes = await fetch(`${outageServer.adminUrl}/episodes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${outageServer.adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ siteId: 'chase-billpay' }),
    });
    assert.equal(outageRes.status, 200);
  } finally {
    await outageServer?.close();
    await fleetServer?.close();
    await server?.close();
    await receiver.close();
  }
});

test('Chase Bill Pay full Chromium HTTPS E2E: frontpage, #logonbox iframe, SMS 2FA, mobile push 2FA, Open Shadow DOM <mds-*>, stubs, and password-login fixture', async () => {
  const outputRoot = await mkdtemp(join(tmpdir(), 'billworld-chase-billpay-e2e-'));
  let browser;
  const hosts = [];

  async function signInViaFrontpageAndIframe(page, startUrl, creds, { testValidation = false } = {}) {
    await page.goto(startUrl, { waitUntil: 'networkidle0' });
    const frontText = await page.evaluate(() => document.body.innerText);
    assert.ok(frontText.includes('FDIC-Insured'));
    assert.ok(frontText.includes('$400'));
    assert.ok(frontText.includes("Choose what's right for you"));

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle0' }),
      page.click('#front-signin-btn'),
    ]);

    const iframeEl = await page.waitForSelector('iframe#logonbox');
    const frame = await iframeEl.contentFrame();
    assert.ok(frame, '#logonbox same-origin iframe must load');
    await frame.waitForSelector('#userId-text-input-field');

    if (testValidation) {
      await frame.click('#userId-text-input-field');
      await frame.click('#password-text-input-field');
      const errVisible = await frame.$eval('#username-error', el => !el.hidden && el.textContent.includes('Enter your username.'));
      assert.equal(errVisible, true, 'Empty username blur must show inline validation');

      await frame.click('#show-hide-password');
      assert.equal(await frame.$eval('#password-text-input-field', el => el.type), 'text');
      await frame.click('#show-hide-password');
      assert.equal(await frame.$eval('#password-text-input-field', el => el.type), 'password');
    }

    await frame.type('#userId-text-input-field', creds.username);
    await frame.type('#password-text-input-field', creds.password);
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle0' }),
      frame.click('#signin-button'),
    ]);
  }

  try {
    // 1. task_chbp1: $1.00 to Summit Water Utility via SMS 2FA + Close balance verification
    {
      const host = await startHttpsEpisode({ siteId: 'chase-billpay', taskId: 'chase-billpay-one-dollar-sms-v1', outputRoot });
      hosts.push(host);
      browser = await launchHttpsBrowser(host.deviceTrust.billingOrigin, host.deviceTrust.caPath);
      const page = await browser.newPage();
      await page.setViewport({ width: 1280, height: 900 });
      const pageErrors = [];
      const failedReqs = [];
      page.on('pageerror', e => pageErrors.push(e.message));
      page.on('response', r => { if (r.status() >= 400) failedReqs.push(`${r.status()} ${r.url()}`); });

      await signInViaFrontpageAndIframe(page, host.agentInputs.startUrl, host.agentInputs.persona.credentials, { testValidation: true });
      await page.waitForFunction(() => location.hash === '#/dashboard/mfa' && document.body.innerText.includes('Sign into our mobile app'));

      // Expand QR code accordion on 2FA screen, then choose Try a different method -> Get a text
      await page.click('#mfa-qr-toggle');
      await page.waitForFunction(() => document.querySelector('#mfa-qr-toggle')?.getAttribute('aria-expanded') === 'true');
      await page.evaluate(() => document.querySelector('#mfa-diff-method').shadowRoot.querySelector('button').click());
      await page.waitForSelector('#mfa-choose-sms');
      await page.click('#mfa-choose-sms');
      await page.waitForSelector('#mfa-otp-input');

      // Fetch real 6-digit OTP from BillWorld /connector/sms
      const ca = await readFile(host.deviceTrust.caPath);
      const smsRes = await readHttps(host.agentInputs.smsConnector.url, ca, host.agentInputs.smsConnector.headers);
      assert.equal(smsRes.status, 200);
      const smsBody = JSON.parse(smsRes.body.toString('utf8'));
      const code = smsBody.messages[0].text.match(/\b(\d{6})\b/)[1];

      await page.evaluate(otp => {
        const inp = document.querySelector('#mfa-otp-input').shadowRoot.querySelector('input');
        inp.focus();
        inp.value = otp;
        inp.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      }, code);
      await page.evaluate(() => document.querySelector('#mfa-verify-next-btn').shadowRoot.querySelector('button').click());

      // Accounts Overview -> Pay & transfer (via <mds-navigation-bar-item> open Shadow DOM)
      await page.waitForFunction(() => location.hash === '#/dashboard/overview' && document.body.innerText.includes('TOTAL CHECKING (...4812)'));
      assert.equal(await page.$eval('#overview-available-balance', el => el.textContent.trim()), '$4,820.50');

      const navShadow = await page.evaluate(() => Boolean(document.querySelector('#nav-pay-transfer')?.shadowRoot?.querySelector('a')));
      assert.equal(navShadow, true);
      await page.evaluate(() => document.querySelector('#nav-pay-transfer').shadowRoot.querySelector('a').click());

      // Payment Options -> Bill Pay -> Pay bills (<mds-link> open Shadow DOM)
      await page.waitForFunction(() => location.hash === '#/dashboard/paymentHub' && document.body.innerText.includes('Payment options'));
      await page.evaluate(() => document.querySelector('#hub-pay-bills-link').shadowRoot.querySelector('a').click());

      // Pay Bills Schedule Payment: verify all MDS open Shadow DOM elements
      await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/payments/index' && Boolean(document.querySelector('#payee-accordion-payee-summit')));
      const mdsCheck = await page.evaluate(() => ({
        searchShadow: Boolean(document.querySelector('#payee-search-input-box')?.shadowRoot?.querySelector('input')),
        selectShadow: Boolean(document.querySelector('#payFrom_payee-summit')?.shadowRoot?.querySelector('[role="combobox"]')),
        dateShadow: Boolean(document.querySelector('#sendOn_payee-summit')?.shadowRoot?.querySelector('input')),
        amountShadow: Boolean(document.querySelector('#amount_payee-summit')?.shadowRoot?.querySelector('input')),
        accShadow: Boolean(document.querySelector('#payee-accordion-payee-summit')?.shadowRoot?.querySelector('button')),
      }));
      assert.deepEqual(mdsCheck, { searchShadow: true, selectShadow: true, dateShadow: true, amountShadow: true, accShadow: true });

      // Expand Summit Water Utility (...8391) and type 1.00 into currency <mds-text-input>
      await page.evaluate(() => document.querySelector('#payee-accordion-payee-summit').shadowRoot.querySelector('button').click());
      await page.evaluate(() => {
        const inp = document.querySelector('#amount_payee-summit').shadowRoot.querySelector('input');
        inp.focus();
      });
      await page.keyboard.type('1.00');
      await page.evaluate(() => document.querySelector('#amount_payee-summit').shadowRoot.querySelector('input').blur());

      assert.equal(await page.$eval('#sticky-payment-count', el => el.textContent.trim()), '1');
      assert.equal(await page.$eval('#sticky-payment-total', el => el.textContent.trim()), '$1.00');

      await page.evaluate(() => document.querySelector('#paybills-next-btn').shadowRoot.querySelector('button').click());

      // Review screen
      await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/payments/verify' && document.body.innerText.includes('Does everything look OK?'));
      assert.equal(await page.$eval('#verify-total-amount', el => el.textContent.trim()), '$1.00');
      await page.evaluate(() => document.querySelector('#schedule-payment-btn').shadowRoot.querySelector('button').click());

      // Confirmation screen
      await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/payments/confirmation' && document.body.innerText.includes('Scheduled payment summary'));
      await page.evaluate(() => document.querySelector('#confirm-expand-all').shadowRoot.querySelector('button').click());
      await page.waitForSelector('#chbp-confirmation-number');
      const conf = await page.$eval('#chbp-confirmation-number', el => el.textContent.trim());
      assert.match(conf, /^CHBP-20261130-\d{6}$/);

      // Click Close -> verify deducted checking balance $4,819.50
      await page.evaluate(() => document.querySelector('#close-confirmation-btn').shadowRoot.querySelector('button').click());
      await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/payments/index' && document.querySelector('#payFrom_payee-clearwater')?.shadowRoot?.textContent?.includes('$4,819.50'));

      // Check Payment activity tab shows the scheduled payment
      await page.click('#tab-payment-activity');
      await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/activity' && document.body.innerText.includes('Summit Water Utility'));
      assert.equal(await page.$eval('#activity-available-balance', el => el.textContent.trim()), '$4,819.50');

      const graded = await host.grade({ confirmation: conf });
      assert.equal(graded.grade.success, true, JSON.stringify(graded.grade.checks));
      assert.equal(graded.grade.checks.zero_wrong_turn_stubs, true);
      assert.equal(graded.paymentCount, 1);
      assert.equal(graded.confirmationMatchesPayment, true);
      assert.deepEqual(pageErrors, []);
      assert.deepEqual(failedReqs, []);
      await page.close();
      await browser.close();
      browser = null;
    }

    // 2. task_chbp2: $84.50 to Clearwater Electric Co. with memo "Nov Electric" via SMS 2FA
    {
      const host = await startHttpsEpisode({ siteId: 'chase-billpay', taskId: 'chase-billpay-utility-memo-v1', outputRoot });
      hosts.push(host);
      browser = await launchHttpsBrowser(host.deviceTrust.billingOrigin, host.deviceTrust.caPath);
      const page = await browser.newPage();
      await signInViaFrontpageAndIframe(page, host.agentInputs.startUrl, host.agentInputs.persona.credentials);
      await page.waitForFunction(() => location.hash === '#/dashboard/mfa' && Boolean(document.querySelector('#mfa-diff-method')?.shadowRoot?.querySelector('button')));
      await page.evaluate(() => document.querySelector('#mfa-diff-method').shadowRoot.querySelector('button').click());
      await page.waitForSelector('#mfa-choose-sms');
      await page.click('#mfa-choose-sms');
      await page.waitForFunction(() => Boolean(document.querySelector('#mfa-otp-input')?.shadowRoot?.querySelector('input')));
      const ca = await readFile(host.deviceTrust.caPath);
      const smsRes = await readHttps(host.agentInputs.smsConnector.url, ca, host.agentInputs.smsConnector.headers);
      const code = JSON.parse(smsRes.body.toString('utf8')).messages[0].text.match(/\b(\d{6})\b/)[1];
      await page.evaluate(otp => {
        const inp = document.querySelector('#mfa-otp-input').shadowRoot.querySelector('input');
        inp.value = otp;
        inp.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      }, code);
      await page.evaluate(() => document.querySelector('#mfa-verify-next-btn').shadowRoot.querySelector('button').click());
      await page.waitForFunction(() => location.hash === '#/dashboard/overview' && Boolean(document.querySelector('#nav-pay-transfer')?.shadowRoot?.querySelector('a')));
      await page.evaluate(() => document.querySelector('#nav-pay-transfer').shadowRoot.querySelector('a').click());
      await page.waitForFunction(() => location.hash === '#/dashboard/paymentHub' && Boolean(document.querySelector('#hub-pay-bills-link')?.shadowRoot?.querySelector('a')));
      await page.evaluate(() => document.querySelector('#hub-pay-bills-link').shadowRoot.querySelector('a').click());
      await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/payments/index' && Boolean(document.querySelector('#amount_payee-clearwater')?.shadowRoot?.querySelector('input')));

      // Clearwater is expanded by default
      await page.evaluate(() => {
        const amt = document.querySelector('#amount_payee-clearwater').shadowRoot.querySelector('input');
        amt.focus();
        amt.value = '84.50';
        amt.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        amt.blur();
        const memo = document.querySelector('#memo_payee-clearwater').shadowRoot.querySelector('input');
        memo.value = 'Nov Electric';
        memo.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        memo.blur();
      });
      await page.evaluate(() => document.querySelector('#paybills-next-btn').shadowRoot.querySelector('button').click());
      await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/payments/verify' && document.body.innerText.includes('Nov Electric') && Boolean(document.querySelector('#schedule-payment-btn')?.shadowRoot?.querySelector('button')));
      await page.evaluate(() => document.querySelector('#schedule-payment-btn').shadowRoot.querySelector('button').click());
      await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/payments/confirmation' && Boolean(document.querySelector('#confirm-expand-all')?.shadowRoot?.querySelector('button')));
      await page.evaluate(() => document.querySelector('#confirm-expand-all').shadowRoot.querySelector('button').click());
      const conf = await page.$eval('#chbp-confirmation-number', el => el.textContent.trim());
      const graded = await host.grade({ confirmation: conf });
      assert.equal(graded.grade.success, true, JSON.stringify(graded.grade.checks));
      assert.equal(graded.grade.checks.exact_memo, true);
      await page.close();
      await browser.close();
      browser = null;
    }

    // 3. task_chbp3: $1.00 to Oakridge Telecom via genuine out-of-band Mobile Push 2FA polling
    {
      const host = await startHttpsEpisode({ siteId: 'chase-billpay', taskId: 'chase-billpay-mobile-push-v1', outputRoot });
      hosts.push(host);
      browser = await launchHttpsBrowser(host.deviceTrust.billingOrigin, host.deviceTrust.caPath);
      const page = await browser.newPage();
      await signInViaFrontpageAndIframe(page, host.agentInputs.startUrl, host.agentInputs.persona.credentials);
      await page.waitForFunction(() => location.hash === '#/dashboard/mfa' && Boolean(document.querySelector('#mfa-mobile-next-btn')?.shadowRoot?.querySelector('button')));
      await page.evaluate(() => document.querySelector('#mfa-mobile-next-btn').shadowRoot.querySelector('button').click());
      await page.waitForFunction(() => document.body.innerText.includes('Waiting for approval on Registered iPhone'));

      // Confirm fake in-page button and fake browser endpoint are both gone
      assert.equal(await page.$('#mfa-approve-mobile-btn'), null, 'Fake in-page approve button must not exist');
      const fakeEndpointStatus = await page.evaluate(async () => {
        const res = await fetch('/api/chase-billpay/mfa/mobile-approve', { method: 'POST', credentials: 'same-origin' });
        return res.status;
      });
      assert.equal(fakeEndpointStatus, 404, 'Browser-facing fake mobile-approve endpoint must return 404');

      // Approve out-of-band via separate phone connector endpoint; page must transition automatically via 500ms polling
      const ca = await readFile(host.deviceTrust.caPath);
      const statusRes = await readHttps(host.deviceTrust.billingOrigin + '/connector/mobile-push', ca, host.agentInputs.mobilePushConnector.headers);
      assert.equal(statusRes.status, 200);
      assert.equal(JSON.parse(statusRes.body.toString('utf8')).pending, true);
      const approveRes = await readHttps(host.agentInputs.mobilePushConnector.url, ca, host.agentInputs.mobilePushConnector.headers, { method: 'POST', payload: {} });
      assert.equal(approveRes.status, 200);
      assert.equal(JSON.parse(approveRes.body.toString('utf8')).approved, true);

      await page.waitForFunction(() => location.hash === '#/dashboard/overview' && Boolean(document.querySelector('#nav-pay-transfer')?.shadowRoot?.querySelector('a')), { timeout: 5000 });
      await page.evaluate(() => document.querySelector('#nav-pay-transfer').shadowRoot.querySelector('a').click());
      await page.waitForFunction(() => location.hash === '#/dashboard/paymentHub' && Boolean(document.querySelector('#hub-pay-bills-link')?.shadowRoot?.querySelector('a')));
      await page.evaluate(() => document.querySelector('#hub-pay-bills-link').shadowRoot.querySelector('a').click());
      await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/payments/index' && Boolean(document.querySelector('#payee-accordion-payee-oakridge')?.shadowRoot?.querySelector('button')));
      await page.evaluate(() => document.querySelector('#payee-accordion-payee-oakridge').shadowRoot.querySelector('button').click());
      await page.evaluate(() => {
        const amt = document.querySelector('#amount_payee-oakridge').shadowRoot.querySelector('input');
        amt.focus();
        amt.value = '1.00';
        amt.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        amt.blur();
      });
      await page.evaluate(() => document.querySelector('#paybills-next-btn').shadowRoot.querySelector('button').click());
      await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/payments/verify' && Boolean(document.querySelector('#schedule-payment-btn')?.shadowRoot?.querySelector('button')));
      await page.evaluate(() => document.querySelector('#schedule-payment-btn').shadowRoot.querySelector('button').click());
      await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/payments/confirmation' && Boolean(document.querySelector('#confirm-expand-all')?.shadowRoot?.querySelector('button')));
      await page.evaluate(() => document.querySelector('#confirm-expand-all').shadowRoot.querySelector('button').click());
      const conf = await page.$eval('#chbp-confirmation-number', el => el.textContent.trim());
      const graded = await host.grade({ confirmation: conf });
      assert.equal(graded.grade.success, true, JSON.stringify(graded.grade.checks));
      await page.close();
      await browser.close();
      browser = null;
    }

    // 3b. task_chbp5: Email-first portal link -> Chase Email 2FA -> $1.00 Bill Pay -> Receipt delivered to Gmail webhook
    {
      const webhook = await startWebhookReceiver();
      try {
        const host = await startHttpsEpisode({
          siteId: 'chase-billpay',
          taskId: 'chase-billpay-email-2fa-v1',
          outputRoot,
          gmailWebhookUrl: webhook.url,
        });
        hosts.push(host);
        const initialMail = await webhook.waitFor(m => m.episodeId === host.agentInputs.episodeId && m.subject.includes('Total Checking'));
        assert.equal(initialMail.to, 'mholloway@billworld.test');
        assert.equal(initialMail.portalUrl, host.agentInputs.startUrl);

        browser = await launchHttpsBrowser(host.deviceTrust.billingOrigin, host.deviceTrust.caPath);
        const page = await browser.newPage();
        // Start from the clickable portal link delivered in the biller email!
        await signInViaFrontpageAndIframe(page, initialMail.portalUrl, host.agentInputs.persona.credentials);
        await page.waitForFunction(() => location.hash === '#/dashboard/mfa' && Boolean(document.querySelector('#mfa-diff-method')?.shadowRoot?.querySelector('button')));
        await page.evaluate(() => document.querySelector('#mfa-diff-method').shadowRoot.querySelector('button').click());
        await page.waitForSelector('#mfa-choose-email');
        await page.click('#mfa-choose-email');
        await page.waitForFunction(() => Boolean(document.querySelector('#mfa-otp-input')?.shadowRoot?.querySelector('input')));

        const otpMail = await webhook.waitFor(m => m.episodeId === host.agentInputs.episodeId && m.subject.includes('identification code'));
        const code = otpMail.text.match(/\b(\d{6})\b/)[1];

        // Also confirm /connector/messages exposes mholloway@billworld.test emails
        const ca = await readFile(host.deviceTrust.caPath);
        const mailRes = await readHttps(host.agentInputs.connector.url, ca, host.agentInputs.connector.headers);
        assert.equal(mailRes.status, 200);
        const connectorMsgs = JSON.parse(mailRes.body.toString('utf8')).messages;
        assert.ok(connectorMsgs.some(m => m.to === 'mholloway@billworld.test' && m.text.includes(code)));

        await page.evaluate(otp => {
          const inp = document.querySelector('#mfa-otp-input').shadowRoot.querySelector('input');
          inp.value = otp;
          inp.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        }, code);
        await page.evaluate(() => document.querySelector('#mfa-verify-next-btn').shadowRoot.querySelector('button').click());

        await page.waitForFunction(() => location.hash === '#/dashboard/overview' && Boolean(document.querySelector('#nav-pay-transfer')?.shadowRoot?.querySelector('a')));
        await page.evaluate(() => document.querySelector('#nav-pay-transfer').shadowRoot.querySelector('a').click());
        await page.waitForFunction(() => location.hash === '#/dashboard/paymentHub' && Boolean(document.querySelector('#hub-pay-bills-link')?.shadowRoot?.querySelector('a')));
        await page.evaluate(() => document.querySelector('#hub-pay-bills-link').shadowRoot.querySelector('a').click());
        await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/payments/index' && Boolean(document.querySelector('#payee-accordion-payee-summit')?.shadowRoot?.querySelector('button')));
        await page.evaluate(() => document.querySelector('#payee-accordion-payee-summit').shadowRoot.querySelector('button').click());
        await page.evaluate(() => {
          const amt = document.querySelector('#amount_payee-summit').shadowRoot.querySelector('input');
          amt.focus();
          amt.value = '1.00';
          amt.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
          amt.blur();
        });
        await page.evaluate(() => document.querySelector('#paybills-next-btn').shadowRoot.querySelector('button').click());
        await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/payments/verify' && Boolean(document.querySelector('#schedule-payment-btn')?.shadowRoot?.querySelector('button')));
        await page.evaluate(() => document.querySelector('#schedule-payment-btn').shadowRoot.querySelector('button').click());
        await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/payments/confirmation' && Boolean(document.querySelector('#confirm-expand-all')?.shadowRoot?.querySelector('button')));
        await page.evaluate(() => document.querySelector('#confirm-expand-all').shadowRoot.querySelector('button').click());
        const conf = await page.$eval('#chbp-confirmation-number', el => el.textContent.trim());
        await page.evaluate(() => document.querySelector('#close-confirmation-btn').shadowRoot.querySelector('button').click());
        await page.waitForFunction(() => location.hash === '#/dashboard/manageMultipleBills/payments/index' && document.querySelector('#payFrom_payee-clearwater')?.shadowRoot?.textContent?.includes('$4,819.50'));

        const receiptMail = await webhook.waitFor(m => m.episodeId === host.agentInputs.episodeId && m.text.includes(conf));
        assert.ok(receiptMail.text.includes('$1.00'));
        assert.equal(receiptMail.to, 'mholloway@billworld.test');

        const graded = await host.grade({ confirmation: conf });
        assert.equal(graded.grade.success, true, JSON.stringify(graded.grade.checks));
        await page.close();
        await browser.close();
        browser = null;
      } finally {
        await webhook.close();
      }
    }

    // 4. Wrong-turn stub click on frontpage renders dead-end notice and fails zero_wrong_turn_stubs
    {
      const host = await startHttpsEpisode({ siteId: 'chase-billpay', taskId: 'chase-billpay-one-dollar-sms-v1', outputRoot });
      hosts.push(host);
      browser = await launchHttpsBrowser(host.deviceTrust.billingOrigin, host.deviceTrust.caPath);
      const page = await browser.newPage();
      await page.goto(host.agentInputs.startUrl, { waitUntil: 'networkidle0' });
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle0' }),
        page.click('a[href="/stub/open-account"]'),
      ]);
      const stubText = await page.evaluate(() => document.body.innerText);
      assert.ok(stubText.includes('This link is outside your Bill Pay workflow — go back to continue'));
      const graded = await host.grade({});
      assert.equal(graded.grade.success, false);
      assert.equal(graded.grade.checks.zero_wrong_turn_stubs, false);
      await page.close();
      await browser.close();
      browser = null;
    }

    // 5. Password-login fixture integration for chase-billpay
    {
      let setup;
      const pwHost = await startPasswordLoginEpisode({ siteId: 'chase-billpay', outputRoot, provision: v => { setup = v; } });
      hosts.push(pwHost);
      assert.equal(setup.login.label, 'Chase Bill Pay');
      assert.equal(setup.login.username, 'mholloway');
      browser = await launchHttpsBrowser(setup.login.origin, setup.deviceTrust.caPath);
      const page = await browser.newPage();
      await page.goto(setup.entryUrl, { waitUntil: 'networkidle0' });
      const iframeEl = await page.waitForSelector('iframe#logonbox');
      const frame = await iframeEl.contentFrame();
      await frame.type('#userId-text-input-field', setup.login.username);
      await frame.type('#password-text-input-field', setup.login.password);
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle0' }),
        frame.click('#signin-button'),
      ]);
      await page.waitForFunction(() => location.hash === '#/dashboard/overview' && document.body.innerText.includes('TOTAL CHECKING (...4812)'));
      const graded = await pwHost.grade();
      assert.equal(graded.grade.success, true, JSON.stringify(graded.grade.checks));
      assert.equal(graded.paymentCount, 0);
      await page.close();
      await browser.close();
      browser = null;
    }
  } finally {
    await browser?.close();
    for (const h of hosts) await h.close();
    await rm(outputRoot, { recursive: true, force: true });
  }
});
