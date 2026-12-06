/* plann'er — onglet Raccourcis */
(function () {
  const P = window.P = window.P || {};
  const C = window.PCore, S = P.store, U = P.ui;
  const { esc } = U;
  let root, editing = false;
  const list = () => S.list('shortcuts').sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

  function logo(s) {
    const letter = esc((s.name || '?').trim().charAt(0).toUpperCase());
    if (/^mailto:/i.test(s.url || '')) return '<span class="sc-emo">✉️</span>';
    let host = ''; try { host = new URL(s.url).hostname.replace(/^www\./, ''); } catch (e) { return letter; }
    return `<img class="sc-logo" src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128" alt="" onerror="this.parentNode.classList.add('noimg');this.remove()"><b class="sc-letter">${letter}</b>`;
  }
  function render(el) {
    root = el || root;
    root.innerHTML = `<header class="topbar plain"><div class="brand">Raccourcis</div><button class="pill ghost" data-s="edit">${editing ? 'Terminé' : 'Modifier'}</button></header>
      <div class="sc-grid">${list().map(s => `<button class="sc ${editing ? 'wiggle' : ''}" data-open="${s.id}" style="--c:${s.color || '#ff4f8b'}">
        <span class="sc-ico">${logo(s)}</span><span class="sc-name">${esc(s.name)}</span>
        ${editing ? '<i class="sc-edit">✎</i>' : ''}</button>`).join('')}
        <button class="sc add" data-s="add"><span class="sc-ico">+</span><span class="sc-name">Ajouter</span></button></div>
      <p class="muted small center">Si l’app est installée et reconnaît le lien, iOS l’ouvre directement ; sinon le site officiel s’ouvre dans Safari.</p>`;
  }
  function openShortcut(s) {
    const url = (s.url || '').trim();
    if (!url) return;
    if (/^(mailto|tel|sms|message):/i.test(url) || s.appUrl) {
      // schéma d'application : on tente l'app, puis repli sur le site si rien ne s'est ouvert
      const target = s.appUrl || url;
      let left = false;
      const onHide = () => { left = true; };
      document.addEventListener('visibilitychange', onHide, { once: true });
      window.location.href = target;
      if (s.appUrl && /^https?:/i.test(url)) setTimeout(() => { if (!left && document.visibilityState === 'visible') window.open(url, '_blank', 'noopener'); }, 1600);
      return;
    }
    window.open(url, '_blank', 'noopener');
  }
  function editSheet(id) {
    const cur = id ? S.get('shortcuts', id) : null;
    const s = U.sheet(`<form>
      <div class="field"><label>Nom</label><input name="n" value="${esc(cur ? cur.name : '')}" required maxlength="30"></div>
      <div class="field"><label>Adresse (lien du site, ou mailto:)</label><input name="u" value="${esc(cur ? cur.url : '')}" required placeholder="https://…" inputmode="url" autocapitalize="off"></div>
      <div class="field"><label>Lien d’app (facultatif, ex. etsy://)</label><input name="a" value="${esc(cur && cur.appUrl ? cur.appUrl : '')}" placeholder="Laisse vide si tu ne sais pas" autocapitalize="off"></div>
      <div class="field"><label>Couleur</label><input name="c" type="color" value="${cur && cur.color ? cur.color : '#ff4f8b'}"></div>
      <button class="btn primary block">${cur ? 'Enregistrer' : 'Ajouter'}</button>
      ${cur ? '<button type="button" class="btn danger-soft block" data-del>Supprimer</button>' : ''}</form>`, { title: cur ? 'Modifier le raccourci' : 'Nouveau raccourci', cls: 'small form' });
    const f = s.el.querySelector('form');
    f.addEventListener('submit', e => {
      e.preventDefault();
      let u = f.u.value.trim();
      if (u && !/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
      S.put('shortcuts', Object.assign({}, cur ? S.stripMeta(cur) : { id: C.uid(), order: Date.now() }, { name: f.n.value.trim(), url: u, appUrl: f.a.value.trim() || null, color: f.c.value }));
      s.close();
    });
    const d = f.querySelector('[data-del]');
    if (d) d.onclick = async () => { if (await U.confirmBox('Supprimer ce raccourci ?', '', 'Supprimer')) { S.remove('shortcuts', id); s.close(); } };
  }
  function bind(el) {
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-s]');
      if (a) { if (a.dataset.s === 'edit') { editing = !editing; render(); } else editSheet(null); return; }
      const o = e.target.closest('[data-open]'); if (!o) return;
      const s = S.get('shortcuts', o.dataset.open);
      editing ? editSheet(s.id) : openShortcut(s);
    });
  }
  let bound = false;
  P.shortcuts = { mount(el) { if (!bound) { bind(el); bound = true; } render(el); }, render: () => root && render() };
})();
