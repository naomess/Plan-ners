/* plann'er — onglet Chronomètre : minuteur libre + minuteur lié à une tâche (simultanés)
   L'état (heure de fin prévue, pause, reste) est enregistré et synchronisé : le décompte se reconstruit
   après verrouillage ou réouverture, et le serveur envoie l'alerte de fin même app fermée. */
(function () {
  const P = window.P = window.P || {};
  const C = window.PCore, S = P.store, U = P.ui, PL = P.planner;
  const { esc } = U;

  const get = id => S.get('timers', id) || { id, state: 'idle', durationMs: 25 * 60e3 };
  const remaining = t => t.state === 'running' ? Math.max(0, t.endAt - Date.now()) : t.state === 'paused' ? t.remainingMs : t.durationMs;
  const fmt = ms => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(x).padStart(2, '0'); };

  const SC_NAME = 'Minuteur planner';
  const iosTimerOn = () => false;
  function launchIosTimer(ms) {
    if (!iosTimerOn()) return;
    const secs = Math.max(1, Math.round(ms / 1000));
    setTimeout(() => { window.location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(SC_NAME)}&input=text&text=${secs}`; }, 250);
  }
  const T = P.timer = {
    start(id, durationMs, extra = {}) {
      unlockAudio();
      S.put('timers', Object.assign({ id, state: 'running', durationMs, endAt: Date.now() + durationMs, remainingMs: null, alerted: false }, extra));
      S.sync();
      launchIosTimer(durationMs);
    },
    pause(id) { const t = get(id); if (t.state !== 'running') return; S.patch('timers', id, { state: 'paused', remainingMs: remaining(t), endAt: null }); S.sync(); },
    resume(id) { const t = get(id); if (t.state !== 'paused') return; unlockAudio(); S.patch('timers', id, { state: 'running', endAt: Date.now() + t.remainingMs, remainingMs: null }); S.sync(); launchIosTimer(t.remainingMs); },
    cancel(id) { S.patch('timers', id, { state: 'idle', endAt: null, remainingMs: null }); S.sync(); },
    promptTask(inst) {
      const dur = PL.duration(inst) || 25;
      const s = U.sheet(`<p><b>${esc(inst.title)}</b></p>
        <p class="muted small">${PL.duration(inst) ? 'Durée prévue au planning, modifiable.' : 'Cette tâche n’a pas de durée : choisis-en une.'}</p>
        <div class="dur-picker"><input type="number" name="m" min="0" max="600" value="${dur}" inputmode="numeric"> min <input type="number" name="s" min="0" max="59" value="0" inputmode="numeric"> s</div>
        <div class="presets">${[5, 10, 15, 25, 30, 45, 60, 90].map(m => `<button class="pill" data-m="${m}">${m} min</button>`).join('')}</div>
        ${get('task').state !== 'idle' ? '<p class="muted small">Le minuteur de tâche en cours sera remplacé.</p>' : ''}
        <button class="btn primary block" data-go>Lancer le minuteur</button>`, { title: 'Minuteur de la tâche', cls: 'small' });
      s.el.addEventListener('click', e => {
        const p = e.target.closest('[data-m]'); if (p) { s.el.querySelector('[name=m]').value = p.dataset.m; s.el.querySelector('[name=s]').value = 0; return; }
        if (!e.target.closest('[data-go]')) return;
        const ms = ((+s.el.querySelector('[name=m]').value || 0) * 60 + (+s.el.querySelector('[name=s]').value || 0)) * 1000;
        if (ms < 1000) { U.toast('Choisis une durée.'); return; }
        T.start('task', ms, { title: inst.title, itemId: inst.item.id, origDate: inst.origDate || null });
        s.close(); P.app.go('timer');
      });
    },
  };

  /* ---------- Rendu ---------- */
  let root;
  function card(id) {
    const t = get(id), r = remaining(t), finished = t.state === 'running' && r <= 0;
    const free = id === 'free';
    if (!free && t.state === 'idle') return '';
    const pct = t.durationMs ? (1 - r / t.durationMs) : 0;
    const item = t.itemId && S.get('items', t.itemId);
    return `<div class="tcard ${free ? 'free' : 'task'} ${finished ? 'finished' : ''}" data-t="${id}">
      <h3>${free ? 'Minuteur libre' : 'Minuteur de tâche'}</h3>
      ${!free ? `<p class="ttask">${esc(t.title || '')}</p>` : ''}
      <div class="ring" style="--p:${Math.min(1, pct) * 360}deg"><div class="tdisp" data-disp="${id}">${finished ? '00:00' : fmt(r)}</div></div>
      ${finished ? '<p class="tdone">Temps écoulé !</p>' : ''}
      ${free && t.state === 'idle' ? `<div class="dur-picker"><input type="number" name="fm" min="0" max="600" value="${Math.floor(t.durationMs / 60000)}" inputmode="numeric"> min <input type="number" name="fs" min="0" max="59" value="${Math.round(t.durationMs / 1000) % 60}" inputmode="numeric"> s</div>
        <div class="presets">${[1, 5, 10, 15, 20, 25, 30, 45, 60].map(m => `<button class="pill" data-fm="${m}">${m} min</button>`).join('')}</div>` : ''}
      <div class="tbtns">
        ${t.state === 'idle' ? '<button class="btn primary big" data-ta="start">Démarrer</button>' : ''}
        ${t.state === 'running' && !finished ? '<button class="btn primary big" data-ta="pause">Pause</button>' : ''}
        ${t.state === 'paused' ? '<button class="btn primary big" data-ta="resume">Reprendre</button>' : ''}
        ${t.state !== 'idle' ? `<button class="btn soft big" data-ta="cancel">${finished ? 'OK' : 'Annuler'}</button>` : ''}
      </div>
      ${t.state !== 'idle' && !finished ? `<div class="tbtns small"><button class="btn soft" data-ta="big">⤢ En grand</button></div>` : ''}
      ${!free && item ? `<div class="tbtns small"><button class="btn soft" data-ta="open">Ouvrir la tâche</button><button class="btn soft" data-ta="check">✔︎ Cocher la tâche</button></div>` : ''}
    </div>`;
  }
  function render(el) {
    root = el || root;
    const pls = playlists();
    root.innerHTML = `<header class="topbar plain"><div class="brand">Chronomètre</div>
        <button class="spot-btn" data-ta="spotify" aria-label="Ouvrir Spotify"><img src="https://www.google.com/s2/favicons?domain=spotify.com&sz=64" alt="" onerror="this.remove()">Spotify</button></header>
      <div class="timers">${card('free')}${card('task')}</div>
      <div class="card spot-card"><div class="spot-row"><img src="https://www.google.com/s2/favicons?domain=spotify.com&sz=128" alt="" onerror="this.remove()"><div><b>Mes playlists</b><small class="muted">${pls.length ? 'Touche une playlist pour l’ouvrir dans Spotify.' : 'Ajoute tes playlists pour les ouvrir en un geste.'}</small></div></div>
        <div class="pl-list">${pls.map(p => `<div class="pl-row"><button class="pl-play" data-plopen="${p.id}"><span class="pl-ic">▶︎</span><b>${esc(p.name)}</b></button><button class="icon-btn" data-pledit="${p.id}" aria-label="Modifier">✎</button></div>`).join('')}</div>
        <button class="btn soft block" data-ta="pladd">＋ Ajouter une playlist</button></div>

`;
  }
  // playlists Spotify (autant qu'on veut, avec un nom)
  function playlists() {
    const r = S.get('settings', 'playlists');
    if (r && r.items) return r.items;
    const old = S.get('settings', 'spotify');
    return old && old.url ? [{ id: 'pl-1', name: 'Ma playlist', url: old.url }] : [];
  }
  const savePl = items => S.put('settings', { id: 'playlists', items });
  function plSheet(id) {
    const cur = id ? playlists().find(p => p.id === id) : null;
    const s2 = U.sheet(`<p class="small">Dans Spotify : ouvre la playlist, touche <b>⋯</b> › <b>Partager</b> › <b>Copier le lien</b>, puis colle-le ici.</p>
      <form><div class="field"><label>Nom</label><input name="n" value="${esc(cur ? cur.name : '')}" placeholder="Ex. Révisions calmes" maxlength="40" required></div>
      <div class="field"><label>Lien de la playlist</label><input name="u" value="${esc(cur ? cur.url : '')}" placeholder="https://open.spotify.com/playlist/…" autocapitalize="off" inputmode="url" required></div>
      <button class="btn primary block">${cur ? 'Enregistrer' : 'Ajouter'}</button>
      ${cur ? '<button type="button" class="btn danger-soft block" data-pldel>Supprimer cette playlist</button>' : ''}</form>`, { title: cur ? 'Modifier la playlist' : 'Nouvelle playlist', cls: 'small form' });
    const f = s2.el.querySelector('form');
    f.addEventListener('submit', e => {
      e.preventDefault();
      const n = f.n.value.trim(), u = f.u.value.trim();
      if (!/^https:\/\/(open\.)?spotify\.(com|link)\//.test(u)) { U.toast('Colle un lien Spotify (https://open.spotify.com/…).'); return; }
      const items = playlists().slice();
      if (cur) { const i = items.findIndex(p => p.id === cur.id); items[i] = Object.assign({}, cur, { name: n, url: u }); }
      else items.push({ id: C.uid(), name: n, url: u });
      savePl(items); s2.close(); render();
    });
    const d = f.querySelector('[data-pldel]');
    if (d) d.onclick = () => { savePl(playlists().filter(p => p.id !== cur.id)); s2.close(); render(); };
  }
  function iosHelp() {
    U.sheet(`<p class="small">Une app web ne peut pas sonner quand elle est fermée. L’astuce : plann’er lance <b>en même temps</b> le minuteur de l’iPhone, qui, lui, sonne toujours, même écran verrouillé.</p>
      <ol class="steps">
        <li>Ouvre l’app <b>Raccourcis</b> (préinstallée sur l’iPhone et l’iPad).</li>
        <li>Touche <b>＋</b> en haut à droite pour créer un raccourci.</li>
        <li>Touche le nom en haut et renomme-le exactement : <b>${SC_NAME}</b></li>
        <li>Touche <b>Ajouter une action</b>, cherche <b>Démarrer le minuteur</b> et touche-la.</li>
        <li>Dans l’action, touche le nombre, puis choisis <b>Entrée du raccourci</b>. Touche l’unité et choisis <b>secondes</b>.</li>
        <li>Touche <b>OK</b> (ou ✓). C’est fini.</li>
        <li>Reviens ici et active « Alerte même app fermée ».</li>
      </ol>
      <p class="muted small">Au démarrage d’un minuteur, l’app Raccourcis s’ouvre une seconde : reviens ensuite dans plann’er. La première fois, iOS demande l’autorisation : touche <b>Autoriser</b>. Si tu mets le minuteur de plann’er en pause ou l’annules, pense aussi à arrêter celui de l’iPhone (dans l’app Horloge ou sur l’écran verrouillé).</p>`, { title: 'Alerte même app fermée', cls: 'small' });
  }
  let wake = null;
  const THEMES = [['rose', 'Rose'], ['aurore', 'Aurore'], ['nuit', 'Nuit étoilée'], ['pluie', 'Pluie cosy'], ['bulles', 'Bulles']];
  function themeBg(th) {
    const rnd = (a, b) => a + Math.random() * (b - a);
    let parts = '';
    if (th === 'nuit') for (let i = 0; i < 70; i++) parts += `<i class="star" style="left:${rnd(0, 100)}%;top:${rnd(0, 100)}%;animation-delay:${rnd(0, 4)}s;transform:scale(${rnd(.4, 1.3)})"></i>`;
    if (th === 'pluie') for (let i = 0; i < 60; i++) parts += `<i class="drop" style="left:${rnd(0, 100)}%;animation-delay:${rnd(0, 2)}s;animation-duration:${rnd(.8, 1.6)}s"></i>`;
    if (th === 'bulles') for (let i = 0; i < 26; i++) { const z = rnd(14, 60); parts += `<i class="bub" style="left:${rnd(0, 100)}%;width:${z}px;height:${z}px;animation-delay:${rnd(0, 10)}s;animation-duration:${rnd(8, 16)}s"></i>`; }
    if (th === 'aurore') parts = '<i class="blob b1"></i><i class="blob b2"></i><i class="blob b3"></i>';
    if (th === 'nuit') parts += '<i class="moon"></i>';
    if (th === 'pluie') parts += '<i class="lamp"></i>';
    return parts;
  }
  async function bigMode(id) {
    const v = document.createElement('div');
    let theme = localStorage.getItem('planner.timerTheme') || 'aurore';
    v.className = 'tbig th-' + theme; v.style.zIndex = U.nextZ();
    v.innerHTML = `<div class="tbig-bg">${themeBg(theme)}</div><div class="tbig-fg"></div><div class="tbig-bar"><i></i></div>`;
    document.body.appendChild(v);
    const fg = v.querySelector('.tbig-fg');
    const setTheme = th => { theme = th; localStorage.setItem('planner.timerTheme', th); v.className = 'tbig th-' + th; v.querySelector('.tbig-bg').innerHTML = themeBg(th); };
    try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch (e) { /* */ }
    const draw = () => {
      const t = get(id); const r = remaining(t), fin = t.state === 'running' && r <= 0;
      if (t.state === 'idle') { close(); return; }
      fg.innerHTML = `<div class="tbig-d ${fin ? 'fin' : ''}" data-bigd>${fin ? '00:00' : fmt(r)}</div>
        <div class="tbig-ctl" ${v._ctl || fin ? '' : 'hidden'}>
          <button class="btn big ghost-w" data-bg="theme">🎨 ${THEMES.find(x => x[0] === theme)[1]}</button>
          ${t.state === 'running' && !fin ? '<button class="btn big" data-bg="pause">Pause</button>' : ''}${t.state === 'paused' ? '<button class="btn big" data-bg="resume">Reprendre</button>' : ''}${fin ? '<button class="btn big" data-bg="ok">OK</button>' : ''}
          <button class="btn big ghost-w" data-bg="close">Réduire</button></div>`;
      v._sig = t.state + fin;
    };
    const iv = setInterval(() => {
      const t = get(id), fin = t.state === 'running' && remaining(t) <= 0;
      if (v._sig !== t.state + fin) draw(); else { const d = v.querySelector('[data-bigd]'); if (d) d.textContent = fmt(remaining(t)); }
      const bar = v.querySelector('.tbig-bar i'); if (bar && t.durationMs) bar.style.width = Math.min(100, (1 - remaining(t) / t.durationMs) * 100) + '%';
    }, 250);
    const close = () => { clearInterval(iv); v.remove(); try { wake && wake.release(); } catch (e) { /* */ } wake = null; };
    let hideT = null;
    const showCtl = () => { v._ctl = true; const c = v.querySelector('.tbig-ctl'); if (c) c.hidden = false; clearTimeout(hideT); hideT = setTimeout(() => { v._ctl = false; const c2 = v.querySelector('.tbig-ctl'); const t = get(id); if (c2 && !(t.state === 'running' && remaining(t) <= 0)) c2.hidden = true; }, 4000); };
    v.addEventListener('click', e => {
      const b = e.target.closest('[data-bg]');
      if (!b) { showCtl(); return; }
      if (b.dataset.bg === 'theme') { const i = THEMES.findIndex(x => x[0] === theme); setTheme(THEMES[(i + 1) % THEMES.length][0]); draw(); showCtl(); return; }
      ({ close, pause: () => T.pause(id), resume: () => T.resume(id), ok: () => { T.cancel(id); close(); } })[b.dataset.bg]();
      if (b.dataset.bg === 'pause' || b.dataset.bg === 'resume') showCtl();
    });
    draw();
  }
  function bind(el) {
    el.addEventListener('change', e => { if (e.target.matches('[data-iostimer]')) { localStorage.setItem('planner.iosTimer', e.target.checked ? '1' : '0'); if (e.target.checked) U.toast('Pense à créer le raccourci « ' + SC_NAME + ' » (voir « Comment l’activer »).'); } });
    el.addEventListener('click', e => {
      const po = e.target.closest('[data-plopen]'); if (po) { const p = playlists().find(x => x.id === po.dataset.plopen); if (p) window.open(p.url, '_blank', 'noopener'); return; }
      const pe = e.target.closest('[data-pledit]'); if (pe) { plSheet(pe.dataset.pledit); return; }
      const fm = e.target.closest('[data-fm]');
      if (fm) { el.querySelector('[name=fm]').value = fm.dataset.fm; el.querySelector('[name=fs]').value = 0; return; }
      const b = e.target.closest('[data-ta]'); if (!b) return;
      if (b.dataset.ta === 'ioshelp') { iosHelp(); return; }
      if (b.dataset.ta === 'spotify') { window.open('https://open.spotify.com/', '_blank', 'noopener'); return; }
      if (b.dataset.ta === 'pladd') { plSheet(null); return; }
      const id = b.closest('[data-t]').dataset.t, t = get(id);
      switch (b.dataset.ta) {
        case 'start': {
          const ms = ((+el.querySelector('[name=fm]').value || 0) * 60 + (+el.querySelector('[name=fs]').value || 0)) * 1000;
          if (ms < 1000) { U.toast('Choisis une durée.'); return; }
          T.start('free', ms, { title: 'Minuteur libre' }); break;
        }
        case 'big': bigMode(id); break;
        case 'pause': T.pause(id); break;
        case 'resume': T.resume(id); break;
        case 'cancel': T.cancel(id); break;
        case 'open': { const inst = PL.findInstance(t.itemId, t.origDate); if (inst) P.itemForm.open(inst); break; }
        case 'check': {
          const inst = PL.findInstance(t.itemId, t.origDate);
          if (inst && !inst.done) { PL.toggleDone(inst); U.toast('Tâche cochée ✔︎'); } else if (inst) U.toast('Déjà cochée');
          break;
        }
      }
    });
  }

  /* ---------- Boucle : affichage + alerte dans l'app ---------- */
  let actx = null;
  function unlockAudio() {
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { /* */ }
  }
  function beep() {
    if (!actx) return;
    const t0 = actx.currentTime;
    [0, 0.25, 0.5, 1.0, 1.25, 1.5].forEach(dt => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.4, t0 + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.2);
      o.start(t0 + dt); o.stop(t0 + dt + 0.22);
    });
  }
  let lastState = '';
  setInterval(() => {
    ['free', 'task'].forEach(id => {
      const t = get(id);
      if (t.state === 'running' && t.endAt <= Date.now()) {
        const k = 'planner.alerted.' + id + '.' + t.endAt;
        if (!localStorage.getItem(k) && document.visibilityState === 'visible') {
          localStorage.setItem(k, '1');
          beep(); navigator.vibrate && navigator.vibrate([300, 150, 300]);
          U.toast(id === 'free' ? '⏱ Minuteur libre terminé' : `⏱ « ${t.title || 'Tâche'} » : temps écoulé`);

        }
      }
    });
    if (!P.app || P.app.tab !== 'timer' || !root) return;
    const sig = ['free', 'task'].map(id => { const t = get(id); return t.state + (t.state === 'running' && remaining(t) <= 0 ? 'F' : ''); }).join();
    if (sig !== lastState) { lastState = sig; render(); return; }
    ['free', 'task'].forEach(id => {
      const el = root.querySelector(`[data-disp="${id}"]`); if (!el) return;
      const t = get(id), r = remaining(t);
      el.textContent = fmt(r);
      const ring = el.parentElement; if (t.durationMs) ring.style.setProperty('--p', Math.min(1, 1 - r / t.durationMs) * 360 + 'deg');
    });
  }, 250);

  let bound = false;
  T.mount = el => { if (!bound) { bind(el); bound = true; } lastState = ''; render(el); };
  T.render = () => root && P.app.tab === 'timer' && render();
})();
