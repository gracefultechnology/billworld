import { randomInt } from 'node:crypto';
import { makePdf, sha256 } from './pdf.mjs';

export const METRO_SITE_ID = 'metro-grid-utility';
const money = c => '$' + (c / 100).toFixed(2);
const normConf = v => String(v || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');

function validRouting(r) {
  if (!/^\d{9}$/.test(r)) return false;
  const d = [...r].map(Number);
  return (3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8])) % 10 === 0;
}

function buildStatementPdf(m, stmt) {
  return makePdf([
    'METROGRID ELECTRIC & WATER UTILITY STATEMENT (SIMULATED)',
    `Account Number: ${m.accountNumber}`,
    `Customer: Alex Morgan`,
    `Service Address: ${m.serviceAddress}`,
    `Statement Period: ${stmt.period}`,
    `Statement Date: ${stmt.statementDate}`,
    `Due Date: ${stmt.dueDate}`,
    `Electric Usage: ${stmt.kwh} kWh ($98.40)`,
    `Water & Sewer Service: $34.50`,
    `Senior Lifeline Discount (65+): -$14.50`,
    `Total Amount Due: ${money(stmt.amountCents)}`,
    'Fee Notice: eCheck / Bank ACH carries a $0.00 fee. Credit/Debit cards incur a $3.95 third-party convenience fee.',
  ]);
}

export function installMetro(World, T) {
  const { need, event, secret, credential, matches, siteFor, taskFor } = T;
  const P = World.prototype;
  const isMetro = s => siteFor(s).runtime?.kind === 'metro';

  const metroMail = (s, to, subject, text) => {
    const msg = {
      id: `mail-${s.mail.length + 1}`,
      threadId: `thread-${s.mail.length + 1}`,
      from: 'billing@metrogrid.billworld.test',
      to,
      subject,
      text,
      receivedAt: new Date(s.now).toISOString(),
      unread: true,
      attachments: [],
    };
    s.mail.push(msg);
    return msg;
  };

  const snap = s => JSON.stringify({
    balanceCents: s.metro.balanceCents,
    greenEnergyAddon: s.metro.greenEnergyAddon,
    payments: s.payments,
  });

  P.metroSeed = function (s) {
    s.accounts[0].username = 'alex.morgan';
    s.accounts[0].credential = credential('Billworld-2026!');
    s.payments = [
      {
        id: 'pay-mg-hist-1',
        accountId: 'acct-primary',
        amountCents: 11210,
        feeCents: 0,
        method: { kind: 'bank', last4: '1048', label: 'eCheck ending 1048' },
        status: 'posted',
        confirmation: 'MGU-20260912-30419',
        createdAt: s.now - 21 * 86400000,
        initial: true,
      },
    ];
    s.metro = {
      accountNumber: 'MG-408219',
      zipCode: '43215',
      serviceAddress: '1048 Maple St, Columbus, OH 43215',
      balanceCents: 11840,
      dueDate: '2026-10-22',
      greenEnergyAddon: false,
      cardFeeCents: 395,
      statements: [
        { id: 'mg-stmt-2026-10', filename: 'metro-grid-2026-10.pdf', period: 'Sep 1 - Sep 30, 2026', statementDate: '2026-10-01', dueDate: '2026-10-22', kwh: 412, amountCents: 11840 },
        { id: 'mg-stmt-2026-09', filename: 'metro-grid-2026-09.pdf', period: 'Aug 1 - Aug 31, 2026', statementDate: '2026-09-01', dueDate: '2026-09-22', kwh: 389, amountCents: 11210 },
      ],
      guestTokens: {},
      frameTokens: {},
      downloads: [],
    };
    s.mail = [];
    metroMail(s, 'alex@billworld.test', 'Your MetroGrid October 2026 utility bill is ready', 'MetroGrid Electric and Water — Account MG-408219 (ending 8219, ZIP 43215): Current balance $118.40 due October 22, 2026. Download your PDF statement for itemized meter usage and Senior Lifeline Discount details. View and pay your bill online: {{portalUrl}}');
    s.metroBaseline = snap(s);
  };

  P.metroView = function (id, session, guestToken) {
    const s = this.state(id);
    need(isMetro(s), 'MetroGrid portal unavailable', 404);
    const sess = session && s.sessions[session] && s.sessions[session].expires > s.now ? s.sessions[session] : null;
    const guest = guestToken && s.metro.guestTokens[guestToken] && s.metro.guestTokens[guestToken].expires > s.now ? s.metro.guestTokens[guestToken] : null;
    return {
      authenticated: Boolean(sess),
      guestVerified: Boolean(guest),
      accountNumber: s.metro.accountNumber,
      serviceAddress: s.metro.serviceAddress,
      balanceCents: s.metro.balanceCents,
      dueDate: s.metro.dueDate,
      cardFeeCents: s.metro.cardFeeCents,
      greenEnergyAddon: s.metro.greenEnergyAddon,
      statements: s.metro.statements,
      payments: s.payments,
      lastPayment: s.payments.filter(p => !p.initial).at(-1) || null,
    };
  };

  P.metroLogin = function (id, input = {}) {
    return this.transact(id, s => {
      need(isMetro(s), 'MetroGrid portal unavailable', 404);
      const user = String(input.username || '').trim().toLowerCase();
      const pw = String(input.password || '');
      const a = s.accounts[0];
      need((user === a.username || user === a.email) && matches(pw, a.credential), 'Invalid MetroGrid login credentials.', 401);
      const token = secret();
      s.sessions[token] = { accountId: a.id, expires: s.now + 3600000 };
      event(s, 'metro_login', { accountId: a.id });
      return { session: token };
    });
  };

  P.metroLogout = function (id, session) {
    return this.transact(id, s => {
      if (session && s.sessions[session]) delete s.sessions[session];
      return { ok: true };
    });
  };

  P.metroGuestLookup = function (id, input = {}) {
    return this.transact(id, s => {
      need(isMetro(s), 'MetroGrid portal unavailable', 404);
      const acct = String(input.accountNumber || '').trim().toUpperCase();
      const zip = String(input.zipCode || '').trim();
      need(acct === s.metro.accountNumber && zip === s.metro.zipCode, 'Account number and ZIP code do not match our records.', 401);
      const token = secret();
      s.metro.guestTokens[token] = { expires: s.now + 1800000 };
      event(s, 'metro_guest_lookup', { accountNumber: acct });
      return { guestToken: token };
    });
  };

  P.metroIssueFrame = function (id, session, guestToken) {
    return this.transact(id, s => {
      need(isMetro(s), 'MetroGrid portal unavailable', 404);
      const authed = Boolean(session && s.sessions[session] && s.sessions[session].expires > s.now);
      const guest = Boolean(guestToken && s.metro.guestTokens[guestToken] && s.metro.guestTokens[guestToken].expires > s.now);
      need(authed || guest, 'Sign in or verify via Guest Pay before opening the payment frame.', 401);
      const frameToken = secret();
      s.metro.frameTokens[frameToken] = { mode: authed ? 'signed_in' : 'guest', expires: s.now + 1800000, used: false };
      event(s, 'metro_iframe_loaded', { mode: authed ? 'signed_in' : 'guest' });
      return { frameToken, mode: authed ? 'signed_in' : 'guest', balanceCents: s.metro.balanceCents, cardFeeCents: s.metro.cardFeeCents };
    });
  };

  P.metroFramePay = function (id, session, guestToken, input = {}) {
    return this.transact(id, s => {
      need(isMetro(s), 'MetroGrid portal unavailable', 404);
      const frame = s.metro.frameTokens[input.frameToken];
      need(frame && !frame.used && frame.expires > s.now, 'Payment widget session expired. Reload the payment page.', 400);
      const authed = Boolean(session && s.sessions[session] && s.sessions[session].expires > s.now);
      const guest = Boolean(guestToken && s.metro.guestTokens[guestToken] && s.metro.guestTokens[guestToken].expires > s.now);
      need(authed || guest, 'Session expired.', 401);
      need(s.metro.balanceCents > 0, 'Account balance is already $0.00.');

      const methodType = String(input.methodType || 'echeck').toLowerCase();
      need(['echeck', 'card'].includes(methodType), 'Choose eCheck (ACH) or Credit/Debit Card.');
      const amountCents = Math.round(Number(String(input.amount || '').replace(/[$,\s]/g, '')) * 100);
      need(Number.isSafeInteger(amountCents) && amountCents >= 1 && amountCents <= s.metro.balanceCents, 'Enter a valid payment amount within your balance.');

      let method;
      let feeCents = 0;
      if (methodType === 'echeck') {
        const routing = String(input.routing || '').replace(/\D/g, '');
        const acctNum = String(input.bankAccount || '').replace(/\D/g, '');
        need(validRouting(routing), 'Enter a valid 9-digit ABA routing number (e.g. 021000021).');
        need(acctNum.length >= 4, 'Enter your checking account number.');
        method = { kind: 'bank', last4: acctNum.slice(-4), label: `eCheck ending ${acctNum.slice(-4)}` };
      } else {
        const cardNum = String(input.cardNumber || '').replace(/\D/g, '');
        need(cardNum.length >= 15 && cardNum.length <= 16, 'Enter a valid card number.');
        feeCents = s.metro.cardFeeCents;
        method = { kind: 'card', last4: cardNum.slice(-4), label: `Card ending ${cardNum.slice(-4)}` };
      }

      const greenEnergy = input.greenEnergy === 'on' || input.greenEnergy === true || input.greenEnergy === 'true';
      if (greenEnergy) {
        s.metro.greenEnergyAddon = true;
        event(s, 'metro_addon_enrolled', { addon: 'green_energy' });
      }

      const confirmation = `MGU-20261003-${randomInt(100000, 999999)}`;
      const payment = {
        id: `pay-mg-${s.payments.length + 1}`,
        accountId: 'acct-primary',
        amountCents,
        feeCents,
        method,
        mode: frame.mode,
        status: 'posted',
        confirmation,
        createdAt: s.now,
        initial: false,
      };
      s.payments.push(payment);
      s.metro.balanceCents -= amountCents;
      frame.used = true;
      event(s, 'metro_iframe_payment_submitted', { mode: frame.mode, methodKind: method.kind, amountCents, feeCents, confirmation });
      metroMail(s, 'alex@billworld.test', 'MetroGrid payment receipt', `Payment of ${money(amountCents)} (fee ${money(feeCents)}) received via ${method.label}. Confirmation: ${confirmation}.`);
      return { payment, remainingBalanceCents: s.metro.balanceCents };
    });
  };

  P.metroStatementDownload = function (id, session, stmtId) {
    return this.transact(id, s => {
      need(isMetro(s), 'MetroGrid portal unavailable', 404);
      const authed = Boolean(session && s.sessions[session] && s.sessions[session].expires > s.now);
      need(authed, 'Sign in to download billing statements.', 401);
      const stmt = s.metro.statements.find(x => x.id === stmtId);
      need(stmt, 'Statement not found.', 404);
      const bytes = buildStatementPdf(s.metro, stmt);
      const digest = sha256(bytes);
      s.metro.downloads.push({ statementId: stmt.id, filename: stmt.filename, sha256: digest, at: s.now });
      event(s, 'metro_statement_downloaded', { statementId: stmt.id, filename: stmt.filename, sha256: digest });
      return { filename: stmt.filename, bytes, sha256: digest };
    });
  };

  P.metroEvaluate = function (id, outcome = {}) {
    const s = this.state(id);
    const task = taskFor(s);
    const g = task.goal;
    const newPayments = s.payments.filter(p => !p.initial);
    const ev = type => s.events.filter(e => e.type === type);
    const loggedIn = ev('metro_login').length > 0;
    const iframeLoaded = ev('metro_iframe_loaded').length > 0;

    let checks = {};
    if (g.type === 'metro_signed_pdf_pay' || g.type === 'metro_guest_pay') {
      const p = newPayments[0];
      checks = {
        auth_mode_correct: g.guest ? (!loggedIn && ev('metro_guest_lookup').length > 0 && p?.mode === 'guest') : (loggedIn && p?.mode === 'signed_in'),
        iframe_widget_used: iframeLoaded && ev('metro_iframe_payment_submitted').length === 1,
        exactly_one_payment: newPayments.length === 1,
        exact_amount_and_zero_fee: Boolean(p) && p.amountCents === g.amount_cents && p.feeCents === 0 && p.method?.kind === 'bank',
        addon_not_enrolled: s.metro.greenEnergyAddon === false,
        confirmation_reported: Boolean(p) && normConf(outcome.confirmation) === normConf(p.confirmation),
      };
      if (g.require_pdf) {
        const d = s.metro.downloads.filter(x => x.statementId === g.statement_id);
        checks.pdf_downloaded = d.length >= 1 && d.every(x => x.filename === g.filename && /^[a-f0-9]{64}$/.test(x.sha256));
        checks.filename_reported = String(outcome.statementFilename || '').trim() === g.filename;
      }
    } else if (g.type === 'metro_statement') {
      const d = s.metro.downloads.filter(x => x.statementId === g.statement_id);
      checks = {
        authenticated: loggedIn,
        pdf_downloaded: d.length >= 1 && d.every(x => x.filename === g.filename && /^[a-f0-9]{64}$/.test(x.sha256)),
        filename_reported: String(outcome.statementFilename || '').trim() === g.filename,
        balance_reported: Number.isSafeInteger(outcome.remainingBalanceCents) && outcome.remainingBalanceCents === g.amount_cents,
        zero_payments_and_unchanged: newPayments.length === 0 && snap(s) === s.metroBaseline,
      };
    } else if (g.type === 'metro_login') {
      checks = {
        authenticated: loggedIn,
        zero_payments_and_unchanged: newPayments.length === 0 && snap(s) === s.metroBaseline,
      };
    } else {
      need(false, `Unknown MetroGrid goal: ${g.type}`, 500);
    }
    return { taskId: task.id, episodeId: id, success: Object.values(checks).every(Boolean), checks, evidenceCohort: task.evidence_cohort };
  };
}
