/* ==========================================================================
   Service: Daily Reset
   ========================================================================== */

/**
 * Checks whether the calendar date has changed since `lastResetDate`.
 * If so, resets `done` flags for normal tasks, variable tasks, and prayers.
 *
 * @param {Object} store
 * @param {string} todayStr
 * @param {Set<string>} [firedAlarmKeys]
 * @returns {boolean} True if a reset occurred.
 */
export function checkAndApplyDailyReset(store, todayStr, firedAlarmKeys) {
  if (store.lastResetDate !== todayStr) {
    store.tasks = store.tasks.map((t) => ({ ...t, done: false }));
    store.variableTasks = store.variableTasks.map((vt) => ({ ...vt, done: false }));
    store.prayerDone = {};
    store.lastResetDate = todayStr;
    if (firedAlarmKeys) firedAlarmKeys.clear();
    store.save();
    return true;
  }
  return false;
}
