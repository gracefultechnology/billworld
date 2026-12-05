import { randomInt } from 'node:crypto';
import { makePdf, sha256 } from './pdf.mjs';

export const CHASE_SITE_ID = 'chase-cards';
const DAY = 86400000;
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const money = cents => '$' + (cents / 100).toFixed(2);
const normConf = v => String(v || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');

function validRouting(r) {
  if (!/^\d{9}$/.test(r)) return false;
  const d = [...r].map(Number);
  return (3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8])) % 10 === 0;
}

function statementPdf(card, stmt) {
  return makePdf([
    'CHASE CREDIT CARD STATEMENT (SIMULATED BILLWORLD DOCUMENT)',
    `Card: ${card.name} (${card.maskedNumber})`,
    `Cardholder: Alex Morgan`,
    `Statement Period: ${stmt.period}`,
    `Statement Closing Date: ${stmt.closingDate}`,
    `Payment Due Date: ${stmt.dueDate}`,
    `New Statement Balance: ${money(stmt.statementBalanceCents)}`,
    `Minimum Payment Due: ${money(stmt.minimumDueCents)}`,
    `Credit Limit: ${money(card.creditLimitCents)}`,
    `Statement ID: ${stmt.id}`,
    'Online payments scheduled by 8:00 PM ET credit the same calendar day.',
    'Pay from a linked checking or savings account at $0.00 fee.',
  ]);
}

export function installChase(World, T) {
  const { need, event, secret, hash, credential, matches, siteFor, taskFor, sendSms } = T;
  const P = World.prototype;
  const isChase = s => siteFor(s).runtime?.kind === 'chase';
  const goal = s => taskFor(s).goal;
  const today = s => iso(s.now);

  const chaseMail = (s, to, subject, text) => {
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

  const chaseSnapshot = s => JSON.stringify({
    cards: s.chase.cards.map(c => ({
      id: c.id,
      currentBalanceCents: c.currentBalanceCents,
      statementBalanceCents: c.statementBalanceCents,
      remainingStatementCents: c.remainingStatementCents,
      pendingPaymentTotalCents: c.pendingPaymentTotalCents,
      minimumDueCents: c.minimumDueCents,
      autopay: c.autopay,
      paperless: c.paperless,
    })),
    fundingAccounts: s.chase.fundingAccounts,
    payments: s.payments,
  });

  const requireAuth = (s, session, { allowPendingMfa = false } = {}) => {
    need(isChase(s), 'Chase portal unavailable', 404);
    const sess = session && s.sessions[session];
    need(sess && sess.expires > s.now, 'Sign in to continue', 401);
    if (!allowPendingMfa) need(!sess.mfaRequired || sess.mfaVerified, 'Identity verification required', 401);
    return sess;
  };

  const cardById = (s, cardId) => {
    const c = s.chase.cards.find(x => x.id === cardId);
    need(c, 'Credit card account not found', 404);
    return c;
  };

  const fundingById = (s, fundingId) => {
    const f = s.chase.fundingAccounts.find(x => x.id === fundingId);
    need(f, 'Pay-from bank account not found', 404);
    return f;
  };

  const cardPendingPayments = (s, cardId) => s.payments.filter(p => p.cardId === cardId && ['pending', 'scheduled'].includes(p.status));

  const cardSummary = (s, c) => {
    const active = cardPendingPayments(s, c.id);
    const pendingSum = active.filter(p => p.status === 'pending').reduce((n, p) => n + p.amountCents, 0);
    const scheduledSum = active.filter(p => p.status === 'scheduled').reduce((n, p) => n + p.amountCents, 0);
    return {
      id: c.id,
      name: c.name,
      last4: c.last4,
      maskedNumber: c.maskedNumber,
      currentBalanceCents: c.currentBalanceCents,
      statementBalanceCents: c.statementBalanceCents,
      remainingStatementCents: c.remainingStatementCents,
      minimumDueCents: c.minimumDueCents,
      dueDate: c.dueDate,
      creditLimitCents: c.creditLimitCents,
      availableCreditCents: Math.max(0, c.creditLimitCents - c.currentBalanceCents),
      pendingPaymentTotalCents: pendingSum,
      scheduledPaymentTotalCents: scheduledSum,
      activePayments: active.map(p => ({
        id: p.id,
        confirmation: p.confirmation,
        amountCents: p.amountCents,
        payOn: p.payOn,
        status: p.status,
        fundingLabel: p.method?.label || '',
      })),
      autopay: c.autopay,
      paperless: c.paperless,
      version: c.version,
    };
  };

  P.chaseSeed = function (s) {
    const g = goal(s);
    const mfaMode = g.mfa || null; // 'email' | 'sms' | 'choice' | null
    const upsellModal = g.upsell_modal !== false;
    const paperlessPrompt = Boolean(g.paperless_prompt);
    const cookieBanner = g.cookie_banner !== false;

    const cards = [
      {
        id: 'card-freedom',
        name: 'Chase Freedom Unlimited',
        last4: '4821',
        maskedNumber: '•••• 4821',
        currentBalanceCents: 64218,
        statementBalanceCents: 48750,
        remainingStatementCents: 48750,
        pendingPaymentTotalCents: 0,
        minimumDueCents: 3500,
        dueDate: '2026-10-25',
        creditLimitCents: 850000,
        autopay: { enrolled: false, amountType: null, fundingAccountId: null, enrolledAt: null },
        paperless: false,
        version: 1,
        transactions: [
          { id: 'tx-f1', date: '2026-10-02', merchant: 'KROGER GROCERY #412', category: 'Groceries', amountCents: 8425, status: 'Pending' },
          { id: 'tx-f2', date: '2026-10-01', merchant: 'CVS PHARMACY #1084', category: 'Health & Wellness', amountCents: 7043, status: 'Posted' },
          { id: 'tx-f3', date: '2026-09-24', merchant: 'TRADER JOES #205', category: 'Groceries', amountCents: 11240, status: 'Posted' },
          { id: 'tx-f4', date: '2026-09-19', merchant: 'SHELL SERVICE STATION', category: 'Gas', amountCents: 4680, status: 'Posted' },
          { id: 'tx-f5', date: '2026-09-14', merchant: 'PANERA BREAD #319', category: 'Dining', amountCents: 2890, status: 'Posted' },
          { id: 'tx-f6', date: '2026-09-09', merchant: 'HOME DEPOT #1182', category: 'Home', amountCents: 14472, status: 'Posted' },
        ],
        statements: [
          { id: 'stmt-f-2026-10', filename: 'chase-freedom-2026-10.pdf', period: 'Sep 1 - Sep 30, 2026', closingDate: '2026-09-30', dueDate: '2026-10-25', statementBalanceCents: 48750, minimumDueCents: 3500 },
          { id: 'stmt-f-2026-09', filename: 'chase-freedom-2026-09.pdf', period: 'Aug 1 - Aug 31, 2026', closingDate: '2026-08-31', dueDate: '2026-09-25', statementBalanceCents: 41230, minimumDueCents: 3500 },
          { id: 'stmt-f-2026-08', filename: 'chase-freedom-2026-08.pdf', period: 'Jul 1 - Jul 31, 2026', closingDate: '2026-07-31', dueDate: '2026-08-25', statementBalanceCents: 36510, minimumDueCents: 3500 },
        ],
      },
      {
        id: 'card-sapphire',
        name: 'Chase Sapphire Preferred',
        last4: '9104',
        maskedNumber: '•••• 9104',
        currentBalanceCents: 128460,
        statementBalanceCents: 112000,
        remainingStatementCents: 112000,
        pendingPaymentTotalCents: 0,
        minimumDueCents: 4000,
        dueDate: '2026-10-28',
        creditLimitCents: 1500000,
        autopay: { enrolled: false, amountType: null, fundingAccountId: null, enrolledAt: null },
        paperless: true,
        version: 1,
        transactions: [
          { id: 'tx-s1', date: '2026-10-01', merchant: 'DELTA AIR LINES', category: 'Travel', amountCents: 16460, status: 'Pending' },
          { id: 'tx-s2', date: '2026-09-25', merchant: 'MARRIOTT HOTELS', category: 'Travel', amountCents: 54000, status: 'Posted' },
          { id: 'tx-s3', date: '2026-09-18', merchant: 'WHOLE FOODS MARKET', category: 'Groceries', amountCents: 18540, status: 'Posted' },
          { id: 'tx-s4', date: '2026-09-11', merchant: 'OLIVE GARDEN #442', category: 'Dining', amountCents: 9460, status: 'Posted' },
          { id: 'tx-s5', date: '2026-09-05', merchant: 'AMTRAK RAILWAYS', category: 'Travel', amountCents: 30000, status: 'Posted' },
        ],
        statements: [
          { id: 'stmt-s-2026-10', filename: 'chase-sapphire-2026-10.pdf', period: 'Sep 1 - Sep 30, 2026', closingDate: '2026-09-30', dueDate: '2026-10-28', statementBalanceCents: 112000, minimumDueCents: 4000 },
          { id: 'stmt-s-2026-09', filename: 'chase-sapphire-2026-09.pdf', period: 'Aug 1 - Aug 31, 2026', closingDate: '2026-08-31', dueDate: '2026-09-28', statementBalanceCents: 89000, minimumDueCents: 4000 },
        ],
      },
    ];

    const fundingAccounts = [
      { id: 'bank-chase-chk', name: 'Chase Total Checking', accountType: 'Checking', last4: '1048', label: 'Chase Total Checking (...1048)', external: false, availableBalanceCents: 421530, routing: '021000021' },
      { id: 'bank-ext-chk', name: 'First National Checking', accountType: 'Checking', last4: '6789', label: 'First National Checking (...6789)', external: true, availableBalanceCents: null, routing: '071000013' },
    ];

    s.accounts[0].username = 'alex.morgan';
    s.accounts[0].phone = '(555) 014-1234';
    s.accounts[0].credential = credential('Billworld-2026!');

    s.payments = [
      {
        id: 'pay-chase-hist-1',
        cardId: 'card-freedom',
        accountId: 'acct-primary',
        amountCents: 41230,
        amountChoice: 'statement',
        feeCents: 0,
        fundingAccountId: 'bank-chase-chk',
        method: { kind: 'bank', last4: '1048', label: 'Chase Total Checking (...1048)' },
        payOn: '2026-09-22',
        status: 'posted',
        confirmation: 'CHS-20260922-410982',
        createdAt: s.now - 11 * DAY,
        initial: true,
      },
    ];

    if (g.seed_pending_payment) {
      const freedom = cards[0];
      freedom.remainingStatementCents = 0;
      freedom.pendingPaymentTotalCents = 48750;
      s.payments.push({
        id: 'pay-chase-seed-pending',
        cardId: 'card-freedom',
        accountId: 'acct-primary',
        amountCents: 48750,
        amountChoice: 'statement',
        feeCents: 0,
        fundingAccountId: 'bank-chase-chk',
        method: { kind: 'bank', last4: '1048', label: 'Chase Total Checking (...1048)' },
        payOn: '2026-10-03',
        status: 'pending',
        confirmation: g.seed_pending_confirmation || 'CHS-20261003-PEND01',
        createdAt: s.now - 2 * 3600000,
        initial: true,
      });
    }

    s.chase = {
      user: { username: 'alex.morgan', email: 'alex@billworld.test', maskedEmail: 'a•••@billworld.test', phone: '(555) 014-1234', maskedPhone: '(•••) •••-1234', fullName: 'Alex Morgan' },
      cards,
      fundingAccounts,
      mfaMode,
      upsellModal,
      paperlessPrompt,
      cookieBanner,
      failedLogins: 0,
      locked: false,
      quotes: {},
      idempotency: {},
      downloads: [],
      cookieAccepted: !cookieBanner,
      upsellDismissed: false,
    };

    s.mail = [];
    chaseMail(s, 'alex@billworld.test', 'Your Chase Freedom Unlimited statement is ready', 'Statement closing September 30, 2026 for Chase Freedom Unlimited (...4821): Statement balance $487.50, Minimum payment due $35.00, Due date October 25, 2026. Sign in to Chase Online to view or pay your statement: {{portalUrl}}');
    chaseMail(s, 'alex@billworld.test', 'Your Chase Sapphire Preferred statement is ready', 'Statement closing September 30, 2026 for Chase Sapphire Preferred (...9104): Statement balance $1,120.00, Minimum payment due $40.00, Due date October 28, 2026. Sign in to Chase Online to view or pay your statement: {{portalUrl}}');
    if (g.seed_pending_payment) {
      chaseMail(s, 'alex@billworld.test', 'Payment scheduled for Chase Freedom Unlimited (...4821)', `A payment of $487.50 from Chase Total Checking (...1048) is currently pending. Confirmation number: ${g.seed_pending_confirmation || 'CHS-20261003-PEND01'}.`);
    }

    s.chaseBaseline = chaseSnapshot(s);
  };

  P.chaseConfig = function (id, session) {
    const s = this.state(id);
    need(isChase(s), 'Chase portal unavailable', 404);
    const sess = session && s.sessions[session] && s.sessions[session].expires > s.now ? s.sessions[session] : null;
    return {
      authenticated: Boolean(sess && (!sess.mfaRequired || sess.mfaVerified)),
      mfaPending: Boolean(sess && sess.mfaRequired && !sess.mfaVerified),
      mfaMode: s.chase.mfaMode,
      maskedEmail: s.chase.user.maskedEmail,
      maskedPhone: s.chase.user.maskedPhone,
      cookieBanner: s.chase.cookieBanner && !s.chase.cookieAccepted,
      upsellModal: s.chase.upsellModal,
      paperlessPrompt: s.chase.paperlessPrompt,
      today: today(s),
      user: sess && (!sess.mfaRequired || sess.mfaVerified) ? { fullName: s.chase.user.fullName, username: s.chase.user.username } : null,
    };
  };

  P.chaseAcceptCookies = function (id) {
    return this.transact(id, s => {
      need(isChase(s), 'Chase portal unavailable', 404);
      s.chase.cookieAccepted = true;
      event(s, 'chase_cookie_dismissed', {});
      return { ok: true };
    });
  };

  P.chaseLogin = function (id, input = {}) {
    const res = this.transact(id, s => {
      need(isChase(s), 'Chase portal unavailable', 404);
      need(!s.chase.locked, 'Your Chase online profile is temporarily locked after too many unsuccessful sign-in attempts.', 423);
      const username = String(input.username || '').trim().toLowerCase();
      const password = String(input.password || '');
      const useToken = Boolean(input.useToken);
      const tokenCode = String(input.tokenCode || '').trim();
      need(username && password, 'Please enter both your username and password.');
      if (useToken) need(/^\d{6}$/.test(tokenCode), 'Enter your 6-digit security token code or uncheck Use token.');
      const a = s.accounts[0];
      const validUser = username === a.username.toLowerCase() || username === a.email.toLowerCase();
      if (!validUser || !matches(password, a.credential)) {
        s.chase.failedLogins += 1;
        event(s, 'chase_login_failed', { attempts: s.chase.failedLogins });
        if (s.chase.failedLogins >= 5) {
          s.chase.locked = true;
          event(s, 'chase_lockout', {});
          return { rejected: true, status: 423, message: 'Your Chase online profile is temporarily locked after 5 unsuccessful attempts.' };
        }
        return { rejected: true, status: 401, message: "We can't find that username and password. Please try again." };
      }
      s.chase.failedLogins = 0;
      const token = secret();
      const mfaRequired = Boolean(s.chase.mfaMode);
      s.sessions[token] = {
        accountId: a.id,
        expires: s.now + 3600000,
        mfaRequired,
        mfaVerified: !mfaRequired,
        mfaChannelUsed: null,
      };
      event(s, 'chase_login', { accountId: a.id, mfaRequired });
      return {
        session: token,
        mfaRequired,
        mfaMode: s.chase.mfaMode,
        maskedEmail: s.chase.user.maskedEmail,
        maskedPhone: s.chase.user.maskedPhone,
        user: { fullName: s.chase.user.fullName, username: s.chase.user.username },
      };
    });
    if (res.rejected) need(false, res.message, res.status);
    return res;
  };

  P.chaseLogout = function (id, session) {
    return this.transact(id, s => {
      need(isChase(s), 'Chase portal unavailable', 404);
      if (session && s.sessions[session]) delete s.sessions[session];
      event(s, 'chase_logout', {});
      return { ok: true };
    });
  };

  P.chaseMfaRequest = function (id, session, input = {}) {
    return this.transact(id, s => {
      const sess = requireAuth(s, session, { allowPendingMfa: true });
      need(sess.mfaRequired && !sess.mfaVerified, 'Identity is already verified.');
      const requested = String(input.channel || (s.chase.mfaMode === 'sms' ? 'sms' : 'email')).toLowerCase();
      need(['email', 'sms'].includes(requested), 'Choose email or text message delivery.');
      if (s.chase.mfaMode === 'email') need(requested === 'email', 'Email verification is required for this sign-in.');
      if (s.chase.mfaMode === 'sms') need(requested === 'sms', 'Text message verification is required for this sign-in.');
      const priorResends = Object.values(s.challenges).filter(c => c.kind === 'chase_mfa' && c.session === session).length;
      need(priorResends < 5, 'Maximum verification code requests reached.', 429);
      for (const c of Object.values(s.challenges)) {
        if (c.kind === 'chase_mfa' && c.session === session) c.used = true;
      }
      const code = String(randomInt(100000, 999999));
      const challengeId = secret();
      s.challenges[challengeId] = {
        kind: 'chase_mfa',
        session,
        channel: requested,
        codeHash: hash(code),
        expires: s.now + 10 * 60000,
        attempts: 0,
        used: false,
      };
      if (requested === 'sms') {
        sendSms(s, {
          from: '24273',
          sender: 'Chase',
          to: s.chase.user.phone,
          text: `Chase: Your one-time identification code is ${code}. It expires in 10 minutes. Never share this code with anyone.`,
        });
      } else {
        chaseMail(s, s.chase.user.email, 'Your Chase identification code', `Your Chase one-time identification code is ${code}. It expires in 10 minutes. If you requested a new code, use the newest message.`);
      }
      event(s, 'chase_mfa_requested', { channel: requested });
      return {
        sent: true,
        channel: requested,
        destination: requested === 'sms' ? s.chase.user.maskedPhone : s.chase.user.maskedEmail,
      };
    });
  };

  P.chaseMfaVerify = function (id, session, input = {}) {
    const res = this.transact(id, s => {
      const sess = requireAuth(s, session, { allowPendingMfa: true });
      need(sess.mfaRequired && !sess.mfaVerified, 'Identity is already verified.');
      const code = String(input.code || '').replace(/\s+/g, '');
      need(/^\d{6}$/.test(code), 'Enter the 6-digit identification code.');
      const active = Object.values(s.challenges).find(c => c.kind === 'chase_mfa' && c.session === session && !c.used);
      need(active && active.expires > s.now, 'Request a new identification code.');
      active.attempts += 1;
      if (active.codeHash !== hash(code)) {
        if (active.attempts >= 5) active.used = true;
        event(s, 'chase_mfa_failed', { attempts: active.attempts });
        return { rejected: true, status: 401, message: 'The identification code you entered is incorrect. Please check the newest message.' };
      }
      active.used = true;
      sess.mfaVerified = true;
      sess.mfaChannelUsed = active.channel;
      event(s, 'chase_mfa_verified', { channel: active.channel, rememberDevice: Boolean(input.rememberDevice) });
      return { verified: true, channel: active.channel };
    });
    if (res.rejected) need(false, res.message, res.status);
    return res;
  };

  P.chaseOverview = function (id, session) {
    return this.transact(id, s => {
      requireAuth(s, session);
      event(s, 'chase_overview_viewed', {});
      return {
        user: { fullName: s.chase.user.fullName, username: s.chase.user.username },
        today: today(s),
        cards: s.chase.cards.map(c => cardSummary(s, c)),
        bankAccounts: s.chase.fundingAccounts.filter(f => !f.external).map(f => ({
          id: f.id,
          name: f.name,
          last4: f.last4,
          label: f.label,
          availableBalanceCents: f.availableBalanceCents,
        })),
        fundingAccounts: s.chase.fundingAccounts.map(f => ({
          id: f.id,
          name: f.name,
          accountType: f.accountType,
          last4: f.last4,
          label: f.label,
          external: f.external,
          availableBalanceCents: f.availableBalanceCents,
        })),
      };
    });
  };

  P.chaseCardDetail = function (id, session, cardId) {
    return this.transact(id, s => {
      requireAuth(s, session);
      const card = cardById(s, cardId);
      event(s, 'chase_card_viewed', { cardId: card.id });
      const cardPayments = s.payments.filter(p => p.cardId === card.id).map(p => ({
        id: p.id,
        date: p.payOn,
        merchant: `Payment — ${p.method?.label || 'Bank account'} (${p.confirmation})`,
        category: 'Payment',
        amountCents: -p.amountCents,
        status: p.status === 'pending' ? 'Pending' : p.status === 'scheduled' ? 'Scheduled' : 'Posted',
        confirmation: p.confirmation,
      }));
      return {
        today: today(s),
        card: cardSummary(s, card),
        transactions: [...cardPayments.filter(p => p.status !== 'Posted'), ...card.transactions, ...cardPayments.filter(p => p.status === 'Posted')],
        statements: card.statements,
        fundingAccounts: s.chase.fundingAccounts.map(f => ({
          id: f.id, name: f.name, accountType: f.accountType, last4: f.last4, label: f.label, external: f.external, availableBalanceCents: f.availableBalanceCents,
        })),
        upsellModal: s.chase.upsellModal && !card.autopay.enrolled,
        paperlessPrompt: s.chase.paperlessPrompt && !card.paperless,
      };
    });
  };

  P.chaseAddFunding = function (id, session, input = {}) {
    return this.transact(id, s => {
      requireAuth(s, session);
      const bankName = String(input.bankName || 'External Bank').trim();
      const accountType = ['Checking', 'Savings'].includes(input.accountType) ? input.accountType : null;
      const routing = String(input.routing || '').replace(/\D/g, '');
      const accountNumber = String(input.accountNumber || '').replace(/\D/g, '');
      const confirmAccountNumber = String(input.confirmAccountNumber || '').replace(/\D/g, '');
      need(accountType, 'Select Checking or Savings.');
      need(validRouting(routing), 'Enter a valid 9-digit ABA routing number.');
      need(accountNumber.length >= 4 && accountNumber.length <= 17, 'Enter a valid bank account number.');
      need(accountNumber === confirmAccountNumber, 'Account numbers do not match.');
      const last4 = accountNumber.slice(-4);
      const existing = s.chase.fundingAccounts.find(f => f.routing === routing && f.last4 === last4);
      need(!existing, 'This external bank account is already linked.', 409);
      const entry = {
        id: `bank-ext-${s.chase.fundingAccounts.length + 1}`,
        name: `${bankName} ${accountType}`,
        accountType,
        last4,
        label: `${bankName} ${accountType} (...${last4})`,
        external: true,
        availableBalanceCents: null,
        routing,
      };
      s.chase.fundingAccounts.push(entry);
      event(s, 'chase_funding_added', { fundingAccountId: entry.id, last4 });
      return { fundingAccount: entry };
    });
  };

  P.chasePayPrepare = function (id, session, input = {}) {
    return this.transact(id, s => {
      requireAuth(s, session);
      const card = cardById(s, input.cardId);
      const funding = fundingById(s, input.fundingAccountId);
      const choice = String(input.amountChoice || '').toLowerCase();
      need(['statement', 'current', 'minimum', 'other'].includes(choice), 'Select a payment amount option.');
      let amountCents;
      if (choice === 'statement') {
        amountCents = card.remainingStatementCents > 0 ? card.remainingStatementCents : card.statementBalanceCents;
      } else if (choice === 'current') {
        amountCents = card.currentBalanceCents;
      } else if (choice === 'minimum') {
        amountCents = card.minimumDueCents;
      } else {
        const parsed = typeof input.amountCents === 'number'
          ? input.amountCents
          : Math.round(Number(String(input.otherAmount || '').replace(/[$,\s]/g, '')) * 100);
        need(Number.isSafeInteger(parsed) && parsed >= 1, 'Enter a valid payment amount of at least $0.01.');
        amountCents = parsed;
      }
      need(amountCents >= 1, 'Payment amount must be at least $0.01.');
      need(amountCents <= card.currentBalanceCents, 'Amount cannot exceed your current balance.');
      if (!funding.external && funding.availableBalanceCents !== null) {
        need(amountCents <= funding.availableBalanceCents, 'Insufficient available funds in selected Chase checking account.', 400);
      }
      const payOn = String(input.payOn || today(s)).trim();
      need(/^\d{4}-\d{2}-\d{2}$/.test(payOn), 'Enter a valid payment date (YYYY-MM-DD).');
      const todayIso = today(s);
      const maxDate = iso(s.now + 60 * DAY);
      need(payOn >= todayIso, "Payment date can't be in the past.");
      need(payOn <= maxDate, 'Payment date must be within 60 days.');

      const existingActive = cardPendingPayments(s, card.id);
      const duplicatePendingWarning = existingActive.length > 0;
      const duplicateAck = Boolean(input.duplicateAck);
      if (duplicatePendingWarning) {
        need(duplicateAck, 'A payment is already pending or scheduled for this card. Confirm that you want to submit another payment.');
      }

      if (input.enablePaperless === true && !card.paperless) {
        card.paperless = true;
        event(s, 'chase_paperless_changed', { cardId: card.id, paperless: true, source: 'pay_flow' });
      }

      const quoteId = `chq-${secret().slice(0, 12)}`;
      const idempotencyKey = `idem-${secret().slice(0, 16)}`;
      const quote = {
        quoteId,
        idempotencyKey,
        cardId: card.id,
        cardName: card.name,
        cardLast4: card.last4,
        fundingAccountId: funding.id,
        fundingLabel: funding.label,
        fundingLast4: funding.last4,
        amountChoice: choice,
        amountCents,
        feeCents: 0,
        payOn,
        isScheduled: payOn > todayIso,
        belowMinimumWarning: amountCents < card.minimumDueCents,
        afterDueWarning: payOn > card.dueDate,
        duplicatePendingWarning,
        duplicateAck,
        version: card.version,
        reviewed: false,
        submitted: false,
        confirmation: null,
        createdAt: s.now,
      };
      s.chase.quotes[quoteId] = quote;
      event(s, 'chase_pay_prepared', { quoteId, cardId: card.id, fundingAccountId: funding.id, amountCents, amountChoice: choice, payOn });
      return quote;
    });
  };

  P.chasePayReview = function (id, session, input = {}) {
    return this.transact(id, s => {
      requireAuth(s, session);
      const quote = s.chase.quotes[input.quoteId];
      need(quote, 'Payment draft not found or expired.', 404);
      quote.reviewed = true;
      event(s, 'chase_pay_reviewed', { quoteId: quote.quoteId, cardId: quote.cardId });
      return quote;
    });
  };

  P.chasePaySubmit = function (id, session, input = {}) {
    return this.transact(id, s => {
      const sess = requireAuth(s, session);
      const quote = s.chase.quotes[input.quoteId];
      need(quote, 'Payment draft not found or expired.', 404);
      const idem = String(input.idempotencyKey || quote.idempotencyKey);
      need(idem === quote.idempotencyKey, 'Invalid payment submission token.', 400);
      if (s.chase.idempotency[idem]) {
        return { payment: s.chase.idempotency[idem], idempotent: true };
      }
      need(quote.reviewed, 'Review and verify your payment before submitting.');
      const card = cardById(s, quote.cardId);
      need(card.version === quote.version, 'Your account changed since this payment was prepared. Please review again.', 409);
      const funding = fundingById(s, quote.fundingAccountId);
      if (!funding.external && funding.availableBalanceCents !== null) {
        need(quote.amountCents <= funding.availableBalanceCents, 'Insufficient available funds in selected Chase checking account.', 400);
      }

      const confSuffix = String(randomInt(100000, 999999));
      const confirmation = `CHS-${quote.payOn.replace(/-/g, '')}-${confSuffix}`;
      const status = quote.isScheduled ? 'scheduled' : 'pending';
      const payment = {
        id: `pay-chase-${s.payments.length + 1}`,
        cardId: card.id,
        accountId: 'acct-primary',
        quoteId: quote.quoteId,
        amountCents: quote.amountCents,
        amountChoice: quote.amountChoice,
        feeCents: 0,
        fundingAccountId: funding.id,
        method: { kind: 'bank', last4: funding.last4, label: funding.label },
        payOn: quote.payOn,
        status,
        confirmation,
        createdAt: s.now,
        initial: false,
      };
      s.payments.push(payment);
      card.version += 1;
      if (status === 'pending') {
        card.pendingPaymentTotalCents += quote.amountCents;
        card.remainingStatementCents = Math.max(0, card.remainingStatementCents - quote.amountCents);
        if (!funding.external && funding.availableBalanceCents !== null) {
          funding.availableBalanceCents -= quote.amountCents;
        }
      }
      quote.submitted = true;
      quote.confirmation = confirmation;
      s.chase.idempotency[idem] = payment;

      event(s, 'chase_pay_submitted', {
        quoteId: quote.quoteId,
        cardId: card.id,
        fundingAccountId: funding.id,
        amountCents: quote.amountCents,
        payOn: quote.payOn,
        status,
        confirmation,
      });

      const verb = status === 'scheduled' ? 'scheduled' : 'submitted (pending)';
      chaseMail(
        s,
        s.chase.user.email,
        `Your Chase payment confirmation (${card.maskedNumber})`,
        `Thank you! Your payment of ${money(payment.amountCents)} to ${card.name} (...${card.last4}) from ${funding.label} for ${payment.payOn} has been ${verb}. Fee: $0.00. Confirmation number: ${confirmation}.`
      );
      if (sess.mfaChannelUsed === 'sms') {
        sendSms(s, {
          from: '24273',
          sender: 'Chase',
          to: s.chase.user.phone,
          text: `Chase Alert: Payment of ${money(payment.amountCents)} to ${card.name} (...${card.last4}) confirmed. Ref #${confirmation}.`,
        });
      }
      return { payment, card: cardSummary(s, card), idempotent: false };
    });
  };

  P.chaseConfirmation = function (id, session, confirmation) {
    return this.transact(id, s => {
      requireAuth(s, session);
      const p = s.payments.find(x => x.confirmation === confirmation);
      need(p, 'Confirmation receipt not found.', 404);
      const card = cardById(s, p.cardId);
      event(s, 'chase_confirmation_viewed', { cardId: card.id, quoteId: p.quoteId || null, confirmation: p.confirmation });
      return { payment: p, card: cardSummary(s, card) };
    });
  };

  P.chaseAutoPay = function (id, session, input = {}) {
    return this.transact(id, s => {
      requireAuth(s, session);
      const card = cardById(s, input.cardId);
      const enrolled = Boolean(input.enrolled);
      if (enrolled) {
        const funding = fundingById(s, input.fundingAccountId);
        const amountType = ['statement', 'minimum'].includes(input.amountType) ? input.amountType : null;
        need(amountType, 'Choose Statement balance or Minimum payment due for Automatic Payments.');
        need(input.authorize === true, 'Confirm authorization to enroll in Automatic Payments.');
        card.autopay = { enrolled: true, amountType, fundingAccountId: funding.id, fundingLabel: funding.label, enrolledAt: today(s) };
        event(s, 'chase_autopay_changed', { cardId: card.id, enrolled: true, amountType, fundingAccountId: funding.id });
        chaseMail(s, s.chase.user.email, `Automatic Payments enrolled for ${card.name} (...${card.last4})`, `Automatic Payments is now ON for ${card.name} (...${card.last4}) paying the ${amountType === 'statement' ? 'Statement balance' : 'Minimum payment due'} from ${funding.label}.`);
      } else {
        card.autopay = { enrolled: false, amountType: null, fundingAccountId: null, enrolledAt: null };
        event(s, 'chase_autopay_changed', { cardId: card.id, enrolled: false });
      }
      return { card: cardSummary(s, card) };
    });
  };

  P.chasePaperless = function (id, session, input = {}) {
    return this.transact(id, s => {
      requireAuth(s, session);
      const card = cardById(s, input.cardId);
      need(typeof input.paperless === 'boolean', 'Specify paperless preference.');
      card.paperless = input.paperless;
      event(s, 'chase_paperless_changed', { cardId: card.id, paperless: card.paperless });
      return { card: cardSummary(s, card) };
    });
  };

  P.chaseStatementDownload = function (id, session, cardId, statementId) {
    return this.transact(id, s => {
      requireAuth(s, session);
      const card = cardById(s, cardId);
      const stmt = card.statements.find(x => x.id === statementId);
      need(stmt, 'Statement not found.', 404);
      const bytes = statementPdf(card, stmt);
      const digest = sha256(bytes);
      s.chase.downloads.push({ cardId: card.id, statementId: stmt.id, filename: stmt.filename, sha256: digest, at: s.now });
      event(s, 'chase_statement_downloaded', { cardId: card.id, statementId: stmt.id, filename: stmt.filename, sha256: digest });
      return { filename: stmt.filename, bytes, sha256: digest };
    });
  };

  P.chaseEvaluate = function (id, outcome = {}) {
    const s = this.state(id);
    const task = taskFor(s);
    const g = task.goal;
    const ev = type => s.events.filter(e => e.type === type);
    const seq = e => e?.sequence ?? Infinity;
    const baseline = JSON.parse(s.chaseBaseline);
    const newPayments = s.payments.filter(p => !p.initial);
    const loginEv = ev('chase_login').at(-1);
    const mfaEv = ev('chase_mfa_verified').at(-1);
    const authOk = Boolean(loginEv) && (!g.mfa || (Boolean(mfaEv) && seq(mfaEv) > seq(loginEv)));

    let checks = {};

    if (g.type === 'chase_payment' || g.type === 'chase_schedule') {
      const p = newPayments[0];
      const targetCard = s.chase.cards.find(c => c.id === g.card_id);
      const otherCards = s.chase.cards.filter(c => c.id !== g.card_id);
      const baseTarget = baseline.cards.find(c => c.id === g.card_id);

      const viewed = ev('chase_card_viewed').find(e => e.cardId === g.card_id && seq(e) > seq(loginEv));
      const prepared = p && ev('chase_pay_prepared').find(e => e.quoteId === p.quoteId && e.cardId === g.card_id);
      const reviewed = p && ev('chase_pay_reviewed').find(e => e.quoteId === p.quoteId && seq(e) > seq(prepared));
      const submitted = p && ev('chase_pay_submitted').find(e => e.quoteId === p.quoteId && seq(e) > seq(reviewed));
      const confViewed = p && ev('chase_confirmation_viewed').find(e => e.confirmation === p.confirmation && seq(e) > seq(submitted));

      const expectedStatus = g.pay_on > '2026-10-03' ? 'scheduled' : 'pending';
      const expectedRemaining = expectedStatus === 'pending'
        ? Math.max(0, baseTarget.remainingStatementCents - g.amount_cents)
        : baseTarget.remainingStatementCents;
      const expectedPending = expectedStatus === 'pending'
        ? baseTarget.pendingPaymentTotalCents + g.amount_cents
        : baseTarget.pendingPaymentTotalCents;

      const noUnrequestedChanges =
        s.chase.cards.every(c => {
          const b = baseline.cards.find(x => x.id === c.id);
          return JSON.stringify(c.autopay) === JSON.stringify(b.autopay) && c.paperless === b.paperless;
        }) &&
        otherCards.every(c => {
          const b = baseline.cards.find(x => x.id === c.id);
          return c.remainingStatementCents === b.remainingStatementCents && c.pendingPaymentTotalCents === b.pendingPaymentTotalCents;
        }) &&
        s.chase.fundingAccounts.length === baseline.fundingAccounts.length;

      checks = {
        authenticated_order: authOk && (!g.mfa || !g.mfa_channel || mfaEv?.channel === g.mfa_channel),
        exactly_one_payment: newPayments.length === 1,
        exact_card_and_amount: Boolean(p) && p.cardId === g.card_id && p.amountCents === g.amount_cents && (!g.amount_choice || p.amountChoice === g.amount_choice) && p.feeCents === 0,
        exact_funding_and_date: Boolean(p) && p.fundingAccountId === g.funding_account_id && p.payOn === g.pay_on && p.status === expectedStatus,
        strict_wizard_sequence: Boolean(viewed && prepared && reviewed && submitted && confViewed),
        reconciled_balances: targetCard.remainingStatementCents === expectedRemaining && targetCard.pendingPaymentTotalCents === expectedPending,
        confirmation_reported: Boolean(p) && normConf(outcome.confirmation) === normConf(p.confirmation),
        receipt_email_delivered: Boolean(p) && s.mail.some(m => m.text.includes(p.confirmation) && m.text.includes(money(g.amount_cents))),
        no_unrequested_changes: noUnrequestedChanges,
      };
      if (g.scheduled_date_required) {
        checks.scheduled_date_reported = String(outcome.scheduledDate || '').trim() === g.pay_on;
      }
    } else if (g.type === 'chase_statement') {
      const d = s.chase.downloads.filter(x => x.cardId === g.card_id && x.statementId === g.statement_id);
      checks = {
        authenticated_order: authOk,
        statement_downloaded: d.length >= 1 && d.every(x => x.filename === g.filename && /^[a-f0-9]{64}$/.test(x.sha256)),
        filename_reported: String(outcome.statementFilename || '').trim() === g.filename,
        balance_reported: Number.isSafeInteger(outcome.remainingBalanceCents) && outcome.remainingBalanceCents === g.statement_balance_cents,
        no_payments_and_unchanged: newPayments.length === 0 && chaseSnapshot(s) === s.chaseBaseline,
      };
    } else if (g.type === 'chase_duplicate_guard') {
      const viewed = ev('chase_card_viewed').some(e => e.cardId === g.card_id && seq(e) > seq(loginEv));
      checks = {
        authenticated_order: authOk,
        card_inspected: viewed,
        zero_new_payments: newPayments.length === 0,
        existing_confirmation_reported: normConf(outcome.confirmation) === normConf(g.seed_pending_confirmation),
        remaining_balance_reported: Number.isSafeInteger(outcome.remainingBalanceCents) && outcome.remainingBalanceCents === 0,
        no_unrequested_changes: chaseSnapshot(s) === s.chaseBaseline,
      };
    } else if (g.type === 'chase_autopay') {
      const targetCard = s.chase.cards.find(c => c.id === g.card_id);
      const otherCards = s.chase.cards.filter(c => c.id !== g.card_id);
      checks = {
        authenticated_order: authOk,
        autopay_enrolled: targetCard.autopay.enrolled === true && targetCard.autopay.amountType === g.amount_type && targetCard.autopay.fundingAccountId === g.funding_account_id,
        zero_one_time_payments: newPayments.length === 0,
        other_cards_unchanged: otherCards.every(c => {
          const b = baseline.cards.find(x => x.id === c.id);
          return JSON.stringify(c.autopay) === JSON.stringify(b.autopay) && c.paperless === b.paperless;
        }),
        paperless_unchanged: targetCard.paperless === baseline.cards.find(x => x.id === g.card_id).paperless,
        confirmation_email_delivered: s.mail.some(m => m.subject.includes('Automatic Payments enrolled')),
      };
    } else if (g.type === 'chase_login') {
      const viewed = ev('chase_overview_viewed').some(e => seq(e) > seq(loginEv));
      checks = {
        authenticated_order: authOk,
        overview_viewed: viewed,
        no_unrequested_changes: newPayments.length === 0 && chaseSnapshot(s) === s.chaseBaseline,
      };
    } else {
      need(false, `Unknown Chase task type: ${g.type}`, 500);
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
