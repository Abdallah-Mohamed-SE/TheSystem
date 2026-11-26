/* ==========================================================================
   Daily Tasks Template - Vanilla JS
   Architecture: State -> Storage -> Daily Reset -> Render -> Event Handlers
   ========================================================================== */

(() => {
  'use strict';

  // --------------------------------------------------------------------------
  // Constants & DOM References
  // --------------------------------------------------------------------------
  const STORAGE_KEY_TASKS = 'daily_tasks_template_tasks_v1';
  const STORAGE_KEY_LAST_RESET = 'daily_tasks_template_last_reset_v1';

  const SAMPLE_TITLES = ['الأكل', 'النوم', 'الشرب'];

  const MOUSE_DRAG_THRESHOLD_PX = 6;
  const TOUCH_HOLD_DURATION_MS = 250;
  const TOUCH_CANCEL_MOVE_PX = 10;

  const INTERACTIVE_SELECTOR =
    'button, input, a, textarea, select, [role="button"], [role="checkbox"]';

  const dom = {
    todayDate: document.getElementById('today-date'),
    taskList: document.getElementById('task-list'),
    emptyState: document.getElementById('empty-state'),
  };

  // --------------------------------------------------------------------------
  // State
  // --------------------------------------------------------------------------
  const state = {
    tasks: [], // Array<{ id: string, title: string, done: boolean, order?: number }>
    lastResetDate: '',
    editingId: null,
    confirmDeleteId: null,
    isAdding: false,
  };

  // Pointer drag session state
  let dragState = null;

  // --------------------------------------------------------------------------
  // Date & ID Helpers
  // --------------------------------------------------------------------------

  /**
   * Returns local calendar date as "YYYY-MM-DD".
   * @param {Date} [date]
   * @returns {string}
   */
  function getLocalDateString(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * Formats today's date in Arabic for the header.
   * @param {Date} [date]
   * @returns {string}
   */
  function formatArabicDate(date = new Date()) {
    try {
      return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(date);
    } catch {
      return getLocalDateString(date);
    }
  }

  /**
   * Generates a unique task ID.
   * @returns {string}
   */
  function createId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `task_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  // --------------------------------------------------------------------------
  // Storage (wrapped in try/catch)
  // --------------------------------------------------------------------------

  function safeGetItem(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeSetItem(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore quota / private-mode storage errors
    }
  }

  /**
   * Persists tasks (with explicit 1-based order) and lastResetDate.
   */
  function saveState() {
    const serializedTasks = state.tasks.map((task, index) => ({
      id: task.id,
      title: task.title,
      done: Boolean(task.done),
      order: index + 1,
    }));
    safeSetItem(STORAGE_KEY_TASKS, JSON.stringify(serializedTasks));
    safeSetItem(STORAGE_KEY_LAST_RESET, state.lastResetDate);
  }

  /**
   * Loads state from localStorage or seeds initial sample tasks on first-ever load.
   */
  function loadState() {
    const rawTasks = safeGetItem(STORAGE_KEY_TASKS);
    const rawLastReset = safeGetItem(STORAGE_KEY_LAST_RESET);
    const today = getLocalDateString();

    if (rawTasks === null) {
      state.tasks = SAMPLE_TITLES.map((title, index) => ({
        id: createId(),
        title,
        done: false,
        order: index + 1,
      }));
      state.lastResetDate = today;
      saveState();
      return;
    }

    try {
      const parsed = JSON.parse(rawTasks);
      if (Array.isArray(parsed)) {
        state.tasks = parsed
          .filter((item) => item && typeof item.title === 'string')
          .map((item, index) => ({
            id: typeof item.id === 'string' && item.id ? item.id : createId(),
            title: item.title,
            done: Boolean(item.done),
            order: index + 1,
          }));
      } else {
        state.tasks = [];
      }
    } catch {
      state.tasks = [];
    }

    state.lastResetDate = rawLastReset || today;
  }

  // --------------------------------------------------------------------------
  // Daily Reset
  // --------------------------------------------------------------------------

  /**
   * Checks if the local calendar date has changed since lastResetDate.
   * If so, resets every task's `done` flag to false while preserving tasks & order.
   * @returns {boolean} True if a reset occurred.
   */
  function checkDailyReset() {
    const today = getLocalDateString();
    if (state.lastResetDate !== today) {
      state.tasks = state.tasks.map((task) => ({ ...task, done: false }));
      state.lastResetDate = today;
      saveState();
      return true;
    }
    return false;
  }

  // --------------------------------------------------------------------------
  // SVG Icon Builders (static markup only)
  // --------------------------------------------------------------------------

  function createSvgIcon(pathData, viewBox = '0 0 24 24', size = 18) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    pathData.forEach((d) => {
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    });
    return svg;
  }

  // --------------------------------------------------------------------------
  // Render
  // --------------------------------------------------------------------------

  /**
   * Builds the special "+" card that always stays at the end of the list.
   * @returns {HTMLLIElement}
   */
  function buildAddCard() {
    const li = document.createElement('li');
    li.className = 'add-card';
    li.dataset.role = 'add-card';

    if (state.isAdding) {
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
      cancelBtn.addEventListener('click', cancelAdding);

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        saveNewTask(input.value, input);
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          cancelAdding();
        }
      });

      form.append(input, saveBtn, cancelBtn);
      li.appendChild(form);

      requestAnimationFrame(() => {
        input.focus();
      });
    } else {
      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'add-card-trigger';
      trigger.setAttribute('aria-label', 'إضافة مهمة');
      trigger.title = 'إضافة مهمة';
      trigger.appendChild(createSvgIcon(['M12 5v14', 'M5 12h14'], '0 0 24 24', 28));
      trigger.addEventListener('click', startAdding);
      li.appendChild(trigger);
    }

    return li;
  }

  /**
   * Renders the entire UI from `state`.
   */
  function render() {
    dom.todayDate.textContent = formatArabicDate();

    const total = state.tasks.length;
    dom.emptyState.hidden = total > 0;
    dom.taskList.textContent = '';

    const fragment = document.createDocumentFragment();

    state.tasks.forEach((task, index) => {
      const isEditing = state.editingId === task.id;
      const isConfirming = state.confirmDeleteId === task.id;
      const isStatic = isEditing || isConfirming;

      const li = document.createElement('li');
      li.className = `task-card${task.done ? ' is-done' : ''}${isStatic ? ' is-static' : ''}`;
      li.dataset.id = task.id;
      li.dataset.index = String(index);

      if (!isStatic) {
        li.tabIndex = 0;
        li.setAttribute('aria-label', `مهمة ${index + 1}: ${task.title}`);
        li.addEventListener('pointerdown', (e) => onCardPointerDown(e, li, index));
        li.addEventListener('keydown', (e) => handleReorderKeydown(e, index));
      }

      const mainRow = document.createElement('div');
      mainRow.className = 'task-card-row';

      // Order number
      const orderBadge = document.createElement('span');
      orderBadge.className = 'task-order';
      orderBadge.textContent = String(index + 1);
      orderBadge.setAttribute('aria-hidden', 'true');

      // Done toggle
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
      doneBtn.addEventListener('click', () => toggleTaskDone(task.id));

      mainRow.append(orderBadge, doneBtn);

      if (isEditing) {
        // Inline Edit Form
        const editForm = document.createElement('form');
        editForm.className = 'edit-form';
        editForm.noValidate = true;

        const editInput = document.createElement('input');
        editInput.type = 'text';
        editInput.className = 'edit-input';
        editInput.value = task.title;
        editInput.maxLength = 200;
        editInput.setAttribute('aria-label', 'تعديل عنوان المهمة');

        const saveBtn = document.createElement('button');
        saveBtn.type = 'submit';
        saveBtn.className = 'btn btn-primary btn-sm';
        saveBtn.textContent = 'حفظ';

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn btn-secondary btn-sm';
        cancelBtn.textContent = 'إلغاء';
        cancelBtn.addEventListener('click', cancelEditing);

        editForm.addEventListener('submit', (e) => {
          e.preventDefault();
          saveEditing(task.id, editInput.value, editInput);
        });

        editInput.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            cancelEditing();
          }
        });

        editForm.append(editInput, saveBtn, cancelBtn);
        mainRow.appendChild(editForm);

        requestAnimationFrame(() => {
          editInput.focus();
          editInput.select();
        });
      } else {
        // Title (textContent prevents XSS)
        const titleSpan = document.createElement('span');
        titleSpan.className = 'task-title';
        titleSpan.textContent = task.title;

        // Action buttons
        const actions = document.createElement('div');
        actions.className = 'task-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'icon-btn';
        editBtn.setAttribute('aria-label', `تعديل: ${task.title}`);
        editBtn.title = 'تعديل';
        editBtn.appendChild(
          createSvgIcon([
            'M12 20h9',
            'M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z',
          ])
        );
        editBtn.addEventListener('click', () => startEditing(task.id));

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
        deleteBtn.addEventListener('click', () => requestDelete(task.id));

        actions.append(editBtn, deleteBtn);
        mainRow.append(titleSpan, actions);
      }

      li.appendChild(mainRow);

      // Inline Delete Confirmation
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
        confirmYes.addEventListener('click', () => confirmDelete(task.id));

        const confirmNo = document.createElement('button');
        confirmNo.type = 'button';
        confirmNo.className = 'btn btn-secondary btn-sm';
        confirmNo.textContent = 'إلغاء';
        confirmNo.addEventListener('click', cancelDelete);

        confirmActions.append(confirmYes, confirmNo);
        confirmRow.append(confirmLabel, confirmActions);
        li.appendChild(confirmRow);
      }

      fragment.appendChild(li);
    });

    // Always append the non-draggable "+" card at the end
    fragment.appendChild(buildAddCard());

    dom.taskList.appendChild(fragment);
  }

  // --------------------------------------------------------------------------
  // Task CRUD Event Handlers
  // --------------------------------------------------------------------------

  function startAdding() {
    state.isAdding = true;
    state.editingId = null;
    state.confirmDeleteId = null;
    render();
  }

  function saveNewTask(rawTitle, inputEl) {
    const title = rawTitle.trim();
    if (!title) {
      if (inputEl) inputEl.focus();
      return;
    }

    state.tasks.push({
      id: createId(),
      title,
      done: false,
    });
    state.isAdding = false;
    saveState();
    render();
  }

  function cancelAdding() {
    state.isAdding = false;
    render();
  }

  function toggleTaskDone(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;

    task.done = !task.done;
    saveState();
    render();
  }

  function startEditing(id) {
    state.editingId = id;
    state.confirmDeleteId = null;
    state.isAdding = false;
    render();
  }

  function saveEditing(id, rawTitle, inputEl) {
    const title = rawTitle.trim();
    if (!title) {
      if (inputEl) inputEl.focus();
      return;
    }

    const task = state.tasks.find((t) => t.id === id);
    if (task) {
      task.title = title;
      saveState();
    }
    state.editingId = null;
    render();
  }

  function cancelEditing() {
    state.editingId = null;
    render();
  }

  function requestDelete(id) {
    state.confirmDeleteId = state.confirmDeleteId === id ? null : id;
    state.editingId = null;
    state.isAdding = false;
    render();
  }

  function confirmDelete(id) {
    state.tasks = state.tasks.filter((t) => t.id !== id);
    state.confirmDeleteId = null;
    saveState();
    render();
  }

  function cancelDelete() {
    state.confirmDeleteId = null;
    render();
  }

  function moveTask(fromIndex, toIndex) {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= state.tasks.length ||
      toIndex >= state.tasks.length
    ) {
      return;
    }
    const [moved] = state.tasks.splice(fromIndex, 1);
    state.tasks.splice(toIndex, 0, moved);
    saveState();
    render();
  }

  /**
   * Keyboard reordering support on focused task cards (Alt+ArrowUp / Alt+ArrowDown).
   */
  function handleReorderKeydown(e, index) {
    if (!e.altKey) return;
    if (e.target && e.target.closest('input, textarea')) return;

    if (e.key === 'ArrowUp' && index > 0) {
      e.preventDefault();
      moveTask(index, index - 1);
      focusCardAt(index - 1);
    } else if (e.key === 'ArrowDown' && index < state.tasks.length - 1) {
      e.preventDefault();
      moveTask(index, index + 1);
      focusCardAt(index + 1);
    }
  }

  function focusCardAt(index) {
    const cards = dom.taskList.querySelectorAll('.task-card');
    if (cards[index]) {
      cards[index].focus();
    }
  }

  // --------------------------------------------------------------------------
  // Whole-Card Pointer Drag & Drop (Mouse threshold + Touch long-press)
  // --------------------------------------------------------------------------

  function onCardPointerDown(e, cardEl, fromIndex) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (state.tasks.length < 2) return;
    if (state.editingId !== null || state.confirmDeleteId !== null) return;

    // Never start drag from interactive controls inside the card
    if (e.target && e.target.closest(INTERACTIVE_SELECTOR)) return;

    // Clean up any stale drag session
    cleanupDragListeners();

    const isTouch = e.pointerType === 'touch';

    dragState = {
      pointerId: e.pointerId,
      isTouch,
      active: false,
      cardEl,
      fromIndex,
      toIndex: fromIndex,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      offsetX: 0,
      offsetY: 0,
      ghost: null,
      placeholder: null,
      holdTimer: null,
    };

    if (isTouch) {
      dragState.holdTimer = window.setTimeout(() => {
        if (dragState && !dragState.active) {
          activateDrag(dragState.lastX, dragState.lastY);
        }
      }, TOUCH_HOLD_DURATION_MS);
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('touchmove', onTouchMovePreventScroll, { passive: false });
  }

  function onTouchMovePreventScroll(e) {
    if (dragState && dragState.active) {
      e.preventDefault();
    }
  }

  function activateDrag(clientX, clientY) {
    if (!dragState || dragState.active) return;

    const { cardEl } = dragState;
    const rect = cardEl.getBoundingClientRect();

    dragState.active = true;
    dragState.offsetX = clientX - rect.left;
    dragState.offsetY = clientY - rect.top;

    // Lifted floating clone
    const ghost = cardEl.cloneNode(true);
    ghost.classList.add('drag-ghost');
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    ghost.style.top = `${rect.top}px`;
    ghost.style.left = `${rect.left}px`;
    document.body.appendChild(ghost);

    // Visual drop placeholder
    const placeholder = document.createElement('li');
    placeholder.className = 'drop-placeholder';
    placeholder.style.height = `${rect.height}px`;
    placeholder.setAttribute('aria-hidden', 'true');

    dom.taskList.insertBefore(placeholder, cardEl);
    cardEl.remove();

    dragState.ghost = ghost;
    dragState.placeholder = placeholder;
    document.body.classList.add('is-dragging-active');
  }

  function onPointerMove(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;

    dragState.lastX = e.clientX;
    dragState.lastY = e.clientY;

    if (!dragState.active) {
      const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
      if (dragState.isTouch) {
        // If finger moved before long-press completed, user is scrolling: cancel pending drag
        if (dist > TOUCH_CANCEL_MOVE_PX) {
          cancelPendingDrag();
        }
        return;
      }

      if (dist >= MOUSE_DRAG_THRESHOLD_PX) {
        activateDrag(e.clientX, e.clientY);
      } else {
        return;
      }
    }

    // Move lifted ghost
    dragState.ghost.style.top = `${e.clientY - dragState.offsetY}px`;
    dragState.ghost.style.left = `${e.clientX - dragState.offsetX}px`;

    // Determine target position among task cards ONLY (never after the "+" add-card)
    const cards = Array.from(dom.taskList.children).filter((el) =>
      el.classList.contains('task-card')
    );

    let insertBeforeEl = null;
    let newIndex = cards.length;

    for (let i = 0; i < cards.length; i += 1) {
      const cardRect = cards[i].getBoundingClientRect();
      const midpoint = cardRect.top + cardRect.height / 2;
      if (e.clientY < midpoint) {
        insertBeforeEl = cards[i];
        newIndex = i;
        break;
      }
    }

    if (insertBeforeEl) {
      dom.taskList.insertBefore(dragState.placeholder, insertBeforeEl);
    } else {
      const addCard = dom.taskList.querySelector('[data-role="add-card"]');
      if (addCard) {
        dom.taskList.insertBefore(dragState.placeholder, addCard);
      } else {
        dom.taskList.appendChild(dragState.placeholder);
      }
    }

    dragState.toIndex = newIndex;
  }

  function onPointerUp(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;

    const wasActive = dragState.active;
    const { fromIndex, toIndex, ghost, placeholder } = dragState;

    cancelPendingDrag();
    document.body.classList.remove('is-dragging-active');

    if (ghost) ghost.remove();
    if (placeholder) placeholder.remove();

    if (wasActive) {
      if (fromIndex !== toIndex) {
        moveTask(fromIndex, toIndex);
      } else {
        render();
      }
    }
  }

  function cancelPendingDrag() {
    if (dragState && dragState.holdTimer !== null) {
      window.clearTimeout(dragState.holdTimer);
    }
    cleanupDragListeners();
    dragState = null;
  }

  function cleanupDragListeners() {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('touchmove', onTouchMovePreventScroll);
  }

  // --------------------------------------------------------------------------
  // Initialization
  // --------------------------------------------------------------------------

  function init() {
    loadState();
    checkDailyReset();
    render();

    // Check for daily reset when tab becomes visible again
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        if (checkDailyReset()) {
          render();
        }
      }
    });

    // Check every minute in case the page stays open past midnight
    window.setInterval(() => {
      if (checkDailyReset()) {
        render();
      }
    }, 60 * 1000);
  }

  init();
})();
