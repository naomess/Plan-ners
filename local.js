/* plann'er (version gratuite) — rappels, report du soir et alertes, quand l'app est ouverte */
(function () {
  const P = window.P, C = window.PCore, S = P.store, U = P.ui;
  const SENT = 'planner.sent';
  const sent = () => { try { return JSON.parse(localStorage.getItem(SENT) || '{}'); } catch (e) { return {}; } };
  const mark = k => { const s = sent(); s[k] = Date.now(); for (const [x, t] of Object.entries(s)) if (t < Date.now() - 20 * 864e5) delete s[x]; localStorage.setItem(SENT, JSON.stringify(s)); };

  let actx = null;
  const unlock = () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { /* */ } };
  document.addEventListener('pointerdown', unlock, { passive: true });
  function ding() {
    if (!actx) return;
    const t0 = actx.currentTime;
    [0, 0.18].forEach((dt, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = i ? 1046 : 784; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.35, t0 + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.3);
      o.start(t0 + dt); o.stop(t0 + dt + 0.32);
    });
  }

  const L = P.local = {
    // ajoute à la clochette + message à l'écran (+ bannière système si autorisée)
    async alert(n, silent, key) {
      const rec = P.notifs.add(n, key);
      if (key && !rec) return; // déjà envoyée ailleurs
      n = rec || n;
      U.toast(`${n.title} — ${n.body || ''}`);
      if (!silent) { ding(); navigator.vibrate && navigator.vibrate([200, 100, 200]); }
      try {
        if ('Notification' in window && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.ready;
          await reg.showNotification(n.title, { body: n.body || '', data: { url: n.url || './' }, icon: 'icon-192.png', tag: n.id });
        }
      } catch (e) { /* */ }
    },
    check() {
      const now = Date.now(), done = sent();
      if (!L.ready) return; // on attend d'avoir reçu la liste commune des notifications
      // à minuit, les notifications de la veille disparaissent
      P.notifs.purgeOld();
      const today = C.parisToday(now), midnight = C.parisToMs(today, '00:00');
      // 1) report en premier : tâches et cases non faites hier
      const y = C.addDays(today, -1), key = 'report|' + y;
      if (!done[key] && !P.notifs.exists(key)) {
        mark(key);
        const nb = P.planner.reportPendingCount(y);
        if (nb) {
          const one = nb === 1 && (C.openCheckable(S.data, y)[0] || null);
          L.alert({ title: '🌙 Tâches à reporter', body: one ? `« ${one.title} » n’a pas été cochée hier.` : nb === 1 ? '1 case n’a pas été cochée hier.' : `${nb} tâches et cases n’ont pas été cochées hier.`, url: '?report=' + y }, false, key);
          setTimeout(() => { if (!document.querySelector('.sheet-wrap')) P.app.handleUrl('?report=' + y); }, 800);
        }
      }
      // 2) rappels (jusqu'à 6 h de retard si l'app était fermée, mais jamais ceux d'avant minuit)
      for (const r of C.dueReminders(S.data, now, 6 * 3600e3)) {
        if (r.fireMs < midnight) { mark(r.key); continue; }
        if (done[r.key] || P.notifs.exists(r.key)) { mark(r.key); continue; }
        mark(r.key);
        const i = r.inst;
        L.alert({ title: `🔔 ${i.title}`, body: `${U.fmtLong(i.date)}${i.kind === 'timed' ? ' à ' + i.start : ''}`, url: `?item=${encodeURIComponent(i.item.id)}&date=${i.origDate}`, itemId: i.item.id, origDate: i.origDate }, false, r.key);
      }
    },
    ready: false,
    start() {
      P.notifs.migrate();
      // en mode synchronisé, on attend la première réception des données du compte
      if (!P.CLOUD) L.ready = true;
      setTimeout(() => { L.ready = true; }, 15000); // hors ligne : on n'attend pas indéfiniment
      setTimeout(() => L.check(), 1500);
      setInterval(() => { if (document.visibilityState === 'visible') L.check(); }, 20000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(() => L.check(), 800); });
    },

    /* ---------- Sauvegarde / restauration ---------- */
    async exportBackup() {
      const payload = { app: 'plann-er', version: 1, exportedAt: new Date().toISOString(), data: S.data };
      const name = `plann-er-sauvegarde-${C.parisToday()}.json`;
      const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
      const file = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Sauvegarde plann’er' }); localStorage.setItem('planner.lastBackup', Date.now()); return true; }
        catch (e) { if (e.name === 'AbortError') return false; }
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      localStorage.setItem('planner.lastBackup', Date.now());
      return true;
    },
    async importBackup(file, mode) {
      const txt = await file.text();
      let j; try { j = JSON.parse(txt); } catch (e) { throw new Error('Ce fichier n’est pas une sauvegarde plann’er.'); }
      if (!j || j.app !== 'plann-er' || !j.data) throw new Error('Ce fichier n’est pas une sauvegarde plann’er.');
      let n = 0;
      for (const col of Object.keys(S.data)) {
        const inc = j.data[col] || {};
        if (mode === 'replace') S.data[col] = {};
        for (const [id, rec] of Object.entries(inc)) {
          const cur = S.data[col][id];
          S.data[col][id] = cur ? C.merge(cur, rec) : JSON.parse(JSON.stringify(rec));
          if (P.CLOUD) S.dirty[col + '|' + id] = Date.now() + n;
          n++;
        }
      }
      S.persist(true); S.emit('remote'); if (P.CLOUD) S.scheduleSync(300);
      return n;
    },
  };
})();
