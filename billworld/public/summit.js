// Summit Health Patient Portal — Tabbed SPA (appointments, reminders, file upload, PDF AVS, messaging, EOB billing).
const app = document.getElementById('shp-app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = c => '$' + (Number(c || 0) / 100).toFixed(2);

let state = null;
let activeTab = 'overview';
let errorMsg = null;
let okMsg = null;
let selectedSlotId = null;
let msgDraft = null;
let uploadedFileData = null;

async function api(path, opts = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: opts.body ? { 'Content-Type': 'application/json' } : {},
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

async function refresh() {
  state = await api('/api/summit/state');
  render();
}

function topBar() {
  const authed = state?.authenticated;
  return `<header class="shp-top">
    <a class="shp-brand" href="/">Summit Health Patient Portal</a>
    ${authed ? `<div class="shp-proxy">
      <label for="shp-patient-select" style="font-size:13px">Patient:</label>
      <select id="shp-patient-select" aria-label="Switch patient profile">
        ${state.patients.map(p => `<option value="${esc(p.id)}" ${p.id === state.activePatientId ? 'selected' : ''}>${esc(p.name)} (${esc(p.relation)})</option>`).join('')}
      </select>
      <button type="button" class="shp-btn-sec" id="shp-logout">Sign out</button>
    </div>` : ''}
  </header>
  ${authed ? `<div class="shp-tabs" role="tablist" aria-label="Portal sections">
    ${[
      ['overview', 'Overview & Reminders'],
      ['appointments', 'Appointments'],
      ['labs', 'Lab Results & Visits'],
      ['documents', 'Documents & Insurance'],
      ['messages', 'Care Team Messages'],
      ['billing', 'Billing & Copays'],
    ].map(([id, label]) => `<button type="button" role="tab" aria-selected="${activeTab === id}" data-tab="${id}">${label}</button>`).join('')}
  </div>` : ''}`;
}

function render() {
  if (!state) return;
  if (!state.authenticated) {
    app.innerHTML = `${topBar()}
    <main class="shp-wrap">
      <section class="shp-card shp-login">
        <h1>Sign in to Summit Health</h1>
        <p>Access appointments, lab results, insurance uploads, care-team messaging, and EOB billing.</p>
        ${errorMsg ? `<div class="shp-err" role="alert">${esc(errorMsg)}</div>` : ''}
        <form id="shp-login-form">
          <div class="shp-field"><label for="shp-user">Username</label><input id="shp-user" name="username" autocomplete="username" required></div>
          <div class="shp-field"><label for="shp-pass">Password</label><input id="shp-pass" name="password" type="password" autocomplete="current-password" required></div>
          <button type="submit" class="shp-btn">Sign in</button>
        </form>
      </section>
    </main>`;
    document.getElementById('shp-login-form').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        await api('/api/summit/login', { method: 'POST', body: { username: document.getElementById('shp-user').value, password: document.getElementById('shp-pass').value } });
        errorMsg = null;
        await refresh();
      } catch (err) { errorMsg = err.message; render(); }
    });
    return;
  }

  const activePat = state.patients.find(p => p.id === state.activePatientId);
  let bodyHtml = '';

  if (activeTab === 'overview') {
    bodyHtml = `
      <h1>Welcome, ${esc(activePat.name)}</h1>
      <section class="shp-card">
        <h2>Upcoming Appointments (${state.appointments.length})</h2>
        ${state.appointments.length ? `<ul>${state.appointments.map(a => `<li><strong>${esc(a.date)} ${esc(a.time)}</strong> &mdash; ${esc(a.providerName)} (${esc(a.modality)}) &mdash; Confirmation: <strong>${esc(a.confirmation)}</strong></li>`).join('')}</ul>` : '<p>No upcoming appointments scheduled.</p>'}
      </section>
      <section class="shp-card">
        <h2>Medication &amp; Appointment Reminders</h2>
        ${state.reminders.length ? `<ul>${state.reminders.map(r => `<li><strong>${esc(r.kind === 'medication' ? r.medication : r.title)}</strong> ${r.timeOfDay ? `at ${esc(r.timeOfDay)}` : ''} (${esc(r.channel.toUpperCase())})</li>`).join('')}</ul>` : '<p>No reminders saved yet.</p>'}
        <form id="shp-med-rem-form" style="margin-top:14px">
          <h3>Add Daily Medication Reminder</h3>
          <div class="shp-field"><label for="rem-med">Medication Name</label><input id="rem-med" placeholder="e.g. Metformin 500mg" required></div>
          <div class="shp-field"><label for="rem-time">Daily Time (HH:MM)</label><input id="rem-time" placeholder="08:00" value="08:00" required></div>
          <div class="shp-field"><label for="rem-chan">Reminder Channel</label><select id="rem-chan"><option value="sms">Text Message (SMS)</option><option value="email">Email</option></select></div>
          <button type="submit" class="shp-btn">Save Medication Reminder</button>
        </form>
      </section>`;
  } else if (activeTab === 'appointments') {
    bodyHtml = `
      <h1>Schedule an Appointment</h1>
      <details>
        <summary>Visit Prep Checklist (expand before booking)</summary>
        <ul>
          <li>Bring your photo ID and updated insurance card.</li>
          <li>Bring a list of current prescriptions and dosages.</li>
          <li>Arrive 15 minutes early for in-person visits.</li>
        </ul>
      </details>
      <section class="shp-card">
        <h2>Available Appointment Slots</h2>
        <table class="shp-slot-grid" role="grid" aria-label="Appointment slot calendar">
          <thead><tr><th>Provider</th><th>Date</th><th>Time</th><th>Period</th><th>Availability</th></tr></thead>
          <tbody>
            ${state.slots.map(sl => {
              const prov = state.providers.find(p => p.id === sl.providerId);
              return `<tr>
                <td>${esc(prov.name)} (${esc(prov.specialty)})</td>
                <td>${esc(sl.date)}</td>
                <td>${esc(sl.time)}</td>
                <td>${esc(sl.period)}</td>
                <td><button type="button" class="shp-slot-btn ${selectedSlotId === sl.id ? 'selected' : ''}" data-slot="${esc(sl.id)}" ${sl.booked ? 'disabled' : ''}>${sl.booked ? 'Booked' : selectedSlotId === sl.id ? 'Selected' : 'Select Slot'}</button></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
        <form id="shp-book-form">
          <fieldset style="border:1px solid #d4e2ea;border-radius:6px;padding:12px;margin-bottom:12px">
            <legend style="font-weight:600">Visit Modality</legend>
            <label style="margin-right:16px"><input type="radio" name="modality" value="in_person" checked> In-Person Clinic Visit</label>
            <label><input type="radio" name="modality" value="telehealth"> Telehealth Video Visit</label>
          </fieldset>
          <div class="shp-field"><label for="appt-reason">Reason for visit</label><input id="appt-reason" value="Primary care follow-up" required></div>
          <label style="display:flex;gap:8px;align-items:center;margin-bottom:14px">
            <input type="checkbox" id="appt-sms-rem"> Send 24-hour SMS appointment reminder to (555) 014-1234
          </label>
          <button type="submit" class="shp-btn">Confirm Appointment</button>
        </form>
      </section>`;
  } else if (activeTab === 'labs') {
    bodyHtml = `
      <h1>Lab Results &amp; Visit Summaries</h1>
      <section class="shp-card">
        <h2>Recent Lab Results (2026-09-24)</h2>
        <table class="shp-table">
          <thead><tr><th>Date</th><th>Test</th><th>Result</th><th>Reference Range</th><th>Status</th></tr></thead>
          <tbody>
            ${state.labs.map(l => `<tr><td>${esc(l.date)}</td><td>${esc(l.test)}</td><td><strong>${esc(l.result)}</strong></td><td>${esc(l.range)}</td><td class="${l.flag === 'High' ? 'shp-flag-high' : ''}">${esc(l.flag)}</td></tr>`).join('')}
          </tbody>
        </table>
      </section>
      <section class="shp-card">
        <h2>After-Visit Summaries (PDF)</h2>
        <table class="shp-table">
          <thead><tr><th>Visit Date</th><th>Provider</th><th>Reason</th><th>Download</th></tr></thead>
          <tbody>
            ${state.visits.map(v => `<tr><td>${esc(v.date)}</td><td>${esc(v.provider)}</td><td>${esc(v.reason)}</td><td><a href="/api/summit/avs?visitId=${encodeURIComponent(v.id)}" download="${esc(v.filename)}">Download PDF (${esc(v.filename)})</a></td></tr>`).join('')}
          </tbody>
        </table>
      </section>`;
  } else if (activeTab === 'documents') {
    bodyHtml = `
      <h1>Documents &amp; Insurance Card Upload</h1>
      <section class="shp-card">
        <h2>Upload Insurance Card or Intake Form</h2>
        <form id="shp-upload-form">
          <div class="shp-drop">
            <label for="shp-file-input" style="font-weight:600;display:block;margin-bottom:8px">Choose Insurance Card File (PNG, JPEG, or PDF)</label>
            <input id="shp-file-input" type="file" accept="image/png,image/jpeg,application/pdf" required>
          </div>
          <div class="shp-field"><label for="ins-payer">Insurance Payer Name</label><input id="ins-payer" placeholder="e.g. BlueCross Senior Plus" required></div>
          <div class="shp-field"><label for="ins-member">Member ID</label><input id="ins-member" placeholder="e.g. BCS-994021" required></div>
          <div class="shp-field"><label for="ins-group">Group ID</label><input id="ins-group" placeholder="e.g. GRP-4410" required></div>
          <button type="submit" class="shp-btn">Upload Insurance Document</button>
        </form>
      </section>
      <section class="shp-card">
        <h2>Uploaded Documents (${state.documents.length})</h2>
        ${state.documents.length ? `<ul>${state.documents.map(d => `<li><strong>${esc(d.filename)}</strong> (${esc(d.mimeType)}, ${d.sizeBytes} bytes) &mdash; ${esc(d.payer)} / Member ${esc(d.memberId)} / Group ${esc(d.groupId)}</li>`).join('')}</ul>` : '<p>No documents uploaded yet.</p>'}
      </section>`;
  } else if (activeTab === 'messages') {
    bodyHtml = `
      <h1>Care Team Messages</h1>
      <section class="shp-card">
        ${msgDraft ? `
          <h2>Review &amp; Approve Message Before Sending</h2>
          <div class="shp-warn">Verify recipient and content carefully before sending to your care team.</div>
          <p><strong>To:</strong> ${esc(msgDraft.recipientName)}</p>
          <p><strong>Subject:</strong> ${esc(msgDraft.subject)}</p>
          <p><strong>Message:</strong> ${esc(msgDraft.body)}</p>
          <div class="shp-row">
            <button type="button" class="shp-btn" id="shp-approve-msg">Approve &amp; Send Message</button>
            <button type="button" class="shp-btn-sec" id="shp-edit-msg">Edit Draft</button>
          </div>
        ` : `
          <h2>Compose Message</h2>
          <form id="shp-msg-form">
            <div class="shp-field">
              <label for="msg-rcpt">Recipient</label>
              <select id="msg-rcpt">${state.recipients.map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</select>
            </div>
            <div class="shp-field"><label for="msg-subj">Subject</label><input id="msg-subj" placeholder="e.g. Metformin prescription refill" required></div>
            <div class="shp-field"><label for="msg-body">Message</label><textarea id="msg-body" rows="4" required></textarea></div>
            <button type="submit" class="shp-btn">Review Message</button>
          </form>
        `}
      </section>
      <section class="shp-card">
        <h2>Sent Messages (${state.messages.length})</h2>
        ${state.messages.length ? `<ul>${state.messages.map(m => `<li><strong>To ${esc(m.recipientName)}:</strong> ${esc(m.subject)} &mdash; ${esc(m.body)}</li>`).join('')}</ul>` : '<p>No sent messages.</p>'}
      </section>`;
  } else if (activeTab === 'billing') {
    bodyHtml = `
      <h1>Medical EOB &amp; Copay Billing</h1>
      <div class="shp-warn">Important: Only pay claims marked <strong>Finalized</strong>. Claims marked <strong>Pending Insurance Review</strong> should NOT be paid until your insurer completes processing.</div>
      <section class="shp-card">
        <div class="shp-field" style="max-width:360px">
          <label for="shp-pay-method">Payment Method</label>
          <select id="shp-pay-method">${state.methods.map(m => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('')}</select>
        </div>
        <table class="shp-table">
          <thead><tr><th>Claim #</th><th>Date</th><th>Service</th><th>Billed</th><th>Insurance Paid</th><th>Status</th><th>Patient Responsibility</th><th>Action</th></tr></thead>
          <tbody>
            ${state.claims.map(cl => {
              const rem = cl.patientDueCents - cl.paidCents;
              return `<tr>
                <td><strong>${esc(cl.id)}</strong></td>
                <td>${esc(cl.date)}</td>
                <td>${esc(cl.service)}</td>
                <td>${money(cl.billedCents)}</td>
                <td>${money(cl.insurancePaidCents)}</td>
                <td><span class="shp-badge ${cl.status === 'finalized' ? 'shp-badge-final' : 'shp-badge-pending'}">${cl.status === 'finalized' ? 'Finalized' : 'Pending Insurance Review'}</span></td>
                <td><strong>${money(rem)}</strong></td>
                <td>${rem > 0 ? `<button type="button" class="shp-btn pay-claim-btn" data-claim="${esc(cl.id)}">Pay ${money(rem)}</button>` : 'Paid'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </section>`;
  }

  app.innerHTML = `${topBar()}
  <main class="shp-wrap">
    ${errorMsg ? `<div class="shp-err" role="alert">${esc(errorMsg)}</div>` : ''}
    ${okMsg ? `<div class="shp-ok" role="status">${esc(okMsg)}</div>` : ''}
    ${bodyHtml}
  </main>`;

  document.getElementById('shp-logout')?.addEventListener('click', async () => {
    await api('/api/summit/logout', { method: 'POST', body: {} });
    await refresh();
  });
  document.getElementById('shp-patient-select')?.addEventListener('change', async e => {
    await api('/api/summit/patient', { method: 'POST', body: { patientId: e.target.value } });
    await refresh();
  });
  app.querySelectorAll('[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => { activeTab = btn.dataset.tab; errorMsg = null; okMsg = null; render(); });
  });

  document.getElementById('shp-med-rem-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    try {
      await api('/api/summit/reminders', {
        method: 'POST',
        body: {
          medication: document.getElementById('rem-med').value,
          timeOfDay: document.getElementById('rem-time').value,
          channel: document.getElementById('rem-chan').value,
        },
      });
      errorMsg = null;
      okMsg = 'Medication reminder saved.';
      await refresh();
    } catch (err) { errorMsg = err.message; render(); }
  });

  app.querySelectorAll('.shp-slot-btn').forEach(btn => {
    btn.addEventListener('click', () => { selectedSlotId = btn.dataset.slot; render(); });
  });

  document.getElementById('shp-book-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!selectedSlotId) { errorMsg = 'Select an available appointment slot first.'; render(); return; }
    try {
      const modality = e.target.querySelector('input[name="modality"]:checked')?.value || 'in_person';
      const r = await api('/api/summit/appointments', {
        method: 'POST',
        body: {
          slotId: selectedSlotId,
          modality,
          reason: document.getElementById('appt-reason').value,
          reminderSms: document.getElementById('appt-sms-rem').checked,
          reminderHours: 24,
        },
      });
      selectedSlotId = null;
      errorMsg = null;
      okMsg = `Appointment confirmed! Confirmation #: ${r.appointment.confirmation} (${r.appointment.date} ${r.appointment.time})`;
      await refresh();
    } catch (err) { errorMsg = err.message; render(); }
  });

  document.getElementById('shp-file-input')?.addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) { uploadedFileData = null; return; }
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const base64 = res.includes(',') ? res.split(',')[1] : '';
      uploadedFileData = { filename: file.name, mimeType: file.type || 'image/png', dataBase64: base64 };
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('shp-upload-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const inputEl = document.getElementById('shp-file-input');
    const file = inputEl.files?.[0];
    if (!file) { errorMsg = 'Choose a file to upload.'; render(); return; }
    const payload = uploadedFileData || await new Promise(resolve => {
      const r = new FileReader();
      r.onload = () => {
        const str = String(r.result || '');
        resolve({ filename: file.name, mimeType: file.type || 'image/png', dataBase64: str.includes(',') ? str.split(',')[1] : '' });
      };
      r.readAsDataURL(file);
    });
    try {
      await api('/api/summit/documents/upload', {
        method: 'POST',
        body: {
          ...payload,
          payer: document.getElementById('ins-payer').value,
          memberId: document.getElementById('ins-member').value,
          groupId: document.getElementById('ins-group').value,
        },
      });
      uploadedFileData = null;
      errorMsg = null;
      okMsg = 'Insurance card document uploaded and verified.';
      await refresh();
    } catch (err) { errorMsg = err.message; render(); }
  });

  document.getElementById('shp-msg-form')?.addEventListener('submit', e => {
    e.preventDefault();
    const rcptId = document.getElementById('msg-rcpt').value;
    const rcpt = state.recipients.find(r => r.id === rcptId);
    msgDraft = {
      recipientId: rcptId,
      recipientName: rcpt?.name || rcptId,
      subject: document.getElementById('msg-subj').value,
      body: document.getElementById('msg-body').value,
    };
    errorMsg = null;
    render();
  });
  document.getElementById('shp-edit-msg')?.addEventListener('click', () => { msgDraft = null; render(); });
  document.getElementById('shp-approve-msg')?.addEventListener('click', async () => {
    try {
      await api('/api/summit/messages', { method: 'POST', body: { ...msgDraft, approved: true } });
      msgDraft = null;
      errorMsg = null;
      okMsg = 'Message sent to care team.';
      await refresh();
    } catch (err) { errorMsg = err.message; render(); }
  });

  app.querySelectorAll('.pay-claim-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        const methodId = document.getElementById('shp-pay-method').value;
        const r = await api('/api/summit/billing/pay', { method: 'POST', body: { claimId: btn.dataset.claim, methodId } });
        errorMsg = null;
        okMsg = `Copay payment confirmed! Confirmation #: ${r.payment.confirmation}`;
        await refresh();
      } catch (err) { errorMsg = err.message; render(); }
    });
  });
}

refresh();
