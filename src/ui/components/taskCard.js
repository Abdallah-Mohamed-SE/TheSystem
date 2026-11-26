/* ==========================================================================
   UI Component: Normal Task Card (with inline Edit, Delete & Drag Support)
   ========================================================================== */

import { PERIOD_KEYS, PERIOD_LABELS } from '../../domain/periods.js';
import { createSvgIcon } from './icons.js';

/**
 * Builds a normal task card element.
 * @param {Object} params
 * @returns {HTMLLIElement}
 */
export function buildNormalTaskCard({
  store,
  task,
  displayIndex,
  listElement,
  periodScope,
  onRender,
  onPointerDown,
  onKeyDown,
}) {
  const isEditing = store.editingId === task.id;
  const isConfirming = store.confirmDeleteId === task.id;
  const isStatic = isEditing || isConfirming;

  const li = document.createElement('li');
  li.className = `task-card${task.done ? ' is-done' : ''}${isStatic ? ' is-static' : ''}`;
  li.dataset.id = task.id;
  li.dataset.period = task.period || 'none';

  if (!isStatic) {
    li.tabIndex = 0;
    li.setAttribute('aria-label', `مهمة ${displayIndex + 1}: ${task.title}`);
    li.addEventListener('pointerdown', (e) => onPointerDown(e, li, task.id, listElement, periodScope));
    li.addEventListener('keydown', (e) => onKeyDown(e, task.id, periodScope));
  }

  const mainRow = document.createElement('div');
  mainRow.className = 'task-card-row';

  const orderBadge = document.createElement('span');
  orderBadge.className = 'task-order';
  orderBadge.textContent = String(displayIndex + 1);
  orderBadge.setAttribute('aria-hidden', 'true');

  const doneBtn = document.createElement('button');
  doneBtn.type = 'button';
  doneBtn.className = 'done-toggle';
  doneBtn.setAttribute('role', 'checkbox');
  doneBtn.setAttribute('aria-checked', String(task.done));
  doneBtn.setAttribute(
    'aria-label',
    task.done ? `إلغاء اكتمال: ${task.title}` : `تحديد كمكتملة: ${task.title}`
  );
  doneBtn.appendChild(createSvgIcon(['M20 6L9 17l-5-5'], '0 0 24 24', 15));
  doneBtn.addEventListener('click', () => {
    task.done = !task.done;
    store.save();
    onRender();
  });

  mainRow.append(orderBadge, doneBtn);

  if (isEditing) {
    const editForm = document.createElement('form');
    editForm.className = 'edit-form';
    editForm.noValidate = true;

    const editInput = document.createElement('input');
    editInput.type = 'text';
    editInput.className = 'edit-input';
    editInput.value = task.title;
    editInput.maxLength = 200;
    editInput.setAttribute('aria-label', 'تعديل عنوان المهمة');

    const periodSelect = document.createElement('select');
    periodSelect.className = 'form-control';
    periodSelect.setAttribute('aria-label', 'الفترة');
    ['none', ...PERIOD_KEYS].forEach((pk) => {
      const opt = document.createElement('option');
      opt.value = pk;
      opt.textContent = PERIOD_LABELS[pk];
      if ((task.period || 'none') === pk) opt.selected = true;
      periodSelect.appendChild(opt);
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'submit';
    saveBtn.className = 'btn btn-primary btn-sm';
    saveBtn.textContent = 'حفظ';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-secondary btn-sm';
    cancelBtn.textContent = 'إلغاء';
    cancelBtn.addEventListener('click', () => {
      store.editingId = null;
      onRender();
    });

    editForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = editInput.value.trim();
      if (!title) {
        editInput.focus();
        return;
      }
      task.title = title;
      task.period = periodSelect.value;
      store.editingId = null;
      store.save();
      onRender();
    });

    editInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        store.editingId = null;
        onRender();
      }
    });

    editForm.append(editInput, periodSelect, saveBtn, cancelBtn);
    mainRow.appendChild(editForm);
    requestAnimationFrame(() => {
      editInput.focus();
      editInput.select();
    });
  } else {
    const titleSpan = document.createElement('span');
    titleSpan.className = 'task-title';
    titleSpan.textContent = task.title;

    const tagChip = document.createElement('span');
    tagChip.className = 'tag-chip';
    tagChip.textContent = PERIOD_LABELS[task.period || 'none'] || PERIOD_LABELS.none;

    const actions = document.createElement('div');
    actions.className = 'task-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'icon-btn';
    editBtn.setAttribute('aria-label', `تعديل: ${task.title}`);
    editBtn.title = 'تعديل';
    editBtn.appendChild(
      createSvgIcon(['M12 20h9', 'M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z'])
    );
    editBtn.addEventListener('click', () => {
      store.editingId = task.id;
      store.confirmDeleteId = null;
      store.addingPeriod = null;
      onRender();
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'icon-btn icon-btn-danger';
    deleteBtn.setAttribute('aria-label', `حذف: ${task.title}`);
    deleteBtn.title = 'حذف';
    deleteBtn.appendChild(
      createSvgIcon([
        'M3 6h18',
        'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
        'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
      ])
    );
    deleteBtn.addEventListener('click', () => {
      store.confirmDeleteId = store.confirmDeleteId === task.id ? null : task.id;
      store.editingId = null;
      store.addingPeriod = null;
      onRender();
    });

    actions.append(editBtn, deleteBtn);
    mainRow.append(titleSpan, tagChip, actions);
  }

  li.appendChild(mainRow);

  if (isConfirming) {
    const confirmRow = document.createElement('div');
    confirmRow.className = 'delete-confirm';

    const confirmLabel = document.createElement('span');
    confirmLabel.textContent = 'هل أنت متأكد من حذف هذه المهمة؟';

    const confirmActions = document.createElement('div');
    confirmActions.className = 'delete-confirm-actions';

    const confirmYes = document.createElement('button');
    confirmYes.type = 'button';
    confirmYes.className = 'btn btn-danger btn-sm';
    confirmYes.textContent = 'حذف';
    confirmYes.addEventListener('click', () => {
      store.tasks = store.tasks.filter((t) => t.id !== task.id);
      store.confirmDeleteId = null;
      store.save();
      onRender();
    });

    const confirmNo = document.createElement('button');
    confirmNo.type = 'button';
    confirmNo.className = 'btn btn-secondary btn-sm';
    confirmNo.textContent = 'إلغاء';
    confirmNo.addEventListener('click', () => {
      store.confirmDeleteId = null;
      onRender();
    });

    confirmActions.append(confirmYes, confirmNo);
    confirmRow.append(confirmLabel, confirmActions);
    li.appendChild(confirmRow);
  }

  return li;
}
