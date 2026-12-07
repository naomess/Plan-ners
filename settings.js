/* plann'er — Réglages : compte, notifications (état réel), catégories, calendriers Apple, calendrier juif */
(function () {
  const P = window.P = window.P || {};
  const C = window.PCore, S = P.store, U = P.ui, PL = P.planner, H = P.hebcal;
  const { esc } = U;

  const device = () => /iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? 'iPad' : /iPhone/.test(navigator.userAgent) ? 'iPhone' : 'Navigateur';
  const b64ToU8 = s => { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...b].map(c => c.charCodeAt(0))); };

  const PUSH = P.push = {
    async state() {
      const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
      const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
      let subscribed = false;
      if (supported) { try { const reg = await navigator.serviceWorker.ready; subscribed = !!(await reg.pushManager.getSubscription()); } catch (e) { /* */ } }
      return { supported, standalone, permission: 'Notification' in window ? Notification.permission : 'indisponible', subscribed };
    },
    async enable() {
      const st = await this.state();
      if (!st.supported) throw new Error(st.standalone ? 'Notifications non prises en charge sur cet appareil (iOS 16.4 minimum).' : 'Ajoute d’abord plann’er à l’écran d’accueil depuis Safari, puis ouvre-le depuis son icône.');
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') throw new Error('Autorisation refusée. Tu peux la réactiver dans Réglages iOS › Notifications › plann’er.');
      await this.subscribe();
    },
    async subscribe() {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const { key } = await S.api('/api/push/key');
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(key) });
      }
      await S.api('/api/push/subscribe', { body: { subscription: sub.toJSON(), device: device() } });
      return sub;
    },
    async refresh() { // au démarrage : réenregistre l'abonnement existant (renouvellement silencieux)
      try { if ('Notification' in window && Notification.permission === 'granted' && S.token && navigator.onLine) await this.subscribe(); } catch (e) { console.warn('push', e.message); }
    },
  };

  const DAYTXT = { 0: 'le jour même', 1: 'la veille', 2: '2 jours avant', 7: '1 semaine avant' };
  const KINDTXT = { allday: 'toujours journée entière', none: 'toujours sans heure', timed: 'toujours avec horaire' };
  function catSummary(c) {
    const parts = [];
    if (c.reminder && (c.reminder.time || c.reminder.offset != null)) parts.push('🔔 ' + U.remText(c.reminder));
    if (KINDTXT[c.kind]) parts.push(KINDTXT[c.kind]);
    if (c.checkMode === 'always') parts.push('toujours à cocher'); else if (c.checkMode === 'never') parts.push('jamais à cocher');
    if (c.checkable) parts.push('report à minuit');
    return parts.join(' · ') || 'aucun réglage particulier';
  }
  function catSheet(id) {
    const c = S.get('categories', id); if (!c) return;
    let color = c.color;
    const rem = c.reminder && (c.reminder.time || c.reminder.offset != null) ? c.reminder : null;
    const s = U.sheet(`<form>
      <div class="field"><label>Nom</label><div class="inline"><button type="button" class="swatch big" data-cp style="background:${color}" aria-label="Couleur"></button><input name="n" value="${esc(c.name)}" maxlength="30" required style="flex:1"></div></div>
      <label class="frow"><span><b>Rappel automatique</b><br><small class="muted">pour toutes les tâches de cette catégorie</small></span><input type="checkbox" class="switch" name="ron" ${rem ? 'checked' : ''}></label>
      <div class="rem-box" ${rem ? '' : 'hidden'}>${U.remEditor(rem)}<p class="muted small">Dans chaque tâche, tu peux désactiver ce rappel ou en ajouter un autre.</p></div>
      <div class="field"><label>Format des tâches</label><select name="k">
        ${[['', 'Au choix à chaque fois'], ['allday', 'Toujours journée entière'], ['none', 'Toujours sans heure'], ['timed', 'Toujours avec horaire']].map(([v, l]) => `<option value="${v}" ${(c.kind || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Tâches à cocher</label><select name="cm">
        ${[['auto', 'Seulement si horaire ou durée (par défaut)'], ['always', 'Toujours à cocher'], ['never', 'Jamais à cocher']].map(([v, l]) => `<option value="${v}" ${(c.checkMode || 'auto') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <label class="frow"><span>Proposer le report à minuit si non cochée</span><input type="checkbox" class="switch" name="ck" ${c.checkable ? 'checked' : ''}></label>
      <button class="btn primary block">Enregistrer</button>
      <button type="button" class="btn danger-soft block" data-cdel2>Supprimer la catégorie</button></form>`, { title: c.name, cls: 'small form' });
    const f = s.el.querySelector('form');
    U.remBind(f);
    f.ron.addEventListener('change', () => { f.querySelector('.rem-box').hidden = !f.ron.checked; });
    f.addEventListener('click', async e => {
      if (e.target.closest('[data-cp]')) { const col = await U.pickColor(color, 'Couleur de « ' + c.name + ' »'); if (col) { color = col; f.querySelector('[data-cp]').style.background = col; } }
      if (e.target.closest('[data-cdel2]')) {
        const n = S.list('items').filter(i => i.categoryId === id).length;
        if (await U.confirmBox('Supprimer la catégorie ?', n ? `${n} élément(s) l’utilisent : ils resteront dans le planning, en gris.` : '', 'Supprimer')) { S.remove('categories', id); S.emit('categories'); s.close(); }
      }
    });
    f.addEventListener('submit', e => {
      e.preventDefault();
      S.patch('categories', id, { name: f.n.value.trim() || c.name, color, checkable: f.ck.checked, checkMode: f.cm.value, kind: f.k.value || null,
        reminder: f.ron.checked ? U.remRead(f) : null });
      S.emit('categories'); U.toast('Catégorie enregistrée ✔︎'); s.close();
    });
  }
  async function openLocal() {
    const s = U.sheet('', { title: 'Réglages', full: true });
    const draw = () => {
      const cats = U.categories();
      const last = +localStorage.getItem('planner.lastBackup') || 0;
      const perm = 'Notification' in window ? Notification.permission : 'indisponible';
      const st = S.status;
      s.el.innerHTML = `
      ${P.CLOUD ? `<section class="set card"><h4>Compte et synchronisation</h4>
        <p><b>${esc(S.email || (P.cloud.user && P.cloud.user.email) || '')}</b></p>
        <p class="small">${st.error ? `<span class="state ko">${esc(st.error)}</span>` : st.syncing ? 'Synchronisation en cours…' : navigator.onLine ? `<span class="state ok">Synchronisé</span>${st.lastSync ? ' · ' + new Date(st.lastSync).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''}` : 'Hors ligne : les modifications partiront au retour du réseau'} · ${S.pendingCount()} en attente</p>
        <p class="muted small">Le même planning sur l’iPhone et l’iPad, mis à jour tout seul. Connecte-toi avec le même e-mail et le même mot de passe sur chaque appareil.</p>
        <button class="btn danger-soft block" data-x="logout">Se déconnecter</button></section>` : ''}
      <section class="set card"><h4>Sauvegarde</h4>
        <p class="small">${P.CLOUD ? 'Ton planning est copié en ligne automatiquement. Tu peux aussi garder un fichier de sauvegarde, par sécurité.' : 'Le planning est enregistré <b>uniquement sur cet appareil</b>. Fais une sauvegarde régulièrement (par exemple chaque dimanche) et garde le fichier dans l’app Fichiers ou envoie-le-toi par e-mail.'}</p>
        <p class="small">Dernière sauvegarde : ${last ? new Date(last).toLocaleDateString('fr-FR', { dateStyle: 'long' }) : '<span class="state ko">jamais</span>'}</p>
        <button class="btn primary block" data-x="export">Sauvegarder</button>
        <label class="btn soft block" style="cursor:pointer">Restaurer ou fusionner une sauvegarde<input type="file" accept=".json,application/json" data-import hidden></label>
        ${P.CLOUD ? '' : '<p class="muted small">Pour retrouver le planning de l’iPhone sur l’iPad : sauvegarde sur l’iPhone, envoie le fichier sur l’iPad (AirDrop, e-mail…), puis « Restaurer » › « Fusionner » sur l’iPad. Les deux plannings sont réunis, sans doublon.</p>'}
      </section>

      <section class="set card"><h4>Rappels et alertes</h4>
        <p class="small">Dans cette version gratuite, les rappels, la fin du minuteur et le report des tâches non cochées s’affichent <b>quand l’app est ouverte</b> (son + message + clochette). Un rappel manqué pendant que l’app était fermée apparaît à la prochaine ouverture (jusqu’à 6 h après).</p>
        <ul class="states"><li>Bannières iPhone/iPad quand l’app est ouverte <span class="state ${perm === 'granted' ? 'ok' : 'ko'}">${perm === 'granted' ? 'autorisées' : perm === 'denied' ? 'refusées' : 'non demandées'}</span></li></ul>
        ${perm === 'default' ? '<button class="btn soft block" data-x="perm">Autoriser les bannières</button>' : ''}
      </section>

      <section class="set card"><h4>Catégories</h4>
        <div class="cats">${cats.map(c => `<button class="catline" data-catopen="${c.id}"><i class="swatch" style="background:${c.color}"></i>
          <span><b>${esc(c.name)}</b><small>${catSummary(c)}</small></span><em>›</em></button>`).join('')}</div>
        <p class="muted small">Touche une catégorie pour changer son nom, sa couleur, son rappel automatique ou son format.</p>
        <button class="btn soft block" data-x="addcat">+ Nouvelle catégorie</button>
      </section>

      <section class="set card"><h4>Vacances de l’établissement</h4>
        <p class="muted small">Ajoute chaque période en journée entière dans la catégorie Vacances, avec une date de début et une date de fin.</p>
        <button class="btn soft block" data-x="vac">+ Ajouter une période de vacances</button>
      </section>

      <section class="set card"><h4>Calendrier juif — Paris</h4>
        <p class="small">${esc(H.convention)}</p>
        <p class="muted small">Années en mémoire : ${Object.keys(H.years).sort().join(', ') || 'aucune'}. Source : hebcal.com.</p>
        <button class="btn soft block" data-x="hebcal">Recharger l’année en cours</button>
      </section>
      <p class="muted small center">plann’er · version 1.13.1</p>`;
    };
    draw();
    const off = S.on(w => { if (w === 'categories' || w === 'status') draw(); });
    const c0 = s.close; s.close = () => { off(); c0(); };
    s.el.addEventListener('click', async e => {
      const x = e.target.closest('[data-x]');
      if (x) {
        try {
          switch (x.dataset.x) {
            case 'logout': if (await U.confirmBox('Se déconnecter ?', S.pendingCount() ? 'Des modifications ne sont pas encore envoyées : elles seront perdues sur cet appareil.' : 'Ton planning reste en ligne : il reviendra quand tu te reconnecteras.', 'Se déconnecter')) P.app.logout(); return;
            case 'export': if (await P.local.exportBackup()) U.toast('Sauvegarde créée ✔︎'); break;
            case 'perm': await Notification.requestPermission(); break;
            case 'addcat': { const nc = S.put('categories', { id: C.uid(), name: 'Nouvelle catégorie', color: '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'), checkable: false, order: 50 + U.categories().length }); S.emit('categories'); catSheet(nc.id); break; }
            case 'vac': U.closeAll(); P.itemForm.open(null, { categoryId: 'cat-vacances', kind: 'allday', date: C.parisToday() }); return;
            case 'hebcal': await H.ensure(+C.parisToday().slice(0, 4), true); U.toast('Calendrier juif rechargé'); break;
          }
        } catch (err) { U.toast(err.message); }
        draw(); return;
      }
      const co = e.target.closest('[data-catopen]'); if (co) { catSheet(co.dataset.catopen); return; }
      const row = e.target.closest('[data-c]');
      if (row && e.target.closest('[data-cpick]')) {
        const cur = S.get('categories', row.dataset.c);
        const col = await U.pickColor(cur.color, 'Couleur de « ' + cur.name + ' »');
        if (col) { S.patch('categories', row.dataset.c, { color: col }); S.emit('categories'); }
        return;
      }
      if (row && e.target.closest('[data-cdel]')) {
        const n = S.list('items').filter(i => i.categoryId === row.dataset.c).length;
        if (await U.confirmBox('Supprimer la catégorie ?', n ? `${n} élément(s) l’utilisent : ils resteront dans le planning, en gris.` : '', 'Supprimer')) { S.remove('categories', row.dataset.c); S.emit('categories'); }
      }
    });
    s.el.addEventListener('change', async e => {
      if (e.target.matches('[data-import]')) {
        const f = e.target.files[0]; e.target.value = '';
        if (!f) return;
        const mode = await U.choice('Restaurer la sauvegarde', [
          { label: 'Fusionner avec ce planning (recommandé)', value: 'merge', primary: true },
          { label: 'Remplacer tout ce planning', value: 'replace', danger: true },
          { label: 'Annuler', value: null }], { text: 'Fusionner réunit les deux plannings sans doublon. Remplacer efface ce qui est sur cet appareil.' });
        if (!mode) return;
        try { await P.local.importBackup(f, mode); U.toast('Sauvegarde importée ✔︎'); draw(); } catch (err) { U.toast(err.message); }
        return;
      }
      const row = e.target.closest('[data-c]');
      if (row) {
        const id = row.dataset.c;
        if (e.target.matches('[data-cc]')) S.patch('categories', id, { color: e.target.value });
        if (e.target.matches('[data-cn]') && e.target.value.trim()) S.patch('categories', id, { name: e.target.value.trim() });
        if (e.target.matches('[data-ck]')) S.patch('categories', id, { checkable: e.target.checked });
      }
    });
  }

  async function open() { if (P.LOCAL) return openLocal();
    const s = U.sheet('<p class="muted">Chargement…</p>', { title: 'Réglages', full: true });
    const draw = async () => {
      const ps = await PUSH.state();
      let devices = null; try { if (navigator.onLine) devices = (await S.api('/api/push/status')).devices; } catch (e) { /* */ }
      const cats = U.categories();
      const cals = S.list('calendars');
      const st = S.status;
      const yesno = (b, y, n) => `<span class="state ${b ? 'ok' : 'ko'}">${b ? y : n}</span>`;
      s.el.innerHTML = `
      <section class="set card"><h4>Compte</h4>
        <p><b>${esc(S.email || '')}</b></p>
        <p class="small">Synchronisation : ${st.syncing ? 'en cours…' : st.lastSync ? 'dernière le ' + new Date(st.lastSync).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' }) : 'jamais'}
          · ${navigator.onLine ? 'en ligne' : 'hors ligne'} · ${S.pendingCount()} modification(s) en attente${st.error ? ` · <span class="state ko">${esc(st.error)}</span>` : ''}</p>
        <div class="grid2"><button class="btn soft" data-x="sync">Synchroniser</button><button class="btn danger-soft" data-x="logout">Se déconnecter</button></div>
      </section>

      <section class="set card"><h4>Notifications</h4>
        <ul class="states">
          <li>Ouvert depuis l’écran d’accueil ${yesno(ps.standalone, 'oui', 'non')}</li>
          <li>Notifications Web Push prises en charge ${yesno(ps.supported, 'oui', 'non')}</li>
          <li>Autorisation ${yesno(ps.permission === 'granted', 'accordée', ps.permission === 'denied' ? 'refusée' : ps.permission === 'default' ? 'pas encore demandée' : ps.permission)}</li>
          <li>Cet appareil est abonné ${yesno(ps.subscribed, 'oui', 'non')}</li>
          <li>Appareils abonnés ${devices ? `<span class="state ${devices.length ? 'ok' : 'ko'}">${devices.length ? devices.map(d => esc(d.device || '?')).join(', ') : 'aucun'}</span>` : '<span class="state">hors ligne</span>'}</li>
        </ul>
        <div class="grid2"><button class="btn primary" data-x="push">${ps.subscribed ? 'Réactiver' : 'Activer'}</button><button class="btn soft" data-x="test" ${ps.subscribed ? '' : 'disabled'}>Envoyer un test</button></div>
        <p class="muted small">Active-les sur l’iPhone <b>et</b> sur l’iPad : chaque rappel est alors envoyé aux deux, et n’apparaît qu’une fois dans la clochette.</p>
      </section>

      <section class="set card"><h4>Catégories</h4>
        <div class="cats">${cats.map(c => `<div class="catrow" data-c="${c.id}">
          <button class="swatch" data-cpick style="background:${c.color}" aria-label="Changer la couleur"></button><input value="${esc(c.name)}" data-cn maxlength="30" aria-label="Nom">
          <label class="mini-sw"><input type="checkbox" class="switch sm" data-ck ${c.checkable ? 'checked' : ''}><span>report</span></label>
          <button class="icon-btn" data-cdel aria-label="Supprimer">🗑</button></div>`).join('')}</div>
        <p class="muted small">Toutes les tâches se cochent. « report » : si une tâche de cette catégorie n’est pas cochée le soir, plann’er propose de la reporter au lendemain. Touche la pastille de couleur pour la changer.</p>
        <button class="btn soft block" data-x="addcat">+ Nouvelle catégorie</button>
      </section>

      <section class="set card"><h4>Vacances de l’établissement</h4>
        <p class="muted small">Ajoute chaque période en journée entière dans la catégorie Vacances, avec une date de début et une date de fin.</p>
        <button class="btn soft block" data-x="vac">+ Ajouter une période de vacances</button>
      </section>

      <section class="set card"><h4>Calendriers Apple</h4>
        <p class="muted small">Une app web ne peut pas lire directement le Calendrier de l’iPhone. Pour afficher un calendrier iCloud : app Calendrier › ⓘ à côté du calendrier › active « Calendrier public » › « Partager le lien », puis colle-le ici. Les événements s’affichent en lecture seule, sans doublon. La saisie manuelle reste toujours disponible.</p>
        <div class="list">${cals.map(c => { const e = PL.ext[c.id]; return `<div class="calrow" data-cal="${c.id}"><input type="color" value="${c.color}" data-calc><div><b>${esc(c.name)}</b><small>${e ? `${e.events.length} événements · ${new Date(e.fetchedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}` : 'pas encore chargé'}</small></div><button class="icon-btn" data-calr aria-label="Actualiser">↻</button><button class="icon-btn" data-cald aria-label="Retirer">🗑</button></div>`; }).join('') || '<p class="muted small">Aucun calendrier connecté.</p>'}</div>
        <form class="addcal"><input name="u" placeholder="webcal://p…-caldav.icloud.com/published/…" autocapitalize="off" inputmode="url"><input name="n" placeholder="Nom (ex. Famille)" maxlength="30"><button class="btn soft block">Connecter</button></form>
      </section>

      <section class="set card"><h4>Calendrier juif — Paris</h4>
        <p class="small">${esc(H.convention)}</p>
        <p class="muted small">Années en cache : ${Object.keys(H.years).sort().join(', ') || 'aucune'}. Données : hebcal.com (vérifiable sur la page des horaires de Paris).</p>
        <button class="btn soft block" data-x="hebcal">Recharger l’année en cours</button>
      </section>
      <p class="muted small center">plann’er · version 1.0</p>`;
    };
    await draw();
    const off = S.on(w => { if (w === 'status' || w === 'categories' || w === 'calendars' || w === 'ext') draw(); });
    const c0 = s.close; s.close = () => { off(); c0(); };

    s.el.addEventListener('click', async e => {
      const x = e.target.closest('[data-x]');
      if (x) {
        try {
          switch (x.dataset.x) {
            case 'sync': await S.sync(); U.toast(S.status.error ? S.status.error : 'Synchronisé ✔︎'); break;
            case 'logout':
              if (await U.confirmBox('Se déconnecter ?', S.pendingCount() ? 'Des modifications ne sont pas encore synchronisées : elles seront perdues sur cet appareil.' : 'Tes données restent sur ton compte.', 'Se déconnecter')) P.app.logout();
              return;
            case 'push': x.disabled = true; await PUSH.enable(); U.toast('Notifications activées ✔︎'); break;
            case 'test': { const r = await S.api('/api/push/test', { body: {} }); U.toast(r.delivered ? `Test envoyé à ${r.delivered} appareil(s)` : 'Aucun appareil n’a reçu le test'); setTimeout(() => P.notifs.refresh(), 1500); break; }
            case 'addcat': S.put('categories', { id: C.uid(), name: 'Nouvelle catégorie', color: '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'), checkable: false, order: 50 + U.categories().length }); S.emit('categories'); break;
            case 'vac': U.closeAll(); P.itemForm.open(null, { categoryId: 'cat-vacances', kind: 'allday', date: C.parisToday() }); return;
            case 'hebcal': await H.ensure(+C.parisToday().slice(0, 4), true); U.toast('Calendrier juif rechargé'); break;
          }
        } catch (err) { U.toast(err.message); }
        draw(); return;
      }
      const row = e.target.closest('[data-c]');
      if (row && e.target.closest('[data-cpick]')) {
        const cur = S.get('categories', row.dataset.c);
        const col = await U.pickColor(cur.color, 'Couleur de « ' + cur.name + ' »');
        if (col) { S.patch('categories', row.dataset.c, { color: col }); S.emit('categories'); }
        return;
      }
      if (row && e.target.closest('[data-cdel]')) {
        const n = S.list('items').filter(i => i.categoryId === row.dataset.c).length;
        if (await U.confirmBox('Supprimer la catégorie ?', n ? `${n} élément(s) l’utilisent : ils resteront dans le planning, en gris.` : '', 'Supprimer')) { S.remove('categories', row.dataset.c); S.emit('categories'); }
        return;
      }
      const cal = e.target.closest('[data-cal]');
      if (cal && e.target.closest('[data-calr]')) { try { await PL.refreshCalendar(S.get('calendars', cal.dataset.cal), true); U.toast('Calendrier actualisé'); } catch (err) { U.toast(err.message); } return; }
      if (cal && e.target.closest('[data-cald]')) { if (await U.confirmBox('Retirer ce calendrier ?', 'Ses événements ne s’afficheront plus dans plann’er.', 'Retirer')) { S.remove('calendars', cal.dataset.cal); delete PL.ext[cal.dataset.cal]; PL.saveExt(); S.emit('calendars'); } }
    });
    s.el.addEventListener('change', e => {
      const row = e.target.closest('[data-c]');
      if (row) {
        const id = row.dataset.c;
        if (e.target.matches('[data-cc]')) S.patch('categories', id, { color: e.target.value });
        if (e.target.matches('[data-cn]') && e.target.value.trim()) S.patch('categories', id, { name: e.target.value.trim() });
        if (e.target.matches('[data-ck]')) S.patch('categories', id, { checkable: e.target.checked });
      }
      const cal = e.target.closest('[data-cal]');
      if (cal && e.target.matches('[data-calc]')) S.patch('calendars', cal.dataset.cal, { color: e.target.value });
    });
    s.el.addEventListener('submit', async e => {
      if (!e.target.classList.contains('addcal')) return;
      e.preventDefault();
      const url = e.target.u.value.trim(); if (!url) return;
      const id = C.uid();
      try {
        const cal = { id, url, name: e.target.n.value.trim() || 'Calendrier Apple', color: '#5b8def' };
        const res = await PL.refreshCalendar(cal, true);
        if (!e.target.n.value.trim() && res.name) cal.name = res.name;
        S.put('calendars', cal); U.toast(`${res.events.length} événements importés`);
      } catch (err) { delete PL.ext[id]; U.toast(err.message); }
      draw();
    });
  }
  P.settings = { open };
})();
