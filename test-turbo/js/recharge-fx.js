// Retours visuels des ressources réellement obtenues : aucune modification des règles ou de la bande de retour.
'use strict';
function creerRechargeFX(doc) {
  const routes = { turbo: '#nrj > i', temps: '#temps > i', chrono: '#time' };
  const tailles = { turbo: 4, temps: 1, chrono: .3 };
  const attente = new Map(), derniere = new Map(), plafond = 28;
  const couche = () => doc.getElementById('rechargeFX');
  const efface = () => { attente.clear(); derniere.clear(); const e = couche(); if (e?.children.length) e.replaceChildren(); };
  function ajoute(type, gain, cote = 0) {
    if (!Object.hasOwn(routes,type) || !Number.isFinite(gain) || gain <= 0) return;
    const ancien = attente.get(type);
    attente.set(type, { gain: (ancien?.gain || 0) + gain, cote });
  }
  function affiche(now, origine, { reduit = false, leger = false } = {}) {
    const parent = couche(); if (!parent || reduit) { if (parent) efface(); return; }
    for (const [type, req] of attente) {
      // Une rafale d'éclats ramassés est fusionnée, et l'ensemble reste léger en ville.
      if (now - (derniere.get(type) ?? -Infinity) < 110) continue;
      attente.delete(type); const cible = doc.querySelector(routes[type]);
      if (!cible) continue;
      const r = cible.getBoundingClientRect(), a = origine(req.cote);
      if (r.width <= 0 || r.height <= 0 || !Number.isFinite(a.x + a.y)) continue;
      derniere.set(type, now);
      const n = Math.min(plafond - parent.children.length, leger ? 4 : 9, Math.max(2, Math.ceil(req.gain / tailles[type]) + 1));
      const x = r.x + r.width * .55, y = r.y + r.height * .5;
      for (let i = 0; i < n; i++) {
        const d = doc.createElement('i'); d.className = 'recharge-particule ' + type;
        // Gerbe légèrement divergente au départ, puis toutes les pointes rejoignent la vraie jauge.
        const s = i - (n - 1) / 2, dx = x - a.x, dy = y - a.y;
        d.style.left = a.x + 'px'; d.style.top = a.y + 'px';
        d.style.setProperty('--dx', dx + 'px'); d.style.setProperty('--dy', dy + 'px');
        d.style.setProperty('--mx', (dx * .18 + s * 12) + 'px');
        d.style.setProperty('--my', (dy * .20 - 19 - Math.abs(s) * 2) + 'px');
        d.style.setProperty('--delai', i * 18 + 'ms');
        d.style.setProperty('--duree', (340 + (i % 3) * 35) + 'ms');
        d.addEventListener('animationend', () => d.remove(), { once: true });
        parent.append(d);
      }
    }
  }
  return { ajoute, affiche, efface };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { creerRechargeFX };
