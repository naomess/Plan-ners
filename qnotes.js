/* plann'er — petites notes : normales (Accueil) ou de révision (Accueil + Révisions), avec suppression automatique */
(function () {
  const P = window.P, C = window.PCore, S = P.store, U = P.ui;
  const { esc } = U;
  const all = () => S.list('qnotes').sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  function purge() {
    const today = C.parisToday();
    S.list('qnotes').forEach(n => { if (n.expires && n.expires < today) S.remove('qnotes', n.id); });
  }
  function editor(id, defType) {
    const n = id ? S.get('qnotes', id) : { type: defType || 'normal', title: '', text: '', expires: null };
    let type = n.type;
    const s = U.sheet(`<form class="qform">
      <div class="seg qtype">${[['normal', '📝 Note normale'], ['revision', '📚 Note de révision']].map(([v, l]) => `<button type="button" data-qt="${v}" class="${type === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="muted small qhint">${type === 'revision' ? 'Visible dans l’Accueil et dans Révisions.' : 'Visible seulement dans l’Accueil.'}</p>
      <input class="title-input" name="t" placeholder="Titre" value="${esc(n.title || '')}" maxlength="80">
      <textarea name="x" rows="7" placeholder="Écris ta note…">${esc(n.text || '')}</textarea>
      <label class="frow"><span>Supprimer automatiquement</span><input type="checkbox" class="switch" name="exp" ${n.expires ? 'checked' : ''}></label>
      <div class="field qexp" ${n.expires ? '' : 'hidden'}><label>Supprimer après le</label><input type="date" name="d" value="${n.expires || C.addDays(C.parisToday(), 7)}" min="${C.parisToday()}"></div>
      <button class="btn primary block">${id ? 'Enregistrer' : 'Créer la note'}</button>
      ${id ? '<button type="button" class="btn danger-soft block" data-qdel>Supprimer la note</button>' : ''}</form>`, { title: id ? 'Note' : 'Nouvelle note', cls: 'form' });
    const f = s.el.querySelector('form');
    if (!id) setTimeout(() => f.t.focus(), 300);
    f.addEventListener('click', async e => {
      const t = e.target.closest('[data-qt]');
      if (t) { type = t.dataset.qt; f.querySelectorAll('[data-qt]').forEach(b => b.classList.toggle('on', b === t)); f.querySelector('.qhint').textContent = type === 'revision' ? 'Visible dans l’Accueil et dans Révisions.' : 'Visible seulement dans l’Accueil.'; }
      if (e.target.closest('[data-qdel]') && await U.confirmBox('Supprimer cette note ?', '', 'Supprimer')) { S.remove('qnotes', id); s.close(); }
    });
    f.exp.addEventListener('change', () => { f.querySelector('.qexp').hidden = !f.exp.checked; });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const title = f.t.value.trim(), text = f.x.value.trim();
      if (!title && !text) { U.toast('Écris un titre ou un texte.'); return; }
      S.put('qnotes', Object.assign(id ? S.stripMeta(n) : { id: C.uid(), createdAt: Date.now() }, { type, title: title || null, text: text || null, expires: f.exp.checked ? f.d.value : null, updatedAt: Date.now() }));
      U.toast(id ? 'Note enregistrée' : 'Note créée ✔︎'); s.close();
    });
  }
  function list(onlyRevision) {
    purge();
    const s = U.sheet('', { title: onlyRevision ? 'Notes de révision' : 'Mes notes', full: true });
    const draw = () => {
      const ns = all().filter(n => !onlyRevision || n.type === 'revision');
      s.el.innerHTML = `<button class="btn primary block" data-qnew>＋ Nouvelle note</button>
        <div class="qgrid">${ns.map(n => `<button class="qcard ${n.type}" data-qopen="${n.id}">
          <span class="qbadge">${n.type === 'revision' ? '📚 Révision' : '📝 Note'}</span>
          ${n.title ? `<b>${esc(n.title)}</b>` : ''}<p>${esc((n.text || '').slice(0, 220))}</p>
          ${n.expires ? `<small>🗑 supprimée après le ${U.fmtShort(n.expires)}</small>` : ''}</button>`).join('') || `<p class="muted">Aucune note${onlyRevision ? ' de révision' : ''} pour l’instant.</p>`}</div>`;
    };
    draw();
    const off = S.on(draw); const c0 = s.close; s.close = () => { off(); c0(); };
    s.el.addEventListener('click', e => {
      if (e.target.closest('[data-qnew]')) { editor(null, onlyRevision ? 'revision' : 'normal'); return; }
      const o = e.target.closest('[data-qopen]'); if (o) editor(o.dataset.qopen);
    });
  }
  // bouton « Notes » : créer ou afficher
  async function menu(fromRevision) {
    const v = await U.choice('Notes', [{ label: '✏️ Créer une note', value: 'new', primary: true }, { label: fromRevision ? '📚 Afficher les notes de révision' : '🗒 Afficher les notes', value: 'list' }, { label: 'Annuler', value: null }]);
    if (v === 'new') editor(null, fromRevision ? 'revision' : 'normal');
    if (v === 'list') list(fromRevision);
  }
  P.qnotes = { menu, list, editor, purge };
  setTimeout(() => { try { purge(); } catch (e) { /* */ } }, 4000);
})();
