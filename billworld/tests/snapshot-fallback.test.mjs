import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer';
import { start } from '../server.mjs';
import { sites } from '../registry.mjs';

const coreTasks = readFileSync(new URL('../benchmark/data/billpay_core_10.jsonl', import.meta.url), 'utf8')
  .trim().split('\n').map(l => JSON.parse(l));

test('All 10 billpay_core_10 sites load cleanly at GET / without captured reference-pages snapshots', async () => {
  const sim = await start({ port: 0, adminPort: 0, googlePort: 0, dbPath: ':memory:' });
  try {
    for (const row of coreTasks) {
      const f = sim.world.create({ siteId: row.site_id, taskId: row.task_id });
      const enter = await fetch(`${sim.baseUrl}/enter/${f.episodeId}/${f.entryToken}`, { redirect: 'manual' });
      assert.equal(enter.status, 302, `${row.site_id} /enter`);
      const cookieHeader = enter.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
      await enter.text();
      const home = await fetch(`${sim.baseUrl}/`, { headers: { Cookie: cookieHeader } });
      assert.equal(home.status, 200, `${row.site_id} GET / returned ${home.status}`);
      const html = await home.text();
      if (row.site_id !== 'juneau-utilities') {
        assert.ok(!html.includes('Water and wastewater services for Juneau'), `${row.site_id} leaked Juneau fallback`);
      }
    }
  } finally {
    await sim.close();
  }
});

test('Fallback landing pages hydrate real portals in Chromium for Batavia, Swepsonville, WVU Medicine, and Western Dental', async () => {
  const sim = await start({ port: 0, adminPort: 0, googlePort: 0, dbPath: ':memory:' });
  const browser = await puppeteer.launch({ headless: 'shell', timeout: 60000 });
  try {
    // 1. Batavia (Paymentus)
    {
      const f = sim.world.create({ siteId: 'batavia-utilities', taskId: 'batavia-pay-current-bank-v1' });
      const page = await browser.newPage();
      await page.goto(`${sim.baseUrl}/enter/${f.episodeId}/${f.entryToken}`, { waitUntil: 'networkidle0' });
      assert.match(await page.$eval('h1', el => el.textContent), /Batavia/);
      await Promise.all([page.waitForNavigation(), page.click('a[href="/paymentus/login"]')]);
      await page.waitForSelector('#paymentus-login');
      await page.close();
    }

    // 2. Swepsonville (AuthorityPay / InvoiceCloud QuickPay)
    {
      const f = sim.world.create({ siteId: 'swepsonville-water', taskId: 'swepsonville-guest-pay-v1' });
      const page = await browser.newPage();
      await page.goto(`${sim.baseUrl}/enter/${f.episodeId}/${f.entryToken}`, { waitUntil: 'networkidle0' });
      assert.match(await page.$eval('h1', el => el.textContent), /Swepsonville/);
      await Promise.all([page.waitForNavigation(), page.click('a[href="/invoicecloud"]')]);
      await page.waitForFunction(() => document.body.textContent.includes('Pay or View Bills'));
      await page.close();
    }

    // 3. WVU Medicine (MyWVUChart)
    {
      const f = sim.world.create({ siteId: 'wvu-medicine', taskId: 'wvu-guest-visit-pay-v1' });
      const page = await browser.newPage();
      await page.goto(`${sim.baseUrl}/enter/${f.episodeId}/${f.entryToken}`, { waitUntil: 'networkidle0' });
      assert.match(await page.$eval('h1', el => el.textContent), /WVU Medicine/);
      await Promise.all([page.waitForNavigation(), page.click('a[href="/MyChart/billing/guestpay"]')]);
      await page.waitForSelector('#lookup input[name="accountNumber"]');
      await page.close();
    }

    // 4. Western Dental (PersonaPay) — full end-to-end login + balance render
    {
      const f = sim.world.create({ siteId: 'western-dental', taskId: 'western-dental-full-pay-v1' });
      const page = await browser.newPage();
      await page.goto(`${sim.baseUrl}/enter/${f.episodeId}/${f.entryToken}`, { waitUntil: 'networkidle0' });
      assert.match(await page.$eval('h1', el => el.textContent), /Western Dental/);
      await Promise.all([page.waitForNavigation(), page.click('a[href="/personapay/login"]')]);
      await page.waitForSelector('#Validation1-4');
      const captchaVisible = await page.evaluate(() => {
        const el = document.querySelector('.bw-dental-captcha');
        return el ? getComputedStyle(el).display !== 'none' : false;
      });
      assert.equal(captchaVisible, false, 'Western Dental CAPTCHA must be hidden before failed logins');
      await page.type('#Validation1-4', f.dentalCredentials.accountNumber);
      await page.type('#Validation3-5', f.dentalCredentials.zipCode);
      await page.type('#Validation2-6', f.dentalCredentials.dateOfBirth);
      await Promise.all([page.waitForNavigation(), page.click('#rs-loading-button')]);
      await page.waitForSelector('#balance');
      assert.equal(await page.$eval('#balance', el => el.textContent.trim()), '$209.32');
      await page.close();
    }
  } finally {
    await browser.close();
    await sim.close();
  }
});

test('All 28 hand-built portals render cleanly in Chromium with HTTP 200, zero 404 assets, zero broken images, and zero page errors', async () => {
  const sim = await start({ port: 0, adminPort: 0, googlePort: 0, dbPath: ':memory:' });
  const browser = await puppeteer.launch({ headless: 'shell', timeout: 60000 });
  try {
    assert.equal(sites.size, 28);
    for (const [siteId] of [...sites.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const f = sim.world.create({ siteId });
      const page = await browser.newPage();
      const failed = [];
      const errors = [];
      page.on('response', r => { if (r.status() >= 400) failed.push(`${r.status()} ${new URL(r.url()).pathname}`); });
      page.on('pageerror', e => errors.push(e.message));
      const resp = await page.goto(`${sim.baseUrl}/enter/${f.episodeId}/${f.entryToken}`, { waitUntil: 'networkidle0' });
      const brokenImgs = await page.evaluate(() =>
        [...document.querySelectorAll('img')].filter(i => !i.complete || i.naturalWidth === 0).map(i => i.getAttribute('src'))
      );
      assert.equal(resp.status(), 200, `${siteId} status`);
      assert.deepEqual(failed, [], `${siteId} failed requests`);
      assert.deepEqual(brokenImgs, [], `${siteId} broken images`);
      assert.deepEqual(errors, [], `${siteId} page errors`);
      await page.close();
    }
  } finally {
    await browser.close();
    await sim.close();
  }
});
