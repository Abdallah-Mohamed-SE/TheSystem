/* ==========================================================================
   Service: Authentication (Email + Password, Session Persistence & Refresh)
   ========================================================================== */

import { supabase } from '../data/supabaseClient.js';

/**
 * Maps Supabase Auth errors into clear Arabic user-facing messages.
 * @param {Error|{ message?: string }|null} error
 * @returns {string}
 */
export function mapAuthErrorToArabic(error) {
  const msg = (error && error.message ? String(error.message) : '').toLowerCase();
  if (!msg) return 'حدث خطأ غير متوقع أثناء المصادقة.';
  if (msg.includes('invalid login credentials')) {
    return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  }
  if (msg.includes('email not confirmed')) {
    return 'يرجى تأكيد بريدك الإلكتروني أولاً قبل تسجيل الدخول.';
  }
  if (msg.includes('user already registered') || msg.includes('already exists')) {
    return 'هذا البريد الإلكتروني مسجل بالفعل.';
  }
  if (msg.includes('password') && (msg.includes('least') || msg.includes('short'))) {
    return 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.';
  }
  if (msg.includes('invalid email') || msg.includes('unable to validate email')) {
    return 'صيغة البريد الإلكتروني غير صحيحة.';
  }
  if (msg.includes('network') || msg.includes('fetch')) {
    return 'تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت.';
  }
  return `تعذر إتمام العملية: ${error.message}`;
}

/**
 * Creates an auth service wrapping a Supabase client (injectable for testing).
 * @param {Object|null} [client=supabase]
 */
export function createAuthService(client = supabase) {
  let subscription = null;

  function isConfigured() {
    return Boolean(client && client.auth);
  }

  /**
   * Loads the current session and subscribes to auth state & token refresh events.
   * @param {(state: { configured: boolean, user: Object|null, errorMessage: string|null }) => void} onChange
   */
  async function init(onChange) {
    if (!isConfigured()) {
      const state = { configured: false, user: null, errorMessage: null };
      if (onChange) onChange(state);
      return state;
    }

    try {
      const { data, error } = await client.auth.getSession();
      const user = data && data.session ? data.session.user : null;
      const initial = {
        configured: true,
        user,
        errorMessage: error ? mapAuthErrorToArabic(error) : null,
      };
      if (onChange) onChange(initial);

      if (typeof client.auth.onAuthStateChange === 'function') {
        const res = client.auth.onAuthStateChange((_event, session) => {
          if (onChange) {
            onChange({
              configured: true,
              user: session ? session.user : null,
              errorMessage: null,
            });
          }
        });
        subscription = res && res.data ? res.data.subscription : null;
      }

      return initial;
    } catch (err) {
      const fallback = { configured: true, user: null, errorMessage: mapAuthErrorToArabic(err) };
      if (onChange) onChange(fallback);
      return fallback;
    }
  }

  async function signIn(email, password) {
    if (!isConfigured()) {
      return { ok: false, user: null, errorMessage: 'الوضع المحلي نشط — لم يتم إعداد Supabase.' };
    }
    const cleanEmail = String(email || '').trim();
    if (!cleanEmail || !password) {
      return { ok: false, user: null, errorMessage: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' };
    }
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) {
        return { ok: false, user: null, errorMessage: mapAuthErrorToArabic(error) };
      }
      return {
        ok: true,
        user: data && (data.user || (data.session && data.session.user)) ? (data.user || data.session.user) : null,
        errorMessage: null,
      };
    } catch (err) {
      return { ok: false, user: null, errorMessage: mapAuthErrorToArabic(err) };
    }
  }

  async function signUp(email, password) {
    if (!isConfigured()) {
      return { ok: false, user: null, errorMessage: 'الوضع المحلي نشط — لم يتم إعداد Supabase.' };
    }
    const cleanEmail = String(email || '').trim();
    if (!cleanEmail || !password) {
      return { ok: false, user: null, errorMessage: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' };
    }
    try {
      const { data, error } = await client.auth.signUp({
        email: cleanEmail,
        password,
      });
      if (error) {
        return { ok: false, user: null, errorMessage: mapAuthErrorToArabic(error) };
      }
      const hasSession = Boolean(data && data.session);
      return {
        ok: true,
        user: data && data.user ? data.user : null,
        needsEmailConfirm: !hasSession,
        message: hasSession
          ? 'تم إنشاء الحساب وتسجيل الدخول بنجاح.'
          : 'تم إنشاء الحساب. يرجى التحقق من بريدك الإلكتروني لتأكيد الحساب.',
        errorMessage: null,
      };
    } catch (err) {
      return { ok: false, user: null, errorMessage: mapAuthErrorToArabic(err) };
    }
  }

  async function signOut() {
    if (!isConfigured()) {
      return { ok: false, errorMessage: 'الوضع المحلي نشط — لم يتم إعداد Supabase.' };
    }
    try {
      const { error } = await client.auth.signOut();
      if (error) {
        return { ok: false, errorMessage: mapAuthErrorToArabic(error) };
      }
      return { ok: true, errorMessage: null };
    } catch (err) {
      return { ok: false, errorMessage: mapAuthErrorToArabic(err) };
    }
  }

  function destroy() {
    if (subscription && typeof subscription.unsubscribe === 'function') {
      subscription.unsubscribe();
      subscription = null;
    }
  }

  return { isConfigured, init, signIn, signUp, signOut, destroy };
}
