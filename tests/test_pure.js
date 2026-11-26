import assert from 'node:assert';
import { formatMinutesToHHmm, addDaysToDateStr } from '../src/domain/time.js';
import { assignPeriod } from '../src/domain/periods.js';
import {
  wouldCreateCycle,
  computeVariableTaskSchedule,
} from '../src/domain/scheduling.js';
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

// 3. Period assignment
const nov30 = { fajr: 300, dhuhr: 705, asr: 875, maghrib: 1015, isha: 1095 };
assert.strictEqual(assignPeriod(270, nov30), 'before_fajr');
assert.strictEqual(assignPeriod(300, nov30), 'after_fajr');
assert.strictEqual(assignPeriod(705, nov30), 'after_dhuhr');
assert.strictEqual(assignPeriod(875, nov30), 'after_asr');
assert.strictEqual(assignPeriod(1015, nov30), 'after_maghrib');
assert.strictEqual(assignPeriod(1095, nov30), 'after_isha');

// 4. Circular reference detection
const sampleVars = [
  { id: 'a', anchor: 'fajr' },
  { id: 'b', anchor: 'a' },
  { id: 'c', anchor: 'b' },
];
assert.strictEqual(wouldCreateCycle(sampleVars, 'a', 'c'), true, 'Cycle a -> c -> b -> a detected');
assert.strictEqual(wouldCreateCycle(sampleVars, 'a', 'a'), true, 'Self-cycle detected');
assert.strictEqual(wouldCreateCycle(sampleVars, 'c', 'dhuhr'), false, 'Valid prayer anchor allowed');

// 5. Chained tasks, tomorrow anchoring, & Sleep mode "after_isha"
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

// 6. Sleep mode "duration" (3h -> short_sleep warning)
const schedShortDur = computeVariableTaskSchedule(
  varTasks,
  { mode: 'duration', afterIshaMin: 30, durationMin: 180 },
  lookup,
  '2026-11-30'
);
assert.strictEqual(schedShortDur.sleepSummary.sleepStartHHmm, '01:32');
assert.strictEqual(schedShortDur.sleepSummary.durationMin, 180);
assert.ok(schedShortDur.sleepSummary.warnings.includes('short_sleep'));

// 7. Sleep before Isha + long sleep (>10h) warnings
const schedLongBeforeIsha = computeVariableTaskSchedule(
  varTasks,
  { mode: 'duration', afterIshaMin: 30, durationMin: 660 },
  lookup,
  '2026-11-30'
);
assert.ok(schedLongBeforeIsha.sleepSummary.warnings.includes('sleep_before_isha'));
assert.ok(schedLongBeforeIsha.sleepSummary.warnings.includes('long_sleep'));

// 8. Collision detection
const colliding = [
  { id: 'x', title: 'X', anchor: 'fajr', dayOffset: 0, offsetMin: 10, durationMin: 30, done: false },
  { id: 'y', title: 'Y', anchor: 'fajr', dayOffset: 0, offsetMin: 20, durationMin: 15, done: false },
];
const schedCol = computeVariableTaskSchedule(colliding, { mode: 'after_isha', afterIshaMin: 30 }, lookup, '2026-11-30');
assert.ok(schedCol.collisions.has('x') && schedCol.collisions.has('y'));

// 9. Alarm due-time detection
const targets = [{ id: 'prayer:fajr', title: 'صلاة الفجر', time: '05:00', targetMs: 1000000 }];
const enabled = { 'prayer:fajr': true };
const fired = new Set();

assert.strictEqual(findDueAlarms(targets, enabled, fired, 999999, '2026-11-30').length, 0);
const due1 = findDueAlarms(targets, enabled, fired, 1000000 + 45000, '2026-11-30');
assert.strictEqual(due1.length, 1);
fired.add(due1[0].fireKey);
assert.strictEqual(findDueAlarms(targets, enabled, fired, 1000000 + 46000, '2026-11-30').length, 0);
assert.strictEqual(findDueAlarms(targets, enabled, new Set(), 1000000 + 61000, '2026-11-30').length, 0);

// 10. Migration
const migrated = migrateSavedState(
  [{ id: 't1', title: 'قديم', done: true }],
  [{ id: 'sleep', title: 'النوم', durationMin: 480, isSleep: true }],
  null
);
assert.strictEqual(migrated.tasks[0].period, 'none');
assert.strictEqual(migrated.sleepConfig.mode, 'duration');
assert.strictEqual(migrated.sleepConfig.durationMin, 480);

console.log('PURE_TESTS_PASSED');
