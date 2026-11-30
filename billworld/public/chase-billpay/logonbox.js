async function apiPost(path, payload) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function setFieldError(wrap, input, errEl, show) {
  wrap.classList.toggle('is-error', show);
  input.setAttribute('aria-invalid', String(show));
  errEl.hidden = !show;
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('logon-form');
  const alertEl = document.getElementById('logon-alert');
  const userWrap = document.getElementById('username-field-wrap');
  const userInput = document.getElementById('userId-text-input-field');
  const userErr = document.getElementById('username-error');
  const passWrap = document.getElementById('password-field-wrap');
  const passInput = document.getElementById('password-text-input-field');
  const passErr = document.getElementById('password-error');
  const showBtn = document.getElementById('show-hide-password');
  const rememberEl = document.getElementById('rememberMe');
  const useTokenEl = document.getElementById('useToken');
  const tokenWrap = document.getElementById('token-field-wrap');
  const tokenInput = document.getElementById('securityToken-input-field');
  const submitBtn = document.getElementById('signin-button');

  showBtn.addEventListener('click', () => {
    const showing = passInput.type === 'text';
    passInput.type = showing ? 'password' : 'text';
    showBtn.textContent = showing ? 'Show' : 'Hide';
    showBtn.setAttribute('aria-pressed', String(!showing));
  });

  useTokenEl.addEventListener('change', () => {
    tokenWrap.hidden = !useTokenEl.checked;
  });

  userInput.addEventListener('blur', () => {
    setFieldError(userWrap, userInput, userErr, !userInput.value.trim());
  });
  userInput.addEventListener('input', () => {
    if (userInput.value.trim()) setFieldError(userWrap, userInput, userErr, false);
  });

  passInput.addEventListener('input', () => {
    if (passInput.value) setFieldError(passWrap, passInput, passErr, false);
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    alertEl.hidden = true;
    alertEl.textContent = '';

    const username = userInput.value.trim();
    const password = passInput.value;
    const missingUser = !username;
    const missingPass = !password;
    setFieldError(userWrap, userInput, userErr, missingUser);
    setFieldError(passWrap, passInput, passErr, missingPass);
    if (missingUser) { userInput.focus(); return; }
    if (missingPass) { passInput.focus(); return; }

    submitBtn.disabled = true;
    try {
      const result = await apiPost('/api/chase-billpay/login', {
        username,
        password,
        rememberUsername: rememberEl.checked,
        useToken: useTokenEl.checked,
        tokenCode: tokenInput.value.trim(),
      });
      const dest = result.mfaRequired
        ? '/web/auth/dashboard#/dashboard/mfa'
        : '/web/auth/dashboard#/dashboard/overview';
      window.top.location.href = dest;
    } catch (err) {
      alertEl.textContent = err.message;
      alertEl.hidden = false;
      submitBtn.disabled = false;
    }
  });
});
