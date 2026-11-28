import test from 'node:test';
import assert from 'node:assert/strict';
import https from 'node:https';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start } from '../server.mjs';
import { startHttpsEpisode } from '../integration/https-episode-host.mjs';

const httpsReq = (url, ca, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
  const req = https.request(url, { method, ca, headers }, res => {
    let data = '';
    res.on('data', chunk => { data += chunk; });
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
  });
  req.on('error', reject);
  if (body) req.write(body);
  req.end();
});

test('SMS channel serves /sms web inbox and /connector/sms API with episode isolation and mark-read', async () => {
  const sim = await start({ port: 0, adminPort: 0, googlePort: 0, dbPath: ':memory:' });
  try {
    const f1 = sim.world.create({ siteId: 'chase-cards', taskId: 'chase-pay-mfa-v1' });
    const f2 = sim.world.create({ siteId: 'chase-cards', taskId: 'chase-pay-mfa-v1' });
    const login = sim.world.chaseLogin(f1.episodeId, { username: 'alex.morgan', password: 'Billworld-2026!' });
    sim.world.chaseMfaRequest(f1.episodeId, login.session, { channel: 'sms' });

    const authHeaders = { Authorization: `Bearer ${f1.connectorToken}`, 'X-Billworld-Episode': f1.episodeId };
    const unauth = await fetch(`${sim.baseUrl}/connector/sms`, { headers: { 'X-Billworld-Episode': f1.episodeId } });
    assert.equal(unauth.status, 403);

    const wrongEp = await fetch(`${sim.baseUrl}/connector/sms`, {
      headers: { Authorization: `Bearer ${f1.connectorToken}`, 'X-Billworld-Episode': f2.episodeId },
    });
    assert.equal(wrongEp.status, 403);

    const listRes = await fetch(`${sim.baseUrl}/connector/sms?q=Chase`, { headers: authHeaders });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.messages.length, 1);
    assert.equal(listData.messages[0].sender, 'Chase');
    assert.match(listData.messages[0].text, /\b\d{6}\b/);
    assert.equal(listData.messages[0].unread, true);

    const msgRes = await fetch(`${sim.baseUrl}/connector/sms/message?id=${listData.messages[0].id}`, { headers: authHeaders });
    assert.equal(msgRes.status, 200);
    assert.equal((await msgRes.json()).message.id, listData.messages[0].id);

    const markRes = await fetch(`${sim.baseUrl}/connector/sms/mark-read`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: listData.messages[0].id, unread: false }),
    });
    assert.equal(markRes.status, 200);
    assert.equal((await markRes.json()).message.unread, false);

    // Web UI /sms and /sms/c/24273 with episode cookies
    const enterRes = await fetch(`${sim.baseUrl}/enter/${f1.episodeId}/${f1.entryToken}`, { redirect: 'manual' });
    const cookieHeader = enterRes.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
    const smsHtml = await fetch(`${sim.baseUrl}/sms`, { headers: { Cookie: cookieHeader } });
    assert.equal(smsHtml.status, 200);
    const html = await smsHtml.text();
    assert.match(html, /Text Messages/);
    assert.match(html, /Chase/);

    const convHtml = await fetch(`${sim.baseUrl}/sms/c/24273`, { headers: { Cookie: cookieHeader } });
    assert.equal(convHtml.status, 200);
    assert.match(await convHtml.text(), /one-time identification code/);

    const cssRes = await fetch(`${sim.baseUrl}/sms.css`, { headers: { Cookie: cookieHeader } });
    assert.equal(cssRes.status, 200);
  } finally {
    await sim.close();
  }
});

test('HTTPS episode host exposes smsUrl and smsConnector alongside mailbox', async () => {
  const outputRoot = await mkdtemp(join(tmpdir(), 'billworld-sms-https-'));
  let host;
  try {
    host = await startHttpsEpisode({ siteId: 'chase-cards', taskId: 'chase-pay-mfa-v1', outputRoot });
    assert.ok(host.agentInputs.smsUrl.startsWith('https://'));
    assert.ok(host.agentInputs.smsConnector.url.endsWith('/connector/sms'));
    const ca = await readFile(host.deviceTrust.caPath);
    const res = await httpsReq(host.agentInputs.smsConnector.url, ca, { headers: host.agentInputs.smsConnector.headers });
    assert.equal(res.status, 200);
    assert.deepEqual(JSON.parse(res.body).messages, []);
  } finally {
    await host?.close();
    await rm(outputRoot, { recursive: true, force: true });
  }
});
