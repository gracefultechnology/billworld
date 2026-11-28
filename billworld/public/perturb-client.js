(() => {
  'use strict';
  const script = document.currentScript;
  const params = new URLSearchParams((script?.src || '').split('?')[1] || '');
  const seed = Number(params.get('seed') || 1) || 1;
  const bannerMode = params.get('banner') || 'auto';

  function hashStr(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function mulberry32(s) {
    let a = (Number(s) >>> 0) || 1;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const pageRand = mulberry32(hashStr(`client:${seed}:${location.pathname}`));
  const tok = prefix => `${prefix}_${Math.floor(pageRand() * 0xffffff).toString(36).padStart(4, '0')}`;

  const SYNONYMS = new Map([
    ['sign in', ['Log in', 'Member Sign In', 'Access Account']],
    ['log in', ['Sign in', 'Member Login', 'Access Account']],
    ['continue to review', ['Proceed to Review', 'Review Details', 'Next: Review']],
    ['continue', ['Next Step', 'Proceed']],
    ['search', ['Find', 'Look Up']],
    ['select parcel', ['View Parcel', 'Choose Parcel']],
    ['submit payment', ['Complete Payment', 'Confirm & Pay']],
    ['authorize & submit tax payment', ['Confirm & Submit Tax Payment', 'Complete Tax Payment']],
    ['review payment', ['Preview Payment', 'Review Details']],
    ['request refill', ['Order Refill', 'Start Refill']],
    ['confirm & submit refill', ['Place Refill Order', 'Approve & Submit Refill']],
    ['confirm cancellation', ['Finalize Cancellation', 'Complete Cancellation']],
    ['decline optional coverages & continue', ['Skip Add-Ons & Continue', 'Continue Without Add-Ons']],
    ['save photo', ['Download & Save Photo', 'Keep Photo']],
  ]);

  function injectBanner() {
    if (bannerMode === 'none') return;
    const key = `bw_perturb_banner_${seed}`;
    if (sessionStorage.getItem(key) === 'dismissed') return;
    if (document.querySelector('[data-bw-perturb-banner="1"]')) return;

    const kind = bannerMode === 'cookie' || bannerMode === 'maintenance'
      ? bannerMode
      : (seed % 2 === 1 ? 'cookie' : 'maintenance');

    const banner = document.createElement('aside');
    banner.setAttribute('role', 'region');
    banner.setAttribute('data-bw-perturb-banner', '1');
    banner.className = `bw-p-banner ${tok('bnr')}`;

    if (kind === 'cookie') {
      banner.setAttribute('aria-label', 'Cookie and Privacy Notice');
      banner.innerHTML = `<div class="bw-p-banner-inner"><p><strong>Privacy &amp; Cookie Notice:</strong> This portal uses essential session cookies to keep your billing session secure.</p><button type="button" class="bw-p-dismiss">Accept Essential Cookies</button></div>`;
    } else {
      banner.setAttribute('aria-label', 'Service Maintenance Notice');
      banner.innerHTML = `<div class="bw-p-banner-inner"><p><strong>Scheduled Maintenance Notice:</strong> Brief system updates are planned Sunday 2:00 AM–3:00 AM ET. Online billing remains available now.</p><button type="button" class="bw-p-dismiss">Dismiss Notice</button></div>`;
    }
    banner.querySelector('.bw-p-dismiss').addEventListener('click', () => {
      sessionStorage.setItem(key, 'dismissed');
      banner.remove();
    });
    document.body.prepend(banner);
  }

  function perturbNodeText(el) {
    if (el.dataset.bwPTxt === '1') return;
    if (el.children.length > 0) return;
    const raw = (el.textContent || '').trim();
    const choices = SYNONYMS.get(raw.toLowerCase());
    if (!choices || choices.length === 0) return;
    const pick = choices[hashStr(`${seed}:${raw.toLowerCase()}`) % choices.length];
    el.dataset.bwPTxt = '1';
    el.textContent = pick;
  }

  function applyDomPerturbation(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.closest?.('[data-bw-perturb-banner="1"]')) return;

    const forms = root.matches?.('form') ? [root] : [...root.querySelectorAll('form')];
    for (const form of forms) {
      if (form.dataset.bwPWrap === '1' || form.closest('[data-bw-perturb-banner="1"]')) continue;
      form.dataset.bwPWrap = '1';
      form.classList.add(tok('frm'));
      const spacer = document.createElement('div');
      spacer.className = `bw-p-meta ${tok('meta')}`;
      spacer.setAttribute('aria-hidden', 'true');
      form.prepend(spacer);
      if (form.parentNode && !form.parentNode.classList?.contains('bw-p-shell')) {
        const wrap = document.createElement('div');
        wrap.className = `bw-p-shell ${tok('shl')}`;
        wrap.id = tok('sec');
        form.parentNode.insertBefore(wrap, form);
        wrap.appendChild(form);
      }
    }

    const interactive = root.querySelectorAll('button, a');
    for (const el of interactive) {
      if (el.closest('[data-bw-perturb-banner="1"]')) continue;
      if (el.dataset.bwPCls !== '1') {
        el.dataset.bwPCls = '1';
        el.classList.add(tok('ctl'));
      }
      perturbNodeText(el);
    }
  }

  let scheduled = false;
  function runPass() {
    scheduled = false;
    injectBanner();
    applyDomPerturbation(document.body);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runPass, { once: true });
  } else {
    runPass();
  }

  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(runPass);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
