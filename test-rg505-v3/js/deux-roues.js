// Contre-braquage : trois vrais changements de direction, jamais une simple succession de taps.
// Tout l'état physique appartient à la course, donc au rembobinage.
'use strict';
const DEUX_ROUES = Object.freeze({ duree:2.4, dureeMax:5.5, consoTurbo:.35, montee:.18, descente:.95, relance:1.55, angle:.62, perte:.26, perteTurbo:.12, repos:1.4, vitesse:82, maintien:68 });
const DeuxRoues = {
  fresh: () => ({ dir:0, age:0, n:0, dist:0, peak:0, idle:0, rest:0, tilt:0, side:0, elapsed:0, ageTilt:0, stabilise:0, retour:0, retourAngle:0, turboN:0, target:null, seen:false }),
  reset(d) { d.dir=d.n=d.age=d.dist=d.peak=d.idle=0; d.target=null; },
  allowed(g, live, moto) {
    return live && !moto && !g.rush && !g.dead && !g.sc && !g.coast && !g.wr && !g.sw && !g.sp && !g.hang && !g.fly && !g.duo && !g.dg && !g.pw.hyper && !g.inv && !g.safe && g.y<=.01 && g.vy<=0 && g.v>=(g.deuxRoues?.elapsed>0 ? DEUX_ROUES.maintien : DEUX_ROUES.vitesse);
  },
  intent(d, dir, target) {
    const dx=d.target===null || target===null ? 0 : target-d.target; d.target=target;
    // Le doigt doit réellement se déplacer : le retard de la caisse ne crée pas de faux geste.
    return dir || (Math.abs(dx)>.10 ? Math.sign(dx) : 0);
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
    d.age+=dt;
    if (!dir) { d.idle+=dt; if(d.idle>.25) this.reset(d); }
    else d.idle=0;
    if(d.age>1.55) this.reset(d);
    if(dir && dir!==d.dir) {
      const qualified=d.dir && d.dist>.55 && d.peak>=6 && vx*d.dir>=3.5;
      d.n=qualified ? d.n+1 : 0; d.dir=dir; d.dist=d.peak=0;
      if(!d.n) d.age=0;
      if(d.n>=2) { d.elapsed=DEUX_ROUES.duree; d.ageTilt=d.stabilise=0; d.turboN=Number(turbo)||0; d.side=dir; d.seen=true; this.reset(d); return true; }
    }
    if (d.dir && (!dir || dir===d.dir)) { const speed=Math.max(0,vx*d.dir); d.dist+=speed*dt; d.peak=Math.max(d.peak,speed); }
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
