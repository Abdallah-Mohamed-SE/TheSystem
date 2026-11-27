import assert from 'node:assert';
import { createAuthService } from '../src/services/authService.js';
import { buildAuthPanel } from '../src/ui/components/authPanel.js';

class MockEl {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this.id = '';
    this.className = '';
    this.value = '';
    this.textContent = '';
    this.disabled = false;
  }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  appendChild(c) { this.children.push(c); return c; }
  append(...nodes) { nodes.forEach((n) => this.appendChild(n)); }
  addEventListener(t, fn) {
    if (!this.listeners[t]) this.listeners[t] = [];
    this.listeners[t].push(fn);
  }
  dispatchEvent(ev) {
    ev.preventDefault = ev.preventDefault || (() => {});
    for (const fn of this.listeners[ev.type] || []) fn(ev);
  }
  querySelector(sel) {
    const walk = (n) => {
      for (const c of n.children) {
        if (sel.startsWith('#') && c.id === sel.slice(1)) return c;
        const found = walk(c);
        if (found) return found;
      }
      return null;
    };
    return walk(this);
  }
}

globalThis.document = {
  createElement: (tag) => new MockEl(tag),
};

(async () => {
  // 1. Missing env vars -> unconfigured / local mode notice
  const unconfiguredAuth = createAuthService(null);
  const store1 = { auth: { configured: false, user: null, message: null, error: null, busy: false } };
  await unconfiguredAuth.init((s) => {
    store1.auth.configured = s.configured;
    store1.auth.user = s.user;
  });
  assert.strictEqual(store1.auth.configured, false);
  const panel1 = buildAuthPanel(store1, unconfiguredAuth, () => {});
  assert.ok(panel1.querySelector('#auth-local-notice'), 'Missing env vars must render local mode notice');
  assert.strictEqual(panel1.querySelector('#auth-form'), null, 'Login form must not appear when unconfigured');

  // 2. Mocked Supabase client: sign in failure & success + sign out
  const mockClient = {
    auth: {
      async getSession() {
        return { data: { session: null }, error: null };
      },
      onAuthStateChange() {
        return { data: { subscription: { unsubscribe() {} } } };
      },
      async signInWithPassword({ email, password }) {
        if (password !== 'secret123') {
          return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
        }
        const user = { id: 'u1', email };
        return { data: { user, session: { user } }, error: null };
      },
      async signUp({ email }) {
        return { data: { user: { id: 'u2', email }, session: null }, error: null };
      },
      async signOut() {
        return { error: null };
      },
    },
  };

  const authService = createAuthService(mockClient);
  const store2 = { auth: { configured: false, user: null, message: null, error: null, busy: false } };
  await authService.init((s) => {
    store2.auth.configured = s.configured;
    store2.auth.user = s.user;
  });
  assert.strictEqual(store2.auth.configured, true);
  assert.strictEqual(store2.auth.user, null);

  // Render signed-out UI and trigger failed sign-in
  let currentPanel = null;
  const rerender = () => {
    currentPanel = buildAuthPanel(store2, authService, rerender);
  };
  rerender();
  assert.ok(currentPanel.querySelector('#auth-status').textContent.includes('غير مسجل الدخول'));
  currentPanel.querySelector('#auth-email-input').value = 'user@example.com';
  currentPanel.querySelector('#auth-password-input').value = 'wrong';
  currentPanel.querySelector('#auth-form').dispatchEvent({ type: 'submit' });
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(
    currentPanel.querySelector('#auth-error').textContent.includes('غير صحيحة'),
    'Failed sign-in must display Arabic error message'
  );

  // Trigger successful sign-in
  currentPanel.querySelector('#auth-email-input').value = 'user@example.com';
  currentPanel.querySelector('#auth-password-input').value = 'secret123';
  currentPanel.querySelector('#auth-form').dispatchEvent({ type: 'submit' });
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(
    currentPanel.querySelector('#auth-status').textContent.includes('user@example.com'),
    'Successful sign-in must show signed-in email'
  );
  assert.ok(currentPanel.querySelector('#auth-signout-btn'), 'Sign-out button must be visible');

  // Trigger sign-out
  currentPanel.querySelector('#auth-signout-btn').dispatchEvent({ type: 'click' });
  await new Promise((r) => setTimeout(r, 10));
  assert.strictEqual(store2.auth.user, null);
  assert.ok(currentPanel.querySelector('#auth-message').textContent.includes('تسجيل الخروج'));

  console.log('AUTH_TESTS_PASSED');
})();
