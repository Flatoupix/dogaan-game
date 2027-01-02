// Contre-braquage : trois phases alternées avec transfert de masse, jamais une simple succession de taps.
// Tout l'état physique appartient à la course, donc au rembobinage.
'use strict';
const DEUX_ROUES = Object.freeze({
  duree:2.4, dureeMax:5.5, consoTurbo:.35, montee:.18, descente:.95, relance:1.55,
  angle:.62, perte:.26, perteTurbo:.12, repos:1.4, vitesse:82, maintien:68,
  // Deux transferts complets (temps, distance en mètres, vitesse latérale en m/s),
  // puis une impulsion confirmée par le retour de la caisse.
  fenetre:1.55, pause:.25, phase:.10, distance:.55, pic:6, impulsion:.075, distanceFinale:.12, vitesseFinale:3.5,
  seuilDoigt:.10, tenueDoigt:.055
});
const DeuxRoues = {
  fresh: () => ({ dir:0, age:0, phase:0, n:0, dist:0, peak:0, idle:0, rest:0, tilt:0, side:0, elapsed:0, ageTilt:0, stabilise:0, retour:0, retourAngle:0, turboN:0, target:null, touchDir:0, touchTime:0, seen:false }),
  reset(d) { d.dir=d.n=d.age=d.phase=d.dist=d.peak=d.idle=d.touchDir=d.touchTime=0; d.target=null; },
  allowed(g, live, moto) {
    return live && !moto && !g.rush && !g.dead && !g.sc && !g.coast && !g.wr && !g.sw && !g.sp && !g.hang && !g.fly && !g.duo && !g.dg && !g.pw.hyper && !g.inv && !g.safe && g.y<=.01 && g.vy<=0 && g.v>=(g.deuxRoues?.elapsed>0 ? DEUX_ROUES.maintien : DEUX_ROUES.vitesse);
  },
  intent(d, dir, target, dt=1/60, echelle=1) {
    // Mesurer le déplacement du doigt, jamais la cible de poursuite corrigée par le virage.
    // Conserver très brièvement son signe entre deux événements tactiles (écrans à 30–120 Hz).
    if (dir || target===null) { d.target=target; d.touchDir=d.touchTime=0; return Math.sign(dir); }
    if (d.target===null) { d.target=target; return 0; }
    const dx=(target-d.target)*echelle;
    if (Math.abs(dx)>=DEUX_ROUES.seuilDoigt) {
      d.target=target; d.touchDir=Math.sign(dx); d.touchTime=DEUX_ROUES.tenueDoigt;
    } else d.touchTime=Math.max(0,d.touchTime-dt);
    return d.touchTime>0 ? d.touchDir : 0;
  },
  repose(d) { d.elapsed=0; d.retour=DEUX_ROUES.descente; d.retourAngle=d.tilt; d.turboN=0; this.reset(d); },
  step(d, dt, dir, vx, allowed, turbo=0, stop=false) {
    d.rest=Math.max(0,d.rest-dt);
    const H=DEUX_ROUES;
    if (stop) { this.reset(d); d.tilt=d.elapsed=d.ageTilt=d.stabilise=d.retour=d.retourAngle=d.turboN=0; d.rest=H.repos; return false; }
    if (!allowed && d.elapsed>0) this.repose(d);
    if (d.retour>0) {
      d.retour=Math.max(0,d.retour-dt);
      const t=1-d.retour/H.descente;
      d.tilt=d.retourAngle*(1-t*t*(3-2*t)); // la caisse retombe avec son inertie, sans saut d'angle.
      if (!d.retour) { d.tilt=d.ageTilt=d.stabilise=d.retourAngle=0; d.rest=H.repos; }
      return false;
    }
    if (!allowed) { this.reset(d); return false; }
    if (d.elapsed>0) {
      d.ageTilt+=dt;
      // Une montée de palier conserve l'équilibre, même quand la réserve de la figure touche à sa fin.
      const n=Number(turbo)||0;
      if (n>d.turboN) d.elapsed=Math.max(d.elapsed,H.relance);
      d.turboN=n;
      d.stabilise+=(Number(!!n)-d.stabilise)*(1-Math.exp(-dt*12));
      d.elapsed=Math.max(0,d.elapsed-dt*(n?H.consoTurbo:1));
      d.tilt=d.side*H.angle*Math.min(1,d.ageTilt/H.montee);
      if (d.elapsed<=0 || d.ageTilt>=H.dureeMax) this.repose(d);
      return false;
    }
    if (d.rest>0) { this.reset(d); return false; }
    if (!dir) {
      d.age+=dt; d.idle+=dt;
      if (d.idle>H.pause || d.age>H.fenetre) this.reset(d);
      return false;
    }
    d.idle=0;
    if (d.age+dt>H.fenetre) this.reset(d);
    if (dir!==d.dir) {
      // Un contre-braquage franc reste valable si la vitesse est déjà retombée au moment du changement.
      const qualified=d.dir && d.phase+1e-9>=H.phase && d.dist>=H.distance && d.peak>=H.pic;
      d.n=qualified ? d.n+1 : 0; d.dir=dir; d.phase=d.dist=d.peak=0;
      if (!d.n) d.age=0;
    }
    d.age+=dt; d.phase+=dt;
    const speed=Math.max(0,vx*dir);
    d.dist+=speed*dt; d.peak=Math.max(d.peak,speed);
    // Le troisième ordre ne suffit pas : la caisse doit réellement repartir de l'autre côté.
    if (d.n>=2 && d.phase+1e-9>=H.impulsion && d.dist>=H.distanceFinale && speed>=H.vitesseFinale) {
      d.elapsed=H.duree; d.ageTilt=d.stabilise=0; d.turboN=Number(turbo)||0;
      // Sur la rotation Z du modèle, un angle positif lève les roues droites.
      // Dernier braquage à droite => appui à droite, roues gauches en l'air.
      d.side=-dir; d.seen=true; this.reset(d); return true;
    }
    return false;
  },
  active: d=>!!d && Math.abs(d.tilt)>.32,
  // Réduit progressivement l'empreinte latérale de la caisse tant qu'elle est inclinée.
  // À pleine inclinaison, 24 % de marge, mais un contact au centre reste fatal.
  halfWidth(d, normal=.92) {
    const t=Math.min(1,Math.abs(d?.tilt || 0)/DEUX_ROUES.angle);
    return normal*(1-.24*t*t);
  },
  grip: d=>1-(d?Math.abs(d.tilt)/DEUX_ROUES.angle*(DEUX_ROUES.perte+(DEUX_ROUES.perteTurbo-DEUX_ROUES.perte)*(d.stabilise||0)):0),
  pose(d, roll) {
    if(!d || !d.tilt) return [roll,0];
    const a=roll*(1-Math.abs(d.tilt)/.62)+d.tilt;
    // Les moyeux sont à ±.99 m, .36 m du sol ; la roue basse reste en appui.
    return [a, Math.max(0, .99*Math.abs(Math.sin(a))+.36*(1-Math.cos(a)))];
  },
  near(d, gap, safe) { return this.active(d) && !d.retour && !safe && gap>=0 && gap<.7; },
};
if (typeof module!=='undefined') module.exports={DeuxRoues, DEUX_ROUES};
