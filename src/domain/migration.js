/* ==========================================================================
   Domain: Safe Data Migration (Pure)
   ========================================================================== */

import { PERIOD_KEYS } from './periods.js';
import { DEFAULT_SLEEP_CONFIG } from './scheduling.js';

/**
 * Migrates old saved data safely without breaking existing Daily Tasks or old sleep tasks.
 * @param {Array|null} rawTasks
 * @param {Array|null} rawVarTasks
 * @param {Object|null} rawSleepCfg
 * @returns {{ tasks: Array|null, variableTasks: Array|null, sleepConfig: Object }}
 */
export function migrateSavedState(rawTasks, rawVarTasks, rawSleepCfg) {
  const tasks = Array.isArray(rawTasks)
    ? rawTasks
        .filter((t) => t && typeof t.title === 'string')
        .map((t, index) => ({
          id: typeof t.id === 'string' && t.id ? t.id : `task_${index}`,
          title: t.title,
          done: Boolean(t.done),
          period: PERIOD_KEYS.includes(t.period) ? t.period : 'none',
          order: index + 1,
        }))
    : null;

  let sleepConfig = rawSleepCfg ? { ...DEFAULT_SLEEP_CONFIG, ...rawSleepCfg } : null;
  const variableTasks = Array.isArray(rawVarTasks) ? rawVarTasks.map((vt) => ({ ...vt })) : null;

  if (variableTasks && !sleepConfig) {
    const oldSleep = variableTasks.find((t) => t.id === 'sleep' || t.isSleep);
    if (oldSleep && typeof oldSleep.durationMin === 'number' && !oldSleep.sleepMode) {
      sleepConfig = {
        mode: 'duration',
        afterIshaMin: 30,
        durationMin: oldSleep.durationMin,
      };
    } else {
      sleepConfig = { ...DEFAULT_SLEEP_CONFIG };
    }
  }

  return {
    tasks,
    variableTasks,
    sleepConfig: sleepConfig || { ...DEFAULT_SLEEP_CONFIG },
  };
}
