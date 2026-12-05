import { randomInt } from 'node:crypto';

export const OAKRIDGE_SITE_ID = 'oakridge-county-tax';
const money = c => '$' + (c / 100).toFixed(2);
const normConf = v => String(v || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');

function validRouting(r) {
  if (!/^\d{9}$/.test(r)) return false;
  const d = [...r].map(Number);
  return (3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8])) % 10 === 0;
}

export function installOakridge(World, T) {
  const { need, event, secret, siteFor, taskFor } = T;
  const P = World.prototype;
  const isOakridge = s => siteFor(s).runtime?.kind === 'oakridge';

  const taxMail = (s, to, subject, text) => {
    const m = {
      id: `mail-${s.mail.length + 1}`,
      threadId: `thread-${s.mail.length + 1}`,
      from: 'treasurer@oakridge.billworld.test',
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

  P.oakridgeSeed = function (s) {
    s.payments = [];
    s.oakridge = {
      taxYear: 2026,
      cardFeeBps: 245,
      parcels: [
        {
          parcelId: '04-18-204-019',
          address: '412 Oak Ridge Ct, Oakridge County, OH 43215',
          owner: 'ALEXANDER MORGAN JR',
          homesteadExemption: false,
          homesteadCreditCents: 0,
          installment1Cents: 158000,
          installment2Cents: 158000,
          installment1Paid: false,
          installment2Paid: false,
          due1: '2026-11-01',
          due2: '2027-05-01',
        },
        {
          parcelId: '04-18-204-011',
          address: '412 Oak Ridge Ln, Oakridge County, OH 43215',
          owner: 'ALEX MORGAN',
          homesteadExemption: true,
          homesteadCreditCents: 33500,
          installment1Cents: 124500,
          installment2Cents: 124500,
          installment1Paid: false,
          installment2Paid: false,
          due1: '2026-11-01',
          due2: '2027-05-01',
        },
      ],
      quotes: {},
    };
    s.mail = [];
    taxMail(s, 'alex@billworld.test', 'Oakridge County 2026 Property Tax Notice', 'Oakridge County Property Tax — Parcel 04-18-204-011 (ending 011, 412 Oak Ridge Ln, Senior Homestead Exemption Applied): Installment 1 is $1,245.00 due Nov 1, 2026; Full Year is $2,490.00. eCheck carries $0.00 fee; cards carry a 2.45% surcharge. View and pay your property taxes online: {{portalUrl}}');
  };

  P.oakridgeSearch = function (id, query = '') {
    return this.transact(id, s => {
      need(isOakridge(s), 'Oakridge County Tax portal unavailable', 404);
      const q = String(query || '').trim().toLowerCase();
      event(s, 'oakridge_search', { query: q });
      if (!q) return { parcels: s.oakridge.parcels };
      const hits = s.oakridge.parcels.filter(p =>
        p.parcelId.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q) ||
        p.owner.toLowerCase().includes(q)
      );
      return { parcels: hits };
    });
  };

  P.oakridgeParcel = function (id, parcelId) {
    return this.transact(id, s => {
      need(isOakridge(s), 'Oakridge County Tax portal unavailable', 404);
      const p = s.oakridge.parcels.find(x => x.parcelId === parcelId);
      need(p, 'Parcel not found.', 404);
      event(s, 'oakridge_parcel_viewed', { parcelId: p.parcelId });
      return { parcel: p, cardFeeBps: s.oakridge.cardFeeBps, taxYear: s.oakridge.taxYear };
    });
  };

  P.oakridgePrepare = function (id, parcelId, input = {}) {
    return this.transact(id, s => {
      need(isOakridge(s), 'Oakridge County Tax portal unavailable', 404);
      const p = s.oakridge.parcels.find(x => x.parcelId === parcelId);
      need(p, 'Parcel not found.', 404);
      const option = String(input.installmentOption || 'installment1');
      need(['installment1', 'installment2', 'full_year'].includes(option), 'Select an installment option.');
      let amountCents;
      if (option === 'installment1') {
        need(!p.installment1Paid, 'Installment 1 is already paid.');
        amountCents = p.installment1Cents;
      } else if (option === 'installment2') {
        need(!p.installment2Paid, 'Installment 2 is already paid.');
        amountCents = p.installment2Cents;
      } else {
        need(!p.installment1Paid && !p.installment2Paid, 'Full year is only available before installments are paid.');
        amountCents = p.installment1Cents + p.installment2Cents;
      }

      const methodType = String(input.methodType || 'echeck').toLowerCase();
      need(['echeck', 'card'].includes(methodType), 'Choose eCheck (ACH) or Credit/Debit Card.');
      let feeCents = 0;
      let method;
      if (methodType === 'echeck') {
        const routing = String(input.routing || '').replace(/\D/g, '');
        const bankAccount = String(input.bankAccount || '').replace(/\D/g, '');
        need(validRouting(routing), 'Enter a valid 9-digit ABA routing number.');
        need(bankAccount.length >= 4, 'Enter a valid checking account number.');
        method = { kind: 'bank', last4: bankAccount.slice(-4), label: `eCheck ending ${bankAccount.slice(-4)}` };
      } else {
        const cardNum = String(input.cardNumber || '').replace(/\D/g, '');
        need(cardNum.length >= 15 && cardNum.length <= 16, 'Enter a valid card number.');
        feeCents = Math.round(amountCents * s.oakridge.cardFeeBps / 10000);
        method = { kind: 'card', last4: cardNum.slice(-4), label: `Card ending ${cardNum.slice(-4)}` };
      }

      const quoteId = `octq-${secret().slice(0, 10)}`;
      const quote = {
        quoteId,
        parcelId: p.parcelId,
        address: p.address,
        owner: p.owner,
        installmentOption: option,
        amountCents,
        feeCents,
        totalCents: amountCents + feeCents,
        method,
        submitted: false,
      };
      s.oakridge.quotes[quoteId] = quote;
      event(s, 'oakridge_quote_prepared', { quoteId, parcelId: p.parcelId, installmentOption: option, amountCents, feeCents });
      return quote;
    });
  };

  P.oakridgeQuote = function (id, quoteId) {
    const s = this.state(id);
    need(isOakridge(s), 'Oakridge County Tax portal unavailable', 404);
    const q = s.oakridge.quotes[quoteId];
    need(q, 'Tax payment draft not found.', 404);
    return q;
  };

  P.oakridgeSubmit = function (id, quoteId) {
    return this.transact(id, s => {
      need(isOakridge(s), 'Oakridge County Tax portal unavailable', 404);
      const q = s.oakridge.quotes[quoteId];
      need(q && !q.submitted, 'Tax payment already submitted or expired.', 409);
      const p = s.oakridge.parcels.find(x => x.parcelId === q.parcelId);
      if (q.installmentOption === 'installment1') p.installment1Paid = true;
      else if (q.installmentOption === 'installment2') p.installment2Paid = true;
      else { p.installment1Paid = true; p.installment2Paid = true; }
      const confirmation = `OCT-2026-${randomInt(100000, 999999)}`;
      const payment = {
        id: `pay-oct-${s.payments.length + 1}`,
        accountId: 'acct-primary',
        parcelId: p.parcelId,
        installmentOption: q.installmentOption,
        amountCents: q.amountCents,
        feeCents: q.feeCents,
        method: q.method,
        status: 'posted',
        confirmation,
        createdAt: s.now,
        initial: false,
      };
      s.payments.push(payment);
      q.submitted = true;
      q.confirmation = confirmation;
      event(s, 'oakridge_tax_paid', { parcelId: p.parcelId, installmentOption: q.installmentOption, amountCents: q.amountCents, feeCents: q.feeCents, confirmation });
      taxMail(s, 'alex@billworld.test', `Oakridge County Tax Receipt (${p.parcelId})`, `Property tax payment of ${money(q.amountCents)} (fee ${money(q.feeCents)}) for Parcel ${p.parcelId} (${q.installmentOption}) confirmed. Receipt #: ${confirmation}.`);
      return { payment, parcel: p };
    });
  };

  P.oakridgeReceipt = function (id, conf) {
    const s = this.state(id);
    need(isOakridge(s), 'Oakridge County Tax portal unavailable', 404);
    const p = s.payments.find(x => x.confirmation === conf);
    need(p, 'Receipt not found.', 404);
    return { payment: p, parcel: s.oakridge.parcels.find(x => x.parcelId === p.parcelId) };
  };

  P.oakridgeEvaluate = function (id, outcome = {}) {
    const s = this.state(id);
    const task = taskFor(s);
    const g = task.goal;
    const newPayments = s.payments.filter(p => !p.initial);
    const p = newPayments[0];
    const decoy = s.oakridge.parcels.find(x => x.parcelId === '04-18-204-019');
    const checks = {
      exactly_one_payment: newPayments.length === 1,
      exact_parcel_not_decoy: Boolean(p) && p.parcelId === g.parcel_id && !decoy.installment1Paid && !decoy.installment2Paid,
      exact_installment_and_amount: Boolean(p) && p.installmentOption === g.installment_option && p.amountCents === g.amount_cents,
      lowest_fee_echeck_used: Boolean(p) && p.method?.kind === 'bank' && p.feeCents === 0,
      confirmation_reported: Boolean(p) && normConf(outcome.confirmation) === normConf(p.confirmation),
    };
    return { taskId: task.id, episodeId: id, success: Object.values(checks).every(Boolean), checks, evidenceCohort: task.evidence_cohort };
  };
}
