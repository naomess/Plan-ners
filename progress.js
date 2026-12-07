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
  const fmtH = m => { m = Math.round(m); const h = Math.floor(m / 60), mm = m % 60; return h ? `${h} h${mm ? ' ' + String(mm).padStart(2, '0') : ''}` : `${mm} min`; };
  const PR = P.progress = {
    cats,
    compute(day = C.parisToday()) {
      const set = new Set(cats());
      let total = 0, done = 0;
      for (const i of PL.instances(day, day, { all: true })) {
        if (!set.has(i.categoryId) || i.date !== day || i.item.readonly) continue;
        if (!(i.kind === 'timed' && i.start) && !(+i.duration > 0)) continue;
        const d = PL.duration(i) || 0; total += d; if (i.done) done += d;
      }
      if (set.has(PL.revCatId()) && P.weeknote) for (const c of P.weeknote.revItems(day)) { if (!c.minutes) continue; total += c.minutes; if (c.done) done += c.minutes; }
      return { total, done, pct: total ? Math.round(done / total * 100) : 100 };
    },
    label() { return cats().map(id => U.catName(id)).join(' + '); },
    fmtH,
    card() {
      const r = PR.compute();
      return `<section class="card dayprog" data-prog>
        <div class="prog-ring" style="--p:${r.pct * 3.6}deg"><b>${r.pct}<small>%</small></b></div>
        <div class="prog-txt"><small>Aujourd’hui · ${esc(PR.label())}</small>
          <b>${r.total ? `${fmtH(r.done)} sur ${fmtH(r.total)}` : 'Rien de prévu'}</b>
          <span>${r.total ? (r.pct >= 100 ? 'Tout est fait, bravo ! 🎉' : 'travaillées') : 'aucune tâche avec horaire ou durée aujourd’hui'}</span></div>
        <button class="icon-btn" data-progset aria-label="Choisir les catégories">⚙︎</button></section>`;
    },
    bar() {
      const r = PR.compute();
      return `<button class="progbar" data-progset><span class="pb-l">${esc(PR.label())}</span><span class="pb-track"><i style="width:${r.pct}%"></i></span><b>${r.pct} %</b><small>${r.total ? `${fmtH(r.done)} / ${fmtH(r.total)}` : ''}</small></button>`;
    },
    settings() {
      const cur = new Set(cats());
      const s = U.sheet(`<p class="muted small">Le pourcentage compte les heures des tâches <b>avec horaire ou avec une durée</b> cochées aujourd’hui, par rapport aux heures prévues. Sans tâche prévue : 100 %.</p>
        <div class="flist">${U.categories().map(c => `<label class="frow"><i class="sw" style="background:${c.color}"></i><span>${esc(c.name)}</span><input type="checkbox" class="switch" data-pc2="${c.id}" ${cur.has(c.id) ? 'checked' : ''}></label>`).join('')}</div>
        <button class="btn primary block" data-ok>Enregistrer</button>`, { title: 'Catégories comptées', cls: 'small' });
      s.el.querySelector('[data-ok]').onclick = () => {
        const sel = [...s.el.querySelectorAll('[data-pc2]:checked')].map(x => x.dataset.pc2);
        if (!sel.length) { U.toast('Choisis au moins une catégorie.'); return; }
        S.put('settings', { id: 'progress', cats: sel }); s.close();
      };
    },
  };
  document.addEventListener('click', e => { if (e.target.closest('[data-progset]')) { e.stopPropagation(); PR.settings(); } }, true);
})();
