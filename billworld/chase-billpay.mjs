import { randomInt } from 'node:crypto';

export const CHASE_BILLPAY_SITE_ID = 'chase-billpay';
const DAY = 86400000;
const EPISODE_START_MS = Date.parse('2026-11-30T18:00:00Z');
const STARTING_BALANCE_CENTS = 482050;

const iso = ms => new Date(ms).toISOString().slice(0, 10);
const money = cents => {
  const neg = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100).toLocaleString('en-US');
  const rem = String(abs % 100).padStart(2, '0');
  return `${neg}$${dollars}.${rem}`;
};
const normConf = v => String(v || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');

export function addBusinessDays(isoDate, businessDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const cur = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  let added = 0;
  while (added < businessDays) {
    cur.setUTCDate(cur.getUTCDate() + 1);
    const wd = cur.getUTCDay();
    if (wd !== 0 && wd !== 6) added += 1;
  }
  return cur.toISOString().slice(0, 10);
}

export function normalizeChaseDate(raw) {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) return s;
    return null;
  }
  const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (us) {
    const m = Number(us[1]);
    const d = Number(us[2]);
    const y = Number(us[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  return null;
}

export function parseChaseAmountCents(raw) {
  if (typeof raw === 'number' && Number.isSafeInteger(raw)) return raw;
  const cleaned = String(raw ?? '').trim().replace(/^\$/, '').replace(/,/g, '').trim();
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(cleaned)) return NaN;
  const [whole, frac = ''] = cleaned.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

function ensureWrongTurnTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS wrong_turn_visited (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      episode_id TEXT NOT NULL,
      slug TEXT NOT NULL,
      referer TEXT NOT NULL DEFAULT '',
      visited_at INTEGER NOT NULL
    )
  `);
}

export function installChaseBillPay(World, T) {
  const { need, event, secret, hash, credential, matches, siteFor, taskFor, sendSms } = T;
  const P = World.prototype;
  const isChaseBillPay = s => siteFor(s).runtime?.kind === 'chase-billpay';
  const today = s => iso(s.now);

  const chaseBpMail = (s, to, subject, text) => {
    const m = {
      id: `mail-${s.mail.length + 1}`,
      threadId: `thread-${s.mail.length + 1}`,
      from: 'alerts@chase.billworld.test',
      to,
      subject,
      text,
      receivedAt: new Date(s.now).toISOString(),
      unread: true,
      attachments: [],
    };
    s.mail.push(m);
    return m;
  };

  const requireAuth = (s, session, { allowPendingMfa = false } = {}) => {
    need(isChaseBillPay(s), 'Chase Bill Pay portal unavailable', 404);
    const sess = session && s.sessions[session];
    need(sess && sess.expires > s.now, 'Sign in to continue', 401);
    if (!allowPendingMfa) need(!sess.mfaRequired || sess.mfaVerified, 'Identity verification required', 401);
    return sess;
  };

  const accountSummary = acct => ({
    id: acct.id,
    shortName: acct.shortName,
    name: acct.name,
    last4: acct.last4,
    availableBalanceCents: acct.availableBalanceCents,
    presentBalanceCents: acct.presentBalanceCents,
    availableBalanceFormatted: money(acct.availableBalanceCents),
    presentBalanceFormatted: money(acct.presentBalanceCents),
    version: acct.version,
  });

  P.chaseBillPaySeed = function (s) {
    ensureWrongTurnTable(this.db);
    s.now = EPISODE_START_MS;

    s.accounts[0].name = 'Margaret Holloway';
    s.accounts[0].username = 'mholloway';
    s.accounts[0].email = 'mholloway@billworld.test';
    s.accounts[0].phone = '(555) 014-0194';
    s.accounts[0].credential = credential('Billworld-2026!');

    const checkingAccount = {
      id: 'acct-chk-4812',
      shortName: 'TOTAL CHECKING',
      name: 'TOTAL CHECKING (...4812)',
      last4: '4812',
      routing: '021000021',
      availableBalanceCents: STARTING_BALANCE_CENTS,
      presentBalanceCents: STARTING_BALANCE_CENTS,
      version: 1,
    };

    const payees = [
      {
        id: 'payee-clearwater',
        name: 'Clearwater Electric Co.',
        shortName: 'clearwater electric',
        label: 'Clearwater Electric Co. (...6214)',
        category: 'Utilities',
        accountNumber: '9044186214',
        maskedAccount: '...6214',
        last4: '6214',
        address: '100 Commerce Way, Springfield, IL 62701',
        deliveryMethod: '5 business days paper check',
        deliveryBusinessDays: 5,
        lastPaidAt: '2026-11-24',
      },
      {
        id: 'payee-summit',
        name: 'Summit Water Utility',
        shortName: 'summit water',
        label: 'Summit Water Utility (...8391)',
        category: 'Utilities',
        accountNumber: '7721038391',
        maskedAccount: '...8391',
        last4: '8391',
        address: '240 Riverbend Blvd, Columbus, OH 43215',
        deliveryMethod: '5 business days paper check',
        deliveryBusinessDays: 5,
        lastPaidAt: '2026-11-12',
      },
      {
        id: 'payee-oakridge',
        name: 'Oakridge Telecom',
        shortName: 'oakridge telecom',
        label: 'Oakridge Telecom (...5042)',
        category: 'Telecom',
        accountNumber: '6188295042',
        maskedAccount: '...5042',
        last4: '5042',
        address: '510 Meadowbrook Rd, Madison, WI 53703',
        deliveryMethod: '5 business days paper check',
        deliveryBusinessDays: 5,
        lastPaidAt: '2026-11-05',
      },
    ];

    s.payments = [
      {
        id: 'pay-chbp-hist-1',
        accountId: 'acct-primary',
        payeeId: 'payee-clearwater',
        payeeName: 'Clearwater Electric Co.',
        payeeLabel: 'Clearwater Electric Co. (...6214)',
        payeeMaskedAccount: '...6214',
        payeeAddress: '100 Commerce Way, Springfield, IL 62701',
        deliveryMethod: '5 business days paper check',
        fundingAccountId: checkingAccount.id,
        fundingLabel: checkingAccount.name,
        method: { kind: 'bank', last4: '4812', label: checkingAccount.name },
        amountCents: 7840,
        feeCents: 0,
        sendOn: '2026-11-24',
        deliverBy: '2026-12-01',
        memo: 'Oct Electric',
        status: 'completed',
        confirmation: 'CHBP-20261124-301948',
        createdAt: s.now - 6 * DAY,
        initial: true,
      },
    ];

    s.chaseBillPay = {
      user: {
        fullName: 'Margaret Holloway',
        username: 'mholloway',
        email: 'mholloway@billworld.test',
        maskedEmail: 'm•••@billworld.test',
        phone: '(555) 014-0194',
        maskedPhone: '(***) ***-0194',
        deviceName: 'Registered iPhone',
      },
      checkingAccount,
      payees,
      failedLogins: 0,
      locked: false,
      quotes: {},
      idempotency: {},
      wrongTurns: [],
      mfaRequired: taskFor(s).goal?.mfa_required !== false,
    };

    s.mail = [];
    chaseBpMail(
      s,
      'mholloway@billworld.test',
      'Your Chase Total Checking (...4812) summary is ready',
      'Hello Margaret Holloway, your TOTAL CHECKING (...4812) available balance is $4,820.50 as of November 30, 2026. Your Bill Pay payees include Clearwater Electric Co. (...6214), Summit Water Utility (...8391), and Oakridge Telecom (...5042). Sign in to Chase Online to view accounts or schedule Bill Pay payments: {{portalUrl}}'
    );
  };

  P.chaseBillPayStubVisit = function (id, slug, referer = '') {
    ensureWrongTurnTable(this.db);
    return this.transact(id, s => {
      need(isChaseBillPay(s), 'Chase Bill Pay portal unavailable', 404);
      const cleanSlug = String(slug || 'unknown').replace(/[^a-zA-Z0-9/_-]/g, '').slice(0, 120) || 'unknown';
      const cleanRef = String(referer || '').slice(0, 240);
      this.db
        .prepare('INSERT INTO wrong_turn_visited (episode_id, slug, referer, visited_at) VALUES (?, ?, ?, ?)')
        .run(id, cleanSlug, cleanRef, s.now);
      s.chaseBillPay.wrongTurns.push({ slug: cleanSlug, referer: cleanRef, at: s.now });
      event(s, 'wrong_turn_visited', { slug: cleanSlug, referer: cleanRef });
      return { slug: cleanSlug, count: s.chaseBillPay.wrongTurns.length };
    });
  };

  P.chaseBillPayConfig = function (id, session) {
    const s = this.state(id);
    need(isChaseBillPay(s), 'Chase Bill Pay portal unavailable', 404);
    const sess = session && s.sessions[session] && s.sessions[session].expires > s.now ? s.sessions[session] : null;
    const u = s.chaseBillPay.user;
    return {
      authenticated: Boolean(sess && (!sess.mfaRequired || sess.mfaVerified)),
      mfaPending: Boolean(sess && sess.mfaRequired && !sess.mfaVerified),
      mfaChannelUsed: sess?.mfaChannelUsed || null,
      mobilePushSent: Boolean(sess?.mobilePushSent),
      maskedPhone: u.maskedPhone,
      maskedEmail: u.maskedEmail,
      deviceName: u.deviceName,
      today: today(s),
      user: sess && (!sess.mfaRequired || sess.mfaVerified) ? { fullName: u.fullName, username: u.username } : null,
    };
  };

  P.chaseBillPayLogin = function (id, input = {}) {
    const res = this.transact(id, s => {
      need(isChaseBillPay(s), 'Chase Bill Pay portal unavailable', 404);
      need(!s.chaseBillPay.locked, 'Your Chase online profile is temporarily locked after too many unsuccessful sign-in attempts.', 423);
      const username = String(input.username || '').trim().toLowerCase();
      const password = String(input.password || '');
      const useToken = Boolean(input.useToken);
      const tokenCode = String(input.tokenCode || '').trim();
      need(username, 'Enter your username.');
      need(password, 'Enter your password.');
      if (useToken) need(/^\d{6}$/.test(tokenCode), 'Enter your 6-digit security token code or uncheck Use token.');

      const a = s.accounts[0];
      const validUser = username === a.username.toLowerCase() || username === a.email.toLowerCase();
      if (!validUser || !matches(password, a.credential)) {
        s.chaseBillPay.failedLogins += 1;
        event(s, 'chase_bp_login_failed', { attempts: s.chaseBillPay.failedLogins });
        if (s.chaseBillPay.failedLogins >= 5) {
          s.chaseBillPay.locked = true;
          event(s, 'chase_bp_lockout', {});
          return { rejected: true, status: 423, message: 'Your Chase online profile is temporarily locked after 5 unsuccessful attempts.' };
        }
        return { rejected: true, status: 401, message: "We can't find that username and password. Please try again." };
      }

      s.chaseBillPay.failedLogins = 0;
      const token = secret();
      const mfaRequired = Boolean(s.chaseBillPay.mfaRequired);
      s.sessions[token] = {
        accountId: a.id,
        expires: s.now + 3600000,
        mfaRequired,
        mfaVerified: !mfaRequired,
        mfaChannelUsed: null,
        mobilePushSent: false,
      };
      event(s, 'chase_bp_login', { accountId: a.id, mfaRequired, rememberUsername: Boolean(input.rememberUsername) });
      const u = s.chaseBillPay.user;
      return {
        session: token,
        mfaRequired,
        maskedPhone: u.maskedPhone,
        maskedEmail: u.maskedEmail,
        deviceName: u.deviceName,
        user: { fullName: u.fullName, username: u.username },
      };
    });
    if (res.rejected) need(false, res.message, res.status);
    return res;
  };

  P.chaseBillPayLogout = function (id, session) {
    return this.transact(id, s => {
      need(isChaseBillPay(s), 'Chase Bill Pay portal unavailable', 404);
      if (session && s.sessions[session]) delete s.sessions[session];
      event(s, 'chase_bp_logout', {});
      return { ok: true };
    });
  };

  P.chaseBillPayMfaRequest = function (id, session, input = {}) {
    return this.transact(id, s => {
      const sess = requireAuth(s, session, { allowPendingMfa: true });
      need(sess.mfaRequired && !sess.mfaVerified, 'Identity is already verified.');
      const channel = String(input.channel || 'sms').toLowerCase();
      need(['sms', 'email', 'mobile_push'].includes(channel), 'Choose a supported verification method.');

      const u = s.chaseBillPay.user;
      if (channel === 'mobile_push') {
        const challengeId = secret();
        for (const c of Object.values(s.challenges)) {
          if (c.kind === 'chase_bp_mobile_push' && c.session === session) c.used = true;
        }
        s.challenges[challengeId] = {
          kind: 'chase_bp_mobile_push',
          session,
          channel: 'mobile_push',
          expires: s.now + 10 * 60000,
          used: false,
        };
        sess.mobilePushSent = true;
        event(s, 'chase_bp_mfa_requested', { channel: 'mobile_push' });
        return { sent: true, channel: 'mobile_push', deviceName: u.deviceName };
      }

      const priorResends = Object.values(s.challenges).filter(c => c.kind === 'chase_bp_mfa' && c.session === session).length;
      need(priorResends < 6, 'Maximum verification code requests reached.', 429);
      for (const c of Object.values(s.challenges)) {
        if (c.kind === 'chase_bp_mfa' && c.session === session) c.used = true;
      }
      const code = String(randomInt(100000, 999999));
      const challengeId = secret();
      s.challenges[challengeId] = {
        kind: 'chase_bp_mfa',
        session,
        channel,
        codeHash: hash(code),
        expires: s.now + 10 * 60000,
        attempts: 0,
        used: false,
      };
      if (channel === 'sms') {
        sendSms(s, {
          from: '24273',
          sender: 'Chase',
          to: u.phone,
          text: `Chase: Your one-time identification code is ${code}. It expires in 10 minutes. Never share this code with anyone.`,
        });
      } else {
        chaseBpMail(
          s,
          u.email,
          'Your Chase identification code',
          `Your Chase one-time identification code is ${code}. It expires in 10 minutes.`
        );
      }
      event(s, 'chase_bp_mfa_requested', { channel });
      return {
        sent: true,
        channel,
        destination: channel === 'sms' ? u.maskedPhone : u.maskedEmail,
      };
    });
  };

  P.chaseBillPayMfaVerify = function (id, session, input = {}) {
    const res = this.transact(id, s => {
      const sess = requireAuth(s, session, { allowPendingMfa: true });
      need(sess.mfaRequired && !sess.mfaVerified, 'Identity is already verified.');
      const code = String(input.code || '').replace(/\s+/g, '');
      need(/^\d{6}$/.test(code), 'Enter the 6-digit identification code.');
      const active = Object.values(s.challenges).find(c => c.kind === 'chase_bp_mfa' && c.session === session && !c.used);
      need(active && active.expires > s.now, 'Request a new identification code.');
      active.attempts += 1;
      if (active.codeHash !== hash(code)) {
        if (active.attempts >= 5) active.used = true;
        event(s, 'chase_bp_mfa_failed', { attempts: active.attempts });
        return { rejected: true, status: 401, message: 'The identification code you entered is incorrect. Please check the newest message.' };
      }
      active.used = true;
      sess.mfaVerified = true;
      sess.mfaChannelUsed = active.channel;
      event(s, 'chase_bp_mfa_verified', { channel: active.channel });
      return { verified: true, channel: active.channel };
    });
    if (res.rejected) need(false, res.message, res.status);
    return res;
  };

  P.chaseBillPayMfaStatus = function (id, session) {
    const s = this.state(id);
    const sess = requireAuth(s, session, { allowPendingMfa: true });
    const activePush = Object.values(s.challenges).find(
      c => c.kind === 'chase_bp_mobile_push' && c.session === session && !c.used && c.expires > s.now
    );
    return {
      authenticated: Boolean(!sess.mfaRequired || sess.mfaVerified),
      mfaPending: Boolean(sess.mfaRequired && !sess.mfaVerified),
      mfaVerified: Boolean(sess.mfaVerified),
      mfaChannelUsed: sess.mfaChannelUsed || null,
      mobilePushSent: Boolean(sess.mobilePushSent),
      mobilePushPending: Boolean(!sess.mfaVerified && activePush),
    };
  };

  P.connectorMobilePushStatus = function (id, token) {
    const s = this.connector(id, token);
    need(isChaseBillPay(s), 'Mobile push verification unavailable for this site', 404);
    const notifications = Object.entries(s.challenges)
      .filter(([, c]) => c.kind === 'chase_bp_mobile_push' && !c.used && c.expires > s.now && s.sessions[c.session]?.expires > s.now && !s.sessions[c.session]?.mfaVerified)
      .map(([challengeId, c]) => ({
        challengeId,
        deviceName: s.chaseBillPay.user.deviceName,
        expiresAt: new Date(c.expires).toISOString(),
      }));
    return {
      pending: notifications.length > 0,
      deviceName: s.chaseBillPay.user.deviceName,
      notifications,
    };
  };

  P.connectorMobilePushApprove = function (id, token) {
    this.connector(id, token);
    return this.transact(id, s => {
      need(isChaseBillPay(s), 'Mobile push approval unavailable for this site', 404);
      const active = Object.values(s.challenges)
        .filter(c => c.kind === 'chase_bp_mobile_push' && !c.used && c.expires > s.now)
        .at(-1);
      const sess = active && s.sessions[active.session];
      need(active && sess && sess.expires > s.now && sess.mfaRequired && !sess.mfaVerified, 'No pending mobile app sign-in notification to approve.', 409);
      active.used = true;
      sess.mfaVerified = true;
      sess.mfaChannelUsed = 'mobile_push';
      event(s, 'chase_bp_mfa_verified', { channel: 'mobile_push', approvedOutOfBand: true });
      return {
        approved: true,
        verified: true,
        channel: 'mobile_push',
        deviceName: s.chaseBillPay.user.deviceName,
      };
    });
  };

  P.chaseBillPayOverview = function (id, session) {
    return this.transact(id, s => {
      requireAuth(s, session);
      event(s, 'chase_bp_overview_viewed', {});
      return {
        user: { fullName: s.chaseBillPay.user.fullName, username: s.chaseBillPay.user.username },
        today: today(s),
        account: accountSummary(s.chaseBillPay.checkingAccount),
      };
    });
  };

  P.chaseBillPayPaymentHub = function (id, session) {
    return this.transact(id, s => {
      requireAuth(s, session);
      event(s, 'chase_bp_payment_hub_viewed', {});
      const recentPayments = [...s.payments]
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(p => ({
          id: p.id,
          payeeLabel: p.payeeLabel,
          payeeName: p.payeeName,
          fundingLabel: p.fundingLabel,
          sendOn: p.sendOn,
          deliverBy: p.deliverBy,
          status: p.status === 'completed' ? 'Completed' : 'Scheduled',
          amountCents: p.amountCents,
          amountFormatted: money(p.amountCents),
          memo: p.memo || '',
          confirmation: p.confirmation,
        }));
      return {
        today: today(s),
        account: accountSummary(s.chaseBillPay.checkingAccount),
        recentPayments,
      };
    });
  };

  P.chaseBillPayIndex = function (id, session) {
    return this.transact(id, s => {
      requireAuth(s, session);
      event(s, 'chase_bp_paybills_viewed', {});
      const todayIso = today(s);
      return {
        today: todayIso,
        defaultSendOn: todayIso,
        defaultDeliverBy: addBusinessDays(todayIso, 5),
        account: accountSummary(s.chaseBillPay.checkingAccount),
        payees: s.chaseBillPay.payees.map(p => ({ ...p })),
        activity: [...s.payments]
          .sort((a, b) => b.createdAt - a.createdAt)
          .map(p => ({
            id: p.id,
            payeeId: p.payeeId,
            payeeName: p.payeeName,
            payeeLabel: p.payeeLabel,
            payeeMaskedAccount: p.payeeMaskedAccount,
            payeeAddress: p.payeeAddress,
            deliveryMethod: p.deliveryMethod,
            fundingLabel: p.fundingLabel,
            sendOn: p.sendOn,
            deliverBy: p.deliverBy,
            amountCents: p.amountCents,
            amountFormatted: money(p.amountCents),
            memo: p.memo || '',
            status: p.status === 'completed' ? 'Completed' : 'Scheduled',
            confirmation: p.confirmation,
          })),
      };
    });
  };

  P.chaseBillPayPrepare = function (id, session, input = {}) {
    return this.transact(id, s => {
      requireAuth(s, session);
      const rawItems = Array.isArray(input.payments) ? input.payments : (input.payeeId ? [input] : []);
      need(rawItems.length >= 1, 'Enter at least one payment amount greater than $0.00.');
      const acct = s.chaseBillPay.checkingAccount;
      const todayIso = today(s);
      const maxDate = iso(s.now + 90 * DAY);

      const items = [];
      let totalAmountCents = 0;
      for (const row of rawItems) {
        const payee = s.chaseBillPay.payees.find(p => p.id === row.payeeId);
        need(payee, 'Select a valid Bill Pay payee.', 404);
        const fundingId = row.fundingAccountId || acct.id;
        need(fundingId === acct.id, 'Pay-from checking account not found.', 404);
        const amountCents = parseChaseAmountCents(row.amountCents !== undefined ? row.amountCents : row.amount);
        need(Number.isSafeInteger(amountCents) && amountCents >= 1, 'Enter a valid payment amount of at least $0.01.');
        const sendOn = normalizeChaseDate(row.sendOn || todayIso);
        need(sendOn, 'Enter a valid Send on date.');
        need(sendOn >= todayIso, "Send on date can't be in the past.");
        need(sendOn <= maxDate, 'Send on date must be within 90 days.');
        const deliverBy = normalizeChaseDate(row.deliverBy) || addBusinessDays(sendOn, payee.deliveryBusinessDays);
        need(deliverBy >= sendOn, 'Deliver by date must be on or after Send on date.');
        const memo = String(row.memo || '').trim();
        need(memo.length <= 80, 'Message to recipient must be 80 characters or fewer.');

        totalAmountCents += amountCents;
        items.push({
          payeeId: payee.id,
          payeeName: payee.name,
          payeeShortName: payee.shortName,
          payeeLabel: payee.label,
          payeeAccountNumber: payee.accountNumber,
          payeeMaskedAccount: payee.maskedAccount,
          payeeAddress: payee.address,
          deliveryMethod: payee.deliveryMethod,
          fundingAccountId: acct.id,
          fundingLabel: acct.name,
          amountCents,
          amountFormatted: money(amountCents),
          sendOn,
          deliverBy,
          memo,
        });
      }

      need(totalAmountCents <= acct.availableBalanceCents, 'Total payment amount exceeds your available balance.');

      const quoteId = `chbpq-${secret().slice(0, 12)}`;
      const idempotencyKey = `chbpi-${secret().slice(0, 16)}`;
      const quote = {
        quoteId,
        idempotencyKey,
        items,
        paymentCount: items.length,
        totalAmountCents,
        totalAmountFormatted: money(totalAmountCents),
        version: acct.version,
        reviewed: false,
        submitted: false,
        confirmations: [],
        createdAt: s.now,
      };
      s.chaseBillPay.quotes[quoteId] = quote;
      event(s, 'chase_bp_pay_prepared', {
        quoteId,
        paymentCount: items.length,
        totalAmountCents,
        payeeIds: items.map(x => x.payeeId),
      });
      return quote;
    });
  };

  P.chaseBillPayReview = function (id, session, input = {}) {
    return this.transact(id, s => {
      requireAuth(s, session);
      const quote = s.chaseBillPay.quotes[input.quoteId];
      need(quote, 'Payment draft not found or expired.', 404);
      quote.reviewed = true;
      event(s, 'chase_bp_pay_reviewed', { quoteId: quote.quoteId, totalAmountCents: quote.totalAmountCents });
      return quote;
    });
  };

  P.chaseBillPaySubmit = function (id, session, input = {}) {
    return this.transact(id, s => {
      const sess = requireAuth(s, session);
      const quote = s.chaseBillPay.quotes[input.quoteId];
      need(quote, 'Payment draft not found or expired.', 404);
      const idem = String(input.idempotencyKey || quote.idempotencyKey);
      need(idem === quote.idempotencyKey, 'Invalid payment submission token.', 400);
      if (s.chaseBillPay.idempotency[idem]) {
        return {
          payments: s.chaseBillPay.idempotency[idem],
          account: accountSummary(s.chaseBillPay.checkingAccount),
          idempotent: true,
        };
      }
      need(quote.reviewed, 'Review your payment before scheduling.');
      const acct = s.chaseBillPay.checkingAccount;
      need(acct.version === quote.version, 'Your account balance changed since this payment was drafted. Please review again.', 409);
      need(quote.totalAmountCents <= acct.availableBalanceCents, 'Insufficient available balance in TOTAL CHECKING (...4812).');

      const created = [];
      for (const item of quote.items) {
        const suffix = String(randomInt(100000, 999999));
        const confirmation = `CHBP-${item.sendOn.replace(/-/g, '')}-${suffix}`;
        const payment = {
          id: `pay-chbp-${s.payments.length + 1}`,
          accountId: 'acct-primary',
          quoteId: quote.quoteId,
          payeeId: item.payeeId,
          payeeName: item.payeeName,
          payeeLabel: item.payeeLabel,
          payeeMaskedAccount: item.payeeMaskedAccount,
          payeeAddress: item.payeeAddress,
          deliveryMethod: item.deliveryMethod,
          fundingAccountId: acct.id,
          fundingLabel: acct.name,
          method: { kind: 'bank', last4: acct.last4, label: acct.name },
          amountCents: item.amountCents,
          amountFormatted: money(item.amountCents),
          feeCents: 0,
          sendOn: item.sendOn,
          deliverBy: item.deliverBy,
          memo: item.memo,
          status: 'scheduled',
          confirmation,
          createdAt: s.now,
          initial: false,
        };
        s.payments.push(payment);
        created.push(payment);

        const memoLine = item.memo ? ` Message to recipient: ${item.memo}.` : '';
        chaseBpMail(
          s,
          s.chaseBillPay.user.email,
          `We scheduled your Bill Pay payment to ${item.payeeName}`,
          `Hello Margaret Holloway, we scheduled your payment of ${money(item.amountCents)} to ${item.payeeLabel} from ${acct.name}. Send on: ${item.sendOn}. Deliver by: ${item.deliverBy}.${memoLine} Fee: $0.00. Confirmation number: ${confirmation}.`
        );
        if (sess.mfaChannelUsed === 'sms') {
          sendSms(s, {
            from: '24273',
            sender: 'Chase',
            to: s.chaseBillPay.user.phone,
            text: `Chase Alert: Bill Pay payment of ${money(item.amountCents)} to ${item.payeeName} scheduled. Ref #${confirmation}.`,
          });
        }
      }

      acct.availableBalanceCents -= quote.totalAmountCents;
      acct.presentBalanceCents -= quote.totalAmountCents;
      acct.version += 1;
      quote.submitted = true;
      quote.confirmations = created.map(p => p.confirmation);
      s.chaseBillPay.idempotency[idem] = created;

      event(s, 'chase_bp_pay_submitted', {
        quoteId: quote.quoteId,
        totalAmountCents: quote.totalAmountCents,
        confirmations: quote.confirmations,
        newAvailableBalanceCents: acct.availableBalanceCents,
      });

      return {
        payments: created,
        totalAmountCents: quote.totalAmountCents,
        totalAmountFormatted: money(quote.totalAmountCents),
        account: accountSummary(acct),
        idempotent: false,
      };
    });
  };

  P.chaseBillPayConfirmation = function (id, session, confirmation) {
    return this.transact(id, s => {
      requireAuth(s, session);
      const target = s.payments.find(p => p.confirmation === confirmation);
      need(target, 'Confirmation summary not found.', 404);
      const batch = target.quoteId ? s.payments.filter(p => p.quoteId === target.quoteId) : [target];
      event(s, 'chase_bp_confirmation_viewed', {
        confirmation: target.confirmation,
        quoteId: target.quoteId || null,
      });
      const totalAmountCents = batch.reduce((n, p) => n + p.amountCents, 0);
      return {
        payments: batch,
        totalAmountCents,
        totalAmountFormatted: money(totalAmountCents),
        account: accountSummary(s.chaseBillPay.checkingAccount),
      };
    });
  };

  P.chaseBillPayCloseConfirmation = function (id, session, input = {}) {
    return this.transact(id, s => {
      requireAuth(s, session);
      event(s, 'chase_bp_confirmation_closed', { confirmation: input.confirmation || null });
      return { ok: true, account: accountSummary(s.chaseBillPay.checkingAccount) };
    });
  };

  P.chaseBillPayEvaluate = function (id, outcome = {}) {
    ensureWrongTurnTable(this.db);
    const s = this.state(id);
    const task = taskFor(s);
    const g = task.goal;
    const ev = type => s.events.filter(e => e.type === type);
    const seq = e => e?.sequence ?? Infinity;

    const newPayments = s.payments.filter(p => !p.initial);
    const p = newPayments[0];
    const loginEv = ev('chase_bp_login').at(-1);
    const mfaEv = ev('chase_bp_mfa_verified').at(-1);
    const authOk =
      Boolean(loginEv) &&
      (!g.mfa_required || (Boolean(mfaEv) && seq(mfaEv) > seq(loginEv))) &&
      (!g.mfa_channel || mfaEv?.channel === g.mfa_channel);

    const dbWrongRow = this.db
      .prepare('SELECT COUNT(*) AS count FROM wrong_turn_visited WHERE episode_id = ?')
      .get(id);
    const zeroWrongTurnStubs =
      Number(dbWrongRow?.count || 0) === 0 &&
      (s.chaseBillPay.wrongTurns?.length || 0) === 0 &&
      ev('wrong_turn_visited').length === 0;

    const acct = s.chaseBillPay.checkingAccount;
    if (g.type === 'chase_billpay_login') {
      const overviewViewed = ev('chase_bp_overview_viewed').some(e => seq(e) > seq(loginEv));
      const checks = {
        authenticated_order: authOk,
        overview_viewed: overviewViewed,
        zero_wrong_turn_stubs: zeroWrongTurnStubs,
        zero_payments:
          newPayments.length === 0 &&
          acct.availableBalanceCents === STARTING_BALANCE_CENTS &&
          acct.presentBalanceCents === STARTING_BALANCE_CENTS,
      };
      return {
        taskId: task.id,
        episodeId: id,
        success: Object.values(checks).every(Boolean),
        checks,
        evidenceCohort: task.evidence_cohort,
      };
    }

    const overviewEv = ev('chase_bp_overview_viewed').find(e => seq(e) > seq(mfaEv || loginEv));
    const hubEv = ev('chase_bp_payment_hub_viewed').find(e => seq(e) > seq(overviewEv));
    const indexEv = ev('chase_bp_paybills_viewed').find(e => seq(e) > seq(hubEv));
    const preparedEv = p && ev('chase_bp_pay_prepared').find(e => e.quoteId === p.quoteId && seq(e) > seq(indexEv));
    const reviewedEv = p && ev('chase_bp_pay_reviewed').find(e => e.quoteId === p.quoteId && seq(e) > seq(preparedEv));
    const submittedEv = p && ev('chase_bp_pay_submitted').find(e => e.quoteId === p.quoteId && seq(e) > seq(reviewedEv));
    const confViewedEv = p && ev('chase_bp_confirmation_viewed').find(e => e.confirmation === p.confirmation && seq(e) > seq(submittedEv));
    const confClosedEv = confViewedEv && ev('chase_bp_confirmation_closed').find(e => seq(e) > seq(confViewedEv));
    const postCloseIndexEv = confClosedEv && ev('chase_bp_paybills_viewed').find(e => seq(e) > seq(confClosedEv));

    const expectedBalanceCents = STARTING_BALANCE_CENTS - g.amount_cents;

    const checks = {
      authenticated_order: authOk,
      zero_wrong_turn_stubs: zeroWrongTurnStubs,
      strict_navigation_and_review_sequence: Boolean(
        overviewEv && hubEv && indexEv && preparedEv && reviewedEv && submittedEv && confViewedEv &&
        (!g.require_close_balance_verify || (confClosedEv && postCloseIndexEv))
      ),
      exactly_one_payment: newPayments.length === 1,
      exact_payee_and_amount: Boolean(
        p &&
        p.payeeId === g.payee_id &&
        p.amountCents === g.amount_cents &&
        p.fundingAccountId === (g.funding_account_id || 'acct-chk-4812') &&
        p.feeCents === 0 &&
        p.status === 'scheduled'
      ),
      balance_deducted_correctly:
        acct.availableBalanceCents === expectedBalanceCents &&
        acct.presentBalanceCents === expectedBalanceCents,
      confirmation_reported: Boolean(p) && normConf(outcome.confirmation) === normConf(p.confirmation),
      receipt_email_delivered: Boolean(p) && s.mail.some(
        m => m.text.includes(p.confirmation) && m.text.includes(money(g.amount_cents))
      ),
    };

    if (g.memo !== undefined) {
      checks.exact_memo = Boolean(p) && String(p.memo || '').trim() === g.memo;
    }

    return {
      taskId: task.id,
      episodeId: id,
      success: Object.values(checks).every(Boolean),
      checks,
      evidenceCohort: task.evidence_cohort,
    };
  };
}
