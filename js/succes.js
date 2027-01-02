// Succès globaux, indépendants des missions et de l'économie. Les compteurs de course
// vivent dans G.st (donc sont rembobinés), puis sont déposés une fois au résultat.
'use strict';
const Succes = (() => {
  const cat = ['Conduite', 'Progression', 'Collection', 'Histoire'];
  const n = x => Number.isFinite(x) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(x))) : 0;
  const catalogue = [
    ['near10', 0, 'Au millimètre', 'Frôle 10 véhicules au total', 10, (s, a) => a.near],
    ['near100', 0, 'L’art du slalom', 'Frôle 100 véhicules au total', 100, (s, a) => a.near],
    ['mult5', 0, 'Enchaînement', 'Atteins un multiplicateur ×5', 5, (s, a) => a.mult],
    ['speed250', 0, 'Plein gaz', 'Atteins 250 km/h', 250, (s, a) => a.top],
    ['dog1', 0, 'DOGAAN !', 'Active DOGAAN une fois', 1, (s, a) => a.dogaan],
    ['dog10', 0, 'Hors limites', 'Active DOGAAN 10 fois', 10, (s, a) => a.dogaan],
    ['runs5', 1, 'Sur la route', 'Termine 5 courses', 5, s => s.runs],
    ['runs20', 1, 'Persévérance', 'Termine 20 courses', 20, s => s.runs],
    ['arcade100k', 1, 'À battre', 'Marque 100 000 points en Arcade', 100000, s => s.best],
  
  ].map(([id, groupe, titre, description, but, mesure, secret = false]) => ({ id, groupe, titre, description, but, mesure, secret }));
  // Conserver les identifiants historiques même dans le paquet gratuit, qui ne contient pas leurs objectifs.
  const storyIds = new Set(['cp5', 'pages4', 'pages16', 'storyEnd']);
  const ids = new Set([...catalogue.map(x => x.id), ...storyIds]);
  const visibles = (arcade = false) => catalogue.filter(e => !arcade || !storyIds.has(e.id));
  const liste = x => [...new Set(Array.isArray(x) ? x.filter(id => ids.has(id)) : [])];
  function normalise(o) {
    const acquis = liste(o?.acquis);
    return { acquis, nouveaux: liste(o?.nouveaux).filter(id => acquis.includes(id)), near: n(o?.near), dogaan: n(o?.dogaan), mult: n(o?.mult), top: n(o?.top) };
  }
  function actualise(s, arcade = false) {
    const a = s.succes = normalise(s.succes), nouveaux = [];
    for (const e of visibles(arcade)) if (!a.acquis.includes(e.id) && n(e.mesure(s, a)) >= e.but) {
      a.acquis.push(e.id); a.nouveaux.push(e.id); nouveaux.push(e);
    }
    return nouveaux;
  }
  function collecte(s, g) {
    if (!g || g.demo || g.defi || g.counted || g.succesCompte) return;
    g.succesCompte = true;
    const a = s.succes = normalise(s.succes), st = g.st || {};
    a.near = n(a.near + n(st.near)); a.dogaan = n(a.dogaan + n(st.dogaan));
    a.mult = Math.max(a.mult, n(st.maxMult)); a.top = Math.max(a.top, n(st.top));
  }
  function lignes(s, arcade = false) {
    const a = normalise(s.succes);
    return visibles(arcade).map(e => {
      const acquis = a.acquis.includes(e.id), secret = e.secret && !acquis;
      return { id: e.id, groupe: e.groupe, titre: secret ? 'Succès secret' : e.titre, description: secret ? 'La suite se découvre en jouant' : e.description, acquis,
        nouveau: a.nouveaux.includes(e.id), secret, valeur: acquis ? e.but : Math.min(e.but, n(e.mesure(s, a))), but: e.but };
    });
  }
  function consultes(s, arcade = false) {
    const a = s.succes = normalise(s.succes);
    const vus = new Set(visibles(arcade).map(e => e.id));
    a.nouveaux = a.nouveaux.filter(id => !vus.has(id));
  }
  return { cat, normalise, actualise, collecte, lignes, consultes, total: catalogue.length };
})();
if (typeof module !== 'undefined') module.exports = Succes;
