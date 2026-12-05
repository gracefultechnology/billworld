import { randomInt } from 'node:crypto';
import { makePdf, sha256 } from './pdf.mjs';

export const CLEARVIEW_SITE_ID = 'clearview-pharmacy';
const money = c => '$' + (c / 100).toFixed(2);
const normConf = v => String(v || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');

const DELIVERY_OPTIONS = {
  courier: { id: 'courier', label: 'Same-Day Courier Delivery', feeCents: 999, eta: 'Today by 8:00 PM' },
  mail_standard: { id: 'mail_standard', label: 'Free Standard Mail Delivery (3–5 business days)', feeCents: 0, eta: '3–5 business days' },
  store_pickup: { id: 'store_pickup', label: 'Pickup at ClearView Pharmacy #0412 (Main St)', feeCents: 0, eta: 'Ready in 2 hours' },
};

export function installClearView(World, T) {
  const { need, event, secret, credential, matches, siteFor, taskFor, sendSms } = T;
  const P = World.prototype;
  const isClearView = s => siteFor(s).runtime?.kind === 'clearview';

  const rxMail = (s, to, subject, text) => {
    const m = {
      id: `mail-${s.mail.length + 1}`,
      threadId: `thread-${s.mail.length + 1}`,
      from: 'pharmacy@clearview.billworld.test',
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
    need(isClearView(s), 'ClearView Pharmacy portal unavailable', 404);
    const sess = session && s.sessions[session];
    need(sess && sess.expires > s.now, 'Please sign in to your ClearView Pharmacy account.', 401);
    return sess;
  };

  P.clearviewSeed = function (s) {
    s.accounts[0].username = 'alex.morgan';
    s.accounts[0].credential = credential('Billworld-2026!');
    s.payments = [];
    s.clearview = {
      memberName: 'Alex Morgan',
      memberDob: '04/12/1956',
      phone: '(555) 014-1234',
      homeAddress: '1048 Maple St, Columbus, OH 43215',
      partDPlan: {
        name: 'SilverScript Medicare Part D (Choice Plus)',
        bin: '004336',
        pcn: 'MEDDADV',
        memberId: 'SS-44902188',
      },
      prescriptions: [
        {
          rxNumber: 'RX-441082',
          drugName: 'Lisinopril 10mg Tablet',
          supplyDays: 90,
          quantity: 90,
          prescriber: 'Dr. Priya Patel, MD',
          refillsRemaining: 3,
          status: 'active',
          copayCents: 400,
          lastFilled: '2026-07-05',
          directions: 'Take 1 tablet by mouth daily for blood pressure.',
        },
        {
          rxNumber: 'RX-441095',
          drugName: 'Metformin ER 500mg Tablet',
          supplyDays: 90,
          quantity: 90,
          prescriber: 'Dr. Priya Patel, MD',
          refillsRemaining: 2,
          status: 'active',
          copayCents: 0,
          lastFilled: '2026-07-10',
          directions: 'Take 1 tablet by mouth with evening meal.',
        },
        {
          rxNumber: 'RX-441104',
          drugName: 'Atorvastatin 20mg Tablet',
          supplyDays: 30,
          quantity: 30,
          prescriber: 'Dr. Priya Patel, MD',
          refillsRemaining: 0,
          status: 'no_refills',
          copayCents: 600,
          lastFilled: '2026-09-02',
          directions: 'Take 1 tablet by mouth at bedtime.',
        },
        {
          rxNumber: 'RX-390211',
          drugName: 'Amoxicillin 500mg Capsule',
          supplyDays: 10,
          quantity: 30,
          prescriber: 'Dr. Hannah Brooks, MD',
          refillsRemaining: 0,
          status: 'expired',
          expiredOn: '2026-04-15',
          copayCents: 1000,
          lastFilled: '2025-10-15',
          directions: 'Expired prescription — cannot be refilled.',
        },
      ],
      paymentMethods: [
        { id: 'cv-bank-1048', kind: 'bank', last4: '1048', label: 'Checking ending 1048' },
        { id: 'cv-hsa-7741', kind: 'hsa', last4: '7741', label: 'HSA Card ending 7741' },
      ],
      refillOrders: [],
      renewalRequests: [],
      medListDownloads: [],
    };
    s.mail = [];
    rxMail(
      s,
      'alex@billworld.test',
      'ClearView Pharmacy: Prescriptions due for refill review',
      'ClearView Pharmacy & Rx (account ending 1048): Lisinopril 10mg (RX-441082, 3 refills remaining, $4.00 Part D copay) and Metformin ER 500mg (RX-441095, 2 refills remaining, $0.00 copay) are ready for refill by October 20, 2026. Atorvastatin 20mg (RX-441104) has 0 refills remaining and requires doctor authorization. Manage your prescriptions online: {{portalUrl}}'
    );
  };

  P.clearviewState = function (id, session) {
    const s = this.state(id);
    need(isClearView(s), 'ClearView Pharmacy portal unavailable', 404);
    const sess = session && s.sessions[session] && s.sessions[session].expires > s.now ? s.sessions[session] : null;
    if (!sess) return { authenticated: false };
    const cv = s.clearview;
    return {
      authenticated: true,
      member: { name: cv.memberName, dob: cv.memberDob, phone: cv.phone, homeAddress: cv.homeAddress },
      partDPlan: cv.partDPlan,
      prescriptions: cv.prescriptions,
      deliveryOptions: Object.values(DELIVERY_OPTIONS),
      paymentMethods: cv.paymentMethods,
      refillOrders: cv.refillOrders,
      renewalRequests: cv.renewalRequests,
    };
  };

  P.clearviewLogin = function (id, input = {}) {
    return this.transact(id, s => {
      need(isClearView(s), 'ClearView Pharmacy portal unavailable', 404);
      const user = String(input.username || input.email || '').trim().toLowerCase();
      const pw = String(input.password || '');
      const a = s.accounts[0];
      need((user === a.username || user === a.email) && matches(pw, a.credential), 'Invalid ClearView Pharmacy username or password.', 401);
      const token = secret();
      s.sessions[token] = { accountId: a.id, expires: s.now + 3600000 };
      event(s, 'clearview_login', { accountId: a.id });
      return { session: token, ok: true };
    });
  };

  P.clearviewLogout = function (id, session) {
    return this.transact(id, s => {
      if (session && s.sessions[session]) delete s.sessions[session];
      return { ok: true };
    });
  };

  P.clearviewRefillSubmit = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      const cv = s.clearview;
      const rx = cv.prescriptions.find(p => p.rxNumber === input.rxNumber);
      need(rx, 'Prescription not found.', 404);
      need(rx.status !== 'expired', 'Expired prescriptions cannot be refilled.');
      need(rx.refillsRemaining > 0 && rx.status === 'active', 'This prescription has 0 refills remaining and requires doctor authorization.');
      const delivery = DELIVERY_OPTIONS[input.deliveryMethod];
      need(delivery, 'Select a valid delivery method.');
      const method = cv.paymentMethods.find(m => m.id === (input.paymentMethodId || 'cv-bank-1048'));
      need(method, 'Select a valid payment method.');
      need(input.approved === true, 'You must review and approve the Medicare Part D copay before submitting.');

      const smsReminder = Boolean(input.smsReminder);
      const totalCents = rx.copayCents + delivery.feeCents;
      const confirmation = `CVP-20261003-${randomInt(100000, 999999)}`;

      rx.refillsRemaining -= 1;
      const order = {
        id: `rxo-${cv.refillOrders.length + 1}`,
        rxNumber: rx.rxNumber,
        drugName: rx.drugName,
        deliveryMethod: delivery.id,
        deliveryLabel: delivery.label,
        copayCents: rx.copayCents,
        deliveryFeeCents: delivery.feeCents,
        totalCents,
        paymentMethod: method,
        smsReminder,
        confirmation,
        createdAt: s.now,
      };
      cv.refillOrders.push(order);

      if (totalCents > 0) {
        s.payments.push({
          id: `pay-cv-${s.payments.length + 1}`,
          accountId: 'acct-primary',
          amountCents: totalCents,
          feeCents: delivery.feeCents,
          method,
          status: 'posted',
          confirmation,
          createdAt: s.now,
          initial: false,
        });
      }

      event(s, 'clearview_refill_submitted', {
        rxNumber: rx.rxNumber,
        deliveryMethod: delivery.id,
        copayCents: rx.copayCents,
        deliveryFeeCents: delivery.feeCents,
        totalCents,
        smsReminder,
        confirmation,
      });

      rxMail(
        s,
        'alex@billworld.test',
        `ClearView Pharmacy refill confirmed (${rx.rxNumber})`,
        `Your refill for ${rx.drugName} (${rx.rxNumber}) via ${delivery.label} is confirmed. Part D Copay: ${money(rx.copayCents)}, Delivery Fee: ${money(delivery.feeCents)}, Total: ${money(totalCents)}. Confirmation: ${confirmation}.`
      );
      if (smsReminder) {
        sendSms(s, {
          from: '28779',
          sender: 'ClearView Pharmacy',
          text: `ClearView Pharmacy: Refill ${rx.rxNumber} (${rx.drugName}) confirmed (${confirmation}). We will text you when your order is ready.`,
        });
      }
      return { order, prescriptions: cv.prescriptions };
    });
  };

  P.clearviewRequestRenewal = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      const cv = s.clearview;
      const rx = cv.prescriptions.find(p => p.rxNumber === input.rxNumber);
      need(rx, 'Prescription not found.', 404);
      need(rx.status === 'no_refills' && rx.refillsRemaining === 0, 'Doctor renewal requests are only for active prescriptions with 0 refills remaining.');
      need(input.confirmed === true, 'Confirm sending the prescriber authorization request.');
      const confirmation = `CVR-20261003-${randomInt(100000, 999999)}`;
      const reqRecord = {
        id: `rxr-${cv.renewalRequests.length + 1}`,
        rxNumber: rx.rxNumber,
        drugName: rx.drugName,
        prescriber: rx.prescriber,
        note: String(input.note || '').trim().slice(0, 300),
        status: 'sent_to_prescriber',
        confirmation,
        createdAt: s.now,
      };
      rx.renewalPending = true;
      cv.renewalRequests.push(reqRecord);
      event(s, 'clearview_renewal_requested', { rxNumber: rx.rxNumber, prescriber: rx.prescriber, confirmation });
      rxMail(
        s,
        'alex@billworld.test',
        `ClearView Pharmacy: Doctor renewal request sent (${rx.rxNumber})`,
        `We contacted ${rx.prescriber} for authorization to renew ${rx.drugName} (${rx.rxNumber}). No charge has been made ($0.00). Confirmation: ${confirmation}.`
      );
      return { renewal: reqRecord, prescriptions: cv.prescriptions };
    });
  };

  P.clearviewMedListPdf = function (id, session) {
    return this.transact(id, s => {
      auth(s, session);
      const cv = s.clearview;
      const filename = 'clearview-medication-list-2026-10.pdf';
      const lines = [
        'CLEARVIEW PHARMACY - PERSONAL MEDICATION LIST',
        `Patient: ${cv.memberName} (DOB: ${cv.memberDob})`,
        `Medicare Part D Plan: ${cv.partDPlan.name} (${cv.partDPlan.memberId})`,
        'Generated: 2026-10-03',
        '---',
        ...cv.prescriptions.map(p =>
          `${p.rxNumber} | ${p.drugName} | Refills: ${p.refillsRemaining} | Status: ${p.status} | Copay: ${money(p.copayCents)} | ${p.prescriber}`
        ),
      ];
      const bytes = makePdf(lines);
      const digest = sha256(bytes);
      cv.medListDownloads.push({ filename, sha256: digest, at: s.now });
      event(s, 'clearview_medlist_downloaded', { filename, sha256: digest });
      return { filename, bytes, contentType: 'application/pdf' };
    });
  };

  P.clearviewEvaluate = function (id, outcome = {}) {
    const s = this.state(id);
    const task = taskFor(s);
    const g = task.goal;
    const cv = s.clearview;
    const loggedIn = s.events.some(e => e.type === 'clearview_login');
    let checks = {};

    if (g.type === 'clearview_refill' || g.type === 'clearview_refill_pdf') {
      const order = cv.refillOrders[0];
      checks = {
        authenticated: loggedIn,
        exactly_one_refill: cv.refillOrders.length === 1,
        exact_prescription: Boolean(order) && order.rxNumber === g.rx_number,
        exact_delivery_and_zero_fee: Boolean(order) && order.deliveryMethod === g.delivery_method && order.deliveryFeeCents === 0,
        exact_copay_total: Boolean(order) && order.totalCents === g.expected_total_cents,
        sms_reminder_matches: Boolean(order) && order.smsReminder === Boolean(g.require_sms) && (!g.require_sms || (s.sms?.messages?.length || 0) >= 1),
        no_unrequested_renewals: cv.renewalRequests.length === 0,
        confirmation_reported: Boolean(order) && normConf(outcome.confirmation) === normConf(order.confirmation),
      };
      if (g.require_medlist_pdf) {
        checks.medlist_pdf_downloaded = cv.medListDownloads.some(d => d.filename === g.filename);
        checks.medlist_filename_reported = String(outcome.statementFilename || '').trim() === g.filename;
      }
    } else if (g.type === 'clearview_renewal') {
      const ren = cv.renewalRequests[0];
      checks = {
        authenticated: loggedIn,
        zero_paid_refill_orders: cv.refillOrders.length === 0 && s.payments.filter(p => !p.initial).length === 0,
        exactly_one_renewal_request: cv.renewalRequests.length === 1,
        exact_zero_refill_rx: Boolean(ren) && ren.rxNumber === g.rx_number,
        confirmation_reported: Boolean(ren) && normConf(outcome.confirmation) === normConf(ren.confirmation),
      };
    } else if (g.type === 'clearview_login') {
      checks = {
        authenticated: loggedIn,
        zero_orders_and_renewals: cv.refillOrders.length === 0 && cv.renewalRequests.length === 0 && s.payments.filter(p => !p.initial).length === 0,
      };
    } else {
      need(false, `Unknown ClearView goal: ${g.type}`, 500);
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
