// Prototype #98 : la commande choisit un niveau ; la vraie vitesse, et non le ralenti, fixe le bonus.
'use strict';
const TURBO = Object.freeze([
  { v: 0, cout: 0, mini: 0 },
  { v: 19, cout: 12, mini: 12 },
  { v: 55, cout: 25, mini: 18 },
  { v: 85, cout: 43, mini: 25 }
]);
const Turbo = {
  niveau(g) { return g.latch ? Math.min(3, Math.max(1, g.turboLevel || 1)) : 0; },
  coupe(g) { g.latch = false; g.turboLevel = g.boostT = 0; g.boost = false; },
  cycle(g, baisse = false) {
    if (!g || g.dead || g.sc || g.coast || g.hang || g.fly || g.wr) return false;
    const avant = this.niveau(g), n = baisse ? Math.max(0, avant - 1) : (avant + 1) % 4;
    if (!n) { this.coupe(g); return true; }
    if (n > avant && g.energy < TURBO[n].mini && !(g.free > 0)) { if (avant) { this.coupe(g); return true; } return false; }
    g.latch = true; g.turboLevel = n; return true;
  },
  // Prototype #112 : une réserve importante, mais aucun supplément de coût ; le III garde son coût par seconde.
  direct(g) {
    if (!g || g.dead || g.sc || g.coast || g.hang || g.fly || g.wr || this.niveau(g) === 3 || g.energy < 75) return false;
    g.latch = true; g.turboLevel = 3; return true;
  },
  gesteFort(dy, trajetX, duree) { return dy <= -100 && trajetX <= -dy * .28 && duree > 0 && duree <= 160; },
  avance(g, dt, hyper) {
    const n = this.niveau(g);
    if (!n || g.coast || g.hang || g.fly || g.wr) { this.coupe(g); return 0; }
    if (!hyper) {
      // Le cadeau « Turbo plein » conserve ses trois secondes, quel que soit le rapport.
      const cadeau = Math.min(dt, Math.max(0, g.free || 0)); g.free = Math.max(0, (g.free || 0) - cadeau);
      g.energy = Math.max(0, g.energy - TURBO[n].cout * (dt - cadeau));
      if (g.energy <= 0 && !g.free) { this.coupe(g); return 0; }
    }
    g.boostT = (g.boostT || 0) + dt; return n;
  },
  vitesse(n, hyper) { return hyper ? Math.min(TURBO[n].v, 38) : TURBO[n].v; },
  risque(v) { return 1 + .75 * Math.max(0, Math.min(1, (v * 1.6 - 150) / 130)); }
};
if (typeof module !== 'undefined' && module.exports) module.exports = { Turbo, TURBO };
