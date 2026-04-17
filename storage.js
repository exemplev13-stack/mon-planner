/**
 * storage.js — Data layer for the Planner app
 * Manages tasks and ideas via localStorage.
 * All data is serialized as JSON.
 */

// ─── Utilities ────────────────────────────────────────────────────────────────

/** Generate a simple UUID-like unique ID */
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Deep clone an object (avoids mutating stored references) */
function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// ─── Task Store ───────────────────────────────────────────────────────────────

const TASKS_KEY = 'planner_tasks';

const TaskStore = {
  /**
   * Load all tasks from localStorage.
   * @returns {Task[]}
   */
  getAll() {
    try {
      return JSON.parse(localStorage.getItem(TASKS_KEY)) || [];
    } catch {
      return [];
    }
  },

  /** Persist the full tasks array */
  _save(tasks) {
    localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  },

  /**
   * Add a new task.
   * @param {{ title: string, date: string, priority: 'high'|'medium'|'low', category: 'work'|'personal'|'study', notes?: string }} data
   * @returns {Task}
   */
  add(data) {
    const tasks = this.getAll();
    const task = {
      id: generateId(),
      title: data.title,
      date: data.date,           // ISO date string YYYY-MM-DD
      priority: data.priority || 'medium',
      category: data.category || 'personal',
      notes: data.notes || '',
      status: 'pending',         // 'pending' | 'done'
      order: tasks.length,
      createdAt: new Date().toISOString(),
    };
    tasks.push(task);
    this._save(tasks);
    return clone(task);
  },

  /**
   * Get tasks for a specific date (YYYY-MM-DD).
   * @param {string} date
   * @returns {Task[]}
   */
  getByDate(date) {
    return this.getAll().filter(t => t.date === date);
  },

  /**
   * Get tasks for a date range [startDate, endDate] inclusive.
   * @param {string} start
   * @param {string} end
   * @returns {Task[]}
   */
  getByRange(start, end) {
    return this.getAll().filter(t => t.date >= start && t.date <= end);
  },

  /**
   * Update an existing task by ID.
   * @param {string} id
   * @param {Partial<Task>} updates
   * @returns {Task|null}
   */
  update(id, updates) {
    const tasks = this.getAll();
    const idx = tasks.findIndex(t => t.id === id);
    if (idx === -1) return null;
    tasks[idx] = { ...tasks[idx], ...updates, updatedAt: new Date().toISOString() };
    this._save(tasks);
    return clone(tasks[idx]);
  },

  /**
   * Toggle task status between 'pending' and 'done'.
   * @param {string} id
   * @returns {Task|null}
   */
  toggleStatus(id) {
    const tasks = this.getAll();
    const task = tasks.find(t => t.id === id);
    if (!task) return null;
    return this.update(id, { status: task.status === 'done' ? 'pending' : 'done' });
  },

  /**
   * Delete a task by ID.
   * @param {string} id
   * @returns {boolean}
   */
  delete(id) {
    const tasks = this.getAll();
    const filtered = tasks.filter(t => t.id !== id);
    if (filtered.length === tasks.length) return false;
    this._save(filtered);
    return true;
  },

  /**
   * Reorder tasks (drag & drop). Saves new order array.
   * @param {string[]} orderedIds
   */
  reorder(orderedIds) {
    const tasks = this.getAll();
    const map = Object.fromEntries(tasks.map(t => [t.id, t]));
    const reordered = orderedIds.map((id, i) => {
      if (map[id]) map[id].order = i;
      return map[id];
    }).filter(Boolean);
    // Keep tasks not in the ordered list at the end
    const rest = tasks.filter(t => !orderedIds.includes(t.id));
    this._save([...reordered, ...rest]);
  },
};

// ─── Idea Store ───────────────────────────────────────────────────────────────

const IDEAS_KEY = 'planner_ideas';

const IdeaStore = {
  getAll() {
    try {
      return JSON.parse(localStorage.getItem(IDEAS_KEY)) || [];
    } catch {
      return [];
    }
  },

  _save(ideas) {
    localStorage.setItem(IDEAS_KEY, JSON.stringify(ideas));
  },

  /**
   * Add or auto-save an idea.
   * @param {{ content: string, date?: string }} data
   * @returns {Idea}
   */
  add(data) {
    const ideas = this.getAll();
    const today = new Date().toISOString().slice(0, 10);
    const idea = {
      id: generateId(),
      content: data.content,
      date: data.date || today,
      createdAt: new Date().toISOString(),
    };
    ideas.push(idea);
    this._save(ideas);
    return clone(idea);
  },

  getByDate(date) {
    return this.getAll().filter(i => i.date === date);
  },

  update(id, updates) {
    const ideas = this.getAll();
    const idx = ideas.findIndex(i => i.id === id);
    if (idx === -1) return null;
    ideas[idx] = { ...ideas[idx], ...updates, updatedAt: new Date().toISOString() };
    this._save(ideas);
    return clone(ideas[idx]);
  },

  delete(id) {
    const ideas = this.getAll();
    const filtered = ideas.filter(i => i.id !== id);
    if (filtered.length === ideas.length) return false;
    this._save(filtered);
    return true;
  },
};

// ─── Settings Store ───────────────────────────────────────────────────────────

const SETTINGS_KEY = 'planner_settings';

const SettingsStore = {
  get() {
    try {
      return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
    } catch {
      return {};
    }
  },
  set(updates) {
    const current = this.get();
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...current, ...updates }));
  },
};
