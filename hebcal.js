/* plann'er — calendrier juif de Paris via Hebcal (diaspora, Europe/Paris), avec cache local par année
   Convention : allumage 18 min avant le coucher du soleil (réglage Hebcal par défaut pour Paris),
   sortie de Chabbat / havdala à la tombée de la nuit (tzeit, soleil 8,5° sous l’horizon, option M=on). */
(function () {
  const P = window.P = window.P || {};
  const GEONAME = 2988507; // Paris
  const MAXAGE = 30 * 864e5;
  const H = P.hebcal = {
    convention: 'Hebcal, Paris (geonameid 2988507), diaspora, fuseau Europe/Paris — allumage 18 min avant le coucher du soleil ; sortie à la tombée de la nuit (8,5°).',
    byDate: {}, years: {}, loading: {},
    url(year) {
      return `https://www.hebcal.com/hebcal?v=1&cfg=json&maj=on&min=on&nx=on&mf=on&mod=off&ss=off&s=off&c=on&M=on&i=off&geo=geoname&geonameid=${GEONAME}&lg=fr&year=${year}`;
    },
    loadCached() {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('planner.hebcal.')) {
          try { const v = JSON.parse(localStorage.getItem(k)); this.years[v.year] = v; this.index(v); } catch (e) { /* */ }
        }
      }
    },
    index(v) {
      for (const it of v.items) {
        const d = it.date.slice(0, 10);
        const e = this.byDate[d] = this.byDate[d] || { holidays: [], candles: null, havdalah: null };
        if (it.category === 'candles') e.candles = it.date.slice(11, 16);
        else if (it.category === 'havdalah') e.havdalah = it.date.slice(11, 16);
        else if (!e.holidays.some(h => h.title === it.title)) e.holidays.push({ title: it.title, sub: it.category === 'roshchodesh' ? 'roshchodesh' : (it.subcat || 'major'), hebrew: it.hebrew });
      }
    },
    async ensure(year, force) {
      const c = this.years[year];
      if (!force && c && Date.now() - c.fetchedAt < MAXAGE) return;
      if (this.loading[year]) return this.loading[year];
      if (!navigator.onLine && c) return;
      this.loading[year] = (async () => {
        try {
          const r = await fetch(this.url(year));
          if (!r.ok) throw new Error('Hebcal ' + r.status);
          const j = await r.json();
          const v = { year, fetchedAt: Date.now(), items: (j.items || []).map(x => ({ title: x.title, date: x.date, category: x.category, subcat: x.subcat, hebrew: x.hebrew })) };
          // on retire l'ancienne indexation de l'année avant de réindexer
          Object.keys(this.byDate).forEach(d => { if (d.startsWith(year + '-')) delete this.byDate[d]; });
          this.years[year] = v; this.index(v);
          try { localStorage.setItem('planner.hebcal.' + year, JSON.stringify(v)); } catch (e) { /* */ }
          P.store && P.store.emit('hebcal');
        } catch (e) { console.warn('Hebcal indisponible', e.message); }
        finally { delete this.loading[year]; }
      })();
      return this.loading[year];
    },
    day(d) {
      const y = +d.slice(0, 4);
      if (!this.years[y] && !this.loading[y]) this.ensure(y);
      return this.byDate[d] || null;
    },
  };
  H.loadCached();
})();
