/* plann'er — onglet Accueil : Journée, Mois, Année, filtre Calendriers, À planifier, notifications, report */
(function () {
  const P = window.P = window.P || {};
  const C = window.PCore, S = P.store, U = P.ui, PL = P.planner, H = P.hebcal;
  const { esc } = U;

  const ICON = {
    bell: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
    gear: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    tray: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
    layers: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 10 5-10 5L2 7l10-5z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/></svg>',
  };
  P.ICON = ICON;

  const st = P.homeState = { view: 'day', date: C.parisToday(), month: C.parisToday().slice(0, 7), year: +C.parisToday().slice(0, 4) };
  let root, ppm = 1, range = [7, 22], timer = null;

  function render(el) {
    root = el || root;
    if (!el && noteCtl && noteCtl.isEditing()) { noteCtl.markPending(); return; }
    const n = PL.unscheduled().filter(i => !i.done).length;
    const unread = P.notifs.pending().length;
    root.innerHTML = `
      <header class="topbar">
        <button class="icon-btn" data-act="settings" aria-label="Réglages">${ICON.gear}</button>
        <div class="brand">plann<span>’</span>er</div>
        <div class="top-actions">
          <button class="pill plan-btn" data-act="unscheduled">${ICON.tray}<span>À planifier</span>${n ? `<b>${n}</b>` : ''}</button>
          <button class="icon-btn" data-act="qnotes" aria-label="Notes"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg></button>
          <button class="icon-btn bell" data-act="bell" aria-label="Notifications">${ICON.bell}${unread ? `<i class="badge">${unread > 9 ? '9+' : unread}</i>` : ''}</button>
        </div>
      </header>
      <div class="viewbar">
        <div class="seg" role="tablist">
          ${[['day', 'Jour'], ['week', 'Semaine'], ['month', 'Mois'], ['year', 'Année'], ['notes', '📝']].map(([v, l]) => `<button data-view="${v}" class="${st.view === v ? 'on' : ''}">${l}</button>`).join('')}
        </div>
        <button class="pill ghost ${PL.hidden.size ? 'active' : ''}" data-act="filter">${ICON.layers}<span>Calendriers</span>${PL.hidden.size ? '<i class="dot"></i>' : ''}</button>
      </div>
      <section class="homeview" id="homeview"></section>
      <button class="fab" data-act="add" aria-label="Ajouter">+</button>`;
    renderView();
  }

  function renderView() {
    const v = root && root.querySelector('#homeview');
    if (!v) return;
    if (st.view === 'day') renderDay(v);
    else if (st.view === 'week') renderWeek(v);
    else if (st.view === 'notes') { v.className = 'homeview notes'; v.innerHTML = `<h2 class="notes-h">Ma semaine</h2>${P.weeknote.html()}`; v.querySelectorAll('[data-wday]').forEach(P.weeknote.grow); requestAnimationFrame(() => v.querySelectorAll('[data-nct]').forEach(P.weeknote.growC)); }
    else if (st.view === 'month') renderMonth(v);
    else renderYear(v);
  }

  /* ======================= JOURNÉE ======================= */
  function chip(inst) {
    const checkable = PL.canCheck(inst);
    let span = inst.endDate && inst.endDate !== inst.date ? `<small>${U.fmtShort(inst.date)} → ${U.fmtShort(inst.endDate)}</small>` : (inst.kind === 'allday' ? '<small>Journée entière</small>' : '');
    if (+inst.duration > 0) span = span ? span.replace('</small>', ' · ' + P.progress.fmtH(+inst.duration) + '</small>') : `<small>${P.progress.fmtH(+inst.duration)}</small>`;
    return `<div class="row-item ${inst.done ? 'done' : ''} ${inst.kind === 'allday' ? 'allday' : ''}" style="--c:${U.catColor(inst.categoryId)}" data-key="${esc(inst.key)}">
      ${checkable ? `<button class="check ${inst.done ? 'on' : ''}" data-check="${esc(inst.key)}" aria-label="Cocher"></button>` : '<span class="bar"></span>'}
      <div class="ri-txt"><span class="ri-title">${inst.priority ? '<i class="prio"></i>' : ''}${esc(inst.title)}${inst.warn ? ' <span class="warn">⚠️</span>' : ''}</span>${span}</div>
    </div>`;
  }
  function jewishChips(d) {
    const j = H.day(d); if (!j) return '';
    let out = '';
    if (PL.isVisible('jewish')) out += j.holidays.map(h => `<span class="jchip ${h.sub}">✡︎ ${esc(h.title)}</span>`).join('');
    if (PL.isVisible('shabbat')) {
      if (j.candles) out += `<span class="jchip time">🕯 Entrée ${j.candles.replace(':', ' h ')}</span>`;
      if (j.havdalah) out += `<span class="jchip time">✨ Sortie ${j.havdalah.replace(':', ' h ')}</span>`;
    }
    return out ? `<div class="jrow">${out}</div>` : '';
  }

  function layout(timed) {
    // colonnes côte à côte pour les blocs qui se chevauchent
    const ev = timed.map(i => ({ i, s: C.toMin(i.start), e: Math.max(C.toMin(i.start) + 5, C.toMin(i.end || i.start) || 0) }));
    ev.forEach(x => { if (x.e <= x.s) x.e = x.s + 15; });
    let cluster = [], clusters = [], maxE = -1;
    for (const x of ev) {
      if (x.s >= maxE && cluster.length) { clusters.push(cluster); cluster = []; }
      cluster.push(x); maxE = Math.max(maxE, x.e);
    }
    if (cluster.length) clusters.push(cluster);
    for (const cl of clusters) {
      const cols = [];
      for (const x of cl) {
        let c = cols.findIndex(end => end <= x.s);
        if (c < 0) { c = cols.length; cols.push(0); }
        cols[c] = x.e; x.col = c;
      }
      cl.forEach(x => { x.ncol = cols.length; });
    }
    return ev;
  }

  function renderDay(v) {
    const d = st.date, today = C.parisToday();
    const { top, timed } = PL.dayInstances(d);
    const wide = window.innerWidth >= 820;
    v.className = 'homeview day' + (wide ? ' wide' : '');
    v.innerHTML = `
      <div class="day-main">
        <div class="daynav">
          <button class="icon-btn" data-nav="-1" aria-label="Jour précédent">‹</button>
          <div class="dtitle" data-act="pickdate"><h2>${U.fmtLong(d)}</h2>${d === today ? '<small>Aujourd’hui</small>' : `<small class="link" data-act="today">Revenir à aujourd’hui</small>`}</div>
          <button class="icon-btn" data-nav="1" aria-label="Jour suivant">›</button>
        </div>
        ${d === today && P.progress ? P.progress.bar() : ''}
        <div class="topzone">${jewishChips(d)}${top.map(chip).join('') || ''}</div>
        <div class="tl-wrap"><div class="timeline"></div></div>
      </div>
      ${wide ? `<aside class="day-side">
        <div class="card mini-month">${miniMonth(d)}</div>
        <div class="card side-unsched"><h4>À planifier</h4>${unschedList(true)}</div>
      </aside>` : ''}`;
    requestAnimationFrame(() => drawTimeline(v, d, timed));
  }

  function drawTimeline(v, d, timed) {
    const wrap = v.querySelector('.tl-wrap'), tl = v.querySelector('.timeline');
    if (!wrap) return;
    let a = 7, b = 22;
    for (const i of timed) { a = Math.min(a, Math.floor(C.toMin(i.start) / 60)); b = Math.max(b, Math.ceil(C.toMin(i.end || i.start) / 60)); }
    if (d === C.parisToday()) { const nm = C.parisNowMin(); a = Math.min(a, Math.floor(nm / 60)); b = Math.max(b, Math.min(24, Math.floor(nm / 60) + 1)); }
    b = Math.min(24, Math.max(b, a + 6));
    range = [a, b];
    const H0 = Math.max(260, wrap.clientHeight - (parseFloat(getComputedStyle(wrap).paddingBottom) || 0) - 10);
    ppm = H0 / ((b - a) * 60);
    const step = ppm * 60 >= 24 ? 1 : 2;
    let html = '';
    for (let h = a; h <= b; h += step) html += `<div class="hour" style="top:${(h - a) * 60 * ppm}px"><span>${String(h % 24).padStart(2, '0')}</span></div>`;
    for (const x of layout(timed)) {
      const i = x.i, top = (x.s - a * 60) * ppm, hgt = Math.max(18, (x.e - x.s) * ppm - 2);
      const checkable = PL.canCheck(i);
      html += `<div class="blk ${i.done ? 'done' : ''} ${hgt < 34 ? 'tiny' : ''} ${i.item.readonly ? 'ro' : ''}" data-key="${esc(i.key)}" data-s="${x.s}" data-e="${x.e}"
        style="top:${top}px;height:${hgt}px;left:calc(${(x.col / x.ncol) * 100}% + 2px);width:calc(${100 / x.ncol}% - 4px);--c:${U.catColor(i.categoryId)}">
        <div class="fill"></div>
        <div class="blk-in">${checkable ? `<button class="check sm ${i.done ? 'on' : ''}" data-check="${esc(i.key)}" aria-label="Cocher"></button>` : ''}
          <span class="b-title">${i.priority ? '<i class="prio"></i>' : ''}${esc(i.title)}${i.warn ? ' <span class="warn">⚠️</span>' : ''}</span>
          <small>${i.start}–${i.end || ''}</small></div></div>`;
    }
    html += '<div class="nowline" hidden><i></i></div>';
    tl.style.height = H0 + 'px';
    tl.innerHTML = html;
    tl._timed = timed; tl._date = d;
    updateLive();
  }

  function updateLive() {
    const tl = root && root.querySelector('.timeline');
    if (!tl) return;
    const today = C.parisToday(), isToday = tl._date === today, now = C.parisNowMin();
    const nl = tl.querySelector('.nowline');
    if (!nl) return;
    if (isToday && now >= range[0] * 60 && now <= range[1] * 60) { nl.hidden = false; nl.style.top = (now - range[0] * 60) * ppm + 'px'; } else nl.hidden = true;
    tl.querySelectorAll('.blk').forEach(b => {
      const s = +b.dataset.s, e = +b.dataset.e;
      const p = isToday ? Math.max(0, Math.min(1, (now - s) / (e - s))) : (tl._date < today ? 1 : 0);
      b.style.setProperty('--p', (isToday ? p : 0) * 100 + '%');
      b.classList.toggle('live', isToday && now >= s && now < e);
    });
  }

  /* ---------- Glisser-déposer d'un bloc ---------- */
  let drag = null;
  function onPointerDown(e) {
    const b = e.target.closest('.blk');
    if (!b || e.target.closest('[data-check]')) return;
    const tl = b.closest('.timeline');
    drag = { b, tl, y0: e.clientY, s: +b.dataset.s, e: +b.dataset.e, top: parseFloat(b.style.top), moved: false, id: e.pointerId, ro: b.classList.contains('ro') };
    b.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y0;
    if (!drag.moved && Math.abs(dy) > 8 && !drag.ro) { drag.moved = true; drag.b.classList.add('dragging'); navigator.vibrate && navigator.vibrate(8); }
    if (drag.moved) {
      let ns = Math.round((drag.s + dy / ppm) / 5) * 5;
      ns = Math.max(range[0] * 60, Math.min(range[1] * 60 - (drag.e - drag.s), ns));
      drag.ns = ns;
      drag.b.style.top = (ns - range[0] * 60) * ppm + 'px';
      drag.b.querySelector('small').textContent = `${C.fromMin(ns)}–${C.fromMin(ns + drag.e - drag.s)}`;
    }
  }
  async function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    d.b.classList.remove('dragging');
    const inst = (d.tl._timed || []).find(i => i.key === d.b.dataset.key);
    if (!d.moved) { if (inst) P.itemForm.open(inst); return; }
    if (d.ns == null || d.ns === d.s || !inst) { d.b.style.top = d.top + 'px'; return; }
    if (PL.overlaps(d.tl._date, C.fromMin(d.ns), C.fromMin(d.ns + d.e - d.s), inst.key)) {
      d.b.classList.add('bounce'); d.b.style.top = d.top + 'px';
      d.b.querySelector('small').textContent = `${inst.start}–${inst.end}`;
      U.toast('Ce créneau est déjà pris — le bloc revient à sa place.');
      setTimeout(() => d.b.classList.remove('bounce'), 400);
      return;
    }
    await PL.moveTimed(inst, d.ns);
  }

  /* ======================= SEMAINE ======================= */
  function renderWeek(v) {
    v.className = 'homeview week';
    const start = PL.weekStart(st.date), end = C.addDays(start, 6), today = C.parisToday();
    const all = PL.instances(start, end);
    const [, m1, d1] = start.split('-').map(Number), [, m2, d2] = end.split('-').map(Number);
    let cols = '';
    for (let k = 0; k < 7; k++) {
      const d = C.addDays(start, k);
      const its = all.filter(i => i.date <= d && (i.endDate || i.date) >= d)
        .sort((a, b) => (a.kind === 'timed' ? 1 : 0) - (b.kind === 'timed' ? 1 : 0) || (a.start || '').localeCompare(b.start || ''));
      const j = H.day(d);
      const jew = j && PL.isVisible('jewish') ? j.holidays.map(h => `<span class="wjew">✡︎ ${esc(h.title)}</span>`).join('') : '';
      const sh = j && PL.isVisible('shabbat') && (j.candles || j.havdalah) ? `<span class="wjew">${j.candles ? '🕯 ' + j.candles : ''}${j.havdalah ? ' ✨ ' + j.havdalah : ''}</span>` : '';
      cols += `<div class="wcol ${d === today ? 'today' : ''}">
        <button class="wc-h" data-day="${d}"><b>${U.DAYS[C.weekday(d)].slice(0, 3)}.</b><span>${+d.slice(8)}</span></button>
        <div class="wc-items">${jew}${sh}${its.map(i => `<div class="wi ${i.done ? 'done' : ''}" style="--c:${U.catColor(i.categoryId)}" data-wkey="${esc(i.key)}">
          ${PL.canCheck(i) ? `<button class="wck ${i.done ? 'on' : ''}" data-check="${esc(i.key)}" aria-label="Cocher"></button>` : ''}
          <span>${i.priority ? '<i class="prio"></i>' : ''}${i.kind === 'timed' && i.start ? `<em>${i.start}</em> ` : ''}${esc(i.title)}${i.warn ? ' ⚠️' : ''}</span></div>`).join('') || (jew || sh ? '' : '<span class="wc-empty">—</span>')}</div></div>`;
    }
    v.innerHTML = `<div class="daynav">
        <button class="icon-btn" data-wnav="-7" aria-label="Semaine précédente">‹</button>
        <div class="dtitle"><h2>Du ${d1}${m1 !== m2 ? ' ' + U.MONTHS[m1 - 1] : ''} au ${d2} ${U.MONTHS[m2 - 1]}</h2>${PL.weekStart(today) === start ? '<small>Cette semaine</small>' : '<small class="link" data-act="today">Revenir à cette semaine</small>'}</div>
        <button class="icon-btn" data-wnav="7" aria-label="Semaine suivante">›</button></div>
      <button class="pill small ghost wstart" data-act="wstart">Début : ${PL.weekModeLabel()} ▾</button>
      <div class="wgrid home-week">${cols}</div>`;
  }

  /* ======================= MOIS ======================= */
  function bucket(from, to) {
    const map = new Map();
    const get = d => { if (!map.has(d)) map.set(d, { cats: new Set(), vac: false, n: 0 }); return map.get(d); };
    for (const i of PL.instances(from, to)) {
      const end = i.endDate && i.endDate > i.date ? i.endDate : i.date;
      for (let d = i.date < from ? from : i.date; d <= end && d <= to; d = C.addDays(d, 1)) {
        const b = get(d); b.cats.add(i.categoryId); b.n++;
        if (i.categoryId === 'cat-vacances') b.vac = true;
      }
    }
    return map;
  }
  function monthGrid(ym, opts = {}) {
    const [y, m] = ym.split('-').map(Number);
    const first = `${ym}-01`, last = `${ym}-${String(C.daysInMonth(y, m)).padStart(2, '0')}`;
    const start = C.mondayOf(first);
    const weeks = Math.ceil((C.diffDays(start, last) + 1) / 7);
    const end = C.addDays(start, weeks * 7 - 1);
    const b = opts.bucket || bucket(start, end);
    const today = C.parisToday();
    let html = `<div class="mgrid ${opts.mini ? 'mini' : ''}">` + ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<div class="wd">${x}</div>`).join('');
    for (let i = 0; i < weeks * 7; i++) {
      const d = C.addDays(start, i), info = b.get(d), j = H.day(d);
      const hol = j && PL.isVisible('jewish') && j.holidays.some(h => h.sub !== 'roshchodesh') ? 'hol' : (j && PL.isVisible('jewish') && j.holidays.length ? 'rh' : '');
      const cls = ['mc', d.slice(0, 7) !== ym ? 'out' : '', d === today ? 'today' : '', d === st.date && !opts.mini ? 'sel' : '', info && info.vac ? 'vac' : '', hol].join(' ');
      const dots = info ? [...info.cats].filter(c => c !== 'cat-vacances').slice(0, opts.mini ? 3 : 6).map(c => `<i style="background:${U.catColor(c)}"></i>`).join('') : '';
      html += `<button class="${cls}" data-day="${d}"><span class="n">${+d.slice(8)}</span>${opts.mini ? '' : `<span class="dots">${dots}</span>`}${opts.mini && dots ? '<span class="dot1"></span>' : ''}</button>`;
    }
    return html + '</div>';
  }
  function miniMonth(d) {
    const ym = d.slice(0, 7), [y, m] = ym.split('-').map(Number);
    return `<div class="mini-head">${U.cap(U.MONTHS[m - 1])} ${y}</div>${monthGrid(ym, { mini: true })}`;
  }
  function renderMonth(v) {
    v.className = 'homeview month';
    const [y, m] = st.month.split('-').map(Number);
    if (!H.years[y]) H.ensure(y);
    v.innerHTML = `
      <div class="daynav">
        <button class="icon-btn" data-mnav="-1" aria-label="Mois précédent">‹</button>
        <div class="dtitle"><h2>${U.cap(U.MONTHS[m - 1])} ${y}</h2>${st.month !== C.parisToday().slice(0, 7) ? '<small class="link" data-act="thismonth">Mois en cours</small>' : '<small>&nbsp;</small>'}</div>
        <button class="icon-btn" data-mnav="1" aria-label="Mois suivant">›</button>
      </div>
      ${monthGrid(st.month)}
      <div class="legend">${legend()}</div>`;
  }
  function legend() {
    const cats = U.categories().filter(c => PL.isVisible(c.id));
    return cats.map(c => `<span><i style="background:${c.color}"></i>${esc(c.name)}</span>`).join('') +
      (PL.isVisible('jewish') ? '<span><i class="ring"></i>Fêtes juives</span>' : '');
  }

  /* ======================= ANNÉE ======================= */
  function renderYear(v) {
    v.className = 'homeview year';
    const y = st.year;
    H.ensure(y);
    const b = bucket(C.mondayOf(`${y}-01-01`), C.addDays(`${y}-12-31`, 7));
    let grids = '';
    for (let m = 1; m <= 12; m++) {
      const ym = `${y}-${String(m).padStart(2, '0')}`;
      grids += `<div class="ym"><button class="ym-title" data-month="${ym}">${U.cap(U.MONTHS[m - 1])}</button>${monthGrid(ym, { mini: true, bucket: b })}</div>`;
    }
    // listes : vacances et fêtes juives de l'année
    const vac = PL.instances(`${y}-01-01`, `${y}-12-31`).filter(i => i.categoryId === 'cat-vacances').sort((a, c) => a.date.localeCompare(c.date));
    const fetes = [];
    if (PL.isVisible('jewish')) {
      const seen = new Set();
      Object.keys(H.byDate).filter(d => d.startsWith(y + '-')).sort().forEach(d => {
        H.byDate[d].holidays.forEach(h => {
          const base = h.title.replace(/\s+[IVX]+$|\s+\d+.*$|\s*:\s*\d+.*$/, '');
          if (h.sub === 'roshchodesh') { fetes.push({ d, t: h.title, rh: true }); return; }
          if (seen.has(base)) return; seen.add(base); fetes.push({ d, t: h.title });
        });
      });
    }
    v.innerHTML = `
      <div class="daynav">
        <button class="icon-btn" data-ynav="-1" aria-label="Année précédente">‹</button>
        <div class="dtitle"><h2>${y}</h2>${y !== +C.parisToday().slice(0, 4) ? '<small class="link" data-act="thisyear">Année en cours</small>' : '<small>&nbsp;</small>'}</div>
        <button class="icon-btn" data-ynav="1" aria-label="Année suivante">›</button>
      </div>
      <div class="ygrid">${grids}</div>
      <div class="ylists">
        <div class="card"><h4><i class="sw vac"></i>Vacances</h4>${vac.length ? vac.map(i => `<button class="yl" data-day="${i.date}"><b>${esc(i.title)}</b><span>${U.fmtShort(i.date)}${i.endDate ? ' → ' + U.fmtShort(i.endDate) : ''}</span></button>`).join('') : '<p class="muted small">Aucune vacance saisie. Ajoute-les avec « + », catégorie Vacances, en journée entière (plage de dates possible).</p>'}</div>
        ${PL.isVisible('jewish') ? `<div class="card"><h4><i class="sw hol"></i>Fêtes juives — Paris</h4>${fetes.length ? fetes.map(f => `<button class="yl ${f.rh ? 'rh' : ''}" data-day="${f.d}"><b>${esc(f.t)}</b><span>${U.fmtShort(f.d)}</span></button>`).join('') : `<p class="muted small">${navigator.onLine ? 'Chargement…' : 'Hors ligne : calendrier non encore chargé pour cette année.'}</p>`}</div>` : ''}
      </div>`;
  }

  /* ======================= Feuilles ======================= */
  function unschedList(compact) {
    const list = PL.unscheduled();
    if (!list.length) return `<p class="muted small">Aucune tâche en attente. ${compact ? '' : 'Crée une tâche sans date pour la retrouver ici.'}</p>`;
    return list.map(i => {
      const prod = i.productId && S.get('products', i.productId);
      return `<div class="row-item ${i.done ? 'done' : ''}" style="--c:${U.catColor(i.categoryId)}" data-uid="${esc(i.id)}">
        <button class="check ${i.done ? 'on' : ''}" data-ucheck="${esc(i.id)}" aria-label="Cocher"></button>
        <div class="ri-txt"><span class="ri-title">${i.priority ? '<i class="prio"></i>' : ''}${esc(i.title)}${i.warn ? ' <span class="warn">⚠️</span>' : ''}</span><small>${esc(U.catName(i.categoryId))}${prod ? ' · ' + esc(prod.name) : ''}</small></div>
        ${compact ? '' : `<button class="pill small" data-place="${esc(i.id)}">Placer</button>`}
      </div>`;
    }).join('');
  }
  function openUnscheduled() {
    const s = U.sheet(`<p class="muted small">Les tâches sans date, que tu placeras plus tard. Touche une tâche pour la modifier ou « Placer » pour lui donner une date.</p>
      <button class="pill small ghost ufilter" data-ufilter>${ICON.layers}<span>Catégories affichées${PL.unschedHidden().size ? ' (' + PL.unschedHidden().size + ' masquée' + (PL.unschedHidden().size > 1 ? 's' : '') + ')' : ''}</span></button>
      <div class="list" id="ulist">${unschedList(false)}</div>
      <button class="btn primary block" data-new>+ Nouvelle tâche à planifier</button>`, { title: 'À planifier' });
    const off = S.on(() => { const l = s.el.querySelector('#ulist'); if (l) l.innerHTML = unschedList(false); });
    s.root.addEventListener('transitionend', () => {}, { once: true });
    const close0 = s.close; s.close = () => { off(); close0(); };
    s.el.addEventListener('click', e => {
      const c = e.target.closest('[data-ucheck]');
      if (c) { const it = S.get('items', c.dataset.ucheck); PL.toggleItemDone(it); return; }
      const pl = e.target.closest('[data-place]');
      if (pl) { P.itemForm.open(PL.findInstance(pl.dataset.place, null), { place: true }); return; }
      const r = e.target.closest('[data-uid]');
      if (r) { P.itemForm.open(PL.findInstance(r.dataset.uid, null)); return; }
      if (e.target.closest('[data-new]')) P.itemForm.open(null, { undated: true });
      if (e.target.closest('[data-ufilter]')) {
        const hid = PL.unschedHidden();
        const rows = U.categories().map(c => ({ id: c.id, name: c.name, color: c.color })).concat([{ id: 'none', name: 'Sans catégorie', color: '#b9a3ad' }]);
        const f = U.sheet(`<p class="muted small">Choisis les catégories visibles dans « À planifier ». Rien n’est supprimé.</p>
          <div class="flist">${rows.map(r2 => `<label class="frow"><i class="sw" style="background:${r2.color}"></i><span>${esc(r2.name)}</span><input type="checkbox" class="switch" data-uf="${r2.id}" ${hid.has(r2.id) ? '' : 'checked'}></label>`).join('')}</div>
          <button class="btn primary block" data-ufok>Enregistrer</button>`, { title: 'Catégories affichées', cls: 'small' });
        f.el.querySelector('[data-ufok]').onclick = () => {
          S.put('settings', { id: 'unsched', hidden: [...f.el.querySelectorAll('[data-uf]')].filter(x => !x.checked).map(x => x.dataset.uf) });
          f.close(); const b = s.el.querySelector('[data-ufilter] span'); if (b) { const n = PL.unschedHidden().size; b.textContent = 'Catégories affichées' + (n ? ` (${n} masquée${n > 1 ? 's' : ''})` : ''); }
        };
      }
    });
  }

  function openFilter() {
    const rows = [
      ...U.categories().map(c => ({ id: c.id, name: c.name, color: c.color })),
      { id: 'jewish', name: 'Fêtes juives et Roch ‘Hodech', color: '#c9a227' },
      { id: 'shabbat', name: 'Horaires de Chabbat', color: '#e7c55a' },
      ...S.list('calendars').map(c => ({ id: 'cal:' + c.id, name: c.name + ' (Apple)', color: c.color })),
    ];
    const draw = () => rows.map(r => `<label class="frow"><i class="sw ${S.get('categories', r.id) ? 'pick' : ''}" data-fcol="${esc(r.id)}" style="background:${U.catColor(r.id)}"></i><span>${esc(r.name)}</span>
        <button class="pill small ghost" data-only="${esc(r.id)}">Seulement</button>
        <input type="checkbox" class="switch" data-f="${esc(r.id)}" ${PL.isVisible(r.id) ? 'checked' : ''}></label>`).join('');
    const s = U.sheet(`<p class="muted small">Choisis ce qui s’affiche dans Journée, Mois et Année. Rien n’est supprimé.</p>
      <p class="muted small">Touche une pastille de couleur pour la changer.</p>
      <div class="flist">${draw()}</div>
      <button class="btn soft block" data-all>Tout afficher</button>`, { title: 'Calendriers' });
    s.el.addEventListener('change', e => {
      const id = e.target.dataset.f; if (!id) return;
      const h = new Set(PL.hidden); e.target.checked ? h.delete(id) : h.add(id); PL.setHidden([...h]);
    });
    s.el.addEventListener('click', async e => {
      const fc = e.target.closest('[data-fcol]');
      if (fc && S.get('categories', fc.dataset.fcol)) {
        e.preventDefault();
        const cur = S.get('categories', fc.dataset.fcol);
        const col = await U.pickColor(cur.color, 'Couleur de « ' + cur.name + ' »');
        if (col) { S.patch('categories', cur.id, { color: col }); s.el.querySelector('.flist').innerHTML = draw(); }
        return;
      }
      const o = e.target.closest('[data-only]');
      if (o) { e.preventDefault(); PL.setHidden(rows.map(r => r.id).filter(id => id !== o.dataset.only)); s.el.querySelector('.flist').innerHTML = draw(); }
      if (e.target.closest('[data-all]')) { PL.setHidden([]); s.el.querySelector('.flist').innerHTML = draw(); }
    });
  }

  /* ---------- Centre de notifications (notifications déjà reçues) ---------- */
  P.notifs = {
    // de minuit à minuit : seules les notifications reçues aujourd'hui sont gardées
    get items() { const t = C.parisToday(); return S.list('notifs').filter(n => C.parisToday(n.createdAt || 0) === t).sort((x, y) => (/report=/.test(y.url || '') ? 1 : 0) - (/report=/.test(x.url || '') ? 1 : 0) || (y.createdAt || 0) - (x.createdAt || 0)); },
    purgeOld() { const t = C.parisToday(); S.list('notifs').forEach(n => { if (C.parisToday(n.createdAt || 0) < t) S.remove('notifs', n.id); }); },
    set items(v) { /* compatibilité */ },
    idFor: key => 'n-' + String(key).replace(/[^a-zA-Z0-9_|:.-]/g, '_').slice(0, 300),
    exists(key) { const r = S.data.notifs[this.idFor(key)]; return !!r; },
    save() { S.emit('notifs'); },
    setDone(n, v) { S.patch('notifs', n.id, { done: !!v }); },
    clearDone() { this.items.filter(n => this.isDone(n)).forEach(n => S.remove('notifs', n.id)); },
    // une notification est « faite » si on l'a cochée, ou si la tâche liée est cochée
    isDone(n) {
      if (n.done) return true;
      if (n.itemId) { const inst = PL.findInstance(n.itemId, n.origDate || null); if (!inst) return true; if (inst.done) return true; }
      if (n.url && /[?&]report=/.test(n.url)) { const day = n.url.split('report=')[1]; if (!PL.reportPendingCount(day)) return true; }
      return false;
    },
    pending() { return this.items.filter(n => !this.isDone(n) && !/^⏱/.test(n.title || '')); },
    add(n, key) {
      const id = key ? this.idFor(key) : C.uid();
      if (S.data.notifs[id]) return null; // déjà envoyée (sur cet appareil ou un autre)
      return S.put('notifs', Object.assign({ id, key: key || null, createdAt: Date.now(), done: false }, n));
    },
    // reprise des anciennes notifications enregistrées seulement sur l'appareil
    migrate() {
      try {
        const old = JSON.parse(localStorage.getItem('planner.notifs') || '[]');
        if (!old.length) return;
        old.forEach(n => { if (!/^⏱/.test(n.title || '') && !S.data.notifs[n.id]) S.put('notifs', { id: n.id, title: n.title, body: n.body, url: n.url, itemId: n.itemId || null, origDate: n.origDate || null, createdAt: n.createdAt, done: !!n.done }, { silent: true }); });
        localStorage.removeItem('planner.notifs');
      } catch (e) { /* */ }
    },
    async refresh() {},
  };

  function openBell() {
    const s = U.sheet('', { title: 'Notifications' });
    const draw = () => {
      const list = (P.notifs.items || []).filter(n => !/^⏱/.test(n.title || ''));
      s.el.innerHTML = list.length ? `<p class="muted small">Coche une notification quand c’est fait : si elle concerne une tâche, la tâche est cochée aussi.</p><div class="list">${list.map(n => {
        const done = P.notifs.isDone(n);
        return `<div class="notif ${done ? 'ndone' : 'unread'}"><button class="check ${done ? 'on' : ''}" data-ndone="${n.id}" aria-label="Cocher"></button>
          <button class="n-txt" data-url="${esc(n.url || '')}"><b>${esc(n.title)}</b><span>${esc(n.body || '')}</span><small>${new Date(n.createdAt).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'medium', timeStyle: 'short' })}</small></button></div>`;
      }).join('')}</div><button class="btn ghost block" data-nclear>Effacer les notifications cochées</button>` : '<p class="muted">Aucune notification aujourd’hui. Elles s’effacent toutes à minuit.</p>';
    };
    draw();
    const off = S.on(draw); const c0 = s.close; s.close = () => { off(); c0(); };
    s.el.addEventListener('click', e => {
      const ck = e.target.closest('[data-ndone]');
      if (ck) {
        const n = P.notifs.items.find(x => x.id === ck.dataset.ndone); if (!n) return;
        const wasDone = P.notifs.isDone(n);
        if (!wasDone) {
          P.notifs.setDone(n, true);
          if (n.itemId) { const inst = PL.findInstance(n.itemId, n.origDate || null); if (inst && !inst.done && PL.canCheck(inst)) PL.toggleDone(inst); }
        } else {
          P.notifs.setDone(n, false);
          if (n.itemId) { const inst = PL.findInstance(n.itemId, n.origDate || null); if (inst && inst.done) PL.toggleDone(inst); }
        }
        return;
      }
      if (e.target.closest('[data-nclear]')) { P.notifs.clearDone(); return; }
      const b = e.target.closest('[data-url]'); if (!b) return;
      s.close(); P.app.handleUrl(b.dataset.url);
    });
  }

  /* ---------- Report de minuit ---------- */
  function openReport(day) {
    const next = C.addDays(day, 1);
    // raccourcis de jour : aujourd'hui, demain, après-demain, ou n'importe quel jour avec le calendrier
    const quick = [[next, 'Aujourd’hui'], [C.addDays(next, 1), 'Demain'], [C.addDays(next, 2), 'Après-demain']];
    const dayPick = () => `<div class="rep-days">${quick.map(([d, l], i) => `<button type="button" class="${i === 0 ? 'on' : ''}" data-qd="${d}">${l}</button>`).join('')}</div>
      <label class="rep-other">Ou un autre jour<input type="date" value="${next}" min="${next}" data-d></label>`;
    const actions = `<div class="rep-a"><button class="btn primary" data-ok>Reporter</button><button class="btn soft" data-un>📥 À planifier</button><button class="btn soft" data-no>Ne pas reporter</button></div>`;
    const s = U.sheet('', { title: 'Tâches à reporter' });
    const draw = () => {
      const r = S.data.reports[day], dec = (r && r.decisions) || {};
      const open = PL.openTasks(day);
      const pending = open.filter(i => !dec[i.key]);
      const checks = PL.openNoteChecks(day);
      const handled = Object.keys(dec).length;
      const fmtH = P.progress.fmtH;
      s.el.innerHTML = `<p class="muted small">Non cochées le ${U.fmtLong(day).toLowerCase()}. Rien n’est déplacé sans ta confirmation.</p>
        ${pending.map(i => `<div class="rep card" data-k="${esc(i.key)}" style="--c:${U.catColor(i.categoryId)}">
          <div class="rep-t"><span class="bar"></span><b>${esc(i.title)}</b><small>${i.kind === 'timed' ? `${i.start}–${i.end}` : i.kind === 'allday' ? 'Journée entière' : 'Sans heure'}</small></div>
          ${dayPick()}
          ${i.kind === 'timed' ? `<div class="rep-f"><label>Début<input type="time" value="${i.start}" data-s></label><label>Fin<input type="time" value="${i.end}" data-e></label></div>` : ''}
          ${actions}
        </div>`).join('')}
        ${checks.length ? `<h4 class="section rep-sec">📝 Cases de « Ma semaine »</h4>${checks.map(c => { const k = P.weeknote.kindOf(c.t), sp = k === 'rev' ? P.weeknote.splitSubject(c.t) : null, m = P.weeknote.minutesOf(c.t);
          return `<div class="rep card repn" data-wn="${c.id}" style="--c:${P.weeknote.colorOf(c)}">
          <div class="rep-t"><span class="bar"></span><b>${sp && sp.subject ? `<span class="rw-sub">${esc(sp.subject)}</span> ${esc(sp.details)}` : esc(P.weeknote.cleanText(c.t))}</b><small>${k === 'rev' ? 'Révision' : k === 'biz' ? 'Business' : 'Case à cocher'}${m ? ' · <i class="vio">' + fmtH(m) + '</i>' : ''}</small></div>
          ${dayPick()}
          ${actions}
        </div>`; }).join('')}` : ''}
        ${!pending.length && !checks.length ? `<p class="done-msg">✔︎ Tout est traité${handled ? ` (${handled} décision${handled > 1 ? 's' : ''})` : ''}.</p>` : ''}`;
    };
    draw();
    const off = S.on(draw); const c0 = s.close; s.close = () => { off(); c0(); };
    // le calendrier et les raccourcis restent d'accord
    s.el.addEventListener('change', e => {
      const di = e.target.closest('[data-d]'); if (!di) return;
      di.closest('.rep').querySelectorAll('[data-qd]').forEach(b => b.classList.toggle('on', b.dataset.qd === di.value));
    });
    s.el.addEventListener('click', e => {
      const qd = e.target.closest('[data-qd]');
      if (qd) { const card = qd.closest('.rep'); card.querySelector('[data-d]').value = qd.dataset.qd; card.querySelectorAll('[data-qd]').forEach(b => b.classList.toggle('on', b === qd)); return; }
      const wn = e.target.closest('[data-wn]');
      if (wn) {
        const id = wn.dataset.wn;
        if (e.target.closest('[data-ok]')) {
          const nd = wn.querySelector('[data-d]').value || next;
          if (nd === day) { PL.reportDecision(day, 'wn:' + id, 'refused'); return; }
          P.weeknote.moveCheck(day, id, nd);
          PL.reportDecision(day, 'wn:' + id, 'moved');
          U.toast('Case reportée au ' + U.fmtShort(nd));
        } else if (e.target.closest('[data-un]')) {
          P.weeknote.checkToUnsched(day, id);
          PL.reportDecision(day, 'wn:' + id, 'unsched');
          U.toast('Mise dans « À planifier »');
        } else if (e.target.closest('[data-no]')) PL.reportDecision(day, 'wn:' + id, 'refused');
        return;
      }
      const card = e.target.closest('[data-k]'); if (!card) return;
      const inst = PL.openTasks(day).find(i => i.key === card.dataset.k); if (!inst) return;
      if (e.target.closest('[data-ok]')) {
        const nd = card.querySelector('[data-d]').value || next;
        const ns = card.querySelector('[data-s]'), ne = card.querySelector('[data-e]');
        PL.applyReport(inst, nd, ns && ns.value, ne && ne.value);
        PL.reportDecision(day, inst.key, 'moved');
        U.toast('Tâche reportée au ' + U.fmtShort(nd));
      } else if (e.target.closest('[data-un]')) {
        PL.reportUnsched(inst);
        PL.reportDecision(day, inst.key, 'unsched');
        U.toast('Mise dans « À planifier »');
      } else if (e.target.closest('[data-no]')) PL.reportDecision(day, inst.key, 'refused');
    });
  }

  /* ---------- Événements ---------- */
  function bind(el) {
    el.addEventListener('click', e => {
      const t = e.target;
      const chk = t.closest('[data-check]');
      if (chk) {
        e.stopPropagation();
        const inst = findVisible(chk.dataset.check);
        if (inst) { PL.toggleDone(inst); navigator.vibrate && navigator.vibrate(10); }
        return;
      }
      const vb = t.closest('[data-view]');
      if (vb) { st.view = vb.dataset.view; if (st.view === 'month') st.month = st.date.slice(0, 7); if (st.view === 'year') st.year = +st.date.slice(0, 4); render(); return; }
      const wn = t.closest('[data-wnav]'); if (wn) { st.date = C.addDays(st.date, +wn.dataset.wnav); renderView(); return; }
      const wk = t.closest('[data-wkey]'); if (wk) { const inst = findVisible(wk.dataset.wkey); if (inst) P.itemForm.open(inst); return; }
      const nav = t.closest('[data-nav]'); if (nav) { st.date = C.addDays(st.date, +nav.dataset.nav); renderView(); return; }
      const mn = t.closest('[data-mnav]'); if (mn) { const [y, m] = st.month.split('-').map(Number); const dt = new Date(Date.UTC(y, m - 1 + +mn.dataset.mnav, 1)); st.month = C.fmtD(dt).slice(0, 7); renderView(); return; }
      const yn = t.closest('[data-ynav]'); if (yn) { st.year += +yn.dataset.ynav; renderView(); return; }
      const ym = t.closest('[data-month]'); if (ym) { st.month = ym.dataset.month; st.view = 'month'; render(); return; }
      const dd = t.closest('[data-day]'); if (dd) { st.date = dd.dataset.day; st.view = 'day'; render(); return; }
      const row = t.closest('.topzone [data-key]'); if (row) { const inst = findVisible(row.dataset.key); if (inst) P.itemForm.open(inst); return; }
      const su = t.closest('.side-unsched [data-uid]'); if (su) { P.itemForm.open(PL.findInstance(su.dataset.uid, null)); return; }
      const sc = t.closest('.side-unsched [data-ucheck]'); if (sc) { PL.toggleItemDone(S.get('items', sc.dataset.ucheck)); return; }
      const act = t.closest('[data-act]'); if (!act) return;
      switch (act.dataset.act) {
        case 'add': P.itemForm.open(null, { date: st.view === 'day' || st.view === 'week' ? (st.view === 'week' && PL.weekStart(C.parisToday()) === PL.weekStart(st.date) ? C.parisToday() : st.date) : null }); break;
        case 'unscheduled': openUnscheduled(); break;
        case 'bell': openBell(); break;
        case 'qnotes': P.qnotes.menu(false); break;
        case 'filter': openFilter(); break;
        case 'settings': P.settings.open(); break;
        case 'today': st.date = C.parisToday(); renderView(); break;
        case 'wstart': PL.pickWeekStart(); break;
        case 'thismonth': st.month = C.parisToday().slice(0, 7); renderView(); break;
        case 'thisyear': st.year = +C.parisToday().slice(0, 4); renderView(); break;
        case 'pickdate': pickDate(); break;
      }
    });
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', e => { if (drag) { drag.b.style.top = drag.top + 'px'; drag.b.classList.remove('dragging'); drag = null; } });
    // balayage horizontal pour changer de jour / mois
    let sx = null, sy = null;
    el.addEventListener('touchstart', e => { if (e.target.closest('.blk')) { sx = null; return; } sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', e => {
      if (sx == null || document.querySelector('.sheet-wrap')) return;
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
      if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
      if (st.view === 'notes') return;
      const dir = dx < 0 ? 1 : -1;
      if (st.view === 'day') st.date = C.addDays(st.date, dir);
      else if (st.view === 'week') st.date = C.addDays(st.date, 7 * dir);
      else if (st.view === 'month') { const [y, m] = st.month.split('-').map(Number); st.month = C.fmtD(new Date(Date.UTC(y, m - 1 + dir, 1))).slice(0, 7); }
      else st.year += dir;
      renderView();
    }, { passive: true });
  }
  function pickDate() {
    const s = U.sheet(`<input type="date" class="big-date" value="${st.date}"><button class="btn primary block" data-go>Afficher</button>`, { title: 'Aller à une date', cls: 'small' });
    s.el.querySelector('[data-go]').onclick = () => { const v = s.el.querySelector('input').value; if (v) { st.date = v; renderView(); } s.close(); };
  }
  function findVisible(key) {
    const [itemId, ...rest] = key.split('|');
    if (itemId.startsWith('ext:')) {
      const d = rest.join('|');
      const list = C.instancesInRange(PL.extState(), C.addDays(d, -60), C.addDays(d, 60));
      return list.find(i => i.key === key);
    }
    return PL.findInstance(itemId, rest.join('|') || null);
  }

  let bound = false, noteCtl = null;
  P.home = {
    st, render, renderView, openUnscheduled, openReport, openBell, findVisible,
    mount(el) { if (!bound) { bind(el); noteCtl = P.weeknote.bind(el, () => { noteCtl = noteCtl; renderView(); }); bound = true; } render(el); },
    tick: updateLive,
  };
  setInterval(() => { if (P.app && P.app.tab === 'home') updateLive(); }, 20000);
  window.addEventListener('resize', () => { if (P.app && P.app.tab === 'home' && st.view === 'day' && !drag) renderView(); });
})();
