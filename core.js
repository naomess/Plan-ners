/* plann'er — moteur partagé (navigateur + serveur) : dates, fuseau Paris, récurrences, fusion */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const pad = n => String(n).padStart(2, '0');
  const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const fmtD = dt => dt.getUTCFullYear() + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate());
  const addDays = (s, n) => { const d = parseD(s); d.setUTCDate(d.getUTCDate() + n); return fmtD(d); };
  const diffDays = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
  const weekday = s => parseD(s).getUTCDay(); // 0 = dimanche
  const mondayOf = s => addDays(s, -((weekday(s) + 6) % 7));
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const fromMin = m => { m = Math.max(0, Math.min(24 * 60 - 1, Math.round(m))); return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1-12
  const uid = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  };

  /* ---------- Fuseau Europe/Paris ---------- */
  let _fmt;
  function parisParts(ms) {
    _fmt = _fmt || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    const p = {};
    _fmt.formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; });
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, sec: +p.second };
  }
  function parisToMs(date, time) {
    const [y, mo, d] = date.split('-').map(Number);
    const [h, mi] = (time || '00:00').split(':').map(Number);
    const target = Date.UTC(y, mo - 1, d, h, mi);
    let guess = target;
    for (let i = 0; i < 3; i++) {
      const p = parisParts(guess);
      const [py, pm, pd] = p.date.split('-').map(Number);
      const [ph, pmi] = p.time.split(':').map(Number);
      guess += target - Date.UTC(py, pm - 1, pd, ph, pmi);
    }
    return guess;
  }
  const parisToday = (ms = Date.now()) => parisParts(ms).date;
  const parisNowMin = (ms = Date.now()) => { const p = parisParts(ms); return toMin(p.time) + p.sec / 60; };

  /* ---------- Fusion champ par champ (identifiants stables + horodatage par champ) ---------- */
  function merge(old, inc) {
    if (!old) return JSON.parse(JSON.stringify(inc));
    const out = Object.assign({}, old, { _t: Object.assign({}, old._t || {}) });
    const it = inc._t || {};
    for (const k of Object.keys(inc)) {
      if (k === '_t' || k === 'id' || k === '_seq' || k === '_lv') continue;
      if ((it[k] || 0) > (out._t[k] || 0)) { out[k] = inc[k]; out._t[k] = it[k]; }
    }
    return out;
  }

  /* ---------- Récurrences ---------- */
  // rec = { freq: 'daily'|'weekly'|'monthly'|'yearly', interval, days:[0-6], until:'YYYY-MM-DD'|null, count:number|null }
  const _countEndCache = new Map();
  function isNatural(item, d) {
    const r = item.recurrence, s = item.date;
    if (!r || !s || d < s) return false;
    if (r.until && d > r.until) return false;
    const iv = Math.max(1, +r.interval || 1);
    let ok = false;
    if (r.freq === 'daily') ok = diffDays(s, d) % iv === 0;
    else if (r.freq === 'weekly') {
      const days = r.days && r.days.length ? r.days : [weekday(s)];
      ok = days.includes(weekday(d)) && (diffDays(mondayOf(s), mondayOf(d)) / 7) % iv === 0;
    } else if (r.freq === 'monthly') {
      const [sy, sm, sd] = s.split('-').map(Number), [y, m, dd] = d.split('-').map(Number);
      ok = dd === sd && ((y - sy) * 12 + (m - sm)) % iv === 0;
    } else if (r.freq === 'yearly') {
      ok = d.slice(5) === s.slice(5) && (+d.slice(0, 4) - +s.slice(0, 4)) % iv === 0;
    }
    if (!ok) return false;
    if (r.count) {
      const key = item.id + '|' + JSON.stringify(r) + s;
      let end = _countEndCache.get(key);
      if (!end) {
        let n = 0, cur = s; end = s;
        const r2 = Object.assign({}, r, { count: null }), it2 = Object.assign({}, item, { recurrence: r2 });
        for (let i = 0; i < 4000 && n < r.count; i++, cur = addDays(cur, 1)) if (isNatural(it2, cur)) { n++; end = cur; }
        _countEndCache.set(key, end);
      }
      if (d > end) return false;
    }
    return true;
  }
  function naturalDates(item, from, to) {
    const out = [];
    let d = from < item.date ? item.date : from;
    const last = item.recurrence && item.recurrence.until && item.recurrence.until < to ? item.recurrence.until : to;
    for (let i = 0; d <= last && i < 800; i++, d = addDays(d, 1)) if (isNatural(item, d)) out.push(d);
    return out;
  }

  const OVR = ['date', 'endDate', 'kind', 'start', 'end', 'title', 'priority', 'warn', 'notes', 'reminder', 'categoryId', 'duration'];
  function buildInstance(item, origDate, occ) {
    const o = (occ && occ.override) || {};
    const pick = k => (o[k] !== undefined ? o[k] : item[k]);
    const span = item.endDate && item.date ? Math.max(0, diffDays(item.date, item.endDate)) : 0;
    const date = o.date || origDate;
    const inst = { key: item.id + '|' + origDate, item, origDate, date, recurring: !!item.recurrence };
    OVR.forEach(k => { if (k !== 'date') inst[k] = pick(k); });
    inst.endDate = o.endDate !== undefined ? o.endDate : (span ? addDays(date, span) : null);
    inst.done = item.recurrence ? !!(occ && occ.done) : !!item.done;
    inst.noCatReminder = !!item.noCatReminder;
    return inst;
  }
  // state: { items: [..], occ: Map(itemId -> [occ]) }
  function instancesInRange(state, from, to) {
    const res = [];
    for (const item of state.items) {
      if (item.deleted || !item.date) continue;
      const occs = (state.occ && state.occ.get(item.id)) || [];
      if (!item.recurrence) {
        const inst = buildInstance(item, item.date, null);
        const e = inst.endDate || inst.date;
        if (inst.date <= to && e >= from) res.push(inst);
        continue;
      }
      const byDate = new Map(occs.map(o => [o.date, o]));
      const span = item.endDate ? Math.max(0, diffDays(item.date, item.endDate)) : 0;
      for (const d of naturalDates(item, addDays(from, -span), to)) {
        const occ = byDate.get(d);
        if (occ && occ.deleted) continue;
        const inst = buildInstance(item, d, occ);
        const e = inst.endDate || inst.date;
        if (inst.date <= to && e >= from) res.push(inst);
      }
      // occurrences déplacées depuis une date hors plage
      for (const occ of occs) {
        if (occ.deleted || !occ.override || !occ.override.date) continue;
        if (occ.date >= addDays(from, -span) && occ.date <= to) continue; // déjà traitée
        if (!isNatural(item, occ.date)) continue;
        const inst = buildInstance(item, occ.date, occ);
        const e = inst.endDate || inst.date;
        if (inst.date <= to && e >= from) res.push(inst);
      }
    }
    return res;
  }

  function stateFrom(records) {
    // records: { items:{id:rec}, occ:{id:rec}, categories:{...} }
    const items = Object.values(records.items || {});
    const occ = new Map();
    for (const o of Object.values(records.occ || {})) {
      if (!o.itemId) continue;
      if (!occ.has(o.itemId)) occ.set(o.itemId, []);
      occ.get(o.itemId).push(o);
    }
    return { items, occ };
  }

  function isCheckable(categories, catId) {
    const c = categories && categories[catId];
    return !!(c && c.checkable && !c.deleted);
  }

  // Tâches cochables encore ouvertes pour une journée (report de minuit)
  function openCheckable(records, day) {
    const st = stateFrom(records);
    return instancesInRange(st, day, day).filter(i => {
      if (i.date !== day || i.done || !isCheckable(records.categories, i.categoryId)) return false;
      const c = records.categories && records.categories[i.categoryId], own = i.item && i.item.checkMode, mode = (own && own !== 'auto') ? own : ((c && c.checkMode) || 'auto');
      if (mode === 'never') return false;
      if (mode === 'always') return true;
      return !(i.endDate && i.endDate > i.date) && ((i.kind === 'timed' && i.start) || +i.duration > 0);
    });
  }

  // Rappels à envoyer : [{key, fireMs, inst}]
  function dueReminders(records, nowMs, lookbackMs) {
    const st = stateFrom(records);
    const today = parisToday(nowMs);
    const out = [];
    for (const inst of instancesInRange(st, addDays(today, -1), addDays(today, 8))) {
      if (inst.done) continue;
      const list = [];
      if (inst.reminder && (inst.reminder.time || inst.reminder.offset != null)) list.push(inst.reminder);
      const cat = records.categories && records.categories[inst.categoryId];
      if (cat && !cat.deleted && cat.reminder && (cat.reminder.time || cat.reminder.offset != null) && !inst.noCatReminder) list.push(cat.reminder);
      const seen = new Set();
      for (const r of list) {
        let fireDate, fireMs, k;
        if (r.offset != null && !(+r.daysBefore)) {
          if (inst.kind === 'timed' && inst.start) { fireMs = parisToMs(inst.date, inst.start) - (+r.offset || 0) * 60000; k = inst.date + 'O' + r.offset; }
          else { fireMs = parisToMs(inst.date, r.time || '08:00'); k = inst.date + 'T' + (r.time || '08:00'); }
        } else {
          fireDate = addDays(inst.date, -(+r.daysBefore || 0));
          k = fireDate + 'T' + r.time;
          fireMs = parisToMs(fireDate, r.time);
        }
        if (seen.has(k)) continue; seen.add(k);
        if (fireMs <= nowMs && fireMs > nowMs - lookbackMs) out.push({ key: 'rem|' + inst.key + '|' + k, fireMs, inst, rem: r });
      }
    }
    return out;
  }

  return { pad, parseD, fmtD, addDays, diffDays, weekday, mondayOf, toMin, fromMin, daysInMonth, uid,
    parisParts, parisToMs, parisToday, parisNowMin, merge, isNatural, naturalDates, instancesInRange,
    stateFrom, isCheckable, openCheckable, dueReminders, OVR };
});
