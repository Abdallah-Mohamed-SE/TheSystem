/* ==========================================================================
   Domain: Prayers, Periods & Period Assignment (Pure)
   ========================================================================== */

export const PRAYER_KEYS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const PRAYER_LABELS = {
  fajr: 'الفجر',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

export const PERIOD_KEYS = [
  'before_fajr',
  'after_fajr',
  'after_dhuhr',
  'after_asr',
  'after_maghrib',
  'after_isha',
];

export const PERIOD_LABELS = {
  none: 'المهام اليومية (بدون فترة)',
  before_fajr: 'قبل الفجر',
  after_fajr: 'بعد الفجر',
  after_dhuhr: 'بعد الظهر',
  after_asr: 'بعد العصر',
  after_maghrib: 'بعد المغرب',
  after_isha: 'بعد العشاء',
};

export const PRAYER_FOR_PERIOD = {
  after_fajr: 'fajr',
  after_dhuhr: 'dhuhr',
  after_asr: 'asr',
  after_maghrib: 'maghrib',
  after_isha: 'isha',
};

/**
 * Assigns a time-of-day (0..1439) to one of the 6 timeline periods.
 * @param {number} minutesOfDay
 * @param {{fajr: number, dhuhr: number, asr: number, maghrib: number, isha: number} | null} prayers
 * @returns {string}
 */
export function assignPeriod(minutesOfDay, prayers) {
  if (!prayers) return 'after_isha';
  const m = ((Math.round(minutesOfDay) % 1440) + 1440) % 1440;
  if (m < prayers.fajr) return 'before_fajr';
  if (m < prayers.dhuhr) return 'after_fajr';
  if (m < prayers.asr) return 'after_dhuhr';
  if (m < prayers.maghrib) return 'after_asr';
  if (m < prayers.isha) return 'after_maghrib';
  return 'after_isha';
}
