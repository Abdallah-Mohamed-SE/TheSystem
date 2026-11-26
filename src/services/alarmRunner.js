/* ==========================================================================
   Service: Alarm Runner (1s Scheduler, Test Countdown, Custom & Snooze)
   ========================================================================== */

import { formatMinutesToHHmm, formatTime12, buildLocalTargetMs } from '../domain/time.js';
import { findDueAlarms, buildAlarmList } from '../domain/alarms.js';
import { lookupCachedDay } from '../data/prayerApi.js';
import {
  unlockAudio,
  startRingingLoop,
  stopRingingLoop,
  requestNotificationPermissionSafe,
  showBrowserNotification,
  syncWakeLock,
} from './media.js';

/**
 * Creates an alarm runner bound to a store and UI overlay callbacks.
 * @param {Object} store
 * @param {{ onRing: Function, onStop: Function, onTickUi: Function }} callbacks
 */
export function createAlarmRunner(store, callbacks) {
  let activeRingingAlarm = null;
  let testCountdown = null;
  let customTestAlarm = null;
  let snoozedAlarms = [];
  const firedAlarmKeys = new Set();

  function hasAnyArmed() {
    return (
      Object.values(store.alarmEnabled).some(Boolean) ||
      testCountdown !== null ||
      customTestAlarm !== null ||
      snoozedAlarms.length > 0
    );
  }

  function getAlarmList(dateInput) {
    const dateStr =
      typeof dateInput === 'string' && dateInput ? dateInput : store.getTodayStr();
    return buildAlarmList(
      dateStr,
      store.variableTasks,
      store.sleepConfig,
      (d) => lookupCachedDay(store.calendarCache, d)
    );
  }

  function triggerOverlay(alarm) {
    activeRingingAlarm = alarm;
    startRingingLoop();
    const displayTime = formatTime12(alarm.time);
    showBrowserNotification(alarm.title, displayTime);
    callbacks.onRing({ ...alarm, displayTime });
  }

  function stopActiveAlarm() {
    stopRingingLoop();
    activeRingingAlarm = null;
    callbacks.onStop();
    syncWakeLock(hasAnyArmed());
  }

  function snoozeActiveAlarm() {
    if (!activeRingingAlarm) return;
    const snoozeTargetMs = Date.now() + 5 * 60 * 1000;
    const dt = new Date(snoozeTargetMs);
    const snoozeTime = formatMinutesToHHmm(dt.getHours() * 60 + dt.getMinutes());
    snoozedAlarms.push({
      id: `snooze:${activeRingingAlarm.id}:${snoozeTargetMs}`,
      title: `غفوة: ${activeRingingAlarm.title}`,
      time: snoozeTime,
      targetMs: snoozeTargetMs,
    });
    stopActiveAlarm();
  }

  function startTenSecondTest() {
    unlockAudio();
    requestNotificationPermissionSafe();
    testCountdown = { targetMs: Date.now() + 10 * 1000 };
    syncWakeLock(hasAnyArmed());
    callbacks.onTickUi();
  }

  function cancelTenSecondTest() {
    testCountdown = null;
    syncWakeLock(hasAnyArmed());
    callbacks.onTickUi();
  }

  function setCustomTestAlarm(hhmm) {
    if (!hhmm) return;
    unlockAudio();
    requestNotificationPermissionSafe();
    const todayStr = store.getTodayStr();
    let targetMs = buildLocalTargetMs(todayStr, hhmm);
    if (targetMs !== null && targetMs <= Date.now()) {
      targetMs += 24 * 60 * 60 * 1000;
    }
    if (targetMs !== null) {
      customTestAlarm = { time: hhmm, targetMs };
      syncWakeLock(hasAnyArmed());
      callbacks.onTickUi();
    }
  }

  function tick() {
    const nowMs = Date.now();
    const todayStr = store.getTodayStr();

    if (testCountdown) {
      if (nowMs >= testCountdown.targetMs) {
        const dt = new Date(nowMs);
        const firedTime = formatMinutesToHHmm(dt.getHours() * 60 + dt.getMinutes());
        testCountdown = null;
        triggerOverlay({ id: 'test_10s', title: 'منبّه تجريبي', time: firedTime });
        callbacks.onTickUi();
      } else {
        const cdEl = document.getElementById('test-alarm-countdown');
        if (cdEl) {
          const secs = Math.max(0, Math.ceil((testCountdown.targetMs - nowMs) / 1000));
          cdEl.textContent = `سيرن خلال ${secs} ثانية...`;
        }
      }
    }

    if (customTestAlarm && nowMs >= customTestAlarm.targetMs && nowMs - customTestAlarm.targetMs <= 60 * 1000) {
      const fired = customTestAlarm;
      customTestAlarm = null;
      triggerOverlay({ id: 'test_custom', title: 'منبّه تجريبي مخصص', time: fired.time });
      callbacks.onTickUi();
    }

    const remainingSnooze = [];
    for (const sn of snoozedAlarms) {
      if (nowMs >= sn.targetMs && nowMs - sn.targetMs <= 60 * 1000) {
        triggerOverlay(sn);
      } else if (nowMs < sn.targetMs) {
        remainingSnooze.push(sn);
      }
    }
    snoozedAlarms = remainingSnooze;

    const items = getAlarmList(todayStr);
    const targets = items.map((it) => ({
      ...it,
      targetMs: buildLocalTargetMs(todayStr, it.time),
    }));
    const due = findDueAlarms(targets, store.alarmEnabled, firedAlarmKeys, nowMs, todayStr);
    for (const d of due) {
      firedAlarmKeys.add(d.fireKey);
      triggerOverlay(d);
    }
  }

  return {
    firedAlarmKeys,
    getAlarmList,
    getTestCountdown: () => testCountdown,
    getCustomTestAlarm: () => customTestAlarm,
    startTenSecondTest,
    cancelTenSecondTest,
    setCustomTestAlarm,
    stopActiveAlarm,
    snoozeActiveAlarm,
    tick,
    syncWakeLock: () => syncWakeLock(hasAnyArmed()),
  };
}
