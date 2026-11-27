/* ==========================================================================
   Bootstrap: Wires Store, Services, DragDrop, Tabs & Timers
   ========================================================================== */

import { formatTime12 } from './domain/time.js';
import { refreshPrayerCacheForStore } from './data/prayerApi.js';
import { checkAndApplyDailyReset } from './services/dailyReset.js';
import { createAlarmRunner } from './services/alarmRunner.js';
import { createAuthService } from './services/authService.js';
import { createStore } from './ui/store.js';
import { createDragDropController } from './ui/dragDrop.js';
import { renderDailyTab } from './ui/tabs/daily.js';
import { renderTodayTab } from './ui/tabs/today.js';
import { renderVariableTab } from './ui/tabs/variable.js';

function formatArabicDate(todayStr) {
  try {
    return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date());
  } catch {
    return todayStr;
  }
}

export function bootstrapApp() {
  if (typeof document === 'undefined') return null;

  const dom = {
    todayDate: document.getElementById('today-date'),
    taskList: document.getElementById('task-list'),
    emptyState: document.getElementById('empty-state'),
    todayToolbar: document.getElementById('today-toolbar'),
    todayApiBanner: document.getElementById('today-api-banner'),
    sleepSummaryCard: document.getElementById('sleep-summary-card'),
    todayTimeline: document.getElementById('today-timeline'),
    variableContent: document.getElementById('variable-content'),
    alarmOverlay: document.getElementById('alarm-overlay'),
    alarmOverlayTitle: document.getElementById('alarm-overlay-title'),
    alarmOverlayTime: document.getElementById('alarm-overlay-time'),
    alarmStopBtn: document.getElementById('alarm-stop-btn'),
    alarmSnoozeBtn: document.getElementById('alarm-snooze-btn'),
  };

  if (!dom.taskList) return null;

  const store = createStore();
  const authService = createAuthService();
  let alarmRunner = null;
  let dragDrop = null;

  function render() {
    dom.todayDate.textContent = formatArabicDate(store.getTodayStr());

    ['daily', 'today', 'variable'].forEach((t) => {
      const btn = document.getElementById(`tab-btn-${t}`);
      const panel = document.getElementById(`panel-${t}`);
      const active = store.activeTab === t;
      if (btn) {
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      }
      if (panel) {
        panel.hidden = !active;
      }
    });

    if (store.activeTab === 'daily') {
      renderDailyTab({ store, dom, dragDrop, onRender: render });
    } else if (store.activeTab === 'today') {
      renderTodayTab({ store, dom, dragDrop, alarmRunner, onRender: render });
    } else {
      renderVariableTab({
        store,
        dom,
        alarmRunner,
        authService,
        onRender: render,
        onRefreshPrayers: refreshPrayers,
        onRequestGeolocation: requestGeolocation,
      });
    }
  }

  async function refreshPrayers() {
    await refreshPrayerCacheForStore(store, store.getTodayStr());
    render();
  }

  function requestGeolocation() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      store.location.type = 'city';
      refreshPrayers();
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        store.location = {
          ...store.location,
          type: 'coords',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        store.calendarCache = {};
        store.save();
        refreshPrayers();
      },
      () => {
        store.location = { ...store.location, type: 'city' };
        store.save();
        refreshPrayers();
      },
      { timeout: 6000 }
    );
  }

  alarmRunner = createAlarmRunner(store, {
    onRing(alarm) {
      if (dom.alarmOverlay) {
        dom.alarmOverlayTitle.textContent = alarm.title;
        dom.alarmOverlayTime.textContent = alarm.displayTime || formatTime12(alarm.time);
        dom.alarmOverlay.hidden = false;
      }
    },
    onStop() {
      if (dom.alarmOverlay) {
        dom.alarmOverlay.hidden = true;
      }
    },
    onTickUi: render,
  });

  dragDrop = createDragDropController(
    store,
    { taskList: dom.taskList, todayTimeline: dom.todayTimeline },
    render
  );

  store.load();
  checkAndApplyDailyReset(store, store.getTodayStr(), alarmRunner.firedAlarmKeys);
  render();
  refreshPrayers();

  authService.init((authState) => {
    store.auth.configured = authState.configured;
    store.auth.user = authState.user;
    if (authState.errorMessage) {
      store.auth.error = authState.errorMessage;
    }
    render();
  });

  ['daily', 'today', 'variable'].forEach((t) => {
    const btn = document.getElementById(`tab-btn-${t}`);
    if (btn) {
      btn.addEventListener('click', () => {
        store.activeTab = t;
        store.editingId = null;
        store.confirmDeleteId = null;
        store.addingPeriod = null;
        store.save();
        render();
      });
    }
  });

  if (dom.alarmStopBtn) dom.alarmStopBtn.addEventListener('click', () => alarmRunner.stopActiveAlarm());
  if (dom.alarmSnoozeBtn) dom.alarmSnoozeBtn.addEventListener('click', () => alarmRunner.snoozeActiveAlarm());

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (checkAndApplyDailyReset(store, store.getTodayStr(), alarmRunner.firedAlarmKeys)) {
        refreshPrayers();
      }
      alarmRunner.tick();
    }
  });

  globalThis.setInterval(() => {
    if (checkAndApplyDailyReset(store, store.getTodayStr(), alarmRunner.firedAlarmKeys)) {
      refreshPrayers();
    }
  }, 60 * 1000);

  globalThis.setInterval(() => alarmRunner.tick(), 1000);
  alarmRunner.syncWakeLock();

  return { store, alarmRunner, render };
}

bootstrapApp();
