const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function parsePerturbationConfig({ perturb, perturbSeed, jitterMs, transient503 } = {}) {
  const envSeedRaw = process.env.BILLWORLD_PERTURB_SEED;
  const envJitterRaw = process.env.BILLWORLD_JITTER_MS;
  const env503Raw = process.env.BILLWORLD_TRANSIENT_503;

  const cfg = perturb && typeof perturb === 'object' ? perturb : {};
  const rawSeed = perturbSeed ?? cfg.seed ?? (envSeedRaw !== undefined && envSeedRaw !== '' ? Number(envSeedRaw) : null);
  const rawJitter = jitterMs ?? cfg.jitterMs ?? (envJitterRaw !== undefined && envJitterRaw !== '' ? Number(envJitterRaw) : 0);
  const raw503 = transient503 ?? cfg.transient503 ?? (env503Raw === '1' || env503Raw === 'true' ? true : false);

  const hasSeed = rawSeed !== null && rawSeed !== undefined && rawSeed !== false;
  const seed = hasSeed ? Number(rawSeed) : null;
  if (hasSeed && (!Number.isInteger(seed) || seed < 1)) {
    throw new Error('perturbSeed must be a positive integer');
  }
  const jitter = Number(rawJitter || 0);
  if (!Number.isInteger(jitter) || jitter < 0 || jitter > 10000) {
    throw new Error('jitterMs must be an integer between 0 and 10000');
  }
  const mode503 = raw503 === true ? 'page' : (raw503 === 'page' || raw503 === 'api' ? raw503 : false);

  if (!hasSeed && jitter === 0 && !mode503) return null;
  return {
    seed: seed ?? 1,
    domEnabled: hasSeed,
    jitterMs: jitter,
    transient503: mode503,
    transient503Served: false,
    bannerMode: cfg.bannerMode || 'auto',
    requestSeq: 0,
  };
}

function token(rand, prefix = 'p') {
  return `${prefix}_${Math.floor(rand() * 0xffffff).toString(36).padStart(4, '0')}`;
}

function remapSsrIds(html, rand) {
  // Only remap IDs on pure SSR pages (no portal JS script tags that might query static IDs).
  if (/<script\b/i.test(html)) return html;
  const idMap = new Map();
  const idRegex = /\bid="([A-Za-z][A-Za-z0-9_-]*)"/g;
  let m;
  while ((m = idRegex.exec(html)) !== null) {
    const orig = m[1];
    if (orig.includes('confirmation') || orig.startsWith('bw-')) continue;
    if (!idMap.has(orig)) idMap.set(orig, token(rand, 'fld'));
  }
  if (idMap.size === 0) return html;

  const replaceRefList = list => list.split(/\s+/).map(t => idMap.get(t) || t).join(' ');
  let out = html.replace(/\bid="([A-Za-z][A-Za-z0-9_-]*)"/g, (whole, id) => (
    idMap.has(id) ? `id="${idMap.get(id)}"` : whole
  ));
  out = out.replace(/\bfor="([A-Za-z][A-Za-z0-9_-]*)"/g, (whole, id) => (
    idMap.has(id) ? `for="${idMap.get(id)}"` : whole
  ));
  out = out.replace(/\b(aria-labelledby|aria-describedby|aria-controls)="([^"]+)"/g, (whole, attr, vals) => (
    `${attr}="${replaceRefList(vals)}"`
  ));
  return out;
}

export function perturbHtml(html, perturbation, pathname = '/') {
  if (!perturbation?.domEnabled || typeof html !== 'string' || !html.includes('</body>')) return html;
  const seed = perturbation.seed;
  const rand = mulberry32(hashStr(`${seed}:${pathname}`));

  let out = remapSsrIds(html, rand);

  const shellClass = token(rand, 'bw-lyt');
  const innerClass = token(rand, 'bw-blk');
  const outerId = token(rand, 'wrap');

  // Wrap body contents in randomized non-semantic containers to break brittle CSS child paths
  // while leaving all ARIA landmarks, labels, and form controls untouched.
  out = out.replace(/<body([^>]*)>/i, (whole, attrs) => {
    const classAttr = /\bclass="([^"]*)"/i.test(attrs)
      ? attrs.replace(/\bclass="([^"]*)"/i, (_, c) => `class="${c} ${shellClass}"`)
      : `${attrs} class="${shellClass}"`;
    return `<body${classAttr} data-bw-perturb-seed="${seed}"><div id="${outerId}" class="${innerClass}">`;
  });

  const bannerParam = perturbation.bannerMode ? `&banner=${encodeURIComponent(perturbation.bannerMode)}` : '';
  const headInject = `<link rel="stylesheet" href="/perturb.css">`;
  const bodyInject = `</div><script src="/perturb-client.js?seed=${seed}${bannerParam}" defer></script></body>`;

  if (out.includes('</head>')) {
    out = out.replace('</head>', `${headInject}</head>`);
  }
  out = out.replace('</body>', bodyInject);
  return out;
}

export function computeJitterDelay(perturbation, pathname = '/') {
  if (!perturbation || !perturbation.jitterMs) return 0;
  const rand = mulberry32(hashStr(`jitter:${perturbation.seed}:${perturbation.requestSeq || 0}:${pathname}`));
  return Math.max(1, Math.round(rand() * perturbation.jitterMs));
}

export function transient503Html(pathname) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Temporarily Unavailable (503)</title><link rel="stylesheet" href="/perturb.css"></head>
<body>
<main class="bw-p503" role="alert">
  <h1>Service Temporarily Busy (503)</h1>
  <p>We are experiencing brief high traffic while loading <code>${esc(pathname)}</code>. Please refresh or retry in a moment.</p>
  <p><a href="${esc(pathname)}">Retry Now</a></p>
</main>
</body>
</html>`;
}
