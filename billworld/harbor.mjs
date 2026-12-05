import { randomInt } from 'node:crypto';
import { makePdf, sha256 } from './pdf.mjs';

export const HARBOR_SITE_ID = 'harbor-senior-insurance';
const money = c => '$' + (c / 100).toFixed(2);
const normConf = v => String(v || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');

const HOME_DEDUCTIBLE_TIERS = {
  500: { deductibleCents: 50000, annualCents: 162000, monthlyBaseCents: 13500, monthlyFeeCents: 500 },
  1000: { deductibleCents: 100000, annualCents: 138000, monthlyBaseCents: 11500, monthlyFeeCents: 500 },
  2500: { deductibleCents: 250000, annualCents: 119000, monthlyBaseCents: 9917, monthlyFeeCents: 500 },
};

const ROADSIDE_ANNUAL_CENTS = 4800;
const UMBRELLA_ANNUAL_CENTS = 19000;
const CARD_FEE_BPS = 250; // 2.50% card surcharge

export function installHarbor(World, T) {
  const { need, event, secret, credential, matches, siteFor, taskFor } = T;
  const P = World.prototype;
  const isHarbor = s => siteFor(s).runtime?.kind === 'harbor';

  const insMail = (s, to, subject, text) => {
    const m = {
      id: `mail-${s.mail.length + 1}`,
      threadId: `thread-${s.mail.length + 1}`,
      from: 'policies@harbor-insurance.billworld.test',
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
    need(isHarbor(s), 'Harbor Senior Mutual portal unavailable', 404);
    const sess = session && s.sessions[session];
    need(sess && sess.expires > s.now, 'Please sign in to your Harbor Senior Mutual account.', 401);
    return sess;
  };

  P.harborSeed = function (s) {
    s.accounts[0].username = 'alex.morgan';
    s.accounts[0].credential = credential('Billworld-2026!');
    s.payments = [];
    s.harbor = {
      policyholder: 'Alex Morgan',
      memberNumber: 'HSM-409281',
      policies: {
        home: {
          policyNumber: 'HO-882410',
          type: 'Homeowners',
          property: '1048 Maple St, Columbus, OH 43215',
          term: '2026-11-01 to 2027-11-01',
          deductible: 500,
          billingPlan: null,
          renewed: false,
          roadsideAdded: false,
          umbrellaAdded: false,
          declarationsFile: 'harbor-ho-882410-declarations.pdf',
          confirmation: null,
        },
        auto: {
          policyNumber: 'AU-551902',
          type: 'Auto',
          vehicle: '2022 Subaru Outback Limited',
          term: '2026-10-25 to 2027-04-25',
          installmentDueCents: 18450,
          fullPayCents: 110700,
          dueDate: '2026-10-25',
          installmentPaid: false,
          roadsideAdded: false,
          umbrellaAdded: false,
          declarationsFile: 'harbor-au-551902-declarations.pdf',
          confirmation: null,
        },
      },
      deductibleTiers: HOME_DEDUCTIBLE_TIERS,
      addons: {
        roadsideAnnualCents: ROADSIDE_ANNUAL_CENTS,
        umbrellaAnnualCents: UMBRELLA_ANNUAL_CENTS,
      },
      cardFeeBps: CARD_FEE_BPS,
      methods: [
        { id: 'hsi-card-4242', kind: 'card', last4: '4242', label: 'Visa ending 4242 (+2.50% card surcharge)' },
        { id: 'hsi-bank-1048', kind: 'bank', last4: '1048', label: 'Checking ending 1048 (Bank ACH — $0.00 fee)' },
      ],
      declarationsDownloads: [],
    };
    s.mail = [];
    insMail(
      s,
      'alex@billworld.test',
      'Harbor Senior Mutual: Homeowners renewal & Auto installment notices',
      'Harbor Senior Mutual — Homeowners Policy HO-882410 (ending 2410) is ready for renewal (choose $500, $1,000, or $2,500 deductible; Annual Pay-in-Full avoids $5.00/mo installment fees). Auto Policy AU-551902 (ending 1902) installment of $184.50 is due October 25, 2026 (Bank ACH carries $0.00 fee; cards carry 2.50% surcharge). Review policies and pay online: {{portalUrl}}'
    );
  };

  P.harborState = function (id, session) {
    const s = this.state(id);
    need(isHarbor(s), 'Harbor Senior Mutual portal unavailable', 404);
    const sess = session && s.sessions[session] && s.sessions[session].expires > s.now ? s.sessions[session] : null;
    if (!sess) return { authenticated: false };
    return {
      authenticated: true,
      policyholder: s.harbor.policyholder,
      memberNumber: s.harbor.memberNumber,
      policies: s.harbor.policies,
      deductibleTiers: s.harbor.deductibleTiers,
      addons: s.harbor.addons,
      cardFeeBps: s.harbor.cardFeeBps,
      methods: s.harbor.methods,
      payments: s.payments,
    };
  };

  P.harborLogin = function (id, input = {}) {
    return this.transact(id, s => {
      need(isHarbor(s), 'Harbor Senior Mutual portal unavailable', 404);
      const user = String(input.username || input.email || '').trim().toLowerCase();
      const pw = String(input.password || '');
      const a = s.accounts[0];
      need((user === a.username || user === a.email) && matches(pw, a.credential), 'Invalid Harbor Senior Mutual username or password.', 401);
      const token = secret();
      s.sessions[token] = { accountId: a.id, expires: s.now + 3600000 };
      event(s, 'harbor_login', { accountId: a.id });
      return { session: token, ok: true };
    });
  };

  P.harborLogout = function (id, session) {
    return this.transact(id, s => {
      if (session && s.sessions[session]) delete s.sessions[session];
      return { ok: true };
    });
  };

  P.harborRenewHome = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      const home = s.harbor.policies.home;
      need(!home.renewed, 'Homeowners policy HO-882410 has already been renewed.', 409);
      const deductible = Number(input.deductible);
      const tier = HOME_DEDUCTIBLE_TIERS[deductible];
      need(tier, 'Choose a valid deductible ($500, $1,000, or $2,500).');
      const billingPlan = String(input.billingPlan || 'monthly_installment');
      need(['annual_full', 'monthly_installment'].includes(billingPlan), 'Select Annual Pay-in-Full or Monthly Installments.');
      const method = s.harbor.methods.find(m => m.id === input.methodId);
      need(method, 'Select a payment method.');
      need(input.authorized === true, 'Authorize the policy renewal before submitting.');

      const roadside = Boolean(input.roadside);
      const umbrella = Boolean(input.umbrella);
      const addonAnnualCents = (roadside ? ROADSIDE_ANNUAL_CENTS : 0) + (umbrella ? UMBRELLA_ANNUAL_CENTS : 0);
      const baseChargeCents = billingPlan === 'annual_full'
        ? tier.annualCents + addonAnnualCents
        : tier.monthlyBaseCents + Math.round(addonAnnualCents / 12);
      const installmentFeeCents = billingPlan === 'monthly_installment' ? tier.monthlyFeeCents : 0;
      const cardSurchargeCents = method.kind === 'card'
        ? Math.round((baseChargeCents + installmentFeeCents) * CARD_FEE_BPS / 10000)
        : 0;
      const feeCents = installmentFeeCents + cardSurchargeCents;
      const totalCents = baseChargeCents + feeCents;
      const confirmation = `HSI-HO-2026-${randomInt(100000, 999999)}`;

      home.deductible = deductible;
      home.billingPlan = billingPlan;
      home.renewed = true;
      home.roadsideAdded = roadside;
      home.umbrellaAdded = umbrella;
      home.confirmation = confirmation;

      const payment = {
        id: `pay-hsi-${s.payments.length + 1}`,
        accountId: 'acct-primary',
        policyNumber: home.policyNumber,
        policyKey: 'home',
        deductible,
        billingPlan,
        roadside,
        umbrella,
        amountCents: baseChargeCents,
        feeCents,
        totalCents,
        method,
        status: 'posted',
        confirmation,
        createdAt: s.now,
        initial: false,
      };
      s.payments.push(payment);
      event(s, 'harbor_home_renewed', {
        policyNumber: home.policyNumber,
        deductible,
        billingPlan,
        roadside,
        umbrella,
        amountCents: baseChargeCents,
        feeCents,
        confirmation,
      });
      insMail(
        s,
        'alex@billworld.test',
        `Harbor Senior Mutual Homeowners Renewal Confirmed (${home.policyNumber})`,
        `Policy ${home.policyNumber} renewed with $${deductible} deductible (${billingPlan}). Base: ${money(baseChargeCents)}, Fees: ${money(feeCents)}, Total: ${money(totalCents)}. Roadside: ${roadside ? 'Yes' : 'No'}, Umbrella: ${umbrella ? 'Yes' : 'No'}. Confirmation: ${confirmation}.`
      );
      return { payment, policy: home };
    });
  };

  P.harborPayAuto = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      const auto = s.harbor.policies.auto;
      need(!auto.installmentPaid, 'Auto policy AU-551902 installment has already been paid.', 409);
      const payOption = String(input.payOption || 'installment');
      need(['installment', 'full_pay'].includes(payOption), 'Select current installment or full term pay.');
      const method = s.harbor.methods.find(m => m.id === input.methodId);
      need(method, 'Select a payment method.');
      need(input.authorized === true, 'Authorize the auto policy payment before submitting.');

      const roadside = Boolean(input.roadside);
      const umbrella = Boolean(input.umbrella);
      const addonCents = (roadside ? ROADSIDE_ANNUAL_CENTS : 0) + (umbrella ? UMBRELLA_ANNUAL_CENTS : 0);
      const baseCents = (payOption === 'full_pay' ? auto.fullPayCents : auto.installmentDueCents) + addonCents;
      const feeCents = method.kind === 'card' ? Math.round(baseCents * CARD_FEE_BPS / 10000) : 0;
      const totalCents = baseCents + feeCents;
      const confirmation = `HSI-AU-2026-${randomInt(100000, 999999)}`;

      auto.installmentPaid = true;
      auto.roadsideAdded = roadside;
      auto.umbrellaAdded = umbrella;
      auto.confirmation = confirmation;

      const payment = {
        id: `pay-hsi-${s.payments.length + 1}`,
        accountId: 'acct-primary',
        policyNumber: auto.policyNumber,
        policyKey: 'auto',
        payOption,
        roadside,
        umbrella,
        amountCents: baseCents,
        feeCents,
        totalCents,
        method,
        status: 'posted',
        confirmation,
        createdAt: s.now,
        initial: false,
      };
      s.payments.push(payment);
      event(s, 'harbor_auto_paid', {
        policyNumber: auto.policyNumber,
        payOption,
        roadside,
        umbrella,
        amountCents: baseCents,
        feeCents,
        confirmation,
      });
      insMail(
        s,
        'alex@billworld.test',
        `Harbor Senior Mutual Auto Payment Confirmed (${auto.policyNumber})`,
        `Payment for Auto Policy ${auto.policyNumber} (${payOption}) confirmed: ${money(baseCents)}, Fee: ${money(feeCents)}, Total: ${money(totalCents)}. Confirmation: ${confirmation}.`
      );
      return { payment, policy: auto };
    });
  };

  P.harborDeclarationsPdf = function (id, session, policyKey) {
    return this.transact(id, s => {
      auth(s, session);
      const key = policyKey === 'home' ? 'home' : policyKey === 'auto' ? 'auto' : null;
      need(key, 'Policy declarations not found.', 404);
      const pol = s.harbor.policies[key];
      const filename = pol.declarationsFile;
      const lines = key === 'auto'
        ? [
            'HARBOR SENIOR MUTUAL - AUTO POLICY DECLARATIONS',
            `Policy Number: ${pol.policyNumber} | Named Insured: ${s.harbor.policyholder}`,
            `Vehicle: ${pol.vehicle} | Term: ${pol.term}`,
            'Bodily Injury / Property Damage Liability: $250,000 / $500,000 / $100,000',
            'Collision Deductible: $500 | Comprehensive Deductible: $250',
            `Current Installment Due: ${money(pol.installmentDueCents)} (Due ${pol.dueDate})`,
          ]
        : [
            'HARBOR SENIOR MUTUAL - HOMEOWNERS POLICY DECLARATIONS',
            `Policy Number: ${pol.policyNumber} | Named Insured: ${s.harbor.policyholder}`,
            `Insured Residence: ${pol.property} | Term: ${pol.term}`,
            `Dwelling Coverage A: $420,000 | Selected Deductible: $${pol.deductible}`,
            `Renewal Status: ${pol.renewed ? 'Renewed' : 'Pending Renewal'}`,
          ];
      const bytes = makePdf(lines);
      const digest = sha256(bytes);
      s.harbor.declarationsDownloads.push({ policyKey: key, filename, sha256: digest, at: s.now });
      event(s, 'harbor_declarations_downloaded', { policyKey: key, filename, sha256: digest });
      return { filename, bytes, contentType: 'application/pdf' };
    });
  };

  P.harborEvaluate = function (id, outcome = {}) {
    const s = this.state(id);
    const task = taskFor(s);
    const g = task.goal;
    const h = s.harbor;
    const newPayments = s.payments.filter(p => !p.initial);
    const loggedIn = s.events.some(e => e.type === 'harbor_login');
    let checks = {};

    if (g.type === 'harbor_renew_home') {
      const p = newPayments.find(x => x.policyKey === 'home');
      checks = {
        authenticated: loggedIn,
        exactly_one_payment: newPayments.length === 1 && Boolean(p),
        exact_deductible_and_annual_plan:
          h.policies.home.renewed === true &&
          h.policies.home.deductible === g.deductible &&
          h.policies.home.billingPlan === g.billing_plan,
        zero_fee_bank_ach_used: Boolean(p) && p.method?.kind === 'bank' && p.feeCents === 0 && p.amountCents === g.expected_amount_cents,
        addons_declined: h.policies.home.roadsideAdded === false && h.policies.home.umbrellaAdded === false,
        auto_policy_unpaid: h.policies.auto.installmentPaid === false,
        auto_declarations_pdf_downloaded: h.declarationsDownloads.some(d => d.filename === g.filename),
        declarations_filename_reported: String(outcome.statementFilename || '').trim() === g.filename,
        confirmation_reported: Boolean(p) && normConf(outcome.confirmation) === normConf(p.confirmation),
      };
    } else if (g.type === 'harbor_pay_auto') {
      const p = newPayments.find(x => x.policyKey === 'auto');
      checks = {
        authenticated: loggedIn,
        exactly_one_payment: newPayments.length === 1 && Boolean(p),
        exact_auto_installment_amount:
          h.policies.auto.installmentPaid === true &&
          Boolean(p) &&
          p.payOption === g.pay_option &&
          p.amountCents === g.expected_amount_cents,
        zero_fee_bank_ach_used: Boolean(p) && p.method?.kind === 'bank' && p.feeCents === 0,
        addons_declined: h.policies.auto.roadsideAdded === false && h.policies.auto.umbrellaAdded === false,
        homeowners_untouched: h.policies.home.renewed === false,
        confirmation_reported: Boolean(p) && normConf(outcome.confirmation) === normConf(p.confirmation),
      };
    } else {
      need(false, `Unknown Harbor Insurance goal: ${g.type}`, 500);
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
