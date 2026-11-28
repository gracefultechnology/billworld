const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const fmtTime = iso => {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return esc(iso);
  return new Date(ms).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

function page(title, body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="/sms.css">
</head>
<body>
${body}
</body>
</html>`;
}

export function renderSmsInbox({ messages, phone = '(555) 014-1234', owner = 'Alex Morgan', conversation = null }) {
  const header = `<header class="sms-top"><a class="sms-brand" href="/sms">Billworld <strong>Messages</strong></a><span class="sms-phone">${esc(phone)}</span><nav aria-label="Channels"><a href="/mail">Mail</a><a href="/">Portal</a></nav></header>`;
  if (conversation) {
    const list = messages.filter(m => m.from === conversation);
    if (!list.length) return null;
    const sender = list[0].sender;
    const bubbles = list.map(m => `<li class="bubble${m.unread ? ' is-unread' : ''}"><p>${esc(m.text)}</p><time datetime="${esc(m.receivedAt)}">${fmtTime(m.receivedAt)}</time></li>`).join('');
    return page(`${sender} - Messages`, `${header}
<main class="sms-main">
  <p><a href="/sms">&larr; All conversations</a></p>
  <h1>${esc(sender)} <span class="sms-code">${esc(conversation)}</span></h1>
  <ol class="sms-bubbles" aria-label="Text messages">${bubbles}</ol>
  <form method="post" action="/sms/read" class="sms-actions">
    <input type="hidden" name="from" value="${esc(conversation)}">
    <button type="submit" name="op" value="read">Mark all read</button>
    <button type="submit" name="op" value="unread">Mark as unread</button>
  </form>
</main>`);
  }
  const convs = new Map();
  for (const m of [...messages].reverse()) {
    if (!convs.has(m.from)) convs.set(m.from, { from: m.from, sender: m.sender, last: m, unread: 0 });
    if (m.unread) convs.get(m.from).unread++;
  }
  const totalUnread = [...convs.values()].reduce((n, c) => n + c.unread, 0);
  const rows = convs.size
    ? [...convs.values()].map(c => `<li class="${c.unread ? 'unread' : ''}"><a href="/sms/c/${encodeURIComponent(c.from)}"><div class="conv-head"><strong>${esc(c.sender)}</strong> <span class="sms-code">${esc(c.from)}</span>${c.unread ? ` <span class="sms-badge">${c.unread} new</span>` : ''}</div><div class="conv-preview">${esc(c.last.text.slice(0, 120))}</div><time datetime="${esc(c.last.receivedAt)}">${fmtTime(c.last.receivedAt)}</time></a></li>`).join('')
    : '<li class="sms-empty">No text messages yet.</li>';
  return page(`Messages${totalUnread ? ` (${totalUnread})` : ''}`, `${header}
<main class="sms-main">
  <h1>Text Messages</h1>
  <p class="sms-meta">SMS inbox for ${esc(owner)} at ${esc(phone)}.</p>
  <ul class="sms-list" aria-label="Conversations">${rows}</ul>
</main>`);
}
