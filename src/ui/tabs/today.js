/* ==========================================================================
   UI Tab: Today Unified Timeline (Single chronological timeline, no "+" cards, no drag)
   ========================================================================== */

import { formatDurationArabic, formatTime12 } from '../../domain/time.js';
import { PRAYER_KEYS, PRAYER_LABELS, PERIOD_LABELS } from '../../domain/periods.js';
import { computeVariableTaskSchedule } from '../../domain/scheduling.js';
import { buildTimeline } from '../../domain/timeline.js';
import { lookupCachedDay } from '../../data/prayerApi.js';
import { createSvgIcon } from '../components/icons.js';
import { buildAlarmToggleBtn } from '../components/alarmToggle.js';

function copyTodayTimes(store, todayStr, todayPrayers, sched, onRender) {
  const lines = [`أوقات اليوم (${todayStr}):`];
  if (todayPrayers) {
    PRAYER_KEYS.forEach((k) =>
      lines.push(`- ${PRAYER_LABELS[k]}: ${formatTime12(todayPrayers[k])}`)
    );
  }
  sched.items.forEach((it) => {
    lines.push(`- ${it.title}: ${it.hhmm ? formatTime12(it.hhmm) : '--:--'}`);
  });
  const text = lines.join('\n');
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  } catch {
    // Ignore clipboard errors
  }
  store.copyFeedback = true;
  onRender();
  globalThis.setTimeout(() => {
    store.copyFeedback = false;
    onRender();
  }, 1800);
}

/**
 * Renders the Today unified timeline tab.
 * @param {Object} ctx
 */
export function renderTodayTab({ store, dom, alarmRunner, onRender }) {
  const todayStr = store.getTodayStr();
  const lookup = (d) => lookupCachedDay(store.calendarCache, d);
  const todayPrayers = lookup(todayStr);
  const sched = computeVariableTaskSchedule(
    store.variableTasks,
    store.sleepConfig,
    lookup,
    todayStr
  );

  // Toolbar
  dom.todayToolbar.textContent = '';
  const locBadge = document.createElement('span');
  locBadge.className = 'today-date';
  locBadge.textContent =
    store.location.type === 'coords'
      ? `الموقع: إحداثيات (${store.location.timezone || ''})`
      : `الموقع: ${store.location.city}، ${store.location.country}`;

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn btn-secondary btn-sm';
  copyBtn.textContent = store.copyFeedback ? 'تم النسخ ✓' : 'نسخ أوقات اليوم';
  copyBtn.addEventListener('click', () =>
    copyTodayTimes(store, todayStr, todayPrayers, sched, onRender)
  );
  dom.todayToolbar.append(locBadge, copyBtn);

  // API Banner
  if (store.apiError) {
    dom.todayApiBanner.hidden = false;
    dom.todayApiBanner.textContent = store.apiError;
  } else {
    dom.todayApiBanner.hidden = true;
  }

  // Sleep Summary Card
  dom.sleepSummaryCard.textContent = '';
  const ss = sched.sleepSummary;
  dom.sleepSummaryCard.hidden = false;
  const summaryTitle = document.createElement('h2');
  summaryTitle.className = 'panel-title';
  summaryTitle.textContent =
    ss.mode === 'after_isha' ? 'ملخص النوم (بعد العشاء)' : 'ملخص النوم (مدة ثابتة)';

  const grid = document.createElement('div');
  grid.className = 'summary-grid';

  const stats = [
    ['بداية النوم', ss.sleepStartHHmm ? formatTime12(ss.sleepStartHHmm) : '—'],
    ['الاستيقاظ (غداً)', ss.wakeUpHHmm ? formatTime12(ss.wakeUpHHmm) : '—'],
    ['مدة النوم المحسوبة', ss.durationMin !== null ? formatDurationArabic(ss.durationMin) : '—'],
    [
      'وقت الفراغ بعد العشاء',
      ss.freeTimeAfterIshaMin !== null
        ? ss.freeTimeAfterIshaMin >= 0
          ? formatDurationArabic(ss.freeTimeAfterIshaMin)
          : `قبل العشاء بـ ${formatDurationArabic(-ss.freeTimeAfterIshaMin)}`
        : '—',
    ],
  ];
  stats.forEach(([label, val]) => {
    const box = document.createElement('div');
    box.className = 'summary-stat';
    const l = document.createElement('span');
    l.className = 'summary-stat-label';
    l.textContent = label;
    const v = document.createElement('span');
    v.className = 'summary-stat-value';
    v.textContent = val;
    box.append(l, v);
    grid.appendChild(box);
  });

  dom.sleepSummaryCard.append(summaryTitle, grid);

  if (ss.warnings.length > 0) {
    const warnRow = document.createElement('div');
    warnRow.className = 'badge-row';
    const warnLabels = {
      sleep_before_isha: 'تحذير: وقت النوم قبل العشاء',
      short_sleep: 'تحذير: مدة النوم أقل من 4 ساعات',
      long_sleep: 'تحذير: مدة النوم أكثر من 10 ساعات',
      uncomputable: 'تعذر حساب أوقات النوم',
    };
    ss.warnings.forEach((w) => {
      const badge = document.createElement('span');
      badge.className = 'warning-badge';
      badge.textContent = warnLabels[w] || w;
      warnRow.appendChild(badge);
    });
    dom.sleepSummaryCard.appendChild(warnRow);
  }

  // Single Unified Timeline
  dom.todayTimeline.textContent = '';
  const timelineItems = buildTimeline(todayPrayers, sched.items, store.tasks);

  const ul = document.createElement('ul');
  ul.className = 'task-list';
  ul.setAttribute('role', 'list');

  for (const entry of timelineItems) {
    if (entry.kind === 'prayer') {
      const pKey = entry.id;
      const pDone = Boolean(store.prayerDone[pKey]);
      const pCard = document.createElement('li');
      pCard.className = `task-card is-static prayer-card${pDone ? ' is-done' : ''}`;

      const row = document.createElement('div');
      row.className = 'task-card-row';

      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'done-toggle';
      doneBtn.setAttribute('role', 'checkbox');
      doneBtn.setAttribute('aria-checked', String(pDone));
      doneBtn.setAttribute('aria-label', entry.title);
      doneBtn.appendChild(createSvgIcon(['M20 6L9 17l-5-5'], '0 0 24 24', 15));
      doneBtn.addEventListener('click', () => {
        store.prayerDone[pKey] = !pDone;
        store.save();
        onRender();
      });

      const title = document.createElement('span');
      title.className = 'task-title';
      title.textContent = entry.title;

      const timePill = document.createElement('span');
      timePill.className = 'time-pill';
      timePill.textContent = entry.time12;

      row.append(
        doneBtn,
        title,
        timePill,
        buildAlarmToggleBtn(store, alarmRunner, `prayer:${pKey}`, PRAYER_LABELS[pKey], onRender)
      );
      pCard.appendChild(row);
      ul.appendChild(pCard);
    } else if (entry.kind === 'variable') {
      const vt = entry.task;
      const vCard = document.createElement('li');
      vCard.className = `task-card is-static variable-card${vt.done ? ' is-done' : ''}`;

      const row = document.createElement('div');
      row.className = 'task-card-row';

      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'done-toggle';
      doneBtn.setAttribute('role', 'checkbox');
      doneBtn.setAttribute('aria-checked', String(Boolean(vt.done)));
      doneBtn.setAttribute('aria-label', vt.title);
      doneBtn.appendChild(createSvgIcon(['M20 6L9 17l-5-5'], '0 0 24 24', 15));
      doneBtn.addEventListener('click', () => {
        const target = store.variableTasks.find((x) => x.id === vt.id);
        if (target) {
          target.done = !target.done;
          store.save();
          onRender();
        }
      });

      const title = document.createElement('span');
      title.className = 'task-title';
      title.textContent =
        (vt.isSleep || vt.id === 'sleep') && vt.computedDurationMin !== null
          ? `${vt.title} (${formatDurationArabic(vt.computedDurationMin)})`
          : vt.title;

      const timePill = document.createElement('span');
      timePill.className = 'time-pill';
      timePill.appendChild(
        createSvgIcon(['M12 6v6l4 2', 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z'], '0 0 24 24', 13)
      );
      const tText = document.createElement('span');
      tText.textContent = entry.time12;
      timePill.appendChild(tText);

      row.append(
        doneBtn,
        title,
        timePill,
        buildAlarmToggleBtn(store, alarmRunner, `var:${vt.id}`, vt.title, onRender)
      );
      vCard.appendChild(row);

      if (vt.warnings.length > 0) {
        const warnRow = document.createElement('div');
        warnRow.className = 'badge-row';
        vt.warnings.forEach((w) => {
          const b = document.createElement('span');
          b.className = 'warning-badge';
          b.textContent = w;
          warnRow.appendChild(b);
        });
        vCard.appendChild(warnRow);
      }

      ul.appendChild(vCard);
    } else if (entry.kind === 'task') {
      const task = entry.task;
      const tCard = document.createElement('li');
      tCard.className = `task-card is-static${task.done ? ' is-done' : ''}`;
      tCard.dataset.id = task.id;

      const row = document.createElement('div');
      row.className = 'task-card-row';

      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'done-toggle';
      doneBtn.setAttribute('role', 'checkbox');
      doneBtn.setAttribute('aria-checked', String(Boolean(task.done)));
      doneBtn.setAttribute('aria-label', task.title);
      doneBtn.appendChild(createSvgIcon(['M20 6L9 17l-5-5'], '0 0 24 24', 15));
      doneBtn.addEventListener('click', () => {
        task.done = !task.done;
        store.save();
        onRender();
      });

      const title = document.createElement('span');
      title.className = 'task-title';
      title.textContent = task.title;

      const tagChip = document.createElement('span');
      tagChip.className = 'tag-chip';
      tagChip.textContent = PERIOD_LABELS[entry.tag] || '';

      row.append(doneBtn, title, tagChip);
      tCard.appendChild(row);
      ul.appendChild(tCard);
    }
  }

  dom.todayTimeline.appendChild(ul);
}
