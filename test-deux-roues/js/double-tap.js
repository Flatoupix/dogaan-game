// Détection isolée des deux taps : coordonnées CSS et horloge monotone. down répond vrai dès le deuxième appui, pour que le doigt puisse rester posé et diriger.
'use strict';
function createDoubleTap({ maxDuration = 180, maxGap = 320, maxTravel = 12, maxSeparation = 40 } = {}) {
  let first = null, active = null;
  const near = (a, b, limit) => (a.x-b.x)**2 + (a.y-b.y)**2 <= limit**2;
  const point = e => ({ x: e.clientX, y: e.clientY });
  const reset = () => { first = active = null; };
  return {
    down(e, now) {
      // Un contact supplémentaire, une souris ou un autre geste annule la séquence.
      if (e.pointerType !== 'touch' || e.isPrimary === false || active) { reset(); return false; }
      const p = point(e);
      if (first && (now-first.at > maxGap || now < first.at || !near(first,p,maxSeparation))) first = null;
      active = { ...p, id:e.pointerId, at:now, valid:true, second:!!first };
      return active.second;
    },
    move(e) {
      if (active && e.pointerId === active.id && !near(active,point(e),maxTravel)) {
        active.valid = false;
        first = null;
      }
    },
    up(e, now) {
      if (!active || e.pointerId !== active.id) return;
      const tap = active, p = point(e); active = null;
      if (!tap.valid || now-tap.at > maxDuration || now < tap.at || !near(tap,p,maxTravel)) { first = null; return; }
      first = tap.second ? null : { ...p, at:now };
    },
    cancel(e) { if (!e || active?.id === e.pointerId) reset(); },
    reset
  };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { createDoubleTap };
