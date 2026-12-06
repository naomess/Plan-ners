/* plann'er — stockage des photos : sur l'appareil (IndexedDB) + en ligne (Firebase), file d'attente hors ligne */
(function () {
  const P = window.P;
  const DBN = 'planner-photos', ST = 'blobs', QK = 'planner.blobQueue';
  let dbp = null;
  const idb = () => dbp || (dbp = new Promise((res, rej) => {
    const rq = indexedDB.open(DBN, 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore(ST);
    rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
  }));
  const tx = async (mode, fn) => { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction(ST, mode); const r = fn(t.objectStore(ST)); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); };
  const local = {
    get: id => tx('readonly', s => s.get(id)),
    put: (id, v) => tx('readwrite', s => s.put(v, id)),
    del: id => tx('readwrite', s => s.delete(id)),
  };
  const queue = () => { try { return JSON.parse(localStorage.getItem(QK) || '[]'); } catch (e) { return []; } };
  const setQueue = q => localStorage.setItem(QK, JSON.stringify(q));
  const cloudOk = () => P.CLOUD && P.cloud && P.cloud.user && navigator.onLine;
  let flushing = false;

  const PH = P.photos = {
    async get(id) {
      let v = await local.get(id).catch(() => null);
      if (v) return v;
      if (cloudOk()) { try { v = await P.cloud.blobGet(id); if (v) await local.put(id, v); } catch (e) { /* */ } }
      return v || null;
    },
    async put(id, data) {
      await local.put(id, data);
      setQueue(queue().concat([{ op: 'set', id }])); PH.flush();
    },
    async del(id) {
      await local.del(id).catch(() => {});
      setQueue(queue().filter(x => x.id !== id).concat([{ op: 'del', id }])); PH.flush();
    },
    async flush() {
      if (flushing || !cloudOk()) return;
      flushing = true;
      try {
        let q = queue();
        while (q.length) {
          const it = q[0];
          if (it.op === 'set') { const v = await local.get(it.id); if (v) await P.cloud.blobSet(it.id, v); }
          else await P.cloud.blobDel(it.id);
          q = queue();
          const i = q.findIndex(x => x.id === it.id && x.op === it.op);
          if (i >= 0) q.splice(i, 1);
          setQueue(q);
        }
      } catch (e) { console.warn('photos', e); }
      finally { flushing = false; }
    },
    pending() { return queue().length; },
    // redimensionne une photo en JPEG (moins de ~700 Ko pour tenir dans un document Firebase)
    async compress(file, max, quality) {
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
        let w = img.naturalWidth, h = img.naturalHeight; const k = Math.min(1, max / Math.max(w, h));
        w = Math.round(w * k); h = Math.round(h * k);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        let q = quality, out = c.toDataURL('image/jpeg', q);
        while (out.length > 900000 && q > 0.3) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
        return out;
      } finally { URL.revokeObjectURL(url); }
    },
  };
  window.addEventListener('online', () => setTimeout(() => PH.flush(), 1500));
  setInterval(() => PH.flush(), 30000);
})();
