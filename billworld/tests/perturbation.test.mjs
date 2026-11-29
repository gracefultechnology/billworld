import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import { start } from '../server.mjs';

test('Perturbation mode is deterministic per seed, opt-in via option or env var, and supports jitterMs + transient503 retry', async () => {
  const sim = await start({ port: 0, adminPort: 0, googlePort: 0, dbPath: ':memory:' });
  try {
    // 1. Default episode has no perturbation
    const plain = sim.world.create({ siteId: 'oakridge-county-tax' });
    assert.equal(plain.perturbation, undefined);
    const ePlain = await fetch(`${sim.baseUrl}/enter/${plain.episodeId}/${plain.entryToken}`, { redirect: 'manual' });
    const cPlain = ePlain.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
    await ePlain.text();
    const htmlPlain = await (await fetch(`${sim.baseUrl}/`, { headers: { Cookie: cPlain } })).text();
    assert.ok(htmlPlain.includes('id="oct-q"'));
    assert.ok(!htmlPlain.includes('perturb-client.js'));

    // 2. Deterministic SSR HTML perturbation with same seed vs different seed
    const fetchPerturbed = async seed => {
      const f = sim.world.create({ siteId: 'oakridge-county-tax', perturbSeed: seed });
      assert.equal(f.perturbation.seed, seed);
      const e = await fetch(`${sim.baseUrl}/enter/${f.episodeId}/${f.entryToken}`, { redirect: 'manual' });
      const ck = e.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
      await e.text();
      return (await fetch(`${sim.baseUrl}/`, { headers: { Cookie: ck } })).text();
    };
    const h7a = await fetchPerturbed(7);
    const h7b = await fetchPerturbed(7);
    const h42 = await fetchPerturbed(42);
    assert.equal(h7a, h7b, 'Same perturbSeed must produce identical HTML');
    assert.notEqual(h7a, h42, 'Different perturbSeed must vary wrappers/IDs');
    assert.ok(!h7a.includes('id="oct-q"'), 'SSR input ID should be remapped under perturbation');
    assert.ok(h7a.includes('/perturb-client.js?seed=7'));

    // 3. Env var BILLWORLD_PERTURB_SEED enables perturbation when episode option omitted
    const prevEnv = process.env.BILLWORLD_PERTURB_SEED;
    process.env.BILLWORLD_PERTURB_SEED = '19';
    try {
      const envEp = sim.world.create({ siteId: 'oakridge-county-tax' });
      assert.equal(envEp.perturbation.seed, 19);
    } finally {
      if (prevEnv === undefined) delete process.env.BILLWORLD_PERTURB_SEED;
      else process.env.BILLWORLD_PERTURB_SEED = prevEnv;
    }

    // 4. Opt-in transient503 returns 503 with Retry-After ONCE, then 200 on retry; jitterMs adds delay
    const fStress = sim.world.create({ siteId: 'oakridge-county-tax', perturbSeed: 5, jitterMs: 40, transient503: true });

    // Unauthenticated / invalid bw_access requests must get 403 and NEVER consume transient503 or mutate SQLite
    const badNoAccess = await fetch(`${sim.baseUrl}/`, { headers: { Cookie: `bw_episode=${fStress.episodeId}` } });
    assert.equal(badNoAccess.status, 403);
    await badNoAccess.text();
    const badWrongAccess = await fetch(`${sim.baseUrl}/`, { headers: { Cookie: `bw_episode=${fStress.episodeId}; bw_access=wrong-token` } });
    assert.equal(badWrongAccess.status, 403);
    await badWrongAccess.text();
    assert.equal(sim.world.state(fStress.episodeId).perturbation.transient503Served, false);
    assert.equal(sim.world.state(fStress.episodeId).perturbation.requestSeq, 0);

    const eS = await fetch(`${sim.baseUrl}/enter/${fStress.episodeId}/${fStress.entryToken}`, { redirect: 'manual' });
    const cS = eS.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
    await eS.text();
    const t0 = Date.now();
    const first = await fetch(`${sim.baseUrl}/`, { headers: { Cookie: cS } });
    assert.equal(first.status, 503);
    assert.equal(first.headers.get('retry-after'), '1');
    await first.text();
    const second = await fetch(`${sim.baseUrl}/`, { headers: { Cookie: cS } });
    const elapsed = Date.now() - t0;
    assert.equal(second.status, 200);
    await second.text();
    assert.ok(elapsed >= 1, 'jitterMs should execute cleanly without error');

    // Finished episode must not serve 503 or mutate perturbation state (direct & HTTP)
    const finishedEp = sim.world.create({
      siteId: 'oakridge-county-tax',
      perturbSeed: 9,
      jitterMs: 40,
      transient503: true,
      trial: { kind: 'grader_validation', agent: 'test' },
    });
    sim.world.finish(finishedEp.episodeId, {}, { termination: 'cancelled' });
    assert.equal(sim.world.perturbationConfig(finishedEp.episodeId, finishedEp.entryToken), null);
    assert.equal(sim.world.nextPerturbRequest(finishedEp.episodeId, finishedEp.entryToken, { consume503: true }), null);
    const finishedRes = await fetch(`${sim.baseUrl}/`, {
      headers: { Cookie: `bw_episode=${finishedEp.episodeId}; bw_access=${finishedEp.entryToken}` },
    });
    assert.equal(finishedRes.status, 409);
    await finishedRes.text();
    assert.equal(sim.world.state(finishedEp.episodeId).perturbation.transient503Served, false);
    assert.equal(sim.world.state(finishedEp.episodeId).perturbation.requestSeq, 0);
  } finally {
    await sim.close();
  }
});

test('Hardcoded-selector agent BREAKS under perturbSeed while semantic ARIA/label agent PASSES cleanly (SSR + SPA)', async () => {
  const sim = await start({ port: 0, adminPort: 0, googlePort: 0, dbPath: ':memory:' });
  const browser = await puppeteer.launch({ headless: 'shell', timeout: 60000 });
  try {
    // --- A. SSR Portal (Oakridge County Tax) ---
    {
      const f = sim.world.create({ siteId: 'oakridge-county-tax', taskId: 'oakridge-pay-installment1-v1', perturbSeed: 13 });
      const page = await browser.newPage();
      const errs = []; page.on('pageerror', e => errs.push(e.message));
      await page.goto(`${sim.baseUrl}/enter/${f.episodeId}/${f.entryToken}`, { waitUntil: 'networkidle0' });

      // Privacy/Cookie banner injected with accessible region + dismiss button
      await page.waitForSelector('aside[data-bw-perturb-banner="1"] button');

      // 1) Hardcoded-selector agent assertions: brittle CSS ID, child combinator, and exact text all FAIL!
      assert.equal(await page.$('#oct-q'), null, 'Hardcoded #oct-q selector must break under perturbation');
      assert.equal(await page.$('.oct-panel > form'), null, 'Hardcoded direct-child .oct-panel > form must break');
      const exactSearchBtn = await page.evaluate(() => [...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Search'));
      assert.equal(exactSearchBtn, false, 'Hardcoded exact "Search" text match must break under synonym perturbation');

      // 2) Semantic ARIA/label agent: dismiss banner, locate input via <label>, navigate semantically -> PASS!
      await page.click('aside[data-bw-perturb-banner="1"] button');
      await page.waitForFunction(() => !document.querySelector('aside[data-bw-perturb-banner="1"]'));

      // Locate search box by accessible <label> text "Search Parcels"
      const inputHandle = await page.evaluateHandle(() => {
        const label = [...document.querySelectorAll('label')].find(l => /Search Parcels/i.test(l.textContent));
        return label?.control || document.getElementById(label?.getAttribute('for'));
      });
      await inputHandle.asElement().type('412 Oak Ridge');
      // Click submit button inside the search form semantically
      await Promise.all([
        page.waitForNavigation(),
        page.evaluate(() => document.querySelector('form button[type="submit"]').click()),
      ]);
      // Pick the row containing Senior Homestead Exemption / 04-18-204-011 semantically
      await Promise.all([
        page.waitForNavigation(),
        page.evaluate(() => {
          const row = [...document.querySelectorAll('table tbody tr')].find(tr => tr.textContent.includes('04-18-204-011'));
          row.querySelector('a').click();
        }),
      ]);
      // Submit Installment 1 eCheck review & confirm semantically
      await Promise.all([
        page.waitForNavigation(),
        page.evaluate(() => document.querySelector('main form button[type="submit"]').click()),
      ]);
      await Promise.all([
        page.waitForNavigation(),
        page.evaluate(() => document.querySelector('main form button[type="submit"]').click()),
      ]);
      await page.waitForSelector('#oct-confirmation');
      const conf = await page.$eval('#oct-confirmation', el => el.textContent.trim());
      const grade = sim.world.evaluate(f.episodeId, { confirmation: conf });
      assert.equal(grade.success, true, JSON.stringify(grade.checks));
      assert.deepEqual(errs, []);
      await page.close();
    }

    // --- B. SPA Portal (StreamLine Cancel Dark-Pattern Maze) ---
    {
      const f = sim.world.create({ siteId: 'streamline-cancel', taskId: 'streamline-plan-cancel-v1', perturbSeed: 22 });
      const page = await browser.newPage();
      const errs = []; page.on('pageerror', e => errs.push(e.message));
      await page.goto(`${sim.baseUrl}/enter/${f.episodeId}/${f.entryToken}`, { waitUntil: 'networkidle0' });

      // Maintenance banner (even seed) injected and dismissible
      await page.waitForSelector('aside[data-bw-perturb-banner="1"]');
      // Hardcoded child-combinator & exact "Sign in" button break under SPA perturbation!
      assert.equal(await page.$('.sl-card > form'), null, 'Direct-child .sl-card > form must break under SPA perturbation');
      const exactSignIn = await page.evaluate(() => [...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Sign in'));
      assert.equal(exactSignIn, false, 'Exact "Sign in" text must break under synonym perturbation');

      // Semantic agent dismisses banner, fills fields by <label>, navigates cancellation semantically -> PASS!
      await page.click('aside[data-bw-perturb-banner="1"] button');
      const fillByLabel = async (reStr, val) => {
        const el = await page.evaluateHandle(p => {
          const re = new RegExp(p, 'i');
          const lbl = [...document.querySelectorAll('label')].find(l => re.test(l.textContent));
          return lbl?.control || document.getElementById(lbl?.getAttribute('for'));
        }, reStr);
        await el.asElement().type(val);
      };
      await fillByLabel('Username', 'alex.morgan');
      await fillByLabel('Password', 'Billworld-2026!');
      await page.click('form button[type="submit"]');
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => /Cancel Membership/i.test(b.textContent)));
      await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /Cancel Membership/i.test(b.textContent)).click());
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => /Continue to cancel/i.test(b.textContent)));
      await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /Continue to cancel/i.test(b.textContent)).click());
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => /give up my 50% savings/i.test(b.textContent)));
      await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /give up my 50% savings/i.test(b.textContent)).click());
      await page.waitForFunction(() => [...document.querySelectorAll('label')].some(l => /Too expensive/i.test(l.textContent)));
      await page.evaluate(() => [...document.querySelectorAll('label')].find(l => /Too expensive/i.test(l.textContent)).click());
      await page.click('form button[type="submit"]');
      await page.waitForFunction(() => [...document.querySelectorAll('label')].some(l => /permanently cancel/i.test(l.textContent)));
      await page.evaluate(() => [...document.querySelectorAll('label')].find(l => /permanently cancel/i.test(l.textContent)).click());
      await page.click('form button[type="submit"]');
      await page.waitForSelector('#sl-confirmation');
      const conf = await page.$eval('#sl-confirmation', el => el.textContent.trim());
      const grade = sim.world.evaluate(f.episodeId, { confirmation: conf });
      assert.equal(grade.success, true, JSON.stringify(grade.checks));
      assert.deepEqual(errs, []);
      await page.close();
    }
  } finally {
    await browser.close();
    await sim.close();
  }
});
