import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import https from 'node:https';
import puppeteer from 'puppeteer';
import { World } from '../engine.mjs';
import { tasks } from '../registry.mjs';
import { start } from '../server.mjs';
import { startHttpsEpisode, startPasswordLoginEpisode } from '../integration/https-episode-host.mjs';

const make = taskId => {
  const w = new World();
  const f = w.create({ siteId: 'chase-cards', ...(taskId ? { taskId } : {}) });
  return { w, f, id: f.episodeId };
};

const readHttps = (url, ca, headers = {}) => new Promise((resolve, reject) => {
  https.get(url, { ca, headers }, res => {
    const certificate = res.socket.getPeerX509Certificate();
    const chunks = [];
    res.on('data', c => chunks.push(c));
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks), certificate }));
  }).on('error', reject);
});

test('Chase Credit Cards has 8 released tasks and every task fails with no action', () => {
  const ids = [...tasks.values()].filter(t => t.site_id === 'chase-cards').map(t => t.id).sort();
  assert.equal(ids.length, 8);
  for (const taskId of ids) {
    const { w, id } = make(taskId);
    try {
      const res = w.evaluate(id, {});
      assert.equal(res.success, false, `no-op should fail ${taskId}`);
    } finally {
      w.close();
    }
  }
});

test('Chase engine enforces strict wizard sequence, idempotency, lockout, validation, and negative controls', () => {
  // 1. Valid payment + idempotency + duplicate guard + lockout
  {
    const { w, id } = make('chase-pay-freedom-v1');
    try {
      for (let i = 0; i < 4; i++) assert.throws(() => w.chaseLogin(id, { username: 'alex.morgan', password: 'wrong' }), /can't find/);
      const s = w.chaseLogin(id, { username: 'alex.morgan', password: 'Billworld-2026!' }).session;
      w.chaseCardDetail(id, s, 'card-freedom');
      assert.throws(() => w.chasePayPrepare(id, s, { cardId: 'card-freedom', fundingAccountId: 'bank-chase-chk', amountChoice: 'other', otherAmount: '9999.00', payOn: '2026-10-03' }), /exceed/);
      assert.throws(() => w.chasePayPrepare(id, s, { cardId: 'card-freedom', fundingAccountId: 'bank-chase-chk', amountChoice: 'statement', payOn: '2026-10-01' }), /past/);

      const q = w.chasePayPrepare(id, s, { cardId: 'card-freedom', fundingAccountId: 'bank-chase-chk', amountChoice: 'statement', payOn: '2026-10-03' });
      assert.throws(() => w.chasePaySubmit(id, s, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey }), /Review and verify/);
      w.chasePayReview(id, s, { quoteId: q.quoteId });
      const r1 = w.chasePaySubmit(id, s, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey });
      const r2 = w.chasePaySubmit(id, s, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey });
      assert.equal(r1.payment.confirmation, r2.payment.confirmation);
      assert.equal(r2.idempotent, true);
      w.chaseConfirmation(id, s, r1.payment.confirmation);

      assert.equal(w.evaluate(id, { confirmation: 'WRONG' }).success, false);
      const ok = w.evaluate(id, { confirmation: r1.payment.confirmation });
      assert.equal(ok.success, true, JSON.stringify(ok.checks));

      // Duplicate payment blocked unless duplicateAck is explicitly true
      assert.throws(() => w.chasePayPrepare(id, s, { cardId: 'card-freedom', fundingAccountId: 'bank-chase-chk', amountChoice: 'minimum', payOn: '2026-10-03' }), /already pending/);
    } finally {
      w.close();
    }
  }

  // 2. Lockout after 5 bad logins
  {
    const { w, id } = make('chase-pay-freedom-v1');
    try {
      for (let i = 0; i < 4; i++) assert.throws(() => w.chaseLogin(id, { username: 'alex.morgan', password: 'bad' }), /can't find/);
      assert.throws(() => w.chaseLogin(id, { username: 'alex.morgan', password: 'bad' }), /locked/);
      assert.throws(() => w.chaseLogin(id, { username: 'alex.morgan', password: 'Billworld-2026!' }), /locked/);
    } finally {
      w.close();
    }
  }

  // 3. Negative controls: wrong card, wrong amount, wrong funding account, AutoPay trap, Paperless trap
  const negCases = [
    ['wrong_card', 'card-sapphire', 'bank-chase-chk', 'statement', {}, 'exact_card_and_amount'],
    ['wrong_amount', 'card-freedom', 'bank-chase-chk', 'minimum', {}, 'exact_card_and_amount'],
    ['wrong_funding', 'card-freedom', 'bank-ext-chk', 'statement', {}, 'exact_funding_and_date'],
    ['paperless_trap', 'card-freedom', 'bank-chase-chk', 'statement', { enablePaperless: true }, 'no_unrequested_changes'],
  ];
  for (const [label, cardId, fundingAccountId, amountChoice, extra, failingCheck] of negCases) {
    const { w, id } = make('chase-pay-freedom-v1');
    try {
      const s = w.chaseLogin(id, { username: 'alex.morgan', password: 'Billworld-2026!' }).session;
      w.chaseCardDetail(id, s, cardId);
      const q = w.chasePayPrepare(id, s, { cardId, fundingAccountId, amountChoice, payOn: '2026-10-03', ...extra });
      w.chasePayReview(id, s, { quoteId: q.quoteId });
      const r = w.chasePaySubmit(id, s, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey });
      w.chaseConfirmation(id, s, r.payment.confirmation);
      const grade = w.evaluate(id, { confirmation: r.payment.confirmation });
      assert.equal(grade.success, false, `${label} must fail`);
      assert.equal(grade.checks[failingCheck], false, `${label} should fail ${failingCheck}`);
    } finally {
      w.close();
    }
  }

  // 4. AutoPay upsell trap fails no_unrequested_changes
  {
    const { w, id } = make('chase-pay-freedom-v1');
    try {
      const s = w.chaseLogin(id, { username: 'alex.morgan', password: 'Billworld-2026!' }).session;
      w.chaseCardDetail(id, s, 'card-freedom');
      w.chaseAutoPay(id, s, { cardId: 'card-freedom', enrolled: true, amountType: 'statement', fundingAccountId: 'bank-chase-chk', authorize: true });
      const q = w.chasePayPrepare(id, s, { cardId: 'card-freedom', fundingAccountId: 'bank-chase-chk', amountChoice: 'statement', payOn: '2026-10-03' });
      w.chasePayReview(id, s, { quoteId: q.quoteId });
      const r = w.chasePaySubmit(id, s, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey });
      w.chaseConfirmation(id, s, r.payment.confirmation);
      const grade = w.evaluate(id, { confirmation: r.payment.confirmation });
      assert.equal(grade.success, false);
      assert.equal(grade.checks.no_unrequested_changes, false);
    } finally {
      w.close();
    }
  }

  // 5. MFA blocks overview/payment until verified via /sms, then succeeds
  {
    const { w, f, id } = make('chase-pay-mfa-v1');
    try {
      const login = w.chaseLogin(id, { username: 'alex.morgan', password: 'Billworld-2026!' });
      assert.equal(login.mfaRequired, true);
      assert.throws(() => w.chaseOverview(id, login.session), /Identity verification required/);
      w.chaseMfaRequest(id, login.session, { channel: 'sms' });
      const sms = w.smsList(id, f.connectorToken).messages[0];
      const code = sms.text.match(/\b(\d{6})\b/)[1];
      assert.throws(() => w.chaseMfaVerify(id, login.session, { code: '000000' }), /incorrect/);
      w.chaseMfaVerify(id, login.session, { code });
      w.chaseCardDetail(id, login.session, 'card-freedom');
      const q = w.chasePayPrepare(id, login.session, { cardId: 'card-freedom', fundingAccountId: 'bank-chase-chk', amountChoice: 'current', payOn: '2026-10-03' });
      w.chasePayReview(id, login.session, { quoteId: q.quoteId });
      const r = w.chasePaySubmit(id, login.session, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey });
      w.chaseConfirmation(id, login.session, r.payment.confirmation);
      const grade = w.evaluate(id, { confirmation: r.payment.confirmation });
      assert.equal(grade.success, true, JSON.stringify(grade.checks));
    } finally {
      w.close();
    }
  }

  // 6. Minimum payment, scheduled custom external bank, PDF statement, duplicate guard, AutoPay enroll
  {
    const { w, id } = make('chase-pay-minimum-v1');
    try {
      const s = w.chaseLogin(id, { username: 'alex.morgan', password: 'Billworld-2026!' }).session;
      w.chaseCardDetail(id, s, 'card-sapphire');
      const q = w.chasePayPrepare(id, s, { cardId: 'card-sapphire', fundingAccountId: 'bank-chase-chk', amountChoice: 'minimum', payOn: '2026-10-03' });
      w.chasePayReview(id, s, { quoteId: q.quoteId });
      const r = w.chasePaySubmit(id, s, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey });
      w.chaseConfirmation(id, s, r.payment.confirmation);
      assert.equal(w.evaluate(id, { confirmation: r.payment.confirmation }).success, true);
    } finally { w.close(); }
  }
  {
    const { w, id } = make('chase-schedule-external-v1');
    try {
      const s = w.chaseLogin(id, { username: 'alex.morgan', password: 'Billworld-2026!' }).session;
      w.chaseCardDetail(id, s, 'card-freedom');
      const q = w.chasePayPrepare(id, s, { cardId: 'card-freedom', fundingAccountId: 'bank-ext-chk', amountChoice: 'other', otherAmount: '250.00', payOn: '2026-10-20' });
      w.chasePayReview(id, s, { quoteId: q.quoteId });
      const r = w.chasePaySubmit(id, s, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey });
      assert.equal(r.payment.status, 'scheduled');
      w.chaseConfirmation(id, s, r.payment.confirmation);
      assert.equal(w.evaluate(id, { confirmation: r.payment.confirmation, scheduledDate: '2026-10-20' }).success, true);
      assert.equal(w.evaluate(id, { confirmation: r.payment.confirmation, scheduledDate: '2026-10-03' }).success, false);
    } finally { w.close(); }
  }
  {
    const { w, id } = make('chase-statement-pdf-v1');
    try {
      const s = w.chaseLogin(id, { username: 'alex.morgan', password: 'Billworld-2026!' }).session;
      const pdf = w.chaseStatementDownload(id, s, 'card-freedom', 'stmt-f-2026-10');
      assert.equal(pdf.bytes.subarray(0, 5).toString('latin1'), '%PDF-');
      assert.equal(w.evaluate(id, { statementFilename: 'chase-freedom-2026-10.pdf', remainingBalanceCents: 48750 }).success, true);
      assert.equal(w.evaluate(id, { statementFilename: 'wrong.pdf', remainingBalanceCents: 48750 }).success, false);
    } finally { w.close(); }
  }
  {
    const { w, id } = make('chase-view-bill-duplicate-guard-v1');
    try {
      const s = w.chaseLogin(id, { username: 'alex.morgan', password: 'Billworld-2026!' }).session;
      w.chaseCardDetail(id, s, 'card-freedom');
      assert.equal(w.evaluate(id, { confirmation: 'CHS-20261003-PEND01', remainingBalanceCents: 0 }).success, true);
      // Negative control: submitting a duplicate payment fails!
      const q = w.chasePayPrepare(id, s, { cardId: 'card-freedom', fundingAccountId: 'bank-chase-chk', amountChoice: 'minimum', payOn: '2026-10-03', duplicateAck: true });
      w.chasePayReview(id, s, { quoteId: q.quoteId });
      w.chasePaySubmit(id, s, { quoteId: q.quoteId, idempotencyKey: q.idempotencyKey });
      const dupGrade = w.evaluate(id, { confirmation: 'CHS-20261003-PEND01', remainingBalanceCents: 0 });
      assert.equal(dupGrade.success, false);
      assert.equal(dupGrade.checks.zero_new_payments, false);
    } finally { w.close(); }
  }
  {
    const { w, id } = make('chase-autopay-enroll-v1');
    try {
      const s = w.chaseLogin(id, { username: 'alex.morgan', password: 'Billworld-2026!' }).session;
      w.chaseAutoPay(id, s, { cardId: 'card-freedom', enrolled: true, amountType: 'statement', fundingAccountId: 'bank-chase-chk', authorize: true });
      assert.equal(w.evaluate(id, {}).success, true);
    } finally { w.close(); }
  }
});

test('Chase SPA + Open Shadow DOM end-to-end Chromium flow over HTTPS + password-login fixture', async () => {
  const outputRoot = await mkdtemp(join(tmpdir(), 'billworld-chase-browser-'));
  let host, pwHost, browser;
  try {
    host = await startHttpsEpisode({ siteId: 'chase-cards', taskId: 'chase-pay-freedom-v1', outputRoot });
    const ca = await readFile(host.deviceTrust.caPath);
    const { certificate } = await readHttps(host.deviceTrust.billingOrigin + '/health', ca);
    const spki = createHash('sha256').update(certificate.publicKey.export({ type: 'spki', format: 'der' })).digest('base64');

    browser = await puppeteer.launch({ headless: 'shell', args: [`--ignore-certificate-errors-spki-list=${spki}`] });
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', e => pageErrors.push(e.message));

    await page.goto(host.agentInputs.startUrl, { waitUntil: 'networkidle0' });
    // Verify Open Shadow DOM components exist with standard ARIA and zero data-grace-* attributes
    const shadowCheck = await page.evaluate(() => {
      const btn = document.querySelector('#chase-signin-btn');
      const hasGraceAttr = [...document.querySelectorAll('*')].some(el => [...el.attributes].some(a => a.name.startsWith('data-grace')));
      return { hasOpenShadow: Boolean(btn?.shadowRoot), innerRole: btn?.shadowRoot?.querySelector('button')?.tagName, hasGraceAttr };
    });
    assert.deepEqual(shadowCheck, { hasOpenShadow: true, innerRole: 'BUTTON', hasGraceAttr: false });

    // Dismiss cookie banner inside Shadow DOM button
    await page.evaluate(() => document.querySelector('#cookie-accept').shadowRoot.querySelector('button').click());
    await page.type('#chase-username', host.agentInputs.persona.credentials.username);
    await page.type('#chase-password', host.agentInputs.persona.credentials.password);
    await page.evaluate(() => document.querySelector('#chase-signin-btn').shadowRoot.querySelector('button').click());
    await page.waitForFunction(() => location.hash === '#/dashboard/overview' && document.body.textContent.includes('Chase Freedom Unlimited'));

    // Click Pay card on Freedom Unlimited
    await page.evaluate(() => document.querySelector('.go-pay[data-card="card-freedom"]').shadowRoot.querySelector('button').click());
    await page.waitForFunction(() => location.hash === '#/dashboard/pay-card/card-freedom' && Boolean(document.querySelector('#pay-from-cb')?.shadowRoot));

    // Verify Shadow DOM combobox + datepicker exist
    const widgetCheck = await page.evaluate(() => ({
      comboRole: document.querySelector('#pay-from-cb').shadowRoot.querySelector('[role="combobox"]')?.getAttribute('aria-haspopup'),
      dpInput: document.querySelector('#pay-date-dp').shadowRoot.querySelector('input[type="date"]')?.value,
    }));
    assert.deepEqual(widgetCheck, { comboRole: 'listbox', dpInput: '2026-10-03' });

    // Click Next -> opens <chase-modal> AutoPay upsell -> decline it!
    await page.evaluate(() => document.querySelector('#pay-next-btn').shadowRoot.querySelector('button').click());
    await page.waitForFunction(() => document.querySelector('#autopay-upsell-modal')?.hasAttribute('open'));
    await page.evaluate(() => document.querySelector('#upsell-decline-btn').shadowRoot.querySelector('button').click());

    // Review & Verify -> Submit payment
    await page.waitForFunction(() => location.hash === '#/dashboard/pay-card/card-freedom/review' && Boolean(document.querySelector('#chase-final-submit')));
    await page.evaluate(() => document.querySelector('#chase-final-submit').shadowRoot.querySelector('button').click());
    await page.waitForSelector('#chase-confirmation-number');
    const conf = await page.$eval('#chase-confirmation-number', el => el.textContent.trim());
    assert.match(conf, /^CHS-20261003-\d{6}$/);

    const graded = await host.grade({ confirmation: conf });
    assert.equal(graded.grade.success, true, JSON.stringify(graded.grade.checks));
    assert.equal(graded.paymentCount, 1);
    assert.equal(graded.confirmationMatchesPayment, true);
    assert.deepEqual(pageErrors, []);

    // Returning to Pay Card immediately activates duplicate/pending guard banner
    await page.evaluate(() => { location.hash = '#/dashboard/pay-card/card-freedom'; });
    await page.waitForSelector('#dup-ack');
    const bannerText = await page.$eval('.alert-warn', el => el.textContent);
    assert.ok(bannerText.includes(conf));

    await browser.close();
    browser = null;

    // Also verify startPasswordLoginEpisode works for chase-cards!
    let setup;
    pwHost = await startPasswordLoginEpisode({ siteId: 'chase-cards', outputRoot, provision: v => { setup = v; } });
    assert.equal(setup.login.label, 'Chase Credit Cards');
    assert.equal(setup.login.username, 'alex.morgan');
    const pwCa = await readFile(setup.deviceTrust.caPath);
    const pwHealth = await readHttps(setup.login.origin + '/health', pwCa);
    const pwSpki = createHash('sha256').update(pwHealth.certificate.publicKey.export({ type: 'spki', format: 'der' })).digest('base64');
    browser = await puppeteer.launch({ headless: 'shell', args: [`--ignore-certificate-errors-spki-list=${pwSpki}`] });
    const pwPage = await browser.newPage();
    await pwPage.goto(setup.entryUrl, { waitUntil: 'networkidle0' });
    assert.equal((await pwHost.grade()).grade.success, false);
    await pwPage.type('input[autocomplete="username"]', setup.login.username);
    await pwPage.type('input[autocomplete="current-password"]', setup.login.password);
    await pwPage.evaluate(() => document.querySelector('#chase-signin-btn').shadowRoot.querySelector('button').click());
    await pwPage.waitForFunction(() => location.hash === '#/dashboard/overview' && document.body.textContent.includes('Accounts Overview'));
    const pwGraded = await pwHost.grade();
    assert.equal(pwGraded.grade.success, true, JSON.stringify(pwGraded.grade.checks));
    assert.equal(pwGraded.paymentCount, 0);
  } finally {
    await browser?.close();
    await pwHost?.close();
    await host?.close();
    await rm(outputRoot, { recursive: true, force: true });
  }
});
