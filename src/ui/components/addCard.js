/* ==========================================================================
   UI Component: "+" Add Task Card
   ========================================================================== */

import { createSvgIcon } from './icons.js';
import { createId } from '../store.js';

/**
 * Builds the non-draggable "+" card for adding a normal task in `periodKey`.
 * @param {Object} store
 * @param {string} periodKey
 * @param {boolean} compact
 * @param {Function} onRender
 * @returns {HTMLLIElement}
 */
export function buildAddCard(store, periodKey, compact, onRender) {
  const li = document.createElement('li');
  li.className = `add-card${compact ? ' is-compact' : ''}`;
  li.dataset.role = 'add-card';
  li.dataset.period = periodKey;

  if (store.addingPeriod === periodKey) {
    const form = document.createElement('form');
    form.className = 'edit-form';
    form.noValidate = true;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'edit-input';
    input.placeholder = 'أضف مهمة جديدة...';
    input.maxLength = 200;
    input.setAttribute('aria-label', 'عنوان المهمة الجديدة');

    const saveBtn = document.createElement('button');
    saveBtn.type = 'submit';
    saveBtn.className = 'btn btn-primary btn-sm';
    saveBtn.textContent = 'حفظ';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-secondary btn-sm';
    cancelBtn.textContent = 'إلغاء';
    cancelBtn.addEventListener('click', () => {
      store.addingPeriod = null;
      onRender();
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = input.value.trim();
      if (!title) {
        input.focus();
        return;
      }
      store.tasks.push({
        id: createId('task'),
        title,
        done: false,
        period: periodKey,
      });
      store.addingPeriod = null;
      store.save();
      onRender();
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        store.addingPeriod = null;
        onRender();
      }
    });

    form.append(input, saveBtn, cancelBtn);
    li.appendChild(form);
    requestAnimationFrame(() => input.focus());
  } else {
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'add-card-trigger';
    trigger.setAttribute('aria-label', 'إضافة مهمة');
    trigger.title = 'إضافة مهمة';
    trigger.appendChild(createSvgIcon(['M12 5v14', 'M5 12h14'], '0 0 24 24', compact ? 22 : 28));
    trigger.addEventListener('click', () => {
      store.addingPeriod = periodKey;
      store.editingId = null;
      store.confirmDeleteId = null;
      onRender();
    });
    li.appendChild(trigger);
  }

  return li;
}
