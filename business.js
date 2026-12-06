/* plann'er — onglet Business : produits, ventes, dépenses, bénéfice, graphique, tâches partagées */
(function () {
  const P = window.P = window.P || {};
  const C = window.PCore, S = P.store, U = P.ui, PL = P.planner;
  const { esc, euro } = U;
  const st = { mode: 'month' };
  let root, pendingRender = false;

  const sales = () => S.list('sales');
  const expenses = () => S.list('expenses');
  const products = () => S.list('products').sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
  const unitsSold = pid => sales().filter(s => s.productId === pid).reduce((a, s) => a + (+s.units || 0), 0);
  const saleTotal = s => (+s.units || 0) * (+s.unitPrice || 0);
  const productTasks = pid => S.list('items').filter(i => i.productId === pid);
  const pname = pid => { const p = S.data.products[pid]; return p ? p.name + (p.deleted ? ' (supprimé)' : '') : '—'; };

  function totals() {
    const rec = sales().reduce((a, s) => a + saleTotal(s), 0);
    const dep = expenses().reduce((a, e) => a + (+e.amount || 0), 0);
    return { rec, dep, ben: rec - dep };
  }
  function series() {
    const by = new Map();
    const add = (d, k, v) => { const m = d.slice(0, 7); if (!by.has(m)) by.set(m, { rec: 0, dep: 0 }); by.get(m)[k] += v; };
    sales().forEach(s => add(s.date, 'rec', saleTotal(s)));
    expenses().forEach(e => add(e.date, 'dep', +e.amount || 0));
    const now = C.parisToday().slice(0, 7);
    const keys = [...by.keys()].sort();
    let first = keys[0] && keys[0] < now ? keys[0] : now;
    let last = keys.length && keys[keys.length - 1] > now ? keys[keys.length - 1] : now;
    // au moins 6 mois affichés
    const shift = (ym, n) => { const [y, m] = ym.split('-').map(Number); return C.fmtD(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7); };
    while (monthsBetween(first, last) < 5) first = shift(first, -1);
    const months = []; for (let m = first; m <= last; m = shift(m, 1)) months.push(m);
    let cd = 0, cb = 0;
    return months.map(m => {
      const v = by.get(m) || { rec: 0, dep: 0 };
      cd += v.dep; cb += v.rec - v.dep;
      return { m, dep: v.dep, ben: v.rec - v.dep, cdep: cd, cben: cb };
    });
  }
  function monthsBetween(a, b) { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + m2 - m1; }

  function chart() {
    const data = series();
    const cum = st.mode === 'cum';
    const dep = data.map(d => cum ? d.cdep : d.dep), ben = data.map(d => cum ? d.cben : d.ben);
    const W = 340, Hh = 190, pl = 46, pr = 10, pt = 14, pb = 26;
    let max = Math.max(10, ...dep, ...ben), min = Math.min(0, ...dep, ...ben);
    const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(Math.abs(v) || 1))); return Math.ceil(v / p) * p; };
    max = nice(max); if (min < 0) min = -nice(-min);
    const x = i => pl + (data.length === 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (data.length - 1));
    const y = v => pt + (max - v) * (Hh - pt - pb) / (max - min || 1);
    const path = arr => arr.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const ticks = [max, (max + min) / 2, min].concat(min < 0 ? [0] : []);
    const lbl = v => Math.abs(v) >= 1000 ? (v / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' k€' : Math.round(v) + ' €';
    const every = Math.ceil(data.length / 6);
    return `<svg viewBox="0 0 ${W} ${Hh}" class="chart" role="img" aria-label="Dépenses et bénéfices">
      ${ticks.map(v => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'zero' : 'grid'}"/><text x="${pl - 6}" y="${y(v) + 3}" class="yl">${lbl(v)}</text>`).join('')}
      ${data.map((d, i) => i % every === 0 || i === data.length - 1 ? `<text x="${x(i)}" y="${Hh - 8}" class="xl">${U.MSHORT[+d.m.slice(5) - 1]}${d.m.endsWith('-01') || i === 0 ? ' ' + d.m.slice(2, 4) : ''}</text>` : '').join('')}
      <path d="${path(dep)}" class="l-dep"/><path d="${path(ben)}" class="l-ben"/>
      ${dep.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="3" class="p-dep"/>`).join('')}
      ${ben.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="3.4" class="p-ben"/>`).join('')}
      ${data.map((d, i) => `<rect x="${x(i) - 12}" y="${pt}" width="24" height="${Hh - pt - pb}" fill="transparent" data-pt="${i}"/>`).join('')}
    </svg><div class="chart-tip" hidden></div>`;
  }

  /* ---------- Tâches et dossiers de tâches (hors produits) ---------- */
  const lists = () => S.list('tasklists').sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const tasksOf = lid => S.list('items').filter(i => !i.productId && (lid ? i.listId === lid : (!i.listId && i.categoryId === 'cat-business')))
    .sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || ((a._t && a._t.title) || 0) - ((b._t && b._t.title) || 0));
  function taskRows(lid) {
    return tasksOf(lid).map(i => `<div class="row-item ${i.done ? 'done' : ''}" style="--c:${U.catColor(i.categoryId)}">
        <button class="check ${i.done ? 'on' : ''}" data-tcheck2="${i.id}" aria-label="Cocher"></button>
        <div class="ri-txt" data-topen2="${i.id}"><span class="ri-title">${i.priority ? '<i class="prio"></i>' : ''}${esc(i.title)}${i.warn ? ' ⚠️' : ''}</span>${i.date ? `<small>📅 ${U.fmtShort(i.date)}${i.start && i.kind === 'timed' ? ' ' + i.start : ''}</small>` : ''}</div></div>`).join('');
  }
  function tasksHTML() {
    const gen = tasksOf(null);
    return `<h4 class="section">Tâches</h4>
      <div class="card tlist"><div class="list">${taskRows(null) || '<p class="muted small">Ajoute des tâches Business qui ne dépendent d’aucun produit.</p>'}</div>
        <form class="inline addtask2" data-list=""><input name="t" placeholder="Nouvelle tâche…" maxlength="120"><button class="btn soft">Ajouter</button></form></div>
      ${lists().map(l => { const ts = tasksOf(l.id), d = ts.filter(x => x.done).length; return `<div class="card tlist" data-tl="${l.id}">
        <div class="tl-head"><b>${esc(l.name)}</b><small>${d}/${ts.length}</small><button class="icon-btn" data-tlmenu="${l.id}" aria-label="Options">⋯</button></div>
        <div class="list">${taskRows(l.id) || '<p class="muted small">Aucune tâche dans ce dossier.</p>'}</div>
        <form class="inline addtask2" data-list="${l.id}"><input name="t" placeholder="Ajouter dans « ${esc(l.name)} »…" maxlength="120"><button class="btn soft">Ajouter</button></form></div>`; }).join('')}
      <button class="btn soft block" data-b="newlist">＋ Nouveau dossier de tâches</button>`;
  }
  async function newList(cur) {
    const s = U.sheet(`<form><div class="field"><label>Nom du dossier de tâches</label><input name="n" maxlength="40" value="${esc(cur ? cur.name : '')}" placeholder="Ex. 1. Lancement de la boutique" required></div>
      <button class="btn primary block">${cur ? 'Renommer' : 'Créer'}</button></form>`, { title: cur ? 'Renommer le dossier' : 'Nouveau dossier de tâches', cls: 'small form' });
    const f = s.el.querySelector('form'); setTimeout(() => f.n.focus(), 300);
    f.addEventListener('submit', e => { e.preventDefault(); const n = f.n.value.trim(); if (!n) return;
      if (cur) S.patch('tasklists', cur.id, { name: n }); else S.put('tasklists', { id: C.uid(), name: n, createdAt: Date.now() });
      s.close(); });
  }

  function render(el) {
    root = el || root;
    const a = document.activeElement;
    if (!el && a && a.matches && a.matches('.addtask2 input') && root.contains(a) && a.value) { pendingRender = true; return; }
    pendingRender = false;
    const t = totals();
    const prods = products();
    root.innerHTML = `<header class="topbar plain"><div class="brand">Business</div></header>
      <div class="biz">
        <div class="card chart-card">
          <div class="chart-head">
            <div class="legend2"><span><i class="ben"></i>Bénéfices</span><span><i class="dep"></i>Dépenses</span></div>
            <div class="seg small">${[['month', 'Par mois'], ['cum', 'Cumul']].map(([v, l]) => `<button data-mode="${v}" class="${st.mode === v ? 'on' : ''}">${l}</button>`).join('')}</div>
          </div>
          ${chart()}
          <div class="kpis"><div><small>Recettes</small><b>${euro(t.rec)}</b></div><div><small>Dépenses</small><b>${euro(t.dep)}</b></div><div class="${t.ben < 0 ? 'neg' : 'pos'}"><small>Bénéfice</small><b>${euro(t.ben)}</b></div></div>
          <button class="btn soft block" data-b="data">Voir les données</button>
        </div>
        <div class="biz-actions"><button class="btn primary" data-b="sale">+ Vente</button><button class="btn soft" data-b="expense">+ Dépense</button><button class="btn soft" data-b="product">+ Produit</button></div>
        <h4 class="section">Produits</h4>
        <div class="products">${prods.length ? prods.map(p => {
          const tasks = productTasks(p.id), done = tasks.filter(x => x.done).length;
          return `<button class="prod card" data-p="${p.id}"><div class="prod-top"><b>${esc(p.name)}</b><span class="sold">${unitsSold(p.id)} vendu${unitsSold(p.id) > 1 ? 's' : ''}</span></div>
            <div class="prod-sub"><span>${euro(p.price)} / unité</span>${tasks.length ? `<span class="prog"><i style="width:${(done / tasks.length) * 100}%"></i></span><span>${done}/${tasks.length} tâches</span>` : '<span class="muted">Aucune tâche</span>'}</div></button>`;
        }).join('') : '<p class="muted">Crée ton premier produit avec « + Produit ».</p>'}</div>
        ${tasksHTML()}
      </div>`;
  }

  /* ---------- Fiches ---------- */
  function productSheet(pid) {
    const isNew = !pid;
    const p = pid ? S.get('products', pid) : { name: '', price: '' };
    const s = U.sheet('', { title: isNew ? 'Nouveau produit' : 'Produit', cls: 'form' });
    const draw = () => {
      const cur = pid ? S.get('products', pid) : p;
      if (!cur) { s.close(); return; }
      const tasks = pid ? productTasks(pid).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0)) : [];
      const sl = pid ? sales().filter(x => x.productId === pid).sort((a, b) => b.date.localeCompare(a.date)) : [];
      const ex = pid ? expenses().filter(x => x.productId === pid).sort((a, b) => b.date.localeCompare(a.date)) : [];
      s.el.innerHTML = `<form class="pform">
        <div class="field"><label>Nom</label><input name="name" value="${esc(cur.name)}" required maxlength="80"></div>
        <div class="field"><label>Prix unitaire (€)</label><input name="price" type="number" step="0.01" min="0" inputmode="decimal" value="${cur.price}" required></div>
        <button class="btn primary block">${isNew ? 'Créer le produit' : 'Enregistrer'}</button>
        ${!isNew ? '<p class="muted small">Modifier le prix ne change pas les ventes déjà saisies.</p>' : ''}
      </form>
      ${!isNew ? `
        <h4 class="section">Tâches pour finaliser <span class="muted">· ${unitsSold(pid)} vendus</span></h4>
        <div class="list">${tasks.map(i => `<div class="row-item ${i.done ? 'done' : ''}" style="--c:${U.catColor(i.categoryId)}">
            <button class="check ${i.done ? 'on' : ''}" data-tcheck="${i.id}"></button>
            <div class="ri-txt" data-topen="${i.id}"><span class="ri-title">${i.priority ? '<i class="prio"></i>' : ''}${esc(i.title)}${i.warn ? ' ⚠️' : ''}</span><small>${i.date ? 'Planifiée · ' + U.fmtShort(i.date) + (i.start ? ' ' + i.start : '') + (i.recurrence ? ' · répétée' : '') : 'À planifier'}</small></div>
            <button class="pill small" data-topen="${i.id}">${i.date ? 'Modifier' : 'Planifier'}</button></div>`).join('') || '<p class="muted small">Aucune tâche.</p>'}</div>
        <form class="inline addtask"><input name="t" placeholder="Nouvelle tâche…" maxlength="120"><button class="btn soft">Ajouter</button></form>
        <h4 class="section">Ventes</h4>
        <div class="list">${sl.map(x => `<button class="drow" data-sale="${x.id}"><span>${U.fmtShort(x.date)}</span><span>${x.units} × ${euro(x.unitPrice)}</span><b>${euro(saleTotal(x))}</b></button>`).join('') || '<p class="muted small">Aucune vente.</p>'}</div>
        <button class="btn soft block" data-addsale>+ Ajouter une vente</button>
        <h4 class="section">Dépenses</h4>
        <div class="list">${ex.map(x => `<button class="drow" data-exp="${x.id}"><span>${U.fmtShort(x.date)}</span><span>${esc(x.label || '')}</span><b>${euro(x.amount)}</b></button>`).join('') || '<p class="muted small">Aucune dépense.</p>'}</div>
        <button class="btn soft block" data-addexp>+ Ajouter une dépense</button>
        <button class="btn danger-soft block" data-delp>Supprimer le produit</button>` : ''}`;
    };
    draw();
    const off = S.on(draw); const c0 = s.close; s.close = () => { off(); c0(); };
    s.el.addEventListener('submit', e => {
      e.preventDefault();
      if (e.target.classList.contains('addtask')) {
        const t = e.target.t.value.trim(); if (!t) return;
        S.put('items', { id: C.uid(), title: t, categoryId: S.data.categories['cat-business'] ? 'cat-business' : null, productId: pid, date: null, kind: 'none', done: false, recurrence: null });
        return;
      }
      const name = e.target.name.value.trim(), price = Math.round(parseFloat(String(e.target.price.value).replace(',', '.')) * 100) / 100;
      if (!name || !(price >= 0)) { U.toast('Nom et prix requis.'); return; }
      if (isNew) { const r = S.put('products', { name, price, order: Date.now() }); s.close(); productSheet(r.id); }
      else { S.patch('products', pid, { name, price }); U.toast('Produit enregistré'); }
    });
    s.el.addEventListener('click', async e => {
      const tc = e.target.closest('[data-tcheck]'); if (tc) { const it = S.get('items', tc.dataset.tcheck); if (it.recurrence) { P.itemForm.open(PL.findInstance(it.id, null)); } else PL.toggleItemDone(it); return; }
      const to = e.target.closest('[data-topen]'); if (to) { const it = S.get('items', to.dataset.topen); P.itemForm.open(PL.findInstance(it.id, null), it.date ? {} : { place: true }); return; }
      const sa = e.target.closest('[data-sale]'); if (sa) { saleSheet(sa.dataset.sale); return; }
      const ex = e.target.closest('[data-exp]'); if (ex) { expenseSheet(ex.dataset.exp); return; }
      if (e.target.closest('[data-addsale]')) saleSheet(null, pid);
      if (e.target.closest('[data-addexp]')) expenseSheet(null, pid);
      if (e.target.closest('[data-delp]')) {
        if (await U.confirmBox('Supprimer le produit ?', 'Ses ventes et dépenses restent dans les totaux et le tableau. Ses tâches restent dans le planning.', 'Supprimer')) { S.remove('products', pid); s.close(); }
      }
    });
  }

  function productOptions(sel) {
    const list = products();
    if (sel && !list.find(p => p.id === sel) && S.data.products[sel]) list.push(S.data.products[sel]);
    return list.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}${p.deleted ? ' (supprimé)' : ''}</option>`).join('');
  }
  function saleSheet(id, pid) {
    const cur = id ? S.get('sales', id) : null;
    if (!products().length && !cur) { U.toast('Crée d’abord un produit.'); return; }
    pid = cur ? cur.productId : (pid || products()[0].id);
    const s = U.sheet(`<form>
      <div class="field"><label>Produit</label><select name="p">${productOptions(pid)}</select></div>
      <div class="grid2"><div class="field"><label>Unités vendues</label><input name="u" type="number" min="1" step="1" inputmode="numeric" value="${cur ? cur.units : 1}" required></div>
      <div class="field"><label>Date</label><input name="d" type="date" value="${cur ? cur.date : C.parisToday()}" required></div></div>
      <p class="muted small total"></p>
      <button class="btn primary block">${cur ? 'Enregistrer' : 'Ajouter la vente'}</button>
      ${cur ? '<button type="button" class="btn danger-soft block" data-del>Supprimer cette vente</button>' : ''}</form>`, { title: cur ? 'Vente' : 'Nouvelle vente', cls: 'small form' });
    const f = s.el.querySelector('form');
    const price = () => cur && f.p.value === cur.productId ? cur.unitPrice : (S.data.products[f.p.value] || {}).price || 0;
    const upd = () => { f.querySelector('.total').textContent = `${f.u.value || 0} × ${euro(price())} = ${euro((+f.u.value || 0) * price())}${cur && f.p.value === cur.productId ? ' (prix au moment de la vente)' : ''}`; };
    f.addEventListener('input', upd); upd();
    f.addEventListener('submit', e => {
      e.preventDefault();
      const units = Math.max(1, Math.round(+f.u.value || 0));
      S.put('sales', Object.assign({}, cur ? S.stripMeta(cur) : { id: C.uid() }, { productId: f.p.value, units, date: f.d.value, unitPrice: price() }));
      U.toast(cur ? 'Vente corrigée' : `Vente ajoutée : ${euro(units * price())}`); s.close();
    });
    const del = f.querySelector('[data-del]');
    if (del) del.onclick = async () => { if (await U.confirmBox('Supprimer cette vente ?', '', 'Supprimer')) { S.remove('sales', id); s.close(); } };
  }
  function expenseSheet(id, pid) {
    const cur = id ? S.get('expenses', id) : null;
    if (!products().length && !cur) { U.toast('Crée d’abord un produit.'); return; }
    pid = cur ? cur.productId : (pid || products()[0].id);
    const s = U.sheet(`<form>
      <div class="field"><label>Produit</label><select name="p">${productOptions(pid)}</select></div>
      <div class="grid2"><div class="field"><label>Montant (€)</label><input name="a" type="number" step="0.01" min="0" inputmode="decimal" value="${cur ? cur.amount : ''}" required></div>
      <div class="field"><label>Date</label><input name="d" type="date" value="${cur ? cur.date : C.parisToday()}" required></div></div>
      <div class="field"><label>Libellé (facultatif)</label><input name="l" value="${esc(cur ? cur.label || '' : '')}" maxlength="80" placeholder="Ex. matériel, emballages…"></div>
      <button class="btn primary block">${cur ? 'Enregistrer' : 'Ajouter la dépense'}</button>
      ${cur ? '<button type="button" class="btn danger-soft block" data-del>Supprimer cette dépense</button>' : ''}</form>`, { title: cur ? 'Dépense' : 'Nouvelle dépense', cls: 'small form' });
    const f = s.el.querySelector('form');
    f.addEventListener('submit', e => {
      e.preventDefault();
      const amount = Math.round(parseFloat(String(f.a.value).replace(',', '.')) * 100) / 100;
      if (!(amount >= 0)) return;
      S.put('expenses', Object.assign({}, cur ? S.stripMeta(cur) : { id: C.uid() }, { productId: f.p.value, amount, date: f.d.value, label: f.l.value.trim() || null }));
      U.toast(cur ? 'Dépense corrigée' : 'Dépense ajoutée'); s.close();
    });
    const del = f.querySelector('[data-del]');
    if (del) del.onclick = async () => { if (await U.confirmBox('Supprimer cette dépense ?', '', 'Supprimer')) { S.remove('expenses', id); s.close(); } };
  }
  function dataSheet() {
    const s = U.sheet('', { title: 'Données du graphique', full: true });
    const draw = () => {
      const rows = sales().map(x => ({ t: 'Vente', id: x.id, d: x.date, p: x.productId, det: `${x.units} × ${euro(x.unitPrice)}`, v: saleTotal(x) }))
        .concat(expenses().map(x => ({ t: 'Dépense', id: x.id, d: x.date, p: x.productId, det: x.label || '', v: -(+x.amount || 0) })))
        .sort((a, b) => b.d.localeCompare(a.d));
      const t = totals();
      s.el.innerHTML = `<p class="muted small">Bénéfice = recettes (unités × prix unitaire au moment de la vente) − dépenses saisies. Touche une ligne pour la corriger.</p>
        <div class="table-wrap"><table class="dtable"><thead><tr><th>Date</th><th class="ty">Type</th><th>Produit</th><th>Détail</th><th class="r">Montant</th></tr></thead>
        <tbody>${rows.map(r => `<tr data-row="${r.t}|${r.id}"><td>${r.d.split('-').reverse().join('/')}</td><td class="ty"><span class="tag ${r.t === 'Vente' ? 'v' : 'd'}">${r.t}</span></td><td>${esc(pname(r.p))}</td><td>${esc(r.det)}</td><td class="r ${r.v < 0 ? 'neg' : 'posv'}">${euro(r.v)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Aucune donnée.</td></tr>'}</tbody>
        <tfoot><tr><td colspan="4" class="cs">Recettes</td><td class="r">${euro(t.rec)}</td></tr><tr><td colspan="4" class="cs">Dépenses</td><td class="r neg">${euro(-t.dep)}</td></tr><tr><td colspan="4" class="cs"><b>Bénéfice</b></td><td class="r"><b>${euro(t.ben)}</b></td></tr></tfoot></table></div>`;
    };
    draw();
    const off = S.on(draw); const c0 = s.close; s.close = () => { off(); c0(); };
    s.el.addEventListener('click', e => {
      const r = e.target.closest('[data-row]'); if (!r) return;
      const [t, id] = r.dataset.row.split('|');
      t === 'Vente' ? saleSheet(id) : expenseSheet(id);
    });
  }

  function bind(el) {
    el.addEventListener('click', e => {
      const m = e.target.closest('[data-mode]'); if (m) { st.mode = m.dataset.mode; render(); return; }
      const pt = e.target.closest('[data-pt]');
      if (pt) {
        const d = series()[+pt.dataset.pt], tip = el.querySelector('.chart-tip');
        const cum = st.mode === 'cum';
        tip.hidden = false;
        tip.innerHTML = `<b>${U.cap(U.MONTHS[+d.m.slice(5) - 1])} ${d.m.slice(0, 4)}${cum ? ' (cumul)' : ''}</b> · Bénéfices ${euro(cum ? d.cben : d.ben)} · Dépenses ${euro(cum ? d.cdep : d.dep)}`;
        return;
      }
      const tc = e.target.closest('[data-tcheck2]'); if (tc) { const it = S.get('items', tc.dataset.tcheck2); if (it.recurrence) P.itemForm.open(PL.findInstance(it.id, null)); else PL.toggleItemDone(it); return; }
      const to = e.target.closest('[data-topen2]'); if (to) { const it = S.get('items', to.dataset.topen2); P.itemForm.open(PL.findInstance(it.id, null)); return; }
      const tm = e.target.closest('[data-tlmenu]');
      if (tm) {
        const l = S.get('tasklists', tm.dataset.tlmenu);
        U.choice(l.name, [{ label: 'Renommer', value: 'rename', primary: true }, { label: 'Supprimer le dossier et ses tâches', value: 'del', danger: true }, { label: 'Annuler', value: null }]).then(async v => {
          if (v === 'rename') newList(l);
          if (v === 'del' && await U.confirmBox('Supprimer « ' + l.name + ' » ?', 'Les tâches de ce dossier seront aussi supprimées (et retirées du planning).', 'Supprimer')) {
            tasksOf(l.id).forEach(i => S.remove('items', i.id)); S.remove('tasklists', l.id);
          }
        });
        return;
      }
      const p = e.target.closest('[data-p]'); if (p) { productSheet(p.dataset.p); return; }
      const b = e.target.closest('[data-b]'); if (!b) return;
      ({ data: dataSheet, sale: () => saleSheet(), expense: () => expenseSheet(), product: () => productSheet(), newlist: () => newList() })[b.dataset.b]();
    });
    el.addEventListener('submit', e => {
      const f = e.target.closest('.addtask2'); if (!f) return;
      e.preventDefault();
      const t = f.t.value.trim(); if (!t) return;
      f.t.value = '';
      S.put('items', { id: C.uid(), title: t, categoryId: S.data.categories['cat-business'] ? 'cat-business' : null, listId: f.dataset.list || null, productId: null, date: null, kind: 'none', done: false, recurrence: null });
    });
    el.addEventListener('focusout', () => setTimeout(() => { if (pendingRender) render(); }, 50));
  }
  let bound = false;
  P.business = { mount(el) { if (!bound) { bind(el); bound = true; } render(el); }, render: () => root && render() , totals, series };
})();
