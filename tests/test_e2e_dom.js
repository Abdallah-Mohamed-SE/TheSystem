import assert from 'node:assert';

const storageMap = new Map();
const localStorageMock = {
  getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
  setItem: (k, v) => storageMap.set(k, String(v)),
  removeItem: (k) => storageMap.delete(k),
  clear: () => storageMap.clear(),
};

const mockAladhanMonth = {
  data: Array.from({ length: 30 }, (_, idx) => {
    const d = String(idx + 1).padStart(2, '0');
    return {
      date: { gregorian: { date: `${d}-11-2026` } },
      meta: { timezone: 'Africa/Cairo' },
      timings: {
        Fajr: '05:00 (EET)',
        Dhuhr: '11:45 (EET)',
        Asr: '14:35 (EET)',
        Maghrib: '16:55 (EET)',
        Isha: '18:15 (EET)',
      },
    };
  }),
};

const mockAladhanDec = {
  data: [
    {
      date: { gregorian: { date: '01-12-2026' } },
      meta: { timezone: 'Africa/Cairo' },
      timings: {
        Fajr: '05:02 (EET)',
        Dhuhr: '11:46 (EET)',
        Asr: '14:35 (EET)',
        Maghrib: '16:55 (EET)',
        Isha: '18:16 (EET)',
      },
    },
  ],
};

class MockElement {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.listeners = {};
    this._textContent = '';
    this.value = '';
    this.hidden = false;
    this.tabIndex = -1;
    this.id = '';
    this.focused = false;
    this.classList = {
      _set: new Set(),
      add: (...cls) => cls.forEach((c) => this.classList._set.add(c)),
      remove: (...cls) => cls.forEach((c) => this.classList._set.delete(c)),
      toggle: (c, force) => (force ? this.classList._set.add(c) : this.classList._set.delete(c)),
      contains: (c) => this.classList._set.has(c),
    };
  }
  set className(val) { this.classList._set = new Set(String(val).split(/\s+/).filter(Boolean)); }
  get className() { return Array.from(this.classList._set).join(' '); }
  set textContent(val) {
    this._textContent = String(val);
    if (val === '') this.children = [];
  }
  get textContent() {
    if (this.children.length === 0) return this._textContent;
    return this._textContent + this.children.map((c) => c.textContent).join('');
  }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return this.attributes[k] ?? null; }
  appendChild(child) {
    if (child.tagName === '#FRAGMENT') {
      for (const c of [...child.children]) this.appendChild(c);
      return child;
    }
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...nodes) { for (const n of nodes) this.appendChild(n); }
  insertBefore(newNode, refNode) {
    if (!refNode) return this.appendChild(newNode);
    if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
    const idx = this.children.indexOf(refNode);
    newNode.parentNode = this;
    if (idx === -1) this.children.push(newNode);
    else this.children.splice(idx, 0, newNode);
    return newNode;
  }
  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx !== -1) { this.children.splice(idx, 1); child.parentNode = null; }
    return child;
  }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  cloneNode(deep) {
    const c = new MockElement(this.tagName);
    c.className = this.className;
    c._textContent = this._textContent;
    c.attributes = { ...this.attributes };
    c.dataset = { ...this.dataset };
    if (deep) for (const ch of this.children) c.appendChild(ch.cloneNode(true));
    return c;
  }
  addEventListener(type, fn) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(fn);
  }
  dispatchEvent(event) {
    event.target = event.target || this;
    event.currentTarget = this;
    if (!event.preventDefault) event.preventDefault = () => {};
    for (const fn of [...(this.listeners[event.type] || [])]) fn(event);
  }
  focus() { this.focused = true; }
  select() {}
  matches(selector) {
    const parts = selector.split(',').map((s) => s.trim());
    return parts.some((sel) => {
      if (sel.startsWith('.')) return this.classList.contains(sel.slice(1));
      if (sel.startsWith('#')) return this.id === sel.slice(1);
      if (sel.startsWith('[') && sel.endsWith(']')) {
        const inner = sel.slice(1, -1);
        const [k, v] = inner.split('=');
        if (v !== undefined) {
          const cleanV = v.replace(/^["']|["']$/g, '');
          if (k.startsWith('data-')) {
            const dk = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
            return this.dataset[dk] === cleanV;
          }
          return this.getAttribute(k) === cleanV;
        }
        return this.getAttribute(k) !== null;
      }
      return this.tagName === sel.toUpperCase();
    });
  }
  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur.matches && cur.matches(selector)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  querySelectorAll(selector) {
    const res = [];
    const walk = (n) => {
      for (const c of n.children) {
        if (c.matches && c.matches(selector)) res.push(c);
        walk(c);
      }
    };
    walk(this);
    return res;
  }
  getBoundingClientRect() {
    if (this.parentNode && this.parentNode.classList.contains('period-task-list')) {
      const periodIdx = ['before_fajr', 'after_fajr', 'after_dhuhr', 'after_asr', 'after_maghrib', 'after_isha']
        .indexOf(this.parentNode.dataset.period);
      const idx = this.parentNode.children.indexOf(this);
      return { left: 20, top: 100 + periodIdx * 200 + idx * 65, width: 500, height: 60 };
    }
    if (this.classList.contains('period-task-list')) {
      const periodIdx = ['before_fajr', 'after_fajr', 'after_dhuhr', 'after_asr', 'after_maghrib', 'after_isha']
        .indexOf(this.dataset.period);
      return { left: 20, top: 100 + periodIdx * 200, bottom: 100 + periodIdx * 200 + 180, width: 500, height: 180 };
    }
    return { left: 20, top: 100, width: 500, height: 60 };
  }
}

let currentNowMs = new Date(2026, 10, 26, 12, 0, 0).getTime();
let isOffline = false;
let windowListeners = {};
let intervals = [];
const RealDate = Date;

globalThis.Date = class extends RealDate {
  constructor(...args) {
    if (args.length === 0) super(currentNowMs);
    else super(...args);
  }
  static now() { return currentNowMs; }
};
globalThis.localStorage = localStorageMock;
globalThis.requestAnimationFrame = (cb) => cb();
globalThis.addEventListener = (t, fn) => {
  if (!windowListeners[t]) windowListeners[t] = [];
  windowListeners[t].push(fn);
};
globalThis.removeEventListener = (t, fn) => {
  if (!windowListeners[t]) return;
  windowListeners[t] = windowListeners[t].filter((f) => f !== fn);
};
globalThis.dispatchEvent = (ev) => {
  for (const fn of [...(windowListeners[ev.type] || [])]) fn(ev);
};
globalThis.setInterval = (fn, ms) => {
  intervals.push({ fn, ms });
  return intervals.length;
};
globalThis.clearInterval = () => {};
globalThis.fetch = async (url) => {
  if (isOffline) throw new Error('Network offline');
  const payload = url.includes('/12?') || url.includes('/12/') ? mockAladhanDec : mockAladhanMonth;
  return { ok: true, json: async () => payload };
};

let bootstrapFn = null;

async function setupDom({ offline = false, nowMs = new Date(2026, 10, 26, 12, 0, 0).getTime() } = {}) {
  isOffline = offline;
  currentNowMs = nowMs;
  windowListeners = {};
  intervals = [];

  const body = new MockElement('body');
  const ids = {};
  const reg = (id, tag = 'div') => {
    const el = new MockElement(tag);
    el.id = id;
    ids[id] = el;
    body.appendChild(el);
    return el;
  };
  reg('today-date', 'p');
  reg('tab-btn-daily', 'button');
  reg('tab-btn-today', 'button');
  reg('tab-btn-variable', 'button');
  reg('panel-daily', 'section');
  reg('panel-today', 'section');
  reg('panel-variable', 'section');
  reg('empty-state', 'p');
  reg('task-list', 'ul');
  reg('today-toolbar');
  reg('today-api-banner');
  reg('sleep-summary-card');
  reg('today-timeline');
  reg('variable-content');
  reg('alarm-overlay');
  reg('alarm-overlay-title', 'h2');
  reg('alarm-overlay-time', 'p');
  reg('alarm-stop-btn', 'button');
  reg('alarm-snooze-btn', 'button');
  ids['alarm-overlay'].hidden = true;

  globalThis.document = {
    body,
    visibilityState: 'visible',
    getElementById: (id) => ids[id] || body.querySelector(`#${id}`) || null,
    createElement: (tag) => new MockElement(tag),
    createElementNS: (_ns, tag) => new MockElement(tag),
    createDocumentFragment: () => new MockElement('#FRAGMENT'),
    addEventListener: () => {},
  };

  if (!bootstrapFn) {
    const mod = await import('../src/main.js');
    bootstrapFn = mod.bootstrapApp;
    await new Promise((r) => setTimeout(r, 20));
    return { ids, intervals, alarmRunner: null, bootstrapResult: null };
  }
  const app = bootstrapFn();
  await new Promise((r) => setTimeout(r, 20));
  return { ids, intervals, app };
}

(async () => {
  // 1. Initial load
  let env = await setupDom();
  assert.strictEqual(env.ids['task-list'].querySelectorAll('.task-card').length, 3, 'Daily tab has 3 seeded tasks');

  // 2. Switch to Today tab -> check prayer, add period task, drag between periods
  env.ids['tab-btn-today'].dispatchEvent({ type: 'click' });
  const prayerCards = env.ids['today-timeline'].querySelectorAll('.prayer-card');
  assert.strictEqual(prayerCards.length, 5, 'Today tab shows 5 prayer cards');
  prayerCards[0].querySelector('.done-toggle').dispatchEvent({ type: 'click' });
  assert.ok(env.ids['today-timeline'].querySelectorAll('.prayer-card')[0].classList.contains('is-done'));

  const fajrGroup = env.ids['today-timeline'].querySelectorAll('.period-task-list')[1];
  fajrGroup.querySelector('.add-card-trigger').dispatchEvent({ type: 'click' });
  const addInput = env.ids['today-timeline'].querySelectorAll('.period-task-list')[1].querySelector('.edit-input');
  addInput.value = 'قراءة ورد';
  env.ids['today-timeline'].querySelectorAll('.period-task-list')[1].querySelector('.edit-form').dispatchEvent({ type: 'submit', preventDefault() {} });

  const fajrCards = env.ids['today-timeline'].querySelectorAll('.period-task-list')[1].querySelectorAll('.task-card');
  const periodTaskCard = fajrCards.find((c) => !c.classList.contains('prayer-card') && !c.classList.contains('variable-card'));
  assert.ok(periodTaskCard, 'Period task created in after_fajr');

  periodTaskCard.dispatchEvent({
    type: 'pointerdown',
    pointerType: 'mouse',
    button: 0,
    pointerId: 7,
    clientX: 200,
    clientY: 320,
    target: periodTaskCard.querySelector('.task-title'),
    preventDefault() {},
  });
  globalThis.dispatchEvent({ type: 'pointermove', pointerId: 7, clientX: 200, clientY: 340 });
  globalThis.dispatchEvent({ type: 'pointermove', pointerId: 7, clientX: 200, clientY: 540 });
  globalThis.dispatchEvent({ type: 'pointerup', pointerId: 7, clientX: 200, clientY: 540 });

  const dhuhrCards = env.ids['today-timeline'].querySelectorAll('.period-task-list')[2].querySelectorAll('.task-card');
  assert.ok(dhuhrCards.some((c) => c.textContent.includes('قراءة ورد')), 'Period task moved to after_dhuhr');

  // 3. Variable tab: add variable task & switch sleep mode
  env.ids['tab-btn-variable'].dispatchEvent({ type: 'click' });
  const varForm = env.ids['variable-content'].querySelector('#variable-task-form');
  varForm.querySelector('#var-title-input').value = 'أذكار المساء';
  varForm.querySelector('#var-anchor-select').value = 'asr';
  varForm.querySelector('#var-offset-input').value = '20';
  varForm.dispatchEvent({ type: 'submit', preventDefault() {} });
  assert.ok(env.ids['variable-content'].textContent.includes('أذكار المساء'));

  env.ids['variable-content'].querySelector('[data-sleep-mode="duration"]').dispatchEvent({ type: 'click' });
  const hrsInput = env.ids['variable-content'].querySelector('#sleep-hours-input');
  hrsInput.value = '7';
  hrsInput.dispatchEvent({ type: 'change' });

  // 4. Reload & test alarm
  env = await setupDom();
  assert.strictEqual(env.ids['tab-btn-variable'].classList.contains('is-active'), true);
  assert.ok(env.ids['variable-content'].querySelector('#sleep-hours-input'));

  env.ids['variable-content'].querySelector('#test-alarm-btn').dispatchEvent({ type: 'click' });
  currentNowMs += 10500;
  env.intervals[1].fn();
  assert.strictEqual(env.ids['alarm-overlay'].hidden, false, 'Alarm overlay shown after 10s');

  env.ids['alarm-snooze-btn'].dispatchEvent({ type: 'click' });
  assert.strictEqual(env.ids['alarm-overlay'].hidden, true);
  currentNowMs += 5 * 60 * 1000 + 500;
  env.intervals[1].fn();
  assert.strictEqual(env.ids['alarm-overlay'].hidden, false, 'Snoozed alarm rings after 5 min');
  env.ids['alarm-stop-btn'].dispatchEvent({ type: 'click' });
  assert.strictEqual(env.ids['alarm-overlay'].hidden, true);

  // 5. Daily reset
  localStorageMock.setItem('daily_tasks_template_last_reset_v1', '2020-01-01');
  env = await setupDom();
  env.ids['tab-btn-today'].dispatchEvent({ type: 'click' });
  assert.ok(!env.ids['today-timeline'].querySelectorAll('.prayer-card')[0].classList.contains('is-done'));
  assert.ok(env.ids['today-timeline'].querySelectorAll('.period-task-list')[2].textContent.includes('قراءة ورد'));

  // 6. Offline fallback
  localStorageMock.clear();
  env = await setupDom({ offline: true });
  env.ids['tab-btn-today'].dispatchEvent({ type: 'click' });
  assert.strictEqual(env.ids['today-api-banner'].hidden, false);
  env.ids['tab-btn-daily'].dispatchEvent({ type: 'click' });
  assert.strictEqual(env.ids['task-list'].querySelectorAll('.task-card').length, 3);

  console.log('E2E_DOM_TESTS_PASSED');
})();
