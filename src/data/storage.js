/* ==========================================================================
   Data: localStorage Wrapper (try/catch)
   ========================================================================== */

export const STORAGE_KEYS = {
  TASKS: 'daily_tasks_template_tasks_v1',
  LAST_RESET: 'daily_tasks_template_last_reset_v1',
  VARIABLE_TASKS: 'daily_tasks_variable_tasks_v1',
  SLEEP_CONFIG: 'daily_tasks_sleep_config_v1',
  PRAYER_DONE: 'daily_tasks_prayer_done_v1',
  LOCATION: 'daily_tasks_location_v1',
  CALENDAR_CACHE: 'daily_tasks_aladhan_cache_v1',
  ALARM_ENABLED: 'daily_tasks_alarm_enabled_v1',
  ACTIVE_TAB: 'daily_tasks_active_tab_v1',
};

/**
 * Reads a raw string from localStorage safely.
 * @param {string} key
 * @returns {string | null}
 */
export function getStorageItem(key) {
  try {
    return globalThis.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Writes a raw string to localStorage safely.
 * @param {string} key
 * @param {string} value
 */
export function setStorageItem(key, value) {
  try {
    globalThis.localStorage.setItem(key, value);
  } catch {
    // Ignore quota / private-mode storage errors
  }
}

/**
 * Reads and parses JSON from localStorage safely.
 * @template T
 * @param {string} key
 * @param {T} [fallback=null]
 * @returns {T}
 */
export function getStorageJson(key, fallback = null) {
  const raw = getStorageItem(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/**
 * Serializes and writes JSON to localStorage safely.
 * @param {string} key
 * @param {*} value
 */
export function setStorageJson(key, value) {
  setStorageItem(key, JSON.stringify(value));
}
