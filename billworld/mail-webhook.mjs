function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function resolveGmailWebhookUrl(explicit) {
  if (explicit !== undefined) {
    return typeof explicit === 'string' && explicit.trim() ? explicit.trim() : null;
  }
  const env = process.env.BILLWORLD_GMAIL_WEBHOOK;
  return typeof env === 'string' && env.trim() ? env.trim() : null;
}

export function resolveMailText(text, { portalUrl = null, baseUrl = null } = {}) {
  let out = String(text ?? '');
  if (portalUrl) {
    out = out.replaceAll('{{portalUrl}}', portalUrl);
  }
  if (baseUrl) {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    out = out.replace(/(^|\s)(\/[A-Za-z][A-Za-z0-9/_-]*\?token=[A-Za-z0-9_-]+)/g, (_, pre, path) => `${pre}${cleanBase}${path}`);
  }
  return out;
}

export function renderMailHtml(text) {
  const escaped = escapeHtml(text);
  const linked = escaped.replace(/(https?:\/\/[^\s<>"')]+?)([.,;:!?)]*(?=\s|$))/g, (_, url, trail) => `<a href="${url}">${url}</a>${trail}`);
  return linked
    .split(/\n{2,}/)
    .map(paragraph => `<p>${paragraph.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export function normalizeAttachments(attachments) {
  return (attachments || []).map(item => ({
    filename: item.filename || item.name,
    mimeType: item.mimeType || item.contentType || 'application/octet-stream',
    dataBase64: item.dataBase64 || item.data || '',
  }));
}

export class MailWebhookDispatcher {
  constructor({ webhookUrl, timeoutMs = 2000 } = {}) {
    this._explicitUrl = webhookUrl;
    this.timeoutMs = timeoutMs;
    this._pending = new Map();
  }

  getUrl() {
    return resolveGmailWebhookUrl(this._explicitUrl);
  }

  setWebhookUrl(url) {
    this._explicitUrl = url;
  }

  dispatch({ episodeId, message, portalUrl = null, baseUrl = null, textOverride = null }) {
    const url = this.getUrl();
    if (!url || !message) return null;
    const text = textOverride !== null
      ? textOverride
      : resolveMailText(message.text, { portalUrl, baseUrl });
    const html = renderMailHtml(text);
    const receivedAt = typeof message.receivedAt === 'number'
      ? new Date(message.receivedAt).toISOString()
      : String(message.receivedAt || new Date().toISOString());
    const payload = {
      to: message.to,
      from: message.from,
      subject: message.subject,
      text,
      html,
      portalUrl: portalUrl || null,
      attachments: normalizeAttachments(message.attachments),
      episodeId,
      threadId: message.threadId || undefined,
      receivedAt,
    };

    const key = String(episodeId || '_global');
    let bucket = this._pending.get(key);
    if (!bucket) {
      bucket = new Set();
      this._pending.set(key, bucket);
    }

    const job = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      timer.unref?.();
      try {
        await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } catch {
        // Strictly best-effort: webhook errors never break BillWorld.
      } finally {
        clearTimeout(timer);
      }
    })();

    bucket.add(job);
    job.finally(() => {
      bucket.delete(job);
      if (bucket.size === 0) this._pending.delete(key);
    });
    return job;
  }

  async flush(episodeId = null, { timeoutMs = 2000 } = {}) {
    const jobs = episodeId
      ? [...(this._pending.get(String(episodeId)) || [])]
      : [...this._pending.values()].flatMap(set => [...set]);
    if (jobs.length === 0) return;
    let timer;
    try {
      await Promise.race([
        Promise.allSettled(jobs),
        new Promise(resolve => {
          timer = setTimeout(resolve, timeoutMs);
          timer.unref?.();
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
}
