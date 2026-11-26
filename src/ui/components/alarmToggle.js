/* ==========================================================================
   UI Component: Per-Item Alarm Toggle Button
   ========================================================================== */

import { createSvgIcon } from './icons.js';
import { unlockAudio, requestNotificationPermissionSafe } from '../../services/media.js';

/**
 * Builds an alarm toggle button for a prayer or variable task card.
 * @param {Object} store
 * @param {Object} alarmRunner
 * @param {string} alarmId
 * @param {string} label
 * @param {Function} onRender
 * @returns {HTMLButtonElement}
 */
export function buildAlarmToggleBtn(store, alarmRunner, alarmId, label, onRender) {
  const armed = Boolean(store.alarmEnabled[alarmId]);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `icon-btn alarm-toggle-btn${armed ? ' is-armed' : ''}`;
  btn.setAttribute('aria-pressed', String(armed));
  btn.setAttribute('aria-label', armed ? `إيقاف منبّه ${label}` : `تفعيل منبّه ${label}`);
  btn.title = armed ? 'المنبّه مفعّل' : 'تفعيل المنبّه';
  btn.appendChild(
    createSvgIcon([
      'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9',
      'M13.73 21a2 2 0 0 1-3.46 0',
    ])
  );
  btn.addEventListener('click', () => {
    unlockAudio();
    requestNotificationPermissionSafe();
    store.alarmEnabled[alarmId] = !armed;
    store.save();
    alarmRunner.syncWakeLock();
    onRender();
  });
  return btn;
}
