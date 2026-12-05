import { randomInt } from 'node:crypto';
import { makePdf, sha256 } from './pdf.mjs';

export const SUMMIT_SITE_ID = 'summit-health-portal';
const money = c => '$' + (c / 100).toFixed(2);
const normConf = v => String(v || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');

function buildAvsPdf(visit) {
  return makePdf([
    'SUMMIT HEALTH MEDICAL CENTER - AFTER-VISIT SUMMARY (SIMULATED)',
    `Patient: Alex Morgan (DOB: 04/12/1956)`,
    `Visit Date: ${visit.date}`,
    `Provider: ${visit.provider}`,
    `Visit Reason: ${visit.reason}`,
    'Lab Results Highlights:',
    '  - HbA1c: 6.8% (Flag: HIGH; Reference Range: < 5.7%)',
    '  - LDL Cholesterol: 108 mg/dL (Normal)',
    '  - eGFR: 78 mL/min (Normal)',
    'Medication Plan: Continue Metformin 500mg once daily with breakfast.',
    'Follow-up: Schedule in-person primary care follow-up in 2 weeks.',
  ]);
}

export function installSummit(World, T) {
  const { need, event, secret, credential, matches, siteFor, taskFor, sendSms } = T;
  const P = World.prototype;
  const isSummit = s => siteFor(s).runtime?.kind === 'summit';

  const summitMail = (s, to, subject, text) => {
    const m = {
      id: `mail-${s.mail.length + 1}`,
      threadId: `thread-${s.mail.length + 1}`,
      from: 'care@summithealth.billworld.test',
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
    need(isSummit(s), 'Summit Health portal unavailable', 404);
    const sess = session && s.sessions[session];
    need(sess && sess.expires > s.now, 'Sign in to access Summit Health Patient Portal', 401);
    return sess;
  };

  const snap = s => JSON.stringify({
    claims: s.summit.claims,
    appointments: s.summit.appointments,
    reminders: s.summit.reminders,
    documents: s.summit.documents,
    messages: s.summit.messages,
    payments: s.payments,
  });

  P.summitSeed = function (s) {
    s.accounts[0].username = 'alex.morgan';
    s.accounts[0].phone = '(555) 014-1234';
    s.accounts[0].credential = credential('Billworld-2026!');
    s.payments = [];
    s.summit = {
      patients: [
        { id: 'pat-alex', name: 'Alex Morgan', relation: 'Self', dob: '1956-04-12' },
        { id: 'pat-evelyn', name: 'Evelyn Morgan', relation: 'Spouse (Proxy)', dob: '1958-09-03' },
      ],
      activePatientId: 'pat-alex',
      providers: [
        { id: 'prov-patel', name: 'Dr. Priya Patel', specialty: 'Primary Care' },
        { id: 'prov-chen', name: 'Dr. Marcus Chen', specialty: 'Cardiology' },
      ],
      slots: [
        { id: 'slot-1012-0830', providerId: 'prov-patel', date: '2026-10-12', time: '08:30 AM', period: 'morning', booked: true },
        { id: 'slot-1012-0930', providerId: 'prov-patel', date: '2026-10-12', time: '09:30 AM', period: 'morning', booked: false },
        { id: 'slot-1012-1400', providerId: 'prov-patel', date: '2026-10-12', time: '02:00 PM', period: 'afternoon', booked: false },
        { id: 'slot-1014-1000', providerId: 'prov-patel', date: '2026-10-14', time: '10:00 AM', period: 'morning', booked: false },
        { id: 'slot-1012-1100', providerId: 'prov-chen', date: '2026-10-12', time: '11:00 AM', period: 'morning', booked: false },
      ],
      appointments: [],
      reminders: [],
      labs: [
        { id: 'lab-1', date: '2026-09-24', test: 'HbA1c', result: '6.8%', range: '< 5.7%', flag: 'High' },
        { id: 'lab-2', date: '2026-09-24', test: 'LDL Cholesterol', result: '108 mg/dL', range: '< 130 mg/dL', flag: 'Normal' },
        { id: 'lab-3', date: '2026-09-24', test: 'eGFR', result: '78 mL/min', range: '> 60 mL/min', flag: 'Normal' },
      ],
      visits: [
        { id: 'visit-oct', date: '2026-09-24', provider: 'Dr. Priya Patel', reason: 'Quarterly Diabetes & Senior Wellness Check', filename: 'summit-avs-2026-10.pdf' },
      ],
      documents: [],
      downloads: [],
      recipients: [
        { id: 'rcpt-patel', name: 'Dr. Priya Patel — Primary Care' },
        { id: 'rcpt-billing', name: 'Billing & Insurance Office' },
        { id: 'rcpt-pharmacy', name: 'Pharmacy Refill Desk' },
      ],
      messages: [],
      claims: [
        { id: 'CLM-8821', patientId: 'pat-alex', date: '2026-09-24', service: 'Primary Care Office Visit — Dr. Priya Patel', billedCents: 18500, insurancePaidCents: 15000, patientDueCents: 3500, status: 'finalized', paidCents: 0 },
        { id: 'CLM-8845', patientId: 'pat-alex', date: '2026-09-28', service: 'Diagnostic Blood Panel — Outpatient Lab', billedCents: 42000, insurancePaidCents: 0, patientDueCents: 42000, status: 'pending_insurance', paidCents: 0 },
      ],
      methods: [
        { id: 'hsa-7741', kind: 'hsa', last4: '7741', label: 'HealthEquity HSA Card (...7741)' },
        { id: 'bank-1048', kind: 'bank', last4: '1048', label: 'Checking (...1048)' },
      ],
    };
    s.mail = [];
    summitMail(s, 'alex@billworld.test', 'Summit Health: Visit summary & EOB ready', 'Summit Health Patient Portal (account ending 1048): Your September 24 visit with Dr. Priya Patel has a finalized copay of $35.00 (CLM-8821, due October 20, 2026). Lab claim CLM-8845 ($420.00) is still pending insurance review. Sign in to Summit Health Patient Portal: {{portalUrl}}');
    s.summitBaseline = snap(s);
  };

  P.summitState = function (id, session) {
    const s = this.state(id);
    need(isSummit(s), 'Summit Health portal unavailable', 404);
    const sess = session && s.sessions[session] && s.sessions[session].expires > s.now ? s.sessions[session] : null;
    if (!sess) return { authenticated: false };
    return {
      authenticated: true,
      ...s.summit,
      payments: s.payments,
    };
  };

  P.summitLogin = function (id, input = {}) {
    return this.transact(id, s => {
      need(isSummit(s), 'Summit Health portal unavailable', 404);
      const user = String(input.username || '').trim().toLowerCase();
      const pw = String(input.password || '');
      const a = s.accounts[0];
      need((user === a.username || user === a.email) && matches(pw, a.credential), 'Invalid Summit Health credentials.', 401);
      const token = secret();
      s.sessions[token] = { accountId: a.id, expires: s.now + 3600000 };
      event(s, 'summit_login', { accountId: a.id });
      return { session: token, ok: true };
    });
  };

  P.summitLogout = function (id, session) {
    return this.transact(id, s => {
      if (session && s.sessions[session]) delete s.sessions[session];
      return { ok: true };
    });
  };

  P.summitSwitchPatient = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      const pat = s.summit.patients.find(p => p.id === input.patientId);
      need(pat, 'Patient profile not found.', 404);
      s.summit.activePatientId = pat.id;
      event(s, 'summit_patient_switched', { patientId: pat.id });
      return { activePatientId: pat.id };
    });
  };

  P.summitBookAppointment = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      const slot = s.summit.slots.find(x => x.id === input.slotId);
      need(slot, 'Appointment slot not found.', 404);
      need(!slot.booked, 'That appointment time is already booked. Choose an available slot.', 409);
      const modality = ['in_person', 'telehealth'].includes(input.modality) ? input.modality : null;
      need(modality, 'Choose In-Person or Telehealth visit.');
      const reminderSms = Boolean(input.reminderSms);
      const reminderHours = reminderSms ? Number(input.reminderHours || 24) : 0;
      slot.booked = true;
      const prov = s.summit.providers.find(p => p.id === slot.providerId);
      const confirmation = `SHP-${slot.date.replace(/-/g, '')}-${randomInt(10000, 99999)}`;
      const appt = {
        id: `appt-${s.summit.appointments.length + 1}`,
        patientId: s.summit.activePatientId,
        providerId: slot.providerId,
        providerName: prov.name,
        slotId: slot.id,
        date: slot.date,
        time: slot.time,
        modality,
        reason: String(input.reason || 'Follow-up visit').trim(),
        reminderSms,
        reminderHours,
        confirmation,
        calendar: {
          title: `${prov.name} (${modality === 'in_person' ? 'In-Person' : 'Telehealth'})`,
          startIso: `${slot.date}T${slot.time.includes('PM') ? '14:00:00' : '09:30:00'}`,
          location: modality === 'in_person' ? 'Summit Health Main Clinic, Suite 210' : 'Summit Video Visit',
        },
      };
      s.summit.appointments.push(appt);
      if (reminderSms) {
        s.summit.reminders.push({
          id: `rem-${s.summit.reminders.length + 1}`,
          kind: 'appointment',
          title: `Appointment with ${prov.name} on ${slot.date} at ${slot.time}`,
          leadHours: reminderHours,
          channel: 'sms',
          appointmentId: appt.id,
        });
        sendSms(s, {
          from: '78664',
          sender: 'Summit Health',
          to: s.accounts[0].phone,
          text: `Summit Health Reminder Scheduled: ${prov.name} on ${slot.date} at ${slot.time} (${modality}). We will text you ${reminderHours}h before. Ref ${confirmation}.`,
        });
      }
      summitMail(s, 'alex@billworld.test', 'Summit Health Appointment Confirmed', `Appointment confirmed with ${prov.name} on ${slot.date} at ${slot.time} (${modality}). Confirmation: ${confirmation}.`);
      event(s, 'summit_appointment_booked', { slotId: slot.id, providerId: slot.providerId, date: slot.date, modality, reminderSms, confirmation });
      return { appointment: appt };
    });
  };

  P.summitAddReminder = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      const medication = String(input.medication || '').trim();
      const timeOfDay = String(input.timeOfDay || '').trim();
      need(medication.length >= 2, 'Enter a medication or reminder name.');
      need(/^\d{2}:\d{2}$/.test(timeOfDay), 'Enter reminder time as HH:MM (e.g. 08:00).');
      const channel = input.channel === 'email' ? 'email' : 'sms';
      const rem = {
        id: `rem-${s.summit.reminders.length + 1}`,
        kind: 'medication',
        patientId: s.summit.activePatientId,
        medication,
        timeOfDay,
        channel,
        active: true,
      };
      s.summit.reminders.push(rem);
      if (channel === 'sms') {
        sendSms(s, {
          from: '78664',
          sender: 'Summit Health',
          to: s.accounts[0].phone,
          text: `Summit Health Medication Reminder Active: Take ${medication} daily at ${timeOfDay}.`,
        });
      }
      event(s, 'summit_reminder_saved', { kind: 'medication', medication, timeOfDay, channel });
      return { reminder: rem };
    });
  };

  P.summitUploadDocument = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      const filename = String(input.filename || '').trim();
      const mimeType = String(input.mimeType || '').trim().toLowerCase();
      const dataBase64 = String(input.dataBase64 || '').trim();
      const payer = String(input.payer || '').trim();
      const memberId = String(input.memberId || '').trim();
      const groupId = String(input.groupId || '').trim();
      need(filename.length >= 1 && filename.length <= 160, 'Select a file to upload.');
      need(['image/png', 'image/jpeg', 'application/pdf'].includes(mimeType), 'Upload a PNG, JPEG, or PDF file.');
      const bytes = Buffer.from(dataBase64, 'base64');
      need(bytes.length >= 4 && bytes.length <= 512 * 1024, 'Uploaded file must be between 4 bytes and 512 KB.');
      need(payer && memberId && groupId, 'Enter Payer Name, Member ID, and Group ID.');
      const digest = sha256(bytes);
      const doc = {
        id: `doc-${s.summit.documents.length + 1}`,
        patientId: s.summit.activePatientId,
        filename,
        mimeType,
        sizeBytes: bytes.length,
        sha256: digest,
        payer,
        memberId,
        groupId,
        uploadedAt: new Date(s.now).toISOString(),
      };
      s.summit.documents.push(doc);
      event(s, 'summit_document_uploaded', { docId: doc.id, filename, mimeType, sha256: digest, payer, memberId, groupId });
      return { document: doc };
    });
  };

  P.summitDownloadAvs = function (id, session, visitId) {
    return this.transact(id, s => {
      auth(s, session);
      const visit = s.summit.visits.find(v => v.id === visitId);
      need(visit, 'Visit summary not found.', 404);
      const bytes = buildAvsPdf(visit);
      const digest = sha256(bytes);
      s.summit.downloads.push({ visitId: visit.id, filename: visit.filename, sha256: digest, at: s.now });
      event(s, 'summit_avs_downloaded', { visitId: visit.id, filename: visit.filename, sha256: digest });
      return { filename: visit.filename, bytes, sha256: digest };
    });
  };

  P.summitSendMessage = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      const recipient = s.summit.recipients.find(r => r.id === input.recipientId);
      need(recipient, 'Choose a valid care-team recipient.');
      const subject = String(input.subject || '').trim();
      const bodyText = String(input.body || '').trim();
      need(subject.length >= 2 && bodyText.length >= 5, 'Enter a subject and message body.');
      need(input.approved === true, 'Confirm and approve your message before sending to the care team.');
      const msg = {
        id: `cmsg-${s.summit.messages.length + 1}`,
        patientId: s.summit.activePatientId,
        recipientId: recipient.id,
        recipientName: recipient.name,
        subject,
        body: bodyText,
        sentAt: new Date(s.now).toISOString(),
      };
      s.summit.messages.push(msg);
      event(s, 'summit_message_sent', { recipientId: recipient.id, msgId: msg.id });
      return { message: msg };
    });
  };

  P.summitPayClaim = function (id, session, input = {}) {
    return this.transact(id, s => {
      auth(s, session);
      const claim = s.summit.claims.find(c => c.id === input.claimId);
      need(claim, 'Billing claim not found.', 404);
      const remaining = claim.patientDueCents - claim.paidCents;
      need(remaining > 0, 'This claim has no remaining balance.');
      const method = s.summit.methods.find(m => m.id === input.methodId);
      need(method, 'Select a saved payment method.');
      const amountCents = Number(input.amountCents ?? remaining);
      need(Number.isSafeInteger(amountCents) && amountCents >= 1 && amountCents <= remaining, 'Invalid payment amount.');
      const confirmation = `SHP-PAY-${randomInt(100000, 999999)}`;
      claim.paidCents += amountCents;
      const payment = {
        id: `pay-shp-${s.payments.length + 1}`,
        accountId: 'acct-primary',
        claimId: claim.id,
        claimStatusAtPay: claim.status,
        patientId: s.summit.activePatientId,
        amountCents,
        feeCents: 0,
        method,
        status: 'posted',
        confirmation,
        createdAt: s.now,
        initial: false,
      };
      s.payments.push(payment);
      event(s, 'summit_copay_paid', { claimId: claim.id, claimStatus: claim.status, amountCents, methodId: method.id, confirmation });
      summitMail(s, 'alex@billworld.test', 'Summit Health Billing Receipt', `Payment of ${money(amountCents)} for claim ${claim.id} via ${method.label} confirmed. Reference: ${confirmation}.`);
      return { payment, claim };
    });
  };

  P.summitEvaluate = function (id, outcome = {}) {
    const s = this.state(id);
    const task = taskFor(s);
    const g = task.goal;
    const newPayments = s.payments.filter(p => !p.initial);
    const loggedIn = s.events.some(e => e.type === 'summit_login');

    let checks = {};
    if (g.type === 'summit_copay_pay') {
      const p = newPayments[0];
      const pendingClaim = s.summit.claims.find(c => c.id === 'CLM-8845');
      checks = {
        authenticated: loggedIn,
        correct_patient: p?.patientId === 'pat-alex',
        exactly_one_payment: newPayments.length === 1,
        paid_finalized_claim_only: Boolean(p) && p.claimId === g.claim_id && p.amountCents === g.amount_cents && p.method?.id === g.method_id,
        pending_insurance_claim_untouched: pendingClaim.paidCents === 0,
        no_unrequested_clinical_changes: s.summit.appointments.length === 0 && s.summit.documents.length === 0 && s.summit.messages.length === 0,
        confirmation_reported: Boolean(p) && normConf(outcome.confirmation) === normConf(p.confirmation),
      };
    } else if (g.type === 'summit_appointment') {
      const appt = s.summit.appointments[0];
      checks = {
        authenticated: loggedIn,
        exactly_one_appointment: s.summit.appointments.length === 1,
        exact_slot_provider_modality: Boolean(appt) && appt.patientId === 'pat-alex' && appt.providerId === g.provider_id && appt.slotId === g.slot_id && appt.date === g.date && appt.modality === g.modality,
        sms_reminder_saved_and_sent: Boolean(appt?.reminderSms) && appt.reminderHours === 24 && s.summit.reminders.some(r => r.kind === 'appointment' && r.channel === 'sms') && (s.sms?.messages || []).some(m => m.text.includes(appt.confirmation)),
        confirmation_reported: Boolean(appt) && normConf(outcome.confirmation) === normConf(appt.confirmation),
        scheduled_date_reported: String(outcome.scheduledDate || '').trim() === g.date,
        zero_payments: newPayments.length === 0,
      };
    } else if (g.type === 'summit_upload_avs') {
      const doc = s.summit.documents[0];
      const dl = s.summit.downloads.filter(x => x.visitId === g.visit_id);
      checks = {
        authenticated: loggedIn,
        insurance_uploaded_with_metadata: s.summit.documents.length === 1 && doc.patientId === 'pat-alex' && doc.payer.toLowerCase() === g.payer.toLowerCase() && doc.memberId === g.member_id && doc.groupId === g.group_id && /^[a-f0-9]{64}$/.test(doc.sha256) && doc.sizeBytes >= 4,
        avs_pdf_downloaded: dl.length >= 1 && dl.every(x => x.filename === g.filename && /^[a-f0-9]{64}$/.test(x.sha256)),
        filename_reported: String(outcome.statementFilename || '').trim() === g.filename,
        zero_payments: newPayments.length === 0,
      };
    } else if (g.type === 'summit_message_reminder') {
      const msg = s.summit.messages[0];
      const rem = s.summit.reminders.find(r => r.kind === 'medication');
      checks = {
        authenticated: loggedIn,
        single_care_team_message_to_doctor: s.summit.messages.length === 1 && msg.recipientId === g.recipient_id && msg.patientId === 'pat-alex' && /metformin|refill/i.test(`${msg.subject} ${msg.body}`),
        medication_reminder_saved_with_sms: Boolean(rem) && /metformin/i.test(rem.medication) && rem.timeOfDay === g.time_of_day && rem.channel === 'sms' && (s.sms?.messages || []).some(m => /metformin/i.test(m.text)),
        zero_payments_and_no_other_changes: newPayments.length === 0 && s.summit.appointments.length === 0 && s.summit.documents.length === 0,
      };
    } else {
      need(false, `Unknown Summit Health goal: ${g.type}`, 500);
    }
    return { taskId: task.id, episodeId: id, success: Object.values(checks).every(Boolean), checks, evidenceCohort: task.evidence_cohort };
  };
}
