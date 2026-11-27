/* ==========================================================================
   UI Component: Account / Auth Panel (Arabic RTL, Non-blocking)
   ========================================================================== */

/**
 * Builds the Account section inside the Variable Tasks settings tab.
 * @param {Object} store
 * @param {Object} authService
 * @param {Function} onRender
 * @returns {HTMLElement}
 */
export function buildAuthPanel(store, authService, onRender) {
  const card = document.createElement('section');
  card.className = 'panel-card';
  card.id = 'auth-panel';
  card.setAttribute('aria-label', 'الحساب والمزامنة');

  const title = document.createElement('h2');
  title.className = 'panel-title';
  title.textContent = 'الحساب والمزامنة';
  card.appendChild(title);

  const auth = store.auth || { configured: false, user: null, message: null, error: null, busy: false };

  if (!auth.configured) {
    const notice = document.createElement('p');
    notice.id = 'auth-local-notice';
    notice.className = 'info-note';
    notice.textContent =
      'الوضع المحلي نشط — لم يتم إعداد متغيرات Supabase، لذا يعمل التطبيق محلياً بالكامل بدون حساب.';
    card.appendChild(notice);
    return card;
  }

  const statusLine = document.createElement('p');
  statusLine.id = 'auth-status';
  statusLine.className = 'info-note';
  statusLine.textContent = auth.user
    ? `مسجل الدخول باسم: ${auth.user.email || auth.user.id}`
    : 'غير مسجل الدخول — التطبيق يعمل محلياً، ويمكنك تسجيل الدخول لتفعيل المزامنة لاحقاً.';
  card.appendChild(statusLine);

  if (auth.error) {
    const errEl = document.createElement('p');
    errEl.id = 'auth-error';
    errEl.className = 'api-banner';
    errEl.textContent = auth.error;
    card.appendChild(errEl);
  }

  if (auth.message) {
    const msgEl = document.createElement('p');
    msgEl.id = 'auth-message';
    msgEl.className = 'info-note';
    msgEl.textContent = auth.message;
    card.appendChild(msgEl);
  }

  if (auth.user) {
    const btnRow = document.createElement('div');
    btnRow.className = 'inline-row';

    const signOutBtn = document.createElement('button');
    signOutBtn.type = 'button';
    signOutBtn.id = 'auth-signout-btn';
    signOutBtn.className = 'btn btn-secondary btn-sm';
    signOutBtn.textContent = auth.busy ? 'جاري تسجيل الخروج...' : 'تسجيل الخروج';
    signOutBtn.disabled = Boolean(auth.busy);
    signOutBtn.addEventListener('click', async () => {
      store.auth.busy = true;
      store.auth.error = null;
      store.auth.message = null;
      onRender();

      const res = await authService.signOut();
      store.auth.busy = false;
      if (res.ok) {
        store.auth.user = null;
        store.auth.message = 'تم تسجيل الخروج بنجاح.';
      } else {
        store.auth.error = res.errorMessage;
      }
      onRender();
    });

    btnRow.appendChild(signOutBtn);
    card.appendChild(btnRow);
    return card;
  }

  const form = document.createElement('form');
  form.id = 'auth-form';
  form.className = 'form-grid';
  form.noValidate = true;

  const fEmail = document.createElement('div');
  fEmail.className = 'form-field is-full';
  const lEmail = document.createElement('label');
  lEmail.className = 'form-label';
  lEmail.textContent = 'البريد الإلكتروني';
  lEmail.setAttribute('for', 'auth-email-input');
  const iEmail = document.createElement('input');
  iEmail.id = 'auth-email-input';
  iEmail.type = 'email';
  iEmail.className = 'form-control';
  iEmail.placeholder = 'name@example.com';
  iEmail.autocomplete = 'email';
  fEmail.append(lEmail, iEmail);

  const fPass = document.createElement('div');
  fPass.className = 'form-field is-full';
  const lPass = document.createElement('label');
  lPass.className = 'form-label';
  lPass.textContent = 'كلمة المرور';
  lPass.setAttribute('for', 'auth-password-input');
  const iPass = document.createElement('input');
  iPass.id = 'auth-password-input';
  iPass.type = 'password';
  iPass.className = 'form-control';
  iPass.placeholder = '6 أحرف على الأقل';
  iPass.autocomplete = 'current-password';
  fPass.append(lPass, iPass);

  const btnRow = document.createElement('div');
  btnRow.className = 'form-field is-full inline-row';

  const signInBtn = document.createElement('button');
  signInBtn.type = 'submit';
  signInBtn.id = 'auth-signin-btn';
  signInBtn.className = 'btn btn-primary btn-sm';
  signInBtn.textContent = auth.busy ? 'جاري التنفيذ...' : 'تسجيل الدخول';
  signInBtn.disabled = Boolean(auth.busy);

  const signUpBtn = document.createElement('button');
  signUpBtn.type = 'button';
  signUpBtn.id = 'auth-signup-btn';
  signUpBtn.className = 'btn btn-secondary btn-sm';
  signUpBtn.textContent = 'إنشاء حساب';
  signUpBtn.disabled = Boolean(auth.busy);

  async function handleSignIn() {
    store.auth.busy = true;
    store.auth.error = null;
    store.auth.message = null;
    onRender();

    const res = await authService.signIn(iEmail.value, iPass.value);
    store.auth.busy = false;
    if (res.ok) {
      store.auth.user = res.user;
      store.auth.message = 'تم تسجيل الدخول بنجاح.';
    } else {
      store.auth.error = res.errorMessage;
    }
    onRender();
  }

  async function handleSignUp() {
    store.auth.busy = true;
    store.auth.error = null;
    store.auth.message = null;
    onRender();

    const res = await authService.signUp(iEmail.value, iPass.value);
    store.auth.busy = false;
    if (res.ok) {
      if (res.user && !res.needsEmailConfirm) {
        store.auth.user = res.user;
      }
      store.auth.message = res.message;
    } else {
      store.auth.error = res.errorMessage;
    }
    onRender();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    handleSignIn();
  });
  signUpBtn.addEventListener('click', handleSignUp);

  btnRow.append(signInBtn, signUpBtn);
  form.append(fEmail, fPass, btnRow);
  card.appendChild(form);
  return card;
}
