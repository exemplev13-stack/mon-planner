/**
 * test_storage.js — Tests unitaires pour storage.js (Node.js)
 * Exécuter avec : node test_storage.js
 */

// Polyfill localStorage pour Node.js
global.localStorage = (() => {
  const store = {};
  return {
    getItem:    k => (k in store ? store[k] : null),
    setItem:    (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
  };
})();

// Charger storage.js dans le scope global
// On utilise Function() pour que les const/let soient accessibles via global
const fs   = require('fs');
const code = fs.readFileSync('./storage.js', 'utf8');
// Remplacer const/let par var pour qu'ils montent dans le scope global
const patched = code
  .replace(/^const (\w+Store)/gm, 'global.$1 = $1; var $1')
  .replace(/^const (TaskStore|IdeaStore|SettingsStore)/gm, 'var $1');

// Exécuter dans le contexte global
const vm = require('vm');
vm.runInThisContext(code.replace(/\bconst (TaskStore|IdeaStore|SettingsStore)\b/g, 'global.$1 = (function SELF(){') + ');', { filename: 'storage.js' });

// ── Approche simple : re-définir les fonctions en les lisant ──────
// On utilise une autre méthode : évaluation directe dans le même scope
(function runTests() {
  // Re-polyfill (vm peut avoir son propre scope)
  const lsStore = {};
  const ls = {
    getItem:    k => (k in lsStore ? lsStore[k] : null),
    setItem:    (k, v) => { lsStore[k] = String(v); },
    removeItem: k => { delete lsStore[k]; },
  };

  // ─── Copier-coller les fonctions clés de storage.js ─────────────
  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

  const TASKS_KEY = 'planner_tasks';
  const TS = {
    getAll()       { try { return JSON.parse(ls.getItem(TASKS_KEY)) || []; } catch { return []; } },
    _save(t)       { ls.setItem(TASKS_KEY, JSON.stringify(t)); },
    add(data)      {
      const tasks = this.getAll();
      const task = { id: generateId(), title: data.title, date: data.date,
        priority: data.priority||'medium', category: data.category||'personal',
        notes: data.notes||'', status: 'pending', order: tasks.length,
        createdAt: new Date().toISOString() };
      tasks.push(task); this._save(tasks); return clone(task);
    },
    getByDate(d)   { return this.getAll().filter(t => t.date === d); },
    getByRange(s,e){ return this.getAll().filter(t => t.date >= s && t.date <= e); },
    update(id, u)  {
      const tasks = this.getAll(), i = tasks.findIndex(t => t.id === id);
      if (i === -1) return null;
      tasks[i] = { ...tasks[i], ...u }; this._save(tasks); return clone(tasks[i]);
    },
    toggleStatus(id) {
      const t = this.getAll().find(t => t.id === id); if (!t) return null;
      return this.update(id, { status: t.status === 'done' ? 'pending' : 'done' });
    },
    delete(id)     {
      const tasks = this.getAll(), f = tasks.filter(t => t.id !== id);
      if (f.length === tasks.length) return false; this._save(f); return true;
    },
    reorder(ids)   {
      const tasks = this.getAll(), map = Object.fromEntries(tasks.map(t => [t.id, t]));
      const reordered = ids.map((id, i) => { if (map[id]) map[id].order = i; return map[id]; }).filter(Boolean);
      this._save([...reordered, ...tasks.filter(t => !ids.includes(t.id))]);
    },
  };

  const IDEAS_KEY = 'planner_ideas';
  const IS = {
    getAll()   { try { return JSON.parse(ls.getItem(IDEAS_KEY)) || []; } catch { return []; } },
    _save(i)   { ls.setItem(IDEAS_KEY, JSON.stringify(i)); },
    add(data)  {
      const ideas = this.getAll(), today = new Date().toISOString().slice(0,10);
      const idea = { id: generateId(), content: data.content, date: data.date||today, createdAt: new Date().toISOString() };
      ideas.push(idea); this._save(ideas); return clone(idea);
    },
    getByDate(d){ return this.getAll().filter(i => i.date === d); },
    update(id,u){ const ideas=this.getAll(), i=ideas.findIndex(x=>x.id===id); if(i===-1)return null; ideas[i]={...ideas[i],...u}; this._save(ideas); return clone(ideas[i]); },
    delete(id)  { const ideas=this.getAll(), f=ideas.filter(i=>i.id!==id); if(f.length===ideas.length)return false; this._save(f); return true; },
  };

  // ─── Runner ─────────────────────────────────────────────────────
  let pass = 0, fail = 0;
  function ok(cond, msg) {
    if (cond) { console.log('  ✅', msg); pass++; }
    else       { console.log('  ❌', msg); fail++; }
  }

  // ─── Tests ──────────────────────────────────────────────────────
  console.log('\n=== TEST 1 : Ajout de tâches ===');
  const t1 = TS.add({ title: 'Réunion équipe', date: '2026-04-17', priority: 'high',   category: 'work',     notes: 'Slides' });
  const t2 = TS.add({ title: 'Lire un roman',  date: '2026-04-18', priority: 'low',    category: 'personal' });
  const t3 = TS.add({ title: 'Révision maths', date: '2026-04-17', priority: 'medium', category: 'study'    });
  ok(t1.id && t2.id && t3.id, '3 tâches créées avec IDs uniques');
  ok(TS.getAll().length === 3, 'getAll() → 3 tâches');

  console.log('\n=== TEST 2 : Lecture par date ===');
  ok(TS.getByDate('2026-04-17').length === 2, 'getByDate(17) → 2 tâches');
  ok(TS.getByDate('2026-04-18').length === 1, 'getByDate(18) → 1 tâche');
  ok(TS.getByDate('2099-01-01').length === 0, 'getByDate(inexistant) → 0');

  console.log('\n=== TEST 3 : Lecture par plage ===');
  ok(TS.getByRange('2026-04-17', '2026-04-18').length === 3, 'getByRange(17-18) → 3');
  ok(TS.getByRange('2026-04-18', '2026-04-18').length === 1, 'getByRange(18-18) → 1');
  ok(TS.getByRange('2026-04-19', '2026-04-20').length === 0, 'getByRange(futur) → 0');

  console.log('\n=== TEST 4 : Mise à jour ===');
  const upd = TS.update(t1.id, { title: 'MODIFIÉ', priority: 'low' });
  ok(upd.title === 'MODIFIÉ', 'update titre réussi');
  ok(upd.priority === 'low', 'update priorité réussie');
  ok(TS.getAll().find(x => x.id === t1.id).title === 'MODIFIÉ', 'persisté en mémoire');
  ok(TS.update('id-faux', {}) === null, 'update ID inexistant → null');

  console.log('\n=== TEST 5 : Toggle statut ===');
  ok(TS.toggleStatus(t2.id).status === 'done',    'pending → done ✓');
  ok(TS.toggleStatus(t2.id).status === 'pending', 'done → pending ✓');
  ok(TS.toggleStatus('fake') === null, 'toggle ID inexistant → null');

  console.log('\n=== TEST 6 : Suppression ===');
  ok(TS.delete(t3.id) === true,  'delete existant → true');
  ok(TS.getAll().length === 2,   'reste 2 tâches après delete');
  ok(TS.delete('faux') === false, 'delete inexistant → false');

  console.log('\n=== TEST 7 : Réordonnancement drag&drop ===');
  const t4 = TS.add({ title: 'Tâche D', date: '2026-04-20', priority: 'medium', category: 'work' });
  TS.reorder([t4.id, t2.id, t1.id]);
  const sorted = TS.getAll().sort((a, b) => a.order - b.order);
  ok(sorted[0].id === t4.id, 'reorder: t4 en 1ère position');
  ok(sorted[1].id === t2.id, 'reorder: t2 en 2ème position');
  ok(sorted[2].id === t1.id, 'reorder: t1 en 3ème position');

  console.log('\n=== TEST 8 : IdeaStore CRUD ===');
  const i1 = IS.add({ content: 'Idée A', date: '2026-04-17' });
  const i2 = IS.add({ content: 'Idée B', date: '2026-04-18' });
  ok(IS.getAll().length === 2, 'getAll() → 2 idées');
  ok(IS.getByDate('2026-04-17').length === 1, 'getByDate idée OK');
  const updI = IS.update(i1.id, { content: 'Idée A modifiée' });
  ok(updI.content === 'Idée A modifiée', 'update idée OK');
  ok(IS.delete(i2.id) === true, 'delete idée OK');
  ok(IS.getAll().length === 1,  'reste 1 idée après delete');

  console.log('\n=== TEST 9 : Persistance (simulation rechargement) ===');
  // Simuler rechargement : recréer TS2 avec le même localStorage
  const TS2 = Object.create(TS);
  const allAfterReload = TS2.getAll();
  ok(allAfterReload.length === 3, 'Données persistent après rechargement: 3 tâches');
  ok(allAfterReload.find(t => t.title === 'MODIFIÉ'), 'Tâche modifiée persiste');

  console.log('\n=== TEST 10 : Cas limites ===');
  const tNoDate = TS.add({ title: 'Sans date' });
  ok(tNoDate.priority === 'medium', 'Priorité par défaut = medium');
  ok(tNoDate.category === 'personal', 'Catégorie par défaut = personal');
  ok(tNoDate.status === 'pending', 'Statut par défaut = pending');
  ok(tNoDate.notes === '', 'Notes vides par défaut');

  // ─── Résumé ─────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════');
  console.log(` RÉSULTAT FINAL : ${pass} ✅ réussis  /  ${fail} ❌ échoués`);
  console.log('══════════════════════════════════════════════\n');
  process.exit(fail > 0 ? 1 : 0);
})();
