/* plann'er — petites notes : normales (Accueil) ou de révision (Accueil + Révisions), rangées dans des dossiers,
   avec suppression automatique et mode plein écran */
(function () {
  const P = window.P, C = window.PCore, S = P.store, U = P.ui;
  const { esc } = U;
  const all = () => S.list('qnotes').sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  const folders = type => S.list('qfolders').filter(f => !type || f.type === type).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const inFolder = (fid, onlyRevision) => all().filter(n => (n.folderId || null) === (fid || null) && (!onlyRevision || n.type === 'revision'));
  function purge() {
    const today = C.parisToday();
    S.list('qnotes').forEach(n => { if (n.expires && n.expires < today) S.remove('qnotes', n.id); });
  }
  const folderOpts = (type, cur) => `<option value="">Aucun dossier</option>${folders(type).map(f => `<option value="${f.id}" ${f.id === cur ? 'selected' : ''}>📁 ${esc(f.name)}</option>`).join('')}`;
  function editor(id, defType, defFolder) {
    const n = id ? S.get('qnotes', id) : { type: defType || 'normal', title: '', text: '', expires: null, folderId: defFolder || null };
    let type = n.type;
    const s = U.sheet(`<form class="qform">
      <div class="seg qtype">${[['normal', '📝 Note normale'], ['revision', '📚 Note de révision']].map(([v, l]) => `<button type="button" data-qt="${v}" class="${type === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="muted small qhint">${type === 'revision' ? 'Visible dans l’Accueil et dans Révisions.' : 'Visible seulement dans l’Accueil.'}</p>
      <div class="field"><label>Dossier</label><select name="fo">${folderOpts(type, n.folderId)}</select></div>
      <input class="title-input" name="t" placeholder="Titre" value="${esc(n.title || '')}" maxlength="80">
      <div class="qtext-wrap"><textarea name="x" rows="7" placeholder="Écris ta note…">${esc(n.text || '')}</textarea><button type="button" class="mini-btn qfull" data-qfull>⤢ Plein écran</button></div>
      <label class="frow"><span>Supprimer automatiquement</span><input type="checkbox" class="switch" name="exp" ${n.expires ? 'checked' : ''}></label>
      <div class="field qexp" ${n.expires ? '' : 'hidden'}><label>Supprimer après le</label><input type="date" name="d" value="${n.expires || C.addDays(C.parisToday(), 7)}" min="${C.parisToday()}"></div>
      <button class="btn primary block">${id ? 'Enregistrer' : 'Créer la note'}</button>
      ${id ? '<button type="button" class="btn danger-soft block" data-qdel>Supprimer la note</button>' : ''}</form>`, { title: id ? 'Note' : 'Nouvelle note', cls: 'form' });
    const f = s.el.querySelector('form');
    U.autoGrow(f.x, 150);
    if (!id) setTimeout(() => f.t.focus(), 300);
    f.addEventListener('click', async e => {
      const t = e.target.closest('[data-qt]');
      if (t) {
        type = t.dataset.qt; f.querySelectorAll('[data-qt]').forEach(b => b.classList.toggle('on', b === t));
        f.querySelector('.qhint').textContent = type === 'revision' ? 'Visible dans l’Accueil et dans Révisions.' : 'Visible seulement dans l’Accueil.';
        const cur = f.fo.value; f.fo.innerHTML = folderOpts(type, cur);
      }
      if (e.target.closest('[data-qfull]')) { U.fullText(f.x, f.t.value.trim() || 'Note'); return; }
      if (e.target.closest('[data-qdel]') && await U.confirmBox('Supprimer cette note ?', '', 'Supprimer')) { S.remove('qnotes', id); s.close(); }
    });
    f.exp.addEventListener('change', () => { f.querySelector('.qexp').hidden = !f.exp.checked; });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const title = f.t.value.trim(), text = f.x.value.trim();
      if (!title && !text) { U.toast('Écris un titre ou un texte.'); return; }
      S.put('qnotes', Object.assign(id ? S.stripMeta(n) : { id: C.uid(), createdAt: Date.now() }, { type, title: title || null, text: text || null, folderId: f.fo.value || null, expires: f.exp.checked ? f.d.value : null, updatedAt: Date.now() }));
      U.toast(id ? 'Note enregistrée' : 'Note créée ✔︎'); s.close();
    });
  }
  // lecture en plein écran (rien de l'appli derrière)
  function reader(id) {
    const n = S.get('qnotes', id); if (!n) return;
    const ov = document.createElement('div');
    ov.className = 'fulltext reading'; ov.style.zIndex = U.nextZ();
    ov.innerHTML = `<header><b>${esc(n.title || 'Note')}</b><button class="btn soft" data-fe>Modifier</button><button class="btn primary" data-fc>Fermer</button></header><div class="ft-read">${esc(n.text || '')}</div>`;
    document.body.appendChild(ov); requestAnimationFrame(() => ov.classList.add('open'));
    const close = () => { ov.classList.remove('open'); setTimeout(() => ov.remove(), 200); };
    ov.querySelector('[data-fc]').onclick = close;
    ov.querySelector('[data-fe]').onclick = () => { close(); editor(id); };
  }
  function folderSheet(cur, type) {
    const s = U.sheet(`<form><div class="field"><label>Nom du dossier</label><input name="n" maxlength="40" value="${esc(cur ? cur.name : '')}" placeholder="Ex. Français" required></div>
      ${cur ? '' : `<div class="seg qtype">${[['normal', '📝 Notes normales'], ['revision', '📚 Notes de révision']].map(([v, l]) => `<button type="button" data-ft="${v}" class="${type === v ? 'on' : ''}">${l}</button>`).join('')}</div>`}
      <button class="btn primary block">${cur ? 'Renommer' : 'Créer le dossier'}</button></form>`, { title: cur ? 'Renommer le dossier' : 'Nouveau dossier', cls: 'small form' });
    const f = s.el.querySelector('form'); setTimeout(() => f.n.focus(), 300);
    f.addEventListener('click', e => { const b = e.target.closest('[data-ft]'); if (b) { type = b.dataset.ft; f.querySelectorAll('[data-ft]').forEach(x => x.classList.toggle('on', x === b)); } });
    f.addEventListener('submit', e => {
      e.preventDefault(); const name = f.n.value.trim(); if (!name) return;
      if (cur) S.patch('qfolders', cur.id, { name }); else S.put('qfolders', { id: C.uid(), name, type, createdAt: Date.now() });
      s.close();
    });
  }
  const card = n => `<div class="qcard ${n.type}" data-qopen="${n.id}">
      <span class="qbadge">${n.type === 'revision' ? '📚 Révision' : '📝 Note'}</span><button class="qzoom" data-qread="${n.id}" aria-label="Plein écran">⤢</button>
      ${n.title ? `<b>${esc(n.title)}</b>` : ''}<p>${esc((n.text || '').slice(0, 220))}</p>
      ${n.expires ? `<small>🗑 supprimée après le ${U.fmtShort(n.expires)}</small>` : ''}</div>`;
  function list(onlyRevision, fid) {
    purge();
    const fo = fid ? S.get('qfolders', fid) : null;
    const s = U.sheet('', { title: fo ? '📁 ' + fo.name : onlyRevision ? 'Notes de révision' : 'Mes notes', full: true });
    const draw = () => {
      const f0 = fid ? S.get('qfolders', fid) : null;
      if (fid && !f0) { s.close(); return; }
      const ns = inFolder(fid, onlyRevision);
      const fs = fid ? [] : folders(onlyRevision ? 'revision' : null);
      s.el.innerHTML = `<div class="qtop"><button class="btn primary" data-qnew>＋ Nouvelle note</button>${fid ? '<button class="btn soft" data-qfmenu>⋯ Dossier</button>' : '<button class="btn soft" data-qnewf>📁 Nouveau dossier</button>'}</div>
        ${fs.length ? `<div class="qfolders">${fs.map(f => { const k = inFolder(f.id, onlyRevision).length; return `<button class="qfolder ${f.type}" data-qfold="${f.id}"><span>📁</span><b>${esc(f.name)}</b><small>${k} note${k > 1 ? 's' : ''}${onlyRevision ? '' : f.type === 'revision' ? ' · révision' : ''}</small></button>`; }).join('')}</div>` : ''}
        <div class="qgrid">${ns.map(card).join('') || `<p class="muted">${fid ? 'Aucune note dans ce dossier.' : fs.length ? 'Aucune note en dehors des dossiers.' : `Aucune note${onlyRevision ? ' de révision' : ''} pour l’instant.`}</p>`}</div>`;
    };
    draw();
    const off = S.on(draw); const c0 = s.close; s.close = () => { off(); c0(); };
    s.el.addEventListener('click', async e => {
      if (e.target.closest('[data-qnew]')) { editor(null, fo ? fo.type : onlyRevision ? 'revision' : 'normal', fid || null); return; }
      if (e.target.closest('[data-qnewf]')) { folderSheet(null, onlyRevision ? 'revision' : 'normal'); return; }
      if (e.target.closest('[data-qfmenu]')) {
        const f0 = S.get('qfolders', fid);
        const v = await U.choice(f0.name, [{ label: 'Renommer', value: 'rename', primary: true }, { label: 'Supprimer le dossier', value: 'del', danger: true }, { label: 'Annuler', value: null }]);
        if (v === 'rename') folderSheet(f0);
        if (v === 'del' && await U.confirmBox('Supprimer le dossier « ' + f0.name + ' » ?', 'Les notes ne sont pas supprimées : elles sortent du dossier.', 'Supprimer')) {
          S.list('qnotes').filter(n => n.folderId === fid).forEach(n => S.patch('qnotes', n.id, { folderId: null }));
          S.remove('qfolders', fid);
        }
        return;
      }
      const fd = e.target.closest('[data-qfold]'); if (fd) { list(onlyRevision, fd.dataset.qfold); return; }
      const rd = e.target.closest('[data-qread]'); if (rd) { reader(rd.dataset.qread); return; }
      const o = e.target.closest('[data-qopen]'); if (o) editor(o.dataset.qopen);
    });
  }
  // bouton « Notes » : créer ou afficher
  async function menu(fromRevision) {
    const v = await U.choice('Notes', [{ label: '✏️ Créer une note', value: 'new', primary: true }, { label: fromRevision ? '📚 Afficher les notes de révision' : '🗒 Afficher les notes', value: 'list' }, { label: 'Annuler', value: null }]);
    if (v === 'new') editor(null, fromRevision ? 'revision' : 'normal');
    if (v === 'list') list(fromRevision);
  }
  P.qnotes = { menu, list, editor, reader, purge };
  setTimeout(() => { try { purge(); } catch (e) { /* */ } }, 4000);
})();
