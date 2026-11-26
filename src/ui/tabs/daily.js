/* ==========================================================================
   UI Tab: Daily Tasks (period === 'none')
   ========================================================================== */

import { buildAddCard } from '../components/addCard.js';
import { buildNormalTaskCard } from '../components/taskCard.js';

/**
 * Renders the Daily Tasks tab.
 * @param {Object} ctx
 */
export function renderDailyTab({ store, dom, dragDrop, onRender }) {
  const dailyTasks = store.tasks.filter((t) => (t.period || 'none') === 'none');
  dom.emptyState.hidden = dailyTasks.length > 0;
  dom.taskList.textContent = '';

  const frag = document.createDocumentFragment();
  dailyTasks.forEach((task, idx) => {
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
