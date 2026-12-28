// Rembobinage (#21) : maintenir le bouton remonte la route, le relâcher reprend la course. Story et Arcade.
// Une seule vie, en voiture comme à moto : après un accident, il reste wait secondes pour rembobiner, sinon la course est finie.
// Règle : le temps restant ne remonte jamais. Un checkpoint passé est acquis : on ne revient pas derrière lui, il ne peut donc rien donner deux fois.
'use strict';
// max = réserve en secondes de route, rendue à chaque checkpoint ; min = retour minimal ; rate = vitesse de lecture ; every = écart entre deux images de la bande (s) ; en Story, l'amélioration « Rembobinage » allonge la réserve
const REW = { max: 4, min: 1, rate: 3, every: .05, wait: 3 };
// Copie profonde de la partie : les objets partagés le restent, chaque suite de hasard garde sa position
function copyRun(o, seen = new Map()) {
  if (typeof o === 'function') return o.copy ? o.copy() : o; if (!o || typeof o !== 'object') return o; if (seen.has(o)) return seen.get(o);
  const c = Array.isArray(o) ? [] : {}; seen.set(o, c); for (const k in o) c[k] = copyRun(o[k], seen); return c;
}
const Rew = {
  tape: [], on: false, left: REW.max, ptr: null, wait: 0,
  max: () => REW.max + lvl('d') * UPS.d.step,
  reset() { this.tape = []; this.on = false; this.left = this.max(); this.ptr = null; this.acc = this.gain = 0; this.cp = this.place = null; },
  rec(dt) { // à la fin de chaque pas de course
    const g = G, place = g.sp ? 'espace' : g.sw ? 'égout' + g.sw.room : 'route';
    if (g.cp !== this.cp) { if (this.cp !== null) this.left = this.max(); this.cp = g.cp; this.place = null; }
    if (place !== this.place) { this.place = place; this.tape = []; this.t = g.t; }
    this.gain += Math.max(0, g.t - this.t); this.t = g.t; // secondes gagnées en route : elles repartent avec ce qui les a données
    if ((this.acc += dt) < REW.every) return; this.acc = 0; const { fx, bits, rings, ...run } = g;
    this.tape.push({ run: copyRun(run), gain: this.gain, head: headAcc }); if (this.tape.length > this.max() / REW.every) this.tape.shift();
  },
  ready() { return mode === 'run' && !G.sc && !G.coast && G.t > 0 && this.left >= REW.min && this.tape.length >= (G.dead ? 1 : REW.min / REW.every); }, // après un accident, même une bande très courte peut servir
  start(ptr = null) {
    if (this.on) return; if (!this.ready()) { if (mode === 'run' && !G.sc) Snd.play('no'); return; }
    if (this.fatal = !!G.dead) Snd.hush(false); this.on = true; this.ptr = ptr; this.back = this.due = 0; stopUntil = sloT = 0; G.duo = null; $('big').classList.remove('go'); $('pops').replaceChildren(); Snd.play('rewind'); sfx('act', 'ギュギュギュ', innerWidth > innerHeight ? 24 : 50, innerWidth > innerHeight ? 42 : 30, -8, false, 900); buzz([12, 20, 12, 20, 12]);
  },
  play(raw) {
    this.due += raw * REW.rate; let moved = false;
    while (this.due >= REW.every) {
      const p = this.tape.at(-1), t = p ? Math.min(G.t, G.t - (this.gain - p.gain)) : 0;
      if (t <= 0 || this.left <= 0 || this.back >= REW.min && this.ptr === null && !keys.has('KeyE')) { this.stop(); break; }
      this.tape.pop(); this.due -= REW.every; this.back += REW.every; this.left = Math.max(0, this.left - REW.every); this.gain = p.gain; moved = true;
      G = { ...p.run, fx: [], bits: [], rings: [], t, rec: G.rec, lastTick: G.lastTick }; headAcc = p.head;
    }
    if (moved) { this.t = G.t; G.tx = G.x; $('jam').firstChild.textContent = G.J ? G.J.n : 0; $('jam').classList.toggle('on', G.J?.st === 2 && G.J.n > 0); }
    trauma = Math.max(trauma, .25); U.uS.value = G.s; buildPath();
  },
  stop() { if (!this.on) return; this.on = false; this.ptr = null; this.acc = 0; if (!this.back) return; if (this.fatal) G.cleanS = G.s; lastSlo = -9; slowmo(.5); if (G.story) Story.rewound(); },
  hint: () => Rew.ready() ? device === 'key' ? 'Maintiens E pour rembobiner' : 'Maintiens ◀\uFE0E◀\uFE0E pour rembobiner' : '',
  hud() { css('rew', '--g', Math.round(this.left / this.max() * 100)); $('rew').classList.toggle('ready', this.ready()); $('rew').classList.toggle('on', this.on); },
};
{
  const b = document.getElementById('rew'); // $ n'existe qu'une fois game.js chargé
  b.addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType !== 'mouse') device = 'touch'; Rew.start(e.pointerId); });
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { if (e.pointerId === Rew.ptr) Rew.ptr = null; });
}
