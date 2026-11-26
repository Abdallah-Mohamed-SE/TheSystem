/* ==========================================================================
   Domain: Pure Time & Date Helpers (No DOM, No Storage, No Fetch)
   ========================================================================== */

/**
 * Parses "HH:mm" or "HH:mm (EET)" into minutes since 00:00 (0..1439).
 * @param {string} timeStr
 * @returns {number | null}
 */
export function parseTimeToMinutes(timeStr) {
  if (typeof timeStr !== 'string') return null;
  const match = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

/**
 * Formats total minutes (can be negative or >= 1440) into "HH:mm" (24h).
 * @param {number} totalMinutes
 * @returns {string}
 */
export function formatMinutesToHHmm(totalMinutes) {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const mm = String(wrapped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Formats minutes since midnight or an "HH:mm" string into 12-hour format with AM/PM.
 * Examples: 00:00 -> "12:00 AM", 12:00 -> "12:00 PM", 13:05 -> "1:05 PM".
 * @param {number|string} minutesOrHHmm
 * @returns {string}
 */
export function formatTime12(minutesOrHHmm) {
  const mins = typeof minutesOrHHmm === 'number'
    ? minutesOrHHmm
    : parseTimeToMinutes(minutesOrHHmm);
  if (mins === null || !Number.isFinite(mins)) return '--:--';
  const wrapped = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const mm = String(wrapped % 60).padStart(2, '0');
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mm} ${period}`;
}

/**
 * Formats a duration in minutes as Arabic hours/minutes, e.g. "6 س 15 د".
 * @param {number} durationMin
 * @returns {string}
 */
export function formatDurationArabic(durationMin) {
  const abs = Math.max(0, Math.round(durationMin));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${m} د`;
  if (m === 0) return `${h} س`;
  return `${h} س ${m} د`;
}

/**
 * Adds `days` to a "YYYY-MM-DD" date string using UTC calendar math (rollover-safe).
 * @param {string} dateStr
 * @param {number} days
 * @returns {string}
 */
export function addDaysToDateStr(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Returns calendar date as "YYYY-MM-DD", optionally in a specific IANA timezone.
 * @param {Date} [date]
 * @param {string} [timeZone]
 * @returns {string}
 */
export function getDateStrInTimeZone(date = new Date(), timeZone) {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(date);
      const map = {};
      parts.forEach((p) => { map[p.type] = p.value; });
      if (map.year && map.month && map.day) {
        return `${map.year}-${map.month}-${map.day}`;
      }
    } catch {
      // Fallback to local timezone
    }
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Converts a "YYYY-MM-DD" and "HH:mm" into a local Date timestamp in ms.
 * @param {string} dateStr
 * @param {string} hhmm
 * @returns {number | null}
 */
export function buildLocalTargetMs(dateStr, hhmm) {
  const mins = parseTimeToMinutes(hhmm);
  if (mins === null) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const hh = Math.floor(mins / 60);
  const mm = mins % 60;
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
}
