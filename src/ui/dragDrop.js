/* ==========================================================================
   UI: Whole-Card Pointer Drag & Drop + Keyboard Reordering
   ========================================================================== */

import { PERIOD_KEYS } from '../domain/periods.js';

const MOUSE_DRAG_THRESHOLD_PX = 6;
const TOUCH_HOLD_DURATION_MS = 250;
const TOUCH_CANCEL_MOVE_PX = 10;
const INTERACTIVE_SELECTOR =
  'button, input, select, textarea, a, [role="button"], [role="checkbox"]';

/**
 * Creates a drag-and-drop controller bound to the store and DOM containers.
 * @param {Object} store
 * @param {{ taskList: HTMLElement, todayTimeline: HTMLElement }} containers
 * @param {Function} onRender
 * @returns {{ onCardPointerDown: Function, handleNormalTaskKeydown: Function }}
 */
export function createDragDropController(store, containers, onRender) {
  let dragState = null;

  function onTouchMovePreventScroll(e) {
    if (dragState && dragState.active) {
      e.preventDefault();
    }
  }

  function cleanupDragListeners() {
    globalThis.removeEventListener('pointermove', onPointerMove);
    globalThis.removeEventListener('pointerup', onPointerUp);
    globalThis.removeEventListener('pointercancel', onPointerUp);
    globalThis.removeEventListener('touchmove', onTouchMovePreventScroll);
  }

  function cancelPendingDrag() {
    if (dragState && dragState.holdTimer !== null) {
      globalThis.clearTimeout(dragState.holdTimer);
    }
    cleanupDragListeners();
    dragState = null;
  }

  function activateDrag(clientX, clientY) {
    if (!dragState || dragState.active) return;
    const { cardEl, sourceListEl } = dragState;
    const rect = cardEl.getBoundingClientRect();

    dragState.active = true;
    dragState.offsetX = clientX - rect.left;
    dragState.offsetY = clientY - rect.top;

    const ghost = cardEl.cloneNode(true);
    ghost.classList.add('drag-ghost');
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    ghost.style.top = `${rect.top}px`;
    ghost.style.left = `${rect.left}px`;
    document.body.appendChild(ghost);

    const placeholder = document.createElement('li');
    placeholder.className = 'drop-placeholder';
    placeholder.style.height = `${rect.height}px`;
    placeholder.setAttribute('aria-hidden', 'true');

    sourceListEl.insertBefore(placeholder, cardEl);
    cardEl.remove();

    dragState.ghost = ghost;
    dragState.placeholder = placeholder;
    document.body.classList.add('is-dragging-active');
  }

  function findTargetListForY(clientY) {
    if (dragState.periodScope === 'daily') return containers.taskList;
    const lists = Array.from(containers.todayTimeline.querySelectorAll('.period-task-list'));
    let best = lists[0];
    let bestDist = Infinity;
    for (const ul of lists) {
      const r = ul.getBoundingClientRect();
      if (clientY >= r.top && clientY <= r.bottom) return ul;
      const dist = Math.min(Math.abs(clientY - r.top), Math.abs(clientY - r.bottom));
      if (dist < bestDist) {
        bestDist = dist;
        best = ul;
      }
    }
    return best;
  }

  function onPointerMove(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    dragState.lastX = e.clientX;
    dragState.lastY = e.clientY;

    if (!dragState.active) {
      const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
      if (dragState.isTouch) {
        if (dist > TOUCH_CANCEL_MOVE_PX) cancelPendingDrag();
        return;
      }
      if (dist >= MOUSE_DRAG_THRESHOLD_PX) {
        activateDrag(e.clientX, e.clientY);
      } else {
        return;
      }
    }

    dragState.ghost.style.top = `${e.clientY - dragState.offsetY}px`;
    dragState.ghost.style.left = `${e.clientX - dragState.offsetX}px`;

    const targetUl = findTargetListForY(e.clientY);
    if (!targetUl) return;

    const draggableCards = Array.from(targetUl.children).filter(
      (el) =>
        el.classList.contains('task-card') &&
        !el.classList.contains('prayer-card') &&
        !el.classList.contains('variable-card')
    );

    let insertBeforeEl = null;
    let newIndex = draggableCards.length;

    for (let i = 0; i < draggableCards.length; i += 1) {
      const r = draggableCards[i].getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) {
        insertBeforeEl = draggableCards[i];
        newIndex = i;
        break;
      }
    }

    if (insertBeforeEl) {
      targetUl.insertBefore(dragState.placeholder, insertBeforeEl);
    } else {
      const addCard = targetUl.querySelector('[data-role="add-card"]');
      if (addCard) {
        targetUl.insertBefore(dragState.placeholder, addCard);
      } else {
        targetUl.appendChild(dragState.placeholder);
      }
    }

    dragState.targetPeriod =
      dragState.periodScope === 'daily' ? 'none' : targetUl.dataset.period || 'none';
    dragState.targetIndex = newIndex;
  }

  function onPointerUp(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const wasActive = dragState.active;
    const { taskId, targetPeriod, targetIndex, ghost, placeholder } = dragState;

    cancelPendingDrag();
    document.body.classList.remove('is-dragging-active');
    if (ghost) ghost.remove();
    if (placeholder) placeholder.remove();

    if (wasActive) {
      store.moveNormalTask(taskId, targetPeriod, targetIndex);
      onRender();
    }
  }

  function onCardPointerDown(e, cardEl, taskId, listEl, periodScope) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (store.editingId !== null || store.confirmDeleteId !== null) return;
    if (e.target && e.target.closest(INTERACTIVE_SELECTOR)) return;

    cleanupDragListeners();

    const isTouch = e.pointerType === 'touch';
    dragState = {
      pointerId: e.pointerId,
      isTouch,
      active: false,
      cardEl,
      taskId,
      sourceListEl: listEl,
      periodScope,
      targetPeriod: cardEl.dataset.period || 'none',
      targetIndex: 0,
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
      dragState.holdTimer = globalThis.setTimeout(() => {
        if (dragState && !dragState.active) {
          activateDrag(dragState.lastX, dragState.lastY);
        }
      }, TOUCH_HOLD_DURATION_MS);
    }

    globalThis.addEventListener('pointermove', onPointerMove);
    globalThis.addEventListener('pointerup', onPointerUp);
    globalThis.addEventListener('pointercancel', onPointerUp);
    globalThis.addEventListener('touchmove', onTouchMovePreventScroll, { passive: false });
  }

  function handleNormalTaskKeydown(e, taskId, periodScope) {
    if (!e.altKey) return;
    if (e.target && e.target.closest('input, select, textarea')) return;

    const task = store.tasks.find((t) => t.id === taskId);
    if (!task) return;
    const currentPeriod = task.period || 'none';
    const groupTasks = store.tasks.filter((t) => (t.period || 'none') === currentPeriod);
    const idx = groupTasks.findIndex((t) => t.id === taskId);

    if (e.key === 'ArrowUp' && idx > 0) {
      e.preventDefault();
      store.moveNormalTask(taskId, currentPeriod, idx - 1);
      onRender();
    } else if (e.key === 'ArrowDown' && idx < groupTasks.length - 1) {
      e.preventDefault();
      store.moveNormalTask(taskId, currentPeriod, idx + 1);
      onRender();
    } else if (periodScope === 'today') {
      const pIdx = PERIOD_KEYS.indexOf(currentPeriod);
      if (e.key === 'ArrowUp' && idx === 0 && pIdx > 0) {
        e.preventDefault();
        const prevPeriod = PERIOD_KEYS[pIdx - 1];
        const prevLen = store.tasks.filter((t) => t.period === prevPeriod).length;
        store.moveNormalTask(taskId, prevPeriod, prevLen);
        onRender();
      } else if (e.key === 'ArrowDown' && idx === groupTasks.length - 1 && pIdx < PERIOD_KEYS.length - 1) {
        e.preventDefault();
        store.moveNormalTask(taskId, PERIOD_KEYS[pIdx + 1], 0);
        onRender();
      }
    }
  }

  return { onCardPointerDown, handleNormalTaskKeydown };
}
