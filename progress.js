/* plann'er — progression du jour : heures cochées / heures prévues, pour les catégories choisies */
(function () {
  const P = window.P, C = window.PCore, S = P.store, U = P.ui, PL = P.planner;
  const { esc } = U;
  const cats = () => {
    const r = S.get('settings', 'progress'), rev = PL.revCatId();
    let list = (r && r.cats && r.cats.length) ? r.cats.slice() : [rev];
    // l'ancienne catégorie Révisions supprimée est remplacée par la nouvelle
    list = list.map(id => (id === 'cat-revisions' && !S.get('categories', id)) ? rev : id).filter((id, i, a) => a.indexOf(id) === i && S.get('categories', id));
    return list.length ? list : [rev];
  };
  // jours comptés : [] = aujourd'hui seulement ; sinon des jours de la semaine (0 = dimanche … 6 = samedi), 7 au maximum
  const dayList = () => { const r = S.get('settings', 'progress'); return (r && Array.isArray(r.days)) ? r.days.slice(0, 7) : []; };
  const dates = () => {
    const today = C.parisToday(), ds = dayList();
    if (!ds.length) return [today];
    const ws = PL.weekStart(today), out = [];
    for (let k = 0; k < 7; k++) { const d = C.addDays(ws, k); if (ds.includes(C.weekday(d))) out.push(d); }
    return out.length ? out : [today];
  };
  const ORDER = [1, 2, 3, 4, 5, 6, 0];
  const daysLabel = () => { const ds = dayList(); if (!ds.length) return 'Aujourd’hui'; if (ds.length === 7) return 'Toute la semaine'; return ORDER.filter(d => ds.includes(d)).map(d => U.cap(U.DAYS[d].slice(0, 3)) + '.').join(' '); };
  const fmtH = m => { m = Math.round(m); const h = Math.floor(m / 60), mm = m % 60; return h ? `${h} h${mm ? ' ' + String(mm).padStart(2, '0') : ''}` : `${mm} min`; };
  const PR = P.progress = {
    cats,
    dates, dayList, daysLabel,
    compute(days = dates()) {
      if (typeof days === 'string') days = [days];
      const set = new Set(cats());
      let total = 0, done = 0;
      for (const day of days) {
        for (const i of PL.instances(day, day, { all: true })) {
          if (!set.has(i.categoryId) || i.date !== day || i.item.readonly) continue;
          if (!(i.kind === 'timed' && i.start) && !(+i.duration > 0)) continue;
          const d = PL.duration(i) || 0; total += d; if (i.done) done += d;
        }
        if (set.has(PL.revCatId()) && P.weeknote) for (const c of P.weeknote.revItems(day)) { if (!c.minutes) continue; total += c.minutes; if (c.done) done += c.minutes; }
      }
      return { total, done, pct: total ? Math.round(done / total * 100) : 100 };
    },
    label() { return cats().map(id => U.catName(id)).join(' + '); },
    fmtH,
    card() {
      const r = PR.compute();
      return `<section class="card dayprog" data-prog>
        <div class="prog-ring" style="--p:${r.pct * 3.6}deg"><b>${r.pct}<small>%</small></b></div>
        <div class="prog-txt"><small>${esc(daysLabel())} · ${esc(PR.label())}</small>
          <b>${r.total ? `${fmtH(r.done)} sur ${fmtH(r.total)}` : 'Rien de prévu'}</b>
          <span>${r.total ? (r.pct >= 100 ? 'Tout est fait, bravo ! 🎉' : 'travaillées') : (dayList().length ? 'aucune tâche avec horaire ou durée ces jours-là' : 'aucune tâche avec horaire ou durée aujourd’hui')}</span></div>
        <button class="icon-btn" data-progset aria-label="Choisir les catégories">⚙︎</button></section>`;
    },
    bar() {
      const r = PR.compute();
      return `<button class="progbar" data-progset><span class="pb-l">${esc(PR.label())}${dayList().length ? ' · ' + esc(daysLabel()) : ''}</span><span class="pb-track"><i style="width:${r.pct}%"></i></span><b>${r.pct} %</b><small>${r.total ? `${fmtH(r.done)} / ${fmtH(r.total)}` : ''}</small></button>`;
    },
    settings() {
      const cur = new Set(cats()), dsel = new Set(dayList());
      const s = U.sheet(`<p class="muted small">Le pourcentage compte les heures des tâches <b>avec horaire ou avec une durée</b> cochées, par rapport aux heures prévues. Sans tâche prévue : 100 %.</p>
        <h4 class="section">Jours comptés</h4>
        <label class="frow"><span>Aujourd’hui seulement</span><input type="checkbox" class="switch" data-ptoday ${dsel.size ? '' : 'checked'}></label>
        <div class="wdays pdays">${ORDER.map(d => `<button type="button" data-pd="${d}" class="${dsel.has(d) ? 'on' : ''}">${U.cap(U.DAYS[d].slice(0, 2))}</button>`).join('')}</div>
        <p class="muted small">Choisis jusqu’à 7 jours de la semaine en cours (elle commence le ${U.cap(PL.weekModeLabel())}).</p>
        <h4 class="section">Catégories comptées</h4>
        <div class="flist">${U.categories().map(c => `<label class="frow"><i class="sw" style="background:${c.color}"></i><span>${esc(c.name)}</span><input type="checkbox" class="switch" data-pc2="${c.id}" ${cur.has(c.id) ? 'checked' : ''}></label>`).join('')}</div>
        <button class="btn primary block" data-ok>Enregistrer</button>`, { title: 'Pourcentage', cls: 'small' });
      const sync = () => { s.el.querySelectorAll('[data-pd]').forEach(b => b.classList.toggle('on', dsel.has(+b.dataset.pd))); s.el.querySelector('[data-ptoday]').checked = !dsel.size; };
      s.el.addEventListener('click', e => { const b = e.target.closest('[data-pd]'); if (!b) return; const d = +b.dataset.pd; dsel.has(d) ? dsel.delete(d) : dsel.add(d); sync(); });
      s.el.querySelector('[data-ptoday]').addEventListener('change', e => { if (e.target.checked) dsel.clear(); else if (!dsel.size) dsel.add(C.weekday(C.parisToday())); sync(); });
      s.el.querySelector('[data-ok]').onclick = () => {
        const sel = [...s.el.querySelectorAll('[data-pc2]:checked')].map(x => x.dataset.pc2);
        if (!sel.length) { U.toast('Choisis au moins une catégorie.'); return; }
        S.put('settings', { id: 'progress', cats: sel, days: [...dsel].slice(0, 7) }); s.close();
      };
    },
  };
  document.addEventListener('click', e => { if (e.target.closest('[data-progset]')) { e.stopPropagation(); PR.settings(); } }, true);
})();
