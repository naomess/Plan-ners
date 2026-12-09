/* plann'er — logique du planning : occurrences, filtres, calendriers connectés, modifications */
(function () {
  const P = window.P = window.P || {};
  const C = window.PCore;
  const S = P.store;

  const PL = P.planner = {
    /* ---------- Filtre « Calendriers » (affichage uniquement, commun aux 3 vues) ---------- */
    hidden: new Set(JSON.parse(localStorage.getItem('planner.hidden') || '[]')),
    isVisible(catId) { return !this.hidden.has(catId); },
    setHidden(arr) { this.hidden = new Set(arr); localStorage.setItem('planner.hidden', JSON.stringify(arr)); S.emit('filter'); },

    /* ---------- Calendriers Apple connectés (liens iCloud publics) ---------- */
    ext: JSON.parse(localStorage.getItem('planner.ext') || '{}'),
    saveExt() { try { localStorage.setItem('planner.ext', JSON.stringify(this.ext)); } catch (e) { /* */ } },
    async refreshCalendar(cal, force) {
      const c = this.ext[cal.id];
      if (!force && c && Date.now() - c.fetchedAt < 3600e3) return;
      const res = await S.api('/api/ics?url=' + encodeURIComponent(cal.url));
      this.ext[cal.id] = { fetchedAt: Date.now(), name: res.name, events: res.events };
      this.saveExt(); S.emit('ext');
      return res;
    },
    refreshAllCalendars() {
      if (P.LOCAL) return;
      if (!navigator.onLine || !S.token) return;
      S.list('calendars').forEach(cal => this.refreshCalendar(cal).catch(e => console.warn(cal.name, e.message)));
    },
    extState() {
      const items = [], occ = new Map(), seen = new Set();
      for (const cal of S.list('calendars')) {
        const c = this.ext[cal.id]; if (!c) continue;
        for (const ev of c.events) {
          if (seen.has(ev.uid)) continue; // même événement dans 2 calendriers : affiché une fois
          seen.add(ev.uid);
          const id = 'ext:' + cal.id + ':' + ev.uid;
          items.push({ id, title: ev.title, date: ev.date, endDate: ev.endDate, kind: ev.kind, start: ev.start, end: ev.end || (ev.start ? C.fromMin(C.toMin(ev.start) + 60) : null), recurrence: ev.recurrence, categoryId: 'cal:' + cal.id, readonly: true, calName: cal.name });
          if (ev.exdates && ev.exdates.length) occ.set(id, ev.exdates.map(d => ({ itemId: id, date: d, deleted: true })));
        }
      }
      return { items, occ };
    },

    /* ---------- Occurrences ---------- */
    state() { return C.stateFrom(S.data); },
    instances(from, to, opts = {}) {
      let list = C.instancesInRange(this.state(), from, to);
      const ext = C.instancesInRange(this.extState(), from, to);
      // pas de doublon : un événement Apple identique (titre + date + heure) à un élément plann'er est masqué
      const sig = i => (i.title || '').trim().toLowerCase() + '|' + i.date + '|' + (i.start || '');
      const mine = new Set(list.map(sig));
      list = list.concat(ext.filter(i => !mine.has(sig(i))));
      if (!opts.all) list = list.filter(i => this.isVisible(i.categoryId));
      return list;
    },
    dayInstances(d, opts) {
      const list = this.instances(d, d, opts);
      const timed = [], top = [];
      for (const i of list) {
        if (i.kind === 'timed' && i.start && i.date === d) timed.push(i);
        else top.push(i);
      }
      const rank = i => (i.kind === 'allday' ? 0 : 1);
      top.sort((a, b) => rank(a) - rank(b) || (b.priority ? 1 : 0) - (a.priority ? 1 : 0) || a.title.localeCompare(b.title));
      timed.sort((a, b) => a.start.localeCompare(b.start));
      return { top, timed };
    },
    jewishVisible() { return this.isVisible('jewish'); },
    bizCatId() {
      const c0 = S.get('categories', 'cat-business'); if (c0) return c0.id;
      const n = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      const c = S.list('categories').find(c1 => /business/.test(n(c1.name)));
      return c ? c.id : 'cat-business';
    },
    revCatId() {
      const c0 = S.get('categories', 'cat-revisions'); if (c0) return c0.id;
      const n = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const c = S.list('categories').find(c1 => /revision/.test(n(c1.name)));
      return c ? c.id : 'cat-revisions';
    },
    unschedHidden() { const r = S.get('settings', 'unsched'); return new Set((r && r.hidden) || []); },
    unscheduled() {
      const hid = this.unschedHidden();
      return S.list('items').filter(i => !i.date && !hid.has(i.categoryId || 'none')).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (b.priority ? 1 : 0) - (a.priority ? 1 : 0) || (a._t && b._t ? (a._t.title || 0) - (b._t.title || 0) : 0));
    },
    // rond à cocher dans le planning : seulement les tâches avec un horaire ou une durée
    canCheck(i) {
      if (!i || i.item.readonly) return false;
      const c = S.get('categories', i.categoryId), own = i.item && i.item.checkMode, mode = (own && own !== 'auto') ? own : ((c && c.checkMode) || 'auto');
      if (mode === 'never') return false;
      if (mode === 'always') return true;
      return !(i.endDate && i.date && i.endDate > i.date) && ((i.kind === 'timed' && !!i.start) || +i.duration > 0);
    },
    isCheckable(catId) { return C.isCheckable(S.data.categories, catId); },
    duration(i) { return i.kind === 'timed' && i.start && i.end ? Math.max(1, C.toMin(i.end) - C.toMin(i.start)) : (i.kind !== 'timed' && +i.duration > 0 ? +i.duration : null); },
    // début de semaine choisi : un jour fixe (0 = dimanche … 6 = samedi) ou « à partir d'aujourd'hui »
    weekMode() { const r = S.get('settings', 'weekstart'); return r && r.mode != null ? r.mode : 1; },
    weekStart(d) {
      const m = this.weekMode();
      if (m === 'today') { const t = C.parisToday(); return C.addDays(t, Math.floor(C.diffDays(t, d) / 7) * 7); }
      return C.addDays(d, -((C.weekday(d) - (+m) + 7) % 7));
    },
    weekModeLabel() { const m = this.weekMode(); return m === 'today' ? 'aujourd’hui' : P.ui.DAYS[+m]; },
    async pickWeekStart() {
      const v = await P.ui.choice('Début de la semaine', [
        { label: 'À partir d’aujourd’hui (7 prochains jours)', value: 'today', primary: this.weekMode() === 'today' },
        ...[1, 2, 3, 4, 5, 6, 0].map(d => ({ label: P.ui.cap(P.ui.DAYS[d]), value: d, primary: this.weekMode() === d })),
        { label: 'Annuler', value: null }]);
      if (v !== null && v !== undefined) S.put('settings', { id: 'weekstart', mode: v });
    },

    /* ---------- Modifications ---------- */
    occId: (itemId, d) => itemId + '|' + d,
    toggleDone(inst) {
      if (inst.item.readonly) return;
      if (inst.item.recurrence) {
        const id = this.occId(inst.item.id, inst.origDate);
        const cur = S.data.occ[id];
        S.put('occ', Object.assign({}, cur ? S.stripMeta(cur) : {}, { id, itemId: inst.item.id, date: inst.origDate, done: !inst.done, deleted: cur ? !!cur.deleted : false }));
      } else S.patch('items', inst.item.id, { done: !inst.item.done });
    },
    toggleItemDone(item) { S.patch('items', item.id, { done: !item.done }); },

    // Applique des champs à une occurrence (cette occurrence seulement)
    applyToOccurrence(inst, fields) {
      const id = this.occId(inst.item.id, inst.origDate);
      const cur = S.data.occ[id];
      const ovr = Object.assign({}, (cur && cur.override) || {});
      for (const k of C.OVR) {
        if (!(k in fields)) continue;
        const v = fields[k];
        const base = k === 'date' ? inst.origDate : inst.item[k];
        if (JSON.stringify(v ?? null) === JSON.stringify(base ?? null)) delete ovr[k]; else ovr[k] = v;
      }
      S.put('occ', Object.assign({}, cur ? S.stripMeta(cur) : { done: false }, { id, itemId: inst.item.id, date: inst.origDate, override: ovr, deleted: false }));
    },
    // « Celle-ci et les suivantes » : coupe la série et crée la suite modifiée
    applyToFollowing(inst, fields) {
      const item = inst.item;
      if (inst.origDate === item.date) { // première occurrence : toute la série
        const shift = fields.date ? C.diffDays(item.date, fields.date) : 0;
        S.put('items', Object.assign(S.stripMeta(item), fields));
        if (shift) this._shiftOcc(item.id, item.id, item.date, shift);
        return item.id;
      }
      const r = Object.assign({}, item.recurrence);
      let newCount = null;
      if (r.count) { // nombre d'occurrences restant pour la nouvelle série
        const before = C.naturalDates(Object.assign({}, item, { recurrence: Object.assign({}, r, { count: null }) }), item.date, C.addDays(inst.origDate, -1)).length;
        newCount = Math.max(1, r.count - before);
      }
      S.patch('items', item.id, { recurrence: Object.assign({}, r, { until: C.addDays(inst.origDate, -1), count: null }) });
      const newId = C.uid();
      const base = Object.assign(S.stripMeta(item), { id: newId, date: inst.origDate, done: false }, fields);
      if (newCount && base.recurrence) base.recurrence = Object.assign({}, base.recurrence, { count: newCount });
      S.put('items', base);
      const shift = fields.date ? C.diffDays(inst.origDate, fields.date) : 0;
      this._moveOcc(item.id, newId, inst.origDate, shift);
      return newId;
    },
    _moveOcc(fromId, toId, sinceDate, shift) {
      const list = Object.values(S.data.occ).filter(o => o.itemId === fromId && !o.deleted && o.date >= sinceDate).map(o => Object.assign({}, o));
      list.forEach(o => S.patch('occ', o.id, { deleted: true }, { silent: true }));
      list.forEach(o => {
        const nd = C.addDays(o.date, shift);
        const ovr = Object.assign({}, o.override || {}); delete ovr.date;
        S.put('occ', { id: this.occId(toId, nd), itemId: toId, date: nd, done: !!o.done, override: ovr, deleted: false }, { silent: true });
      });
    },
    _shiftOcc(itemId, _, since, shift) { this._moveOcc(itemId, itemId + '', since, shift); },

    async deleteInstance(inst) {
      const item = inst.item;
      if (!item.recurrence) {
        if (!(await P.ui.confirmBox('Supprimer ?', `« ${item.title} » sera supprimé.`, 'Supprimer'))) return false;
        S.remove('items', item.id); return true;
      }
      const scope = await P.ui.choice('Supprimer la répétition', [
        { label: 'Cette occurrence', value: 'this', danger: true },
        { label: 'Celle-ci et les suivantes', value: 'following', danger: true },
        { label: 'Annuler', value: null }]);
      if (!scope) return false;
      if (scope === 'this') {
        const id = this.occId(item.id, inst.origDate), cur = S.data.occ[id];
        S.put('occ', Object.assign({}, cur ? S.stripMeta(cur) : {}, { id, itemId: item.id, date: inst.origDate, deleted: true }));
      } else if (inst.origDate === item.date) S.remove('items', item.id);
      else S.patch('items', item.id, { recurrence: Object.assign({}, item.recurrence, { until: C.addDays(inst.origDate, -1), count: null }) });
      return true;
    },

    // Chevauchement avec un autre élément horaire du même jour ?
    overlaps(date, start, end, exceptKey) {
      const s = C.toMin(start), e = C.toMin(end);
      return this.dayInstances(date, { all: true }).timed.some(i => i.key !== exceptKey && C.toMin(i.start) < e && C.toMin(i.end || i.start) > s);
    },

    async moveTimed(inst, newStart) {
      const dur = this.duration(inst) || 60;
      const start = C.fromMin(newStart), end = C.fromMin(newStart + dur);
      if (inst.item.recurrence) {
        const scope = await P.ui.choice('Déplacer la répétition', [
          { label: 'Cette occurrence', value: 'this', primary: true },
          { label: 'Celle-ci et les suivantes', value: 'following' },
          { label: 'Annuler', value: null }]);
        if (!scope) { S.emit('items'); return; }
        if (scope === 'this') this.applyToOccurrence(inst, { start, end });
        else this.applyToFollowing(inst, { start, end });
      } else S.patch('items', inst.item.id, { start, end });
    },

    unschedule(item) {
      S.patch('items', item.id, { date: null, endDate: null, recurrence: null, reminder: null });
    },

    /* ---------- Report de minuit ---------- */
    openTasks(day) {
      return C.openCheckable(S.data, day);
    },
    // cases de « Ma semaine » non cochées et pas encore traitées dans le report
    openNoteChecks(day) {
      if (!P.weeknote) return [];
      const dec = (S.data.reports[day] && S.data.reports[day].decisions) || {};
      return P.weeknote.openChecks(day).filter(c => !dec['wn:' + c.id]);
    },
    reportPendingCount(day) {
      const dec = (S.data.reports[day] && S.data.reports[day].decisions) || {};
      return this.openTasks(day).filter(i => !dec[i.key]).length + this.openNoteChecks(day).length;
    },
    reportDecision(day, key, decision) {
      const r = S.data.reports[day];
      const decisions = Object.assign({}, (r && r.decisions) || {}, { [key]: decision });
      S.put('reports', { id: day, decisions });
    },
    // report vers « À planifier » : une tâche simple est retirée du planning ;
    // pour une tâche qui se répète, seule cette fois-ci devient une tâche à planifier
    reportUnsched(inst) {
      const it = inst.item;
      if (!it.recurrence) { this.unschedule(it); return; }
      const dur = this.duration(inst);
      S.put('items', { id: C.uid(), title: inst.title, categoryId: inst.categoryId, kind: 'none', date: null, duration: dur || null,
        notes: inst.notes || it.notes || null, priority: !!inst.priority, warn: !!inst.warn, checkMode: it.checkMode || 'auto', productId: it.productId || null });
    },
    applyReport(inst, newDate, start, end) {
      const f = { date: newDate };
      if (inst.kind === 'timed') { f.start = start; f.end = end; }
      if (inst.endDate) f.endDate = C.addDays(newDate, C.diffDays(inst.date, inst.endDate));
      if (inst.item.recurrence) this.applyToOccurrence(inst, f);
      else S.patch('items', inst.item.id, f);
    },
  };

  // Récupère une occurrence à partir d'un identifiant d'élément et d'une date d'origine
  PL.findInstance = function (itemId, origDate) {
    const item = S.data.items[itemId];
    if (!item || item.deleted) return null;
    if (!item.date) return { key: itemId, item, origDate: null, date: null, title: item.title, categoryId: item.categoryId, kind: item.kind, start: item.start, end: item.end, priority: item.priority, warn: item.warn, done: !!item.done, reminder: item.reminder, notes: item.notes };
    const d = origDate || item.date;
    const st = { items: [item], occ: new Map([[itemId, Object.values(S.data.occ).filter(o => o.itemId === itemId)]]) };
    const all = C.instancesInRange(st, C.addDays(d, -400), C.addDays(d, 400));
    return all.find(i => i.origDate === d) || all.find(i => i.date === d) || null;
  };
})();
