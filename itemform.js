/* plann'er — fiche d'un élément : création, modification, répétitions, rappel, déplacement, suppression */
(function () {
  const P = window.P = window.P || {};
  const C = window.PCore, S = P.store, U = P.ui, PL = P.planner;
  const { esc } = U;
  const WD = ['L', 'M', 'M', 'J', 'V', 'S', 'D']; // affichage lundi→dimanche ; valeurs 1..6,0

  function presetOf(r) {
    if (!r) return 'none';
    const plain = !r.until && !r.count;
    if (r.freq === 'daily' && r.interval == 1 && plain) return 'daily';
    if (r.freq === 'weekly' && (!r.days || r.days.length <= 1) && plain) return r.interval == 2 ? 'biweekly' : r.interval == 1 ? 'weekly' : 'custom';
    if (r.freq === 'monthly' && r.interval == 1 && plain) return 'monthly';
    if (r.freq === 'yearly' && r.interval == 1 && plain) return 'yearly';
    return 'custom';
  }

  function open(inst, opts = {}) {
    if (inst && inst.item && inst.item.readonly) return openReadonly(inst);
    const item = inst ? inst.item : null;
    const isNew = !item;
    const cats = U.categories();
    const today = C.parisToday();
    const f = {
      title: inst ? inst.title : '',
      categoryId: inst ? inst.categoryId : (opts.categoryId || (cats[0] && cats[0].id)),
      dated: opts.place ? true : (inst ? !!inst.date : !opts.undated),
      date: (inst && inst.date) || opts.date || today,
      kind: (inst && inst.kind) || opts.kind || 'timed',
      endDate: (inst && inst.endDate) || '',
      start: (inst && inst.start) || '09:00',
      end: (inst && inst.end) || '10:00',
      rec: item && item.recurrence ? Object.assign({ interval: 1, days: [], until: null, count: null }, item.recurrence) : null,
      priority: !!(inst && inst.priority), warn: !!(inst && inst.warn),
      reminder: inst && inst.reminder ? Object.assign({}, inst.reminder) : null,
      productId: (item && item.productId) || opts.productId || '',
      notes: (inst && inst.notes) || '',
    };
    if (opts.undated) f.dated = false;
    if (isNew && opts.undated) f.kind = 'none';
    let preset = presetOf(f.rec);
    const products = S.list('products');

    const s = U.sheet(`<form class="iform" autocomplete="off">
      <input class="title-input" name="title" placeholder="Titre" value="${esc(f.title)}" required maxlength="120">
      <div class="field"><label>Catégorie</label><div class="cat-chips">${cats.map(c => `<button type="button" class="cchip ${c.id === f.categoryId ? 'on' : ''}" data-cat="${c.id}" style="--c:${c.color}" ${opts.catOnly && !opts.catOnly.includes(c.id) && c.id !== f.categoryId ? 'hidden' : ''}>${esc(c.name)}</button>`).join('')}${opts.catOnly ? '<button type="button" class="cchip more" data-morecats aria-label="Autres catégories">＋</button>' : ''}</div></div>

      <div class="field row"><label for="dated">Placer dans le planning</label><input type="checkbox" class="switch" id="dated" ${f.dated ? 'checked' : ''}></div>
      <div class="when" ${f.dated ? '' : 'hidden'}>
        <div class="field"><label>Date</label><input type="date" name="date" value="${f.date}"></div>
        <p class="muted small kind-lock" hidden>Format proposé par la catégorie : tu peux le changer pour cette tâche.</p>
        <div class="seg kinds">${[['none', 'Sans heure'], ['allday', 'Journée entière'], ['timed', 'Horaire']].map(([k, l]) => `<button type="button" data-kind="${k}" class="${f.kind === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="k-dur" ${f.kind === 'timed' ? 'hidden' : ''}><label class="frow"><span>Définir une durée <small class="muted">(sans heure précise)</small></span><input type="checkbox" class="switch" id="durOn" ${item && +item.duration > 0 ? 'checked' : ''}></label>
          <div class="inline dur-box" ${item && +item.duration > 0 ? '' : 'hidden'}><input type="number" class="num" name="dur2" min="1" max="1440" inputmode="numeric" value="${(item && +item.duration) || 60}"><span>minutes</span>
            ${[15, 30, 45, 60, 90, 120].map(m => `<button type="button" class="pill small" data-dur="${m}">${m < 60 ? m + ' min' : (m / 60) + ' h' + (m % 60 ? '30' : '')}</button>`).join('')}</div></div>
        <div class="k-allday" ${f.kind === 'allday' ? '' : 'hidden'}><div class="field"><label>Jusqu’au (plusieurs jours, facultatif)</label><input type="date" name="endDate" value="${f.endDate || ''}" min="${f.date}"></div></div>
        <div class="k-timed grid3" ${f.kind === 'timed' ? '' : 'hidden'}>
          <div class="field"><label>Début</label><input type="time" name="start" value="${f.start}" step="300"></div>
          <div class="field"><label>Fin</label><input type="time" name="end" value="${f.end}" step="300"></div>
          <div class="field"><label>Durée (min)</label><input type="number" name="dur" inputmode="numeric" min="1" max="1440" value="${Math.max(1, C.toMin(f.end) - C.toMin(f.start))}"></div>
        </div>
        <div class="field"><label>Répétition</label><select name="preset">
          ${[['none', 'Jamais'], ['daily', 'Tous les jours'], ['weekly', 'Toutes les semaines'], ['biweekly', 'Une semaine sur deux'], ['monthly', 'Tous les mois'], ['yearly', 'Tous les ans'], ['custom', 'Personnalisée…']].map(([v, l]) => `<option value="${v}" ${preset === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select></div>
        <div class="custom card soft" ${preset === 'custom' ? '' : 'hidden'}>
          <div class="inline">Tous les <input type="number" name="interval" min="1" max="99" value="${(f.rec && f.rec.interval) || 1}" class="num"> <select name="freq">
            ${[['daily', 'jour(s)'], ['weekly', 'semaine(s)'], ['monthly', 'mois'], ['yearly', 'an(s)']].map(([v, l]) => `<option value="${v}" ${(f.rec ? f.rec.freq : 'weekly') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="wdays" ${(f.rec ? f.rec.freq : 'weekly') === 'weekly' ? '' : 'hidden'}>${[1, 2, 3, 4, 5, 6, 0].map((d, i) => `<button type="button" data-wd="${d}" class="${f.rec && f.rec.days && f.rec.days.includes(d) ? 'on' : ''}">${WD[i]}</button>`).join('')}</div>
        </div>
        <div class="field rec-end" ${preset === 'none' ? 'hidden' : ''}><label>Fin de la répétition</label>
          <div class="inline"><select name="endType">
            <option value="never" ${f.rec && (f.rec.until || f.rec.count) ? '' : 'selected'}>Jamais</option>
            <option value="until" ${f.rec && f.rec.until ? 'selected' : ''}>Le</option>
            <option value="count" ${f.rec && f.rec.count ? 'selected' : ''}>Après</option></select>
            <input type="date" name="until" value="${(f.rec && f.rec.until) || ''}" ${f.rec && f.rec.until ? '' : 'hidden'}>
            <span class="cnt" ${f.rec && f.rec.count ? '' : 'hidden'}><input type="number" class="num" name="count" min="1" max="999" value="${(f.rec && f.rec.count) || 10}"> fois</span></div></div>

        <div class="field row cat-rem" hidden><label for="catRemOn">Rappel de la catégorie <small class="muted cat-rem-txt"></small></label><input type="checkbox" class="switch" id="catRemOn" ${item && item.noCatReminder ? '' : 'checked'}></div>
        <div class="field row"><label for="remOn" class="rem-lbl">Rappel</label><input type="checkbox" class="switch" id="remOn" ${f.reminder ? 'checked' : ''}></div>
        <div class="rem" ${f.reminder ? '' : 'hidden'}>${U.remEditor(f.reminder || (f.kind === 'timed' ? { daysBefore: 0, offset: 15, time: '08:00' } : { daysBefore: 1, time: '18:00' }))}</div>
      </div>
      <p class="muted small undated-hint" ${f.dated ? 'hidden' : ''}>Sans date, la tâche reste dans « À planifier » jusqu’à ce que tu la places.</p>

      <div class="field"><label>À cocher</label><div class="seg small ckmode">${[['auto', 'Selon la catégorie'], ['always', 'Oui'], ['never', 'Non']].map(([v, l]) => `<button type="button" data-ckm="${v}" class="${((item && item.checkMode) || 'auto') === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="marks">
        <button type="button" class="mark ${f.priority ? 'on' : ''}" data-mark="priority"><i class="prio"></i> Prioritaire</button>
        <button type="button" class="mark ${f.warn ? 'on' : ''}" data-mark="warn">⚠️ Attention</button>
      </div>
      ${products.length ? `<div class="field biz-prod" hidden><label>Associer à un produit ? <small class="muted">(facultatif)</small></label><select name="productId"><option value="">Non, aucun produit</option>${products.map(p => `<option value="${p.id}" ${p.id === f.productId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>` : ''}
      <div class="field"><label class="lbl-row">Notes<button type="button" class="mini-btn" data-notefull>⤢ Agrandir</button></label><textarea name="notes" class="notes-grow" rows="2" placeholder="Facultatif">${esc(f.notes)}</textarea></div>

      <div class="form-actions">
        <button class="btn primary block" type="submit">${isNew ? 'Ajouter' : 'Enregistrer'}</button>
        ${!isNew ? `<div class="grid2">
          ${!inst.date || PL.canCheck(inst) || inst.done ? `<button type="button" class="btn soft" data-a="done">${inst.done ? '↺ Décocher' : '✔︎ Terminé'}</button>` : ''}
          <button type="button" class="btn soft" data-a="timer">⏱ Minuteur</button>
          ${inst.date ? '<button type="button" class="btn soft" data-a="unschedule">↩︎ À planifier</button>' : ''}
          <button type="button" class="btn danger-soft" data-a="delete">Supprimer</button></div>` : ''}
      </div></form>`, { title: isNew ? (f.dated ? 'Nouvel élément' : 'Nouvelle tâche à planifier') : (opts.place ? 'Placer dans le planning' : 'Fiche'), cls: 'form' });

    const form = s.el.querySelector('form');
    const q = sel => form.querySelector(sel);
    if (isNew) setTimeout(() => q('[name=title]').focus(), 300);
    U.autoGrow(q('[name=notes]'), 46);

    // Interactions
    form.addEventListener('click', e => {
      if (e.target.closest('[data-notefull]')) { e.preventDefault(); U.fullText(q('[name=notes]'), (q('[name=title]').value || 'Tâche') + ' — notes'); return; }
      const cat = e.target.closest('[data-cat]');
      if (cat) { f.categoryId = cat.dataset.cat; form.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('on', b === cat)); applyCat(true); return; }
      if (e.target.closest('[data-morecats]')) { form.querySelectorAll('[data-cat]').forEach(b => { b.hidden = false; }); e.target.closest('[data-morecats]').hidden = true; return; }
      const k = e.target.closest('[data-kind]');
      if (k) { if (k.disabled) return; f.kind = k.dataset.kind; form.querySelectorAll('[data-kind]').forEach(b => b.classList.toggle('on', b === k)); q('.k-allday').hidden = f.kind !== 'allday'; q('.k-timed').hidden = f.kind !== 'timed'; q('.k-dur').hidden = f.kind === 'timed'; return; }
      const dz = e.target.closest('[data-dur]'); if (dz) { q('[name=dur2]').value = dz.dataset.dur; return; }
      const wd = e.target.closest('[data-wd]'); if (wd) { wd.classList.toggle('on'); return; }
      const ck = e.target.closest('[data-ckm]'); if (ck) { form.querySelectorAll('[data-ckm]').forEach(b => b.classList.toggle('on', b === ck)); return; }
      const mk = e.target.closest('[data-mark]'); if (mk) { f[mk.dataset.mark] = !f[mk.dataset.mark]; mk.classList.toggle('on'); return; }
      const a = e.target.closest('[data-a]'); if (a) action(a.dataset.a);
    });
    q('#dated').addEventListener('change', e => { f.dated = e.target.checked; q('.when').hidden = !f.dated; q('.undated-hint').hidden = f.dated; });
    q('#remOn').addEventListener('change', e => { q('.rem').hidden = !e.target.checked; });
    q('#durOn').addEventListener('change', e => { q('.dur-box').hidden = !e.target.checked; });
    // réglages de la catégorie : format imposé et rappel automatique
    const DAYTXT = { 0: 'le jour même', 1: 'la veille', 2: '2 jours avant', 7: '1 semaine avant' };
    function applyCat(changed) {
      const c = S.get('categories', f.categoryId) || {};
      const forced = ['allday', 'none', 'timed'].includes(c.kind) ? c.kind : null;
      if (forced && (changed || isNew)) {
        f.kind = forced;
        form.querySelectorAll('[data-kind]').forEach(b => b.classList.toggle('on', b.dataset.kind === forced));
        q('.k-allday').hidden = f.kind !== 'allday'; q('.k-timed').hidden = f.kind !== 'timed'; q('.k-dur').hidden = f.kind === 'timed';
      }
      form.querySelectorAll('[data-kind]').forEach(b => { b.disabled = false; });
      q('.kind-lock').hidden = !forced;
      const cr = c.reminder && (c.reminder.time || c.reminder.offset != null) ? c.reminder : null;
      q('.cat-rem').hidden = !cr;
      if (cr) q('.cat-rem-txt').textContent = `(${U.remText(cr)})`;
      q('.rem-lbl').textContent = cr ? 'Rappel en plus pour cette tâche' : 'Rappel';
      // le produit n'est proposé que pour une tâche de la catégorie Business
      const bp = form.querySelector('.biz-prod'); if (bp) bp.hidden = f.categoryId !== P.planner.bizCatId();
    }
    applyCat(false);
    U.remBind(q('.rem'));
    q('[name=date]').addEventListener('change', e => { q('[name=endDate]').min = e.target.value; });
    q('[name=preset]').addEventListener('change', e => { preset = e.target.value; q('.custom').hidden = preset !== 'custom'; q('.rec-end').hidden = preset === 'none'; });
    q('[name=freq]').addEventListener('change', e => { q('.wdays').hidden = e.target.value !== 'weekly'; });
    q('[name=endType]').addEventListener('change', e => { q('[name=until]').hidden = e.target.value !== 'until'; q('.cnt').hidden = e.target.value !== 'count'; });
    const syncDur = () => { const d = C.toMin(q('[name=end]').value) - C.toMin(q('[name=start]').value); if (d > 0) q('[name=dur]').value = d; };
    q('[name=start]').addEventListener('change', () => { const d = +q('[name=dur]').value || 60; q('[name=end]').value = C.fromMin(C.toMin(q('[name=start]').value) + d); });
    q('[name=end]').addEventListener('change', syncDur);
    q('[name=dur]').addEventListener('input', () => { const d = +q('[name=dur]').value; if (d > 0) q('[name=end]').value = C.fromMin(C.toMin(q('[name=start]').value) + d); });

    function collect() {
      const v = n => { const el = q(`[name=${n}]`); return el ? el.value : ''; };
      const out = {
        title: v('title').trim(), categoryId: f.categoryId, priority: f.priority, warn: f.warn,
        notes: v('notes').trim() || null, checkMode: (form.querySelector('[data-ckm].on') || {}).dataset ? form.querySelector('[data-ckm].on').dataset.ckm : 'auto', productId: f.categoryId !== P.planner.bizCatId() ? null : (v('productId') || (f.productId && !products.length ? f.productId : null)),
      };
      if (!f.dated) return Object.assign(out, { date: null, endDate: null, kind: f.kind === 'timed' ? 'none' : f.kind, recurrence: null, reminder: null, duration: q('#durOn').checked ? Math.max(1, Math.round(+v('dur2') || 0)) : null });
      out.date = v('date') || today;
      out.kind = f.kind;
      out.endDate = f.kind === 'allday' && v('endDate') && v('endDate') > out.date ? v('endDate') : null;
      if (f.kind === 'timed') {
        out.start = v('start') || '09:00';
        out.end = v('end') || C.fromMin(C.toMin(out.start) + 60);
        if (C.toMin(out.end) <= C.toMin(out.start)) out.end = C.fromMin(Math.min(1439, C.toMin(out.start) + (+v('dur') || 30)));
      } else { out.start = null; out.end = null; }
      out.duration = f.kind !== 'timed' && q('#durOn').checked ? Math.max(1, Math.round(+v('dur2') || 0)) : null;
      let rec = null;
      const wdNow = C.weekday(out.date);
      if (preset === 'daily') rec = { freq: 'daily', interval: 1, days: [] };
      else if (preset === 'weekly') rec = { freq: 'weekly', interval: 1, days: [wdNow] };
      else if (preset === 'biweekly') rec = { freq: 'weekly', interval: 2, days: [wdNow] };
      else if (preset === 'monthly') rec = { freq: 'monthly', interval: 1, days: [] };
      else if (preset === 'yearly') rec = { freq: 'yearly', interval: 1, days: [] };
      else if (preset === 'custom') {
        const freq = v('freq');
        const days = freq === 'weekly' ? [...form.querySelectorAll('[data-wd].on')].map(b => +b.dataset.wd) : [];
        rec = { freq, interval: Math.max(1, +v('interval') || 1), days: days.length ? days : (freq === 'weekly' ? [wdNow] : []) };
      }
      if (rec) {
        const et = v('endType');
        rec.until = et === 'until' && v('until') ? v('until') : null;
        rec.count = et === 'count' ? Math.max(1, +v('count') || 1) : null;
      }
      out.recurrence = rec;
      out.reminder = q('#remOn').checked ? U.remRead(q('.rem')) : null;
      out.noCatReminder = !q('.cat-rem').hidden ? !q('#catRemOn').checked : !!(item && item.noCatReminder);
      return out;
    }

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const data = collect();
      if (!data.title) { U.toast('Donne un titre.'); return; }
      if (isNew) {
        S.put('items', Object.assign({ id: C.uid(), done: false }, data));
        U.toast(data.date ? 'Ajouté au planning' : 'Ajouté à « À planifier »');
        s.close(); return;
      }
      if (!item.recurrence) {
        S.patch('items', item.id, data);
        if (!data.date) U.toast('Remis dans « À planifier »'); else if (!inst.date) U.toast('Placé le ' + U.fmtShort(data.date));
        s.close(); return;
      }
      // élément répété
      const scope = await U.choice('Modifier la répétition', [
        { label: 'Cette occurrence', value: 'this', primary: true },
        { label: 'Celle-ci et les suivantes', value: 'following' },
        { label: 'Annuler', value: null }]);
      if (!scope) return;
      if (!data.date) { // retirer la date d'une occurrence → nouvelle tâche à planifier
        if (scope === 'this') {
          const id = PL.occId(item.id, inst.origDate), cur = S.data.occ[id];
          S.put('occ', Object.assign({}, cur ? S.stripMeta(cur) : {}, { id, itemId: item.id, date: inst.origDate, deleted: true }));
        } else if (inst.origDate === item.date) S.remove('items', item.id);
        else S.patch('items', item.id, { recurrence: Object.assign({}, item.recurrence, { until: C.addDays(inst.origDate, -1), count: null }) });
        S.put('items', Object.assign({ id: C.uid(), done: false }, data));
        U.toast('Remis dans « À planifier »'); s.close(); return;
      }
      if (scope === 'this') { const d2 = Object.assign({}, data); delete d2.recurrence; PL.applyToOccurrence(inst, d2); }
      else PL.applyToFollowing(inst, data);
      s.close();
    });

    async function action(a) {
      if (a === 'done') { PL.toggleDone(inst); s.close(); }
      else if (a === 'timer') { s.close(); P.timer.promptTask(inst); }
      else if (a === 'unschedule') {
        if (item.recurrence) { q('#dated').checked = false; q('#dated').dispatchEvent(new Event('change')); form.requestSubmit(); return; }
        PL.unschedule(item); U.toast('Remis dans « À planifier »'); s.close();
      } else if (a === 'delete') { if (await PL.deleteInstance(inst)) s.close(); }
    }
    return s;
  }

  function openReadonly(inst) {
    const cal = inst.item.calName || 'Apple';
    U.sheet(`<div class="ro-card" style="--c:${U.catColor(inst.categoryId)}"><span class="bar"></span><div>
      <h3>${esc(inst.title)}</h3><p>${U.fmtLong(inst.date)}${inst.kind === 'timed' ? ` · ${inst.start}–${inst.end || ''}` : inst.endDate ? ' → ' + U.fmtLong(inst.endDate) : ' · journée entière'}</p>
      <p class="muted small">Événement du calendrier Apple « ${esc(cal)} ». Modifie-le dans l’app Calendrier ; il se met à jour ici à la prochaine actualisation.</p></div></div>
      <button class="btn soft block" data-copy>Copier dans plann’er</button>`, { title: 'Calendrier connecté', cls: 'small' }).el.addEventListener('click', e => {
      if (!e.target.closest('[data-copy]')) return;
      U.closeAll();
      open(null, { date: inst.date });
      setTimeout(() => { const t = document.querySelector('.iform [name=title]'); if (t) t.value = inst.title; }, 50);
    });
  }

  P.itemForm = { open };
})();
