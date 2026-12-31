// Rembobinage (#21) : maintenir le bouton (ou le doigt après un glisser vers le bas) remonte la route, le relâcher reprend la course. Story et Arcade.
// Une seule vie, en voiture comme à moto : après un accident, il reste wait secondes pour rembobiner, sinon la course est finie.
// La jauge TEMPS (left) sert aussi au ralenti : il la vide sans jamais entamer min, un rembobinage reste donc toujours possible après lui.
// Règle : le temps restant ne remonte jamais. Un checkpoint passé est acquis : on ne revient pas derrière lui, il ne peut donc rien donner deux fois.
'use strict';
// max = réserve en secondes de route, rendue à chaque checkpoint ; min = retour minimal ; rate = vitesse de lecture ; every = écart entre deux images de la bande (s) ; en Story, l'amélioration « Rembobinage » allonge la réserve
// hold = l'accident se voit au moins ce temps, un appui plus tôt est retenu ; crash = durée de l'accident repassé à l'envers, sans coût de réserve ; ramp = mise en route du retour (s)
// slo = allure du temps pendant le ralenti ; cost = réserve dépensée par seconde réelle de ralenti
const REW = { max: 4, min: 1, rate: 1, every: .05, wait: 3, hold: .6, crash: .8, ramp: .7, slo: .4, cost: .75 };
// Copie profonde de la partie : les objets partagés le restent, chaque suite de hasard garde sa position
function copyRun(o, seen = new Map()) {
  if (typeof o === 'function') return o.copy ? o.copy() : o; if (!o || typeof o !== 'object') return o; if (seen.has(o)) return seen.get(o);
  const c = Array.isArray(o) ? [] : {}; seen.set(o, c); for (const k in o) c[k] = copyRun(o[k], seen); return c;
}
const Rew = {
  tape: [], wreck: [], on: false, ask: false, left: REW.max, ptr: null, wait: 0, slo: false, sloK: 1,
  max: () => REW.max + lvl('d') * UPS.d.step,
  reset() { this.tape = []; this.wreck = []; this.on = this.ask = this.slo = false; this.sloK = 1; this.left = this.max(); this.ptr = null; this.off = this.acc = this.gain = 0; this.cp = this.place = null; },
  rec(dt) { // à la fin de chaque pas de course
    const g = G, place = g.sp ? 'espace' : g.sw ? 'égout' + g.sw.room : 'route';
    if (g.cp !== this.cp) { if (this.cp !== null) { const avant = this.left; this.left = this.max(); rechargeVisuelle('temps', this.left - avant); } this.cp = g.cp; this.place = null; }
    if (place !== this.place) { this.place = place; this.tape = []; this.t = g.t; }
    this.gain += Math.max(0, g.t - this.t); this.t = g.t; // secondes gagnées en route : elles repartent avec ce qui les a données
    if ((this.acc += dt) < REW.every) return; this.tape.push(this.snap(this.acc)); this.acc = 0; if (this.tape.length > this.max() / REW.every) this.tape.shift();
  },
  snap(d) { const { fx, bits, rings, ...run } = G; return { run: copyRun(run), d, gain: this.gain, head: headAcc }; }, // d = temps écoulé depuis l'image d'avant
  hurt() { this.wreck = []; this.ask = false; this.wait = this.ready() ? REW.wait : G.crush ? 1.8 : 1; },
  recWreck(d) { // après l'accident, chaque image est gardée : le retour repasse par lui
    if (!this.ready()) return; this.wreck.push({ ...this.snap(d), bits: copyRun(G.bits) }); // les pièces reviennent aussi à leur place
   
    if (this.ask && this.wait <= REW.wait - REW.hold) { this.ask = false; this.start(this.ptr); }
  },
  ready() { return mode === 'run' && !G.sc && !G.coast && G.t > 0 && this.left >= REW.min && this.tape.length >= (G.dead ? 1 : REW.min / REW.every); }, // après un accident, même une bande très courte peut servir
  start(ptr = null) {
    if (this.on || this.ask) return; if (!this.ready()) { if (mode === 'run' && !G.sc) Snd.play('no'); return; }
    this.ptr = ptr; if (G.dead && this.wait > REW.wait - REW.hold) { this.ask = true; return; }
    this.slowOff(); this.fatal = !!G.dead; this.on = true; this.back = this.due = this.off = this.run = this.snd = 0; this.d = this.wreck.length ? 0 : this.acc; this.pace = this.wreck.reduce((a, w) => a + w.d, 0) / REW.crash;
    stopUntil = sloT = 0; G.duo = null; $('big').classList.remove('go'); $('pops').replaceChildren(); if (!(this.fatal && this.wreck.length && Snd.reboursCrash(REW.crash))) Snd.play('rewind'); sfx('act', 'ギュギュギュ', innerWidth > innerHeight ? 24 : 50, innerWidth > innerHeight ? 42 : 30, -8, false, 900); buzz([12, 20, 12, 20, 12]);
  },
  canSlow() { return mode === 'run' && !G.dead && !G.sc && !this.on && this.left > REW.min + .2; },
  slow() { // un appel lance le ralenti, le suivant l'arrête
    if (this.slo) return this.slowOff(); if (!this.canSlow()) { if (mode === 'run' && !G.dead && !G.sc && !this.on) Snd.play('no'); return; }
    this.slo = true; Snd.play('whoosh'); Snd.slam(6, 500); buzz(15);
  },
  slowOff() { if (this.slo) { this.slo = false; Snd.slam(.35, 2500); } },
  flow(raw) { // allure du temps voulue par le joueur ; un ralenti de mise en scène ne lui coûte rien
    if (this.slo && (mode !== 'run' || G.dead || G.sc)) this.slowOff();
    if (this.slo && !G.duo) { this.left = Math.max(Math.min(this.left, REW.min), this.left - raw * REW.cost); if (this.left <= REW.min) this.slowOff(); }
    return this.sloK += ((this.slo ? REW.slo : 1) - this.sloK) * (1 - Math.exp(-raw * 14));
  },
  slide(k) { // entre deux images, tout recule selon sa vitesse : le retour reste fluide même lent
    const d = k - this.off; this.off = k; headAcc -= curve(G.s) * G.v * d; G.s -= G.v * d; G.x -= G.vx * d; for (const c of [...G.cars, ...G.bits]) c.s -= c.v * d;
  },
  put(p, t) { G = { ...p.run, fx: [], bits: p.bits || [], rings: [], t, rec: G.rec, lastTick: G.lastTick, cine: G.cine }; headAcc = p.head; this.due -= this.d; this.d = p.d; },
  impact() { Snd.hush(false); trauma = Math.max(trauma, .8); kickCam(0, -5); sqv -= 4; buzz([60, 40, 80]); this.d += this.acc; this.due = 0; }, // le choc se ressent une seconde fois, à l'envers
  play(raw) {
    this.slide(0); if ((this.snd += raw) > 1.15) { this.snd = 0; Snd.play('rewind'); }
    if (this.wreck.length) this.due += raw * this.pace; else { this.run += raw; this.due += raw * REW.rate * Math.min(1, .25 + this.run / REW.ramp); }
    let moved = false;
    while (this.due >= this.d) {
      if (this.wreck.length) { this.put(this.wreck.pop(), G.t); if (!this.wreck.length) { this.impact(); break; } continue; }
      const p = this.tape.at(-1), t = p ? Math.min(G.t, G.t - (this.gain - p.gain)) : 0;
      if (t <= 0 || this.left <= 0 || this.back >= REW.min && this.ptr === null && !toucheTenue('rembobiner')) { this.stop(); break; }
      this.tape.pop(); this.back += REW.every; this.left = Math.max(0, this.left - REW.every); this.gain = p.gain; this.put(p, t); moved = true;
    }
    if (moved) { this.t = G.t; G.tx = G.x; $('jam').firstChild.textContent = G.J ? G.J.n : 0; $('jam').classList.toggle('on', G.J?.st === 2 && G.J.n > 0); }
    if (this.on && (this.wreck.length || this.tape.length)) this.slide(this.due);
    trauma = Math.max(trauma, .12); U.uS.value = G.s; buildPath();
  },
  stop() { this.ask = false; if (!this.on) return; this.slide(0); this.on = false; this.ptr = null; Snd.coupeInverse(); if (!this.back) return; if(G.defi && !G.dead)defiRewindBest=Math.max(defiRewindBest,this.back); this.acc = 0; this.wreck = []; Turbo.coupe(G); DeuxRoues.reset(G.deuxRoues); if (this.fatal) G.cleanS = G.s; lastSlo = -9; slowmo(.9); if (G.story) Story.rewound(); },
  hint: () => Rew.ready() ? device === 'key' ? tr('Maintiens {key} pour rembobiner', { key: nomTouche('rembobiner') }) : swipeRew() ? 'Glisse vers le bas ou maintiens ◀\uFE0E◀\uFE0E pour rembobiner' : 'Maintiens ◀\uFE0E◀\uFE0E pour rembobiner' : '',
  hud() { css('temps', '--g', Math.round(this.left / this.max() * 100) + '%'); css('temps', '--m', Math.round(REW.min / this.max() * 100) + '%'); $('temps').classList.toggle('on', this.slo || this.on); $('hud').classList.toggle('lent', this.slo); $('slo').classList.toggle('ready', this.canSlow()); $('slo').classList.toggle('on', this.slo); $('rew').classList.toggle('ready', this.ready()); $('rew').classList.toggle('on', this.on || this.ask); },
};
{
  const b = document.getElementById('rew'); // $ n'existe qu'une fois game.js chargé
  b.addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType !== 'mouse') device = 'touch'; Rew.start(e.pointerId); });
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { if (e.pointerId === Rew.ptr) Rew.ptr = null; });
}
