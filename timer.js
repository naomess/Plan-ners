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

  const T = P.timer = {
    start(id, durationMs, extra = {}) {
      unlockAudio();
      S.put('timers', Object.assign({ id, state: 'running', durationMs, endAt: Date.now() + durationMs, remainingMs: null, alerted: false }, extra));
      S.sync();
    },
    pause(id) { const t = get(id); if (t.state !== 'running') return; S.patch('timers', id, { state: 'paused', remainingMs: remaining(t), endAt: null }); S.sync(); },
    resume(id) { const t = get(id); if (t.state !== 'paused') return; unlockAudio(); S.patch('timers', id, { state: 'running', endAt: Date.now() + t.remainingMs, remainingMs: null }); S.sync(); },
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
    if (!free && t.state === 'idle') return `<div class="tcard task empty"><h3>Minuteur de tâche</h3><p class="muted">Ouvre la fiche d’une tâche dans Accueil et touche « ⏱ Minuteur ». Il reprend la durée prévue au planning.</p></div>`;
    const pct = t.durationMs ? (1 - r / t.durationMs) : 0;
    const item = t.itemId && S.get('items', t.itemId);
    return `<div class="tcard ${free ? 'free' : 'task'} ${finished ? 'finished' : ''}" data-t="${id}">
      <h3>${free ? 'Minuteur libre' : 'Minuteur de tâche'}</h3>
      ${!free ? `<p class="ttask">${esc(t.title || '')}</p>` : ''}
      <div class="ring" style="--p:${Math.min(1, pct) * 360}deg"><div class="tdisp" data-disp="${id}">${finished ? '00:00' : fmt(r)}</div></div>
      ${finished ? '<p class="tdone">Temps écoulé !</p>' : ''}
      ${free && t.state === 'idle' ? `<div class="dur-picker"><input type="number" name="fm" min="0" max="600" value="${Math.floor(t.durationMs / 60000)}" inputmode="numeric"> min <input type="number" name="fs" min="0" max="59" value="${Math.round(t.durationMs / 1000) % 60}" inputmode="numeric"> s</div>
        <div class="presets">${[1, 5, 10, 15, 20, 25, 45, 60].map(m => `<button class="pill" data-fm="${m}">${m} min</button>`).join('')}</div>` : ''}
      <div class="tbtns">
        ${t.state === 'idle' ? '<button class="btn primary big" data-ta="start">Démarrer</button>' : ''}
        ${t.state === 'running' && !finished ? '<button class="btn primary big" data-ta="pause">Pause</button>' : ''}
        ${t.state === 'paused' ? '<button class="btn primary big" data-ta="resume">Reprendre</button>' : ''}
        ${t.state !== 'idle' ? `<button class="btn soft big" data-ta="cancel">${finished ? 'OK' : 'Annuler'}</button>` : ''}
      </div>
      ${!free && item ? `<div class="tbtns small"><button class="btn soft" data-ta="open">Ouvrir la tâche</button>${PL.isCheckable(item.categoryId) ? '<button class="btn soft" data-ta="check">✔︎ Cocher la tâche</button>' : ''}</div>` : ''}
    </div>`;
  }
  function render(el) {
    root = el || root;
    root.innerHTML = `<header class="topbar plain"><div class="brand">Chronomètre</div></header>
      <div class="timers">${card('free')}${card('task')}</div>
      <p class="muted small center">${P.LOCAL ? 'Les deux minuteurs peuvent tourner en même temps. Garde l’app ouverte pour entendre l’alerte de fin.' : 'Les deux minuteurs peuvent tourner en même temps. L’alerte de fin arrive aussi écran verrouillé si les notifications sont activées (Réglages ⚙︎).'}</p>`;
  }
  function bind(el) {
    el.addEventListener('click', e => {
      const fm = e.target.closest('[data-fm]');
      if (fm) { el.querySelector('[name=fm]').value = fm.dataset.fm; el.querySelector('[name=fs]').value = 0; return; }
      const b = e.target.closest('[data-ta]'); if (!b) return;
      const id = b.closest('[data-t]').dataset.t, t = get(id);
      switch (b.dataset.ta) {
        case 'start': {
          const ms = ((+el.querySelector('[name=fm]').value || 0) * 60 + (+el.querySelector('[name=fs]').value || 0)) * 1000;
          if (ms < 1000) { U.toast('Choisis une durée.'); return; }
          T.start('free', ms, { title: 'Minuteur libre' }); break;
        }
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
          if (P.LOCAL && P.local) P.local.alert({ title: '⏱ Minuteur terminé', body: id === 'free' ? 'Minuteur libre' : `« ${t.title || 'Tâche'} » — temps écoulé`, url: '?tab=timer' }, true);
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
