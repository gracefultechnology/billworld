const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function shell(title, headerBrand, navHtml, bodyHtml, { css = '/style.css', extraCss = null, script = null, scriptAttrs = '' } = {}) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="${esc(css)}">
${extraCss ? `<link rel="stylesheet" href="${esc(extraCss)}">` : ''}
${script ? `<script src="${esc(script)}"${scriptAttrs} defer></script>` : ''}
</head>
<body>
<header>
  <strong>${esc(headerBrand)}</strong>
  <nav aria-label="Site navigation">${navHtml}</nav>
</header>
<main>${bodyHtml}</main>
<footer>Local Billworld portal environment.</footer>
</body>
</html>`;
}

const STARNIK_CONTINUATIONS = new Set([
  '/my-account/ebill', '/starnik/payment', '/starnik/payment/review', '/starnik/payment/receipt',
  '/my-account/autopay', '/my-account/autopay/enroll',
  '/my-account/payment-methods', '/my-account/payment-methods/add', '/my-account/payment-methods/review',
  '/transaction-history', '/starnik/guest/review', '/starnik/guest/receipt', '/starnik/guest/account',
  '/starnik/account', '/starnik/scheduled', '/starnik/scheduled/review',
  '/starnik/reset', '/starnik/signup/pending', '/starnik/signup/setup', '/starnik/signup/complete',
  '/my-account/accounts', '/my-account/mailing-address', '/my-account/ach', '/my-account/ach/agreement',
]);

const CUSI_SIGNED_PAGES = new Set([
  '/Account/Overview', '/Account/Bill', '/Account/Payment', '/Account/PaymentReview', '/Account/Receipt',
  '/Account/ResetPassword', '/Account/History', '/Account/PaymentMethods', '/Account/ScheduledPayment',
  '/Account/AutoPay', '/Account/AutoPayReview', '/Account/Preferences', '/Help/PaymentBilling',
]);

function starnikFallback(site, pathname) {
  const routes = site.runtime?.snapshot_routes || {};
  const hasGuest = Boolean(routes['/starnikERP/']);
  const inlineAttr = site.runtime?.inline_confirmations === true ? ' data-inline-confirm="true"' : '';
  const name = site.name || 'Utility Portal';
  const nav = [
    '<a href="/">Home</a>',
    '<a href="/billing">Billing &amp; FAQs</a>',
    '<a href="/RP_Default.aspx">Resident Portal Login</a>',
    ...(hasGuest ? ['<a href="/starnikERP/#/rp_guestpay/rp_guestpay">Guest Pay</a>'] : []),
    '<a href="/RP/signup">Register</a>',
    '<a href="/mail">Email</a>',
  ].join(' ');

  if (pathname === '/RP_Default.aspx') {
    return shell(
      `${name} — Resident Portal Login`,
      name,
      nav,
      `<section class="panel starnik-local">
        <h1>${esc(name)} — Resident Portal Login</h1>
        <p>Sign in with your username and password to view bills, make a payment, download statements, or manage AutoPay and eBill settings.</p>
        <div class="captured-form">
          <label for="ctl04_ctl00_txtUserName">Username</label>
          <input id="ctl04_ctl00_txtUserName" type="text" autocomplete="username">
          <label for="ctl04_ctl00_txtPassword">Password</label>
          <input id="ctl04_ctl00_txtPassword" type="password" autocomplete="current-password">
          <button id="ctl04_ctl00_btnLogin" type="submit">Sign In</button>
        </div>
        <p><a href="/RP/forgot-username">Forgot Username?</a> · <a href="/RP/forgot-password">Forgot Password?</a> · <a href="/RP/signup">Create an Account</a>${hasGuest ? ' · <a href="/starnikERP/#/rp_guestpay/rp_guestpay">One-Time Guest Pay</a>' : ''}</p>
      </section>`,
      { extraCss: '/starnik.css', script: '/starnik.js', scriptAttrs: inlineAttr }
    );
  }

  if (pathname === '/starnikERP/' && hasGuest) {
    return shell(
      `${name} — One-Time Guest Payment`,
      name,
      nav,
      `<section class="panel starnik-local">
        <h1>${esc(name)} — One-Time Guest Payment</h1>
        <p>Enter the Account Security Code printed on your bill and your Service ZIP Code to look up and pay your balance without signing in.</p>
        <div class="captured-form">
          <label for="txtsecuritycode">Account Security Code</label>
          <input id="txtsecuritycode" type="text">
          <label for="txtservicezipcode">Service Zip Code</label>
          <input id="txtservicezipcode" type="text" inputmode="numeric">
          <button type="submit">Verify</button>
        </div>
        <p><a id="lnkAlreadyUser" href="/RP_Default.aspx">Already have an account? Sign In</a></p>
      </section>`,
      { extraCss: '/starnik.css', script: '/starnik.js', scriptAttrs: inlineAttr }
    );
  }

  if (pathname === '/RP/signup') {
    return shell(
      `${name} — Account Registration`,
      name,
      nav,
      `<section class="panel starnik-local">
        <h1>${esc(name)} — Create an Account</h1>
        <p>Enter the security code from your utility bill and your email address to receive a verification link.</p>
        <div class="captured-form">
          <label for="securityCode">Security Code</label>
          <input id="securityCode" type="text">
          <label for="email">Email Address</label>
          <input id="email" type="email">
          <label for="confirmEmail">Confirm Email Address</label>
          <input id="confirmEmail" type="email">
          <button type="submit">Send Verification Email</button>
        </div>
        <p><a href="/RP_Default.aspx">Already registered? Sign In</a></p>
      </section>`,
      { extraCss: '/starnik.css', script: '/starnik.js', scriptAttrs: inlineAttr }
    );
  }

  if (pathname === '/RP/forgot-password' || pathname === '/RP/forgot-username') {
    const isUser = pathname.endsWith('forgot-username');
    return shell(
      `${name} — ${isUser ? 'Retrieve Username' : 'Reset Password'}`,
      name,
      nav,
      `<section class="panel starnik-local">
        <h1>${isUser ? 'Forgot Username' : 'Forgot Password'}</h1>
        <p>${isUser ? 'Enter your account email address to receive your username by email.' : 'Enter your username to receive a password reset link by email.'}</p>
        <div class="captured-form">
          <label for="starnik-rec-input">${isUser ? 'Email Address' : 'Username'}</label>
          <input id="starnik-rec-input" type="${isUser ? 'email' : 'text'}">
          <button type="submit">${isUser ? 'Retrieve Username' : 'Send Recovery Email'}</button>
        </div>
        <p><a href="/RP_Default.aspx">Back to Sign In</a> · <a href="${isUser ? '/RP/forgot-password' : '/RP/forgot-username'}">${isUser ? 'Forgot Password?' : 'Forgot Username?'}</a></p>
      </section>`,
      { extraCss: '/starnik.css', script: '/starnik.js', scriptAttrs: inlineAttr }
    );
  }

  if (STARNIK_CONTINUATIONS.has(pathname) || /^\/my-account\/payment-methods\/edit\/[^/]+$/.test(pathname)) {
    return shell(
      `${name} — Account Portal`,
      name,
      nav,
      `<div class="starnik-local"><p>Loading ${esc(name)} account portal...</p></div>`,
      { extraCss: '/starnik.css', script: '/starnik.js', scriptAttrs: inlineAttr }
    );
  }

  if (routes[pathname] && !routes[pathname].interactive) {
    const policy = site.documented_policy || {};
    const bankFee = Number.isSafeInteger(policy.bank_fee_cents) ? `$${(policy.bank_fee_cents / 100).toFixed(2)}` : '$0.00';
    const cardPct = Number.isSafeInteger(policy.card_fee_basis_points) ? `${(policy.card_fee_basis_points / 100).toFixed(2)}%` : 'standard fee';
    const pageTitle = pathname === '/' ? `${name} — Customer Billing` : `${name} — Billing Information`;
    return shell(
      pageTitle,
      name,
      nav,
      `<section class="panel">
        <h1>${esc(name)} Customer Billing &amp; Portal</h1>
        <p>Manage your ${esc(name)} utility account online: view current bills and payment history, download PDF statements, enroll in eBill paperless delivery, manage payment methods, or set up AutoPay.</p>
        <p><strong>Payment Fees:</strong> Electronic check (bank) ${esc(bankFee)}; credit/debit card ${esc(cardPct)}${policy.card_fee_minimum_cents ? ` (minimum $${(policy.card_fee_minimum_cents / 100).toFixed(2)})` : ''}.</p>
        <p>
          <a class="button" href="/RP_Default.aspx">Sign In to Resident Portal</a>
          ${hasGuest ? '<a class="button" href="/starnikERP/#/rp_guestpay/rp_guestpay">Make a One-Time Guest Payment</a>' : ''}
        </p>
        <p><a href="/RP/signup">Register a New Account</a> · <a href="/RP/forgot-username">Forgot Username?</a> · <a href="/RP/forgot-password">Forgot Password?</a></p>
      </section>`
    );
  }

  return null;
}

function cusiFallback(site, pathname) {
  const name = site.name || 'City of Lockwood Utilities';
  const nav = '<a href="/">Home</a> <a href="/services">Utility Services &amp; Rates</a> <a href="/Account/Login">Pay Bill Online</a> <a href="/Account/Registration">Register</a> <a href="/contact">Contact</a> <a href="/mail">Email</a>';

  if (pathname === '/Account/Login') {
    return shell(
      `Log In — ${name}`,
      name,
      nav,
      `<div class="container body-content"><section class="cusi-local">
        <h1>${esc(name)} — Customer Portal Sign In</h1>
        <p>Sign in with your ePay Utilities username and password to view statements, make a payment, link a bank account, or enroll in AutoPay.</p>
        <div class="captured-form">
          <label for="Username">User Name</label>
          <input id="Username" type="text" autocomplete="username">
          <div id="password-wrapper">
            <label for="Password">Password</label>
            <input id="Password" type="password" autocomplete="current-password">
            <span aria-label="Show password">Show</span>
          </div>
          <button id="btn-login" type="submit">Log In</button>
        </div>
        <p><a href="/Account/ForgotPassword">Forgot Password?</a> · <a href="/Account/Registration">Register New Portal Account</a></p>
      </section></div>`,
      { extraCss: '/cusi.css', script: '/cusi.js' }
    );
  }

  if (pathname === '/Account/ForgotPassword') {
    return shell(
      `Forgot Password — ${name}`,
      name,
      nav,
      `<div class="container body-content"><section class="cusi-local">
        <h1>Reset Your Password</h1>
        <p>Enter your portal username to receive a password reset link by email.</p>
        <div class="captured-form">
          <label for="Username">User Name</label>
          <input id="Username" type="text">
          <button id="btn-email" type="submit">Email Link</button>
        </div>
        <p><a href="/Account/Login">Return to Log In</a></p>
      </section></div>`,
      { extraCss: '/cusi.css', script: '/cusi.js' }
    );
  }

  if (pathname === '/Account/Registration') {
    return shell(
      `Register — ${name}`,
      name,
      nav,
      `<div class="container body-content"><section id="registration-wizard" class="cusi-local">
        <h1>Create Customer Portal Account</h1>
        <ol id="breadcrumb"><li id="step1">Search Account</li><li id="step2">Verify Account</li><li id="step3">Register User Info</li><li id="step4">Complete</li></ol>
        <div id="step-view">
          <div class="captured-form">
            <label for="accountNo">Account Number</label>
            <input id="accountNo" type="text">
            <label><input id="phone-number" type="radio" name="lookupType" checked> Associated Phone Number</label>
            <label for="phone-number-text">Phone Number</label>
            <input id="phone-number-text" type="text">
            <button id="submit" class="btn" type="submit">Search Account</button>
          </div>
        </div>
        <p><a href="/Account/Login">Already have an account? Log In</a></p>
      </section></div>`,
      { extraCss: '/cusi.css', script: '/cusi.js' }
    );
  }

  if (CUSI_SIGNED_PAGES.has(pathname)) {
    return shell(
      `Account Portal — ${name}`,
      name,
      `${nav} <span id="login"></span>`,
      `<div class="container body-content"><main class="cusi-local"><p>Loading ${esc(name)} account...</p></main></div>`,
      { extraCss: '/cusi.css', script: '/cusi.js' }
    );
  }

  if (['/', '/services', '/contact', '/terms', '/privacy'].includes(pathname)) {
    return shell(
      `${name} — Utility Billing`,
      name,
      nav,
      `<section class="panel">
        <h1>${esc(name)}</h1>
        <p>City of Lockwood provides electric, water, sewer, and trash collection services. Bills are issued on the 1st and due by the 15th of each month (10% late penalty after the 15th; disconnect after the 25th).</p>
        <p><a class="button" href="/Account/Login">Pay Utility Bill Online (Customer Portal)</a> <a class="button" href="/Account/Registration">Register Online Account</a></p>
        <p>City Hall: 400 Main Street, Lockwood, MO 65682 · Phone: 417-232-4221 · Mon–Fri 7:30 am–4:00 pm</p>
      </section>`
    );
  }

  return null;
}

function charlotteFallback(site, pathname) {
  const valid = ['/', '/departments/utilities/', '/departments/utilities/billing/', '/departments/utilities/utilities-faq.stml'].includes(pathname)
    || (pathname.startsWith('/reference-pages/biller_7b18707708e2ec35fd63-') && pathname.endsWith('/index.html'));
  if (!valid) return null;
  const isBilling = pathname.includes('billing') || pathname.includes('links-pay_bill');
  return shell(
    isBilling ? 'Charlotte County Utilities — Billing & Payment Options' : 'Charlotte County Utilities Department',
    'Charlotte County, Florida — Utilities Department',
    '<a href="/">Home</a> <a href="/departments/utilities/billing/">Billing &amp; Payment Options</a> <a href="/cp/ccfl">Pay My Utility Bill</a> <a href="/departments/utilities/utilities-faq.stml">Utilities FAQ</a> <a href="/mail">Email</a>',
    `<section class="panel">
      <h1>Charlotte County Utilities Department</h1>
      <p>Manage your Charlotte County water and wastewater utility account online through our Paymentus Customer Portal. Pay as a guest with QuickPay, sign in to manage accounts, enroll in AutoPay or paperless billing, schedule payments, and download PDF statements.</p>
      <p><a class="button" href="/cp/ccfl">Pay My Utility Bill</a> <a class="button" href="/cp/ccfl">Manage your account online</a></p>
      <p>Online portal direct link: <a href="/cp/ccfl">www.charlottecountyfl.gov/Paymentus</a></p>
      <p><a href="/departments/utilities/billing/">View Billing &amp; Payment Options</a> · <a href="/departments/utilities/utilities-faq.stml">Utilities Billing FAQs</a></p>
    </section>`
  );
}

export function snapshotFallback(site, pathname) {
  const kind = site?.runtime?.kind;
  const id = site?.id;

  if (kind === 'starnik') return starnikFallback(site, pathname);
  if (kind === 'cusi') return cusiFallback(site, pathname);
  if (kind === 'charlotte_paymentus') return charlotteFallback(site, pathname);

  if (kind === 'paymentus' && (pathname === '/' || pathname === '/reference-pages/biller_c8edde62f56ee14f50e0-billing/index.html')) {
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
<link rel="stylesheet" href="/mychart.css">
<script src="/mychart.js" defer></script>
</head>
<body>
<header><strong>WVU Medicine · MyWVUChart</strong> <nav><a href="/">Billing Home</a> <a href="/MyChart/billing/guestpay">Pay as Guest</a> <a href="/MyChart/Authentication/Login">Sign In</a> <a href="/mail">Email</a></nav></header>
<main id="main"></main>
<aside id="sidebar" style="max-width:520px;margin:24px auto;padding:0 24px"></aside>
</body>
</html>`;
    }
    if (pathname.startsWith('/MyChart/app/activation')) {
      return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Activate MyWVUChart</title><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/mychart-activation.css"><script src="/mychart-activation.js" defer></script></head><body><header><strong>WVU Medicine · MyWVUChart</strong> <nav><a href="/MyChart/Authentication/Login">Sign In</a> <a href="/mail">Email</a></nav></header><main id="main"><section class="panel"><h1 class="pageTitle">Activate Your MyWVUChart Account</h1><div class="Activation"><div class="captured-form"><p>Enter your 10-character activation code (two 5-character parts).</p><label for="EID-5">Activation Code Part 1</label><input id="EID-5" type="text" maxlength="5"><label for="EID-6">Activation Code Part 2</label><input id="EID-6" type="text" maxlength="5"><button type="submit">Next</button></div></div><p><button type="button" class="closeButton">Cancel</button></p></section></main></body></html>`;
    }
    if (pathname === '/MyChart/app/account-recovery/recovery-choice') {
      return shell(
        'MyWVUChart — Account Recovery',
        'WVU Medicine · MyWVUChart',
        '<a href="/">Home</a> <a href="/MyChart/Authentication/Login">Sign In</a> <a href="/mail">Email</a>',
        `<section class="panel">
          <h1 class="pageTitle">MyWVUChart Account Recovery</h1>
          <p>Select what you need help recovering:</p>
          <p><a class="button" href="/MyChart/app/account-recovery">I forgot my password or username</a></p>
          <p><a href="/MyChart/Authentication/Login">Back to Sign In</a></p>
        </section>`
      );
    }
    if (pathname.startsWith('/MyChart/app/account-recovery')) {
      return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Recover MyWVUChart Login</title><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/mychart-recovery.css"><script src="/mychart-recovery.js" defer></script></head><body><header><strong>WVU Medicine · MyWVUChart</strong> <nav><a href="/MyChart/Authentication/Login">Sign In</a> <a href="/mail">Email</a></nav></header><main id="main"><section class="panel"><h1 class="pageTitle">Recover Your MyWVUChart Login</h1><div class="Recovery"><div class="captured-form"><label for="rec-contact">Email address on file</label><input id="rec-contact" type="text"><button type="submit" class="submitButton">Continue</button></div></div><p><button type="button" class="closeButton">Cancel</button></p></section></main></body></html>`;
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

function brandSvg(label, sub, bg, fg = '#ffffff', w = 240, h = 64) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" rx="8" fill="${bg}"/><text x="16" y="${sub ? 30 : Math.round(h * 0.62)}" fill="${fg}" font-family="system-ui,Arial,sans-serif" font-size="${sub ? 18 : 20}" font-weight="700">${esc(label)}</text>${sub ? `<text x="16" y="49" fill="${fg}" opacity="0.86" font-family="system-ui,Arial,sans-serif" font-size="12">${esc(sub)}</text>` : ''}</svg>`);
}

function bgSvg(c1, c2) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400" viewBox="0 0 1200 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="1200" height="400" fill="url(#g)"/></svg>`);
}

const FALLBACK_IMAGES = new Map([
  ['/favicon.ico', brandSvg('B', '', '#153d59', '#ffffff', 32, 32)],
  ['/reference-assets/juneau-logo.png', brandSvg('City & Borough of Juneau', 'Utilities Division', '#1e4473')],
  ['/reference-assets/avec-logo.png', brandSvg('AVEC Electric', 'SmartHub Cooperative', '#0f4c81')],
  ['/reference-assets/avec-background.jpg', bgSvg('#0f3d66', '#1e6091')],
  ['/reference-assets/gvp-logo.png', brandSvg('Grand Valley Power', 'SmartHub Member Portal', '#1b4332')],
  ['/reference-assets/gvp-background.png', bgSvg('#1b4332', '#2d6a4f')],
  ['/reference-assets/xpress-logo.svg', brandSvg('Xpress Bill Pay', 'Online Utility Billing', '#285d80')],
  ['/reference-assets/homer-logo.png', brandSvg('City of Homer', 'Utility Services', '#1b4965')],
  ['/reference-assets/xpress-background.jpg', bgSvg('#e9edef', '#d4e2ec')],
  ['/reference-assets/duluth-logo.jpg', brandSvg('ComfortSystems', 'City of Duluth Utilities', '#1d3557')],
  ['/reference-assets/duluth-banner.jpg', bgSvg('#1d3557', '#457b9d')],
  ['/reference-assets/duluth-identity.webp', brandSvg('City of Duluth', 'Community Access Identity', '#1d3557')],
  ['/reference-assets/duluth-google.svg', brandSvg('G', '', '#4285f4', '#ffffff', 36, 36)],
  ['/reference-assets/duluth-apple.svg', brandSvg('A', '', '#111827', '#ffffff', 36, 36)],
  ['/reference-assets/duluth-microsoft.svg', brandSvg('M', '', '#0078d4', '#ffffff', 36, 36)],
  ['/reference-assets/duluth-facebook.svg', brandSvg('f', '', '#1877f2', '#ffffff', 36, 36)],
  ['/reference-assets/ml-logo.png', brandSvg('Town of Swepsonville', 'AuthorityPay Portal', '#164e63')],
  ['/reference-assets/ml-water.jpg', bgSvg('#164e63', '#0e7490')],
  ['/reference-assets/sweps-invoicecloud.png', brandSvg('Town of Swepsonville', 'InvoiceCloud QuickPay', '#1e4473')],
  ['/reference-assets/sweps-draft-logo.png', brandSvg('Town of Swepsonville', 'Automatic Bank Draft', '#1e4473')],
  ['/reference-assets/sweps-visa.gif', brandSvg('VISA', '', '#1a1f71', '#ffffff', 72, 34)],
  ['/reference-assets/sweps-mastercard.gif', brandSvg('MC', '', '#eb001b', '#ffffff', 72, 34)],
  ['/reference-assets/sweps-amex.gif', brandSvg('AMEX', '', '#2e77bc', '#ffffff', 72, 34)],
  ['/reference-assets/sweps-discover.gif', brandSvg('DISC', '', '#f47216', '#ffffff', 72, 34)],
  ['/reference-assets/sweps-bank.png', brandSvg('eCheck', '', '#15803d', '#ffffff', 84, 34)],
  ['/malden-logo.png', brandSvg('City of Malden', 'Missouri · Public Works', '#1e3a5f')],
  ['/malden-footer-logo.png', brandSvg('Malden, MO', 'Board of Public Works', '#1e3a5f')],
  ['/malden-watertower.jpg', bgSvg('#1e3a5f', '#2b5876')],
  ['/reference-pages/biller_e8f5dad7794eeb4e8b7f-guest/5c5597b5378d286e4109357c8019b609b1d3b482151aeadfa2d464dfc49c0f56', brandSvg('WVU Medicine', 'MyWVUChart Patient Billing', '#002855', '#eaaa00', 280, 68)],
  ['/reference-pages/biller_3af3809e3e5a5bc0b943-account-help/cc68e8a155afc5dcfe8f045c797758310585068c015d61def2556b436c61f884', brandSvg('Sample Statement', 'Account # top right · 5-digit ZIP', '#0869c8', '#ffffff', 380, 120)],
]);

export function fallbackImageAsset(pathname) {
  return FALLBACK_IMAGES.get(pathname) || null;
}
