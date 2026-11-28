const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function shell(title, headerBrand, navHtml, bodyHtml, { css = '/style.css', script = null } = {}) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="${esc(css)}">
${script ? `<script src="${esc(script)}" defer></script>` : ''}
</head>
<body>
<header>
  <strong>${esc(headerBrand)}</strong>
  <nav aria-label="Site navigation">${navHtml}</nav>
</header>
<main>${bodyHtml}</main>
<footer>Local Billworld fallback page (used when optional captured public snapshots are not staged).</footer>
</body>
</html>`;
}

export function snapshotFallback(site, pathname) {
  const kind = site?.runtime?.kind;
  const id = site?.id;

  if (kind === 'paymentus' && pathname === '/') {
    return shell(
      `${site.name} — Utility Billing`,
      site.name,
      '<a href="/">Home</a> <a href="/paymentus/login">Customer Portal</a> <a href="/mail">Email</a>',
      `<section class="panel">
        <h1>${esc(site.name)} Utility Billing</h1>
        <p>Pay your municipal utility bill online, view billing statements, manage payment methods, or enroll in AutoPay through the Paymentus Customer Portal.</p>
        <p><a class="button" href="/paymentus/login">Visit the Paymentus Customer Portal</a></p>
        <p><a href="/paymentus/register">Register a New Portal Account</a> · <a href="/paymentus/recover">Forgot Password?</a></p>
      </section>`
    );
  }

  if (id === 'swepsonville-water' && ['/', '/utilities', '/faq', '/index.php', '/departments/utilities/index.php', '/faq/index.php'].includes(pathname)) {
    const title = pathname.includes('faq')
      ? 'Town of Swepsonville — Utility FAQs'
      : pathname.includes('utilities')
        ? 'Town of Swepsonville — Water & Sewer Utilities'
        : 'Town of Swepsonville — Home';
    return shell(
      title,
      'Town of Swepsonville',
      '<a href="/">Home</a> <a href="/utilities">Utilities</a> <a href="/faq">FAQs</a> <a href="/site">Customer Portal</a> <a href="/invoicecloud">One-Time QuickPay</a> <a href="/mail">Email</a>',
      `<section class="panel">
        <h1>${esc(title)}</h1>
        <p>Manage Town of Swepsonville water and sewer billing online. Pay as a guest through InvoiceCloud QuickPay (no registration required), sign in to the AuthorityPay Customer Portal, or submit a bank draft authorization.</p>
        <p><a class="button" href="/invoicecloud">Checkout with QuickPay (Guest Pay)</a> <a class="button" href="/site">Pay Your Bill (Customer Portal)</a></p>
        <p><a href="/invoicecloud/deposits">Utility Deposits</a> · <a href="/bank-draft">Automatic Bank Draft Form</a> · <a href="/site/register">Create Customer Portal Account</a></p>
      </section>`
    );
  }

  if (id === 'wvu-medicine') {
    const mychartPages = new Set([
      '/MyChart/billing/guestpay',
      '/MyChart/billing/account-summary',
      '/MyChart/billing/review',
      '/MyChart/billing/receipt',
      '/MyChart/Authentication/Login',
    ]);
    if (mychartPages.has(pathname)) {
      return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MyWVUChart — WVU Medicine Billing</title>
<link rel="stylesheet" href="/style.css">
<script src="/mychart.js" defer></script>
</head>
<body>
<header><strong>WVU Medicine · MyWVUChart</strong> <nav><a href="/">Billing Home</a> <a href="/MyChart/billing/guestpay">Pay as Guest</a> <a href="/MyChart/Authentication/Login">Sign In</a> <a href="/mail">Email</a></nav></header>
<main id="main"></main>
<aside id="sidebar"></aside>
</body>
</html>`;
    }
    if (pathname.startsWith('/MyChart/app/activation')) {
      return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Activate MyWVUChart</title><link rel="stylesheet" href="/style.css"><script src="/mychart-activation.js" defer></script></head><body><header><strong>WVU Medicine · MyWVUChart</strong></header><main id="main"></main></body></html>`;
    }
    if (pathname.startsWith('/MyChart/app/account-recovery')) {
      return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Recover MyWVUChart Login</title><link rel="stylesheet" href="/style.css"><script src="/mychart-recovery.js" defer></script></head><body><header><strong>WVU Medicine · MyWVUChart</strong></header><main id="main"></main></body></html>`;
    }
    if (['/', '/billing', '/billing/faq', '/billing/understanding', '/billing/assistance', '/MyChart/help'].includes(pathname)) {
      return shell(
        'WVU Medicine — Billing & Pay a Bill',
        'WVU Medicine',
        '<a href="/">Home</a> <a href="/billing">Pay a Bill</a> <a href="/MyChart/billing/guestpay">Pay as Guest</a> <a href="/MyChart/Authentication/Login">MyWVUChart Sign In</a> <a href="/mail">Email</a>',
        `<section class="panel">
          <h1>WVU Medicine Billing &amp; Financial Services</h1>
          <p>Pay a hospital or clinic visit balance online without signing in using Pay as Guest, or sign in to MyWVUChart to view guarantor and visit accounts.</p>
          <p><a class="button" href="/MyChart/billing/guestpay">Pay as Guest</a> <a class="button" href="/MyChart/Authentication/Login">Sign in to MyWVUChart</a></p>
          <p><a href="/MyChart/app/activation">Activate Account</a> · <a href="/MyChart/app/account-recovery/recovery-choice">Forgot Username or Password?</a></p>
          <h2>Reference Billing Documents</h2>
          <ul>
            <li><a href="/reference-assets/wvu-sample-statement.pdf">Sample WVU Medicine Statement (PDF)</a></li>
            <li><a href="/reference-assets/wvu-billing-collections-policy.pdf">Billing &amp; Collections Policy (PDF)</a></li>
            <li><a href="/reference-assets/wvu-financial-assistance-policy.pdf">Financial Assistance Policy (PDF)</a></li>
          </ul>
        </section>`
      );
    }
  }

  if (kind === 'personapay') {
    if (pathname === '/personapay/login') {
      return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Western Dental — PersonaPay Patient Login</title>
<link rel="stylesheet" href="/personapay.css">
<script src="/personapay.js" defer></script>
</head>
<body>
<header class="bw-dental-header"><strong>Western Dental · PersonaPay</strong> <a href="/">Home</a> <a href="/mail">Email</a></header>
<main class="bw-dental-panel">
  <h1>Pay Your Western Dental Bill</h1>
  <p>Enter your Account Number, Responsible Party 5-digit ZIP Code, and Date of Birth (MM/DD/YYYY) to view charges and make a payment.</p>
  <div class="captured-form">
    <label for="Validation1-4">Account Number</label>
    <input id="Validation1-4" type="text" inputmode="numeric" placeholder="e.g. 123001048">
    <label for="Validation3-5">Responsible Party ZIP Code</label>
    <input id="Validation3-5" type="text" inputmode="numeric" placeholder="5-digit ZIP">
    <label for="Validation2-6">Date of Birth (MM/DD/YYYY)</label>
    <input id="Validation2-6" type="text" placeholder="MM/DD/YYYY">
    <button id="rs-loading-button" type="submit">Sign In</button>
  </div>
</main>
</body>
</html>`;
    }
    if (['/personapay/account', '/personapay/review', '/personapay/receipt', '/personapay/plan', '/personapay/plan/review', '/personapay/plans'].includes(pathname)) {
      return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Western Dental — PersonaPay Portal</title>
<link rel="stylesheet" href="/personapay.css">
<script src="/personapay.js" defer></script>
</head>
<body>
<main class="bw-dental-panel"><p>Loading Western Dental account...</p></main>
</body>
</html>`;
    }
    if (['/', '/insurance-financing', '/financing-options', '/terms', '/privacy', '/contact', '/personapay/account-help'].includes(pathname)) {
      return shell(
        'Western Dental & Orthodontics — Billing',
        'Western Dental & Orthodontics',
        '<a href="/">Home</a> <a href="/personapay/login">Pay My Bill</a> <a href="/insurance-financing">Insurance &amp; Financing</a> <a href="/mail">Email</a>',
        `<section class="panel">
          <h1>Western Dental Patient Billing</h1>
          <p>Pay your dental balance online in full, make a partial payment, or enroll in a scheduled payment plan through PersonaPay.</p>
          <p><a class="button" href="/personapay/login">Pay My Bill (PersonaPay Login)</a></p>
        </section>`
      );
    }
  }

  return null;
}
