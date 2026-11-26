/* ==========================================================================
   Domain: Variable Task Scheduling, Flexible Sleep & Collisions (Pure)
   ========================================================================== */

import {
  parseTimeToMinutes,
  formatMinutesToHHmm,
  addDaysToDateStr,
} from './time.js';
import { PRAYER_KEYS, assignPeriod } from './periods.js';

export const DEFAULT_SLEEP_CONFIG = {
  mode: 'after_isha', // 'after_isha' | 'duration'
  afterIshaMin: 30,
  durationMin: 480,
};

/**
 * Detects whether setting `taskId`'s anchor to `candidateAnchor` creates a cycle.
 * @param {Array<{id: string, anchor: string}>} variableTasks
 * @param {string} taskId
 * @param {string} candidateAnchor
 * @returns {boolean}
 */
export function wouldCreateCycle(variableTasks, taskId, candidateAnchor) {
  if (!taskId || !candidateAnchor) return false;
  if (candidateAnchor === taskId) return true;
  const byId = new Map(variableTasks.map((t) => [t.id, t]));
  const visited = new Set([taskId]);
  let current = candidateAnchor;
  while (current && !PRAYER_KEYS.includes(current)) {
    if (visited.has(current)) return true;
    visited.add(current);
    const nextTask = byId.get(current);
    if (!nextTask) break;
    current = nextTask.anchor;
  }
  return false;
}

/**
 * Extracts parsed prayer minutes for a date from a month-day lookup function or map.
 * @param {Function|Object} calendarLookup
 * @param {string} dateStr
 * @returns {{fajr: number, dhuhr: number, asr: number, maghrib: number, isha: number} | null}
 */
export function resolveDayPrayers(calendarLookup, dateStr) {
  const raw = typeof calendarLookup === 'function'
    ? calendarLookup(dateStr)
    : calendarLookup && calendarLookup[dateStr];
  if (!raw) return null;
  const parsed = {};
  for (const key of PRAYER_KEYS) {
    const val = typeof raw[key] === 'number'
      ? raw[key]
      : parseTimeToMinutes(raw[key] || raw[key.charAt(0).toUpperCase() + key.slice(1)]);
    if (val === null) return null;
    parsed[key] = val;
  }
  return parsed;
}

/**
 * Detects time collisions or overlapping intervals among computed variable tasks.
 * @param {Array} computedItems
 * @returns {Set<string>}
 */
export function detectCollisions(computedItems) {
  const collidingIds = new Set();
  const valid = computedItems.filter((it) => typeof it.absMin === 'number');

  for (let i = 0; i < valid.length; i += 1) {
    for (let j = i + 1; j < valid.length; j += 1) {
      const a = valid[i];
      const b = valid[j];
      const aDur = a.computedDurationMin && a.computedDurationMin > 0 ? a.computedDurationMin : 1;
      const bDur = b.computedDurationMin && b.computedDurationMin > 0 ? b.computedDurationMin : 1;
      const aEnd = a.absMin + aDur;
      const bEnd = b.absMin + bDur;

      if (a.absMin === b.absMin || (a.absMin < bEnd && b.absMin < aEnd)) {
        collidingIds.add(a.id);
        collidingIds.add(b.id);
      }
    }
  }
  return collidingIds;
}

/**
 * Computes schedule for all variable tasks, including flexible sleep & warnings.
 * @param {Array} variableTasks
 * @param {Object} sleepConfig
 * @param {Function|Object} calendarLookup
 * @param {string} todayStr
 * @returns {{ items: Array, byId: Object, sleepSummary: Object, collisions: Set<string> }}
 */
export function computeVariableTaskSchedule(variableTasks, sleepConfig, calendarLookup, todayStr) {
  const cfg = { ...DEFAULT_SLEEP_CONFIG, ...(sleepConfig || {}) };
  const todayPrayers = resolveDayPrayers(calendarLookup, todayStr);
  const tomorrowStr = addDaysToDateStr(todayStr, 1);
  const tomorrowPrayers = resolveDayPrayers(calendarLookup, tomorrowStr);

  const byId = new Map(variableTasks.map((t) => [t.id, t]));
  const computedMap = new Map();
  const visiting = new Set();

  function resolveTaskMinutes(taskId, baseDayOffset) {
    const cacheKey = `${taskId}@${baseDayOffset}`;
    if (computedMap.has(cacheKey)) return computedMap.get(cacheKey);
    if (visiting.has(cacheKey)) return { error: 'cycle' };

    const task = byId.get(taskId);
    if (!task) return { error: 'missing_anchor' };

    visiting.add(cacheKey);

    let result;
    if (task.isSleep || task.id === 'sleep') {
      result = resolveSleepTask(task, baseDayOffset);
    } else {
      const targetDay = baseDayOffset + (Number(task.dayOffset) || 0);
      const offsetMin = Number(task.offsetMin) || 0;

      if (PRAYER_KEYS.includes(task.anchor)) {
        const dayPrayers = targetDay === 0
          ? todayPrayers
          : resolveDayPrayers(calendarLookup, addDaysToDateStr(todayStr, targetDay));
        if (!dayPrayers) {
          result = { error: 'uncomputable' };
        } else {
          result = { absMin: targetDay * 1440 + dayPrayers[task.anchor] + offsetMin };
        }
      } else {
        const anchorRes = resolveTaskMinutes(task.anchor, targetDay);
        result = anchorRes.error
          ? { error: anchorRes.error }
          : { absMin: anchorRes.absMin + offsetMin };
      }
    }

    visiting.delete(cacheKey);
    computedMap.set(cacheKey, result);
    return result;
  }

  function resolveSleepTask(_task, baseDayOffset) {
    const day0Str = addDaysToDateStr(todayStr, baseDayOffset);
    const day1Str = addDaysToDateStr(todayStr, baseDayOffset + 1);
    const day0Prayers = baseDayOffset === 0 ? todayPrayers : resolveDayPrayers(calendarLookup, day0Str);
    const day1Prayers = baseDayOffset === 0 ? tomorrowPrayers : resolveDayPrayers(calendarLookup, day1Str);

    const wakeTask = byId.get('wake_up');
    let tomorrowWakeAbs = null;
    if (wakeTask) {
      const wakeRes = resolveTaskMinutes('wake_up', baseDayOffset + 1);
      if (!wakeRes.error) tomorrowWakeAbs = wakeRes.absMin;
    } else if (day1Prayers) {
      tomorrowWakeAbs = (baseDayOffset + 1) * 1440 + day1Prayers.fajr - 30;
    }

    if (tomorrowWakeAbs === null || !day0Prayers) {
      return { error: 'uncomputable' };
    }

    const todayIshaAbs = baseDayOffset * 1440 + day0Prayers.isha;
    let sleepStartAbs;
    let durationMin;

    if (cfg.mode === 'duration') {
      durationMin = Math.max(0, Number(cfg.durationMin) || 0);
      sleepStartAbs = tomorrowWakeAbs - durationMin;
    } else {
      const afterIshaMin = Number(cfg.afterIshaMin) || 0;
      sleepStartAbs = todayIshaAbs + afterIshaMin;
      durationMin = tomorrowWakeAbs - sleepStartAbs;
    }

    return {
      absMin: sleepStartAbs,
      wakeUpAbs: tomorrowWakeAbs,
      durationMin,
      freeTimeAfterIshaMin: sleepStartAbs - todayIshaAbs,
      todayIshaAbs,
    };
  }

  const items = [];
  const resultsById = {};
  let sleepSummary = {
    mode: cfg.mode,
    sleepStartHHmm: null,
    wakeUpHHmm: null,
    durationMin: null,
    freeTimeAfterIshaMin: null,
    warnings: [],
  };

  for (const task of variableTasks) {
    const res = resolveTaskMinutes(task.id, 0);
    const warnings = [];

    if (res.error) {
      warnings.push(res.error === 'cycle' ? 'تعارض دائري' : 'تعذر حساب الوقت');
      const item = {
        ...task,
        absMin: null,
        hhmm: null,
        period: 'after_isha',
        warnings,
        computedDurationMin: task.durationMin || null,
      };
      items.push(item);
      resultsById[task.id] = item;
      if (task.isSleep || task.id === 'sleep') {
        sleepSummary.warnings.push('uncomputable');
      }
      continue;
    }

    const hhmm = formatMinutesToHHmm(res.absMin);
    const period = assignPeriod(res.absMin, todayPrayers);
    let computedDurationMin = task.durationMin ? Number(task.durationMin) : null;

    if (task.isSleep || task.id === 'sleep') {
      computedDurationMin = res.durationMin;
      const sleepWarnings = [];
      if (res.absMin < res.todayIshaAbs) {
        sleepWarnings.push('sleep_before_isha');
        warnings.push('وقت النوم قبل العشاء');
      }
      if (res.durationMin < 240) {
        sleepWarnings.push('short_sleep');
        warnings.push('مدة النوم أقل من 4 ساعات');
      }
      if (res.durationMin > 600) {
        sleepWarnings.push('long_sleep');
        warnings.push('مدة النوم أكثر من 10 ساعات');
      }

      sleepSummary = {
        mode: cfg.mode,
        sleepStartHHmm: hhmm,
        wakeUpHHmm: formatMinutesToHHmm(res.wakeUpAbs),
        durationMin: res.durationMin,
        freeTimeAfterIshaMin: res.freeTimeAfterIshaMin,
        warnings: sleepWarnings,
      };
    }

    const item = {
      ...task,
      absMin: res.absMin,
      hhmm,
      period,
      warnings,
      computedDurationMin,
    };
    items.push(item);
    resultsById[task.id] = item;
  }

  const collisions = detectCollisions(items);
  for (const item of items) {
    if (collisions.has(item.id)) {
      item.warnings.push('تداخل في الوقت');
    }
  }

  return { items, byId: resultsById, sleepSummary, collisions };
}
