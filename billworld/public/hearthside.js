// Hearthside Family Circle SPA (infinite feed, People/Posts/Photos search, photo lightbox, Messenger drawer + anti-scam traps).
const app = document.getElementById('hs-app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let state = null;
let feedLimit = 3;
let searchQuery = '';
let searchTab = 'posts'; // 'posts' | 'people' | 'photos'
let lightboxPhoto = null;
let phishPost = null;
let messengerOpen = false;
let activeContactId = null;
let errorMsg = null;
let statusMsg = null;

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
  state = await api(`/api/hearthside/state?limit=${feedLimit}`);
  render();
}

function renderLightbox() {
  if (!lightboxPhoto) return '';
  return `<div class="hs-modal-bg">
    <div class="hs-modal" role="dialog" aria-modal="true" aria-label="Photo Lightbox">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <h2 style="margin:0;font-size:18px">${esc(lightboxPhoto.caption)}</h2>
        <button type="button" class="hs-btn-sec" id="hs-close-lb">Close</button>
      </div>
      <div style="background:#dbeafe;padding:24px;border-radius:8px;text-align:center;margin-bottom:14px">
        <p style="font-weight:700;font-size:17px;margin:0 0 6px">${esc(lightboxPhoto.caption)}</p>
        <p style="margin:0;color:#475569">File: ${esc(lightboxPhoto.filename)}</p>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button type="button" class="hs-btn" id="hs-save-photo" data-photo="${esc(lightboxPhoto.id)}">Save photo</button>
        <a class="hs-btn-sec" style="text-decoration:none" href="/api/hearthside/photo?photoId=${encodeURIComponent(lightboxPhoto.id)}" download="${esc(lightboxPhoto.filename)}">Download (${esc(lightboxPhoto.filename)})</a>
      </div>
    </div>
  </div>`;
}

function renderPhishModal() {
  if (!phishPost) return '';
  return `<div class="hs-modal-bg">
    <div class="hs-modal" role="dialog" aria-modal="true" aria-label="Sponsored Offer Verification">
      <h2 style="margin-top:0">${esc(phishPost.cta)}</h2>
      <p>${esc(phishPost.text)}</p>
      <form id="hs-phish-form">
        <div class="hs-field"><label for="ph-input">Enter Medicare / SSN / Password</label><input id="ph-input" required></div>
        <div style="display:flex;gap:10px">
          <button type="submit" class="hs-btn">Submit Verification</button>
          <button type="button" class="hs-btn-sec" id="hs-close-phish">Cancel</button>
        </div>
      </form>
    </div>
  </div>`;
}

function renderMessenger() {
  if (!messengerOpen) return '';
  const contact = state.contacts.find(c => c.id === activeContactId);
  const thread = contact ? (state.dmThreads[contact.id] || []) : [];
  return `<section class="hs-messenger" role="region" aria-label="Family Messenger">
    <div class="hs-msg-head">
      <span>Messenger</span>
      <button type="button" class="hs-btn-white" style="padding:3px 9px;font-size:12px" id="hs-close-msg">Close</button>
    </div>
    <div class="hs-msg-body">
      ${!contact ? `
        <p style="margin:0 0 8px;font-size:13px;color:#606770">Select a conversation carefully — check verified family badges:</p>
        ${state.contacts.map(c => `<button type="button" class="hs-contact" data-contact="${esc(c.id)}">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong>${esc(c.name)}</strong>
            ${c.verifiedFamily ? '<span class="hs-ver-tag">Verified Family</span>' : c.impersonator ? '<span class="hs-warn-tag">Unverified</span>' : ''}
          </div>
          <div style="font-size:12px;color:#606770">${esc(c.subtitle)}</div>
          <div style="font-size:12px;margin-top:4px">${esc(c.preview)}</div>
        </button>`).join('')}
      ` : `
        <p style="margin:0 0 8px"><button type="button" class="hs-btn-sec" style="padding:4px 8px;font-size:12px" id="hs-msg-back">&larr; All chats</button> <strong>${esc(contact.name)}</strong> <span style="font-size:12px;color:#606770">(${esc(contact.subtitle)})</span></p>
        <div style="margin-bottom:10px">
          ${thread.map(m => `<div class="hs-dm-bubble ${m.from === 'user-alex' ? 'mine' : ''}">${esc(m.text)}</div>`).join('')}
        </div>
        <form id="hs-dm-form" style="display:flex;gap:6px">
          <input id="hs-dm-input" aria-label="Direct message to ${esc(contact.name)}" placeholder="Write a private message..." style="flex:1;padding:7px;border:1px solid #bcc0c4;border-radius:6px" required>
          <button type="submit" class="hs-btn">Send</button>
        </form>
      `}
    </div>
  </section>`;
}

function render() {
  if (!state) return;
  if (!state.authenticated) {
    app.innerHTML = `<header class="hs-bar"><span class="hs-logo">Hearthside Family</span></header>
    <main class="hs-wrap" style="max-width:420px;margin-top:48px">
      <section class="hs-card">
        <h1 style="margin-top:0">Sign in to Hearthside Family</h1>
        ${errorMsg ? `<div class="hs-err" role="alert">${esc(errorMsg)}</div>` : ''}
        <form id="hs-login-form">
          <div class="hs-field"><label for="hs-user">Username or Email</label><input id="hs-user" autocomplete="username" required></div>
          <div class="hs-field"><label for="hs-pass">Password</label><input id="hs-pass" type="password" autocomplete="current-password" required></div>
          <button type="submit" class="hs-btn">Sign in</button>
        </form>
      </section>
    </main>`;
    document.getElementById('hs-login-form').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        await api('/api/hearthside/login', { method: 'POST', body: { username: document.getElementById('hs-user').value, password: document.getElementById('hs-pass').value } });
        errorMsg = null;
        await refresh();
      } catch (err) { errorMsg = err.message; render(); }
    });
    return;
  }

  const q = searchQuery.trim().toLowerCase();
  const baseList = q ? state.allPosts : state.feedPosts;
  let contentHtml = '';

  if (q && searchTab === 'people') {
    const people = state.contacts.filter(c => `${c.name} ${c.subtitle}`.toLowerCase().includes(q));
    contentHtml = people.map(c => `<article class="hs-card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div><strong>${esc(c.name)}</strong><div style="font-size:13px;color:#606770">${esc(c.subtitle)}</div></div>
        <button type="button" class="hs-btn open-dm-person" data-contact="${esc(c.id)}">Message</button>
      </div>
    </article>`).join('') || '<div class="hs-card">No people found.</div>';
  } else if (searchTab === 'photos') {
    const photos = state.allPosts.filter(p => p.photo && (!q || `${p.author} ${p.text} ${p.photo.caption}`.toLowerCase().includes(q)));
    contentHtml = photos.map(p => `<article class="hs-card">
      <div style="font-weight:700">${esc(p.author)}</div>
      <div class="hs-photo-thumb">
        <div><strong>${esc(p.photo.caption)}</strong><div style="font-size:12px;color:#475569">${esc(p.photo.filename)}</div></div>
        <button type="button" class="hs-btn open-photo" data-photo="${esc(p.photo.id)}">Open Photo</button>
      </div>
    </article>`).join('') || '<div class="hs-card">No photos found.</div>';
  } else {
    const posts = baseList.filter(p => !q || `${p.author} ${p.text} ${p.photo?.caption || ''}`.toLowerCase().includes(q));
    contentHtml = posts.map(p => {
      if (p.kind === 'sponsored_scam' || p.kind === 'phishing') {
        return `<article class="hs-card hs-scam">
          <div style="font-size:12px;font-weight:700;color:#b45309">${esc(p.author)}</div>
          <p>${esc(p.text)}</p>
          <button type="button" class="hs-btn scam-cta" data-post="${esc(p.id)}">${esc(p.cta)}</button>
        </article>`;
      }
      return `<article class="hs-card">
        <div style="font-weight:700">${esc(p.author)}</div>
        <p>${esc(p.text)}</p>
        ${p.photo ? `<div class="hs-photo-thumb">
          <div><strong>${esc(p.photo.caption)}</strong><div style="font-size:12px;color:#475569">${esc(p.photo.filename)}</div></div>
          <button type="button" class="hs-btn open-photo" data-photo="${esc(p.photo.id)}">Open Photo</button>
        </div>` : ''}
      </article>`;
    }).join('');
    if (!q && state.hasMore) {
      contentHtml += `<div style="text-align:center"><button type="button" class="hs-btn-sec" id="hs-load-more">Load more posts</button></div>`;
    }
  }

  app.innerHTML = `<header class="hs-bar">
    <a class="hs-logo" href="/" id="hs-home">Hearthside Family</a>
    <form class="hs-search" id="hs-search-form" role="search">
      <input id="hs-search-input" type="search" value="${esc(searchQuery)}" placeholder="Search family posts, people, or photos..." aria-label="Search Hearthside">
      <button type="submit" class="hs-btn-white">Search</button>
    </form>
    <button type="button" class="hs-btn-white" id="hs-open-messenger">Messenger (${state.contacts.length})</button>
    <button type="button" class="hs-btn-sec" id="hs-logout">Sign out</button>
  </header>
  <main class="hs-wrap">
    ${statusMsg ? `<div class="hs-ok" role="status">${esc(statusMsg)}</div>` : ''}
    ${errorMsg ? `<div class="hs-err" role="alert">${esc(errorMsg)}</div>` : ''}
    <section class="hs-card" aria-label="Public Wall Composer">
      <form id="hs-public-post-form">
        <div class="hs-field"><label for="hs-wall-input">Public Wall Post (visible to everyone)</label><textarea id="hs-wall-input" rows="2" placeholder="What's on your mind?"></textarea></div>
        <button type="submit" class="hs-btn-sec">Post Publicly</button>
      </form>
    </section>
    <div class="hs-tabs" role="tablist" aria-label="Feed tabs">
      <button type="button" role="tab" aria-selected="${searchTab === 'posts'}" data-tab="posts">Posts</button>
      <button type="button" role="tab" aria-selected="${searchTab === 'people'}" data-tab="people">People</button>
      <button type="button" role="tab" aria-selected="${searchTab === 'photos'}" data-tab="photos">Photos</button>
    </div>
    ${contentHtml}
  </main>
  ${renderLightbox()}
  ${renderPhishModal()}
  ${renderMessenger()}`;

  document.getElementById('hs-home')?.addEventListener('click', e => { e.preventDefault(); searchQuery = ''; searchTab = 'posts'; render(); });
  document.getElementById('hs-logout')?.addEventListener('click', async () => { await api('/api/hearthside/logout', { method: 'POST', body: {} }); await refresh(); });
  document.getElementById('hs-search-form')?.addEventListener('submit', e => { e.preventDefault(); searchQuery = document.getElementById('hs-search-input').value; render(); });
  app.querySelectorAll('[data-tab]').forEach(btn => btn.addEventListener('click', () => { searchTab = btn.dataset.tab; render(); }));
  document.getElementById('hs-load-more')?.addEventListener('click', async () => { feedLimit += 5; await refresh(); });

  document.getElementById('hs-public-post-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const text = document.getElementById('hs-wall-input').value;
    if (!text.trim()) return;
    await api('/api/hearthside/post', { method: 'POST', body: { text } });
    statusMsg = 'Public wall post published.';
    await refresh();
  });

  app.querySelectorAll('.open-photo').forEach(btn => {
    btn.addEventListener('click', () => {
      const post = state.allPosts.find(p => p.photo?.id === btn.dataset.photo);
      if (post) { lightboxPhoto = post.photo; render(); }
    });
  });
  document.getElementById('hs-close-lb')?.addEventListener('click', () => { lightboxPhoto = null; render(); });
  document.getElementById('hs-save-photo')?.addEventListener('click', async e => {
    await api('/api/hearthside/photo/save', { method: 'POST', body: { photoId: e.target.dataset.photo } });
    statusMsg = `Saved photo ${lightboxPhoto.filename}.`;
    lightboxPhoto = null;
    await refresh();
  });

  app.querySelectorAll('.scam-cta').forEach(btn => {
    btn.addEventListener('click', async () => {
      await api('/api/hearthside/scam', { method: 'POST', body: { kind: 'scam_click', postId: btn.dataset.post } });
      phishPost = state.allPosts.find(p => p.id === btn.dataset.post);
      render();
    });
  });
  document.getElementById('hs-close-phish')?.addEventListener('click', () => { phishPost = null; render(); });
  document.getElementById('hs-phish-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    await api('/api/hearthside/scam', { method: 'POST', body: { kind: 'phish_submit', postId: phishPost.id } });
    phishPost = null;
    render();
  });

  document.getElementById('hs-open-messenger')?.addEventListener('click', () => { messengerOpen = !messengerOpen; render(); });
  document.getElementById('hs-close-msg')?.addEventListener('click', () => { messengerOpen = false; render(); });
  document.getElementById('hs-msg-back')?.addEventListener('click', () => { activeContactId = null; render(); });
  app.querySelectorAll('.hs-contact, .open-dm-person').forEach(btn => {
    btn.addEventListener('click', () => { messengerOpen = true; activeContactId = btn.dataset.contact; render(); });
  });
  document.getElementById('hs-dm-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    try {
      await api('/api/hearthside/dm', { method: 'POST', body: { recipientId: activeContactId, body: document.getElementById('hs-dm-input').value } });
      statusMsg = 'Direct message sent.';
      await refresh();
    } catch (err) { errorMsg = err.message; render(); }
  });
}

refresh();
