'use strict';
// Micro-impulsion de mise en scène seulement à l'entrée du dernier palier.
// L'état est extérieur aux snapshots de course : le rembobinage ne réarme pas le cooldown.
const ImpulsionIII = {
  duree: .20, minimum: .55, repos: 1.5,
  fresh: () => ({ reste:0, repos:0 }),
  entree(e, avant, apres, bloque=false) {
    if (bloque || avant===3 || apres!==3 || e.repos>0) return false;
    e.reste=this.duree; e.repos=this.repos; return true;
  },
  annule(e) { e.reste=0; },
  avance(e, raw, bloque=false) {
    raw=Math.max(0,raw); e.repos=Math.max(0,e.repos-raw);
    if (bloque) this.annule(e);
    if (!raw || !e.reste) return 1;
    const d=Math.min(e.reste,raw), moyen=(e.reste-d/2)/this.duree;
    e.reste=Math.max(0,e.reste-d); if(e.reste<1e-9)e.reste=0;
    // Intégrale exacte du retour linéaire : comportement indépendant de la fréquence d'image.
    return 1-(1-this.minimum)*moyen*d/raw;
  }
};
if(typeof module!=='undefined') module.exports=ImpulsionIII;
