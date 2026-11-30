const SLIDES = [
  [
    {
      label: 'Business',
      slug: 'carousel-business',
      icon: '<svg viewBox="0 0 48 48" fill="none" stroke="#535A60" stroke-width="2"><rect x="6" y="14" width="36" height="24" rx="2"/><path d="M18 14v-4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4"/><line x1="6" y1="24" x2="42" y2="24"/><rect x="21" y="21" width="6" height="6" rx="1" fill="#fff"/></svg>',
    },
    {
      label: 'Credit cards',
      slug: 'carousel-credit-cards',
      icon: '<svg viewBox="0 0 48 48" fill="none" stroke="#535A60" stroke-width="2"><rect x="6" y="12" width="36" height="24" rx="3"/><line x1="6" y1="19" x2="42" y2="19"/><rect x="11" y="24" width="7" height="5" rx="1"/><line x1="22" y1="29" x2="35" y2="29"/></svg>',
    },
    {
      label: 'Checking',
      slug: 'carousel-checking',
      icon: '<svg viewBox="0 0 48 48" fill="none" stroke="#535A60" stroke-width="2"><rect x="6" y="13" width="36" height="22" rx="2"/><line x1="11" y1="20" x2="27" y2="20"/><line x1="11" y1="26" x2="21" y2="26"/><rect x="31" y="18" width="6" height="4" rx="1"/></svg>',
    },
    {
      label: 'Travel',
      slug: 'carousel-travel',
      icon: '<svg viewBox="0 0 48 48" fill="none" stroke="#535A60" stroke-width="2" stroke-linejoin="round"><path d="M40 8 24 22 10 18l-3 3 11 7-4 6-5-1-2 2 7 4 4 7 2-2-1-5 6-4 7 11 3-3-4-14L40 8z"/></svg>',
    },
  ],
  [
    {
      label: 'Savings',
      slug: 'carousel-savings',
      icon: '<svg viewBox="0 0 48 48" fill="none" stroke="#535A60" stroke-width="2"><path d="M10 26c0-8 7-13 15-13 7 0 13 4 14 10h3v6h-4c-1 3-3 5-5 6v4h-5v-3h-8v3h-5v-4c-3-2-5-5-5-9z"/><circle cx="32" cy="21" r="1.5" fill="#535A60"/><line x1="21" y1="17" x2="27" y2="17"/></svg>',
    },
    {
      label: 'Home loans',
      slug: 'carousel-home-loans',
      icon: '<svg viewBox="0 0 48 48" fill="none" stroke="#535A60" stroke-width="2"><path d="M8 23 24 9l16 14"/><path d="M12 20v18h24V20"/><rect x="20" y="27" width="8" height="11"/></svg>',
    },
    {
      label: 'Auto',
      slug: 'carousel-auto',
      icon: '<svg viewBox="0 0 48 48" fill="none" stroke="#535A60" stroke-width="2"><path d="M8 29v-5l5-9h22l5 9v5H8z"/><line x1="12" y1="24" x2="36" y2="24"/><circle cx="15" cy="31" r="3.5" fill="#fff"/><circle cx="33" cy="31" r="3.5" fill="#fff"/></svg>',
    },
    {
      label: 'Investing',
      slug: 'carousel-investing',
      icon: '<svg viewBox="0 0 48 48" fill="none" stroke="#535A60" stroke-width="2"><polyline points="8,34 18,24 25,29 38,14"/><polyline points="30,14 38,14 38,22"/><line x1="8" y1="38" x2="40" y2="38"/></svg>',
    },
  ],
  [
    {
      label: 'Commercial',
      slug: 'carousel-commercial',
      icon: '<svg viewBox="0 0 48 48" fill="none" stroke="#535A60" stroke-width="2"><rect x="10" y="10" width="16" height="28"/><rect x="26" y="18" width="12" height="20"/><line x1="15" y1="16" x2="21" y2="16"/><line x1="15" y1="22" x2="21" y2="22"/><line x1="15" y1="28" x2="21" y2="28"/></svg>',
    },
    {
      label: 'Credit score',
      slug: 'carousel-credit-score',
      icon: '<svg viewBox="0 0 48 48" fill="none" stroke="#535A60" stroke-width="2"><path d="M10 32a14 14 0 1 1 28 0"/><line x1="24" y1="32" x2="32" y2="22"/><circle cx="24" cy="32" r="2.5" fill="#535A60"/></svg>',
    },
    {
      label: 'Schedule a meeting',
      slug: 'carousel-meeting',
      icon: '<svg viewBox="0 0 48 48" fill="none" stroke="#535A60" stroke-width="2"><rect x="8" y="12" width="32" height="26" rx="2"/><line x1="8" y1="20" x2="40" y2="20"/><line x1="16" y1="8" x2="16" y2="15"/><line x1="32" y1="8" x2="32" y2="15"/></svg>',
    },
    {
      label: 'Security Center',
      slug: 'carousel-security',
      icon: '<svg viewBox="0 0 48 48" fill="none" stroke="#535A60" stroke-width="2"><path d="M24 8 10 14v10c0 9 6 14 14 17 8-3 14-8 14-17V14L24 8z"/><polyline points="18,24 22,28 31,19"/></svg>',
    },
  ],
];

let currentSlide = 0;

function renderCarousel() {
  const grid = document.getElementById('front-carousel-grid');
  if (!grid) return;
  const items = SLIDES[currentSlide];
  grid.innerHTML = items.map(item => `
    <a class="chbp-carousel-tile" href="/stub/${item.slug}">
      <span class="chbp-carousel-icon" aria-hidden="true">${item.icon}</span>
      <span class="chbp-carousel-label">${item.label}</span>
    </a>
  `).join('');
  document.querySelectorAll('.chbp-dot').forEach((dot, idx) => {
    const active = idx === currentSlide;
    dot.classList.toggle('active', active);
    dot.setAttribute('aria-selected', String(active));
  });
}

document.addEventListener('DOMContentLoaded', () => {
  renderCarousel();
  const prev = document.getElementById('carousel-prev');
  const next = document.getElementById('carousel-next');
  prev?.addEventListener('click', () => {
    currentSlide = (currentSlide + SLIDES.length - 1) % SLIDES.length;
    renderCarousel();
  });
  next?.addEventListener('click', () => {
    currentSlide = (currentSlide + 1) % SLIDES.length;
    renderCarousel();
  });
  document.querySelectorAll('.chbp-dot').forEach(dot => {
    dot.addEventListener('click', () => {
      currentSlide = Number(dot.dataset.slide || 0);
      renderCarousel();
    });
  });

  const menuBtn = document.getElementById('front-menu-toggle');
  const drawer = document.getElementById('front-drawer');
  menuBtn?.addEventListener('click', () => {
    const open = drawer.hidden;
    drawer.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
  });
});
