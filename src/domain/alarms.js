/* ==========================================================================
   Domain: Pure Alarm List & Due-Time Detection
   ========================================================================== */

import { PRAYER_KEYS, PRAYER_LABELS } from './periods.js';
import { computeVariableTaskSchedule } from './scheduling.js';

/**
 * Pure alarm due-time detector.
 * Fires each enabled alarm once when nowMs >= targetMs and within 60s past target.
 *
 * @param {Array<{id: string, title: string, time: string, targetMs: number}>} alarmTargets
 * @param {Object|Set} enabledMap
 * @param {Set<string>} firedKeys
 * @param {number} nowMs
 * @param {string} dateStr
 * @returns {Array<{id: string, title: string, time: string, fireKey: string}>}
 */
export function findDueAlarms(alarmTargets, enabledMap, firedKeys, nowMs, dateStr) {
  const due = [];
  const isEnabled = (id) =>
    enabledMap instanceof Set ? enabledMap.has(id) : Boolean(enabledMap && enabledMap[id]);

  for (const target of alarmTargets) {
    if (!isEnabled(target.id)) continue;
    if (typeof target.targetMs !== 'number') continue;

    const fireKey = `${dateStr}:${target.id}:${target.time}`;
    if (firedKeys.has(fireKey)) continue;

    const diff = nowMs - target.targetMs;
    if (diff >= 0 && diff <= 60 * 1000) {
      due.push({ ...target, fireKey });
    }
  }
  return due;
}

/**
 * Pure builder for getAlarmList(date): returns [{ id, title, time }] for all prayers & variable tasks.
 * @param {string} dateStr
 * @param {Array} variableTasks
 * @param {Object} sleepConfig
 * @param {Function|Object} calendarLookup
 * @returns {Array<{id: string, title: string, time: string}>}
 */
export function buildAlarmList(dateStr, variableTasks, sleepConfig, calendarLookup) {
  const list = [];
  const dayPrayers = typeof calendarLookup === 'function'
    ? calendarLookup(dateStr)
    : calendarLookup && calendarLookup[dateStr];

  if (dayPrayers) {
    for (const pKey of PRAYER_KEYS) {
      if (dayPrayers[pKey]) {
        list.push({
          id: `prayer:${pKey}`,
          title: `صلاة ${PRAYER_LABELS[pKey]}`,
          time: dayPrayers[pKey],
        });
      }
    }
  }

  const sched = computeVariableTaskSchedule(
    variableTasks,
    sleepConfig,
    calendarLookup,
    dateStr
  );
  for (const item of sched.items) {
    if (item.hhmm) {
      list.push({ id: `var:${item.id}`, title: item.title, time: item.hhmm });
    }
  }

  return list;
}
