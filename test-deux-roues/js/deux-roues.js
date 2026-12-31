// Contre-braquage : trois vrais changements de direction, jamais une simple succession de taps.
// Tout l'état physique appartient à la course, donc au rembobinage.
'use strict';
const DeuxRoues = {
  fresh: () => ({ dir:0, age:0, n:0, dist:0, peak:0, idle:0, rest:0, tilt:0, side:0, elapsed:0, target:null, seen:false }),
  reset(d) { d.dir=d.n=d.age=d.dist=d.peak=d.idle=0; d.target=null; },
  allowed(g, live, moto) {
    return live && !moto && !g.rush && !g.dead && !g.sc && !g.coast && !g.wr && !g.sw && !g.sp && !g.hang && !g.fly && !g.duo && !g.dg && !g.pw.hyper && !g.inv && !g.safe && g.y<=.01 && g.vy<=0 && g.v>=82;
  },
  intent(d, dir, target) {
    const dx=d.target===null || target===null ? 0 : target-d.target; d.target=target;
    // Le doigt doit réellement se déplacer : le retard de la caisse ne crée pas de faux geste.
    return dir || (Math.abs(dx)>.10 ? Math.sign(dx) : 0);
  },
  step(d, dt, dir, vx, allowed) {
    d.rest=Math.max(0,d.rest-dt);
    if (!allowed) { this.reset(d); d.tilt=0; d.elapsed=0; return false; }
    if (d.elapsed>0) {
      d.elapsed=Math.max(0,d.elapsed-dt);
      d.tilt=d.side*.62*Math.min(1,(.96-d.elapsed)/.14,d.elapsed/.25);
      if (!d.elapsed) this.reset(d);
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
      if(d.n>=2) { d.elapsed=.96; d.side=dir; d.rest=2.35; d.seen=true; this.reset(d); return true; }
    }
    if (d.dir && (!dir || dir===d.dir)) { const speed=Math.max(0,vx*d.dir); d.dist+=speed*dt; d.peak=Math.max(d.peak,speed); }
    return false;
  },
  active: d=>!!d && Math.abs(d.tilt)>.32,
  // Le rayon de collision habituel reste conservateur : pas de traversée artificielle.
  grip: d=>1-(d?Math.abs(d.tilt)/.62*.26:0),
  pose(d, roll) {
    if(!d || !d.tilt) return [roll,0];
    const a=roll*(1-Math.abs(d.tilt)/.62)+d.tilt;
    // Les moyeux sont à ±.99 m, .36 m du sol ; la roue basse reste en appui.
    return [a, Math.max(0, .99*Math.abs(Math.sin(a))+.36*(1-Math.cos(a)))];
  },
  near(d, gap, safe) { return this.active(d) && !safe && gap>=0 && gap<.7; },
};
if (typeof module!=='undefined') module.exports={DeuxRoues};
