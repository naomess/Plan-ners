/* plann'er — onglet Révisions : planning (révisions, devoirs, contrôles), dossiers photos, note « Ma semaine » */
(function () {
  const P = window.P, C = window.PCore, S = P.store, U = P.ui, PL = P.planner;
  const { esc } = U;
  const CAND = ['cat-revisions', 'cat-devoirs', 'cat-controles', 'cat-epreuves'];
  const st = {
    date: C.parisToday(), seg: localStorage.getItem('planner.rev.seg') || 'folders',
    cats: new Set(JSON.parse(localStorage.getItem('planner.rev.cats') || '["cat-revisions","cat-devoirs","cat-controles"]')),
  };
  let root, pendingRender = false;

  /* ---------------- Planning ---------------- */
  function layout(timed) {
    const ev = timed.map(i => { const s = C.toMin(i.start); let e = C.toMin(i.end || i.start); if (e <= s) e = s + 15; return { i, s, e }; });
    let cluster = [], clusters = [], maxE = -1;
    for (const x of ev) { if (x.s >= maxE && cluster.length) { clusters.push(cluster); cluster = []; } cluster.push(x); maxE = Math.max(maxE, x.e); }
    if (cluster.length) clusters.push(cluster);
    for (const cl of clusters) { const cols = []; for (const x of cl) { let c = cols.findIndex(end => end <= x.s); if (c < 0) { c = cols.length; cols.push(0); } cols[c] = x.e; x.col = c; } cl.forEach(x => { x.ncol = cols.length; }); }
    return ev;
  }
  function planHTML() {
    const d = st.date, today = C.parisToday();
    const list = PL.instances(d, d, { all: true }).filter(i => st.cats.has(i.categoryId));
    const top = list.filter(i => !(i.kind === 'timed' && i.start && i.date === d)).sort((a, b) => (b.priority ? 1 : 0) - (a.priority ? 1 : 0) || a.title.localeCompare(b.title));
    const timed = list.filter(i => i.kind === 'timed' && i.start && i.date === d).sort((a, b) => a.start.localeCompare(b.start));
    const chips = CAND.filter(id => S.get('categories', id)).map(id => `<button class="cchip ${st.cats.has(id) ? 'on' : ''}" data-rcat="${id}" style="--c:${U.catColor(id)}">${esc(U.catName(id))}</button>`).join('');
    const row = i => {
      const ck = !i.item.readonly;
      return `<div class="row-item ${i.done ? 'done' : ''} ${i.kind === 'allday' ? 'allday' : ''}" style="--c:${U.catColor(i.categoryId)}" data-rkey="${esc(i.key)}">
        ${ck ? `<button class="check ${i.done ? 'on' : ''}" data-rcheck="${esc(i.key)}" aria-label="Cocher"></button>` : '<span class="bar"></span>'}
        <div class="ri-txt"><span class="ri-title">${i.priority ? '<i class="prio"></i>' : ''}${esc(i.title)}${i.warn ? ' <span class="warn">⚠️</span>' : ''}</span><small>${esc(U.catName(i.categoryId))}${i.kind === 'allday' ? ' · journée entière' : ''}</small></div></div>`;
    };
    let tl = '';
    if (timed.length) {
      let a = 24, b = 0;
      for (const i of timed) { a = Math.min(a, Math.floor(C.toMin(i.start) / 60)); b = Math.max(b, Math.ceil(C.toMin(i.end || i.start) / 60)); }
      if (b - a < 4) { a = Math.max(0, a - 1); b = Math.min(24, Math.max(b + 1, a + 4)); }
      const ppm = 0.6, H = (b - a) * 60 * ppm;
      let h = '';
      for (let x = a; x <= b; x++) h += `<div class="hour" style="top:${(x - a) * 60 * ppm}px"><span>${String(x % 24).padStart(2, '0')}</span></div>`;
      const now = C.parisNowMin();
      for (const x of layout(timed)) {
        const i = x.i, top = (x.s - a * 60) * ppm, hg = Math.max(20, (x.e - x.s) * ppm - 2);
        const p = d === today ? Math.max(0, Math.min(1, (now - x.s) / (x.e - x.s))) : 0;
        const ck = !i.item.readonly;
        h += `<div class="blk ${i.done ? 'done' : ''} ${hg < 34 ? 'tiny' : ''} ${d === today && now >= x.s && now < x.e ? 'live' : ''}" data-rkey="${esc(i.key)}" style="top:${top}px;height:${hg}px;left:calc(${(x.col / x.ncol) * 100}% + 2px);width:calc(${100 / x.ncol}% - 4px);--c:${U.catColor(i.categoryId)};--p:${p * 100}%">
          <div class="fill"></div><div class="blk-in">${ck ? `<button class="check sm ${i.done ? 'on' : ''}" data-rcheck="${esc(i.key)}"></button>` : ''}<span class="b-title">${i.priority ? '<i class="prio"></i>' : ''}${esc(i.title)}${i.warn ? ' ⚠️' : ''}</span><small>${i.start}–${i.end || ''}</small></div></div>`;
      }
      if (d === today && now >= a * 60 && now <= b * 60) h += `<div class="nowline" style="top:${(now - a * 60) * ppm}px"><i></i></div>`;
      tl = `<div class="tl-wrap rtl"><div class="timeline" style="height:${H}px">${h}</div></div>`;
    }
    return `<section class="card rplan">
      <div class="daynav">
        <button class="icon-btn" data-rnav="-1" aria-label="Jour précédent">‹</button>
        <div class="dtitle" data-r="today"><h2>${U.fmtLong(d)}</h2>${d === today ? '<small>Aujourd’hui</small>' : '<small class="link">Revenir à aujourd’hui</small>'}</div>
        <button class="icon-btn" data-rnav="1" aria-label="Jour suivant">›</button>
      </div>
      <div class="cat-chips rchips">${chips}</div>
      ${top.length ? `<div class="list">${top.map(row).join('')}</div>` : ''}
      ${tl}
      ${!top.length && !timed.length ? '<p class="muted small center">Rien de prévu ce jour-là.</p>' : ''}
    </section>`;
  }

  /* ---------------- Dossiers ---------------- */
  const folders = () => S.list('folders').sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const photosOf = fid => S.list('photos').filter(p => p.folderId === fid).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  function foldersHTML() {
    const fs = folders();
    return `<div class="folders">${fs.map(f => { const n = photosOf(f.id).length; return `<button class="folder" data-folder="${f.id}" style="--c:${f.color || '#ff8fb6'}"><span class="ficon">📁</span><b>${esc(f.name)}</b><small>${n} photo${n > 1 ? 's' : ''}</small></button>`; }).join('')}
      <button class="folder add" data-r="newfolder"><span class="ficon">＋</span><b>Nouveau dossier</b><small>&nbsp;</small></button></div>`;
  }
  async function newFolder() {
    const s = U.sheet(`<form><div class="field"><label>Nom du dossier</label><input name="n" maxlength="40" placeholder="Ex. Histoire – chapitre 3" required></div>
      <div class="field"><label>Couleur</label><div class="cat-chips">${['#ff8fb6', '#7c5cff', '#3d8bff', '#19b3a1', '#f5b400', '#ff8a3d', '#e53935'].map((c, i) => `<button type="button" class="swatch ${i ? '' : 'on'}" data-col="${c}" style="background:${c}"></button>`).join('')}</div></div>
      <button class="btn primary block">Créer le dossier</button></form>`, { title: 'Nouveau dossier', cls: 'small form' });
    const f = s.el.querySelector('form'); let color = '#ff8fb6';
    setTimeout(() => f.n.focus(), 300);
    f.addEventListener('click', e => { const b = e.target.closest('[data-col]'); if (b) { color = b.dataset.col; f.querySelectorAll('[data-col]').forEach(x => x.classList.toggle('on', x === b)); } });
    f.addEventListener('submit', e => { e.preventDefault(); const n = f.n.value.trim(); if (!n) return; const r = S.put('folders', { id: C.uid(), name: n, color, createdAt: Date.now() }); s.close(); openFolder(r.id); });
  }
  function openFolder(fid) {
    const s = U.sheet('', { title: '', full: true, cls: 'folder-sheet' });
    const thumbs = new Map();
    const draw = () => {
      const f = S.get('folders', fid); if (!f) { s.close(); return; }
      s.setTitle('📁 ' + f.name);
      const ps = photosOf(fid);
      s.el.innerHTML = `<div class="fold-actions">
          <label class="btn primary">＋ Ajouter des photos<input type="file" accept="image/*" multiple data-add hidden></label>
          <button class="btn soft" data-fr="rename">Renommer</button>
          <button class="btn danger-soft" data-fr="delete">Supprimer</button></div>
        <p class="muted small">${ps.length ? `${ps.length} photo${ps.length > 1 ? 's' : ''} · touche une photo pour l’agrandir` : 'Dossier vide : ajoute des photos de tes cours, fiches ou exercices.'}</p>
        <div class="pgrid">${ps.map((p, i) => `<button class="pthumb" data-ph="${i}" data-pid="${p.id}"><img alt="" ${thumbs.get(p.id) ? `src="${thumbs.get(p.id)}"` : ''}><span class="spin"></span></button>`).join('')}</div>`;
      ps.forEach(p => {
        if (thumbs.has(p.id)) return;
        P.photos.get(p.id + '_t').then(v => { if (!v) return; thumbs.set(p.id, v); const im = s.el.querySelector(`[data-pid="${p.id}"] img`); if (im) im.src = v; });
      });
    };
    draw();
    const off = S.on(w => { if (w === 'photos' || w === 'folders' || w === 'remote') draw(); });
    const c0 = s.close; s.close = () => { off(); c0(); };
    s.el.addEventListener('change', async e => {
      if (!e.target.matches('[data-add]')) return;
      const files = [...e.target.files]; e.target.value = '';
      let n = 0;
      for (const file of files) {
        n++; U.toast(`Ajout de la photo ${n}/${files.length}…`);
        try {
          const id = C.uid();
          const [full, th] = await Promise.all([P.photos.compress(file, 1600, 0.72), P.photos.compress(file, 360, 0.6)]);
          await P.photos.put(id, full); await P.photos.put(id + '_t', th);
          thumbs.set(id, th);
          S.put('photos', { id, folderId: fid, createdAt: Date.now() + n });
        } catch (err) { U.toast('Une photo n’a pas pu être ajoutée.'); }
      }
      U.toast(files.length > 1 ? `${files.length} photos ajoutées ✔︎` : 'Photo ajoutée ✔︎');
    });
    s.el.addEventListener('click', async e => {
      const t = e.target.closest('[data-ph]');
      if (t) { viewer(fid, +t.dataset.ph); return; }
      const a = e.target.closest('[data-fr]'); if (!a) return;
      const f = S.get('folders', fid);
      if (a.dataset.fr === 'rename') {
        const s2 = U.sheet(`<form><div class="field"><label>Nouveau nom</label><input name="n" value="${esc(f.name)}" maxlength="40" required></div><button class="btn primary block">Renommer</button></form>`, { title: 'Renommer le dossier', cls: 'small form' });
        s2.el.querySelector('form').addEventListener('submit', ev => { ev.preventDefault(); const v = ev.target.n.value.trim(); if (v) S.patch('folders', fid, { name: v }); s2.close(); });
      } else if (a.dataset.fr === 'delete') {
        const ps = photosOf(fid);
        if (!(await U.confirmBox('Supprimer ce dossier ?', ps.length ? `Le dossier « ${f.name} » et ses ${ps.length} photo(s) seront supprimés sur l’iPhone et l’iPad.` : `Le dossier « ${f.name} » sera supprimé.`, 'Supprimer'))) return;
        ps.forEach(p => { S.remove('photos', p.id); P.photos.del(p.id); P.photos.del(p.id + '_t'); });
        S.remove('folders', fid); s.close(); U.toast('Dossier supprimé');
      }
    });
  }
  function viewer(fid, idx) {
    const v = document.createElement('div');
    v.className = 'viewer'; v.style.zIndex = U.nextZ();
    document.body.appendChild(v);
    const show = async () => {
      const ps = photosOf(fid);
      if (!ps.length) { close(); return; }
      idx = Math.max(0, Math.min(ps.length - 1, idx));
      const p = ps[idx];
      v.innerHTML = `<div class="v-top"><button class="v-btn" data-v="close" aria-label="Fermer">✕</button><span>${idx + 1} / ${ps.length}</span><button class="v-btn" data-v="del" aria-label="Supprimer">🗑</button></div>
        <div class="v-img"><img alt=""><span class="spin"></span></div>
        <div class="v-nav"><button class="v-btn" data-v="prev" ${idx ? '' : 'disabled'}>‹</button><button class="v-btn" data-v="next" ${idx < ps.length - 1 ? '' : 'disabled'}>›</button></div>`;
      const im = v.querySelector('img');
      const th = await P.photos.get(p.id + '_t'); if (th && !im.src) im.src = th;
      const full = await P.photos.get(p.id);
      if (full) im.src = full;
      else if (!th) v.querySelector('.v-img').insertAdjacentHTML('beforeend', '<p class="v-miss">Photo pas encore disponible sur cet appareil (connexion nécessaire).</p>');
      v.querySelector('.spin') && v.querySelector('.spin').remove();
    };
    const close = () => v.remove();
    v.addEventListener('click', async e => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      if (b.dataset.v === 'close') close();
      if (b.dataset.v === 'prev') { idx--; show(); }
      if (b.dataset.v === 'next') { idx++; show(); }
      if (b.dataset.v === 'del') {
        const p = photosOf(fid)[idx];
        if (await U.confirmBox('Supprimer cette photo ?', '', 'Supprimer')) { S.remove('photos', p.id); P.photos.del(p.id); P.photos.del(p.id + '_t'); show(); }
      }
    });
    let sx = null;
    v.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
    v.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 60) { idx += dx < 0 ? 1 : -1; show(); } }, { passive: true });
    show();
  }

  /* ---------------- Ma semaine ---------------- */
  function weekHTML() {
    const today = C.parisToday();
    let h = '';
    for (let k = 0; k < 7; k++) {
      const d = C.addDays(today, k), n = S.get('notes', 'day-' + d);
      h += `<div class="wday"><div class="wd-h">${U.fmtLong(d)}${k === 0 ? ' <small>aujourd’hui</small>' : ''}</div>
        <textarea data-wday="${d}" rows="2" placeholder="Écris ici…">${esc(n ? n.text || '' : '')}</textarea></div>`;
    }
    return `<div class="weeknote">${h}</div>`;
  }
  const saveT = {};
  function grow(t) { t.style.height = 'auto'; t.style.height = Math.max(46, t.scrollHeight) + 'px'; }

  /* ---------------- Rendu ---------------- */
  function render(el) {
    root = el || root;
    if (!root) return;
    const a = document.activeElement;
    if (a && a.matches && a.matches('[data-wday]') && root.contains(a)) { pendingRender = true; return; }
    pendingRender = false;
    const y = root.scrollTop;
    root.innerHTML = `<header class="topbar plain"><div class="brand">Révisions</div><button class="pill" data-r="add">＋ Révision</button></header>
      ${planHTML()}
      <div class="seg rseg">${[['folders', '📁 Dossiers'], ['week', '📝 Ma semaine']].map(([k, l]) => `<button data-rseg="${k}" class="${st.seg === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <section class="rlower">${st.seg === 'folders' ? foldersHTML() : weekHTML()}</section>`;
    root.querySelectorAll('[data-wday]').forEach(grow);
    root.scrollTop = y;
  }
  function bind(el) {
    el.addEventListener('click', e => {
      const ck = e.target.closest('[data-rcheck]');
      if (ck) { e.stopPropagation(); const inst = P.home.findVisible(ck.dataset.rcheck); if (inst) PL.toggleDone(inst); return; }
      const it = e.target.closest('[data-rkey]'); if (it) { const inst = P.home.findVisible(it.dataset.rkey); if (inst) P.itemForm.open(inst); return; }
      const nv = e.target.closest('[data-rnav]'); if (nv) { st.date = C.addDays(st.date, +nv.dataset.rnav); render(); return; }
      const rc = e.target.closest('[data-rcat]');
      if (rc) { const id = rc.dataset.rcat; st.cats.has(id) ? st.cats.delete(id) : st.cats.add(id); localStorage.setItem('planner.rev.cats', JSON.stringify([...st.cats])); render(); return; }
      const sg = e.target.closest('[data-rseg]'); if (sg) { st.seg = sg.dataset.rseg; localStorage.setItem('planner.rev.seg', st.seg); render(); return; }
      const fo = e.target.closest('[data-folder]'); if (fo) { openFolder(fo.dataset.folder); return; }
      const a = e.target.closest('[data-r]'); if (!a) return;
      if (a.dataset.r === 'add') P.itemForm.open(null, { date: st.date, categoryId: 'cat-revisions' });
      if (a.dataset.r === 'today') { st.date = C.parisToday(); render(); }
      if (a.dataset.r === 'newfolder') newFolder();
    });
    el.addEventListener('input', e => {
      const t = e.target.closest('[data-wday]'); if (!t) return;
      grow(t);
      const d = t.dataset.wday;
      clearTimeout(saveT[d]);
      saveT[d] = setTimeout(() => S.put('notes', { id: 'day-' + d, date: d, text: t.value }, { silent: true }), 400);
    });
    el.addEventListener('focusout', e => {
      const t = e.target.closest('[data-wday]'); if (!t) return;
      const d = t.dataset.wday; clearTimeout(saveT[d]);
      const cur = S.get('notes', 'day-' + d);
      if (!cur || cur.text !== t.value) S.put('notes', { id: 'day-' + d, date: d, text: t.value }, { silent: true });
      setTimeout(() => { if (pendingRender) render(); }, 50);
    });
  }
  let bound = false;
  P.revisions = { mount(el) { if (!bound) { bind(el); bound = true; } render(el); }, render: () => render(), st };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && P.app && P.app.tab === 'revisions') render(); });
})();
