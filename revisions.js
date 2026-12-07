/* plann'er — onglet Révisions : planning (révisions, devoirs, contrôles), dossiers photos, note « Ma semaine » */
(function () {
  const P = window.P, C = window.PCore, S = P.store, U = P.ui, PL = P.planner;
  const { esc } = U;
  const CANDF = () => [PL.revCatId(), 'cat-devoirs', 'cat-controles', 'cat-epreuves'];
  const st = {
    date: C.parisToday(), view: localStorage.getItem('planner.rev.view') || 'day', seg: localStorage.getItem('planner.rev.seg') || 'folders',
    cats: new Set(JSON.parse(localStorage.getItem('planner.rev.cats') || '["cat-revisions","cat-devoirs","cat-controles"]')),
    open: false,
  };
  let root, pendingRender = false;
  // étiquettes affichées : les catégories scolaires + celles ajoutées avec ＋
  const fixCats = () => { const rev = PL.revCatId(); if (st.cats.has('cat-revisions') && !S.get('categories', 'cat-revisions')) { st.cats.delete('cat-revisions'); st.cats.add(rev); } };
  const shownCats = () => { fixCats(); const C0 = CANDF(); const ids = C0.concat([...st.cats].filter(id => !C0.includes(id))); return ids.filter(id => S.get('categories', id)); };
  const plusChip = '<button class="cchip more" data-rcatadd aria-label="Ajouter des catégories">＋</button><button class="cchip tt-chip" data-ttopen>🗓 Emploi du temps</button>';
  function catsSheet() {
    const s = U.sheet(`<p class="muted small">Choisis les catégories affichées dans la journée et la semaine de l’onglet Révisions.</p>
      <div class="flist">${U.categories().map(c => `<label class="frow"><i class="sw" style="background:${c.color}"></i><span>${esc(c.name)}</span><input type="checkbox" class="switch" data-rc2="${c.id}" ${st.cats.has(c.id) ? 'checked' : ''}></label>`).join('')}</div>
      <button class="btn primary block" data-ok>Enregistrer</button>`, { title: 'Catégories affichées', cls: 'small' });
    s.el.querySelector('[data-ok]').onclick = () => {
      st.cats = new Set([...s.el.querySelectorAll('[data-rc2]:checked')].map(x => x.dataset.rc2));
      localStorage.setItem('planner.rev.cats', JSON.stringify([...st.cats])); s.close(); render();
    };
  }

  /* ---------------- Planning ---------------- */
  function layout(timed) {
    const ev = timed.map(i => { const s = C.toMin(i.start); let e = C.toMin(i.end || i.start); if (e <= s) e = s + 15; return { i, s, e, perm: !!i.perm }; })
      .sort((a, b) => a.s - b.s || (a.perm ? 1 : 0) - (b.perm ? 1 : 0));
    let cluster = [], clusters = [], maxE = -1;
    for (const x of ev) { if (x.s >= maxE && cluster.length) { clusters.push(cluster); cluster = []; } cluster.push(x); maxE = Math.max(maxE, x.e); }
    if (cluster.length) clusters.push(cluster);
    for (const cl of clusters) {
      const cols = []; // chaque colonne = liste d'intervalles ; cours normaux d'abord, Perm ensuite (donc à droite)
      for (const x of cl.filter(y => !y.perm).concat(cl.filter(y => y.perm))) {
        let c = cols.findIndex(col => col.every(([a, b]) => b <= x.s || a >= x.e));
        if (c < 0) { c = cols.length; cols.push([]); }
        cols[c].push([x.s, x.e]); x.col = c;
      }
      cl.forEach(x => { x.ncol = cols.length; });
    }
    return ev;
  }
  const TT = () => P.timetable;
  function courseBlock(c, x, a, ppm) {
    const top = (x.s - a * 60) * ppm, hg = Math.max(20, (x.e - x.s) * ppm - 2);
    return `<div class="blk course ${c.perm ? 'perm' : ''} ${c.label ? 'has-eval' : ''} ${hg < 34 ? 'tiny' : ''}" data-course="${c.id}|${c.date}" style="top:${top}px;height:${hg}px;left:calc(${(x.col / x.ncol) * 100}% + 2px);width:calc(${100 / x.ncol}% - 4px)">
      <div class="blk-in"><span class="b-title">${c.perm ? '<s>' + esc(c.subject) + '</s>' + (c.exam ? '' : ' <em class="perm-tag">Perm</em>') : esc(c.subject)}${c.warn ? ' ⚠️' : ''}</span>${c.exam ? '<small class="exam-grey">ÉPREUVE COMMUNE</small>' : `<small>${c.start}–${c.end}</small>`}</div>${c.label ? `<div class="eval-tag">${c.label}</div>` : ''}${c.note && hg >= 34 ? `<div class="c-note">${esc(c.note)}</div>` : ''}</div>`;
  }
  function weekHTML2() {
    const start = PL.weekStart(st.date), end = C.addDays(start, 6), today = C.parisToday();
    const showTT = TT() && TT().shown();
    const all = PL.instances(start, end, { all: true }).filter(i => st.cats.has(i.categoryId) || (showTT && i.categoryId === 'cat-epreuves' && i.kind === 'timed' && i.start));
    const [, m1, d1] = start.split('-').map(Number), [, m2, d2] = end.split('-').map(Number);
    const title = `Du ${d1}${m1 !== m2 ? ' ' + U.MONTHS[m1 - 1] : ''} au ${d2} ${U.MONTHS[m2 - 1]}`;
    let cols = '';
    for (let k = 0; k < 7; k++) {
      const d = C.addDays(start, k);
      const its = all.filter(i => i.date <= d && (i.endDate || i.date) >= d)
        .sort((a, b) => (a.kind === 'timed' ? 1 : 0) - (b.kind === 'timed' ? 1 : 0) || (a.start || '').localeCompare(b.start || ''));
      cols += `<div class="wcol ${d === today ? 'today' : ''}">
        <button class="wc-h" data-wopen="${d}"><b>${U.DAYS[C.weekday(d)].slice(0, 3)}.</b><span>${+d.slice(8)}</span>${showTT && C.weekday(d) >= 1 && C.weekday(d) <= 5 && TT().weekType(d) ? `<i class="ab">${TT().weekType(d)}</i>` : ''}</button>
        <div class="wc-items">${showTT ? TT().coursesOn(d).map(c => `<div class="wi course ${c.perm ? 'perm' : ''}" data-course="${c.id}|${d}"><span><em>${c.start}</em> ${c.perm ? '<s>' + esc(c.subject) + '</s> ' + (c.exam ? '<b class="exam-mini">ÉPREUVE COMMUNE</b>' : 'Perm') : esc(c.subject)}${c.warn ? ' ⚠️' : ''}${c.label ? ` <b class="eval-mini">${c.label}</b>` : ''}</span></div>`).join('') : ''}${its.map(i => `<div class="wi ${i.done ? 'done' : ''} ${i.categoryId === 'cat-epreuves' && i.kind === 'timed' ? 'exam-w' : ''}" style="--c:${U.catColor(i.categoryId)}" data-rkey="${esc(i.key)}">
          ${PL.canCheck(i) ? `<button class="wck ${i.done ? 'on' : ''}" data-rcheck="${esc(i.key)}" aria-label="Cocher"></button>` : ''}
          <span>${i.priority ? '<i class="prio"></i>' : ''}${i.kind === 'timed' && i.start ? `<em>${i.start}</em> ` : ''}${esc(i.title)}${i.warn ? ' ⚠️' : ''}</span></div>`).join('') || '<span class="wc-empty">—</span>'}</div></div>`;
    }
    return `<div class="daynav">
        <button class="icon-btn" data-rnav="-7" aria-label="Semaine précédente">‹</button>
        <div class="dtitle" data-r="today"><h2>${title}</h2>${PL.weekStart(today) === start ? '<small>Cette semaine</small>' : '<small class="link">Revenir à cette semaine</small>'}</div>
        <button class="icon-btn" data-rnav="7" aria-label="Semaine suivante">›</button></div>
      <button class="pill small ghost wstart" data-wstart>Début : ${PL.weekModeLabel()} ▾</button>
      <div class="wgrid">${cols}</div>`;
  }
  function planHTML() {
    const viewSeg = `<div class="seg small rview">${[['day', 'Jour'], ['week', 'Semaine']].map(([k, l]) => `<button data-rview="${k}" class="${st.view === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    if (st.view === 'week') {
      const chips0 = shownCats().map(id => `<button class="cchip ${st.cats.has(id) ? 'on' : ''}" data-rcat="${id}" style="--c:${U.catColor(id)}">${esc(U.catName(id))}</button>`).join('');
      return `<section class="card rplan">${viewSeg}${weekHTML2()}<div class="cat-chips rchips">${chips0}${plusChip}</div></section>`;
    }
    const d = st.date, today = C.parisToday();
    const isExam = i => i.categoryId === 'cat-epreuves' && i.kind === 'timed' && i.start;
    const list = PL.instances(d, d, { all: true }).filter(i => st.cats.has(i.categoryId) || (isExam(i) && TT() && TT().shown()));
    const top = list.filter(i => !(i.kind === 'timed' && i.start && i.date === d)).sort((a, b) => (b.priority ? 1 : 0) - (a.priority ? 1 : 0) || a.title.localeCompare(b.title));
    const timed = list.filter(i => i.kind === 'timed' && i.start && i.date === d).sort((a, b) => a.start.localeCompare(b.start));
    const courses = TT() && TT().shown() ? TT().coursesOn(d) : [];
    const chips = shownCats().map(id => `<button class="cchip ${st.cats.has(id) ? 'on' : ''}" data-rcat="${id}" style="--c:${U.catColor(id)}">${esc(U.catName(id))}</button>`).join('');
    const row = i => {
      const ck = PL.canCheck(i);
      return `<div class="row-item ${i.done ? 'done' : ''} ${i.kind === 'allday' ? 'allday' : ''}" style="--c:${U.catColor(i.categoryId)}" data-rkey="${esc(i.key)}">
        ${ck ? `<button class="check ${i.done ? 'on' : ''}" data-rcheck="${esc(i.key)}" aria-label="Cocher"></button>` : '<span class="bar"></span>'}
        <div class="ri-txt"><span class="ri-title">${i.priority ? '<i class="prio"></i>' : ''}${esc(i.title)}${i.warn ? ' <span class="warn">⚠️</span>' : ''}</span><small>${esc(U.catName(i.categoryId))}${i.kind === 'allday' ? ' · journée entière' : ''}${+i.duration > 0 ? ' · ' + P.progress.fmtH(+i.duration) : ''}</small></div></div>`;
    };
    let tl = '';
    if (timed.length || courses.length) {
      let a = 24, b = 0;
      for (const i of timed.concat(courses)) { a = Math.min(a, Math.floor(C.toMin(i.start) / 60)); b = Math.max(b, Math.ceil(C.toMin(i.end || i.start) / 60)); }
      if (b - a < 4) { a = Math.max(0, a - 1); b = Math.min(24, Math.max(b + 1, a + 4)); }
      const ppm = 0.6, H = (b - a) * 60 * ppm;
      let h = '';
      for (let x = a; x <= b; x++) h += `<div class="hour" style="top:${(x - a) * 60 * ppm}px"><span>${String(x % 24).padStart(2, '0')}</span></div>`;
      const now = C.parisNowMin();
      const greyed = courses.filter(c => c.exam);
      const timedL = timed.map(i => {
        if (!(TT() && i.categoryId === 'cat-epreuves' && i.kind === 'timed' && i.start && i.end)) return i;
        const g = greyed.filter(c => c.start < i.end && c.end > i.start);
        if (!g.length) return i;
        const st0 = g.reduce((m, c) => c.start < m ? c.start : m, i.start), en0 = g.reduce((m, c) => c.end > m ? c.end : m, i.end);
        return Object.assign({}, i, { realStart: i.start, realEnd: i.end, start: st0, end: en0 });
      });
      for (const x of layout(timedL.concat(courses.map(c => Object.assign({ isCourse: true }, c))))) {
        if (x.i.isCourse) { h += courseBlock(x.i, x, a, ppm); continue; }
        if (x.i.categoryId === 'cat-epreuves' && x.i.kind === 'timed') {
          const i = x.i, top0 = (x.s - a * 60) * ppm, hg0 = Math.max(30, (x.e - x.s) * ppm - 2);
          h += `<div class="blk exam ${i.done ? 'done' : ''}" data-rkey="${esc(i.key)}" style="top:${top0}px;height:${hg0}px;left:calc(${(x.col / x.ncol) * 100}% + 2px);width:calc(${100 / x.ncol}% - 4px)">
            <div class="exam-in"><span class="exam-lbl">ÉPREUVE COMMUNE</span><b class="exam-t">${esc(i.title)}</b><small>${i.realStart || i.start}–${i.realEnd || i.end || ''}</small></div></div>`;
          continue;
        }
        const i = x.i, top = (x.s - a * 60) * ppm, hg = Math.max(20, (x.e - x.s) * ppm - 2);
        const p = d === today ? Math.max(0, Math.min(1, (now - x.s) / (x.e - x.s))) : 0;
        const ck = PL.canCheck(i);
        h += `<div class="blk ${i.done ? 'done' : ''} ${hg < 34 ? 'tiny' : ''} ${d === today && now >= x.s && now < x.e ? 'live' : ''}" data-rkey="${esc(i.key)}" style="top:${top}px;height:${hg}px;left:calc(${(x.col / x.ncol) * 100}% + 2px);width:calc(${100 / x.ncol}% - 4px);--c:${U.catColor(i.categoryId)};--p:${p * 100}%">
          <div class="fill"></div><div class="blk-in">${ck ? `<button class="check sm ${i.done ? 'on' : ''}" data-rcheck="${esc(i.key)}"></button>` : ''}<span class="b-title">${i.priority ? '<i class="prio"></i>' : ''}${esc(i.title)}${i.warn ? ' ⚠️' : ''}</span><small>${i.start}–${i.end || ''}</small></div></div>`;
      }
      if (d === today && now >= a * 60 && now <= b * 60) h += `<div class="nowline" style="top:${(now - a * 60) * ppm}px"><i></i></div>`;
      tl = `<div class="tl-wrap rtl"><div class="timeline" style="height:${H}px">${h}</div></div>`;
    }
    return `<section class="card rplan">${viewSeg}
      <div class="daynav">
        <button class="icon-btn" data-rnav="-1" aria-label="Jour précédent">‹</button>
        <div class="dtitle" data-r="today"><h2>${U.fmtLong(d)}</h2>${d === today ? '<small>Aujourd’hui</small>' : '<small class="link">Revenir à aujourd’hui</small>'}</div>
        <button class="icon-btn" data-rnav="1" aria-label="Jour suivant">›</button>
      </div>
      <div class="cat-chips rchips">${chips}${plusChip}</div>
      ${top.length ? `<div class="list">${top.map(row).join('')}</div>` : ''}
      ${tl}
      ${!top.length && !timed.length && !courses.length ? '<p class="muted small center">Rien de prévu ce jour-là.</p>' : ''}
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
  // zoom à deux doigts, déplacement, double-toucher
  function zoomable(v, box, im) {
    let sc = 1, tx = 0, ty = 0, d0 = 0, s0 = 1, p0 = null, t0x = 0, t0y = 0, lastTap = 0, moved = false;
    v._scale = 1;
    const apply = () => { im.style.transform = `translate(${tx}px, ${ty}px) scale(${sc})`; v._scale = sc; };
    const clampPan = () => { const r = box.getBoundingClientRect(); const mx = (sc - 1) * r.width / 2, my = (sc - 1) * r.height / 2; tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty)); };
    const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    box.addEventListener('touchstart', e => {
      moved = false;
      if (e.touches.length === 2) { d0 = dist(e.touches); s0 = sc; p0 = null; }
      else if (e.touches.length === 1) { p0 = { x: e.touches[0].clientX, y: e.touches[0].clientY }; t0x = tx; t0y = ty; }
    }, { passive: true });
    box.addEventListener('touchmove', e => {
      if (e.touches.length === 2 && d0) { e.preventDefault(); sc = Math.max(1, Math.min(6, s0 * dist(e.touches) / d0)); clampPan(); apply(); moved = true; }
      else if (e.touches.length === 1 && p0 && sc > 1.01) { e.preventDefault(); tx = t0x + e.touches[0].clientX - p0.x; ty = t0y + e.touches[0].clientY - p0.y; clampPan(); apply(); moved = true; }
      else if (p0 && Math.hypot(e.touches[0].clientX - p0.x, e.touches[0].clientY - p0.y) > 10) moved = true;
    }, { passive: false });
    box.addEventListener('touchend', e => {
      if (e.touches.length) return;
      d0 = 0;
      if (sc < 1.05) { sc = 1; tx = 0; ty = 0; apply(); }
      if (!moved) {
        const now = Date.now();
        if (now - lastTap < 300) { if (sc > 1) { sc = 1; tx = 0; ty = 0; } else sc = 2.5; im.style.transition = 'transform .2s'; apply(); setTimeout(() => { im.style.transition = ''; }, 220); lastTap = 0; }
        else lastTap = now;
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
      zoomable(v, v.querySelector('.v-img'), im);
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
    v.addEventListener('touchend', e => { if (sx == null || v._scale > 1.01 || e.touches.length) { sx = null; return; } const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 60) { idx += dx < 0 ? 1 : -1; show(); } }, { passive: true });
    show();
  }

  /* ---------------- Ma semaine ---------------- */
  function weekHTML() {
    const today = C.parisToday();
    let h = '';
    for (let k = 0; k < 7; k++) {
      const d = C.addDays(today, k), n = S.get('notes', 'day-' + d);
      const checks = (n && n.checks) || [];
      h += `<div class="wday"><div class="wd-h">${U.fmtLong(d)}${k === 0 ? ' <small>aujourd’hui</small>' : ''}</div>
        <textarea data-wday="${d}" rows="2" placeholder="Écris ici…">${esc(n ? n.text || '' : '')}</textarea>
        <div class="wchecks">${checks.map(c => `<div class="wckrow ${c.done ? 'done' : ''}"><button class="check sm ${c.done ? 'on' : ''}" data-ncheck="${d}" data-ci="${c.id}" aria-label="Cocher"></button>
          <input value="${esc(c.t)}" data-nct="${d}" data-ci="${c.id}" placeholder="Tâche…" enterkeyhint="next"><button class="wdel" data-ndel="${d}" data-ci="${c.id}" aria-label="Supprimer">✕</button></div>`).join('')}</div>
        <button class="wadd" data-nadd="${d}">☐ Ajouter une case à cocher</button></div>`;
    }
    return `<div class="weeknote">${h}</div>`;
  }
  const saveT = {};
  function setChecks(d, fn) {
    const cur = S.get('notes', 'day-' + d);
    const checks = fn(((cur && cur.checks) || []).map(c => Object.assign({}, c)));
    S.put('notes', { id: 'day-' + d, date: d, checks }, { silent: true });
  }
  function grow(t) { t.style.height = 'auto'; t.style.height = Math.max(46, t.scrollHeight) + 'px'; }

  /* ---------------- Cases de révision de « Ma semaine » ---------------- */
  function revWeekHTML() {
    if (!P.weeknote) return '';
    const today = C.parisToday();
    let rows = '', n = 0, nd = 0;
    for (let k = 0; k < 7; k++) {
      const d = C.addDays(today, k), its = P.weeknote.revItems(d);
      if (!its.length) continue;
      n += its.length; nd += its.filter(c => c.done).length;
      rows += `<div class="rw-day"><div class="rw-h">${k === 0 ? 'Aujourd’hui' : U.fmtLong(d)}</div>${its.map(c => `<div class="rw-it ${c.done ? 'done' : ''}">
        <button class="check sm ${c.done ? 'on' : ''}" data-rwck="${d}|${c.id}" aria-label="Cocher"></button><span>${esc(P.weeknote.cleanText(c.t))}</span>${c.minutes ? `<em>${P.progress.fmtH(c.minutes)}</em>` : ''}</div>`).join('')}</div>`;
    }
    return `<section class="card rweek ${st.open ? 'open' : ''}">
      <button class="rw-toggle" data-rwtoggle><b>📝 Ma semaine révision</b><span>${n ? `${nd}/${n}` : ''}</span><em>${st.open ? '▴' : '▾'}</em></button>
      ${st.open ? `<div class="rw-body">${rows || '<p class="muted small">Dans l’Accueil › 📝, écris une case avec une matière, par ex. « Histoire finir texte + PowerPoint (30 min) » : elle apparaîtra ici.</p>'}</div>` : ''}</section>`;
  }

  /* ---------------- Rendu ---------------- */
  function render(el) {
    root = el || root;
    if (!root) return;
    const a = document.activeElement;
    if (a && a.matches && a.matches('[data-wday], [data-nct], .addtask2 input') && root.contains(a)) { pendingRender = true; return; }
    pendingRender = false;
    const y = root.scrollTop;
    root.innerHTML = `<header class="topbar plain"><div class="brand">Révisions</div><div class="top-actions"><button class="pill ghost" data-r="qnotes">🗒 Notes</button><button class="pill" data-r="add">＋ Ajouter</button></div></header>
      ${P.progress ? P.progress.card() : ''}
      ${revWeekHTML()}
      ${planHTML()}
      <h4 class="section rfold-h">📁 Dossiers</h4>
      <section class="rlower">${foldersHTML()}</section>`;
    root.querySelectorAll('[data-wday]').forEach(grow);
    root.scrollTop = y;
  }
  function bind(el) {
    el.addEventListener('click', e => {
      const ck = e.target.closest('[data-rcheck]');
      if (ck) { e.stopPropagation(); const inst = P.home.findVisible(ck.dataset.rcheck); if (inst) PL.toggleDone(inst); return; }
      if (e.target.closest('[data-rwtoggle]')) { st.open = !st.open; render(); return; }
      const rw = e.target.closest('[data-rwck]'); if (rw) { const [d, id] = rw.dataset.rwck.split('|'); P.weeknote.toggleCheck(d, id); render(); return; }
      const co = e.target.closest('[data-course]'); if (co) { const [cid, cd] = co.dataset.course.split('|'); TT().courseSheet(cid, cd); return; }
      if (e.target.closest('[data-ttopen]')) { TT().manageSheet(); return; }
      if (e.target.closest('[data-wstart]')) { PL.pickWeekStart(); return; }
      const it = e.target.closest('[data-rkey]'); if (it) { const inst = P.home.findVisible(it.dataset.rkey); if (inst) P.itemForm.open(inst); return; }
      const nv = e.target.closest('[data-rnav]'); if (nv) { st.date = C.addDays(st.date, +nv.dataset.rnav); render(); return; }
      if (e.target.closest('[data-rcatadd]')) { catsSheet(); return; }
      const rc = e.target.closest('[data-rcat]');
      if (rc) { const id = rc.dataset.rcat; st.cats.has(id) ? st.cats.delete(id) : st.cats.add(id); localStorage.setItem('planner.rev.cats', JSON.stringify([...st.cats])); render(); return; }
      const rv = e.target.closest('[data-rview]'); if (rv) { st.view = rv.dataset.rview; localStorage.setItem('planner.rev.view', st.view); render(); return; }
      const wo = e.target.closest('[data-wopen]'); if (wo) { st.date = wo.dataset.wopen; st.view = 'day'; localStorage.setItem('planner.rev.view', 'day'); render(); return; }
      const sg = e.target.closest('[data-rseg]'); if (sg) { st.seg = sg.dataset.rseg; localStorage.setItem('planner.rev.seg', st.seg); render(); return; }
      const fo = e.target.closest('[data-folder]'); if (fo) { openFolder(fo.dataset.folder); return; }
      const na = e.target.closest('[data-nadd]');
      if (na) { const d = na.dataset.nadd, id = C.uid(); setChecks(d, chk => chk.concat([{ id, t: '', done: false }])); render(); const inp = root.querySelector(`[data-nct="${d}"][data-ci="${id}"]`); if (inp) inp.focus(); return; }
      const nc = e.target.closest('[data-ncheck]');
      if (nc) { setChecks(nc.dataset.ncheck, chk => chk.map(c => c.id === nc.dataset.ci ? Object.assign({}, c, { done: !c.done }) : c)); render(); return; }
      const nd = e.target.closest('[data-ndel]');
      if (nd) { setChecks(nd.dataset.ndel, chk => chk.filter(c => c.id !== nd.dataset.ci)); render(); return; }
      const a = e.target.closest('[data-r]'); if (!a) return;
      if (a.dataset.r === 'qnotes') { P.qnotes.menu(true); return; }
      if (a.dataset.r === 'add') P.itemForm.open(null, { date: st.date, categoryId: PL.revCatId(), catOnly: shownCats() });
      if (a.dataset.r === 'today') { st.date = C.parisToday(); render(); }
      if (a.dataset.r === 'newfolder') newFolder();
    });
    el.addEventListener('input', e => {
      const ct = e.target.closest('[data-nct]');
      if (ct) { const d = ct.dataset.nct, id = ct.dataset.ci, val = ct.value; clearTimeout(saveT[d + id]); saveT[d + id] = setTimeout(() => setChecks(d, chk => chk.map(c => c.id === id ? Object.assign({}, c, { t: val }) : c)), 400); return; }
      const t = e.target.closest('[data-wday]'); if (!t) return;
      grow(t);
      const d = t.dataset.wday;
      clearTimeout(saveT[d]);
      saveT[d] = setTimeout(() => S.put('notes', { id: 'day-' + d, date: d, text: t.value }, { silent: true }), 400);
    });
    el.addEventListener('keydown', e => {
      const ct = e.target.closest('[data-nct]');
      if (ct && e.key === 'Enter') { e.preventDefault(); const d = ct.dataset.nct, idc = ct.dataset.ci, val = ct.value, id = C.uid();
        clearTimeout(saveT[d + idc]);
        setChecks(d, chk => { const i = chk.findIndex(c => c.id === idc); const out = chk.map(c => c.id === idc ? Object.assign({}, c, { t: val }) : c); out.splice(i + 1, 0, { id, t: '', done: false }); return out; });
        pendingRender = false; ct.blur(); render(); const inp = root.querySelector(`[data-nct="${d}"][data-ci="${id}"]`); if (inp) inp.focus(); }
    });
    el.addEventListener('focusout', e => {
      const ct = e.target.closest('[data-nct]');
      if (ct) { const d = ct.dataset.nct, id = ct.dataset.ci, val = ct.value; clearTimeout(saveT[d + id]); setChecks(d, chk => chk.map(c => c.id === id ? Object.assign({}, c, { t: val }) : c)); setTimeout(() => { if (pendingRender && !(document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-nct],[data-wday]'))) render(); }, 50); return; }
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
