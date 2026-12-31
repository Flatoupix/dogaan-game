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
    ['cp5', 1, 'En chemin', 'Atteins le checkpoint 5 en Histoire', 5, s => s.story?.cp],
    ['arcade100k', 1, 'À battre', 'Marque 100 000 points en Arcade', 100000, s => s.best],
    ['pages4', 2, 'Premières pages', 'Découvre 4 planches', 4, s => s.story?.h?.v],
    ['pages16', 2, 'Collection complète', 'Découvre toutes les planches', 16, s => s.story?.h?.v],
    ['storyEnd', 3, 'Jusqu’au bout', 'Termine l’histoire', 1, s => s.story?.h?.end, true]
  ].map(([id, groupe, titre, description, but, mesure, secret = false]) => ({ id, groupe, titre, description, but, mesure, secret }));
  const ids = new Set(catalogue.map(x => x.id));
  const liste = x => [...new Set(Array.isArray(x) ? x.filter(id => ids.has(id)) : [])];
  function normalise(o) {
    const acquis = liste(o?.acquis);
    return { acquis, nouveaux: liste(o?.nouveaux).filter(id => acquis.includes(id)), near: n(o?.near), dogaan: n(o?.dogaan), mult: n(o?.mult), top: n(o?.top) };
  }
  function actualise(s) {
    const a = s.succes = normalise(s.succes), nouveaux = [];
    for (const e of catalogue) if (!a.acquis.includes(e.id) && n(e.mesure(s, a)) >= e.but) {
      a.acquis.push(e.id); a.nouveaux.push(e.id); nouveaux.push(e);
    }
    return nouveaux;
  }
  function collecte(s, g) {
    if (!g || g.demo || g.counted) return;
    const a = s.succes = normalise(s.succes), st = g.st || {};
    a.near = n(a.near + n(st.near)); a.dogaan = n(a.dogaan + n(st.dogaan));
    a.mult = Math.max(a.mult, n(st.maxMult)); a.top = Math.max(a.top, n(st.top));
  }
  function lignes(s) {
    const a = normalise(s.succes);
    return catalogue.map(e => {
      const acquis = a.acquis.includes(e.id), secret = e.secret && !acquis;
      return { id: e.id, groupe: e.groupe, titre: secret ? 'Succès secret' : e.titre, description: secret ? 'La suite se découvre en jouant' : e.description, acquis,
        nouveau: a.nouveaux.includes(e.id), secret, valeur: acquis ? e.but : Math.min(e.but, n(e.mesure(s, a))), but: e.but };
    });
  }
  return { cat, normalise, actualise, collecte, lignes, total: catalogue.length };
})();
if (typeof module !== 'undefined') module.exports = Succes;
