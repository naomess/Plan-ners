/* plann'er — données locales (hors ligne) + synchronisation avec le serveur */
(function () {
  const C = window.PCore;
  const P = window.P = window.P || {};
  const COLS = ['items', 'occ', 'categories', 'products', 'sales', 'expenses', 'shortcuts', 'timers', 'reports', 'calendars', 'settings', 'folders', 'photos', 'notes', 'tasklists', 'courses', 'courseov', 'qnotes', 'notifs', 'qfolders'];
  const KEY = 'planner.v1';

  const DEFAULT_CATS = [
    ['cat-revisions', 'Révisions', '#7c5cff', true],
    ['cat-business', 'Business', '#ff8a3d', true],
    ['cat-soins', 'Soins', '#19b3a1', true],
    ['cat-rdv', 'Rendez-vous', '#3d8bff', false],
    ['cat-activites', 'Activités', '#2fb35a', false],
    ['cat-vacances', 'Vacances', '#f5b400', false],
    ['cat-devoirs', 'Devoirs', '#d63c86', false],
    ['cat-controles', 'Contrôles', '#e53935', false],
    ['cat-epreuves', 'Épreuves communes', '#9c27b0', false],
    ['cat-quotidien', 'Quotidien', '#8d6e63', true],
  ];
  const DEFAULT_SHORTCUTS = [
    ['sc-canva', 'Canva', 'https://www.canva.com/', '#00c4cc'],
    ['sc-etsy', 'Etsy', 'https://www.etsy.com/fr/', '#f1641e'],
    ['sc-mail', 'Mail', 'mailto:', '#3d8bff'],
    ['sc-ecoledirecte', 'ÉcoleDirecte', 'https://www.ecoledirecte.com/', '#1d4e9e'],
  ];

  const S = P.store = {
    data: {}, dirty: {}, seq: 0, token: null, email: null, lastT: 0, lv: 0,
    status: { online: navigator.onLine, syncing: false, lastSync: null, error: null },
    listeners: new Set(),

    load() {
      COLS.forEach(c => { this.data[c] = {}; });
      try {
        const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (raw) { Object.assign(this.data, raw.data || {}); this.dirty = raw.dirty || {}; this.seq = raw.seq || 0; this.status.lastSync = raw.lastSync || null; }
      } catch (e) { console.warn('lecture locale', e); }
      this.token = localStorage.getItem('planner.token');
      this.email = localStorage.getItem('planner.email');
      COLS.forEach(c => { this.data[c] = this.data[c] || {}; });
    },
    _persistT: null,
    persist(now) {
      clearTimeout(this._persistT);
      const w = () => {
        try { localStorage.setItem(KEY, JSON.stringify({ data: this.data, dirty: this.dirty, seq: this.seq, lastSync: this.status.lastSync })); }
        catch (e) { console.error('stockage plein ?', e); }
      };
      if (now) w(); else this._persistT = setTimeout(w, 150);
    },
    on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
    emit(what) { this.listeners.forEach(fn => { try { fn(what); } catch (e) { console.error(e); } }); },

    get(col, id) { const r = this.data[col][id]; return r && !r.deleted ? r : null; },
    list(col) { return Object.values(this.data[col]).filter(r => !r.deleted); },

    // Enregistre un enregistrement complet ; horodate uniquement les champs modifiés
    put(col, rec, opts) {
      if (!rec.id) rec.id = C.uid();
      const old = this.data[col][rec.id];
      let now = Date.now(); if (now <= this.lastT) now = this.lastT + 1; this.lastT = now;
      const out = Object.assign({}, old || {}, rec);
      out._t = Object.assign({}, (old && old._t) || {});
      for (const k of Object.keys(rec)) {
        if (k === '_t' || k === 'id' || k === '_seq' || k === '_lv') continue;
        if (rec[k] === undefined) { out[k] = null; }
        if (!old || JSON.stringify(old[k]) !== JSON.stringify(out[k])) out._t[k] = now;
      }
      out._lv = ++this.lv + now;
      this.data[col][rec.id] = out;
      if (!P.LOCAL || P.CLOUD) this.dirty[col + '|' + rec.id] = out._lv;
      this.persist();
      if (!(opts && opts.silent)) this.emit(col);
      this.scheduleSync();
      return out;
    },
    patch(col, id, fields, opts) {
      const cur = this.data[col][id];
      return this.put(col, Object.assign({}, cur ? stripMeta(cur) : { id }, fields, { id }), opts);
    },
    remove(col, id) { return this.patch(col, id, { deleted: true }); },

    /* ---------- Réseau ---------- */
    async api(path, opts = {}) {
      const headers = { 'Content-Type': 'application/json' };
      if (this.token) headers.Authorization = 'Bearer ' + this.token;
      const r = await fetch(path, { method: opts.method || (opts.body ? 'POST' : 'GET'), headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
      let j = null; try { j = await r.json(); } catch (e) { /* */ }
      if (r.status === 401 && this.token) { this.status.error = 'Session expirée — reconnecte-toi.'; this.emit('auth'); }
      if (!r.ok) throw Object.assign(new Error((j && j.error) || ('Erreur ' + r.status)), { status: r.status });
      return j;
    },
    _syncT: null,
    scheduleSync(delay = 600) { if (P.CLOUD) { P.cloud && P.cloud.schedule(delay); return; } if (P.LOCAL) return; clearTimeout(this._syncT); this._syncT = setTimeout(() => this.sync(), delay); },
    async sync() {
      if (P.CLOUD) return P.cloud && P.cloud.push();
      if (P.LOCAL) return;
      if (!this.token || this.status.syncing) return;
      if (!navigator.onLine) { this.status.online = false; this.emit('status'); return; }
      this.status.syncing = true; this.emit('status');
      const sent = Object.assign({}, this.dirty);
      const changes = Object.keys(sent).map(k => {
        const i = k.indexOf('|'); const col = k.slice(0, i), id = k.slice(i + 1);
        const rec = Object.assign({}, this.data[col][id]); delete rec._lv; delete rec._seq;
        return { col, rec };
      }).filter(c => c.rec && c.rec.id);
      try {
        const res = await this.api('/api/sync', { body: { since: this.seq, changes } });
        const touched = new Set();
        for (const { col, rec } of res.changes) {
          if (!this.data[col]) continue;
          const k = col + '|' + rec.id;
          const local = this.data[col][rec.id];
          if (this.dirty[k] && this.dirty[k] !== sent[k] && local) {
            // modifié localement pendant l'envoi : on fusionne et on garde l'envoi en attente
            const m = C.merge(rec, local); m._lv = local._lv; this.data[col][rec.id] = m;
          } else { this.data[col][rec.id] = rec; }
          touched.add(col);
        }
        for (const k of Object.keys(sent)) if (this.dirty[k] === sent[k]) delete this.dirty[k];
        this.seq = res.seq;
        this.status.lastSync = Date.now(); this.status.error = null; this.status.online = true;
        this.persist(true);
        this.ensureDefaults();
        if (touched.size) this.emit('remote');
      } catch (e) {
        this.status.error = e.status === 401 ? 'Session expirée' : (navigator.onLine ? e.message : null);
        this.status.online = navigator.onLine;
      } finally {
        this.status.syncing = false; this.emit('status');
        if (Object.keys(this.dirty).length && navigator.onLine && !this.status.error) this.scheduleSync(3000);
      }
    },

    // Catégories et raccourcis précréés, avec identifiants stables (aucun doublon entre appareils)
    ensureDefaults() {
      let changed = false;
      if (!this.data.settings.defaults) {
        DEFAULT_CATS.forEach(([id, name, color, checkable], i) => {
          if (!this.data.categories[id]) { this.put('categories', { id, name, color, checkable, order: i }, { silent: true }); changed = true; }
        });
        DEFAULT_SHORTCUTS.forEach(([id, name, url, color], i) => {
          if (!this.data.shortcuts[id]) { this.put('shortcuts', { id, name, url, color, order: i }, { silent: true }); changed = true; }
        });
        this.put('settings', { id: 'defaults', done: true }, { silent: true });
      }
      if (P.timetable && !this.data.settings.timetable) { P.timetable.seed(); changed = true; }
      if (changed) this.emit('categories');
    },

    pendingCount() { return Object.keys(this.dirty).length; },
  };
  function stripMeta(r) { const o = Object.assign({}, r); delete o._t; delete o._seq; delete o._lv; return o; }
  S.stripMeta = stripMeta;

  window.addEventListener('online', () => { S.status.online = true; S.emit('status'); S.sync(); });
  window.addEventListener('offline', () => { S.status.online = false; S.emit('status'); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') S.persist(true);
    else S.sync();
  });
  setInterval(() => { if (document.visibilityState === 'visible') S.sync(); }, 30000);
})();
