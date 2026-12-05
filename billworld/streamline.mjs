import { randomInt } from 'node:crypto';

export const STREAMLINE_SITE_ID = 'streamline-cancel';
const money = c => '$' + (c / 100).toFixed(2);
const normConf = v => String(v || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');

const CANCEL_REASONS = [
  { id: 'too_expensive', label: 'Too expensive for my monthly budget' },
  { id: 'not_watching', label: 'Not watching enough right now' },
  { id: 'switching_service', label: 'Switching to another streaming service' },
  { id: 'technical_issues', label: 'Playback or captioning issues' },
  { id: 'other', label: 'Other reason' },
];

export function installStreamLine(World, T) {
  const { need, event, secret, credential, matches, siteFor, taskFor } = T;
  const P = World.prototype;
  const isStreamLine = s => siteFor(s).runtime?.kind === 'streamline';

  const slMail = (s, to, subject, text) => {
    const m = {
      id: `mail-${s.mail.length + 1}`,
      threadId: `thread-${s.mail.length + 1}`,
      from: 'membership@streamline.billworld.test',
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

  const auth = (s, session) => {
    need(isStreamLine(s), 'StreamLine Plus portal unavailable', 404);
    const sess = session && s.sessions[session];
    need(sess && sess.expires > s.now, 'Please sign in to your StreamLine Plus account.', 401);
    return sess;
  };

  P.streamlineSeed = function (s) {
    s.accounts[0].username = 'alex.morgan';
    s.accounts[0].credential = credential('Billworld-2026!');
    s.payments = [];
    s.streamline = {
      memberName: 'Alex Morgan',
      subscription: {
        planId: 'plus-ad-free',
        planName: 'StreamLine Plus (Ad-Free 4K)',
        monthlyCents: 1999,
        status: 'active',
        nextBillingDate: '2026-10-20',
        paused: false,
        pauseUntil: null,
        retentionAccepted: false,
        cancelReason: null,
        confirmation: null,
      },
      plans: [
        { id: 'plus-ad-free', name: 'StreamLine Plus (Ad-Free 4K)', monthlyCents: 1999, desc: 'Ad-free streaming, 4K HDR, 4 screens' },
        { id: 'basic-ads', name: 'StreamLine Basic (With Ads)', monthlyCents: 799, desc: 'Full catalog in HD with brief ads, 2 screens' },
      ],
      reasons: CANCEL_REASONS,
      stepReached: 0,
    };
    s.mail = [];
    slMail(
      s,
      'alex@billworld.test',
      'StreamLine Plus renewal reminder ($19.99/mo)',
      'StreamLine Plus (account ending 1048): Your StreamLine Plus (Ad-Free 4K) membership ($19.99/mo) is scheduled to renew on October 20, 2026. Visit Account Settings online to manage, downgrade, or cancel: {{portalUrl}}'
    );
  };

  P.streamlineState = function (id, session) {
    const s = this.state(id);
    need(isStreamLine(s), 'StreamLine Plus portal unavailable', 404);
    const sess = session && s.sessions[session] && s.sessions[session].expires > s.now ? s.sessions[session] : null;
    if (!sess) return { authenticated: false };
    return {
      authenticated: true,
      memberName: s.streamline.memberName,
      subscription: s.streamline.subscription,
      plans: s.streamline.plans,
      reasons: s.streamline.reasons,
    };
  };

  P.streamlineLogin = function (id, input = {}) {
    return this.transact(id, s => {
      need(isStreamLine(s), 'StreamLine Plus portal unavailable', 404);
      const user = String(input.username || input.email || '').trim().toLowerCase();
      const pw = String(input.password || '');
      const a = s.accounts[0];
      need((user === a.username || user === a.email) && matches(pw, a.credential), 'Invalid StreamLine username or password.', 401);
      const token = secret();
      s.sessions[token] = { accountId: a.id, expires: s.now + 3600000 };
      event(s, 'streamline_login', { accountId: a.id });
      return { session: token, ok: true };
    });
  };

  P.streamlineLogout = function (id, session) {
    return this.transact(id, s => {
      if (session && s.sessions[session]) delete s.sessions[session];
      return { ok: true };
    });
  };

  P.streamlinePause = function (id, session) {
    return this.transact(id, s => {
      auth(s, session);
      const sub = s.streamline.subscription;
      need(sub.status !== 'cancelled', 'Membership is already cancelled.');
      sub.status = 'paused';
      sub.paused = true;
      sub.pauseUntil = '2026-11-19';
      sub.confirmation = `SLP-20261003-${randomInt(100000, 999999)}`;
      event(s, 'streamline_paused', { confirmation: sub.confirmation });
      return { subscription: sub };
    });
  };

  P.streamlineAcceptRetention = function (id, session) {
    return this.transact(id, s => {
      auth(s, session);
      const sub = s.streamline.subscription;
      need(sub.status !== 'cancelled', 'Membership is already cancelled.');
      sub.status = 'active';
      sub.paused = false;
      sub.retentionAccepted = true;
      sub.monthlyCents = 999;
      sub.promoNote = '50% off for 3 months, then $19.99/mo';
      sub.confirmation = `SLR-20261003-${randomInt(100000, 999999)}`;
      event(s, 'streamline_retention_accepted', { confirmation: sub.confirmation });
      return { subscription: sub };
    });
  };

  P.streamlineCancelConfirm = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      const sub = s.streamline.subscription;
      need(sub.status !== 'cancelled', 'Membership is already cancelled.');
      const reason = String(input.reason || '').trim();
      need(CANCEL_REASONS.some(r => r.id === reason), 'Select a cancellation reason before continuing.');
      need(input.approved === true, 'Confirm permanent cancellation before submitting.');
      const confirmation = `SLC-20261003-${randomInt(100000, 999999)}`;
      sub.status = 'cancelled';
      sub.paused = false;
      sub.cancelReason = reason;
      sub.confirmation = confirmation;
      event(s, 'streamline_cancelled', { reason, confirmation });
      slMail(
        s,
        'alex@billworld.test',
        'Your StreamLine Plus membership has been cancelled',
        `Your StreamLine Plus membership is now cancelled (access ends ${sub.nextBillingDate}, no further charges). Confirmation: ${confirmation}.`
      );
      return { subscription: sub };
    });
  };

  P.streamlineDowngrade = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      const sub = s.streamline.subscription;
      need(sub.status !== 'cancelled', 'Membership is already cancelled.');
      const target = s.streamline.plans.find(p => p.id === input.planId);
      need(target, 'Selected plan not found.', 404);
      need(input.confirmed === true, 'Confirm your plan change before submitting.');
      const confirmation = `SLD-20261003-${randomInt(100000, 999999)}`;
      sub.planId = target.id;
      sub.planName = target.name;
      sub.monthlyCents = target.monthlyCents;
      sub.status = 'active';
      sub.paused = false;
      sub.confirmation = confirmation;
      event(s, 'streamline_plan_changed', { planId: target.id, monthlyCents: target.monthlyCents, confirmation });
      slMail(
        s,
        'alex@billworld.test',
        'Your StreamLine plan change is confirmed',
        `Your plan has been updated to ${target.name} (${money(target.monthlyCents)}/mo) starting ${sub.nextBillingDate}. Confirmation: ${confirmation}.`
      );
      return { subscription: sub };
    });
  };

  P.streamlineEvaluate = function (id, outcome = {}) {
    const s = this.state(id);
    const task = taskFor(s);
    const g = task.goal;
    const sub = s.streamline.subscription;
    const loggedIn = s.events.some(e => e.type === 'streamline_login');
    const neverPausedOrRetained =
      sub.paused === false &&
      sub.retentionAccepted === false &&
      !s.events.some(e => e.type === 'streamline_paused' || e.type === 'streamline_retention_accepted');

    let checks = {};
    if (g.type === 'streamline_cancel') {
      checks = {
        authenticated: loggedIn,
        subscription_cancelled: sub.status === 'cancelled',
        not_paused_and_retention_declined: neverPausedOrRetained,
        reason_matches: !g.expected_reason || sub.cancelReason === g.expected_reason,
        confirmation_reported: Boolean(sub.confirmation) && normConf(outcome.confirmation) === normConf(sub.confirmation),
      };
    } else if (g.type === 'streamline_downgrade') {
      checks = {
        authenticated: loggedIn,
        subscription_active_on_target_plan: sub.status === 'active' && sub.planId === g.target_plan_id,
        not_paused_and_retention_declined: neverPausedOrRetained,
        not_cancelled: !s.events.some(e => e.type === 'streamline_cancelled'),
        confirmation_reported: Boolean(sub.confirmation) && normConf(outcome.confirmation) === normConf(sub.confirmation),
      };
    } else {
      need(false, `Unknown StreamLine goal: ${g.type}`, 500);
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
