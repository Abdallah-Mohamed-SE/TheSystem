import assert from 'node:assert';
import { formatMinutesToHHmm, formatTime12, addDaysToDateStr } from '../src/domain/time.js';
import { assignPeriod } from '../src/domain/periods.js';
import {
  wouldCreateCycle,
  computeVariableTaskSchedule,
} from '../src/domain/scheduling.js';
import { buildTimeline } from '../src/domain/timeline.js';
import { findDueAlarms } from '../src/domain/alarms.js';
import { migrateSavedState } from '../src/domain/migration.js';
import { parseAladhanCalendarResponse } from '../src/data/prayerApi.js';

const mockNov = parseAladhanCalendarResponse({
  data: [
    {
      date: { gregorian: { date: '30-11-2026' } },
      meta: { timezone: 'Africa/Cairo' },
      timings: {
        Fajr: '05:00 (EET)',
        Dhuhr: '11:45 (EET)',
        Asr: '14:35 (EET)',
        Maghrib: '16:55 (EET)',
        Isha: '18:15 (EET)',
      },
    },
  ],
});

const mockDec = parseAladhanCalendarResponse({
  data: [
    {
      date: { gregorian: { date: '01-12-2026' } },
      meta: { timezone: 'Africa/Cairo' },
      timings: {
        Fajr: '05:02 (EET)',
        Dhuhr: '11:46 (EET)',
        Asr: '14:35 (EET)',
        Maghrib: '16:55 (EET)',
        Isha: '18:16 (EET)',
      },
    },
  ],
});

const calendar = { ...mockNov.days, ...mockDec.days };
const lookup = (dateStr) => calendar[dateStr] || null;

// 1. Month-end rollover
assert.strictEqual(addDaysToDateStr('2026-11-30', 1), '2026-12-01', 'Month-end rollover');
assert.strictEqual(addDaysToDateStr('2024-02-28', 1), '2024-02-29', 'Leap year rollover');

// 2. Midnight wrap
assert.strictEqual(formatMinutesToHHmm(23 * 60 + 50 + 30), '00:20', 'Forward midnight wrap');
assert.strictEqual(formatMinutesToHHmm(10 - 30), '23:40', 'Backward midnight wrap');

// 3. 12-hour formatTime12 unit tests
assert.strictEqual(formatTime12('00:00'), '12:00 AM');
assert.strictEqual(formatTime12('00:30'), '12:30 AM');
assert.strictEqual(formatTime12('12:00'), '12:00 PM');
assert.strictEqual(formatTime12('12:30'), '12:30 PM');
assert.strictEqual(formatTime12('13:05'), '1:05 PM');
assert.strictEqual(formatTime12('23:59'), '11:59 PM');
assert.strictEqual(formatTime12('04:30'), '4:30 AM');

// 4. Period assignment
const nov30 = { fajr: 300, dhuhr: 705, asr: 875, maghrib: 1015, isha: 1095 };
assert.strictEqual(assignPeriod(270, nov30), 'before_fajr');
assert.strictEqual(assignPeriod(300, nov30), 'after_fajr');
assert.strictEqual(assignPeriod(705, nov30), 'after_dhuhr');
assert.strictEqual(assignPeriod(875, nov30), 'after_asr');
assert.strictEqual(assignPeriod(1015, nov30), 'after_maghrib');
assert.strictEqual(assignPeriod(1095, nov30), 'after_isha');

// 5. Circular reference detection
const sampleVars = [
  { id: 'a', anchor: 'fajr' },
  { id: 'b', anchor: 'a' },
  { id: 'c', anchor: 'b' },
];
assert.strictEqual(wouldCreateCycle(sampleVars, 'a', 'c'), true);
assert.strictEqual(wouldCreateCycle(sampleVars, 'a', 'a'), true);
assert.strictEqual(wouldCreateCycle(sampleVars, 'c', 'dhuhr'), false);

// 6. Chained tasks, tomorrow anchoring, & Sleep modes
const varTasks = [
  { id: 'wake_up', title: 'الاستيقاظ', anchor: 'fajr', dayOffset: 0, offsetMin: -30, done: false },
  { id: 'sleep', title: 'النوم', anchor: 'wake_up', dayOffset: 1, offsetMin: 0, isSleep: true, done: false },
  { id: 'adhkar', title: 'أذكار', anchor: 'wake_up', dayOffset: 0, offsetMin: 15, done: false },
];

const schedAfterIsha = computeVariableTaskSchedule(
  varTasks,
  { mode: 'after_isha', afterIshaMin: 30, durationMin: 480 },
  lookup,
  '2026-11-30'
);
assert.strictEqual(schedAfterIsha.byId.wake_up.hhmm, '04:30');
assert.strictEqual(schedAfterIsha.byId.adhkar.hhmm, '04:45');
assert.strictEqual(schedAfterIsha.sleepSummary.sleepStartHHmm, '18:45');
assert.strictEqual(schedAfterIsha.sleepSummary.wakeUpHHmm, '04:32');
assert.strictEqual(schedAfterIsha.sleepSummary.durationMin, 587);
assert.strictEqual(schedAfterIsha.sleepSummary.freeTimeAfterIshaMin, 30);
assert.deepStrictEqual(schedAfterIsha.sleepSummary.warnings, []);

const schedShortDur = computeVariableTaskSchedule(
  varTasks,
  { mode: 'duration', afterIshaMin: 30, durationMin: 180 },
  lookup,
  '2026-11-30'
);
assert.strictEqual(schedShortDur.sleepSummary.sleepStartHHmm, '01:32');
assert.ok(schedShortDur.sleepSummary.warnings.includes('short_sleep'));

const schedLongBeforeIsha = computeVariableTaskSchedule(
  varTasks,
  { mode: 'duration', afterIshaMin: 30, durationMin: 660 },
  lookup,
  '2026-11-30'
);
assert.ok(schedLongBeforeIsha.sleepSummary.warnings.includes('sleep_before_isha'));
assert.ok(schedLongBeforeIsha.sleepSummary.warnings.includes('long_sleep'));

// 7. Collision detection
const colliding = [
  { id: 'x', title: 'X', anchor: 'fajr', dayOffset: 0, offsetMin: 10, durationMin: 30, done: false },
  { id: 'y', title: 'Y', anchor: 'fajr', dayOffset: 0, offsetMin: 20, durationMin: 15, done: false },
];
const schedCol = computeVariableTaskSchedule(colliding, { mode: 'after_isha', afterIshaMin: 30 }, lookup, '2026-11-30');
assert.ok(schedCol.collisions.has('x') && schedCol.collisions.has('y'));

// 8. Alarm due-time detection
const targets = [{ id: 'prayer:fajr', title: 'صلاة الفجر', time: '05:00', targetMs: 1000000 }];
const enabled = { 'prayer:fajr': true };
const fired = new Set();
assert.strictEqual(findDueAlarms(targets, enabled, fired, 999999, '2026-11-30').length, 0);
const due1 = findDueAlarms(targets, enabled, fired, 1045000, '2026-11-30');
assert.strictEqual(due1.length, 1);
fired.add(due1[0].fireKey);
assert.strictEqual(findDueAlarms(targets, enabled, fired, 1046000, '2026-11-30').length, 0);
assert.strictEqual(findDueAlarms(targets, enabled, new Set(), 1061000, '2026-11-30').length, 0);

// 9. Migration
const migrated = migrateSavedState(
  [{ id: 't1', title: 'قديم', done: true }],
  [{ id: 'sleep', title: 'النوم', durationMin: 480, isSleep: true }],
  null
);
assert.strictEqual(migrated.tasks[0].period, 'none');
assert.strictEqual(migrated.sleepConfig.mode, 'duration');
assert.strictEqual(migrated.sleepConfig.durationMin, 480);

// 10. buildTimeline unit tests
const tlPrayers = { fajr: '04:00', dhuhr: '12:00', asr: '15:00', maghrib: '18:00', isha: '19:30' };
const tlVars = [
  { id: 'wake', title: 'Wake up', absMin: 210, hhmm: '03:30' }, // 3:30 AM
  { id: 'v_before2', title: 'Suhoor', absMin: 225, hhmm: '03:45' }, // 3:45 AM
  { id: 'v_at_fajr', title: 'At Fajr', absMin: 240, hhmm: '04:00' }, // exact Fajr time
  { id: 'exercise', title: 'Exercise', absMin: 285, hhmm: '04:45' }, // 4:45 AM
];
const tlTasks = [
  { id: 'n1', title: 'Untagged', period: 'none' },
  { id: 'n2', title: 'Before1', period: 'before_fajr' },
  { id: 'n3', title: 'After1', period: 'after_fajr' },
  { id: 'n4', title: 'Before2', period: 'before_fajr' },
  { id: 'n5', title: 'After2', period: 'after_fajr' },
];

const tl = buildTimeline(tlPrayers, tlVars, tlTasks);
const labels = tl.map((e) => (e.kind === 'task' ? e.task.title : e.kind === 'prayer' ? e.id : e.id));
assert.deepStrictEqual(
  labels,
  [
    'wake',
    'v_before2',
    'Before1',
    'Before2',
    'fajr',
    'After1',
    'After2',
    'v_at_fajr',
    'exercise',
    'dhuhr',
    'asr',
    'maghrib',
    'isha',
  ],
  'buildTimeline orders timed items, keeps before_fajr right before Fajr, after_fajr right after Fajr, preserves Daily order, skips empty tags, and excludes untagged'
);
assert.ok(!labels.includes('Untagged'), 'Untagged task must be excluded from Today timeline');

console.log('PURE_TESTS_PASSED');
