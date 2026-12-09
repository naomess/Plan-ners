/* plann'er — note « Ma semaine » (Accueil) : hier + aujourd'hui + 5 jours, texte libre + cases à cocher.
   Les cases qui contiennent une matière vont dans « Ma semaine révision », celles avec le mot « business » dans « Ma semaine business ». */
(function () {
  const P = window.P, C = window.PCore, S = P.store, U = P.ui, PL = P.planner;
  const { esc } = U;
  const saveT = {};
  const FIRST = -1, LAST = 5; // hier → aujourd'hui + 5
  const days = () => { const t = C.parisToday(); const out = []; for (let k = FIRST; k <= LAST; k++) out.push(C.addDays(t, k)); return out; };
  function setChecks(d, fn) {
    const cur = S.get('notes', 'day-' + d);
    const checks = fn(((cur && cur.checks) || []).map(c => Object.assign({}, c)));
    S.put('notes', { id: 'day-' + d, date: d, checks }, { silent: true });
  }
  const checksOf = d => { const n = S.get('notes', 'day-' + d); return (n && n.checks) || []; };
  const growC = t => { t.style.height = 'auto'; t.style.height = Math.max(30, t.scrollHeight) + 'px'; };
  const grow = t => { t.style.height = 'auto'; t.style.height = Math.max(t.value ? 40 : 30, t.scrollHeight) + 'px'; };

  /* ---------- Reconnaissance : matière / business ---------- */
  const norm = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const BASE_SUBJECTS = ['maths', 'math', 'mathematiques', 'anglais', 'espagnol', 'allemand', 'italien', 'hebreu', 'francais', 'histoire', 'geo', 'geographie', 'hg', 'histoire-geo',
    'svt', 'bio', 'biologie', 'physique', 'chimie', 'pc', 'physique-chimie', 'philo', 'philosophie', 'ses', 'nsi', 'eps', 'sport', 'emc', 'latin', 'grec', 'oulpena', 'ens sci', 'enseignement scientifique', 'techno', 'musique', 'arts'];
  function subjectWords() {
    const set = new Set(BASE_SUBJECTS);
    S.list('courses').forEach(c => {
      const n = norm(c.subject); set.add(n);
      n.split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !['lv1', 'lv2', 'les', 'des'].includes(w)).forEach(w => set.add(w));
    });
    return [...set];
  }
  function hasSubject(text) {
    const t = ' ' + norm(text).replace(/[^a-z0-9-]+/g, ' ') + ' ';
    return subjectWords().some(w => t.includes(' ' + w + ' ') || (w.length >= 5 && t.includes(w)));
  }
  const isBiz = t => /business/.test(norm(t));
  // 'biz' | 'rev' | 'other'
  const kindOf = t => !String(t || '').trim() ? 'other' : isBiz(t) ? 'biz' : hasSubject(t) ? 'rev' : 'other';
  // « (1h30) », « (2h) », « (45 min) », « (1 h 15) » → minutes
  function minutesOf(text) {
    const m = String(text || '').match(/\(([^)]*)\)/g); if (!m) return 0;
    for (const g of m) {
      const x = norm(g).replace(/[()\s]/g, '');
      let r = x.match(/^(\d+)h(\d+)?(min)?$/); if (r) return (+r[1]) * 60 + (+(r[2] || 0));
      r = x.match(/^(\d+)(min|mn|m)$/); if (r) return +r[1];
    }
    return 0;
  }
  // texte sans la durée entre parenthèses : « Histoire finir texte (30 min) » → « Histoire finir texte »
  function cleanText(t) {
    return String(t || '').replace(/\(([^)]*)\)/g, (all, inner) => minutesOf('(' + inner + ')') ? '' : all).replace(/\s{2,}/g, ' ').trim();
  }
  const trimSep = s => s.replace(/^[\s:,;.\-–—+/]+|[\s:,;\-–—+/]+$/g, '').replace(/\s{2,}/g, ' ');
  // « Histoire : finir texte (30 min) » → { subject: 'Histoire', details: 'finir texte' }
  function splitSubject(t) {
    const txt = cleanText(t);
    const words = subjectWords(), set = new Set(words), long = words.filter(w => w.length >= 5);
    const toks = [...txt.matchAll(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu)];
    const cut = (a, b) => ({ subject: U.cap(txt.slice(a, b)), details: trimSep(txt.slice(0, a) + ' ' + txt.slice(b)) });
    for (let i = 0; i < toks.length; i++) {
      if (i + 1 < toks.length && set.has(norm(toks[i][0] + ' ' + toks[i + 1][0]))) return cut(toks[i].index, toks[i + 1].index + toks[i + 1][0].length);
      const nt = norm(toks[i][0]);
      if (set.has(nt) || nt.split('-').some(p => set.has(p)) || long.some(w => nt.includes(w))) return cut(toks[i].index, toks[i].index + toks[i][0].length);
    }
    return { subject: '', details: txt };
  }
  const bizText = t => trimSep(cleanText(t).replace(/\bbusiness\b/i, '')) || 'Business';

  const revColor = () => U.catColor(PL.revCatId());
  const bizColor = () => U.catColor(PL.bizCatId());
  // catégorie d'une case : automatique pour révision / business, sinon celle choisie par Naomi
  const catOf = c => { const k = kindOf(c.t); return k === 'rev' ? PL.revCatId() : k === 'biz' ? PL.bizCatId() : (c.cat && S.get('categories', c.cat) ? c.cat : null); };
  const colorOf = c => { const id = catOf(c); return id ? U.catColor(id) : (c.color || '#c9b3bf'); };

  /* ---------- Tri ---------- */
  const SORTS = [['mine', 'Mon ordre'], ['cat', 'Par catégorie'], ['long', 'Plus longues d’abord'], ['todo', 'À faire d’abord']];
  const sortMode = () => { const r = S.get('settings', 'weeknote'); return (r && r.sort) || 'mine'; };
  function sorted(checks) {
    const m = sortMode(), idx = new Map(checks.map((c, i) => [c.id, i])), base = (a, b) => idx.get(a.id) - idx.get(b.id);
    if (m === 'mine') return checks;
    const out = checks.slice();
    if (m === 'cat') {
      const order = new Map(U.categories().map((c, i) => [c.id, i]));
      const key = c => { const id = catOf(c); return id ? (order.has(id) ? order.get(id) : 900) : 1000; };
      out.sort((a, b) => key(a) - key(b) || base(a, b));
    } else if (m === 'long') out.sort((a, b) => minutesOf(b.t) - minutesOf(a.t) || base(a, b));
    else if (m === 'todo') out.sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || base(a, b));
    return out;
  }
  // choix de la catégorie d'une case (hors révision et business, qui sont automatiques)
  function pickCat(cur) {
    return new Promise(resolve => {
      let done = false;
      const cats = U.categories().filter(c => c.id !== PL.revCatId() && c.id !== PL.bizCatId());
      const s = U.sheet(`<div class="catpick">${cats.map(c => `<button class="${c.id === cur ? 'on' : ''}" data-pc="${c.id}"><i style="background:${U.catColor(c.id)}"></i>${esc(c.name)}</button>`).join('')}
        <button class="${!cur ? 'on' : ''}" data-pc=""><i class="none"></i>Aucune catégorie</button></div>`, { title: 'Catégorie de la case', cls: 'small', onClose: () => { if (!done) resolve(undefined); } });
      s.el.addEventListener('click', e => { const b = e.target.closest('[data-pc]'); if (!b) return; done = true; resolve(b.dataset.pc || null); s.close(); });
    });
  }

  /* ---------- Accueil : la note complète ---------- */
  function rowHTML(d, c) {
    const k = kindOf(c.t);
    return `<div class="wckrow ${c.done ? 'done' : ''}" data-kind="${k}" style="--c:${colorOf(c)}"><button class="check sm ${c.done ? 'on' : ''}" data-ncheck="${d}" data-ci="${c.id}" aria-label="Cocher"></button>
      <textarea rows="1" data-nct="${d}" data-ci="${c.id}" placeholder="Tâche…" enterkeyhint="next">${esc(c.t)}</textarea>
      <button class="wcol-btn" data-ncol="${d}" data-ci="${c.id}" aria-label="Catégorie"><i></i></button><button class="wdel" data-ndel="${d}" data-ci="${c.id}" aria-label="Supprimer">✕</button></div>`;
  }
  function html() {
    const today = C.parisToday();
    let h = '';
    for (const d of days()) {
      const n = S.get('notes', 'day-' + d), checks = (n && n.checks) || [];
      const txt = n ? n.text || '' : '', compact = !txt.trim() && checks.length;
      const real = checks.filter(c => c.t && c.t.trim()), nd = real.filter(c => c.done).length;
      const ta = `<textarea data-wday="${d}" rows="1" class="${compact ? 'wt-empty' : ''}" placeholder="${compact ? '＋ texte' : 'Écris ici…'}">${esc(txt)}</textarea>`;
      const rel = d === today ? 'aujourd’hui' : d < today ? 'hier' : '';
      h += `<div class="wday ${d === today ? 'is-today' : ''} ${d < today ? 'is-past' : ''}"><div class="wd-h"><span>${U.fmtLong(d)}${rel ? ` <small>${rel}</small>` : ''}</span>${real.length ? `<em>${nd}/${real.length}</em>` : ''}</div>
        ${compact ? '' : ta}
        <div class="wchecks">${sorted(checks).map(c => rowHTML(d, c)).join('')}</div>
        ${compact ? ta : ''}<button class="wadd" data-nadd="${d}">☐ Ajouter une case à cocher</button></div>`;
    }
    const sm = sortMode();
    return `<div class="wsort"><span>Trier :</span>${SORTS.map(([v, l]) => `<button data-wsort="${v}" class="${sm === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="wlegend"><span><i style="background:${revColor()}"></i>Révision (une matière)</span><span><i style="background:${bizColor()}"></i>Business (le mot « business »)</span><span><i class="multi"></i>Le reste : touche le rond à droite pour choisir sa catégorie</span></p><div class="weeknote">${h}</div>`;
  }
  const editing = root => { const a = document.activeElement; return !!(a && a.matches && a.matches('[data-wday], [data-nct]') && root.contains(a)); };
  // rerender(force) redessine la vue ; la note n'est jamais redessinée pendant la saisie
  function bind(root, rerender) {
    let pending = false;
    const redraw = () => { if (editing(root)) { pending = true; return; } pending = false; rerender(); };
    root.addEventListener('click', async e => {
      const so = e.target.closest('[data-wsort]');
      if (so) { S.put('settings', { id: 'weeknote', sort: so.dataset.wsort }); rerender(); return; }
      const na = e.target.closest('[data-nadd]');
      if (na) { const d = na.dataset.nadd, id = C.uid(); setChecks(d, chk => chk.concat([{ id, t: '', done: false }])); rerender(); const inp = root.querySelector(`[data-nct="${d}"][data-ci="${id}"]`); if (inp) inp.focus(); return; }
      const nc = e.target.closest('[data-ncheck]');
      if (nc) { setChecks(nc.dataset.ncheck, chk => chk.map(c => c.id === nc.dataset.ci ? Object.assign({}, c, { done: !c.done }) : c)); redraw(); return; }
      const ncol = e.target.closest('[data-ncol]');
      if (ncol) {
        const d = ncol.dataset.ncol, id = ncol.dataset.ci, c = checksOf(d).find(x => x.id === id); if (!c) return;
        const k = kindOf(c.t);
        if (k !== 'other') { U.toast(k === 'rev' ? 'Catégorie automatique : Révision (une matière est écrite).' : 'Catégorie automatique : Business (le mot « business » est écrit).'); return; }
        const cat = await pickCat(c.cat || null);
        if (cat !== undefined) { setChecks(d, chk => chk.map(x => x.id === id ? Object.assign({}, x, { cat, color: null }) : x)); S.emit('notes'); rerender(); }
        return;
      }
      const nd = e.target.closest('[data-ndel]');
      if (nd) { setChecks(nd.dataset.ndel, chk => chk.filter(c => c.id !== nd.dataset.ci)); redraw(); }
    });
    root.addEventListener('input', e => {
      const ct = e.target.closest('[data-nct]');
      if (ct) {
        const d = ct.dataset.nct, id = ct.dataset.ci, val = ct.value.replace(/\n/g, ' ');
        growC(ct);
        // la couleur suit ce qui est écrit, en direct
        const row = ct.closest('.wckrow'), c = checksOf(d).find(x => x.id === id) || {};
        if (row) { row.dataset.kind = kindOf(val); row.style.setProperty('--c', colorOf(Object.assign({}, c, { t: val }))); }
        clearTimeout(saveT[d + id]); saveT[d + id] = setTimeout(() => setChecks(d, chk => chk.map(x => x.id === id ? Object.assign({}, x, { t: val }) : x)), 400); return;
      }
      const t = e.target.closest('[data-wday]'); if (!t) return;
      grow(t);
      const d = t.dataset.wday; clearTimeout(saveT[d]);
      saveT[d] = setTimeout(() => S.put('notes', { id: 'day-' + d, date: d, text: t.value }, { silent: true }), 400);
    });
    root.addEventListener('keydown', e => {
      const ct = e.target.closest('[data-nct]');
      if (!ct || e.key !== 'Enter') return;
      e.preventDefault();
      const d = ct.dataset.nct, idc = ct.dataset.ci, val = ct.value, id = C.uid();
      clearTimeout(saveT[d + idc]);
      setChecks(d, chk => { const i = chk.findIndex(c => c.id === idc); const out = chk.map(c => c.id === idc ? Object.assign({}, c, { t: val }) : c); out.splice(i + 1, 0, { id, t: '', done: false }); return out; });
      ct.blur(); rerender(); const inp = root.querySelector(`[data-nct="${d}"][data-ci="${id}"]`); if (inp) inp.focus();
    });
    root.addEventListener('focusout', e => {
      const ct = e.target.closest('[data-nct]');
      if (ct) { const d = ct.dataset.nct, id = ct.dataset.ci, val = ct.value; clearTimeout(saveT[d + id]); setChecks(d, chk => chk.map(c => c.id === id ? Object.assign({}, c, { t: val }) : c)); }
      const t = e.target.closest('[data-wday]');
      if (t) { const d = t.dataset.wday; clearTimeout(saveT[d]); const cur = S.get('notes', 'day-' + d); if (!cur || cur.text !== t.value) S.put('notes', { id: 'day-' + d, date: d, text: t.value }, { silent: true }); }
      if (ct || t) setTimeout(() => { if (pending && !editing(root)) { pending = false; rerender(); } }, 60);
    });
    return { isEditing: () => editing(root), markPending: () => { pending = true; } };
  }

  /* ---------- Sections « Ma semaine révision » / « Ma semaine business » ---------- */
  function itemsOf(kind, d) {
    return checksOf(d).filter(c => c.t && kindOf(c.t) === kind).map(c => Object.assign({}, c, { date: d, minutes: minutesOf(c.t) }));
  }
  const revItems = d => itemsOf('rev', d);
  const open = { rev: false, biz: false };
  function sectionHTML(kind) {
    const today = C.parisToday(), fmtH = P.progress.fmtH;
    const col = kind === 'rev' ? revColor() : bizColor();
    // chiffres d'un jour : heures prévues + cases cochées / cases
    const badges = its => { const mins = its.reduce((a, c) => a + c.minutes, 0), nd = its.filter(c => c.done).length;
      return `${mins ? `<i class="rw-hours">${fmtH(mins)}</i>` : ''}${its.length ? `<i class="rw-count">${nd}/${its.length}</i>` : ''}`; };
    let rows = '';
    for (const d of days()) {
      const its = itemsOf(kind, d); if (!its.length) continue;
      rows += `<div class="rw-day ${d < today ? 'past' : ''}"><div class="rw-h"><span>${d === today ? 'Aujourd’hui' : d < today ? 'Hier' : U.fmtLong(d)}</span><small>${badges(its)}</small></div>${its.map(c => {
        const sp = kind === 'rev' ? splitSubject(c.t) : { subject: '', details: bizText(c.t) };
        return `<div class="rw-it ${c.done ? 'done' : ''}" style="--c:${col}">
        <button class="check sm ${c.done ? 'on' : ''}" data-wsck="${d}|${c.id}" aria-label="Cocher"></button><span class="rw-txt">${sp.subject ? `<b class="rw-sub">${esc(sp.subject)}</b> ` : ''}<span class="rw-det">${esc(sp.details)}</span></span>${c.minutes ? `<em>${fmtH(c.minutes)}</em>` : ''}</div>`;
      }).join('')}</div>`;
    }
    const title = kind === 'rev' ? '📝 Ma semaine révision' : '📝 Ma semaine business';
    const help = kind === 'rev' ? 'Dans l’Accueil › 📝, écris une case avec une matière, par ex. « Histoire finir texte + PowerPoint (30 min) » : elle apparaîtra ici.'
      : 'Dans l’Accueil › 📝, écris une case avec le mot « business », par ex. « Business poster la story (20 min) » : elle apparaîtra ici.';
    return `<section class="card rweek ${open[kind] ? 'open' : ''}">
      <button class="rw-toggle" data-wstoggle="${kind}"><b>${title}</b><span class="rw-today">${itemsOf(kind, today).length ? `<small>auj.</small>${badges(itemsOf(kind, today))}` : ''}</span><em>${open[kind] ? '▴' : '▾'}</em></button>
      ${open[kind] ? `<div class="rw-body">${rows || `<p class="muted small">${help}</p>`}</div>` : ''}</section>`;
  }
  // gère les clics des sections ; renvoie true si traité
  function sectionClick(e, rerender) {
    const tg = e.target.closest('[data-wstoggle]'); if (tg) { open[tg.dataset.wstoggle] = !open[tg.dataset.wstoggle]; rerender(); return true; }
    const ck = e.target.closest('[data-wsck]'); if (ck) { const [d, id] = ck.dataset.wsck.split('|'); toggleCheck(d, id); rerender(); return true; }
    return false;
  }
  function toggleCheck(d, id) { setChecks(d, chk => chk.map(c => c.id === id ? Object.assign({}, c, { done: !c.done }) : c)); S.emit('notes'); }

  /* ---------- Report : cases non cochées d'un jour ---------- */
  const openChecks = d => checksOf(d).filter(c => c.t && c.t.trim() && !c.done);
  // une case de « Ma semaine » devient une tâche dans « À planifier » (avec sa durée et sa catégorie)
  function checkToUnsched(from, id) {
    const c = checksOf(from).find(x => x.id === id); if (!c) return false;
    const m = minutesOf(c.t), title = (cleanText(c.t) || c.t).trim().slice(0, 120);
    S.put('items', { id: C.uid(), title, categoryId: catOf(c) || PL.revCatId(), kind: 'none', date: null, duration: m || null, checkMode: 'auto' });
    setChecks(from, chk => chk.filter(x => x.id !== id));
    S.emit('notes');
    return true;
  }
  function moveCheck(from, id, to) {
    const c = checksOf(from).find(x => x.id === id); if (!c) return false;
    setChecks(from, chk => chk.filter(x => x.id !== id));
    setChecks(to, chk => chk.concat([{ id: C.uid(), t: c.t, done: false, color: c.color || null, cat: c.cat || null }]));
    S.emit('notes');
    return true;
  }

  P.weeknote = { catOf, sortMode, html, bind, grow, growC, days, revItems, itemsOf, minutesOf, hasSubject, kindOf, splitSubject, toggleCheck, cleanText, sectionHTML, sectionClick, openChecks, moveCheck, checkToUnsched, colorOf };
})();
