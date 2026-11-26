/* ==========================================================================
   Data: Aladhan Prayer Times API & Month Cache
   ========================================================================== */

import { parseTimeToMinutes, formatMinutesToHHmm, addDaysToDateStr } from '../domain/time.js';

export const DEFAULT_LOCATION = {
  type: 'city',
  city: 'Giza',
  country: 'Egypt',
  method: 5,
  lat: null,
  lng: null,
  timezone: 'Africa/Cairo',
};

/**
 * Builds a cache key for a location + calculation method.
 * @param {Object} loc
 * @returns {string}
 */
export function getLocationKey(loc) {
  if (loc.type === 'coords' && typeof loc.lat === 'number' && typeof loc.lng === 'number') {
    return `coords:${loc.lat.toFixed(3)},${loc.lng.toFixed(3)}:m${loc.method || 5}`;
  }
  return `city:${(loc.city || 'Giza').toLowerCase()},${(loc.country || 'Egypt').toLowerCase()}:m${loc.method || 5}`;
}

/**
 * Parses an Aladhan calendar JSON response into `{ timezone, days }`.
 * @param {Object} json
 * @returns {{ timezone: string|null, days: Object }}
 */
export function parseAladhanCalendarResponse(json) {
  if (!json || !Array.isArray(json.data)) {
    throw new Error('Invalid Aladhan response');
  }
  const days = {};
  let timezone = null;

  for (const entry of json.data) {
    const greg = entry && entry.date && entry.date.gregorian && entry.date.gregorian.date;
    const timings = entry && entry.timings;
    if (!greg || !timings) continue;
    if (!timezone && entry.meta && entry.meta.timezone) {
      timezone = entry.meta.timezone;
    }
    const [dd, mm, yyyy] = greg.split('-');
    const isoDate = `${yyyy}-${mm}-${dd}`;
    days[isoDate] = {
      fajr: formatMinutesToHHmm(parseTimeToMinutes(timings.Fajr)),
      dhuhr: formatMinutesToHHmm(parseTimeToMinutes(timings.Dhuhr)),
      asr: formatMinutesToHHmm(parseTimeToMinutes(timings.Asr)),
      maghrib: formatMinutesToHHmm(parseTimeToMinutes(timings.Maghrib)),
      isha: formatMinutesToHHmm(parseTimeToMinutes(timings.Isha)),
    };
  }
  return { timezone, days };
}

/**
 * Fetches a month's prayer calendar from Aladhan API.
 * @param {number} year
 * @param {number} month
 * @param {Object} loc
 * @returns {Promise<{ timezone: string|null, days: Object }>}
 */
export async function fetchMonthTimings(year, month, loc) {
  const method = loc.method || 5;
  let url;
  if (loc.type === 'coords' && typeof loc.lat === 'number' && typeof loc.lng === 'number') {
    url = `https://api.aladhan.com/v1/calendar/${year}/${month}?latitude=${loc.lat}&longitude=${loc.lng}&method=${method}`;
  } else {
    const city = encodeURIComponent(loc.city || 'Giza');
    const country = encodeURIComponent(loc.country || 'Egypt');
    url = `https://api.aladhan.com/v1/calendarByCity/${year}/${month}?city=${city}&country=${country}&method=${method}`;
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return parseAladhanCalendarResponse(json);
}

/**
 * Looks up cached prayer times for a specific "YYYY-MM-DD" date.
 * @param {Object} calendarCache
 * @param {string} dateStr
 * @returns {Object | null}
 */
export function lookupCachedDay(calendarCache, dateStr) {
  const ym = dateStr.slice(0, 7);
  const monthEntry = calendarCache[ym];
  if (!monthEntry || !monthEntry.days) return null;
  return monthEntry.days[dateStr] || null;
}

/**
 * Ensures today's month (and next month if tomorrow crosses month boundary) are cached.
 * @param {Object} store - State store with calendarCache, location, apiError, save()
 * @param {string} todayStr
 */
export async function refreshPrayerCacheForStore(store, todayStr) {
  store.apiError = null;
  try {
    const tomorrowStr = addDaysToDateStr(todayStr, 1);
    const [y1, m1] = todayStr.split('-').map(Number);
    const [y2, m2] = tomorrowStr.split('-').map(Number);

    const ensure = async (year, month) => {
      const ym = `${year}-${String(month).padStart(2, '0')}`;
      const locKey = getLocationKey(store.location);
      const existing = store.calendarCache[ym];
      if (existing && existing.locationKey === locKey && existing.days) return existing;

      const parsed = await fetchMonthTimings(year, month, store.location);
      if (parsed.timezone) store.location.timezone = parsed.timezone;
      const entry = {
        locationKey: locKey,
        timezone: parsed.timezone || store.location.timezone,
        days: parsed.days,
      };
      store.calendarCache[ym] = entry;
      store.save();
      return entry;
    };

    await ensure(y1, m1);
    if (y2 !== y1 || m2 !== m1) {
      await ensure(y2, m2);
    }
  } catch {
    const hasTodayCache = Boolean(lookupCachedDay(store.calendarCache, todayStr));
    store.apiError = hasTodayCache
      ? 'تعذر الاتصال بالإنترنت — يتم عرض المواقيت المحفوظة.'
      : 'تعذر جلب مواقيت الصلاة ولا توجد بيانات محفوظة. تبويب المهام اليومية يعمل بشكل كامل.';
  }
}
