/* ==========================================================================
   UI Tab: Variable Tasks, Flexible Sleep, Location & Alarms
   ========================================================================== */

import { formatDurationArabic, formatTime12 } from '../../domain/time.js';
import { PRAYER_KEYS, PRAYER_LABELS } from '../../domain/periods.js';
import { wouldCreateCycle, computeVariableTaskSchedule } from '../../domain/scheduling.js';
import { lookupCachedDay } from '../../data/prayerApi.js';
import { createId } from '../store.js';
import { createSvgIcon } from '../components/icons.js';
import { buildAlarmToggleBtn } from '../components/alarmToggle.js';
import { buildAuthPanel } from '../components/authPanel.js';

function buildSleepPanel(store, sleepSummary, onRender) {
  const card = document.createElement('section');
  card.className = 'panel-card';
  card.setAttribute('aria-label', 'إعدادات النوم المرن');

  const title = document.createElement('h2');
  title.className = 'panel-title';
  title.textContent = 'إعدادات النوم المرن';
  card.appendChild(title);

  const modeRow = document.createElement('div');
  modeRow.className = 'mode-toggle';

  const btnAfterIsha = document.createElement('button');
  btnAfterIsha.type = 'button';
  btnAfterIsha.className = `mode-btn${store.sleepConfig.mode === 'after_isha' ? ' is-active' : ''}`;
  btnAfterIsha.textContent = 'بعد العشاء';
  btnAfterIsha.dataset.sleepMode = 'after_isha';
  btnAfterIsha.addEventListener('click', () => {
    store.sleepConfig.mode = 'after_isha';
    store.save();
    onRender();
  });

  const btnDuration = document.createElement('button');
  btnDuration.type = 'button';
  btnDuration.className = `mode-btn${store.sleepConfig.mode === 'duration' ? ' is-active' : ''}`;
  btnDuration.textContent = 'مدة محددة';
  btnDuration.dataset.sleepMode = 'duration';
  btnDuration.addEventListener('click', () => {
    store.sleepConfig.mode = 'duration';
    store.save();
    onRender();
  });

  modeRow.append(btnAfterIsha, btnDuration);
  card.appendChild(modeRow);

  const formGrid = document.createElement('div');
  formGrid.className = 'form-grid';

  if (store.sleepConfig.mode === 'after_isha') {
    const f = document.createElement('div');
    f.className = 'form-field is-full';
    const lbl = document.createElement('label');
    lbl.className = 'form-label';
    lbl.textContent = 'دقائق بعد صلاة العشاء';
    lbl.setAttribute('for', 'sleep-after-isha-input');

    const inp = document.createElement('input');
    inp.id = 'sleep-after-isha-input';
    inp.type = 'number';
    inp.className = 'form-control';
    inp.value = String(store.sleepConfig.afterIshaMin);
    inp.addEventListener('change', () => {
      store.sleepConfig.afterIshaMin = Number(inp.value) || 0;
      store.save();
      onRender();
    });
    f.append(lbl, inp);
    formGrid.appendChild(f);
  } else {
    const total = Math.max(0, Number(store.sleepConfig.durationMin) || 0);
    const hrs = Math.floor(total / 60);
    const mins = total % 60;

    const fH = document.createElement('div');
    fH.className = 'form-field';
    const lH = document.createElement('label');
    lH.className = 'form-label';
    lH.textContent = 'ساعات النوم';
    lH.setAttribute('for', 'sleep-hours-input');
    const iH = document.createElement('input');
    iH.id = 'sleep-hours-input';
    iH.type = 'number';
    iH.min = '0';
    iH.max = '23';
    iH.className = 'form-control';
    iH.value = String(hrs);

    const fM = document.createElement('div');
    fM.className = 'form-field';
    const lM = document.createElement('label');
    lM.className = 'form-label';
    lM.textContent = 'دقائق النوم';
    lM.setAttribute('for', 'sleep-minutes-input');
    const iM = document.createElement('input');
    iM.id = 'sleep-minutes-input';
    iM.type = 'number';
    iM.min = '0';
    iM.max = '59';
    iM.className = 'form-control';
    iM.value = String(mins);

    const updateDur = () => {
      const hVal = Math.max(0, Number(iH.value) || 0);
      const mVal = Math.max(0, Math.min(59, Number(iM.value) || 0));
      store.sleepConfig.durationMin = hVal * 60 + mVal;
      store.save();
      onRender();
    };
    iH.addEventListener('change', updateDur);
    iM.addEventListener('change', updateDur);

    fH.append(lH, iH);
    fM.append(lM, iM);
    formGrid.append(fH, fM);
  }

  const wakeTask = store.variableTasks.find((t) => t.id === 'wake_up');
  if (wakeTask) {
    const fW = document.createElement('div');
    fW.className = 'form-field is-full';
    const lW = document.createElement('label');
    lW.className = 'form-label';
    lW.textContent = 'إزاحة الاستيقاظ عن الفجر (بالدقائق، السالب = قبل الفجر)';
    lW.setAttribute('for', 'wake-offset-input');
    const iW = document.createElement('input');
    iW.id = 'wake-offset-input';
    iW.type = 'number';
    iW.className = 'form-control';
    iW.value = String(wakeTask.offsetMin);
    iW.addEventListener('change', () => {
      wakeTask.offsetMin = Number(iW.value) || 0;
      store.save();
      onRender();
    });
    fW.append(lW, iW);
    formGrid.appendChild(fW);
  }

  card.appendChild(formGrid);

  const preview = document.createElement('p');
  preview.className = 'info-note';
  preview.textContent =
    sleepSummary.durationMin !== null
      ? `النوم: ${formatTime12(sleepSummary.sleepStartHHmm)} ← الاستيقاظ: ${formatTime12(sleepSummary.wakeUpHHmm)} (${formatDurationArabic(sleepSummary.durationMin)})`
      : 'تعذر حساب أوقات النوم (تأكد من توفر مواقيت الصلاة).';
  card.appendChild(preview);

  return card;
}

function buildVariableTasksPanel(store, sched, alarmRunner, onRender) {
  const card = document.createElement('section');
  card.className = 'panel-card';
  card.setAttribute('aria-label', 'المهام المتغيرة');

  const title = document.createElement('h2');
  title.className = 'panel-title';
  title.textContent = 'المهام المتغيرة';
  card.appendChild(title);

  const editingTask = store.editingVarId
    ? store.variableTasks.find((t) => t.id === store.editingVarId)
    : null;

  const form = document.createElement('form');
  form.className = 'form-grid';
  form.id = 'variable-task-form';

  const fTitle = document.createElement('div');
  fTitle.className = 'form-field is-full';
  const lTitle = document.createElement('label');
  lTitle.className = 'form-label';
  lTitle.textContent = 'اسم المهمة';
  lTitle.setAttribute('for', 'var-title-input');
  const iTitle = document.createElement('input');
  iTitle.id = 'var-title-input';
  iTitle.type = 'text';
  iTitle.className = 'form-control';
  iTitle.placeholder = 'مثال: أذكار الصباح';
  iTitle.value = editingTask ? editingTask.title : '';
  fTitle.append(lTitle, iTitle);

  const fAnchor = document.createElement('div');
  fAnchor.className = 'form-field';
  const lAnchor = document.createElement('label');
  lAnchor.className = 'form-label';
  lAnchor.textContent = 'مرتبطة بـ';
  lAnchor.setAttribute('for', 'var-anchor-select');
  const sAnchor = document.createElement('select');
  sAnchor.id = 'var-anchor-select';
  sAnchor.className = 'form-control';

  PRAYER_KEYS.forEach((pk) => {
    const opt = document.createElement('option');
    opt.value = pk;
    opt.textContent = `صلاة ${PRAYER_LABELS[pk]}`;
    if (editingTask && editingTask.anchor === pk) opt.selected = true;
    sAnchor.appendChild(opt);
  });
  store.variableTasks.forEach((vt) => {
    if (editingTask && vt.id === editingTask.id) return;
    if (editingTask && wouldCreateCycle(store.variableTasks, editingTask.id, vt.id)) return;
    const opt = document.createElement('option');
    opt.value = vt.id;
    opt.textContent = vt.title;
    if (editingTask && editingTask.anchor === vt.id) opt.selected = true;
    sAnchor.appendChild(opt);
  });
  fAnchor.append(lAnchor, sAnchor);

  const fDay = document.createElement('div');
  fDay.className = 'form-field';
  const lDay = document.createElement('label');
  lDay.className = 'form-label';
  lDay.textContent = 'اليوم';
  lDay.setAttribute('for', 'var-day-select');
  const sDay = document.createElement('select');
  sDay.id = 'var-day-select';
  sDay.className = 'form-control';
  [
    [0, 'اليوم'],
    [1, 'غداً'],
  ].forEach(([val, text]) => {
    const opt = document.createElement('option');
    opt.value = String(val);
    opt.textContent = text;
    if (editingTask && Number(editingTask.dayOffset) === val) opt.selected = true;
    sDay.appendChild(opt);
  });
  fDay.append(lDay, sDay);

  const fOffset = document.createElement('div');
  fOffset.className = 'form-field';
  const lOffset = document.createElement('label');
  lOffset.className = 'form-label';
  lOffset.textContent = 'الإزاحة (دقيقة، سالب = قبل)';
  lOffset.setAttribute('for', 'var-offset-input');
  const iOffset = document.createElement('input');
  iOffset.id = 'var-offset-input';
  iOffset.type = 'number';
  iOffset.className = 'form-control';
  iOffset.value = editingTask ? String(editingTask.offsetMin) : '15';
  fOffset.append(lOffset, iOffset);

  const fDur = document.createElement('div');
  fDur.className = 'form-field';
  const lDur = document.createElement('label');
  lDur.className = 'form-label';
  lDur.textContent = 'المدة (اختياري، دقيقة)';
  lDur.setAttribute('for', 'var-duration-input');
  const iDur = document.createElement('input');
  iDur.id = 'var-duration-input';
  iDur.type = 'number';
  iDur.min = '0';
  iDur.className = 'form-control';
  iDur.value = editingTask && editingTask.durationMin ? String(editingTask.durationMin) : '';
  fDur.append(lDur, iDur);

  const fActions = document.createElement('div');
  fActions.className = 'form-field is-full inline-row';
  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.className = 'btn btn-primary btn-sm';
  submitBtn.textContent = editingTask ? 'حفظ التعديل' : 'إضافة مهمة متغيرة';
  fActions.appendChild(submitBtn);

  if (editingTask) {
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-secondary btn-sm';
    cancelBtn.textContent = 'إلغاء';
    cancelBtn.addEventListener('click', () => {
      store.editingVarId = null;
      onRender();
    });
    fActions.appendChild(cancelBtn);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const tTitle = iTitle.value.trim();
    if (!tTitle) {
      iTitle.focus();
      return;
    }
    const anchor = sAnchor.value;
    const dayOffset = Number(sDay.value) || 0;
    const offsetMin = Number(iOffset.value) || 0;
    const durationMin = iDur.value ? Math.max(0, Number(iDur.value)) : null;

    if (editingTask) {
      if (wouldCreateCycle(store.variableTasks, editingTask.id, anchor)) return;
      editingTask.title = tTitle;
      editingTask.anchor = anchor;
      editingTask.dayOffset = dayOffset;
      editingTask.offsetMin = offsetMin;
      editingTask.durationMin = durationMin;
      store.editingVarId = null;
    } else {
      store.variableTasks.push({
        id: createId('var'),
        title: tTitle,
        anchor,
        dayOffset,
        offsetMin,
        durationMin,
        done: false,
      });
    }
    store.save();
    onRender();
  });

  form.append(fTitle, fAnchor, fDay, fOffset, fDur, fActions);
  card.appendChild(form);

  const ul = document.createElement('ul');
  ul.className = 'task-list';
  ul.setAttribute('role', 'list');

  for (const item of sched.items) {
    const li = document.createElement('li');
    li.className = 'task-card is-static variable-card';

    const row = document.createElement('div');
    row.className = 'task-card-row';

    const titleSpan = document.createElement('span');
    titleSpan.className = 'task-title';
    titleSpan.textContent = item.title;

    const timePill = document.createElement('span');
    timePill.className = 'time-pill';
    timePill.textContent = item.hhmm ? formatTime12(item.hhmm) : '--:--';

    const actions = document.createElement('div');
    actions.className = 'task-actions';
    actions.appendChild(buildAlarmToggleBtn(store, alarmRunner, `var:${item.id}`, item.title, onRender));

    if (!item.isSleep && item.id !== 'sleep') {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'icon-btn';
      editBtn.setAttribute('aria-label', `تعديل ${item.title}`);
      editBtn.appendChild(
        createSvgIcon(['M12 20h9', 'M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z'])
      );
      editBtn.addEventListener('click', () => {
        store.editingVarId = item.id;
        onRender();
      });
      actions.appendChild(editBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn icon-btn-danger';
      delBtn.setAttribute('aria-label', `حذف ${item.title}`);
      delBtn.appendChild(
        createSvgIcon([
          'M3 6h18',
          'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
          'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
        ])
      );
      delBtn.addEventListener('click', () => {
        store.variableTasks = store.variableTasks.filter((vt) => vt.id !== item.id);
        store.save();
        onRender();
      });
      actions.appendChild(delBtn);
    }

    row.append(titleSpan, timePill, actions);
    li.appendChild(row);

    if (item.warnings.length > 0) {
      const warnRow = document.createElement('div');
      warnRow.className = 'badge-row';
      item.warnings.forEach((w) => {
        const b = document.createElement('span');
        b.className = 'warning-badge';
        b.textContent = w;
        warnRow.appendChild(b);
      });
      li.appendChild(warnRow);
    }

    ul.appendChild(li);
  }

  card.appendChild(ul);
  return card;
}

function buildLocationPanel(store, onRefreshPrayers, onRequestGeolocation) {
  const card = document.createElement('section');
  card.className = 'panel-card';
  card.setAttribute('aria-label', 'الموقع وطريقة الحساب');

  const title = document.createElement('h2');
  title.className = 'panel-title';
  title.textContent = 'الموقع (طريقة الحساب: 5 - الهيئة المصرية)';

  const form = document.createElement('form');
  form.className = 'form-grid';

  const fCity = document.createElement('div');
  fCity.className = 'form-field';
  const lCity = document.createElement('label');
  lCity.className = 'form-label';
  lCity.textContent = 'المدينة';
  lCity.setAttribute('for', 'loc-city-input');
  const iCity = document.createElement('input');
  iCity.id = 'loc-city-input';
  iCity.type = 'text';
  iCity.className = 'form-control';
  iCity.value = store.location.city || 'Giza';
  fCity.append(lCity, iCity);

  const fCountry = document.createElement('div');
  fCountry.className = 'form-field';
  const lCountry = document.createElement('label');
  lCountry.className = 'form-label';
  lCountry.textContent = 'الدولة';
  lCountry.setAttribute('for', 'loc-country-input');
  const iCountry = document.createElement('input');
  iCountry.id = 'loc-country-input';
  iCountry.type = 'text';
  iCountry.className = 'form-control';
  iCountry.value = store.location.country || 'Egypt';
  fCountry.append(lCountry, iCountry);

  const btnRow = document.createElement('div');
  btnRow.className = 'form-field is-full inline-row';

  const saveLocBtn = document.createElement('button');
  saveLocBtn.type = 'submit';
  saveLocBtn.className = 'btn btn-primary btn-sm';
  saveLocBtn.textContent = 'حفظ المدينة وتحديث المواقيت';

  const geoBtn = document.createElement('button');
  geoBtn.type = 'button';
  geoBtn.className = 'btn btn-secondary btn-sm';
  geoBtn.textContent = 'تحديد الموقع تلقائياً';
  geoBtn.addEventListener('click', onRequestGeolocation);

  btnRow.append(saveLocBtn, geoBtn);
  form.append(fCity, fCountry, btnRow);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    store.location = {
      ...store.location,
      type: 'city',
      city: iCity.value.trim() || 'Giza',
      country: iCountry.value.trim() || 'Egypt',
      method: 5,
    };
    store.calendarCache = {};
    store.save();
    onRefreshPrayers();
  });

  card.append(title, form);
  return card;
}

function buildAlarmsPanel(alarmRunner) {
  const card = document.createElement('section');
  card.className = 'panel-card';
  card.setAttribute('aria-label', 'المنبّهات');

  const title = document.createElement('h2');
  title.className = 'panel-title';
  title.textContent = 'المنبّهات (اختبار داخل المتصفح)';

  const note = document.createElement('p');
  note.className = 'info-note';
  note.textContent =
    'المنبّهات تعمل فقط أثناء بقاء هذه الصفحة مفتوحة. منبّهات الهاتف ستأتي مع تطبيق الجوال.';

  const testRow = document.createElement('div');
  testRow.className = 'inline-row';

  const testBtn = document.createElement('button');
  testBtn.type = 'button';
  testBtn.id = 'test-alarm-btn';
  testBtn.className = 'btn btn-primary btn-sm';
  testBtn.textContent = 'اختبار المنبّه (10 ثوانٍ)';
  testBtn.addEventListener('click', () => alarmRunner.startTenSecondTest());
  testRow.appendChild(testBtn);

  const countdown = alarmRunner.getTestCountdown();
  if (countdown) {
    const cdSpan = document.createElement('span');
    cdSpan.id = 'test-alarm-countdown';
    cdSpan.className = 'time-pill';
    const secs = Math.max(0, Math.ceil((countdown.targetMs - Date.now()) / 1000));
    cdSpan.textContent = `سيرن خلال ${secs} ثانية...`;

    const cancelTestBtn = document.createElement('button');
    cancelTestBtn.type = 'button';
    cancelTestBtn.className = 'btn btn-secondary btn-sm';
    cancelTestBtn.textContent = 'إلغاء';
    cancelTestBtn.addEventListener('click', () => alarmRunner.cancelTenSecondTest());
    testRow.append(cdSpan, cancelTestBtn);
  }

  const customForm = document.createElement('form');
  customForm.className = 'inline-row';

  const timeInput = document.createElement('input');
  timeInput.type = 'time';
  timeInput.className = 'form-control';
  timeInput.setAttribute('aria-label', 'وقت المنبّه التجريبي');
  const custom = alarmRunner.getCustomTestAlarm();
  if (custom) timeInput.value = custom.time;

  const setCustomBtn = document.createElement('button');
  setCustomBtn.type = 'submit';
  setCustomBtn.className = 'btn btn-secondary btn-sm';
  setCustomBtn.textContent = 'ضبط منبّه تجريبي';

  customForm.addEventListener('submit', (e) => {
    e.preventDefault();
    alarmRunner.setCustomTestAlarm(timeInput.value);
  });

  customForm.append(timeInput, setCustomBtn);
  card.append(title, note, testRow, customForm);
  return card;
}

/**
 * Renders the Variable Tasks, Sleep, Location & Alarms tab.
 * @param {Object} ctx
 */
export function renderVariableTab({
  store,
  dom,
  alarmRunner,
  authService,
  onRender,
  onRefreshPrayers,
  onRequestGeolocation,
}) {
  const container = dom.variableContent;
  container.textContent = '';
  const todayStr = store.getTodayStr();
  const sched = computeVariableTaskSchedule(
    store.variableTasks,
    store.sleepConfig,
    (d) => lookupCachedDay(store.calendarCache, d),
    todayStr
  );

  container.appendChild(buildSleepPanel(store, sched.sleepSummary, onRender));
  container.appendChild(buildVariableTasksPanel(store, sched, alarmRunner, onRender));
  container.appendChild(buildLocationPanel(store, onRefreshPrayers, onRequestGeolocation));
  container.appendChild(buildAlarmsPanel(alarmRunner));
  if (authService) {
    container.appendChild(buildAuthPanel(store, authService, onRender));
  }
}
