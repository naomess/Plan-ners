/* plann'er — petites briques d'interface : feuilles, choix, messages */
(function () {
  const P = window.P = window.P || {};
  const C = window.PCore;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MSHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const fmtLong = d => { const [y, m, dd] = d.split('-').map(Number); return `${cap(DAYS[C.weekday(d)])} ${dd}${dd === 1 ? 'er' : ''} ${MONTHS[m - 1]}${y !== +C.parisToday().slice(0, 4) ? ' ' + y : ''}`; };
  const fmtShort = d => { const [, m, dd] = d.split('-').map(Number); return `${DAYS[C.weekday(d)].slice(0, 3)}. ${dd} ${MSHORT[m - 1]}`; };
  const euro = n => (Math.round((+n || 0) * 100) / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
  const hhmm = t => t ? t.replace(':', ' h ') .replace(' h 00', ' h') : '';

  let stack = [], zc = 100;
  const nextZ = () => ++zc;
  function sheet(html, opts = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap' + (opts.full ? ' full' : '');
    wrap.style.zIndex = nextZ();
    wrap.innerHTML = `<div class="sheet-backdrop"></div><section class="sheet ${opts.cls || ''}" role="dialog" aria-modal="true">
      <div class="sheet-grip"></div>
      <header class="sheet-head"><h3>${opts.title || ''}</h3><button class="icon-btn sheet-close" aria-label="Fermer">✕</button></header>
      <div class="sheet-body">${html}</div></section>`;
    document.body.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('open'));
    const api = {
      el: wrap.querySelector('.sheet-body'), root: wrap,
      close() {
        if (api.closed) return; api.closed = true;
        wrap.classList.remove('open');
        stack = stack.filter(s => s !== api);
        setTimeout(() => wrap.remove(), 250);
        opts.onClose && opts.onClose();
      },
      setTitle(t) { wrap.querySelector('.sheet-head h3').textContent = t; },
    };
    wrap.querySelector('.sheet-backdrop').onclick = () => api.close();
    wrap.querySelector('.sheet-close').onclick = () => api.close();
    // glisser vers le bas pour fermer
    const grip = wrap.querySelector('.sheet-grip'), sh = wrap.querySelector('.sheet');
    let y0 = null;
    grip.addEventListener('pointerdown', e => { y0 = e.clientY; grip.setPointerCapture(e.pointerId); });
    grip.addEventListener('pointermove', e => { if (y0 != null) sh.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; });
    grip.addEventListener('pointerup', e => { if (y0 != null && e.clientY - y0 > 80) api.close(); sh.style.transform = ''; y0 = null; });
    stack.push(api);
    return api;
  }
  const PALETTE = ['#ff4f8b', '#ff8fb6', '#d63c86', '#e53935', '#ff8a3d', '#f5b400', '#8bc34a', '#2fb35a', '#19b3a1', '#00b8d9', '#3d8bff', '#1d4e9e', '#7c5cff', '#9c27b0', '#8d6e63', '#78909c'];
  function pickColor(current, title) {
    return new Promise(resolve => {
      let done = false;
      const s = sheet(`<div class="palette">${PALETTE.map(c => `<button class="swatch big ${c.toLowerCase() === String(current).toLowerCase() ? 'on' : ''}" data-pc="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>
        <label class="btn soft block" style="position:relative;overflow:hidden">Autre couleur…<input type="color" value="${current || '#ff4f8b'}" data-pcc style="position:absolute;inset:0;opacity:0;width:100%;height:100%"></label>`,
      { title: title || 'Choisis une couleur', cls: 'small', onClose: () => { if (!done) resolve(null); } });
      s.el.addEventListener('click', e => { const b = e.target.closest('[data-pc]'); if (b) { done = true; resolve(b.dataset.pc); s.close(); } });
      s.el.addEventListener('change', e => { if (e.target.matches('[data-pcc]')) { done = true; resolve(e.target.value); s.close(); } });
    });
  }
  /* ---------- Rappel : N jours avant à HH:MM, ou le jour même (au moment / X h Y min avant) ---------- */
  function remText(r) {
    if (!r) return 'aucun';
    const d = +r.daysBefore || 0;
    if (!d && r.offset != null) {
      const o = +r.offset || 0;
      if (!o) return 'au moment même';
      if (o % 60 === 0) return (o / 60) + (o === 60 ? ' heure' : ' heures') + ' avant';
      return o + ' min avant';
    }
    return (d === 0 ? 'le jour même' : d === 1 ? 'la veille' : d + ' jours avant') + ' à ' + hhmm(r.time || '08:00');
  }
  function remEditor(r) {
    r = r || { daysBefore: 1, time: '18:00' };
    const d = +r.daysBefore || 0;
    const mode = d ? 'before' : (r.offset != null ? 'before' : 'fixed');
    const o = +r.offset || 0;
    const unit = o && o % 60 === 0 ? 'h' : 'min';
    const val = unit === 'h' ? o / 60 : o;
    return `<div class="remed">
      <div class="inline"><input type="number" class="num" name="re_d" min="0" max="365" inputmode="numeric" value="${d}"><span class="re-dl"></span></div>
      <div class="inline re-days"><span>à</span><input type="time" name="re_t" value="${r.time || '18:00'}"></div>
      <div class="re-same">
        <div class="seg small re-modes">${[['before', 'Temps avant'], ['fixed', 'À une heure précise']].map(([k, l]) => `<button type="button" data-rem="${k}" class="${mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="inline re-before"><input type="number" class="num" name="re_v" min="0" max="999" inputmode="numeric" value="${val}">
          <select name="re_u" class="re-u"><option value="min" ${unit === 'min' ? 'selected' : ''}>minutes</option><option value="h" ${unit === 'h' ? 'selected' : ''}>heures</option></select><span>avant le début</span></div>
        <p class="muted small re-ex"></p>
        <div class="inline re-fixed"><span>à</span><input type="time" name="re_t2" value="${r.time || '08:00'}"></div>
        <p class="muted small re-fb">Pour une tâche sans horaire, le rappel arrive le jour même à <input type="time" name="re_fb" value="${r.time || '08:00'}" class="fbt"></p>
      </div></div>`;
  }
  function remBind(root) {
    const ed = root.querySelector('.remed'); if (!ed) return;
    const q = s => ed.querySelector(s);
    const upd = () => {
      const d = Math.max(0, +q('[name=re_d]').value || 0);
      q('.re-dl').textContent = d === 0 ? 'jour avant : le jour même' : d === 1 ? 'jour avant : la veille' : 'jours avant';
      q('.re-days').hidden = d === 0; q('.re-same').hidden = d !== 0;
      const m = ed.querySelector('[data-rem].on') ? ed.querySelector('[data-rem].on').dataset.rem : 'before';
      q('.re-before').hidden = m !== 'before'; q('.re-ex').hidden = m !== 'before'; q('.re-fixed').hidden = m !== 'fixed'; q('.re-fb').hidden = m !== 'before';
      const v = Math.max(0, +q('[name=re_v]').value || 0), u = q('[name=re_u]').value;
      const off = u === 'h' ? v * 60 : v;
      const ex = C.fromMin(Math.max(0, 12 * 60 - off));
      q('.re-ex').textContent = off ? `Exemple : pour une tâche à 12 h, rappel à ${hhmm(ex)}.` : 'Mets 0 pour un rappel au moment même où la tâche commence.';
    };
    ed.addEventListener('input', upd); ed.addEventListener('change', upd);
    ed.addEventListener('click', e => { const b = e.target.closest('[data-rem]'); if (!b) return; ed.querySelectorAll('[data-rem]').forEach(x => x.classList.toggle('on', x === b)); upd(); });
    upd();
  }
  function remRead(root) {
    const ed = root.querySelector('.remed'); if (!ed) return null;
    const q = s => ed.querySelector(s);
    const d = Math.max(0, Math.round(+q('[name=re_d]').value || 0));
    if (d) return { daysBefore: d, time: q('[name=re_t]').value || '18:00', offset: null };
    const m = ed.querySelector('[data-rem].on') ? ed.querySelector('[data-rem].on').dataset.rem : 'before';
    if (m === 'fixed') return { daysBefore: 0, time: q('[name=re_t2]').value || '08:00', offset: null };
    const v = Math.max(0, +q('[name=re_v]').value || 0);
    return { daysBefore: 0, offset: Math.round(q('[name=re_u]').value === 'h' ? v * 60 : v), time: q('[name=re_fb]').value || '08:00' };
  }
  function closeAll() { [...stack].forEach(s => s.close()); }

  function choice(title, options, opts = {}) {
    return new Promise(resolve => {
      let done = false;
      const s = sheet(`${opts.text ? `<p class="muted">${esc(opts.text)}</p>` : ''}<div class="choice-list">${options.map((o, i) =>
        `<button class="btn ${o.danger ? 'danger' : o.primary ? 'primary' : 'soft'} block" data-i="${i}">${esc(o.label)}</button>`).join('')}</div>`,
      { title, cls: 'small', onClose: () => { if (!done) resolve(null); } });
      s.el.addEventListener('click', e => {
        const b = e.target.closest('[data-i]'); if (!b) return;
        done = true; resolve(options[+b.dataset.i].value); s.close();
      });
    });
  }
  const confirmBox = (title, text, okLabel = 'Confirmer', danger = true) =>
    choice(title, [{ label: okLabel, value: true, danger, primary: !danger }, { label: 'Annuler', value: false }], { text });

  let toastT;
  function toast(msg) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function catColor(id) {
    if (id === 'jewish') return '#c9a227';
    const c = P.store.data.categories[id];
    if (c && !c.deleted) return c.color;
    if (id && id.startsWith('cal:')) { const cal = P.store.data.calendars[id.slice(4)]; return cal ? cal.color : '#9aa'; }
    return '#b9a3ad';
  }
  function catName(id) { const c = P.store.data.categories[id]; return c && !c.deleted ? c.name : 'Sans catégorie'; }
  function categories() { return P.store.list('categories').sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name)); }

  /* ---------- Plein écran pour écrire / lire une note ---------- */
  // ouvre le texte d'un champ en plein écran (rien de l'appli derrière) ; ce qu'on y écrit revient dans le champ
  function fullText(field, title) {
    const ov = document.createElement('div');
    ov.className = 'fulltext'; ov.style.zIndex = nextZ();
    ov.innerHTML = `<header><b>${esc(title || 'Note')}</b><button class="btn primary" data-ftok>Fermer</button></header><textarea placeholder="Écris ici…"></textarea>`;
    const ta = ov.querySelector('textarea'); ta.value = field.value;
    document.body.appendChild(ov);
    requestAnimationFrame(() => ov.classList.add('open'));
    const close = () => { field.value = ta.value; field.dispatchEvent(new Event('input', { bubbles: true })); ov.classList.remove('open'); setTimeout(() => ov.remove(), 200); };
    ov.querySelector('[data-ftok]').onclick = close;
    ta.addEventListener('input', () => { field.value = ta.value; });
    return { close };
  }
  // un champ texte qui grandit tout seul avec son contenu
  function autoGrow(t, min = 60) { if (!t) return () => {}; const g = () => { t.style.height = 'auto'; t.style.height = Math.max(min, t.scrollHeight + 2) + 'px'; }; t.addEventListener('input', g); requestAnimationFrame(g); setTimeout(g, 320); return g; }
  P.ui = Object.assign(P.ui || {}, { fullText, autoGrow, nextZ, pickColor, remText, remEditor, remBind, remRead, esc, $, $$, sheet, closeAll, choice, confirmBox, toast, MONTHS, MSHORT, DAYS, cap, fmtLong, fmtShort, euro, hhmm, catColor, catName, categories });
})();
