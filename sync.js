/* plann'er — synchronisation automatique iPhone ↔ iPad via Firebase (offre gratuite)
   Chaque enregistrement garde un horodatage par champ : en cas de modifications sur les deux
   appareils, les champs les plus récents l'emportent, sans doublon (identifiants stables). */
(function () {
  const P = window.P, C = window.PCore, S = P.store;
  if (!P.CLOUD || !window.FB) return;
  const F = window.FB;
  const app = F.initializeApp(P.FIREBASE);
  const auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence] });
  const db = F.initializeFirestore(app, { localCache: F.memoryLocalCache() });
  const docId = (col, id) => (col + '~' + id).replace(/\//g, '_');
  const clean = r => { const o = JSON.parse(JSON.stringify(r)); delete o._lv; delete o._seq; return o; };
  let pushing = false, timer = null;

  async function emailHash(e) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(e || '').trim().toLowerCase()));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  // efface tout ce qui est enregistré sur cet appareil (planning, notes, photos en cache…)
  async function wipeLocal() {
    Object.keys(S.data).forEach(c => { S.data[c] = {}; });
    S.dirty = {}; S.seq = 0;
    Object.keys(localStorage).filter(k => k.startsWith('planner.') && k !== 'planner.cloud.uid').forEach(k => localStorage.removeItem(k));
    try { await new Promise(res => { const rq = indexedDB.deleteDatabase('planner-photos'); rq.onsuccess = rq.onerror = rq.onblocked = () => res(); }); } catch (e) { /* */ }
    S.persist(true);
  }
  const CL = P.cloud = {
    async allowed(email) { if (!P.ALLOWED_HASHES || !P.ALLOWED_HASHES.length) return true; return P.ALLOWED_HASHES.includes(await emailHash(email)); },
    // avant d'ouvrir un compte : si un autre compte a utilisé cet appareil, on efface ses données locales
    async prepare(user) {
      const prev = localStorage.getItem('planner.cloud.uid');
      if (prev && prev !== user.uid) await wipeLocal();

    },
    wipeLocal,
    user: null, unsub: null,
    ready() {
      return new Promise(res => { const off = F.onAuthStateChanged(auth, u => { off(); CL.user = u; res(u); }); });
    },
    async signIn(email, pw) { const r = await F.signInWithEmailAndPassword(auth, email, pw); CL.user = r.user; return r.user; },
    async signUp(email, pw) { const r = await F.createUserWithEmailAndPassword(auth, email, pw); CL.user = r.user; return r.user; },
    reset(email) { return F.sendPasswordResetEmail(auth, email); },
    async signOut() { if (CL.unsub) CL.unsub(); await F.signOut(auth); CL.user = null; },
    start() {
      const uid = CL.user.uid;
      // premier branchement de cet appareil : on envoie tout ce qui existe déjà ici (fusion, sans doublon)
      if (localStorage.getItem('planner.cloud.uid') !== uid) {
        // premier branchement de cet appareil sur ce compte : on envoie ce qui a été noté ici avant (version sans compte)
        for (const col of Object.keys(S.data)) for (const id of Object.keys(S.data[col])) S.dirty[col + '|' + id] = S.data[col][id]._lv || Date.now();
        localStorage.setItem('planner.cloud.uid', uid); S.persist(true);
      }
      CL.unsub = F.onSnapshot(F.collection(db, 'users', uid, 'records'), snap => {
        let touched = false;
        snap.docChanges().forEach(ch => {
          if (ch.type === 'removed') return;
          const d = ch.doc.data(); let rec;
          try { rec = JSON.parse(d.json); } catch (e) { return; }
          if (!S.data[d.col] || !rec || !rec.id) return;
          const local = S.data[d.col][rec.id];
          const merged = local ? C.merge(local, rec) : rec;
          merged.id = rec.id;
          if (local) merged._lv = local._lv;
          if (JSON.stringify(merged) !== JSON.stringify(local)) { S.data[d.col][rec.id] = merged; touched = true; }
        });
        S.status.lastSync = Date.now(); S.status.online = true; S.status.error = null;
        if (P.local && !P.local.ready) { P.local.ready = true; setTimeout(() => P.local.check(), 300); }
        if (touched) { S.persist(true); S.emit('remote'); }
        S.ensureDefaults();
        S.emit('status');
        CL.push();
      }, err => { S.status.error = 'Synchronisation : ' + (err.code || err.message); S.emit('status'); });
    },
    // photos : un document par image, chargé seulement quand on ouvre le dossier
    async blobGet(id) { const snap = await F.getDoc(F.doc(db, 'users', CL.user.uid, 'blobs', id)); return snap.exists() ? snap.data().d : null; },
    blobSet(id, data) { return F.setDoc(F.doc(db, 'users', CL.user.uid, 'blobs', id), { d: data, at: F.serverTimestamp() }); },
    blobDel(id) { return F.deleteDoc(F.doc(db, 'users', CL.user.uid, 'blobs', id)); },
    schedule(delay = 800) { clearTimeout(timer); timer = setTimeout(() => CL.push(), delay); },
    async push() {
      if (pushing || !CL.user || !navigator.onLine) return;
      const keys = Object.keys(S.dirty);
      if (!keys.length) return;
      pushing = true; S.status.syncing = true; S.emit('status');
      const sent = Object.assign({}, S.dirty);
      const uid = CL.user.uid;
      try {
        for (let i = 0; i < keys.length; i += 8) {
          await Promise.all(keys.slice(i, i + 8).map(async k => {
            const j = k.indexOf('|'), col = k.slice(0, j), id = k.slice(j + 1);
            const local = S.data[col] && S.data[col][id];
            if (!local) { delete S.dirty[k]; return; }
            const ref = F.doc(db, 'users', uid, 'records', docId(col, id));
            await F.runTransaction(db, async tx => {
              const snap = await tx.get(ref);
              let remote = null;
              if (snap.exists()) { try { remote = JSON.parse(snap.data().json); } catch (e) { /* */ } }
              const merged = clean(remote ? C.merge(remote, local) : local);
              merged.id = id;
              tx.set(ref, { col, id, json: JSON.stringify(merged), at: F.serverTimestamp() });
            });
            if (S.dirty[k] === sent[k]) delete S.dirty[k];
          }));
        }
        S.status.error = null; S.status.lastSync = Date.now();
      } catch (e) {
        S.status.error = e.code === 'permission-denied' ? 'Accès refusé par Firebase (vérifie les règles).' : (navigator.onLine ? 'Synchronisation : ' + (e.code || e.message) : null);
      } finally {
        pushing = false; S.status.syncing = false; S.persist(true); S.emit('status');
        if (Object.keys(S.dirty).length && navigator.onLine && !S.status.error) CL.schedule(3000);
      }
    },
  };
  window.addEventListener('online', () => CL.schedule(300));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') CL.schedule(300); });
})();
