/* plann'er — démarrage, connexion, onglets, liens profonds (notifications) */
(function () {
  const P = window.P = window.P || {};
  const C = window.PCore, S = P.store, U = P.ui, PL = P.planner;
  const { esc } = U;
  const TABS = [
    ['home', 'Accueil', '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="4"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M8 14h3"/></svg>'],
    ['revisions', 'Révisions', '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/></svg>'],
    ['business', 'Business', '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/></svg>'],
    ['timer', 'Chronomètre', '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg>'],
    ['shortcuts', 'Raccourcis', '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>'],
  ];
  const MOUNT = { home: () => P.home, revisions: () => P.revisions, business: () => P.business, timer: () => P.timer, shortcuts: () => P.shortcuts };

  const A = P.app = {
    tab: 'home',
    go(tab) {
      this.tab = tab;
      document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
      document.querySelectorAll('.screen').forEach(s => { s.hidden = s.dataset.screen !== tab; });
      MOUNT[tab]().mount(document.querySelector(`[data-screen="${tab}"]`));
    },
    rerender(what) {
      if (this.tab === 'home') {
        if (what === 'status') return;
        P.home.render();
      } else if (this.tab === 'revisions' && what !== 'status') P.revisions.render();
      else if (this.tab === 'business' && what !== 'status') P.business.render();
      else if (this.tab === 'timer' && (what === 'timers' || what === 'remote' || what === 'items')) P.timer.render();
      else if (this.tab === 'shortcuts' && (what === 'shortcuts' || what === 'remote')) P.shortcuts.render();
    },
    handleUrl(url) {
      if (!url) return;
      const u = new URL(url, location.href), q = u.searchParams;
      U.closeAll();
      if (q.get('tab')) this.go(q.get('tab'));
      if (q.get('report')) { this.go('home'); P.home.openReport(q.get('report')); }
      if (q.get('item')) {
        this.go('home');
        const inst = PL.findInstance(q.get('item'), q.get('date'));
        if (inst) {
          if (inst.date) { P.home.st.date = inst.date; P.home.st.view = 'day'; P.home.render(); }
          P.itemForm.open(inst);
        } else U.toast('Cet élément n’existe plus.');
      }
      if (q.get('unscheduled')) { this.go('home'); P.home.openUnscheduled(); }
    },
    async logout() {
      if (P.CLOUD && P.cloud) {
        await P.cloud.signOut();
        await P.cloud.wipeLocal();
        Object.keys(localStorage).filter(k => k.startsWith('planner.')).forEach(k => localStorage.removeItem(k));
        location.reload(); return;
      }
      S.api('/api/auth/logout', { body: {} }).catch(() => {});
      Object.keys(localStorage).filter(k => k.startsWith('planner.')).forEach(k => localStorage.removeItem(k));
      location.href = '/';
    },
  };

  function shell() {
    document.body.innerHTML = `<div id="app">
      ${TABS.map(([id]) => `<main class="screen" data-screen="${id}" hidden></main>`).join('')}
      <nav class="tabbar">${TABS.map(([id, label, ico]) => `<button data-tab="${id}">${ico}<span>${label}</span></button>`).join('')}</nav>
      <div class="offline-pill" hidden>Hors ligne — tes modifications sont gardées</div></div>`;
    document.querySelector('.tabbar').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { U.closeAll(); A.go(b.dataset.tab); } });
    const pill = document.querySelector('.offline-pill');
    const upd = () => { pill.hidden = navigator.onLine; };
    window.addEventListener('online', upd); window.addEventListener('offline', upd); upd();
  }

  function login() {
    document.body.innerHTML = `<div class="login">
      <div class="logo"><img src="/icons/icon-192.png" alt="" width="84" height="84"></div>
      <h1>plann<span>’</span>er</h1>
      <p class="muted">Ton planning, tes priorités.</p>
      <form id="lf1"><input type="email" name="email" placeholder="Adresse e-mail" required autocomplete="email" inputmode="email" autocapitalize="off" value="${esc(localStorage.getItem('planner.lastEmail') || '')}"><button class="btn primary block">Recevoir un code</button></form>
      <form id="lf2" hidden><p class="small">Code envoyé à <b class="em"></b>. Regarde aussi les spams.</p><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="Code à 6 chiffres" required pattern="\\d{6}"><button class="btn primary block">Se connecter</button><button type="button" class="btn ghost block" data-back>Changer d’adresse</button></form>
      <p class="err" hidden></p></div>`;
    const f1 = document.getElementById('lf1'), f2 = document.getElementById('lf2'), err = document.querySelector('.login .err');
    let email = '';
    const showErr = m => { err.hidden = !m; err.textContent = m || ''; };
    f1.addEventListener('submit', async e => {
      e.preventDefault(); showErr('');
      email = f1.email.value.trim().toLowerCase();
      const b = f1.querySelector('button'); b.disabled = true; b.textContent = 'Envoi…';
      try { await S.api('/api/auth/request', { body: { email } }); localStorage.setItem('planner.lastEmail', email); f1.hidden = true; f2.hidden = false; f2.querySelector('.em').textContent = email; f2.code.focus(); }
      catch (x) { showErr(navigator.onLine ? x.message : 'Connexion internet nécessaire pour la première connexion.'); }
      b.disabled = false; b.textContent = 'Recevoir un code';
    });
    f2.querySelector('[data-back]').onclick = () => { f2.hidden = true; f1.hidden = false; };
    f2.addEventListener('submit', async e => {
      e.preventDefault(); showErr('');
      try {
        const dev = /iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? 'iPad' : /iPhone/.test(navigator.userAgent) ? 'iPhone' : 'Navigateur';
        const r = await S.api('/api/auth/verify', { body: { email, code: f2.code.value.trim(), device: dev } });
        localStorage.setItem('planner.token', r.token); localStorage.setItem('planner.email', r.email);
        S.token = r.token; S.email = r.email;
        await S.sync();
        start();
      } catch (x) { showErr(x.message); }
    });
  }

  function cloudLogin() {
    document.body.innerHTML = `<div class="login">
      <div class="logo"><img src="icon-192.png" alt="" width="84" height="84"></div>
      <h1>plann<span>’</span>er</h1>
      <p class="muted">Connecte-toi pour retrouver ton planning sur l’iPhone et l’iPad.</p>
      <form id="cf"><input type="email" name="email" placeholder="Adresse e-mail" required autocomplete="email" inputmode="email" autocapitalize="off">
        <input type="password" name="pw" placeholder="Mot de passe (6 caractères min.)" required minlength="6" autocomplete="current-password">
        <button class="btn primary block" data-m="in">Se connecter</button>
        <button type="button" class="btn soft block" data-m="up">Créer mon compte (première fois)</button>
        <button type="button" class="btn ghost block" data-m="reset">Mot de passe oublié</button></form>
      <p class="err" hidden></p><p class="ok-msg muted small" hidden></p></div>`;
    const f = document.getElementById('cf'), err = document.querySelector('.login .err'), ok = document.querySelector('.login .ok-msg');
    const MSG = { 'auth/invalid-credential': 'E-mail ou mot de passe incorrect.', 'auth/wrong-password': 'Mot de passe incorrect.', 'auth/user-not-found': 'Aucun compte avec cette adresse : touche « Créer mon compte ».',
      'auth/email-already-in-use': 'Un compte existe déjà avec cette adresse : touche « Se connecter ».', 'auth/weak-password': 'Mot de passe trop court (6 caractères minimum).', 'auth/invalid-email': 'Adresse e-mail invalide.',
      'auth/network-request-failed': 'Pas de connexion internet.', 'auth/too-many-requests': 'Trop d’essais, réessaie dans quelques minutes.', 'auth/operation-not-allowed': 'La connexion par e-mail n’est pas activée dans Firebase.' };
    const show = (e, m) => { err.hidden = !e; err.textContent = e ? (MSG[e.code] || e.message) : ''; ok.hidden = !m; ok.textContent = m || ''; };
    const go = async mode => {
      const email = f.email.value.trim(), pw = f.pw.value;
      show(null);
      try {
        if (mode === 'reset') { if (!email) { show({ message: 'Tape ton adresse e-mail.' }); return; } await P.cloud.reset(email); show(null, 'E-mail de réinitialisation envoyé (regarde aussi les spams).'); return; }
        if (!f.reportValidity()) return;
        if (!(await P.cloud.allowed(email))) { show({ message: 'Cette adresse n’est pas autorisée sur ce plann’er.' }); return; }
        const u = mode === 'up' ? await P.cloud.signUp(email, pw) : await P.cloud.signIn(email, pw);
        await P.cloud.prepare(u);
        localStorage.setItem('planner.email', email); S.email = email;
        start(); P.cloud.start();
      } catch (e) { show(e); }
    };
    f.addEventListener('submit', e => { e.preventDefault(); go('in'); });
    f.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b && b.type === 'button') go(b.dataset.m); });
  }

  function start() {
    if (!P.CLOUD) S.ensureDefaults();
    shell();
    const q = new URLSearchParams(location.search);
    A.go(q.get('tab') && MOUNT[q.get('tab')] ? q.get('tab') : 'home');
    if ([...q.keys()].length) { A.handleUrl(location.href); history.replaceState(null, '', location.pathname); }
    let raf = null;
    S.on(what => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => A.rerender(what)); });
    S.on(what => { if (what === 'auth') { U.toast('Session expirée — reconnecte-toi.'); setTimeout(() => A.logout(), 1500); } });
    if (!P.LOCAL) { S.sync(); P.notifs.refresh(); P.push.refresh(); PL.refreshAllCalendars(); }
    else P.local && P.local.start();
    const y = +C.parisToday().slice(0, 4); P.hebcal.ensure(y); P.hebcal.ensure(y + 1);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { P.notifs.refresh(); if (A.tab === 'home') P.home.render(); } });
    setInterval(() => P.notifs.refresh(), 60000);
  }

  /* ---------- Service worker : hors ligne + notifications ---------- */
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
    navigator.serviceWorker.addEventListener('message', e => {
      if (e.data && e.data.type === 'navigate') A.handleUrl(e.data.url);
      if (e.data && e.data.type === 'push') P.notifs.refresh();
    });
  }

  S.load();
  if (P.CLOUD && P.cloud) {
    P.cloud.ready().then(async u => {
      if (u && !(await P.cloud.allowed(u.email))) { await P.cloud.signOut(); await P.cloud.wipeLocal(); u = null; }
      if (u) { await P.cloud.prepare(u); start(); P.cloud.start(); } else cloudLogin();
    });
  } else if (P.LOCAL || S.token) start(); else login();
})();
