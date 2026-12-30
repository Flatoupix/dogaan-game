// Règles, contrôles, progression et interface.
'use strict';
const $ = id => document.getElementById(id), fmt = n => Math.round(n).toLocaleString('fr-FR');

// ---------------------------------------------------------------- Sauvegarde (versionnée, avec copie de secours)
const KEY = 'caraddict-v1', SAVE_V = 1;
const fresh = () => ({ v: SAVE_V, best: 0, dist: 0, bank: 0, cars: ['vx'], car: 'vx', runs: 0, mi: 3, act: [{ m: 0, t: 0 }, { m: 1, t: 0 }, { m: 2, t: 0 }], day: '', streak: 0, mute: false, calm: matchMedia('(prefers-reduced-motion: reduce)').matches });
let S = (() => { for (const k of [KEY, KEY + '.bak']) try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.v <= SAVE_V && Array.isArray(d.cars) && Array.isArray(d.act)) return { ...fresh(), ...d }; } catch { } return fresh(); })();
function save() { try { const o = localStorage.getItem(KEY); if (o) localStorage.setItem(KEY + '.bak', o); localStorage.setItem(KEY, JSON.stringify(S)); } catch { } }

const MISSIONS = [ // [texte, statistique, paliers]
  ['Frôle {n} voitures en une course', 'near', [8, 18, 35, 60]],
  ['Passe {n} checkpoints en une course', 'cps', [2, 4, 6, 9]],
  ['Ramasse {n} éclats en une course', 'orbs', [40, 90, 160, 260]],
  ['Atteins le multiplicateur ×{n}', 'maxMult', [3, 5, 7, 8]],
  ['Décolle de {n} tremplins en une course', 'jumps', [2, 4, 7, 10]],
  ['Pulvérise {n} voitures en Hyperdrive', 'smash', [2, 5, 9, 15]],
  ['Parcours {n} m en une course', 'dist', [4000, 8000, 13000, 20000]],
  ['Dépasse {n} km/h', 'top', [440, 480, 520, 560]],
  ['Roule {n} m sans accident', 'clean', [1500, 3000, 5000, 8000]],
];
const mGoal = a => MISSIONS[a.m][2][Math.min(a.t, 3)], mPay = a => 60 + Math.min(a.t, 3) * 70, mText = a => MISSIONS[a.m][0].replace('{n}', fmt(mGoal(a)));

// ---------------------------------------------------------------- Partie
const TRAFFIC_V = 36, LANES = [-7, -2.35, 2.35, 7];
let mode = 'load', G = null, seed = Math.random() * 1000, carI = Math.max(0, CARS.findIndex(c => c.id === S.car));
let trauma = 0, stopUntil = 0, fovKick = 0, headAcc = 0, camX = 0, clock = 0, menuT = 0;
const calm = () => S.calm ? .25 : 1;
const zoneOf = s => { let n = 0; while (G.cpS[n] !== undefined && s >= G.cpS[n]) n++; return n; };

function newGame(demo) {
  G = { s: 40, x: 0, tx: 0, vx: 0, y: 0, vy: 0, v: demo ? 34 : 48, t: 28, score: 0, combo: 0, comboT: 0, mult: 1, energy: 45, boost: false, boostT: 0, latch: false, pad: 0, inv: 0, pw: { magnet: 0, hyper: 0, shield: false }, cars: [], items: [], nextRow: 0, nextItem: 260, nextPow: 620, nextRamp: 1050, nextPad: 480, lastPow: '',
    cp: 0, cpS: [], st: { near: 0, cps: 0, orbs: 0, maxMult: 1, jumps: 0, smash: 0, dist: 0, top: 0, clean: 0 }, cleanS: 40, revived: false, dead: false, steer: 0, roll: 0, spin: 0, chain: 0, chainT: 0, rec: false, demo, coast: false, lastTick: 9, hintT: 0, ramp: null };
  let s = 40; for (let i = 0; i < 60; i++) { s += secLen(i); G.cpS.push(s); }
  if (!demo) { let rel = 190; while (rel < 460) { row(G.s + rel); rel += gap(); } }
}
const secLen = i => 1500 + Math.min(i, 10) * 110;
const baseV = n => (74 + Math.min(n, 12) * 2.6) * CARS[carI].speed;
const gap = () => Math.max(40, 68 - G.cp * 3.2) * (.85 + Math.random() * .4);
// Temps accordé : généreux au début, puis il faut du turbo pour tenir
const grant = n => secLen(n) / (74 + Math.min(n, 12) * 2.6) * Math.max(.52, 1.03 - n * .034);

// Tracé de la route : bruit lissé, avec de vraies lignes droites
const vn = (x, k) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i + k), hash(i + 1 + k), u) * 2 - 1; };
const curve = s => { const a = vn(s / 230, seed); return .0031 * a * Math.min(1, Math.abs(a) * 1.7); };
const slope2 = s => .00085 * vn(s / 170, seed + 500);
function buildPath() { const p = U.uPath.value; let hx = 0, hy = 0, x = 0, y = 0; p[0].set(0, 0); for (let i = 1; i < PATH_N; i++) { const s = G.s + (i - .5) * PATH_STEP; hx += curve(s) * PATH_STEP; hy += slope2(s) * PATH_STEP; hy *= .985; x += hx * PATH_STEP; y += hy * PATH_STEP; p[i].set(x, y); } }

// Chaque rangée laisse toujours au moins une voie libre
function row(s) {
  const n = Math.random() < clamp(.2 + G.cp * .07, 0, .7) ? (G.cp > 2 && Math.random() < .3 ? 3 : 2) : 1, L = [0, 1, 2, 3].sort(() => Math.random() - .5).slice(0, n);
  for (const l of L) { const r = Math.random(), k = r < .66 ? 'sedan' : r < .84 ? 'bike' : 'truck', z = ZONES[G.cp % 6], cols = [z.neon, z.neon2, [.85, .85, .95], [.35, .2, .75], [.95, .55, .15]];
    G.cars.push({ s: s + Math.random() * 10, x: LANES[l], l, k, w: { sedan: 2, bike: .9, truck: 2.45 }[k], len: { sedan: 4.2, bike: 2.4, truck: 8 }[k], c: cols[Math.floor(Math.random() * 5)], v: TRAFFIC_V, done: false, move: G.cp > 0 && k !== 'truck' && Math.random() < .1 + G.cp * .02 ? 90 + Math.random() * 110 : 0 }); }
}
function spawnItems() {
  const H = G.s + 470; let l;
  while (G.nextItem < H) { l = Math.floor(Math.random() * 4); const to = clamp(l + (Math.random() < .5 ? 0 : Math.random() < .5 ? 1 : -1), 0, 3), n = 9; for (let i = 0; i < n; i++) { const f = i / (n - 1), u = f * f * (3 - 2 * f); G.items.push({ k: 'orb', s: G.nextItem + i * 7, x: lerp(LANES[l], LANES[to], u), y: .8 }); } G.nextItem += 150 + Math.random() * 110; }
  while (G.nextPow < H) { const ks = Object.keys(POWERS).filter(k => k !== G.lastPow && !(k === 'shield' && G.pw.shield)), w = { nitro: 3, shield: 3, magnet: 3, chrono: 2, hyper: 2 }; let r = Math.random() * ks.reduce((a, k) => a + w[k], 0), k = ks[0]; for (const q of ks) { if ((r -= w[q]) <= 0) { k = q; break; } } G.lastPow = k; G.items.push({ k: 'pow', id: k, s: G.nextPow, x: LANES[Math.floor(Math.random() * 4)], y: 1.7 }); G.nextPow += 620 + Math.random() * 280; }
  while (G.nextRamp < H) { const x = LANES[Math.floor(Math.random() * 4)]; G.items.push({ k: 'ramp', s: G.nextRamp, x, y: 0 }); for (let i = 0; i < 9; i++) { const f = i / 8; G.items.push({ k: 'orb', s: G.nextRamp + 16 + i * 11, x, y: 2.4 + Math.sin(f * 3.14) * 3.6 }); } G.nextRamp += 950 + Math.random() * 500; }
  while (G.nextPad < H) { G.items.push({ k: 'pad', s: G.nextPad, x: LANES[Math.floor(Math.random() * 4)], y: 0 }); G.nextPad += 560 + Math.random() * 420; }
}

// ---- Retours : une seule porte d'entrée, trois intensités
function feel(tr, stop = 0, kick = 0) { trauma = Math.min(1, trauma + tr); if (stop) stopUntil = Math.max(stopUntil, performance.now() + stop * 1000); fovKick = Math.max(fovKick, kick); }
function flash(c, a) { GFX.flash = c; GFX.flashA = Math.max(GFX.flashA, a * (S.calm ? .35 : 1)); }
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch { } };
function pop(t, c = '#fff', dx = 0) { const d = document.createElement('div'); d.textContent = t; d.style.color = c; d.style.marginLeft = dx + 'px'; d.style.top = -((popN++ % 3) * 34) + 'px'; $('pops').append(d); while ($('pops').children.length > 4) $('pops').firstChild.remove(); setTimeout(() => d.remove(), 850); }
let popN = 0;
function big(t, sub = '') { const b = $('big'); b.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; b.append(s); } b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); }
function addCombo(n = 1) { const m0 = G.mult; G.combo += n; G.comboT = 3.6; G.mult = Math.min(8, 1 + Math.floor(G.combo / 5)); G.st.maxMult = Math.max(G.st.maxMult, G.mult); if (G.mult > m0) { const e = $('mult'); e.animate([{ transform: 'scale(1.7)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.2,1.6,.4,1)' }); } }
const pts = n => { const p = n * G.mult; G.score += p; return '+' + fmt(p); };
const gainE = n => { G.energy = Math.min(100, G.energy + n * CARS[carI].turbo); };

function crash(c) {
  const N = ZONES[G.cp % 6].neon;
  if (G.pw.hyper > 0 || G.pw.shield || G.boostT > 0 && c.k === 'bike') {
    if (!(G.pw.hyper > 0) && G.pw.shield) { G.pw.shield = false; G.inv = 1; pop('Bouclier brisé', '#29e6ff'); }
    G.st.smash++; addCombo(1); pop('Pulvérisé ' + pts(300), '#fff07a'); launch(c, 1.5); feel(.4, .045, 5); Snd.play('smash'); buzz(30); spark(c.x, 1, -3, 26, N, 13, 10); return;
  }
  launch(c, 1); G.v = Math.max(42, G.v * .42); G.inv = 1.4; G.boostT = 0; G.latch = false; G.spin = (Math.random() < .5 ? -1 : 1) * .9; G.combo = 0; G.comboT = 0; G.mult = 1; G.cleanS = G.s; G.energy = Math.max(15, G.energy - 20);
  feel(1, .11, 0); flash([1, .25, .3], .55); Snd.play('crash'); buzz([60, 40, 80]); spark(G.x, .8, -2.4, 50, [1, .7, .3], 12, 9); G.t = Math.max(.1, G.t - 2); pop('Accident : -2 s', '#ff5468');
}
function launch(c, p) { c.fly = { vx: (c.x - G.x) * 5 + (Math.random() - .5) * 8, vy: 9 * p + Math.random() * 4, rx: Math.random() * 7 - 3.5, rz: Math.random() * 9 - 4.5, y: 0, a: 0, b: 0 }; c.v = G.v * 1.12 + 12; c.done = true; }
function sideswipe(c) { const d = Math.sign(G.x - c.x) || 1; G.x = c.x + d * (c.w / 2 + 1.12); G.vx = d * 9; G.tx = G.x + d * .9; G.v *= .84; G.inv = .35; c.x -= d * .3; c.done = true; G.combo = Math.floor(G.combo / 2); G.mult = Math.min(8, 1 + Math.floor(G.combo / 5)); feel(.35, 0); Snd.play('bump'); buzz(25); spark((G.x + c.x) / 2, .7, -.5, 16, [1, .8, .4], 7, 10); pop('Touché', '#ffb03a'); }

function power(id) {
  const P_ = POWERS[id], c = hex(P_.col); Snd.play('power'); flash(c, .28); feel(.15, 0, 4); buzz(20); addCombo(1); G.score += 250 * G.mult; big(P_.name);
  if (id === 'nitro') G.energy = 100; if (id === 'shield') G.pw.shield = true; if (id === 'magnet') G.pw.magnet = P_.dur; if (id === 'chrono') { G.t = Math.max(0, G.t) + 6; G.coast = false; } if (id === 'hyper') { G.pw.hyper = P_.dur; Snd.play('boost'); }
}

// ---------------------------------------------------------------- Contrôles
const keys = new Set(), touch = { id: null, x: 0, y: 0, t: 0, used: false }, boosters = new Set();
let device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'key';
const kLeft = () => keys.has('ArrowLeft') || keys.has('KeyA'), kRight = () => keys.has('ArrowRight') || keys.has('KeyD'), kBoost = () => ['Space', 'ArrowUp', 'KeyW', 'ShiftLeft', 'ShiftRight'].some(k => keys.has(k)); // positions physiques : ZQSD marche aussi en AZERTY
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const game = mode === 'run' || mode === 'count';
  if (game && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.code)) e.preventDefault();
  if (e.repeat) { if (!game && (e.code === 'Space' || e.code === 'Enter')) e.preventDefault(); return; } device = 'key'; keys.add(e.code);
  if (e.code === 'Escape' || e.code === 'KeyP') mode === 'run' ? pause() : mode === 'pause' ? resume() : 0;
  if (e.key.toLowerCase() === 'm') toggleSound(); if (mode === 'over' && e.key.toLowerCase() === 'r') start();
  if (mode === 'menu') { if (e.code === 'ArrowLeft') pick(-1); if (e.code === 'ArrowRight') pick(1); }
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); boosters.clear(); touch.id = null; if (mode === 'run') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'run') pause(); Snd.pause(true); } else Snd.pause(false); });
const gl = $('gl');
gl.addEventListener('pointerdown', e => { if (mode !== 'run' && mode !== 'count') return; device = e.pointerType === 'mouse' ? device : 'touch'; if (touch.id === null) { touch.id = e.pointerId; touch.x = e.clientX; touch.y = e.clientY; touch.t = performance.now(); G.tx = G.x; try { gl.setPointerCapture(e.pointerId); } catch { } } else boosters.add(e.pointerId); });
gl.addEventListener('pointermove', e => { if (e.pointerId !== touch.id || !G) return; const w = Math.min(innerWidth, 720); G.tx = clamp(G.tx + (e.clientX - touch.x) * 17 / (w * .58), -8.3, 8.3); touch.x = e.clientX;
  const dy = e.clientY - touch.y, now = performance.now(); if (Math.abs(dy) > 46) { G.latch = dy < 0; touch.y = e.clientY; touch.t = now; } else if (now - touch.t > 200) { touch.y = e.clientY; touch.t = now; } });
const up = e => { if (e.pointerId === touch.id) touch.id = null; boosters.delete(e.pointerId); }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
$('boost').addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType !== 'mouse') device = 'touch'; boosters.add(e.pointerId); });
for (const ev of ['touchmove', 'gesturestart']) document.addEventListener(ev, e => { if (!e.target.closest || !e.target.closest('.veil')) e.preventDefault(); }, { passive: false }); addEventListener('contextmenu', e => e.preventDefault());

// ---------------------------------------------------------------- Simulation
function step(dt) {
  const car = CARS[carI], g = G, live = mode === 'run', hyper = g.pw.hyper > 0; g.inv = Math.max(0, g.inv - dt);
  // Turbo
  if (live && !g.coast) {
    const want = kBoost() || boosters.size > 0 || g.latch;
    if (want && g.boostT <= 0 && g.energy >= 12 && !g.held) { g.boostT = .01; Snd.play('boost'); feel(.22, 0, 9); buzz(18); spark(g.x, .5, 2.4, 22, hex(car.neon), 6, 14); }
    g.held = want && (g.boostT > 0 || g.held);
    if (g.boostT > 0) { g.boostT += dt; if (!hyper) g.energy -= 27 * dt; if (g.energy <= 0) { g.energy = 0; g.boostT = 0; g.latch = false; } else if (!want && g.boostT > .35) g.boostT = 0; }
    if (!want) g.held = false;
  } else if (g.coast) g.boostT = 0;
  g.boost = g.boostT > 0; g.pad = Math.max(0, g.pad - dt); g.pw.hyper = Math.max(0, g.pw.hyper - dt); g.pw.magnet = Math.max(0, g.pw.magnet - dt); if (hyper && g.pw.hyper <= 0) g.inv = .8;
  // Vitesse
  let vt = g.demo ? 34 : baseV(g.cp) + (g.boost ? 38 : 0) + (g.pad > 0 ? 24 : 0) + (hyper ? 40 : 0); if (g.coast) vt = 0;
  g.v += (vt - g.v) * (1 - Math.exp(-dt * (g.coast ? .62 : vt > g.v ? (g.boost || hyper || g.pad > 0 ? 2.6 : 1.15) : 1.3)));
  // Direction
  const k = curve(g.s), push = -k * g.v * g.v * .2 * (g.y > .1 ? .2 : 1), dir = live ? (kRight() ? 1 : 0) - (kLeft() ? 1 : 0) : 0, x0 = g.x;
  if (touch.id !== null && live && !dir) { g.tx = clamp(g.tx + push * .45 * dt, -8.3, 8.3); const lim = 40 * car.grip; g.vx = clamp((g.tx - g.x) * 17 * car.grip, -lim, lim); }
  else { g.vx += (dir * 23 * car.grip - g.vx) * (1 - Math.exp(-dt * (dir ? 13 : 17) * car.grip)); g.x += push * dt; g.tx = g.x; }
  if (g.demo) { g.vx = 0; g.x += (0 - g.x) * dt * 2; }
  g.x += g.vx * dt; if (Math.abs(g.x) > 8.45) { g.x = 8.45 * Math.sign(g.x); if (Math.abs(g.vx) > 2) g.vx = 0; if (live && g.y < .5) { g.v *= Math.exp(-dt * .55); trauma = Math.max(trauma, .28); if (Math.random() < .6) spark(g.x + Math.sign(g.x) * 1.05, .7, .6, 2, [1, .8, .4], 5, 16); } }
  const lat = (g.x - x0) / Math.max(dt, .001); g.steer += (lat - g.steer) * (1 - Math.exp(-dt * 12)); g.spin *= Math.exp(-dt * 4);
  // Saut
  if (g.y > 0 || g.vy > 0) { g.y += g.vy * dt; g.vy -= 27 * dt; if (g.y <= 0) { g.y = 0; g.vy = 0; g.ramp = null; Snd.play('land'); feel(.4, 0, 0); buzz(20); for (const q of [-1, 1]) spark(g.x + q, .1, 1.6, 10, hex(car.neon), 6, 12); } }
  const ds = g.v * dt; g.s += ds; headAcc += k * ds; clock += dt; U.uS.value = g.s; stepSparks(dt);
  if (g.demo) { buildPath(); return; }
  if (!live) { buildPath(); traffic(dt, 0); return; }
  g.st.dist = g.s - 40; g.st.top = Math.max(g.st.top, g.v * 4); g.st.clean = Math.max(g.st.clean, g.s - g.cleanS); g.score += ds * g.mult * (g.boost || hyper ? 2 : 1);
  if (g.comboT > 0 && (g.comboT -= dt) <= 0) { g.combo = 0; g.mult = 1; } if ((g.chainT -= dt) <= 0) g.chain = 0;
  // Chrono : à zéro la voiture roule encore sur son élan, un checkpoint peut tout sauver
  g.t -= dt; if (g.t <= 0) { g.t = 0; if (!g.coast) { g.coast = true; big('Panne sèche', 'Atteins le checkpoint sur l\'élan'); } if (g.v < 16) return over(); }
  else if (g.t < 5.5 && Math.floor(g.t) < g.lastTick) { g.lastTick = Math.floor(g.t); Snd.play('tick'); } if (g.t > 6) g.lastTick = 9;
  // Checkpoint
  if (g.s >= g.cpS[g.cp]) { const save_ = g.coast; g.cp++; g.st.cps++; const add = grant(g.cp); g.t = Math.min(60, g.t + add); g.coast = false; g.score += 1000 * g.cp; gainE(25); Snd.play('check'); Snd.zone = g.cp; flash(ZONES[g.cp % 6].neon, .5); feel(.3, 0, 10); buzz([20, 30, 40]); big(save_ ? 'In extremis !' : ZONES[g.cp % 6].name, '+' + Math.round(add) + ' s'); }
  if (!g.rec && S.dist > 800 && g.st.dist > S.dist) { g.rec = true; big('Nouveau record !'); Snd.play('buy'); flash([1, .4, .8], .35); }
  // Apparition du trafic, en distance relative
  g.nextRow -= (g.v - TRAFFIC_V) * dt; if (g.nextRow <= 0) { row(g.s + 465); g.nextRow = gap(); }
  spawnItems(); traffic(dt, ds); items(dt, ds); buildPath();
}
function traffic(dt, ds) {
  const g = G; for (let i = g.cars.length - 1; i >= 0; i--) {
    const c = g.cars[i]; c.s += c.v * dt; const dz = c.s - g.s;
    if (c.fly) { const f = c.fly; f.y += f.vy * dt; f.vy -= 24 * dt; c.x += f.vx * dt; f.a += f.rx * dt; f.b += f.rz * dt; if (f.y < 0) { f.y = 0; f.vy = Math.abs(f.vy) * .45; f.vx *= .7; c.v *= .7; } if (dz < -12 || dz > 300) g.cars.splice(i, 1); continue; }
    if (dz < -14) { g.cars.splice(i, 1); continue; }
    if (c.move && dz < c.move && dz > 34) { const o = [c.l - 1, c.l + 1].filter(l => l >= 0 && l < 4 && !g.cars.some(q => q !== c && q.l === l && Math.abs(q.s - c.s) < 22)); if (o.length) { c.l = o[Math.floor(Math.random() * o.length)]; c.blink = 1.1; } c.move = 0; }
    if (c.blink > 0) c.blink -= dt; else if (Math.abs(c.x - LANES[c.l]) > .02 && !c.done) c.x += clamp(LANES[c.l] - c.x, -4.5 * dt, 4.5 * dt);
    if (mode !== 'run' || c.done) continue;
    const dx = Math.abs(c.x - g.x), over = dz < c.len / 2 + 2.05 && dz > -c.len / 2 - 2, hy = c.k === 'truck' ? 2.7 : 1.15;
    if (over && dx < c.w / 2 + .92 && g.y < hy && (g.inv <= 0 || g.pw.hyper > 0)) { c.oz && !(g.pw.hyper > 0) && !g.pw.shield ? sideswipe(c) : crash(c); continue; }
    c.oz = over; if (over && g.y < hy) c.min = Math.min(c.min ?? 9, dx - c.w / 2 - .92);
    if (dz < -c.len / 2 - 1) { c.done = true;
      if (dx < c.w / 2 + 1 && g.y > 0) { addCombo(2); pop('Survolé ' + pts(400), '#66ffb0'); Snd.play('near', g.combo); }
      else if (c.min < 1.7 && g.inv <= 0) { const tight = c.min < .7; g.st.near++; addCombo(tight ? 2 : 1); gainE(tight ? 17 : 11); pop((tight ? 'Ras la tôle ' : 'Frôlé ') + pts(tight ? 250 : 120), tight ? '#ff3dac' : '#29e6ff', (c.x - g.x) * 14); Snd.play('near', g.combo); feel(tight ? .2 : .1, 0, tight ? 5 : 2.5); buzz(tight ? 16 : 8); } }
  }
}
function items(dt, ds) {
  const g = G; for (let i = g.items.length - 1; i >= 0; i--) {
    const o = g.items[i], dz = o.s - g.s; if (dz < -8) { g.items.splice(i, 1); continue; }
    if (o.k === 'orb') {
      if ((g.pw.magnet > 0 || g.pw.hyper > 0) && dz < 46) { const f = 1 - Math.exp(-dt * 9); o.x += (g.x - o.x) * f; o.y += (g.y + .8 - o.y) * f; o.s += (g.s - o.s) * f * .35; }
      if (Math.abs(dz) < 2.6 + ds && Math.abs(o.x - g.x) < 1.75 && Math.abs(o.y - g.y - .7) < 1.9) { g.items.splice(i, 1); g.st.orbs++; g.score += 25 * g.mult; gainE(2.6); g.chain = g.chainT > 0 ? g.chain + 1 : 0; g.chainT = .7; if (g.comboT > 0) g.comboT = Math.min(3.6, g.comboT + .25); Snd.play('orb', g.chain); spark(o.x, o.y, -1, 5, ZONES[g.cp % 6].neon2, 4, 8); }
    } else if (o.k === 'pow') { if (Math.abs(dz) < 2.8 + ds && Math.abs(o.x - g.x) < 2.3 && g.y < 3) { g.items.splice(i, 1); spark(o.x, 1.5, -1, 30, hex(POWERS[o.id].col), 9, 8); power(o.id); } }
    else if (!o.hit && dz < 3 && dz > -4 && Math.abs(o.x - g.x) < 2.7 && g.y < .4) { o.hit = true;
      if (o.k === 'ramp') { g.vy = 15.5; g.y = .4; g.st.jumps++; addCombo(1); pop('Envol ' + pts(200), '#66ffb0'); Snd.play('jump'); feel(.2, 0, 8); buzz(24); g.v += 8; }
      else { g.pad = 1.5; g.v += 14; gainE(8); Snd.play('boost'); feel(.25, 0, 9); flash(ZONES[g.cp % 6].neon2, .22); buzz(18); } }
  }
}

// ---------------------------------------------------------------- Mise en image
const zc = { init: false }, zk = ['top', 'mid', 'hor', 'sunA', 'sunB', 'ground', 'grid', 'neon', 'neon2'], zu = ['uTop', 'uMid', 'uHorC', 'uSunA', 'uSunB', 'uGround', 'uGrid', 'uNeon', 'uNeon2'];
function ambience(dt) {
  const z = ZONES[G.cp % 6], f = zc.init ? 1 - Math.exp(-dt * 1.9) : 1; zc.init = true;
  zk.forEach((k, i) => { const v = U[zu[i]].value; v.set(lerp(v.x, z[k][0], f), lerp(v.y, z[k][1], f), lerp(v.z, z[k][2], f)); });
  U.uAmp.value = lerp(U.uAmp.value, z.amp, f * .8); U.uCity.value = lerp(U.uCity.value, z.city, f); const s = U.uSky.value; s.set(0, lerp(s.y, z.sky === 1 ? 1 : 0, f), lerp(s.z, z.sky === 2 ? 1 : 0, f));
}
const DUR = { t: 0 };
function draw(rdt) {
  const g = G, car = CARS[carI], n = hex(car.neon), t = clock, hyper = g.pw.hyper > 0, fast = g.boost || hyper || g.pad > 0; DUR.t += rdt;
  for (const k in P) P[k].begin(); for (const p of carPools) p.begin();
  // Décor calculé depuis la distance : identique d'une image à l'autre, rien à stocker
  const each = (sp, n0, f) => { for (let i = Math.floor((g.s - 14) / sp); i * sp < g.s + 495; i++) f(i, g.s - i * sp, ZONES[zoneOf(i * sp) % 6]); };
  each(11, 0, (i, z, Z) => { for (const q of [-1, 1]) P.post.add(q * 11.2, 0, z, 1, 1, 1, 0, 0, 0, i % 4 ? Z.neon2 : Z.neon); });
  each(44, 0, (i, z, Z) => { if (Z.props !== 'ring') for (const q of [-1, 1]) P.pole.add(q * 13, 0, z, q, 1, 1, 0, 0, 0, q > 0 ? Z.neon : Z.neon2); });
  each(19, 0, (i, z, Z) => { const h = hash(i), h2 = hash(i + 77), q = i % 2 ? 1 : -1;
    if (Z.props === 'palm') for (const w of [-1, 1]) if (i % 2 === 0) P.palm.add(w * (17.5 + h * 3), -.2, z, -w, 1 + h2 * .35, 1, 0, h2 * .8, 0, w > 0 ? Z.neon2 : [.25, 1, .75]);
    if (Z.props === 'tower') for (const w of [-1, 1]) { const r = hash(i * 2 + w * 31), r2 = hash(i * 3 + w * 57); P.tower.add(w * (24 + r * 9), -.3, z, 9 + r2 * 8, 18 + r * r * 85, 13, 0, 0, 0, r2 > .5 ? Z.neon : Z.neon2, r); if (i % 2) P.tower.add(w * (52 + r2 * 36), -.3, z, 17, 40 + r2 * 95, 17, 0, 0, 0, Z.neon2, r2); }
    if (Z.props === 'crystal') { P.crystal.add(q * (18 + h * 16), -.3, z, 1 + h2 * .9, .8 + h * 1.5, 1 + h2 * .9, 0, h * 6, 0, h2 > .5 ? Z.neon : Z.neon2); }
    if (Z.props === 'ring') P.ring.add(0, 0, z, 1, 1, 1, 0, 0, i * .12 + t * .15, i % 3 ? Z.neon : Z.neon2); });
  each(210, 0, (i, z, Z) => { if (Z.props !== 'ring') { const q = i % 2 ? 1 : -1; P.board.add(q * 16.5, 0, z, 1, 1, 1, 0, -q * .3, 0, Z.neon2); } });
  if (!g.demo) { const cz = g.s - g.cpS[g.cp]; gate.visible = cz > -490; if (gate.visible) { P.arch.add(0, 0, cz, 1, 1, 1, 0, 0, 0, [1, .94, .48]); gate.position.set(0, 7.35, cz + .6); }
    const rz = g.s - 40 - S.dist; recordLine.visible = S.dist > 800 && !g.rec && rz > -480; if (recordLine.visible) recordLine.position.set(0, 4.6, rz); } else gate.visible = recordLine.visible = false;
  // Circulation aérienne
  for (let i = 0; i < 12; i++) { const h = hash(i + 5), d = 520 - ((t * (60 + h * 90) + i * 97) % 560), q = i % 2 ? 1 : -1; P.streak.add(q * (22 + h * 34), 15 + hash(i + 40) * 26, -d, .28, .28, 13, 0, 0, 0, q > 0 ? [1, .25, .3] : [.8, .95, 1], .85); }
  // Trafic
  for (const c of g.cars) { const z = g.s - c.s; if (z < -488) continue; const f = c.fly, y = f ? f.y : 0, bl = c.blink > 0 && Math.sin(c.blink * 26) > 0; P[c.k].add(c.x, y, z, 1, 1, 1, f ? f.a : 0, f ? f.b * .5 : 0, f ? f.b : 0, bl ? [1, .65, .1] : c.c); if (!f) { P.halo.add(c.x, .07, z + c.len / 2 + .5, c.w * .9, 1, 2.4, 0, 0, 0, [1, .1, .2], .55); P.halo.add(c.x, .06, z, c.w * .95, 1, c.len * .75, 0, 0, 0, bl ? [1, .6, .1] : c.c, .4); if (bl) P.halo.add(LANES[c.l], .08, z, 2, 1, 4, 0, 0, 0, [1, .6, .1], .6); } }
  // Objets
  for (const b of badges) b.visible = false; let bi = 0; const N2 = ZONES[g.cp % 6].neon2;
  for (const o of g.items) { const z = g.s - o.s; if (z < -480) continue; if (o.k === 'orb') { P.orb.add(o.x, o.y + Math.sin(t * 5 + o.s) * .08, z, 1, 1, 1, 0, t * 5 + o.s, 0, [1, .85, .35]); if (z > -200) P.halo.add(o.x, .06, z, .8, 1, .8, 0, 0, 0, [1, .8, .3], .5); } else if (o.k === 'pow') { const b = badges[bi++]; if (b) { const c = hex(POWERS[o.id].col); b.visible = true; b.material.uniforms.map.value = badgeTex[o.id]; b.position.set(o.x, 1.95 + Math.sin(t * 4) * .15, z); b.rotation.y = Math.sin(t * 3) * .35; P.halo.add(o.x, .08, z, 2.4, 1, 2.4, 0, 0, 0, c, .9); P.streak.add(o.x, 9, z, .16, 8, .16, 0, 0, 0, c, .5); } } else P[o.k].add(o.x, 0, z, 1, 1, 1, 0, 0, 0, o.k === 'ramp' ? [.4, 1, .7] : N2); }
  // Voiture du joueur
  const roll = clamp(-g.steer * .011, -.32, .32), yaw = clamp(-g.steer * .0125, -.38, .38) + g.spin, pit = g.y > 0 ? clamp(g.vy * .018, -.2, .28) : clamp((baseV(g.cp) - g.v) * -.0008, -.02, .035), Y = g.y + .03 + Math.sin(t * 38) * .006, bl = g.inv > 0 && g.inv < 1.4 && Math.sin(DUR.t * 40) > .3 && !g.pw.shield && mode === 'run';
  const hc = hyper ? [.5 + .5 * Math.sin(t * 14), .5 + .5 * Math.sin(t * 14 + 2.1), .5 + .5 * Math.sin(t * 14 + 4.2)] : n;
  if (!bl) carPools[carI].add(g.x, Y, 0, 1, 1, 1, pit, yaw, roll, n);
  P.halo.add(g.x, .06, 0, 2.5, 1, 4, 0, yaw, 0, hc, hyper ? 1.3 : .85); P.halo.add(g.x, .07, 3, 1.8, 1, 2.4, 0, yaw, 0, [1, .3, .5], .6); P.halo.add(g.x, .06, -7, 2.2, 1, 6, 0, yaw, 0, [.8, .9, 1], .35);
  const cs = Math.cos(yaw), sn = Math.sin(yaw), fl = (fast ? 2.4 + Math.random() * .9 : .5 + Math.random() * .2) * (g.coast ? 0 : 1);
  for (const q of [-1, 1]) { const lx = q * .3, px = g.x + lx * cs + 2.25 * sn, pz = -lx * sn + 2.25 * cs; if (fl > 0) P.flame.add(px, Y + .48, pz, fast ? .2 : .12, fast ? .2 : .12, fl, 0, yaw, 0, hyper ? hc : fast ? [.35, .8, 1] : [1, .45, .7], 1); const tx = q * .95, qx = g.x + tx * cs + 2.2 * sn; P.trail.add(qx, Y + .66 - q * roll * .9, 2.2 * cs - tx * sn, .07, 1, fast ? 9 : clamp(g.v * .045, .5, 4), 0, yaw * .8 + clamp(g.steer * -.006, -.2, .2), 0, hc, fast ? 1 : .6); }
  if (g.pw.shield) P.shell.add(g.x, Y - .1, 0, 1.75, 1.7, 3, 0, t * .8, 0, [.16, .9, 1], .8);
  // Traits de vitesse
  const sv = clamp((g.v - 60) / 70, 0, 1.4); if (!g.demo) for (let i = 0; i < 46; i++) { const h = hash(i + 900), z = 24 - ((i * 53.7 - g.s * (1.15 + h * .3)) % 170 + 170) % 170 , a = h * 6.283, r = 9 + hash(i + 300) * 11; const sx = Math.cos(a) * r, sy = 3 + Math.abs(Math.sin(a)) * r * .8; P.streak.add(sx + g.x * .6, sy, z, .028, .028, 4 + sv * 13, 0, 0, 0, i % 3 ? [.7, .85, 1] : N2, sv * (fast ? .75 : .32)); }
  for (const k in P) P[k].end(); for (const p of carPools) p.end();
  // Caméra : la vitesse élargit le champ, la proue plonge dans les virages
  const por = clamp((1.15 - camera.aspect) / .7, 0, 1), sh = trauma * trauma * calm(), T = DUR.t * 30; trauma = Math.max(0, trauma - rdt * 1.5); fovKick *= Math.exp(-rdt * 4.5); GFX.flashA *= Math.exp(-rdt * 5);
  camX += (g.x * .86 - camX) * (1 - Math.exp(-rdt * 11));
  if (g.demo) { menuT += rdt; const wide = innerWidth >= 900 || innerHeight < 480, a = .5 + Math.sin(menuT * .35) * .28, D = por ? 10.6 : 7.2; camera.fov = lerp(48, 58, por); camera.position.set(Math.sin(a) * D, 1.9 + por * .5, Math.cos(a) * D); const ox = wide ? 1.7 : 0; camera.lookAt(ox * Math.cos(a), .85 - por * 1.15, -ox * Math.sin(a)); GFX.blur = 0; U.uRoll.value = 0; }
  else {
    const tf = lerp(63, 76, por) + clamp((g.v - 70) * .27, -4, 24) * (S.calm ? .5 : 1) + fovKick * calm(); camera.fov += (clamp(tf, 45, 108) - camera.fov) * (1 - Math.exp(-rdt * 7));
    const back = lerp(6.7, 8.1, por) - (fast ? .7 : 0), hgt = lerp(2.75, 3.7, por); camera.position.set(camX + Math.sin(T * 1.7) * .5 * sh, hgt + g.y * .62 + Math.sin(T * 2.3) * .35 * sh + Math.sin(T * .9) * .012 * sv, back); camera.lookAt(camX * .97 + g.steer * .02, lerp(1.35, .85, por) + g.y * .7, -13);
    const cr = clamp(-g.steer * .0028 - curve(g.s) * 22, -.11, .11) * calm() + Math.sin(T * 1.1) * .05 * sh; camera.rotateZ(cr); U.uRoll.value = cr;
    GFX.blur = lerp(GFX.blur, (clamp((g.v - 78) / 340, 0, .1) + (fast ? .1 : 0)) * calm(), 1 - Math.exp(-rdt * 7));
  }
  U.uHead.value = headAcc * .22; U.uT.value = DUR.t % 1000; U.uBoost.value = fast ? 1 : 0; U.uBeat.value = Snd.c && Snd.lvl > 0 ? Math.exp(-Math.max(0, Snd.c.currentTime - Snd.beat) * 7) * calm() : 0;
  ambience(rdt); render();
}

// ---------------------------------------------------------------- Interface
const last = {}; const put = (id, v) => { if (last[id] !== v) { last[id] = v; $(id).textContent = v; } };
const css = (id, p, v) => { const k = id + p; if (last[k] !== v) { last[k] = v; $(id).style.setProperty(p, v); } };
function hud() {
  const g = G; put('score', fmt(g.score)); put('mult', '×' + g.mult); css('comboBar', '--c', Math.round(clamp(g.comboT / 3.6, 0, 1) * 50) * 2 + '%'); put('time', g.t.toFixed(1)); put('kmh', String(Math.round(g.v * 4)));
  const a = g.cp ? g.cpS[g.cp - 1] : 40, f = clamp((g.s - a) / (g.cpS[g.cp] - a), 0, 1), L = $('cp').firstChild; L.style.transform = `scaleX(${f.toFixed(3)})`; put('cpTxt', fmt(Math.max(0, Math.round((g.cpS[g.cp] - g.s) / 10) * 10)) + ' m'); $('hud').classList.toggle('low', g.t < 6);
  css('boost', '--g', Math.round(g.energy)); $('boost').classList.toggle('ready', g.energy >= 12); $('boost').classList.toggle('on', g.boost);
  const act = (g.pw.shield ? 's' : '') + (g.pw.magnet > 0 ? 'm' : '') + (g.pw.hyper > 0 ? 'h' : ''); if (last.act !== act) { last.act = act; $('active').replaceChildren(...[['shield', g.pw.shield], ['magnet', g.pw.magnet > 0], ['hyper', g.pw.hyper > 0]].filter(q => q[1]).map(([k]) => { const d = document.createElement('div'); d.style.backgroundImage = `url(${badgeUrl[k]})`; d.dataset.k = k; if (POWERS[k].dur) d.append(document.createElement('i')); return d; })); }
  for (const d of $('active').children) if (d.firstChild) d.firstChild.style.transform = `scaleX(${g.pw[d.dataset.k] / POWERS[d.dataset.k].dur})`;
  // Apprentissage pendant la première minute des premières courses
  const T = g.st.dist, k = device === 'key'; let h = ''; if (S.runs < 3) { if (T < 330) h = k ? 'Flèches ou QD pour diriger' : 'Glisse un doigt pour diriger'; else if (T > 480 && T < 900 && g.st.near < 2) h = 'Frôle les voitures : ça charge le turbo'; else if (T > 900 && T < 1450 && !g.boost && g.energy > 40) h = k ? 'Espace pour le turbo' : 'Appuie sur l\'éclair ou glisse vers le haut'; }
  if (h) $('hint').textContent = h; $('hint').classList.toggle('on', !!h);
}
function setMode(m) { mode = m; document.body.dataset.mode = m; $('over').hidden = m !== 'over'; $('pause').hidden = m !== 'pause'; Snd.lvl = m === 'run' || m === 'count' ? 1 : 0; const f = { menu: 'play', over: 'again', pause: 'resume' }[m]; if (f) $(f).focus({ preventScroll: true }); else if (document.activeElement) document.activeElement.blur(); }
let cd = 0;
function start() {
  Snd.init(); if (!S.cars.includes(CARS[carI].id)) return; newGame(false); zc.init = false; Snd.zone = 0; camX = 0; keys.clear(); boosters.clear(); touch.id = null; trauma = 0; $('pops').replaceChildren(); $('big').classList.remove('go'); setMode('count'); cd = 3.2; cdN = 4; buildPath(); hud();
}
let cdN = 4;
function countdown(dt) { cd -= dt * 1.55; const n = Math.ceil(cd); if (n < cdN) { cdN = n; if (n > 0 && n < 4) { big(String(n)); Snd.play('count'); } if (n <= 0) { big('Fonce !'); Snd.play('go'); feel(.3, 0, 10); setMode('run'); } } }
function pause() { setMode('pause'); Snd.drive(0, false, false); } function resume() { keys.clear(); lastT = performance.now(); setMode('run'); }
function over() {
  const g = G, st = g.st, left = Math.round(g.cpS[g.cp] - g.s), rec = g.score > S.best && g.score > 0; setMode('over'); Snd.play('over'); Snd.drive(0, false, false);
  const earned = st.orbs + st.cps * 25 - (g.paid || 0); g.paid = st.orbs + st.cps * 25; S.bank += earned; if (!g.counted) { S.runs++; g.counted = true; }
  $('ovWhy').textContent = left < 320 ? `À ${fmt(left)} m du checkpoint !` : `Temps écoulé : ${ZONES[g.cp % 6].name}`; $('ovScore').textContent = fmt(g.score); $('ovBest').textContent = rec ? 'Nouveau record' : `Record : ${fmt(S.best)}`; S.best = Math.max(S.best, Math.round(g.score)); S.dist = Math.max(S.dist, st.dist);
  $('ovStats').innerHTML = [['Distance', (st.dist / 1000).toFixed(1).replace('.', ',') + ' km'], ['Pointe', fmt(st.top)], ['Frôlés', st.near], ['Éclats', '+' + earned]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  // Missions
  $('ovMiss').innerHTML = S.act.map((a, i) => { const v = Math.min(st[MISSIONS[a.m][1]], mGoal(a)), ok = v >= mGoal(a), pay = mPay(a), tx = mText(a); if (ok) { S.bank += pay; S.act[i] = { m: S.mi % MISSIONS.length, t: Math.floor(S.mi / MISSIONS.length) }; S.mi++; Snd.play('buy'); } return `<li class="${ok ? 'done' : ''}" style="--p:${v / mGoal(a) * 100}%">${ok ? 'Réussie : ' : ''}${tx}<span>${ok ? '+' + pay : fmt(Math.floor(v)) + ' / ' + fmt(mGoal(a))}</span></li>`; }).join('');
  const nx = CARS.find(c => !S.cars.includes(c.id)), can = !g.revived && S.bank >= 60; $('ovNext').textContent = nx ? (S.bank >= nx.price ? `${nx.name} t'attend au garage` : `${nx.name} : encore ${fmt(nx.price - S.bank)} éclats`) : `${fmt(S.bank)} éclats en banque`; $('ovBar').style.width = '0'; setTimeout(() => $('ovBar').style.width = (nx ? clamp(S.bank / nx.price, 0, 1) * 100 : 100) + '%', 30);
  $('revive').hidden = !can; $('revive').textContent = 'Seconde chance : +12 s pour 60 éclats'; save();
}
function revive() { const g = G; if (g.revived || S.bank < 60) return; S.bank -= 60; g.revived = true; g.t = 12; g.coast = false; g.v = 60; g.energy = 100; g.inv = 2; g.cars = g.cars.filter(c => c.s - g.s > 90); save(); Snd.play('boost'); setMode('run'); big('Seconde chance'); }
function menu() { newGame(true); headAcc = 0; seed = Math.random() * 1000; zc.init = false; setMode('menu'); $('hint').classList.remove('on'); refresh(); }
function refresh() {
  const c = CARS[carI], own = S.cars.includes(c.id); $('carName').textContent = c.name; $('carDesc').textContent = c.desc; $('record').textContent = S.best ? `Record : ${fmt(S.best)}` : 'Atteins le checkpoint avant la fin du chrono'; $('bank').textContent = fmt(S.bank) + ' éclats';
  $('stats').innerHTML = [['Vitesse', (c.speed - .9) / .22], ['Tenue', (c.grip - .75) / .5], ['Turbo', (c.turbo - .7) / .75]].map(([a, v]) => `<div>${a}<i style="--v:${Math.round(clamp(v, .1, 1) * 100)}%"></i></div>`).join('');
  const p = $('play'); p.textContent = own ? 'Jouer' : S.bank >= c.price ? `Débloquer pour ${fmt(c.price)} éclats` : `${fmt(c.price)} éclats pour débloquer`; p.classList.toggle('lock', !own && S.bank < c.price);
  $('missions').innerHTML = S.act.map(a => `<li>${mText(a)}<span>+${mPay(a)}</span></li>`).join('');
  for (const i of ['sndBtn', 'sndBtn2']) $(i).textContent = S.mute ? 'Activer le son' : 'Couper le son'; for (const i of ['fxBtn', 'fxBtn2']) $(i).textContent = S.calm ? 'Effets : réduits' : 'Effets : à fond';
}
function pick(d) { Snd.init(); carI = (carI + d + CARS.length) % CARS.length; if (S.cars.includes(CARS[carI].id)) { S.car = CARS[carI].id; save(); } Snd.play('ui'); refresh(); }
function toggleSound() { S.mute = !S.mute; Snd.mute(S.mute); save(); refresh(); }
const on = (id, f) => $(id).addEventListener('click', f);
on('play', () => { Snd.init(); const c = CARS[carI]; if (S.cars.includes(c.id)) return start(); if (S.bank < c.price) return Snd.play('no'); S.bank -= c.price; S.cars.push(c.id); S.car = c.id; save(); Snd.play('buy'); refresh(); });
on('prev', () => pick(-1)); on('nextc', () => pick(1)); on('again', start); on('revive', revive); on('toMenu', menu); on('pauseBtn', () => mode === 'run' && pause()); on('resume', resume); on('quit', () => over());
on('sndBtn', toggleSound); on('sndBtn2', toggleSound); for (const i of ['fxBtn', 'fxBtn2']) on(i, () => { S.calm = !S.calm; save(); refresh(); });

// Bonus quotidien : la série grimpe jusqu'à 7 jours
function daily() { const d = new Date(), k = x => `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`; if (S.day === k(d)) return; const y = new Date(d); y.setDate(d.getDate() - 1); const first = !S.day; S.streak = S.day === k(y) ? S.streak + 1 : 1; S.day = k(d); if (!first) { const b = 40 * Math.min(S.streak, 7); S.bank += b; refresh(); $('record').textContent = `Bonus du jour ${S.streak} : +${b} éclats`; } save(); }

// ---------------------------------------------------------------- Boucle
let lastT = 0, slow = 0, avg = 16;
function frame(now) {
  requestAnimationFrame(frame); const raw = Math.min(.1, (now - lastT) / 1000 || .016); lastT = now; if (mode === 'pause' || mode === 'load') return;
  // Résolution adaptative : la fluidité passe avant les pixels
  if (mode === 'run' && raw < .09) { avg = lerp(avg, raw * 1000, .04); slow = avg > 21.5 ? slow + raw : 0; if (slow > 1.2 && GFX.q > .45) { GFX.q = Math.max(.45, GFX.q * .8); slow = 0; avg = 16; resizeGfx(); } }
  tick(raw, now);
}
function tick(raw, now = performance.now()) {
  const dt = raw * (now < stopUntil ? .04 : 1);
  if (mode === 'count') countdown(raw);
  if (mode !== 'over') { let r = dt; while (r > .0001) { const h = Math.min(r, 1 / 60); step(h); r -= h; if (mode === 'over') break; } } else { G.v *= Math.exp(-raw * 2); G.s += G.v * raw; U.uS.value = G.s; buildPath(); stepSparks(raw); }
  if (mode === 'run') { Snd.lvl = G.boost || G.pw.hyper > 0 ? 1.6 : G.mult >= 3 ? 1.2 : 1; Snd.lead = G.pw.hyper > 0 ? 2 : G.mult >= 4 ? 1 : 0; }
  if (mode === 'run' || mode === 'count') { hud(); Snd.drive(G.v, G.boost || G.pw.hyper > 0, true); }
  draw(raw);
}
addEventListener('resize', () => GFX.r && resizeGfx());
(async () => {
  try { await Promise.race([document.fonts.load('italic 900 100px "Exo 2"'), new Promise(r => setTimeout(r, 1500))]); } catch { }
  try { initGfx(gl); } catch (e) { console.error(e); $('fail').hidden = false; return; }
  gl.addEventListener('webglcontextlost', e => { e.preventDefault(); if (mode === 'run') pause(); }); gl.addEventListener('webglcontextrestored', () => { GFX.w = 0; resizeGfx(); });
  Snd.on = !S.mute; menu(); daily(); requestAnimationFrame(frame);
})();
