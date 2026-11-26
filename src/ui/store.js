/* ==========================================================================
   UI: Application Store (State + Persistence Wiring)
   ========================================================================== */

import { getDateStrInTimeZone } from '../domain/time.js';
import { migrateSavedState } from '../domain/migration.js';
import { DEFAULT_SLEEP_CONFIG } from '../domain/scheduling.js';
import {
  STORAGE_KEYS,
  getStorageItem,
  setStorageItem,
  getStorageJson,
  setStorageJson,
} from '../data/storage.js';
import { DEFAULT_LOCATION } from '../data/prayerApi.js';

const SAMPLE_TITLES = ['الأكل', 'النوم', 'الشرب'];

/**
 * Generates a unique ID for tasks or variable tasks.
 * @param {string} [prefix='id']
 * @returns {string}
 */
export function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Creates the reactive application state store.
 * @returns {Object}
 */
export function createStore() {
  const store = {
    activeTab: 'daily',
    tasks: [],
    variableTasks: [],
    sleepConfig: { ...DEFAULT_SLEEP_CONFIG },
    prayerDone: {},
    location: { ...DEFAULT_LOCATION },
    calendarCache: {},
    alarmEnabled: {},
    lastResetDate: '',
    apiError: null,
    editingId: null,
    confirmDeleteId: null,
    addingPeriod: null,
    editingVarId: null,
    copyFeedback: false,

    getTodayStr() {
      return getDateStrInTimeZone(new Date(), store.location.timezone);
    },

    save() {
      const serializedTasks = store.tasks.map((t, index) => ({
        id: t.id,
        title: t.title,
        done: Boolean(t.done),
        period: t.period || 'none',
        order: index + 1,
      }));
      setStorageJson(STORAGE_KEYS.TASKS, serializedTasks);
      setStorageJson(STORAGE_KEYS.VARIABLE_TASKS, store.variableTasks);
      setStorageJson(STORAGE_KEYS.SLEEP_CONFIG, store.sleepConfig);
      setStorageJson(STORAGE_KEYS.PRAYER_DONE, store.prayerDone);
      setStorageJson(STORAGE_KEYS.LOCATION, store.location);
      setStorageJson(STORAGE_KEYS.CALENDAR_CACHE, store.calendarCache);
      setStorageJson(STORAGE_KEYS.ALARM_ENABLED, store.alarmEnabled);
      setStorageItem(STORAGE_KEYS.LAST_RESET, store.lastResetDate);
      setStorageItem(STORAGE_KEYS.ACTIVE_TAB, store.activeTab);
    },

    load() {
      const rawTasks = getStorageJson(STORAGE_KEYS.TASKS, null);
      const rawVarTasks = getStorageJson(STORAGE_KEYS.VARIABLE_TASKS, null);
      const rawSleepCfg = getStorageJson(STORAGE_KEYS.SLEEP_CONFIG, null);
      const rawPrayerDone = getStorageJson(STORAGE_KEYS.PRAYER_DONE, {});
      const rawLocation = getStorageJson(STORAGE_KEYS.LOCATION, null);
      const rawCache = getStorageJson(STORAGE_KEYS.CALENDAR_CACHE, {});
      const rawAlarms = getStorageJson(STORAGE_KEYS.ALARM_ENABLED, {});
      const rawLastReset = getStorageItem(STORAGE_KEYS.LAST_RESET);
      const rawTab = getStorageItem(STORAGE_KEYS.ACTIVE_TAB);

      const migrated = migrateSavedState(rawTasks, rawVarTasks, rawSleepCfg);

      if (migrated.tasks === null) {
        store.tasks = SAMPLE_TITLES.map((title, index) => ({
          id: createId('task'),
          title,
          done: false,
          period: 'none',
          order: index + 1,
        }));
      } else {
        store.tasks = migrated.tasks;
      }

      if (migrated.variableTasks === null) {
        store.variableTasks = [
          {
            id: 'wake_up',
            title: 'الاستيقاظ',
            anchor: 'fajr',
            dayOffset: 0,
            offsetMin: -30,
            durationMin: null,
            done: false,
          },
          {
            id: 'sleep',
            title: 'النوم',
            anchor: 'wake_up',
            dayOffset: 1,
            offsetMin: 0,
            durationMin: null,
            isSleep: true,
            done: false,
          },
        ];
      } else {
        store.variableTasks = migrated.variableTasks;
      }

      store.sleepConfig = migrated.sleepConfig;
      store.prayerDone = rawPrayerDone && typeof rawPrayerDone === 'object' ? rawPrayerDone : {};
      store.location =
        rawLocation && typeof rawLocation === 'object'
          ? { ...DEFAULT_LOCATION, ...rawLocation }
          : { ...DEFAULT_LOCATION };
      store.calendarCache = rawCache && typeof rawCache === 'object' ? rawCache : {};
      store.alarmEnabled = rawAlarms && typeof rawAlarms === 'object' ? rawAlarms : {};
      store.lastResetDate = rawLastReset || store.getTodayStr();
      store.activeTab = ['daily', 'today', 'variable'].includes(rawTab) ? rawTab : 'daily';

      store.save();
    },

    moveNormalTask(taskId, targetPeriod, targetIndexInPeriod) {
      const taskIndex = store.tasks.findIndex((t) => t.id === taskId);
      if (taskIndex === -1) return;
      const [task] = store.tasks.splice(taskIndex, 1);
      task.period = targetPeriod;

      const samePeriodIndices = [];
      store.tasks.forEach((t, idx) => {
        if ((t.period || 'none') === targetPeriod) samePeriodIndices.push(idx);
      });

      if (targetIndexInPeriod >= samePeriodIndices.length) {
        const insertAt =
          samePeriodIndices.length > 0
            ? samePeriodIndices[samePeriodIndices.length - 1] + 1
            : store.tasks.length;
        store.tasks.splice(insertAt, 0, task);
      } else {
        const insertAt = samePeriodIndices[Math.max(0, targetIndexInPeriod)];
        store.tasks.splice(insertAt, 0, task);
      }
      store.save();
    },
  };

  return store;
}
