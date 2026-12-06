/* plann'er — note « Ma semaine » : 7 jours à partir d'aujourd'hui, texte libre + cases à cocher (dans l'Accueil) */
(function () {
  const P = window.P, C = window.PCore, S = P.store, U = P.ui;
  const { esc } = U;
  const saveT = {};
  function setChecks(d, fn) {
    const cur = S.get('notes', 'day-' + d);
    const checks = fn(((cur && cur.checks) || []).map(c => Object.assign({}, c)));
    S.put('notes', { id: 'day-' + d, date: d, checks }, { silent: true });
  }
  const grow = t => { t.style.height = 'auto'; t.style.height = Math.max(46, t.scrollHeight) + 'px'; };
  function html() {
    const today = C.parisToday();
    let h = '';
    for (let k = 0; k < 7; k++) {
      const d = C.addDays(today, k), n = S.get('notes', 'day-' + d), checks = (n && n.checks) || [];
      h += `<div class="wday"><div class="wd-h">${U.fmtLong(d)}${k === 0 ? ' <small>aujourd’hui</small>' : ''}</div>
        <textarea data-wday="${d}" rows="2" placeholder="Écris ici…">${esc(n ? n.text || '' : '')}</textarea>
        <div class="wchecks">${checks.map(c => `<div class="wckrow ${c.done ? 'done' : ''}"><button class="check sm ${c.done ? 'on' : ''}" data-ncheck="${d}" data-ci="${c.id}" aria-label="Cocher"></button>
          <input value="${esc(c.t)}" data-nct="${d}" data-ci="${c.id}" placeholder="Tâche…" enterkeyhint="next"><button class="wdel" data-ndel="${d}" data-ci="${c.id}" aria-label="Supprimer">✕</button></div>`).join('')}</div>
        <button class="wadd" data-nadd="${d}">☐ Ajouter une case à cocher</button></div>`;
    }
    return `<div class="weeknote">${h}</div>`;
  }
  const editing = root => { const a = document.activeElement; return !!(a && a.matches && a.matches('[data-wday], [data-nct]') && root.contains(a)); };
  // rerender(force) redessine la vue ; la note n'est jamais redessinée pendant la saisie
  function bind(root, rerender) {
    let pending = false;
    const redraw = () => { if (editing(root)) { pending = true; return; } pending = false; rerender(); };
    root.addEventListener('click', e => {
      const na = e.target.closest('[data-nadd]');
      if (na) { const d = na.dataset.nadd, id = C.uid(); setChecks(d, chk => chk.concat([{ id, t: '', done: false }])); rerender(); const inp = root.querySelector(`[data-nct="${d}"][data-ci="${id}"]`); if (inp) inp.focus(); return; }
      const nc = e.target.closest('[data-ncheck]');
      if (nc) { setChecks(nc.dataset.ncheck, chk => chk.map(c => c.id === nc.dataset.ci ? Object.assign({}, c, { done: !c.done }) : c)); redraw(); return; }
      const nd = e.target.closest('[data-ndel]');
      if (nd) { setChecks(nd.dataset.ndel, chk => chk.filter(c => c.id !== nd.dataset.ci)); redraw(); }
    });
    root.addEventListener('input', e => {
      const ct = e.target.closest('[data-nct]');
      if (ct) { const d = ct.dataset.nct, id = ct.dataset.ci, val = ct.value; clearTimeout(saveT[d + id]); saveT[d + id] = setTimeout(() => setChecks(d, chk => chk.map(c => c.id === id ? Object.assign({}, c, { t: val }) : c)), 400); return; }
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
  P.weeknote = { html, bind, grow };
})();
