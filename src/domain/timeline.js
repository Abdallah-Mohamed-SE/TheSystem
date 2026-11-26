/* ==========================================================================
   Domain: Unified Today Timeline Builder (Pure)
   ========================================================================== */

import { parseTimeToMinutes, formatTime12 } from './time.js';
import { PRAYER_KEYS, PRAYER_LABELS, PERIOD_KEYS } from './periods.js';

/**
 * Builds a single ordered timeline of prayers, variable tasks, and tagged normal tasks.
 *
 * Placement rules:
 * - Timed items (5 prayers + variable tasks) are sorted by computed time (`absMin`).
 * - Normal tasks with tag `before_fajr` form one block immediately BEFORE `fajr`.
 * - Normal tasks with tag `after_<prayer>` form one block immediately AFTER `<prayer>`.
 * - Tasks with `period === 'none'` (untagged) are excluded.
 * - Normal tasks preserve their relative order from `taggedTasks`.
 *
 * @param {{fajr: string|number, dhuhr: string|number, asr: string|number, maghrib: string|number, isha: string|number}|null} prayers
 * @param {Array} variableTasks - Computed variable task items (with `absMin`, `hhmm`, etc.)
 * @param {Array} taggedTasks - Normal tasks array in Daily Tasks order
 * @returns {Array<Object>}
 */
export function buildTimeline(prayers, variableTasks, taggedTasks) {
  const timedItems = [];

  if (prayers) {
    for (const pKey of PRAYER_KEYS) {
      const raw = prayers[pKey];
      const mins = typeof raw === 'number' ? raw : parseTimeToMinutes(raw);
      if (mins !== null) {
        timedItems.push({
          kind: 'prayer',
          id: pKey,
          title: `صلاة ${PRAYER_LABELS[pKey]}`,
          absMin: mins,
          time12: formatTime12(mins),
        });
      }
    }
  }

  for (const vt of variableTasks || []) {
    const mins = typeof vt.absMin === 'number' ? vt.absMin : null;
    timedItems.push({
      kind: 'variable',
      id: vt.id,
      task: vt,
      absMin: mins,
      time12: vt.hhmm ? formatTime12(vt.hhmm) : '--:--',
    });
  }

  // Sort timed items chronologically; uncomputable items go at the end.
  // On exact time tie, prayers stay in stable relative order.
  timedItems.sort((a, b) => {
    if (a.absMin === null && b.absMin === null) return 0;
    if (a.absMin === null) return 1;
    if (b.absMin === null) return -1;
    if (a.absMin !== b.absMin) return a.absMin - b.absMin;
    if (a.kind === 'prayer' && b.kind !== 'prayer') return -1;
    if (a.kind !== 'prayer' && b.kind === 'prayer') return 1;
    return 0;
  });

  // Group tagged normal tasks by valid period tag, preserving Daily Tasks order
  const grouped = new Map();
  for (const pk of PERIOD_KEYS) {
    grouped.set(pk, []);
  }
  for (const task of taggedTasks || []) {
    if (task && PERIOD_KEYS.includes(task.period)) {
      grouped.get(task.period).push(task);
    }
  }

  const timeline = [];
  const emittedTags = new Set();

  for (const item of timedItems) {
    if (item.kind === 'prayer' && item.id === 'fajr') {
      const beforeFajr = grouped.get('before_fajr');
      if (beforeFajr.length > 0) {
        beforeFajr.forEach((t) => timeline.push({ kind: 'task', task: t, tag: 'before_fajr' }));
      }
      emittedTags.add('before_fajr');
    }

    timeline.push(item);

    if (item.kind === 'prayer') {
      const afterTag = `after_${item.id}`;
      if (grouped.has(afterTag)) {
        const afterList = grouped.get(afterTag);
        if (afterList.length > 0) {
          afterList.forEach((t) => timeline.push({ kind: 'task', task: t, tag: afterTag }));
        }
        emittedTags.add(afterTag);
      }
    }
  }

  // If prayer data was missing (offline with no cache), still append tagged tasks at the end
  for (const pk of PERIOD_KEYS) {
    if (!emittedTags.has(pk)) {
      for (const t of grouped.get(pk)) {
        timeline.push({ kind: 'task', task: t, tag: pk });
      }
    }
  }

  return timeline;
}
