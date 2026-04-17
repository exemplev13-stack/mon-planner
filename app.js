/**
 * app.js — Main application logic for the Planner app
 * Modules: Router, Calendar, Tasks, Ideas, Focus/Pomodoro, Notifications, DnD
 */

// ═══════════════════════════════════════════════════════════════
// ─── UTILITIES ──────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

/** Format a Date object to YYYY-MM-DD */
function toISODate(d) {
  return d.toISOString().slice(0, 10);
}

/** Format YYYY-MM-DD to a readable string */
function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Get week start (Monday) for a given date */
function getWeekStart(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  d.setDate(d.getDate() + diff);
  return d;
}

/** Add days to a Date and return new Date */
function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

/** Debounce helper */
function debounce(fn, delay) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
}

/** Show a toast notification */
function showToast(msg, type = 'success') {
  const icons = { success: '✅', error: '❌', info: '💡' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="toast-icon">${icons[type] || '💬'}</span><span>${msg}</span>`;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

// ═══════════════════════════════════════════════════════════════
// ─── ROUTER ─────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

const Router = (() => {
  const views = ['calendar', 'tasks', 'ideas', 'focus'];
  let current = 'calendar';

  const viewTitles = {
    calendar: '📅 Calendrier',
    tasks:    '✅ Mes Tâches',
    ideas:    '🧠 Bloc d\'Idées',
    focus:    '🎯 Mode Focus',
  };

  function navigate(view) {
    if (!views.includes(view)) return;
    current = view;
    views.forEach(v => {
      document.getElementById(`view-${v}`).classList.toggle('active', v === view);
      document.getElementById(`nav-${v}`)?.classList.toggle('active', v === view);
    });
    document.getElementById('topbar-title').textContent = viewTitles[view];
    if (view === 'tasks')    Tasks.render();
    if (view === 'calendar') CalendarModule.render();
    if (view === 'ideas')    Ideas.render();
    if (view === 'focus')    Focus.render();
  }

  function init() {
    views.forEach(v => {
      document.getElementById(`nav-${v}`)?.addEventListener('click', () => {
        navigate(v);
        closeSidebar();
      });
    });
    navigate('calendar');
  }

  return { init, navigate, getCurrent: () => current };
})();

// ═══════════════════════════════════════════════════════════════
// ─── CALENDAR MODULE ─────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

const CalendarModule = (() => {
  let viewMode = 'month';   // 'month' | 'week'
  let currentDate = new Date();
  let selectedDate = toISODate(new Date());

  const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  const MONTHS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];

  function render() {
    updateHeader();
    if (viewMode === 'month') renderMonth();
    else renderWeek();
    renderDayPanel();
  }

  function updateHeader() {
    if (viewMode === 'month') {
      document.getElementById('cal-period').textContent =
        `${MONTHS[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
    } else {
      const ws = getWeekStart(currentDate);
      const we = addDays(ws, 6);
      document.getElementById('cal-period').textContent =
        `Semaine du ${ws.getDate()} ${MONTHS[ws.getMonth()].slice(0,3)} — ${we.getDate()} ${MONTHS[we.getMonth()].slice(0,3)} ${we.getFullYear()}`;
    }
  }

  function renderMonth() {
    const grid = document.getElementById('cal-grid');
    grid.innerHTML = '';
    // BUG FIX #1 — restore the CSS grid class (week mode removes it)
    grid.className = 'cal-grid';
    const today = toISODate(new Date());
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    // Weekday headers
    WEEKDAYS_SHORT.forEach(d => {
      const el = document.createElement('div');
      el.className = 'cal-weekday';
      el.textContent = d;
      grid.appendChild(el);
    });

    // First day of month (adjusted to Monday-start)
    const firstDay = new Date(year, month, 1);
    let startOffset = firstDay.getDay() - 1;
    if (startOffset < 0) startOffset = 6;

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrev  = new Date(year, month, 0).getDate();

    // BUG FIX #4 — avoid date overflow when startOffset === 0
    // Build rangeStart safely: first visible cell is (daysInPrev - startOffset + 1) of previous month
    // When startOffset=0 we don't show any prev-month cells, so clamp to month start
    const rangeStart = startOffset > 0
      ? toISODate(new Date(year, month - 1, daysInPrev - startOffset + 1))
      : toISODate(new Date(year, month, 1));
    const rangeEnd   = toISODate(new Date(year, month + 1, 14));
    const tasks = TaskStore.getByRange(rangeStart, rangeEnd);
    const tasksByDate = {};
    tasks.forEach(t => {
      if (!tasksByDate[t.date]) tasksByDate[t.date] = [];
      tasksByDate[t.date].push(t);
    });

    // Previous month days
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = toISODate(new Date(year, month - 1, daysInPrev - i));
      grid.appendChild(makeDayCell(d, true, today, tasksByDate));
    }
    // Current month
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = toISODate(new Date(year, month, d));
      grid.appendChild(makeDayCell(dateStr, false, today, tasksByDate));
    }
    // Next month fill
    const total = startOffset + daysInMonth;
    const rows  = Math.ceil(total / 7);
    const cells = rows * 7;
    for (let d = 1; d <= cells - total; d++) {
      const dateStr = toISODate(new Date(year, month + 1, d));
      grid.appendChild(makeDayCell(dateStr, true, today, tasksByDate));
    }
  }

  function makeDayCell(dateStr, otherMonth, today, tasksByDate) {
    const el = document.createElement('div');
    el.className = 'cal-day';
    if (otherMonth)         el.classList.add('other-month');
    if (dateStr === today)  el.classList.add('today');
    if (dateStr === selectedDate) el.classList.add('selected');

    const num = document.createElement('div');
    num.className = 'cal-day-num';
    num.textContent = parseInt(dateStr.slice(8));
    el.appendChild(num);

    const dots = document.createElement('div');
    dots.className = 'cal-day-tasks';
    const dayTasks = (tasksByDate[dateStr] || []).slice(0, 3);
    dayTasks.forEach(t => {
      const dot = document.createElement('div');
      dot.className = `cal-task-dot ${t.priority}`;
      dot.textContent = t.title;
      dots.appendChild(dot);
    });
    if ((tasksByDate[dateStr] || []).length > 3) {
      const more = document.createElement('div');
      more.className = 'cal-task-dot medium';
      more.textContent = `+${(tasksByDate[dateStr] || []).length - 3} plus`;
      dots.appendChild(more);
    }
    el.appendChild(dots);

    el.addEventListener('click', () => {
      selectedDate = dateStr;
      render();
    });
    return el;
  }

  function renderWeek() {
    const grid = document.getElementById('cal-grid');
    grid.innerHTML = '';
    // BUG FIX #1 — remove the 7-col CSS grid class; the week-grid div handles its own layout
    grid.className = '';
    grid.style.display = 'block';
    const today = toISODate(new Date());
    const ws = getWeekStart(currentDate);

    // Get all tasks for the week
    const end = toISODate(addDays(ws, 6));
    const tasks = TaskStore.getByRange(toISODate(ws), end);
    const tasksByDate = {};
    tasks.forEach(t => {
      if (!tasksByDate[t.date]) tasksByDate[t.date] = [];
      tasksByDate[t.date].push(t);
    });

    const weekGrid = document.createElement('div');
    weekGrid.className = 'week-grid';

    for (let i = 0; i < 7; i++) {
      const d    = addDays(ws, i);
      const dStr = toISODate(d);
      const col  = document.createElement('div');
      col.className = 'week-day-col';
      if (dStr === today)        col.classList.add('today');
      if (dStr === selectedDate) col.classList.add('selected');

      // BUG FIX #7 — escape task titles in week view
      col.innerHTML = `
        <div class="wdc-name">${WEEKDAYS_SHORT[i]}</div>
        <div class="wdc-num">${d.getDate()}</div>
        <div class="wdc-tasks">
          ${(tasksByDate[dStr] || []).map(t =>
            `<div class="wdc-task ${t.status === 'done' ? 'done' : ''}" title="${escHtml(t.title)}">${escHtml(t.title)}</div>`
          ).join('')}
        </div>`;
      col.addEventListener('click', () => { selectedDate = dStr; render(); });
      weekGrid.appendChild(col);
    }
    grid.appendChild(weekGrid);
  }

  function renderDayPanel() {
    const panel = document.getElementById('day-tasks-panel');
    const tasks = TaskStore.getByDate(selectedDate)
      .sort((a, b) => a.order - b.order);

    panel.innerHTML = `
      <h3>📋 ${formatDate(selectedDate)} — ${tasks.length} tâche${tasks.length !== 1 ? 's' : ''}</h3>
      ${tasks.length === 0
        ? `<div class="empty-state"><div class="empty-state-icon">🗓️</div><p>Aucune tâche ce jour-là.<br>Cliquez sur "+ Tâche" pour en créer une.</p></div>`
        : tasks.map(t => miniTaskCard(t)).join('')
      }
      <button class="btn btn-primary btn-sm" id="cal-add-task" style="margin-top:0.75rem">
        ＋ Ajouter une tâche pour ce jour
      </button>`;

    panel.querySelectorAll('[data-toggle]').forEach(el => {
      el.addEventListener('click', () => {
        TaskStore.toggleStatus(el.dataset.toggle);
        render();
        Tasks.render();
        updateStats();
      });
    });
    panel.querySelectorAll('[data-delete]').forEach(el => {
      el.addEventListener('click', () => {
        if (confirm('Supprimer cette tâche ?')) {
          TaskStore.delete(el.dataset.delete);
          render();
          Tasks.render();
          updateStats();
          showToast('Tâche supprimée', 'success');
        }
      });
    });
    document.getElementById('cal-add-task').addEventListener('click', () => {
      TaskModal.open(null, selectedDate);
    });
  }

  function miniTaskCard(t) {
    // BUG FIX #7 — use escHtml + labelPriority/labelCategory for safe rendering
    return `
      <div class="task-card ${t.priority} ${t.status}" style="margin-bottom:0.4rem">
        <div class="task-check" data-toggle="${t.id}">${t.status === 'done' ? '✓' : ''}</div>
        <div class="task-body">
          <div class="task-title">${escHtml(t.title)}</div>
          <div class="task-meta">
            <span class="badge badge-${t.priority}">${labelPriority(t.priority)}</span>
            <span class="badge badge-${t.category}">${labelCategory(t.category)}</span>
          </div>
        </div>
        <div class="task-actions">
          <button class="btn btn-icon btn-sm" data-delete="${t.id}" title="Supprimer">🗑️</button>
        </div>
      </div>`;
  }

  function navigate(dir) {
    if (viewMode === 'month') {
      currentDate.setMonth(currentDate.getMonth() + dir);
    } else {
      currentDate = addDays(currentDate, dir * 7);
    }
    render();
  }

  function setViewMode(mode) {
    viewMode = mode;
    document.querySelectorAll('.cal-view-toggle button').forEach(b => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
    render();
  }

  function init() {
    document.getElementById('cal-prev').addEventListener('click', () => navigate(-1));
    document.getElementById('cal-next').addEventListener('click', () => navigate(1));
    document.getElementById('cal-today').addEventListener('click', () => {
      currentDate = new Date();
      selectedDate = toISODate(new Date());
      render();
    });
    document.querySelectorAll('.cal-view-toggle button').forEach(b => {
      b.addEventListener('click', () => setViewMode(b.dataset.mode));
    });
  }

  return { init, render, getSelectedDate: () => selectedDate };
})();

// ═══════════════════════════════════════════════════════════════
// ─── TASK MODAL ──────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

const TaskModal = (() => {
  let editingId = null;

  function open(task = null, defaultDate = null) {
    editingId = task ? task.id : null;
    const form = document.getElementById('task-form');
    form.querySelector('#tf-title').value    = task?.title    || '';
    form.querySelector('#tf-date').value     = task?.date     || defaultDate || toISODate(new Date());
    form.querySelector('#tf-priority').value = task?.priority || 'medium';
    form.querySelector('#tf-category').value = task?.category || 'personal';
    form.querySelector('#tf-notes').value    = task?.notes    || '';
    document.querySelector('#task-modal .modal-header h3').textContent =
      task ? '✏️ Modifier la tâche' : '➕ Nouvelle tâche';
    document.getElementById('task-modal').classList.add('open');
    form.querySelector('#tf-title').focus();
  }

  function close() {
    document.getElementById('task-modal').classList.remove('open');
    editingId = null;
  }

  function save() {
    const title    = document.getElementById('tf-title').value.trim();
    const date     = document.getElementById('tf-date').value;
    const priority = document.getElementById('tf-priority').value;
    const category = document.getElementById('tf-category').value;
    const notes    = document.getElementById('tf-notes').value.trim();

    if (!title) { showToast('Le titre est requis', 'error'); return; }
    if (!date)  { showToast('La date est requise', 'error'); return; }

    if (editingId) {
      TaskStore.update(editingId, { title, date, priority, category, notes });
      showToast('Tâche mise à jour ✨');
    } else {
      TaskStore.add({ title, date, priority, category, notes });
      showToast('Tâche ajoutée ✅');
    }
    close();
    Tasks.render();
    CalendarModule.render();
    updateStats();
  }

  function init() {
    document.getElementById('btn-add-task').addEventListener('click', () => open());
    document.getElementById('task-modal-close').addEventListener('click', close);
    document.getElementById('task-modal-cancel').addEventListener('click', close);
    document.getElementById('task-modal-save').addEventListener('click', save);
    document.getElementById('task-modal').addEventListener('click', e => {
      if (e.target === e.currentTarget) close();
    });
    document.getElementById('task-form').addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey && e.target.tagName !== 'TEXTAREA') {
        e.preventDefault();
        save();
      }
    });
  }

  return { init, open, close };
})();

// ═══════════════════════════════════════════════════════════════
// ─── TASKS MODULE ────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

const Tasks = (() => {
  let filterStatus   = 'all';   // 'all' | 'pending' | 'done'
  let filterCategory = 'all';   // 'all' | 'work' | 'personal' | 'study'
  let filterPeriod   = 'all';   // 'all' | 'today' | 'week'
  let searchQuery    = '';

  // Drag & Drop state
  let dragSrcId = null;

  function getFilteredTasks() {
    let tasks = TaskStore.getAll();
    const today = toISODate(new Date());
    const weekEnd = toISODate(addDays(new Date(), 7));

    if (filterPeriod === 'today') tasks = tasks.filter(t => t.date === today);
    if (filterPeriod === 'week')  tasks = tasks.filter(t => t.date >= today && t.date <= weekEnd);
    if (filterStatus !== 'all')   tasks = tasks.filter(t => t.status === filterStatus);
    if (filterCategory !== 'all') tasks = tasks.filter(t => t.category === filterCategory);
    if (searchQuery)              tasks = tasks.filter(t =>
      t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.notes?.toLowerCase().includes(searchQuery.toLowerCase())
    );
    return tasks.sort((a, b) => {
      const pri = { high: 0, medium: 1, low: 2 };
      if (pri[a.priority] !== pri[b.priority]) return pri[a.priority] - pri[b.priority];
      return (a.order || 0) - (b.order || 0);
    });
  }

  function render() {
    const tasks = getFilteredTasks();
    const list  = document.getElementById('task-list');

    if (tasks.length === 0) {
      list.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">📋</div>
          <p>Aucune tâche trouvée.<br>Cliquez sur "＋ Nouvelle tâche" pour commencer.</p>
        </div>`;
      return;
    }

    list.innerHTML = tasks.map(t => `
      <div class="task-card ${t.priority} ${t.status}" draggable="true" data-id="${t.id}">
        <span class="drag-handle" title="Réorganiser">⠿</span>
        <div class="task-check" data-toggle="${t.id}">${t.status === 'done' ? '✓' : ''}</div>
        <div class="task-body">
          <div class="task-title">${escHtml(t.title)}</div>
          <div class="task-meta">
            <span class="task-date">${formatDate(t.date)}</span>
            <span class="badge badge-${t.priority}">${labelPriority(t.priority)}</span>
            <span class="badge badge-${t.category}">${labelCategory(t.category)}</span>
          </div>
          ${t.notes ? `<div class="task-date" style="margin-top:0.2rem;color:var(--text-muted);font-size:0.72rem">${escHtml(t.notes).slice(0,80)}${t.notes.length > 80 ? '…' : ''}</div>` : ''}
        </div>
        <div class="task-actions">
          <button class="btn btn-icon btn-sm" data-edit="${t.id}" title="Modifier">✏️</button>
          <button class="btn btn-icon btn-sm" data-focus="${t.id}" title="Mode focus">🎯</button>
          <button class="btn btn-icon btn-sm btn-danger" data-delete="${t.id}" title="Supprimer">🗑️</button>
        </div>
      </div>`).join('');

    bindTaskEvents(list);
  }

  function bindTaskEvents(list) {
    list.querySelectorAll('[data-toggle]').forEach(el => {
      el.addEventListener('click', () => {
        TaskStore.toggleStatus(el.dataset.toggle);
        render(); CalendarModule.render(); updateStats();
      });
    });
    list.querySelectorAll('[data-edit]').forEach(el => {
      el.addEventListener('click', () => {
        const t = TaskStore.getAll().find(x => x.id === el.dataset.edit);
        if (t) TaskModal.open(t);
      });
    });
    list.querySelectorAll('[data-delete]').forEach(el => {
      el.addEventListener('click', () => {
        if (confirm('Supprimer cette tâche définitivement ?')) {
          TaskStore.delete(el.dataset.delete);
          render(); CalendarModule.render(); updateStats();
          showToast('Tâche supprimée');
        }
      });
    });
    list.querySelectorAll('[data-focus]').forEach(el => {
      el.addEventListener('click', () => {
        Router.navigate('focus');
        Focus.setTask(el.dataset.focus);
      });
    });
    // DnD
    list.querySelectorAll('.task-card').forEach(card => {
      card.addEventListener('dragstart', e => {
        dragSrcId = card.dataset.id;
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
      });
      card.addEventListener('dragend', () => card.classList.remove('dragging'));
      card.addEventListener('dragover', e => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        list.querySelectorAll('.task-card').forEach(c => c.classList.remove('drag-over'));
        card.classList.add('drag-over');
      });
      card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
      card.addEventListener('drop', e => {
        e.preventDefault();
        card.classList.remove('drag-over');
        if (!dragSrcId || dragSrcId === card.dataset.id) return;
        const cards = [...list.querySelectorAll('.task-card')];
        const ids   = cards.map(c => c.dataset.id);
        const fromIdx = ids.indexOf(dragSrcId);
        const toIdx   = ids.indexOf(card.dataset.id);
        ids.splice(fromIdx, 1);
        ids.splice(toIdx, 0, dragSrcId);
        TaskStore.reorder(ids);
        render();
        showToast('Ordre mis à jour');
      });
    });
  }

  function setFilter(type, value) {
    if (type === 'status')   filterStatus   = value;
    if (type === 'category') filterCategory = value;
    if (type === 'period')   filterPeriod   = value;
    // Update active filter buttons
    document.querySelectorAll(`[data-filter-${type}]`).forEach(b => {
      b.classList.toggle('active', b.dataset[`filter${capitalize(type)}`] === value);
    });
    render();
  }

  function init() {
    // Filter buttons
    document.querySelectorAll('[data-filter-status]').forEach(b => {
      b.addEventListener('click', () => setFilter('status', b.dataset.filterStatus));
    });
    document.querySelectorAll('[data-filter-category]').forEach(b => {
      b.addEventListener('click', () => setFilter('category', b.dataset.filterCategory));
    });
    document.querySelectorAll('[data-filter-period]').forEach(b => {
      b.addEventListener('click', () => setFilter('period', b.dataset.filterPeriod));
    });
    // Search
    document.getElementById('task-search').addEventListener('input', e => {
      searchQuery = e.target.value;
      render();
    });
  }

  return { init, render };
})();

// ═══════════════════════════════════════════════════════════════
// ─── IDEAS MODULE ────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

const Ideas = (() => {
  let autoSaveTimer = null;
  const DRAFT_KEY = 'planner_idea_draft';

  function render() {
    renderList();
    // Restore draft
    const draft = localStorage.getItem(DRAFT_KEY) || '';
    document.getElementById('idea-input').value = draft;
  }

  function renderList() {
    const all   = IdeaStore.getAll().reverse();
    const list  = document.getElementById('ideas-list');
    if (all.length === 0) {
      list.innerHTML = `<div class="empty-state"><div class="empty-state-icon">💡</div><p>Pas encore d'idées. Écrivez la vôtre !</p></div>`;
      return;
    }
    list.innerHTML = all.map(i => `
      <div class="idea-card">
        <div class="idea-card-date">📅 ${formatDate(i.date)} · ${new Date(i.createdAt).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}</div>
        <div class="idea-card-content">${escHtml(i.content)}</div>
        <button class="idea-card-del" data-del="${i.id}" title="Supprimer">✕</button>
      </div>`).join('');
    list.querySelectorAll('[data-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        IdeaStore.delete(btn.dataset.del);
        renderList();
        showToast('Idée supprimée');
      });
    });
  }

  function saveIdea() {
    const content = document.getElementById('idea-input').value.trim();
    if (!content) { showToast('Écrivez quelque chose d\'abord !', 'error'); return; }
    IdeaStore.add({ content });
    document.getElementById('idea-input').value = '';
    localStorage.removeItem(DRAFT_KEY);
    renderList();
    showToast('Idée sauvegardée 💡');
    // BUG FIX #8 — reset status to neutral after saving (not "saved" state)
    const el = document.getElementById('auto-save-status');
    el.textContent = '✏️ Brouillon';
    el.classList.remove('saved');
  }

  function updateAutoSaveUI(saving) {
    const el = document.getElementById('auto-save-status');
    if (saving) {
      el.textContent = '⏳ Brouillon...';
      el.classList.remove('saved');
    } else {
      el.textContent = '✅ Brouillon sauvegardé';
      el.classList.add('saved');
    }
  }

  function init() {
    document.getElementById('idea-input').addEventListener('input', e => {
      localStorage.setItem(DRAFT_KEY, e.target.value);
      updateAutoSaveUI(true);
      clearTimeout(autoSaveTimer);
      autoSaveTimer = setTimeout(() => updateAutoSaveUI(false), 1200);
    });
    document.getElementById('btn-save-idea').addEventListener('click', saveIdea);
  }

  return { init, render };
})();

// ═══════════════════════════════════════════════════════════════
// ─── FOCUS / POMODORO MODULE ─────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

const Focus = (() => {
  let currentTaskId = null;
  let timer         = null;
  let timeLeft      = 25 * 60;  // seconds
  let totalTime     = 25 * 60;
  let isRunning     = false;
  let isBreak       = false;
  let sessions      = 0;

  // SVG ring circumference: 2π × 110 ≈ 691
  const CIRCUM = 2 * Math.PI * 110;

  function render() {
    // BUG FIX #5 — populateSelect must preserve currentTaskId selection
    const savedTaskId = currentTaskId;
    populateSelect();
    currentTaskId = savedTaskId;
    // Restore selection in the <select> element after repopulating
    const sel = document.getElementById('focus-task-select');
    if (sel && currentTaskId) sel.value = currentTaskId;
    updateTimerDisplay();
    updateActiveTask();
  }

  function populateSelect() {
    const sel = document.getElementById('focus-task-select');
    const tasks = TaskStore.getAll().filter(t => t.status !== 'done');
    sel.innerHTML = `<option value="">— Choisir une tâche —</option>` +
      tasks.map(t => `<option value="${t.id}" ${t.id === currentTaskId ? 'selected' : ''}>${escHtml(t.title)} (${formatDate(t.date)})</option>`).join('');
  }

  function setTask(id) {
    currentTaskId = id;
    const sel = document.getElementById('focus-task-select');
    if (sel) sel.value = id;
    updateActiveTask();
  }

  function updateActiveTask() {
    const box = document.getElementById('focus-active-task');
    if (!currentTaskId) { box.classList.remove('show'); return; }
    const t = TaskStore.getAll().find(x => x.id === currentTaskId);
    if (!t) { box.classList.remove('show'); return; }
    box.classList.add('show');
    box.innerHTML = `<h4>🎯 ${escHtml(t.title)}</h4><p>${t.category} · ${labelPriority(t.priority)} priorité · ${formatDate(t.date)}</p>`;
  }

  function startTimer() {
    if (isRunning) return;
    isRunning = true;
    document.getElementById('pom-start').disabled = true;
    document.getElementById('pom-pause').disabled = false;
    timer = setInterval(tick, 1000);
  }

  function pauseTimer() {
    clearInterval(timer); isRunning = false;
    document.getElementById('pom-start').disabled = false;
    document.getElementById('pom-pause').disabled = true;
  }

  function resetTimer() {
    clearInterval(timer); isRunning = false;
    isBreak = false;
    timeLeft = totalTime = getWorkMinutes() * 60;
    document.getElementById('pom-start').disabled = false;
    document.getElementById('pom-pause').disabled = true;
    document.getElementById('pom-mode').textContent = 'Travail';
    updateTimerDisplay();
  }

  function tick() {
    if (timeLeft <= 0) {
      clearInterval(timer); isRunning = false;
      handlePhaseEnd();
      return;
    }
    timeLeft--;
    updateTimerDisplay();
  }

  function handlePhaseEnd() {
    // BUG FIX #2 — increment sessions when a WORK session ends (before toggling isBreak)
    if (!isBreak) sessions++;
    Notifications.send(
      isBreak ? '☕ Pause terminée !' : '🎉 Session terminée !',
      isBreak ? 'Retour au travail !' : `Bravo ! Prenez une pause de ${getBreakMinutes()} min.`
    );
    isBreak = !isBreak;
    totalTime = (isBreak ? getBreakMinutes() : getWorkMinutes()) * 60;
    timeLeft  = totalTime;
    document.getElementById('pom-mode').textContent = isBreak ? 'Pause ☕' : 'Travail';
    document.getElementById('pom-sessions').textContent = `Sessions complétées : ${sessions}`;
    updateTimerDisplay();
    // Auto-start next phase
    startTimer();
  }

  function updateTimerDisplay() {
    const m = String(Math.floor(timeLeft / 60)).padStart(2, '0');
    const s = String(timeLeft % 60).padStart(2, '0');
    document.getElementById('pom-time').textContent = `${m}:${s}`;
    // Ring progress
    const ratio  = totalTime > 0 ? timeLeft / totalTime : 1;
    const offset = CIRCUM * (1 - ratio);
    document.getElementById('pom-arc').style.strokeDashoffset = offset;
  }

  function getWorkMinutes() {
    return parseInt(document.getElementById('pom-work')?.value  || 25);
  }
  function getBreakMinutes() {
    return parseInt(document.getElementById('pom-break')?.value || 5);
  }

  function init() {
    document.getElementById('pom-start').addEventListener('click', startTimer);
    document.getElementById('pom-pause').addEventListener('click', pauseTimer);
    document.getElementById('pom-reset').addEventListener('click', resetTimer);
    document.getElementById('focus-task-select').addEventListener('change', e => {
      setTask(e.target.value);
    });
    document.getElementById('pom-work').addEventListener('change', () => {
      if (!isRunning && !isBreak) resetTimer();
    });
  }

  return { init, render, setTask };
})();

// ═══════════════════════════════════════════════════════════════
// ─── NOTIFICATIONS ───────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

const Notifications = {
  async requestPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
  },
  send(title, body) {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body, icon: 'icons/icon-192.png' });
    }
  },
};

// ═══════════════════════════════════════════════════════════════
// ─── STATS ───────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

function updateStats() {
  const all     = TaskStore.getAll();
  const today   = toISODate(new Date());
  const done    = all.filter(t => t.status === 'done').length;
  const pending = all.filter(t => t.status === 'pending').length;
  const todayT  = all.filter(t => t.date === today).length;

  document.getElementById('stat-total').textContent   = all.length;
  document.getElementById('stat-done').textContent    = done;
  document.getElementById('stat-pending').textContent = pending;
  document.getElementById('stat-today').textContent   = todayT;
}

// ═══════════════════════════════════════════════════════════════
// ─── SIDEBAR & MOBILE ────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

function openSidebar() {
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('sidebar-overlay').classList.add('show');
}
function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebar-overlay').classList.remove('show');
}

// ═══════════════════════════════════════════════════════════════
// ─── HELPERS ─────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

function labelPriority(p) {
  return { high: '🔴 Haute', medium: '🟡 Moyenne', low: '🟢 Basse' }[p] || p;
}
function labelCategory(c) {
  return { work: '💼 Travail', personal: '👤 Personnel', study: '📚 Études' }[c] || c;
}

// ─── Update sidebar date ──────────────────────────────────────────
function updateSidebarDate() {
  const now = new Date();
  document.getElementById('sd-day').textContent = now.getDate();
  document.getElementById('sd-month').textContent = now.toLocaleDateString('fr-FR', { weekday: 'long', month: 'long', year: 'numeric' });
}

// ═══════════════════════════════════════════════════════════════
// ─── SERVICE WORKER (PWA) ────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js')
      .then(() => console.log('Service Worker registered'))
      .catch(err => console.warn('SW registration failed:', err));
  }
}

// ═══════════════════════════════════════════════════════════════
// ─── INIT ────────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
  // Sidebar mobile
  document.getElementById('burger').addEventListener('click', openSidebar);
  document.getElementById('sidebar-overlay').addEventListener('click', closeSidebar);

  // Initialize all modules
  Router.init();
  CalendarModule.init();
  TaskModal.init();
  Tasks.init();
  Ideas.init();
  Focus.init();

  updateSidebarDate();
  updateStats();

  // Request notification permission
  Notifications.requestPermission();

  // PWA
  registerServiceWorker();
});
