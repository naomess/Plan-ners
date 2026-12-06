/* plann'er — emploi du temps (semaines A / B, vacances, Perm, modifications d'un jour, contrôles affichés sur le cours) */
(function () {
  const P = window.P, C = window.PCore, S = P.store, U = P.ui, PL = P.planner;
  const { esc } = U;
  const REF = { monday: '2026-12-07', week: 'A' }; // la semaine du lundi 7 décembre 2026 est une semaine A

  /* ---------- Emploi du temps de départ (relevé sur les captures) ---------- */
  const N = { OUL: 'Oulpena 1', PC: 'Physique-Chimie', ANG: 'Anglais LV1', ESP: 'Espagnol LV2', SVT: 'SVT', HG: 'Histoire-Géographie', EPS: 'EPS', MATH: 'Mathématiques', FR: 'Français', ES: 'Enseignement scientifique' };
  const BASE = {
    1: [['08:30', '09:25', 'OUL'], ['09:25', '10:20', 'PC'], ['10:35', '11:30', 'PC'], ['12:25', '13:20', 'ANG'], ['13:20', '14:15', 'ESP'], ['14:15', '16:05', 'SVT'], ['16:20', '17:15', 'ANG'], ['17:15', '18:10', 'PC']],
    2: [['08:30', '10:20', 'HG'], ['10:35', '12:25', 'EPS'], ['12:25', '13:20', 'SVT'], ['14:15', '16:05', 'OUL']],
    3: [['08:30', '09:25', 'MATH'], ['09:25', '10:20', 'MATH'], ['10:35', '11:30', 'SVT'], ['11:30', '12:25', 'FR'], ['13:20', '14:15', 'FR'], ['14:15', '15:10', 'PC']],
    4: [['08:30', '10:20', 'FR'], ['10:35', '12:25', 'OUL'], ['13:20', '14:15', 'ANG'], ['14:15', '16:05', 'MATH'], ['16:20', '17:15', 'ES']],
    5: [['08:30', '09:25', 'MATH'], ['09:25', '10:20', 'ESP'], ['10:35', '11:30', 'ES'], ['11:30', '12:25', 'HG'], ['12:25', '13:20', 'OUL']],
  };
  function seed() {
    if (S.get('settings', 'timetable')) return;
    const add = (wk, day, [st, en, k]) => S.put('courses', { id: `c-${wk}-${day}-${st.replace(':', '')}`, week: wk, day, start: st, end: en, subject: N[k] }, { silent: true });
    for (const day of [1, 2, 3, 4, 5]) for (const c of BASE[day]) {
      const bOnly = false;
      add('A', day, c);
      // semaine B : lundi 16:20 Histoire-Géo au lieu d'Anglais
      if (day === 1 && c[0] === '16:20') add('B', day, ['16:20', '17:15', 'HG']); else if (!bOnly) add('B', day, c);
    }
    add('B', 2, ['16:20', '17:15', 'FR']); // semaine B : mardi 16:20 Français
    S.put('settings', { id: 'timetable', refMonday: REF.monday, refWeek: REF.week, show: true });
  }

  /* ---------- Semaine A / B en sautant les vacances ---------- */
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  let vacCache = { sig: '', days: new Set() };
  function vacationDays() {
    const vac = S.list('items').filter(i => i.categoryId === 'cat-vacances' && i.date);
    const sig = vac.map(i => i.id + i.date + (i.endDate || '') + (i._t ? JSON.stringify(i._t) : '')).join('|');
    if (sig === vacCache.sig) return vacCache.days;
    const days = new Set();
    for (const i of vac) { const e = i.endDate || i.date; for (let d = i.date; d <= e; d = C.addDays(d, 1)) days.add(d); }
    vacCache = { sig, days };
    return days;
  }
  const isSchoolWeek = (m, vac) => [0, 1, 2, 3, 4].some(k => !vac.has(C.addDays(m, k)));
  function weekType(d) {
    const cfg = S.get('settings', 'timetable') || {};
    const ref = cfg.refMonday || REF.monday, refW = cfg.refWeek || REF.week;
    const m = C.mondayOf(d), vac = vacationDays();
    if (!isSchoolWeek(m, vac)) return null;
    let n = 0;
    if (m >= ref) { for (let w = ref; w < m; w = C.addDays(w, 7)) if (isSchoolWeek(w, vac)) n++; }
    else { for (let w = m; w < ref; w = C.addDays(w, 7)) if (isSchoolWeek(w, vac)) n--; }
    const even = ((n % 2) + 2) % 2 === 0;
    return even ? refW : (refW === 'A' ? 'B' : 'A');
  }

  /* ---------- Cours d'un jour (avec modifications du jour et contrôles) ---------- */
  function courseKeywords(subject) {
    const n = norm(subject), out = new Set([n]);
    n.split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !['lv1', 'lv2', 'les', 'des'].includes(w)).forEach(w => out.add(w));
    const extra = { 'histoire-geographie': ['histoire', 'geo', 'hg', 'histo'], svt: ['svt', 'sciences de la vie', 'bio'], 'physique-chimie': ['physique', 'chimie', 'pc', 'physique-chimie'],
      mathematiques: ['math', 'maths'], 'enseignement scientifique': ['enseignement scientifique', 'ens sci', 'es '], 'anglais lv1': ['anglais'], 'espagnol lv2': ['espagnol', 'espa'], eps: ['eps', 'sport'], francais: ['francais', 'fr ', 'franc'] };
    (extra[n] || []).forEach(w => out.add(w));
    return [...out];
  }
  function coursesOn(d) {
    const cfg = S.get('settings', 'timetable');
    if (!cfg) return [];
    const wd = C.weekday(d);
    if (wd < 1 || wd > 5) return [];
    if (vacationDays().has(d)) return [];
    const wt = weekType(d); if (!wt) return [];
    const list = S.list('courses').filter(c => c.week === wt && +c.day === wd).map(c => {
      const ov = S.get('courseov', c.id + '|' + d) || {};
      return { key: 'course|' + c.id + '|' + d, id: c.id, course: c, date: d, week: wt, ov,
        start: ov.start || c.start, end: ov.end || c.end, subject: ov.subject || c.subject,
        perm: !!ov.perm, note: ov.note || '', warn: !!ov.warn, label: null };
    });
    // contrôles et épreuves de ce jour → étiquette sur le cours de la matière
    const evals = PL.instances(d, d, { all: true }).filter(i => (i.categoryId === 'cat-controles' || i.categoryId === 'cat-epreuves') && i.date === d);
    for (const ev of evals) {
      // épreuve commune avec horaire : les cours du créneau sont grisés et barrés
      if (ev.categoryId === 'cat-epreuves' && ev.kind === 'timed' && ev.start && ev.end) {
        list.forEach(c => { if (c.start < ev.end && c.end > ev.start) { c.perm = true; c.exam = true; } });
        continue;
      }
      const t = ' ' + norm(ev.title) + ' ';
      let match = null;
      if (ev.kind === 'timed' && ev.start) match = list.find(c => !c.perm && c.start <= ev.start && c.end > ev.start);
      if (!match) match = list.slice().sort((a, b) => a.start.localeCompare(b.start)).find(c => !c.perm && courseKeywords(c.subject).some(k => t.includes(k.trim().length <= 3 ? ' ' + k.trim() + ' ' : k)));
      if (match && !match.label) match.label = ev.categoryId === 'cat-epreuves' ? 'ÉPREUVE COMMUNE' : 'CONTRÔLE';
    }
    return list.sort((a, b) => a.start.localeCompare(b.start));
  }

  /* ---------- Fiche d'un cours ---------- */
  function courseSheet(id, d) {
    const c = S.get('courses', id); if (!c) return;
    const ov = S.get('courseov', id + '|' + d) || {};
    const s = U.sheet(`<form class="cform">
      <p class="muted small">${U.fmtLong(d)} · semaine ${c.week} · cours prévu ${c.start}–${c.end}</p>
      <label class="frow perm-row"><span><b>Perm</b><br><small class="muted">le cours est grisé et barré</small></span><input type="checkbox" class="switch" name="perm" ${ov.perm ? 'checked' : ''}></label>
      <div class="field"><label>Matière (ce jour)</label><input name="subject" value="${esc(ov.subject || c.subject)}" maxlength="50"></div>
      <div class="grid2"><div class="field"><label>Début</label><input type="time" name="start" value="${ov.start || c.start}"></div><div class="field"><label>Fin</label><input type="time" name="end" value="${ov.end || c.end}"></div></div>
      <div class="field"><label>Note</label><textarea name="note" rows="2" placeholder="Ex. salle 204, apporter la calculatrice…">${esc(ov.note || '')}</textarea></div>
      <div class="marks"><button type="button" class="mark ${ov.warn ? 'on' : ''}" data-cwarn>⚠️ Attention</button></div>
      <button class="btn primary block">Enregistrer pour ce jour</button>
      ${S.get('courseov', id + '|' + d) ? '<button type="button" class="btn ghost block" data-creset>Revenir au cours normal</button>' : ''}
      <div class="sep"></div>
      <p class="muted small">Pour changer ce cours <b>toutes les semaines ${c.week}</b> :</p>
      <button type="button" class="btn soft block" data-cedit>Modifier dans l’emploi du temps</button></form>`, { title: (ov.subject || c.subject), cls: 'small form' });
    const f = s.el.querySelector('form');
    let warn = !!ov.warn;
    f.addEventListener('click', e => {
      if (e.target.closest('[data-cwarn]')) { warn = !warn; e.target.closest('[data-cwarn]').classList.toggle('on', warn); }
      if (e.target.closest('[data-creset]')) { S.remove('courseov', id + '|' + d); s.close(); U.toast('Cours remis comme d’habitude'); }
      if (e.target.closest('[data-cedit]')) { s.close(); templateSheet(id); }
    });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const o = { id: id + '|' + d, courseId: id, date: d, perm: f.perm.checked, warn, note: f.note.value.trim() || null,
        subject: f.subject.value.trim() && f.subject.value.trim() !== c.subject ? f.subject.value.trim() : null,
        start: f.start.value && f.start.value !== c.start ? f.start.value : null, end: f.end.value && f.end.value !== c.end ? f.end.value : null, deleted: false };
      if (o.start && o.end && o.end <= o.start) { U.toast('L’heure de fin doit être après le début.'); return; }
      S.put('courseov', o); s.close();
    });
  }
  // cours de l'emploi du temps (toutes les semaines A ou B)
  function templateSheet(id, preset) {
    const c = id ? S.get('courses', id) : Object.assign({ week: 'A', day: 1, start: '08:30', end: '09:25', subject: '' }, preset || {});
    const s = U.sheet(`<form>
      <div class="field"><label>Matière</label><input name="subject" value="${esc(c.subject)}" maxlength="50" required></div>
      <div class="grid2"><div class="field"><label>Semaine</label><select name="week"><option value="A" ${c.week === 'A' ? 'selected' : ''}>Semaine A</option><option value="B" ${c.week === 'B' ? 'selected' : ''}>Semaine B</option><option value="AB" ${!id ? '' : 'hidden'}>A et B</option></select></div>
        <div class="field"><label>Jour</label><select name="day">${[1, 2, 3, 4, 5].map(d => `<option value="${d}" ${+c.day === d ? 'selected' : ''}>${U.cap(U.DAYS[d])}</option>`).join('')}</select></div></div>
      <div class="grid2"><div class="field"><label>Début</label><input type="time" name="start" value="${c.start}"></div><div class="field"><label>Fin</label><input type="time" name="end" value="${c.end}"></div></div>
      <button class="btn primary block">${id ? 'Enregistrer' : 'Ajouter le cours'}</button>
      ${id ? '<button type="button" class="btn danger-soft block" data-tdel>Supprimer ce cours de l’emploi du temps</button>' : ''}</form>`, { title: id ? 'Cours de l’emploi du temps' : 'Nouveau cours', cls: 'small form' });
    const f = s.el.querySelector('form');
    f.addEventListener('submit', e => {
      e.preventDefault();
      if (f.end.value <= f.start.value) { U.toast('L’heure de fin doit être après le début.'); return; }
      const base = { subject: f.subject.value.trim(), day: +f.day.value, start: f.start.value, end: f.end.value };
      if (id) S.put('courses', Object.assign(S.stripMeta(c), base, { week: f.week.value === 'AB' ? c.week : f.week.value }));
      else (f.week.value === 'AB' ? ['A', 'B'] : [f.week.value]).forEach(wk => S.put('courses', Object.assign({ id: C.uid(), week: wk }, base)));
      s.close(); U.toast('Emploi du temps mis à jour');
    });
    const del = f.querySelector('[data-tdel]');
    if (del) del.onclick = async () => { if (await U.confirmBox('Supprimer ce cours ?', `Il disparaîtra de toutes les semaines ${c.week}.`, 'Supprimer')) { S.remove('courses', id); s.close(); } };
  }
  // vue d'ensemble pour gérer l'emploi du temps
  function manageSheet() {
    const s = U.sheet('', { title: 'Emploi du temps', full: true });
    let wk = weekType(C.parisToday()) || 'A';
    const draw = () => {
      const cfg = S.get('settings', 'timetable') || {};
      const cs = S.list('courses').filter(c => c.week === wk);
      const thisW = weekType(C.parisToday());
      s.el.innerHTML = `<div class="seg small" style="display:flex">${['A', 'B'].map(x => `<button data-wk="${x}" class="${wk === x ? 'on' : ''}" style="flex:1">Semaine ${x}</button>`).join('')}</div>
        <p class="muted small">Cette semaine est une <b>semaine ${thisW || '— (vacances)'}</b>. Les semaines de vacances sont sautées : après une semaine A vient toujours une semaine B.</p>
        ${[1, 2, 3, 4, 5].map(d => `<div class="tt-day"><h4>${U.cap(U.DAYS[d])}</h4>${cs.filter(c => +c.day === d).sort((a, b) => a.start.localeCompare(b.start)).map(c => `<button class="tt-row" data-tt="${c.id}"><span>${c.start}–${c.end}</span><b>${esc(c.subject)}</b><em>›</em></button>`).join('') || '<p class="muted small">Aucun cours</p>'}</div>`).join('')}
        <button class="btn primary block" data-ttadd>＋ Ajouter un cours</button>
        <button class="btn soft block" data-ttswap>Cette semaine n’est pas la bonne ? Inverser A et B</button>
        <label class="frow"><span>Afficher l’emploi du temps dans Révisions</span><input type="checkbox" class="switch" data-ttshow ${cfg.show !== false ? 'checked' : ''}></label>`;
    };
    draw();
    const off = S.on(draw); const c0 = s.close; s.close = () => { off(); c0(); };
    s.el.addEventListener('click', e => {
      const w = e.target.closest('[data-wk]'); if (w) { wk = w.dataset.wk; draw(); return; }
      const t = e.target.closest('[data-tt]'); if (t) { templateSheet(t.dataset.tt); return; }
      if (e.target.closest('[data-ttadd]')) templateSheet(null, { week: wk });
      if (e.target.closest('[data-ttswap]')) { const cfg = S.get('settings', 'timetable') || {}; S.put('settings', { id: 'timetable', refWeek: (cfg.refWeek || 'A') === 'A' ? 'B' : 'A' }); U.toast('Semaines A et B inversées'); }
    });
    s.el.addEventListener('change', e => { if (e.target.matches('[data-ttshow]')) S.put('settings', { id: 'timetable', show: e.target.checked }); });
  }

  P.timetable = { seed, weekType, coursesOn, courseSheet, templateSheet, manageSheet, shown: () => { const c = S.get('settings', 'timetable'); return !!c && c.show !== false; } };
})();
