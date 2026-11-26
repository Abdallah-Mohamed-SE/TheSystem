/* ==========================================================================
   UI Tab: Daily Tasks (Shows ALL normal tasks with tag chips & global order)
   ========================================================================== */

import { buildAddCard } from '../components/addCard.js';
import { buildNormalTaskCard } from '../components/taskCard.js';

/**
 * Renders the Daily Tasks tab with all normal tasks in one global order.
 * @param {Object} ctx
 */
export function renderDailyTab({ store, dom, dragDrop, onRender }) {
  const allTasks = store.tasks;
  dom.emptyState.hidden = allTasks.length > 0;
  dom.taskList.textContent = '';

  const frag = document.createDocumentFragment();
  allTasks.forEach((task, idx) => {
    frag.appendChild(
      buildNormalTaskCard({
        store,
        task,
        displayIndex: idx,
        listElement: dom.taskList,
        periodScope: 'daily',
        onRender,
        onPointerDown: dragDrop.onCardPointerDown,
        onKeyDown: dragDrop.handleNormalTaskKeydown,
      })
    );
  });
  frag.appendChild(buildAddCard(store, 'none', false, onRender));
  dom.taskList.appendChild(frag);
}
