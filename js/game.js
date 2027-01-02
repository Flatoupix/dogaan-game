// Règles, contrôles, progression et interface.
'use strict';
const $ = id => document.getElementById(id), fmt = n => Math.round(n).toLocaleString(Language.english ? 'en-US' : 'fr-FR');
// Échelle du compteur arcade uniquement ; aucune incidence sur la simulation.
const displaySpeed = v => v * 1.6;

// ---------------------------------------------------------------- Sauvegarde (versionnée, avec copie de secours)
const KEY = 'caraddict', SAVE_V = 1;
const EDITION_ARCADE = typeof document !== 'undefined' && document.documentElement.dataset.edition === 'arcade';
const freshPilotUp = () => ({ v: 0, a: 0, d: 0, m: 0 });
const normalisePilotUp = up => Object.fromEntries(Object.keys(freshPilotUp()).map(k => [k, Number.isInteger(up?.[k]) ? Math.max(0, Math.min(5, up[k])) : 0]));
// Histoire, dans S.story.h : v = vignettes découvertes, nw = numéros de celles pas encore consultées dans la galerie, l = dernière réplique de première fois, r / d / a / t = répliques déjà tirées (retour, départ, après la fin, réveils de Toki),
// w = répliques du rembobinage dites, end = vraie fin atteinte, sp = Astéroïdes déjà visités, n = défaites depuis la fin
const freshHist = () => ({ v: 0, nw: [], l: 0, r: [], d: [], a: [], t: [], w: 0, end: 0, n: 0 });
const freshStory = () => ({ car: 'vx', up: freshPilotUp(), cp: 0, dist: 0, best: 0, runs: 0, h: freshHist() }); // progression du mode Story ; les éclats (S.bank) sont communs aux deux modes
const fresh = () => ({ v: SAVE_V, mode: EDITION_ARCADE ? 'arcade' : 'story', story: freshStory(), best: 0, dist: 0, bank: 0, cars: ['vx', 'ron'], car: 'vx', runs: 0, mi: 3, act: [{ m: 0, t: 0 }, { m: 1, t: 0 }, { m: 2, t: 0 }], day: '', streak: 0, mute: false, musicMute: false, fxMute: false, musicVol: 1, fxVol: 1, duoCam: 'profil', cine: true, swipe: 'rembobinage', cmd: 'gestes', turboDirect: true, forkLabels: true, clavier: Clavier.defauts(), btn: true, gfx: 'Auto', calm: matchMedia('(prefers-reduced-motion: reduce)').matches });
let S = (() => { if (typeof Benchmark !== 'undefined' && Benchmark.enfant) return fresh(); for (const k of [KEY, KEY + '.bak']) try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.v <= SAVE_V && Array.isArray(d.cars) && Array.isArray(d.act)) { const { style, nd, real, calm, ...o } = d; const f = freshStory(), { bank: old = 0, ...t } = o.story || {}; const musicMute = o.musicMute ?? !!o.mute, fxMute = o.fxMute ?? !!o.mute; const volume = v => typeof v === 'number' && Number.isFinite(v) ? Math.max(.1, Math.min(1, v)) : 1; return { ...fresh(), ...o, musicMute, fxMute, musicVol: volume(o.musicVol), fxVol: volume(o.fxVol), mute: musicMute && fxMute, clavier: Clavier.normalise(o.clavier), bank: (o.bank || 0) + old, mode: !EDITION_ARCADE && o.mode === 'story' ? 'story' : 'arcade', story: { ...f, ...t, up: normalisePilotUp(t.up), h: { ...f.h, ...t.h } }, cars: d.cars.includes('ron') ? d.cars : [...d.cars, 'ron'] }; } } catch { } return fresh(); })();
// style, nd et real : réglages des anciens styles, ignorés. story.bank : ancienne bourse de la Story, versée une seule fois dans la bourse commune (la clé disparaît à la sauvegarde suivante)
function save() { if (Benchmark.enfant) return; const nouveaux = Succes.actualise(S, EDITION_ARCADE); if (mode === 'over' && !G?.defi && nouveaux.length) succesNotif(nouveaux); try { const o = localStorage.getItem(KEY); if (o) localStorage.setItem(KEY + '.bak', o); localStorage.setItem(KEY, JSON.stringify(S)); } catch { } }

// Défi du jour : graine et voiture tirées de la date locale, donc identiques pour tous les joueurs ce jour-là
const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const MEDALS = [['Bronze', 200000, 80, '#ff9a5a'], ['Argent', 700000, 160, '#dfe9ff'], ['Or', 2000000, 320, '#fff07a']];
function dayInfo() { const k = dayKey(), seed = [...'caraddict' + k].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0, r = rng(seed); return { k, seed, car: Math.floor(r() * 5), z: Math.floor(r() * 6), bend: r() * 1000 }; }
const dayRec = () => S.dy && S.dy.d === dayKey() ? S.dy : { d: dayKey(), best: 0, n: 0, medal: 0 };

const MISSIONS = [ // [texte, statistique, paliers]
  ['Frôle {n} voitures en une course', 'near', [8, 18, 35, 60]],
  ['Passe {n} checkpoints en une course', 'cps', [2, 4, 6, 9]],
  ['Ramasse {n} éclats en une course', 'orbs', [40, 90, 160, 260]],
  ['Atteins le multiplicateur ×{n}', 'maxMult', [3, 5, 7, 8]],
  ['Décolle de {n} tremplins en une course', 'jumps', [2, 4, 7, 10]],
  ['Pulvérise {n} voitures en une course', 'smash', [10, 60, 130, 260]],
  ['Parcours {n} m en une course', 'dist', [4000, 8000, 13000, 20000]],
  ['Dépasse {n} km/h', 'top', [176, 192, 208, 224]],
  ['Roule {n} m sans accident', 'clean', [1500, 3000, 5000, 8000]],
  ['Checkpoints passés à moins de 3 s : {n}', 'extr', [1, 2, 3, 4]],
  ['Tronçons sans faute en une course : {n}', 'perf', [1, 2, 3, 5]],
];
const mGoal = a => MISSIONS[a.m][2][Math.min(a.t, 3)], mPay = a => 60 + Math.min(a.t, 3) * 70, mText = a => tr(MISSIONS[a.m][0], { n: fmt(mGoal(a)) });

// ---------------------------------------------------------------- Partie
const TRAFFIC_V = 36, LANES = [-7, -2.35, 2.35, 7];
let mode = 'load', G = null, seed = Math.random() * 1000, carI = 0;
let turboIII = ImpulsionIII.fresh();
let sq = 0, sqv = 0, wheelie = 0, lag = 0, lean = 0, intro = 0;
let sway = 0, swv = 0, camV = 0; // balancement de caisse, inertie de la caméra
let kx = 0, kvx = 0, ky = 0, kvy = 0, sloT = 0, sloD = 1, lastSlo = -9; // recul de caméra dirigé, ralenti
let trauma = 0, stopUntil = 0, fovKick = 0, headAcc = 0, camX = 0, clock = 0, menuT = 0;
let shotK = 0, shot = null, duoF = 1; // plan de caméra du trou de souris : présence à l'écran, cadrage, vitesse du temps
const calm = () => S.calm ? .25 : 1;
const ZN = () => ZONES[G.z]; // ambiance en cours, choisie à chaque embranchement
const FORK_L = 300; // longueur de l'embranchement avant la porte
const gateS = () => G.sp || G.sc ? 1e7 : G.sw ? G.sw.gate : G.cpS[G.cp], forkL = () => G.sw ? 190 : FORK_L, roadF = () => (G.risk ? 2 : 1) * (G.sw ? G.sw.m : 1), motoF = () => moto() ? 2 : 1, PF = () => roadF() * motoF(); // prochaine porte, longueur d'approche, multiplicateurs de points : route, moto, total
// Hasard à graine : une même graine donne le même parcours
function rng(a) { const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; f.copy = () => rng(a); return f; } // copy : même suite à partir d'ici, pour le rembobinage
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function newGame(demo, D = null, rush = false, story = false) {
  turboIII=ImpulsionIII.fresh(); Snd.coupeImpulsionIII();
  story = !EDITION_ARCADE && story;
  G = { story, s: 40, x: 0, tx: 0, vx: 0, y: 0, vy: 0, v: demo ? 34 : 48, t: 28, score: 0, combo: 0, comboT: 0, comboM: 4, pool: 0, acts: [], dog: 0, dg: 0, dgR: 0, jr: false, fury: 15, furyN: 15, hx: 0, smashRow: 0, bestPool: 0, maxCombo: 0, mult: 1, energy: 45, boost: false, boostT: 0, latch: false, turboLevel: 0, deuxRoues: DeuxRoues.fresh(), free: 0, pad: 0, inv: 0, pw: { magnet: 0, hyper: 0, shield: false }, cars: [], items: [], fx: [], bits: [], rings: [], nextRow: 0, nextItem: 260, nextPow: 620, nextRamp: 1050, nextPad: 480, lastPow: '',
    cp: 0, cpS: [], z: 0, risk: false, side: 0, path: 1, route: [0], opt: null, J: null, sw: null, sp: null, hang: null, wall: null, wr: null, thr: 0, fly: null, liftS: 0, liftK: 'lift', seed: Math.floor(Math.random() * 2 ** 31), st: { dogaan: 0, near: 0, cps: 0, orbs: 0, maxMult: 1, jumps: 0, smash: 0, dist: 0, top: 0, clean: 0, extr: 0, perf: 0 }, cleanS: 40, hitN: 0, near0: 0, perf: 0, mg: 0, sideL: -9, sideR: -9, duo: null, duoN: 0, duoAt: -99, cine: { n: 0, at: -99 }, safe: 0, dead: 0, crush: 0, fall: 0, steer: 0, roll: 0, spin: 0, wh: 0, wa: 0, wv: 0, whK: false, chain: 0, chainT: 0, rec: false, demo, coast: false, lastTick: 9, hintT: 0, ramp: null };
  if (!demo) G.t = !D && S.runs < 3 ? 26 : 20; // les trois premières courses démarrent plus doucement
  if (story) G.clues = Story.plan();
  if (D) { if (D.defi) G.defi = D.defi; else G.daily = D; G.seed = D.seed; G.z = D.z; G.route = [D.z]; seed = D.bend; }
  let s = 40; for (let i = 0; i < 60; i++) { s += secLen(i); G.cpS.push(s); }
  $('fork').classList.remove('on'); if (demo) { for (const q of [-1, 1]) portals[q].visible = signs[q].visible = false; $('jam').classList.remove('on'); } else if (rush) setupRush(); else if (G.defi) sectionDefi(D); else section(G.s, 60);
}
// Epreuve sans portes ni raccourcis ; le trafic déterministe conserve une voie libre.
let defiChrono = 0, defiRewindBest = 0;
const defiStats = () => ({ ...G.st, rewBest:Math.floor(defiRewindBest + 1e-6) });
function sectionDefi(D) {
  const e=Defis.get(D.defi),g=G; g.cpS[0]=100000; g.t=defiChrono=e.duree; g.energy=100; defiRewindBest=0;
  if(e.minV)g.v=e.minV;
  g.Rt=rng(g.seed); g.Ri=rng(g.seed ^ 0x5bd1e995); g.opt={[-1]:{z:g.z,risk:false},1:{z:g.z,risk:false}};
  g.nextItem=g.nextPow=g.nextRamp=g.nextPad=Infinity; g.liftS=0;
  if(e.id==='dogaan') g.dog=100;
  if(e.id==='fury') g.fury=5; // apprentissage : quelques frôlements suffisent à déclencher la vraie Fureur
  if(e.id==='wall') wallRoll(g.s,g.seed);
  if(e.id==='magnet') {
    for(let d=90;d<1300;d+=430){
      g.items.push({k:'pow',id:'magnet',s:g.s+d,x:0,y:1.7});
      for(let i=0;i<18;i++)g.items.push({k:'orb',s:g.s+d+35+i*12,x:Math.sin(i*.65)*3.2,y:.8});
    }
  }
  if(e.id==='shield') for(let d=95;d<1800;d+=400)g.items.push({k:'pow',id:'shield',s:g.s+d,x:0,y:1.7});
  if(e.id==='space') { enterSpace(); return; }
  const spacing=e.espacement||55;
  for(let d=110;d<450;d+=spacing) row(g.s+d);
  g.nextRow=spacing;
}
// Un tronçon va d'une porte à la suivante. Son contenu ne dépend que de la graine et de la route choisie.
function section(base, first = 0) {
  const g = G, k = g.cp, gate = g.cpS[k], sd = g.seed ^ Math.imul(k + 1, 0x9E3779B1) ^ Math.imul(g.path, 0x85EBCA6B); g.Rt = rng(sd); const r = g.Ri = rng(sd ^ 0x5bd1e995); g.side = 0; g.lastPow = '';
  g.nextItem = base + 150 + first + r() * 60; g.nextPow = base + 330 + r() * 300; g.nextRamp = base + 520 + r() * 500; g.nextPad = base + 260 + r() * 300;
  // Deux ambiances différentes, de préférence pas encore visitées
  let zs = shuffle([0, 1, 2, 3, 4, 5].filter(z => z !== g.z && !g.route.slice(-5).includes(z)), r); if (zs.length < 2) zs = zs.concat(shuffle([0, 1, 2, 3, 4, 5].filter(z => z !== g.z && !zs.includes(z) && !g.route.slice(-3).includes(z)), r));
  const hard = r() < .5 ? -1 : 1; g.opt = { [hard]: { z: zs[0], risk: true }, [-hard]: { z: zs[1], risk: false } }; 
  showOpt(); g.liftS = k && k % 2 === 0 ? base + 60 + r() * 110 : 0; g.liftK = (r() < .12 || !g.daily && !(g.story ? S.story.h.sp : S.sp)) && (!g.story || Story.space()) ? 'hangar' : 'lift'; if (g.story) Story.section(base);
  // le camion-fusée est très rare, sauf la toute première fois
  if (ZN().props === 'ring') { g.nextRamp = Infinity; g.liftS = 0; } // Hypertunnel : sous les arceaux, ni rampe ni camion-tremplin (#19)
  // Avant-goût dans chaque branche : la route risquée paie déjà plus
  for (let i = 0; i < 14; i++) { const s = gate - 170 + i * 9; g.items.push({ k: 'orb', s, x: hard * 4.7 + Math.sin(i * .7) * 2, y: .8 }); if (i % 2) g.items.push({ k: 'orb', s, x: -hard * 4.7, y: .8 }); } g.items.push({ k: 'pad', s: gate - 215, x: hard * 4.7, y: 0 });
  g.J = null; g.jr = false; $('jam').classList.remove('on'); wallRoll(base + first, sd); jamRoll(base + 330);
  let rel = 190; while (rel < 460) { row(base + rel); rel += gap(); } g.nextRow = gap();
}
// DOGAAN, le pouvoir ultime. dur = durée (s), r = rayon de l'aura (m, trois largeurs de voiture), v = vitesse en plus de la Fureur (m/s),
// gain = charge par point de combo à ×8 (sur 100), jam = chance d'embouteillage par tronçon quand il est prêt, pts = points des voitures de l'embouteillage,
// ext, more, sec = citernes percutées de face qui comptent par embouteillage, mètres de bouchon et secondes données par chacune
const DOGAAN = { dur: 6, r: 5.5, v: 15, gain: 4, jam: .7, pts: 2, ext: 3, more: 180, sec: 1 };
// Embouteillage : un tirage par tronçon, seulement quand DOGAAN est prêt. Une voie sinueuse, balisée d'éclats, reste libre pour qui garde le pouvoir.
function jamRoll(from) {
  const g = G, gate = g.cpS[g.cp], L = 620, room = gate - FORK_L - 60 - L - from; if (g.jr || g.J || g.dog < 100 || g.demo || g.rush || g.hang || g.fly || g.wr || room < 0 || g.items.some(o => o.v) || g.wall && g.wall.a < from && g.wall.b + WALL.jam + WALL.jamMax > from) return;
  g.jr = true; const q = rng(g.seed ^ Math.imul(g.cp + 1, 0x9E3779B1) ^ 0x2545F491); if (q() > DOGAAN.jam) return; if (g.wall && g.wall.b > from) wallOff(); // DOGAAN prêt : l'embouteillage passe avant la façade
  const a = from + q() * Math.min(room, 220), J = g.J = { a, b: a + L, n: 0, all: 0, st: 0, pts: 0, q, next: LANES.map(() => a + q() * 7), tail: LANES.map(() => a - 2), ext: 0, grow: false, gold: a + 60 + q() * 60, path: [] }; g.liftS = 0;
  for (let i = 0, l = 1 + Math.floor(q() * 2); i < 3; i++) { J.path.push({ s: i ? a + L * i / 3 : -1e9, l }); l = l === 0 ? 1 : l === 3 ? 2 : l + (q() < .5 ? -1 : 1); }
  fillJam(a + L); for (let s = a - 50; s < a + L; s += 10) g.items.push({ k: 'orb', s, x: jamX(J, s), y: .8 });
}
const JAM_TURN = 45; // demi-longueur (m) du changement de voie, où les deux voies sont libres
const jamFree = (J, l, s0, s1) => J.path.some((p, i) => p.l === l && s1 > p.s - JAM_TURN && s0 < (J.path[i + 1] ? J.path[i + 1].s : 1e9) + JAM_TURN);
const jamX = (J, s) => J.path.reduce((x, p, i) => { const f = clamp((s - p.s) / JAM_TURN / 1.4 + .5, 0, 1); return i ? lerp(x, LANES[p.l], f * f * (3 - 2 * f)) : LANES[p.l]; }, 0);
// Façade (#56) : en ville, un tremplin au bord de la route mène sur la façade, au-dessus du trafic. g.wall = le tremplin et la façade du tronçon, g.wr = le passage en cours.
function wallRoll(base, sd) {
  const g = G, r = rng(sd ^ 0x3C6EF372); g.wall = null; if (ZN().props !== 'tower') return;
  const a = base + WALL.from + r() * WALL.pick, b = a + WALL.ramp + WALL.len, q = r() < .5 || (g.clues || []).some(c => c.s > a - 40 && c.s < b + 40) ? -1 : 1; if (b + WALL.jam + WALL.jamMin > g.cpS[g.cp] - FORK_L - 20) return;
  g.wall = { a, b, q }; /* les indices de la Story sont à droite de la route */ for (let s = a + WALL.ramp + 20, i = 0; s < b - 20; s += 13, i++) g.items.push({ k: 'orb', s, x: wallX(s), y: 1, w: true }); // w : posé sur la façade, x monte ou descend
}
function wallOff() { G.wall = null; G.items = G.items.filter(o => !o.w); }
const wrAt = () => { const w = G.wr; return w && (w.out ? leapAt(w.q, w.y0, w.t) : wallAt(w.q, w.k)); };
const wrF = () => { const w = G.wr, u = w.out ? w.t / leapT(w.y0) : w.k; return 1 - WALL.slow * (S.calm || !w.out ? .5 : 1) * Math.sin(Math.PI * clamp(u, 0, 1)) ** 2; }; // le temps ralentit et repart sans à-coup, au milieu de la bascule puis du saut
function wallStep(dt) {
  const g = G, W = g.wall; let w = g.wr;
  const move = d => { g.x += d; g.tx += d; camX += d * .86; }; // le repère change, pas la place de la voiture
  if (!w) { if (!W || g.fly || g.hang || g.duo) return; const d = g.s - W.a, x = g.x * W.q; if (d < -230 || d > WALL.ramp) return;
    if (!W.said) { W.said = true; big('Façade !', 'Prends le tremplin au bord'); Snd.play('horn'); }
    if (d < 0) { if (d > -70 && x > WALL.edge - .7 && g.vx * W.q > -4) { const e = (WALL.mid - .6 - x) * (1 - Math.exp(-dt * 3)) * W.q; g.x += e; g.tx += e; } return; } // au bord de la route, la voiture se cale d'elle-même dans l'axe ; s'écarter suffit pour y renoncer
    if (x < WALL.edge) return;
    if (d > 8 || g.y > 3) { const nx = Math.max(WALL.edge, x - 15 * dt) * W.q; g.x = nx; if (g.vx * W.q > 0) g.vx = 0; g.tx = nx; return; } // trop tard : le flanc du tremplin repousse, sans punir
    w = g.wr = { q: W.q, k: 0, out: false, t: 0, y0: 0 }; move(-W.q * WALL.mid); g.y = g.vy = 0; g.st.jumps++; Snd.play('whoosh', 0, W.q * .5); Snd.slam(1.1, 420); buzz(24); wallGoods(); wallJam(); Snd.play('boost'); feel(.2, 0, 14); }
  if (g.comboT > 0) g.comboT = g.comboM; // la façade tient le combo
  if (w.out) { g.x = g.tx = g.vx = 0; w.t += dt; if (w.t >= leapT(w.y0)) wallLand(); return; }
  w.k = Math.max(w.k, clamp((g.s - W.a) / WALL.ramp, 0, 1));
  if (w.k < 1) { const e = Math.exp(-dt * 4); g.x *= e; g.vx *= e; g.tx = g.x; } // sur le tremplin, la voiture glisse vers le milieu
  else if (Math.abs(g.x) > WALL.w) { g.x = WALL.w * Math.sign(g.x); if (g.vx * g.x > 0) g.vx = 0; } g.tx = clamp(g.tx, -WALL.w, WALL.w);
  if (g.s > W.b) wallLeap();
}
const wallX = s => Math.sin((s - G.wall.a - WALL.ramp - 20) / (baseV(G.cp) + WALL.v) / WALL.wave * 6.283) * 3; // la ligne des éclats sur la façade
function wallGoods() { // les bonus de la route montent sur la façade, sur la ligne des éclats ; le reste s'efface : tout ce qu'on voit du mur peut s'attraper
  const g = G, W = g.wall, a = W.a + WALL.ramp + 40, b = W.b - 25; g.items = g.items.filter(o => o.w || o.k === 'pow' && o.s > g.s || o.s > b);
  for (const o of g.items) if (o.k === 'pow' && o.s < W.b) { o.s = clamp(o.s, a, b); o.x = wallX(o.s); o.w = true; }
}
function wallJam() { // un bouchon attend au point de chute, sur toute la largeur : seul celui qui prend le mur le rencontre. Il se remplit loin devant, pendant la bascule
  const g = G, a = g.wall.b + WALL.jam, b = Math.min(a + WALL.jamMax, g.cpS[g.cp] - FORK_L - 20), q = rng(g.seed ^ Math.imul(g.cp + 1, 0x9E3779B1) ^ 0x3C6EF372); g.cars = g.cars.filter(c => c.s < a - 10 || c.s > b + 20); g.items = g.items.filter(o => o.w || !o.v && (o.s < a - 60 || o.s > b)); g.liftS = 0;
  g.J = { wall: true, a, b, n: 0, all: 0, st: 1, pts: 0, q, next: LANES.map(() => a + q() * 7), tail: LANES.map(() => a - 2), ext: DOGAAN.ext, grow: false, gold: a + 95 + q() * 40, path: [{ s: -1e9, l: -1 }] }; fillJam(b); // l: -1, aucune voie libre ; ext au maximum : la citerne n'allonge pas ce bouchon et ne rend pas de temps
}
function wallLeap() { // le coin de l'immeuble éclate, la voiture s'arrache du mur
  const g = G, w = g.wr, x = w.q * WALL.x; w.out = true; w.y0 = WALL.h + g.x * w.q; camX -= g.x * .86; g.x = g.tx = g.vx = 0; g.energy = 100;
  bits(x, w.y0, g.s + 7, g.v * .98, 18, 13, WHITE); for (let i = 0; i < 5; i++) fire(x + w.q * i * .5, w.y0 - 3 + i * 1.6, g.s + 6 + i, g.v * .93, 2.2, .5, 0, -w.q * 3, 3);
  act('Façade', WALL.pts, 3, '#66ffb0'); Snd.play('jump'); Snd.play('boom', 4, w.q * .5); Snd.slam(1.1, 300); feel(.55, .05, 14); kickCam(-w.q * 5, 4); sqv += 5; buzz([30, 20, 40]);
}
function wallLand() { // l'atterrissage souffle tout : gerbe de feu qui s'ouvre sur les côtés, ondes, voitures projetées ; le milieu de la route reste visible
  const g = G, q = g.wr.q; g.wr = g.wall = null; g.x = g.tx = q * WALL.land; camX += q * WALL.land * .86; g.y = .01; g.vy = -20; g.safe = 1.6; // protégé sans clignoter
  for (const d of [-1, 1]) for (let i = 0; i < 5; i++) { fire(g.x + d * (2 + i * 1.5), .9 + i * .3, g.s + 5 - i, g.v * (1 - i * .015), 2.6 - i * .2, .6 + i * .05, 0, d * (10 + i * 2), 4 + i); if (i % 2) fire(g.x + d * (3 + i), 1.2, g.s + 3, g.v * .97, 2.4, 1, 1, d * 9, 5); }
  for (const d of [-1, 1]) bits(g.x + d * 2, .4, g.s + 6, g.v * 1.02, 11, 15, WHITE); for (const [r, d, k] of [[18, .4, 0], [34, .6, 1], [52, .8, 0]]) g.rings.push({ x: g.x, s: g.s, v: g.v * .95, t: 0, d, r, k });
  g.pw.hyper = Math.max(g.pw.hyper, .7); for (const c of g.cars) { const dz = c.s - g.s; if (!c.fly && !c.gold && dz > -12 && dz < WALL.hit) c.dom = .02 + Math.max(0, dz) * .005; } // l'onde de choc court dans le bouchon, puis jam() garde la Fureur jusqu'au bout
  GFX.dgT = 0; const wide = innerWidth > innerHeight; sfx('act', 'ドガァァン', 50 - q * (wide ? 28 : 16), wide ? 50 : 40, -q * 7, true, 900);
  feel(1, .12, 24); lag = 1.8; kickCam(0, -10); Snd.play('tank', 0, 0); Snd.play('fury'); Snd.slam(1.3, 220); buzz([60, 30, 140]);
}
// Remplit la file jusqu'à "to", voie par voie. Une citerne dorée revient régulièrement : elle souffle tout autour d'elle.
function fillJam(to) {
  const g = G, J = g.J, q = J.q, z = ZN(), cols = paint(z);
  for (;;) { let l = 0; for (const i of [1, 2, 3]) if (J.next[i] < J.next[l]) l = i; let s = J.next[l]; if (s > to - 8) return; const gold = s > J.gold, r = q(), t = gold ? 'truck' : r < .72 ? 'sedan' : r < .87 ? 'bike' : 'truck', len = CARLEN[t]; if (J.path && jamFree(J, l, s, s + len)) { J.next[l] = s + 8; continue; } s += len / 2;
    if (gold) J.gold = s + 125 * (1 + (g.rush ? (s - J.a) / 5200 : 0)) + q() * 30; g.cars.push({ s, x: LANES[l] + (q() - .5) * .7, l, k: t, w: CARW[t], len, c: gold ? [1, .8, .2] : cols[Math.floor(q() * 5)], gold, rd: q(), v: 0, done: false, move: 0, jam: true }); J.all++; J.next[l] = s + len / 2 + 4.2 + q() * 8; }
}
// Mode Embouteillage : bouchon sans fin, frénésie permanente, 30 s au chrono et +1 s par citerne dorée
function setupRush() {
  const g = G; g.rush = true; g.t = 30; g.cpS = [1e7]; g.Rt = rng(g.seed); const q = g.Ri = rng(g.seed ^ 77); g.z = Math.floor(q() * 6); g.route = [g.z]; g.nextPow = g.nextRamp = g.nextPad = Infinity; g.nextItem = g.s + 260; g.zs = g.s + 2600; g.energy = 100; Snd.nx = [(g.z + 1) % 6];
  const a = g.s + 260; g.J = { a, b: Infinity, n: 0, all: 0, st: 0, pts: 0, q, next: LANES.map(() => a + q() * 7), gold: a + 90 }; fillJam(g.s + 480); $('jam').classList.remove('on');
}
// Une citerne percutée sous DOGAAN allonge la file, sans jamais mordre sur l'approche de l'embranchement. Le trafic déjà placé là lui cède la route.
function growJam() {
  const g = G, J = g.J, b = Math.min(J.b + DOGAAN.more, g.cpS[g.cp] - FORK_L - 60); J.grow = false; if (b < J.b + 40) return;
  g.cars = g.cars.filter(c => c.jam || c.fly || c.s < g.s || c.s > b + 20); g.items = g.items.filter(o => o.k === 'orb' || o.s < J.b - 10 || o.s > b + 20); J.b = b; fillJam(b); jamWord('Bouchon prolongé'); Snd.play('horn');
}
const CARW = { sedan: 2, bike: .9, truck: 2.45 }, CARLEN = { sedan: 4.2, bike: 2.4, truck: 8 };
// Déroulé : annonce, traversée, bilan à la sortie. En mode Embouteillage, la frénésie est permanente.
function jam() {
  const g = G; if (!g.J) jamRoll(g.s + 480); const J = g.J; if (!J) return; const d = J.a - g.s;
  if (J.st === 0 && d < (g.rush ? 260 : 400)) { J.st = 1; big(g.rush ? 'Embouteillage !' : 'Bouchon !', g.rush ? 'Fonce dans le tas' : g.dog >= 100 ? 'DOGAAN est prêt' : 'Suis les éclats'); Snd.play('horn'); }
  if (J.grow) growJam();
  if (g.rush) { fillJam(g.s + 330); if (g.s > g.zs) { g.zs += 2600; g.z = (g.z + 1) % 6; g.route.push(g.z); zc.init = false;  } }
  if (J.st === 1 && d < 95) { J.st = 2; if (g.rush) { J.f = g.furyN; if (!(g.pw.hyper > 0)) { fury(); g.furyN = J.f; } } $('jam').firstChild.textContent = '0'; $('jam').lastChild.textContent = tr('voitures pulvérisées'); serie = 0; }
  if (J.st === 2) { if (g.rush) g.pw.hyper = Math.max(g.pw.hyper, .7); else if (J.wall) { if (!g.wr) g.pw.hyper = Math.max(g.pw.hyper, .5); } else if (g.dg > 0) g.t = Math.max(g.t, .5); $('jam').classList.toggle('on', J.n > 0); // le chrono ne peut pas finir au milieu de la fête
    if (g.s > J.b) { J.st = 3; J.end = clock; if (J.wall) g.pw.hyper = Math.max(g.pw.hyper, 1.6); /* le temps que l'élan retombe, avant le trafic normal */ $('jam').classList.remove('on'); if (!J.n) return; $('word').classList.remove('go'); const all = J.n >= J.all * .9, b = all ? 5000 : 0; if (b) J.pts += pts_(b); big(tr('{n} voitures !', { n: J.n }), all ? tr('Route nettoyée, +{n}', { n: fmt(J.pts * g.mult) }) : '+' + fmt(J.pts * g.mult)); Snd.play('buy'); feel(.5, .07, 10); } }
}
let lastBoom = 0, lastPow = 0, lastOno = -9;
// Onomatopées du style manga : une d'ambiance et une d'action au maximum
const ONO = 'ギュイーンドガッシュゴォオァ', sfxAt = {}; let wasFast = false, fastT = 0, wasSw = false, wasSp = false;
function sfx(slot, t, left, top, rot, red, ms, vert) {
  sfxAt[slot]?.remove(); const d = sfxAt[slot] = document.createElement('div'); d.className = 'ono' + (red ? ' r' : '') + (vert ? ' v' : ''); const n = t.length; d.innerHTML = [...t].map((c, q) => `<b data-c="${c}" style="font-size:${vert ? .85 + q * .12 : red ? 1.2 - q * .14 : .8 + q * .1}em;rotate:${(hash(q + n) - .5) * 12}deg">${c}</b>`).join(''); d.style.cssText = `left:${left}%;top:${top}%;--r:${rot}deg;--ms:${ms}ms`; $('hud').append(d); setTimeout(() => d.remove(), ms); }
function ono(t, x, y, z, k = 1) { if (k < 1.4 && clock - lastOno < .5) return; lastOno = clock; const v = new THREE.Vector3(x, y, z).project(camera); if (v.z > 1) return; const s = v.x < 0 ? -1 : 1, m = innerWidth < 700; sfx('act', 'ドガッ', 50 + s * (m ? 27 : 25), clamp(50 - v.y * 50 - 8, 38, 52), s * 12, true, 350); }
function drone(g, fast) { // paliers de vitesse, départ du turbo, entrées des égouts et de l'espace
  if (mode !== 'run') return; const m = innerWidth < 700;
  if (g.sw && !wasSw) sfx('amb', 'ゴオオオ', m ? 86 : 90, 52, 4, false, 700, true); else if (g.sp && !wasSp) sfx('amb', 'シュゴォ', m ? 84 : 84, 60, -58, false, 800);
  else if (fast && !wasFast) { fastT = clock; if (clock - lastOno > .5) sfx('act', 'ドシュッ', m ? 77 : 70, 66, -24, true, 450); }
  else if (fast && fastT && clock - fastT > .9 && !g.sw && !g.sp) { fastT = 0; sfx('amb', 'ギュイーン', m ? 24 : 16, 50, -20, false, 550); }
  wasFast = fast; wasSw = !!g.sw; wasSp = !!g.sp; }
// ---- Explosions. Feu, débris et anneaux avancent avec la voiture : à vitesse élevée, tout ce qui reste sur place disparaît aussitôt.
const HEAVY = () => S.calm || S.gfx === 'Économie' || GFX.q < .65; // moins de matière si le téléphone peine
function fire(x, y, s, v, r, d, k = 0, vx = 0, vy = 2) { const F = G.fx; if (F.length >= (HEAVY() ? 26 : FIRE.max)) { if (k || r < 2) return; F.shift(); } F.push({ x, y, s, v, vx, vy, r, d, k, t: 0, h: Math.random() }); }
function bits(x, y, s, v, n, p, c) { if (HEAVY()) n = Math.ceil(n / 2); while (n--) { if (G.bits.length > 90) G.bits.shift(); const a = Math.random() * 6.283; G.bits.push({ x, y: y + .3, s, v: v * (.72 + Math.random() * .5), vx: Math.cos(a) * p * (.5 + Math.random()), vy: p * (.5 + Math.random() * 1.1), a: a, b: a * 2, ra: Math.random() * 24 - 12, rb: Math.random() * 24 - 12, k: Math.random() < .3 ? 'wheel' : 'panel', z: .55 + Math.random() * .75, c, l: 1.5 + Math.random() }); } }
function boom(x, y, s, v, p, c) { // p : 1 voiture, 2 poids lourd, 4 citerne
  const n = p > 3 ? 9 : p > 1.5 ? 4 : 2, g = G, side = Math.sign(x - g.x) || 1;
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = i ? .9 * p * Math.random() + .4 : 0; fire(x + Math.cos(a) * q + side * .4, y + .6 + Math.abs(Math.sin(a)) * q * .8, s + Math.sin(a) * q, v, (i ? 1.5 + Math.random() : 2.3) * (.62 + p * .38), .42 + Math.random() * .22 + p * .09, 0, side * (1 + Math.random() * 3) + Math.cos(a) * p, 3 + Math.random() * 3 * p); }
  if (p > 1.5) for (let i = 0; i < p * 1.5; i++) fire(x + (Math.random() - .5) * p * 2, y + 1 + Math.random() * p, s, v * .97, 1.6 + p * .55, 1 + Math.random() * .4, 1, (Math.random() - .5) * 5, 4 + p * 1.6);
  bits(x, y, s, v, p > 3 ? 22 : p > 1.5 ? 9 : 4, 6 + p * 3, c);
}
// Les flammes sont rejetées derrière le véhicule, sans débris ni effet sur les collisions.
const ECLAT_TURBO = [{ n: 0, rayon: 0, duree: 0 }, { n: 3, rayon: 3.9, duree: .28 }, { n: 5, rayon: 5.7, duree: .35 }, { n: 9, rayon: 7.8, duree: .44 }];
function impulsionTurbo(niveau) {
  if (S.calm || Benchmark.enfant) return;
  const g = G, p = ECLAT_TURBO[niveau]; if (!p) return;
  const n = HEAVY() ? Math.ceil(p.n / 2) : p.n;
  for (let i = 0; i < n; i++) {
    const cote = i % 2 ? 1 : -1;
    fire(g.x + cote * (.55 + (i >> 1) * .31), g.y + .45, g.s - 1.6 - (i >> 1) * .24, g.v * .87, .95 + niveau * .33 + (i >> 1) * .20, p.duree, 0, cote * (2 + niveau * .9), .65 + niveau * .25);
  }
  if (g.rings.length < 18) g.rings.push({ x: g.x, s: g.s - 1.5, v: g.v * .8, t: 0, d: p.duree + .08, r: p.rayon, k: 0 });
  if (niveau === 3) {
    const q = new THREE.Vector3(g.x, g.y + .75, .2).project(camera);
    const x = Number.isFinite(q.x) ? clamp((q.x * .5 + .5) * innerWidth, 0, innerWidth) : innerWidth * .5;
    const y = Number.isFinite(q.y) ? clamp((.5 - q.y * .5) * innerHeight, 0, innerHeight) : innerHeight * .67;
    OndeTurbo.lance(x, y, innerWidth, innerHeight);
  }
}
const RechargeFX = creerRechargeFX(document), OndeTurbo = creerOndeTurbo(document);
// La ponctuation ne change jamais les règles des défis ni les parcours compétitifs fixes.
function bloqueImpulsionIII() {
  const g=G;
  return Benchmark.enfant || S.calm || mode!=='run' || !g || g.demo || g.defi || g.daily || g.rush || g.dead || g.sc || g.coast ||
    g.duo || g.wr || g.fly || g.hang || g.sw || g.sp || g.y>.1 || g.dg>0 || g.pw.hyper>0 ||
    Rew.on || Rew.ask || Rew.slo || Rew.sloK<.98 || sloT>0 || duoF<.98 ||
    performance.now()<stopUntil || Turbo.niveau(g)!==3;
}
function annuleImpulsionIII() { ImpulsionIII.annule(turboIII); Snd.coupeImpulsionIII(); }
function rechargeVisuelle(type, gain, cote = 0) {
  if (!Benchmark.enfant && ((type === 'turbo' && !['boost-1','boost-2','boost-3'].some(id=>Tuto.seen(id))) || (type === 'temps' && !Tuto.seen('slo') && !Tuto.seen('rew')))) return;
  if (mode === 'run' && !Benchmark.enfant && !S.calm && !G.dead && !Rew.on) RechargeFX.ajoute(type, gain, cote);
}
function origineRecharge(cote) {
  const p = new THREE.Vector3(G.x + (cote || (G.vx >= 0 ? 1 : -1)) * 1.25, G.y + .9, 0).project(camera);
  return { x: clamp((p.x * .5 + .5) * innerWidth, innerWidth * .12, innerWidth * .88), y: clamp((.5 - p.y * .5) * innerHeight, innerHeight * .52, innerHeight * .83) };
}
function stepFx(dt) {
  const g = G; for (const L of [g.fx, g.bits, g.rings]) for (let i = L.length - 1; i >= 0; i--) { const o = L[i]; o.s += o.v * dt; const dead = L === g.bits ? (o.l -= dt) <= 0 : (o.t += dt / o.d) >= 1; if (dead || o.s < g.s - 12) { L.splice(i, 1); continue; } if (L === g.rings) continue;
    o.x += o.vx * dt; o.y += o.vy * dt; if (L === g.fx) { o.vy *= Math.exp(-dt * 1.6); o.vx *= Math.exp(-dt * 2); } else { o.vy -= 26 * dt; o.a += o.ra * dt; o.b += o.rb * dt; if (o.y < .15) { o.y = .15; o.vy = Math.abs(o.vy) * .5; o.vx *= .75; o.v *= .82; } } }
}
function slowmo(d) { if (clock - lastSlo < 3.2) return false; lastSlo = clock; sloT = sloD = S.calm ? d * .5 : d; return true; }
const kickCam = (x, y) => { kvx += x; kvy += y; };
// Paliers de destruction affichés sous le compteur
const TIERS = [[20, 'Carnage'], [50, 'Ravage'], [100, 'Dévastation'], [200, 'Cataclysme'], [400, 'Apocalypse'], [800, 'Fin du monde']];
let serie = 0, serieT = -9;
const jamWord = w => { const q = $('jam').lastChild; q.textContent = shout(w); q.animate([{ transform: 'scale(2.6)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,1.6,.4,1)' }); };
function blast(c, chain) { // une voiture de l'embouteillage s'envole, ses voisines suivent
  const g = G, J = g.J, side = Math.sign(c.x - g.x) || 1, z = c.s - g.s; launch(c, 1.3 + Math.random()); c.fly.vx = side * (9 + Math.random() * 17); // toujours vers l'extérieur et vers l'avant, la vue reste dégagée
  c.fly.rx *= 2; c.fly.rz *= 2; c.v = g.v * (1.08 + Math.random() * .4) + 10; J.n++;
  if (!chain && !c.gold && J.n % 9 === 0 && c.k !== 'truck') { c.v = g.v * .76; c.fly.vx = side * 12; c.fly.vy = 27; c.fly.rx = 9; Snd.play('whoosh', 0, side * .5); } // celle-ci passe au-dessus de la caméra
  else if (!c.gold && Math.random() < .5) c.fly.fuse = .14 + Math.random() * .55; // elle éclatera en vol
  g.st.smash++; J.pts += pts_(chain ? 60 : 100 + Math.min(J.n, 60) * 2); addCombo(1); g.comboT = g.comboM; if (g.acts[g.acts.length - 1] !== 'Carnage') g.acts = ['Carnage'];
  const e = $('jam').firstChild; e.textContent = J.n; e.animate([{ transform: `scale(${c.gold ? 1.9 : 1.3}) rotate(${J.n % 2 ? 4 : -4}deg)` }, { transform: 'none' }], { duration: c.gold ? 420 : 160, easing: 'cubic-bezier(.2,1.6,.4,1)' });
  const T = TIERS.find(q => q[0] === J.n); if (T) { jamWord(T[1]); Snd.play('level', 2 + TIERS.indexOf(T)); fovKick = Math.max(fovKick, 9); }
  if (c.gold) { // la citerne : image d'impact, ralenti, champignon de feu, souffle
    J.pts += pts_(1500); boom(c.x, 1.5, c.s + 3, g.v * .93, 4, [1, .75, .2]); g.rings.push({ x: c.x, s: c.s, v: g.v * .8, t: 0, d: .7, r: 34, k: 1 }, { x: c.x, s: c.s, v: g.v * .8, t: 0, d: .45, r: 18, k: 0 });
    const slow_ = slowmo(.62); feel(.85, slow_ ? .1 : .06, 16); kickCam(-side * 7, 9); Snd.play('tank', 0, side * .3); Snd.slam(slow_ ? 1 : .5, 170); sqv -= 5; lag = Math.max(lag, 1.5); buzz([50, 30, 90]); 
    lastOno = clock + .25; sfx('act', 'ドガァァン', side < 0 ? 34 : 66, 37, side * 7, true, 650);
    if (g.rush) { g.t += 1; $('time').animate([{ transform: 'scale(1.7)', color: '#f7f5ee' }, { transform: 'scale(1)' }], { duration: 400 }); }
    else if (!chain && J.ext < DOGAAN.ext) { J.ext++; J.grow = true; bonusT(DOGAAN.sec, true); } } // jam() allonge la file à l'image suivante : ici, traffic() parcourt encore g.cars
  else { if (!chain || Math.random() < .3) boom(c.x + side * .8, .8, c.s + 2, c.v * .94, c.k === 'truck' ? 2 : chain ? .7 : 1, c.c); ono('', c.x * 1.3, 2.6, -z - 6, 1); }
  if (chain && !c.gold) return; const R = c.gold ? 45 : 12; for (const q of g.cars) if (q.jam && !q.gold && !q.dom && Math.abs(q.x - c.x) < (c.gold ? 20 : 7.5) && q.s - c.s > -5 && q.s - c.s < R) q.dom = .03 + Math.random() * .12 + Math.max(0, q.s - c.s) * (c.gold ? .009 : .004); // une citerne ne saute que si on la percute
  if (c.gold) return; const big_ = c.k === 'truck'; feel(big_ ? .4 : .22, big_ ? .055 : J.n % 6 ? .012 : .035, big_ ? 7 : 3.5); kickCam(-side * (big_ ? 3.4 : 1.7), big_ ? 3 : 1.2); sqv += big_ ? 2.5 : 1.2; if (big_) g.rings.push({ x: c.x, s: c.s, v: g.v * .85, t: 0, d: .4, r: 12, k: 0 });
  if (clock - lastBoom > .075) { lastBoom = clock; serie = clock - serieT < .9 ? serie + 1 : 0; serieT = clock; Snd.play(big_ ? 'truck' : 'boom', serie % 12, clamp((c.x - g.x) * .2, -.6, .6)); buzz(big_ ? 32 : 14); }
}
const paint = z => [z.neon, z.neon2, [.85, .85, .95], [.35, .2, .75], [.95, .55, .15]];
const pts_ = n => { n *= PF() * (G.dg > 0 ? DOGAAN.pts : 1); G.pool += n; return n; };
// Panneaux et portails du prochain choix
function showOpt() {
  const g = G; for (const q of [-1, 1]) { const o = g.opt[q], e = $(q < 0 ? 'fkL' : 'fkR'), Z = ZONES[o.z], name = o.name || Z.name; setPortal(q, o.z, o.risk, name, o.sub); e.style.setProperty('--n', `rgb(${Z.neon.map(v => Math.round(v * 255))})`); e.classList.toggle('risk', !!o.risk); e.firstChild.textContent = tr(name); e.lastChild.textContent = tr(o.sub || (o.risk ? g.story ? 'Dense, éclats ×2' : 'Dense, points ×2' : 'Calme, temps +2 s')); }
}
// ---- Égouts : un camion-tremplin envoie la voiture dans une bouche d'égout, trois salles et deux embranchements plus loin elle ressort sur la route
const GIFTS = [{ id: 'orbs', name: 'Trésor', sub: 'Pluie d\'éclats', z: 2, risk: true }, { id: 'mult', name: 'Jackpot', sub: 'Points ×4', z: 0, risk: true }, { id: 'turbo', name: 'Turbo', sub: 'Plein et rampes', z: 3 }, { id: 'time', name: 'Chrono', sub: 'Temps +4 s', z: 4 }];
function takeOff(o) {
  const g = G; g.v = Math.max(g.v, 92); g.y = 1; const T = 2.1; g.vy = (27 * T * T / 2 - g.y) / T; g.fly = { x: g.x, v: g.v, s: g.s + g.v * T }; g.st.jumps++; Turbo.coupe(g); act('Décollage', 500, 2, '#ffb03a'); Snd.play('jump'); Snd.play('fury'); feel(.5, .08, 15); sqv += 7; wheelie = 1; buzz([20, 20, 50]); big('Accroche-toi !');
}
// Passage hors de la route : tout ce qui suit est repoussé de L mètres, on le retrouve intact au retour
function detour(L) {
  const g = G; g.fly = null; wallOff(); for (const c of g.clues || []) if (c.s > g.s) c.s += L; for (let i = g.cp; i < g.cpS.length; i++) g.cpS[i] += L; for (const k of ['nextItem', 'nextPow', 'nextRamp', 'nextPad']) g[k] += L; g.items = g.items.filter(o => o.s > g.s + 60 && !o.v); for (const o of g.items) o.s += L; g.cars = []; g.side = 0; g.coast = false; g.t = Math.max(g.t, 3); zc.init = false;
}
function backRows() { const g = G; g.cars = []; g.items = g.items.filter(o => o.s > g.s + 30); for (let rel = 230; rel < 460; rel += gap()) row(g.s + rel); g.nextRow = gap(); }
// ---- Camion-fusée : on entre dans la remorque, un réacteur est monté sur la voiture, puis éjection vers les astéroïdes
function hangar(dt) {
  const g = G, h = g.hang, t0 = h.t, at = q => t0 < q && h.t >= q; h.t += dt; g.x += (h.o.x - g.x) * (1 - Math.exp(-dt * 12)); g.tx = g.x; g.vx = 0; g.v = TRAFFIC_V; g.inv = .3; Turbo.coupe(g); h.o.s = g.s + h.d * Math.pow(1 - clamp(h.t / .55, 0, 1), 2) + 1.5;
  if (at(.6)) { Snd.play('bump'); feel(.35); } if (at(.8)) { Snd.play('smash'); feel(.5, .05); sqv -= 6; g.thr = .01; }
  if (at(1.05)) { big('Réacteur monté !'); Snd.play('level', 6); }
  if (h.t > 1.25) { g.thr = Math.min(1, g.thr + dt * 1.6); trauma = Math.max(trauma, .35 + g.thr * .3); if (at(1.3)) Snd.play('boost'); }
  if (h.t > 2.1) { h.o.v = TRAFFIC_V; g.hang = null; g.thr = 1; g.y = .6; g.vy = 26; g.fly = { x: g.x, v: 165, s: 0, space: true }; g.st.jumps++; act('Mise à feu', 1000, 3, '#ffae3a'); big('Mise à feu !'); Snd.play('fury'); Snd.slam(1.2, 300); feel(1, .08, 22); lag = 2.4; wheelie = 1.6; buzz([40, 20, 120]); }
}
function enterSpace() {
  const g = G, L = 2700, s0 = g.s, r = rng(g.seed ^ Math.imul(g.cp + 9, 0x165667B1) ^ g.path); detour(L); g.sp = { s0, end: s0 + L, z: g.z }; g.z = 7; g.y = 0; g.vy = 0; g.inv = 1.5; if (!g.defi) { S.sp = (S.sp || 0) + 1; if (g.story) Story.enterSpace(); save(); } setPortal(-1, g.sp.z, false, 'Retour', 'Vers la route');
  feel(.6, .05, 18); Snd.play('power'); big('Astéroïdes !', g.defi ? 'Suis les éclats et évite les astéroïdes' : 'Esquive, chrono arrêté');
  // Un couloir libre serpente dans le champ, les éclats le dessinent
  let px = 0; for (let s = s0 + 230 * SPD(), i = 0; s < g.sp.end - 130; s += (78 + r() * 16) * SPD(), i++) { const p0 = px; px = clamp(px + (r() - .5) * 10, -6, 6); const n = i < 3 ? 2 : r() < .5 ? 4 : 3;
    for (let k = 0; k < n; k++) { const R = 1.3 + r() * r() * 2.9, side = k % 2 ? 1 : -1, x = px + side * (R * .85 + 2.5 + Math.floor(k / 2) * (3.6 + r() * 2)); if (Math.abs(x) > 12) continue; g.cars.push({ s: s + (r() - .5) * 22, x, l: 0, k: 'rock', R, w: R * 1.55, len: R * 1.5, c: r() < .5 ? ZONES[7].neon : ZONES[7].neon2, rd: r() * 9, dx: side * r() * 1.4, v: 0, done: false, move: 0 }); }
    for (let j = 0; j < 6; j++) { const f = j / 6, u = f * f * (3 - 2 * f); g.items.push({ k: 'orb', s: s - 78 + 34 + j * 7, x: lerp(p0, px, u), y: 1.1 }); } if (i % 7 === 5) g.items.push({ k: 'pow', id: r() < .5 ? 'shield' : 'nitro', s: s + 30, x: px, y: 1.7 }); }
}
function space() {
  const g = G; if (g.s < g.sp.end) return; g.z = g.sp.z; g.sp = null; showOpt(); zc.init = false; backRows(); g.y = 15; g.vy = -2; g.inv = 1.8; flyK = 1; g.thr = 0; act('Rentrée', 2000, 3, '#66ffb0'); feel(.6, .06, 16); Snd.play('fury'); big('Atterrissage !'); 
}
function enterSewer() {
  const g = G, r = rng(g.seed ^ Math.imul(g.cp + 5, 0x27D4EB2F) ^ g.path), L = 1240, s0 = g.s; detour(L);
  g.sw = { s0, end: s0 + L, m: 2, z: g.z, opt: g.opt, room: 0, gate: s0 + 430, r, n: 0 }; g.z = 6; g.y = 6; g.vy = -2; g.inv = 1.2;
  feel(.6, .06, 12); Snd.play('land'); Snd.play('power'); big('Égouts !', 'Points ×2, chrono arrêté'); sewerRoom(s0 + 95 * SPD(), s0 + 430);
}
function sewerRoom(a, b, gift = '') { // rangées de barrages, avec toujours une voie libre marquée par des éclats
  const g = G, w = g.sw, r = w.r, fork = b < w.end - 5; let last = -1; const all = shuffle(GIFTS.filter(o => !g.story || o.id !== 'time'), r); if (fork) { g.opt = { [-1]: all[0], 1: all[1] }; showOpt(); }
  for (let s = a; s < b - 25; s += (72 + r() * 16) * SPD() * (gift === 'orbs' ? 1.15 : 1)) { const split = fork && s > b - 200, n = split ? 1 : r() < .45 ? 3 : 2; let L = shuffle([0, 1, 2, 3], r).slice(0, n); if (split) L = [r() < .5 ? 0 : 1, r() < .5 ? 2 : 3];
    for (const l of L) g.cars.push({ s, x: LANES[l], l, k: 'block', w: 4.1, len: 1.3, c: [1, 1, 1], rd: 0, v: 0, done: false, move: 0 });
    const free = [0, 1, 2, 3].filter(l => !L.includes(l)); for (const l of split || gift === 'orbs' ? free : [free[Math.floor(r() * free.length)]]) for (let i = 0; i < 5; i++) g.items.push({ k: 'orb', s: s - 12 + i * 6, x: LANES[l], y: .8 });
    if (gift === 'orbs') for (let i = 0; i < 8; i++) { const l = i % 4; g.items.push({ k: 'orb', s: s + 26 + i * 4, x: LANES[l], y: .8 }); } if (gift === 'turbo') g.items.push({ k: 'pad', s: s + 34, x: LANES[free[0]], y: 0 }); }
}
function sewer() {
  const g = G, w = g.sw;
  if (g.s >= w.gate) { const o = g.opt[g.side || 1], a = w.gate; w.room++; g.side = 0; g.cars = []; for (let i = g.items.length - 1; i >= 0; i--) if (g.items[i].s < w.end) g.items.splice(i, 1); w.m = o.id === 'mult' ? 4 : 2; if (o.id === 'turbo') g.energy = 100; if (o.id === 'time') g.t = Math.min(60, g.t + 4); w.gate = w.room < 2 ? a + 450 : 1e7; sewerRoom(a + 105 * SPD(), w.room < 2 ? w.gate : w.end - 45, o.id); if (w.room === 2) setPortal(-1, w.z, false, 'Sortie', 'Retour à la route');
    act(o.name, 600, 2, '#fff07a'); feel(.35, .04, 12); Snd.play('check'); big(o.name, o.sub); buzz([20, 30]); }
  if (g.s >= w.end) { const n = w.m; g.sw = null; g.z = w.z; g.opt = w.opt; showOpt(); zc.init = false; backRows(); g.y = .5; g.vy = 17; g.inv = 1.5;
    act('Sortie d\'égout', 1500, 3, '#66ffb0'); feel(.5, .06, 14); Snd.play('jump'); sqv += 6; big('À l\'air libre !'); holeS = g.s; buzz([30, 30, 60]); }
}
let holeS = -1e9, flyK = 0, spK = 0;
const secLen = i => 1500 + Math.min(i, 10) * 110;
const moto = () => !!CARS[carI].moto, halfW = () => CARS[carI].moto ? .46 : DeuxRoues.halfWidth(G.deuxRoues); // la moto se faufile
// Améliorations du pilote, achetées entre les courses. cost = prix de chaque palier ; val = effet affiché pour un palier donné.
const GOAL = 20; // checkpoint à atteindre en Story ; sa scène, le frein, est dans js/histoire.js
const UPS = {
  v: { name: 'Vitesse', step: .16, cost: [220, 600, 1200, 2100, 3300], val: n => fmt(displaySpeed(74 * CARS[carI].speed * (1 + n * UPS.v.step))) + ' km/h' },
  a: { name: 'Accélération', step: .25, cost: [180, 450, 900, 1500, 2400], val: n => '+' + n * UPS.a.step * 100 + ' %' },
  d: { name: 'Temps', step: 1, cost: [220, 600, 1200, 2100, 3300], val: n => REW.max + n * UPS.d.step + ' s' },
  m: { name: 'Aimant', cost: [150, 380, 750, 1200, 1800], val: n => sec(magnetR(n)) + ' m' },
};
// SPD : gain de vitesse de base. Trafic, barrages et astéroïdes plus espacés et virages ramenés à l'allure d'origine : aller plus vite ne rend pas la route injouable.
// Les épreuves chronométrées, le défi du jour et le carnage gardent leurs conditions identiques.
// La clé historique story.up porte les caractéristiques communes : aucun achat à refaire en campagne.
const pilotUp = () => S.story.up;
const lvl = k => G.demo || G.daily || G.defi || G.rush ? 0 : S.story.up[k], SPD = () => 1 + lvl('v') * UPS.v.step, magnetR = n => 2.5 + n * 1.5;
const baseV = n => (74 + Math.min(n, 12) * 2.6) * CARS[carI].speed * SPD();
const gap = () => Math.max(40, (66 - G.cp * 3.8) * (G.cp ? G.risk ? .84 : 1.12 : 1)) * (.85 + G.Rt() * .4) * SPD();
// Temps accordé : calé sur le temps réel d'un bon joueur, avec quelques secondes de marge au début et plus aucune vers le 7e checkpoint.
// L'avance au-delà de KEEP devient des points.
const KEEP = 3, EXTREMIS = 1.5, grant = n => secLen(n) / (74 + Math.min(n, 12) * 2.6) * (.84 + Math.min(n, 6) * .012 - clamp(n - 6, 0, 12) * .02);
// Story : le temps se resserre jusqu'au checkpoint 20, de sorte qu'il demande les améliorations.
const grantStory = n => secLen(n) / (74 + Math.min(n, 12) * 2.6) * (.92 - Math.min(n, 19) * .025);

// Tracé de la route : bruit lissé, avec de vraies lignes droites
const vn = (x, k) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i + k), hash(i + 1 + k), u) * 2 - 1; };
const flat = () => G.sc ? 1 - G.sc.k : 1; // la route du 20e checkpoint se redresse
const curve = s => { const a = vn(s / 230, seed); return .0031 * a * Math.min(1, Math.abs(a) * 1.7) * (G.sp && s < G.sp.end ? .4 : 1) * flat() + (G.sw && s < G.sw.end ? .0016 * vn(s / 75, seed + 90) : 0); };
const slope2 = s => flat() * .00085 * vn(s / 170, seed + 500);
function buildPath() { const F = U.uFk.value; F.z = forkL(); F.x = G.demo ? 1e5 : gateS() - G.s; F.w = 0; F.w = (G.side || 0) * forkW(0); const p = U.uPath.value; let hx = 0, hy = 0, x = 0, y = 0; p[0].set(0, 0); for (let i = 1; i < PATH_N; i++) { const s = G.s + (i - .5) * PATH_STEP; hx += curve(s) * PATH_STEP; hy += slope2(s) * PATH_STEP; hy *= .985; x += hx * PATH_STEP; y += hy * PATH_STEP; p[i].set(x, y); } }

// Chaque rangée laisse toujours au moins une voie libre
function row(s) {
  const R = rng(G.Rt() * 4294967296), a = R(), b = R(), gate = G.cpS[G.cp]; let n = a < clamp(.25 + G.cp * .08 + (G.risk ? .2 : 0), 0, .85) ? (G.cp > 2 && b < (G.risk ? .4 : .25) ? 3 : 2) : 1, L = shuffle([0, 1, 2, 3], R).slice(0, n); if (s > gate || G.J && s > G.J.a - 40 && s < G.J.b + 20) return;
  const near = s > gate - FORK_L - 460; if (near) L = L.filter((l, i) => !L.slice(0, i).some(q => q >> 1 === l >> 1)); // chaque branche garde une voie libre
  for (const l of L) { const r = R(), k = r < .66 ? 'sedan' : r < .84 ? 'bike' : 'truck', z = ZN(), cols = paint(z);
    G.cars.push({ s: s + R() * 10, x: LANES[l], l, k, w: { sedan: 2, bike: .9, truck: 2.45 }[k], len: { sedan: 4.2, bike: 2.4, truck: 8 }[k], c: cols[Math.floor(R() * 5)], rd: R(), v: TRAFFIC_V, done: false, move: !near && G.cp > 0 && k !== 'truck' && r * 7 % 1 < .13 + G.cp * .025 ? 90 + a * 110 : 0 }); }
}
function spawnItems() {
  const H = G.s + 470, R = G.Ri, E = G.cpS[G.cp] - FORK_L, J = G.J; let l;
  if (J && !G.rush) ['nextItem', 'nextPad', 'nextPow', 'nextRamp'].forEach((k, i) => { if (G[k] > J.a - 140 && G[k] < J.b) G[k] = J.b + 30 + i * 30; }); // rien à ramasser sous les voitures à l'arrêt
  if (G.wr) ['nextItem', 'nextPad', 'nextPow', 'nextRamp'].forEach((k, i) => { if (G[k] < J.b) G[k] = J.b + 30 + i * 30; }); // depuis la façade, rien de neuf sur la route dessous
  if (G.wall && !G.rush) ['nextItem', 'nextPad', 'nextPow', 'nextRamp'].forEach((k, i) => { if (G[k] > G.wall.a - 140 && G[k] < G.wall.a + 45) G[k] = G.wall.a + 60 + i * 30; }); // rien à ramasser à travers le tremplin
  while (G.nextItem < Math.min(H, E - 60)) { l = Math.floor(R() * 4); const to = clamp(l + (R() < .5 ? 0 : R() < .5 ? 1 : -1), 0, 3), n = 9; for (let i = 0; i < n; i++) { const f = i / (n - 1), u = f * f * (3 - 2 * f); G.items.push({ k: 'orb', s: G.nextItem + i * 7, x: lerp(LANES[l], LANES[to], u), y: .8 }); } G.nextItem += 150 + R() * 110; }
  while (G.nextPow < Math.min(H, E - 10)) { const w = { nitro: 3, shield: 3, magnet: 3, chrono: G.story ? 0 : 2 }, ks = Object.keys(w).filter(k => k !== G.lastPow && !(k === 'shield' && G.pw.shield && !G.daily)); let r = R() * ks.reduce((a, k) => a + w[k], 0), k = ks[0]; for (const q of ks) { if ((r -= w[q]) <= 0) { k = q; break; } } G.lastPow = k; G.items.push({ k: 'pow', id: k, s: G.nextPow, x: LANES[Math.floor(R() * 4)], y: 1.7 }); G.nextPow += 620 + R() * 280; }
  while (G.nextRamp < Math.min(H, E - 120)) { const x = LANES[Math.floor(R() * 4)]; G.items.push({ k: 'ramp', s: G.nextRamp, x, y: 0 }); for (let i = 0; i < 9; i++) { const f = i / 8; G.items.push({ k: 'orb', s: G.nextRamp + 16 + i * 11, x, y: 2.4 + Math.sin(f * 3.14) * 3.6 }); } G.nextRamp += 950 + R() * 500; }
  while (G.nextPad < Math.min(H, E)) { G.items.push({ k: 'pad', s: G.nextPad, x: LANES[Math.floor(R() * 4)], y: 0 }); G.nextPad += 560 + R() * 420; }
}

// ---- Retours : une seule porte d'entrée, trois intensités
function feel(tr, stop = 0, kick = 0) { trauma = Math.min(1, trauma + tr); if (stop) stopUntil = Math.max(stopUntil, performance.now() + stop * 1000); fovKick = Math.max(fovKick, kick); }
const WORDS = ['', '', 'Chaud', 'Brûlant', 'Féroce', 'Dément', 'Irréel', 'Légendaire', 'Intouchable'];
const sec = n => n.toFixed(1).replace('.', Language.english ? '.' : ',');
const shout = text => tr(text) + (Language.english ? '!' : ' !');
const buzz = ms => { if (Benchmark.enfant) return; try { navigator.vibrate && navigator.vibrate(ms); } catch { } };
function pop(t, c = '#fff') { const d = document.createElement('div'); d.textContent = tr(t); d.classList.toggle('bad', c === LOSS); d.style.color = c; $('pops').prepend(d); while ($('pops').children.length > 2) $('pops').lastChild.remove(); setTimeout(() => d.remove(), 1100); }
for (const id of ['feed', 'voix']) $(id).addEventListener('animationend', e => e.target.classList.remove('go')); // un message fini rend sa place dans la pile
const LOSS = '#ff5468';
function big(t, sub = '', sign = false) { const b = $('big'); b.classList.toggle('sign', sign); b.textContent = tr(t); if (sub) { const s = document.createElement('small'); s.textContent = tr(sub); b.append(s); } b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); }
function word(t) { const w = $('word'); w.textContent = tr(t); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); }
function addCombo(n = 1) { const m0 = G.mult; G.combo += n; G.maxCombo = Math.max(G.maxCombo, G.combo); G.comboT = G.comboM = Math.max(3, 4.2 - G.combo * .035); const raged = G.pw.hyper <= 0 && G.combo >= G.fury; if (raged) fury(); G.mult = Math.min(8, 1 + Math.floor(G.combo / 5)); G.st.maxMult = Math.max(G.st.maxMult, G.mult); if (G.mult > m0) { const e = $('mult'); e.animate([{ transform: 'scale(1.3) rotate(-5deg)' }, { transform: 'scale(1)' }], { duration: 340, easing: 'cubic-bezier(.2,1.6,.4,1)' }); if (!raged) word(WORDS[G.mult]); Snd.play('level', G.mult); fovKick = Math.max(fovKick, 4); }
  if (G.mult === 8 && G.dog < 100 && !(G.dg > 0) && !G.rush && !(G.J?.wall && G.J.st === 2)) { // le bouchon de la façade remplirait la jauge à lui seul
    G.dog = Math.min(100, G.dog + n * DOGAAN.gain); if (G.dog >= 100) { if (Tuto.seen('dogaan')) big('DOGAAN prêt !', device !== 'touch' ? tr('Touche {key}', { key: device==='pad'?padNames.dogaan:nomTouche('dogaan') }) : 'Appuie sur ド'); Snd.play('power'); buzz([20, 40, 20]); } } }
// Le combo : chaque action alimente une cagnotte, multipliée puis encaissée quand la chaîne s'arrête. Un accident la fait perdre.
const pts = n => { n *= PF(); G.pool += n; return '+' + fmt(n); };
function act(name, base, n, c) { // enchaîner des actions différentes rapporte plus
  if (['Frôlé','Ras la tôle','Trou de souris','Deux roues'].includes(name)) base = Math.round(base * Turbo.risque(G.v));
  const fresh_ = !G.acts.slice(-2).includes(name) && G.acts.length > 0; G.acts.push(name); if (G.acts.length > 3) G.acts.shift(); if (fresh_) base = Math.round(base * 1.5); addCombo(n + (fresh_ ? 1 : 0)); pop(tr(name) + ' ' + pts(base), c);
  $('combo').animate([{ transform: 'scale(1.22) rotate(-3deg)' }, { transform: 'none' }], { duration: 230, easing: 'cubic-bezier(.2,1.6,.4,1)' });
}
function bank(end) {
  const g = G; if (g.pool > 0) { const v = g.pool * g.mult, k = clamp(Math.floor(v / 2500), 0, 4); g.score += v; g.bestPool = Math.max(g.bestPool, v); if (!end) { const b = $('banked'); b.textContent = '+' + fmt(v); b.style.setProperty('--z', 1 + k * .16); b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); Snd.play('bank', k); $('score').animate([{ transform: 'scale(1.5)', color: '#f7f5ee' }, { transform: 'none' }], { duration: 420, delay: 380 }); } }
  // Sans nouvelle action, le combo redescend de deux paliers au lieu de tomber à zéro ; seul un accident le casse d'un coup
  g.pool = 0; g.combo = end ? 0 : Math.max(0, g.mult - 3) * 5; g.mult = 1 + g.combo / 5; g.comboT = g.combo ? g.comboM : 0; g.acts = []; g.fury = g.combo ? Math.min(g.fury, g.combo + g.furyN) : g.furyN; g.smashRow = 0;
}
function lose() { if (G.pool * G.mult > 400) { pop(tr('Combo perdu -{n}', { n: fmt(G.pool * G.mult) }), LOSS); Snd.play('lost'); $('combo').animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(90px) rotate(14deg)', opacity: 0 }], { duration: 420 }); } G.pool = 0; G.combo = 0; G.mult = 1; G.comboT = 0; G.acts = []; G.fury = G.furyN; }
function fury() { const g = G; g.furyN = Math.min(60, g.furyN + 8); g.hx = 0; g.pw.hyper = POWERS.hyper.dur; big('Fureur !', 'Pulvérise tout'); Snd.play('fury'); feel(.5, .08, 14); sqv -= 4; wheelie = 1; lag = 1.6; buzz([30, 30, 60]); }
function dogaan() { // déclenché par le joueur, jauge pleine
  const g = G; if (mode !== 'run' || g.dead || Rew.on || g.dog < 100 || g.sc || g.coast || g.rush || g.hang || g.fly || g.wr) return; g.st.dogaan = (g.st.dogaan || 0) + 1; g.dog = 0; g.dg = DOGAAN.dur; g.pw.hyper = Math.max(g.pw.hyper, g.dg); g.dgR = 0; if(!g.defi) S.dog = 1; GFX.dgT = 0;
  $('big').classList.remove('go'); $('shout').animate(S.calm ? [{ opacity: 1 }, { opacity: 1, offset: .8 }, { opacity: 0 }] : [{ opacity: 1, transform: 'scale(2.4) rotate(-9deg)' }, { opacity: 1, transform: 'scale(1) rotate(-4deg)', offset: .14 }, { opacity: 1, transform: 'scale(1.07) rotate(-4deg)', offset: .8 }, { opacity: 0, transform: 'scale(1.5) rotate(-4deg)' }], { duration: 1100, easing: 'ease-out' });
  Snd.play('tank'); Snd.play('fury'); Snd.slam(1.2, 300); slowmo(.5); feel(1, .14, 24); sqv -= 6; lag = 2.2; wheelie = 1; buzz([60, 30, 160]);
}
function dogaanStep(dt) { // la Fureur est incluse : invincible, plus rapide, aimant. L'aura ne s'éteint pas au milieu d'un embouteillage
  const g = G, J = g.J; if (!(g.dg > 0)) return; g.dg = Math.max(J && g.s > J.a - 20 && g.s < J.b ? .3 : 0, g.dg - dt); g.pw.hyper = Math.max(g.pw.hyper, g.dg);
  if ((g.dgR -= dt) <= 0 && !g.sp && !g.wr) { g.dgR = .3; g.rings.push({ x: g.x, s: g.s, v: g.v, t: 0, d: .45, r: DOGAAN.r + 2, k: 0 }); }
}
const gainE = (n, cote = 0) => { const avant = G.energy; G.energy = Math.min(100, G.energy + n * CARS[carI].turbo); rechargeVisuelle('turbo', G.energy - avant, cote); };

// Défoncer (voiture seulement) : over = vitesse au-dessus de l'allure de croisière du tronçon (m/s), donc turbo ou flèches ; keep = part de vitesse gardée selon l'obstacle.
// Un obstacle absent de keep (camion, bloc, astéroïde) arrête toujours. cost = turbo perdu sur une berline ; une moto percutée au turbo part sans le couper.
const RAM = { over: 20, keep: { sedan: .68, bike: .9 }, cost: 20 };
const ramReady = () => !moto() && !G.sp && !DeuxRoues.active(G.deuxRoues) && G.v >= baseV(G.cp) + RAM.over;
function shatter(c) { ono('', c.x, 2.4, -5, 1.2); launch(c, 1.5); boom(c.x, .9, c.s + 2, G.v * .95, c.k === 'truck' ? 2 : 1, c.k === 'rock' ? [.5, .45, .5] : c.c || [.6, .6, .65]); kickCam(-(Math.sign(c.x - G.x) || 1) * 3, 2.4); feel(.45, .06, 7); sqv += 3; Snd.play(c.k === 'truck' ? 'truck' : 'boom', Math.min(11, G.smashRow), clamp((c.x - G.x) * .3, -.6, .6)); buzz(30); }
function ram(c) { // l'obstacle vole, mais la voiture paie en vitesse et retombe sous le seuil : le suivant est un accident
  G.st.smash++; G.hitN++; act('Défoncé', 150, 1, '#ffb03a'); shatter(c); bits(c.x, .8, c.s, G.v * .9, 12, 8, c.c); G.v *= RAM.keep[c.k]; G.inv = .35;
  if (c.k !== 'bike') { Turbo.coupe(G); G.pad = 0; G.energy = Math.max(0, G.energy - RAM.cost); Snd.play('bump'); lag = -.6; sqv -= 5; }
}

// Accident à très haute vitesse (#63) : v = seuil en m/s (150 km/h affichés), keep = part de vitesse gardée ; en dessous, l'accident ordinaire
const WRECK = { v: 94, keep: .24 };
function wreck(c) { // l'élan s'arrête net, la voiture se plie et perd ses pièces devant elle ; le reste vient de crash()
  const g = G, v = g.v, side = Math.sign(c.x - g.x) || 1; g.v *= WRECK.keep; g.crush = .2; g.vy = moto() ? 3 : 5;
  boom(c.x, 1, c.s + 1, v * .5, 2, [1, 1, 1]); bits(g.x, .7, g.s + 3, v * .42, 16, 9, [1, 1, 1]);
  const piece = (k, x, z, vx, vy, f) => g.bits.push({ k, x: g.x + x, y: 1, s: g.s + 3, v: v * f, vx, vy, a: 0, b: 0, ra: 7 * side, rb: 5, z, c: WHITE, l: 3.5 });
  for (const q of moto() ? [0] : [-1, 1]) piece('wheel', q * .95, 1.7, q * 5 - side * 2, 11 + q * 2, .5 + q * .05); if (!moto()) { piece('hood', 0, 1.8, -side * 3, 15, .46); piece('wing', 0, 1.8, side * 4, 12, .4); }
  g.rings.push({ x: g.x, s: g.s + 2, v: v * .3, t: 0, d: .5, r: 16, k: 0 }); GFX.dgT = 0; const wide = innerWidth > innerHeight; sfx('act', 'ドガァァン', 50 + side * (wide ? 30 : 16), wide ? 52 : 40, side * 7, true, 1100); // sous la consigne de rembobinage
  Snd.play('wreck');
}
function wreckStep(d) { // l'épave se plie, retombe et finit en travers, moteur en feu
  const g = G; g.crush += (1 - g.crush) * (1 - Math.exp(-d * 24)); g.y = Math.max(0, g.y + g.vy * d); g.vy -= 24 * d; g.spin += Math.sign(g.spin) * g.v * .05 * d;
  if (Math.random() < d * 9) fire(g.x + Math.random() - .5, .9, g.s + 1.5, g.v, .8, .45);
}
function crash(c) {
  if (c.jam && (G.rush || G.dg > 0 || G.J?.wall)) return blast(c);
  if (G.pw.hyper > 0 || G.pw.shield || moto() && G.boostT > 0 && c.k === 'bike') {
    if (!(G.pw.hyper > 0) && G.pw.shield) { G.pw.shield = false; G.inv = 1; if(G.defi)G.st.shieldBlocks=(G.st.shieldBlocks||0)+1; pop('Bouclier brisé', LOSS); }
    G.st.smash++; if(G.defi && G.pw.hyper>0 && !G.dg)G.st.furySmash=(G.st.furySmash||0)+1; G.smashRow++; if (G.pw.hyper > 0 && !(G.dg > 0) && G.hx < 2.5) { G.pw.hyper += .35; G.hx += .35; } act(G.smashRow > 2 ? 'Carnage' : 'Pulvérisé', 200 + Math.min(G.smashRow, 10) * 60, 1, '#fff07a'); shatter(c); return;
  }
  if (RAM.keep[c.k] && !DeuxRoues.active(G.deuxRoues) && (ramReady() || !moto() && G.boostT > 0 && c.k === 'bike')) return ram(c);
  G.deuxRoues = DeuxRoues.fresh(); const hard = G.v >= WRECK.v; if (!hard) ono('ドガァン', c.x, 2.2, -4, 1.4); launch(c, 1); if (hard) wreck(c); else G.v = Math.max(42, G.v * .42); Turbo.coupe(G); G.spin = (Math.random() < .5 ? -1 : 1) * .9; lose();
  bits(c.x, .8, c.s, G.v * .9, 12, 8, c.c || [.6, .6, .65]); fire(c.x, 1, c.s, G.v * .9, 2, .7, 1, 0, 3); fire(c.x, 1, c.s, G.v * .9, 2.2, .45); kickCam(-(Math.sign(c.x - G.x) || 1) * 8, -5); lastSlo = -9; slowmo(hard ? 1.2 : .7); feel(1, hard ? .22 : .13, 0); Snd.slam(hard ? 2 : 1.3, 220); lag = -1.2; sqv -= 5; Snd.play('crash', hard ? 1 : 0); buzz(hard ? [120, 40, 90, 40, 60] : [60, 40, 80]);
  G.dead = Math.sign(G.x - c.x) || 1; Rew.hurt(); Snd.hush(true); if (G.story) Story.hushVoice(); // une seule vie, en voiture comme à moto : seul le rembobinage défait l'accident
}
function launch(c, p) { c.fly = { vx: (c.x - G.x) * 5 + (Math.random() - .5) * 8, vy: 9 * p + Math.random() * 4, rx: Math.random() * 7 - 3.5, rz: Math.random() * 9 - 4.5, y: 0, a: 0, b: 0 }; c.v = G.v * 1.12 + 12; c.done = true; c.jam = false; }
function sideswipe(c) { const d = Math.sign(G.x - c.x) || 1; G.x = c.x + d * (c.w / 2 + halfW() + .2); G.vx = d * 9; G.tx = G.x + d * .9; G.v *= .84; G.wh = 0; G.inv = .35; c.x -= d * .3; c.done = true; G.comboT = Math.min(G.comboT, 1.2); feel(.42, .03); Snd.play('bump', 0, (c.x - G.x) * .4); buzz(25); pop('Touché', '#ffb03a'); G.hitN++; }

const FREE = 3; // s : après un « Turbo plein », le turbo ne vide pas la jauge pendant ce temps ; le bonus sert donc même jauge pleine
function power(id) {
  const P_ = POWERS[id]; Snd.play('power'); feel(.15, 0, 6); sqv += 3; buzz(20); addCombo(1); G.pool += 250 * motoF(); big(P_.name, id === 'nitro' ? tr('+{n} s de turbo', { n: FREE }) : '');
  if (id === 'nitro') { G.energy = 100; G.free = FREE; } if (id === 'shield') G.pw.shield = true; if (id === 'magnet') G.pw.magnet = P_.dur; if (id === 'chrono') { G.t = Math.max(0, G.t) + 6; G.coast = false; }
}

// ---------------------------------------------------------------- Contrôles
const keys = new Set(), touch = { id: null, x: 0, x0: 0, y: 0, t: 0 }, boosters = new Set();
const doubleTap = createDoubleTap();
// Au doigt, S.cmd choisit : « gestes » (boutons turbo, ralenti et rembobinage retirés), « gestes et boutons » ou « boutons » seuls. DOGAAN garde toujours le sien.
const CMDS = ['gestes', 'gestes et boutons', 'boutons'], gest = () => S.cmd !== 'boutons', few = () => device === 'touch' && S.cmd === 'gestes';
const SWIPE = { d: 46, rew: 64 };
let attenteTurbo = null, boostAppui = null;
const annuleTurboGeste = () => { if (attenteTurbo) clearTimeout(attenteTurbo.timer); attenteTurbo = null; $('nrj')?.classList?.remove('chargeTurbo'); };
const valideTurboGeste = (fort = false) => {
  const a = attenteTurbo; annuleTurboGeste(); if (!a || mode !== 'run' || !gest() || Rew.on || Rew.ask || G.dead || G.wa > 0 || touch.id !== a.id || touch.turboGeste) return;
  if (!fort || !Turbo.direct(G)) Turbo.cycle(G); touch.turboGeste = true;
};
const armerTurbo = (e, now) => {
  const a = attenteTurbo = {id:e.pointerId,x:touch.x0,y:touch.y,t:touch.t,prevX:e.clientX,trajetX:touch.trajetX || 0, timer:null};
  if (!S.calm) $('nrj')?.classList?.add('chargeTurbo');
  a.timer = setTimeout(()=>{if(attenteTurbo===a) valideTurboGeste();},110);
};
 // px parcourus en moins de 200 ms ; rembobiner en pleine course demande un geste plus long et plus droit, pour ne pas partir en dirigeant
const swipeRew = () => gest() && (!moto() || S.swipe !== 'wheelie'); // glisser vers le bas : une seule action, toujours le rembobinage en voiture, au choix à moto (S.swipe)
let device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'key';
let padState={connected:false,axis:0,held:{},edges:{}};
let padActif=0;
const padNames={gauche:'←',droite:'→',turbo:'RT',rembobiner:'LT',dogaan:'A',ralenti:'LB',wheelie:'B',pause:'START'};
const toucheTenue = a => Clavier.tenue(S.clavier, keys, a) || (device === 'pad' && !!padState.held[a]), nomTouche = a => Clavier.nom(S.clavier, a, tr);
const directionPad = () => { const l=Clavier.tenue(S.clavier,keys,'gauche'), r=Clavier.tenue(S.clavier,keys,'droite'); return l||r ? Number(r)-Number(l) : touch.id === null && device==='pad' ? padState.axis : 0; };
const padVisible = el => !!el&&!el.disabled&&!el.hidden&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden';
const padClick = id => {const e=$(id);if(padVisible(e)){e.click();return true}return false};
function modeCommande(d){if(device===d)return;device=d;document.body.classList.toggle('key',d!=='touch');clavierLabels();}
function padMenuNav(e, root){
 if(!padVisible(root))return;
 const buttons=Array.from(root.querySelectorAll('button')).filter(padVisible),i=buttons.indexOf(document.activeElement);
 if(e.up||e.left||e.down||e.right){const inc=(e.up||e.left)?-1:1;buttons[(i<0?(inc>0?0:buttons.length-1):(i+inc+buttons.length)%buttons.length)]?.focus({preventScroll:false});}
 if(e.confirm){const target=buttons.includes(document.activeElement)?document.activeElement:buttons[0];target?.click();}
}
function pollPad(){
 if(Benchmark.enfant||document.hidden){resetPad();return;}
 // Le pont Android remplace la copie WebView, sinon Gamepad API standard.
 let devices=[];try{devices=window.__dogaanNativePad?.connected?[window.__dogaanNativePad]:(navigator.getGamepads?.()||[])}catch{}
 padState=PadInput.poll(devices);const e=padState.edges;
 if(padState.lost && device==='pad'){if(mode==='run')pause();modeCommande(matchMedia('(pointer: coarse)').matches?'touch':'key');padActif=0;return}
 if(!padState.connected)return;
 const mouvement=Math.abs(padState.axis-padActif)>.05 && Math.abs(padState.axis)>.05;padActif=padState.axis;
 if(keys.size || touch.id!==null)return;
 if(mouvement||Object.values(e).some(Boolean))modeCommande('pad');
 if(device!=='pad')return;
 if(Benchmark.ouvert())return;
 // Priorité aux panneaux : A valide, B revient.
 const overlay=[['keySettings',null],['optionsPanel','optionsClose'],['defisPanel','defisClose'],['arcadeUpPanel','arcadeUpClose'],['succesPanel','succesClose'],['privacyOverlay','privacyBack'],['pages','pagesOk'],['log','logOk'],['tuto','tutoOk']].find(([id])=>{const el=$(id);return padVisible(el)&&(el.tagName!=='DIALOG'||el.open)});
 if(overlay){if(e.back){if(overlay[1])padClick(overlay[1]);else $(overlay[0]).close();return}padMenuNav(e,$(overlay[0]));return}
 if(padVisible($('gamedaveSplash'))){if(e.confirm||e.pause)padClick('gamedaveSplash');return}
 if(padVisible($('trailer'))){if(e.confirm||e.pause||e.back)padClick('trailerSkip');return}
 if(padVisible($('titleScreen'))){if(e.confirm||e.pause)padClick('titleStart');return}
 if(mode==='run'){
  if(e.pause){pause();return}
  if(!G.sc&&!Rew.on&&!Rew.ask){if(e.turbo)Turbo.cycle(G);if(e.direct&&S.turboDirect)Turbo.direct(G);}
  if(!G.sc){if(e.dogaan)dogaan();if(e.rembobiner)Rew.start();if(e.ralenti)Rew.slow();if(e.wheelie&&!G.dead&&!Rew.on)wheelieUp(true);}
 }else if(mode==='pause'){if(e.pause||e.back){resume();return}padMenuNav(e,$('pause'))}
 else if(mode==='over'){if(e.pause){again();return}padMenuNav(e,$('over'))}
 else if(mode==='menu'){if(e.pause){padClick('play');return}if(e.left||e.right){pick(e.left?-1:1);return}padMenuNav(e,$('menu'))}
}
function resetPad(){ PadInput.reset(true); padState={connected:false,axis:0,held:{},edges:{}};padActif=0; }
const kLeft = () => toucheTenue('gauche'), kRight = () => toucheTenue('droite'), kBoost = () => toucheTenue('turbo'), kDown = () => toucheTenue('wheelie');
addEventListener('keydown', e => {
  if (Benchmark.enfant || Benchmark.ouvert() || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || $('keySettings').open || $('optionsPanel').open || $('defisPanel').open || $('arcadeUpPanel').open || $('succesPanel').open || !$('privacyOverlay').hidden || !$('pages').hidden || !$('log').hidden || !$('tuto').hidden || e.target?.matches?.('input,textarea,select,[contenteditable=true]')) return;
  const game = mode === 'run' || mode === 'count', a = Clavier.action(S.clavier, e.code);
  if (game && a) e.preventDefault(); // pas de défilement pour un raccourci de jeu
  if (e.repeat) return;
  if (mode === 'menu' && (a || e.code === 'Enter')) { modeCommande('key'); }
  if (game && a) { modeCommande('key'); keys.add(e.code); }
  if (mode === 'run' && !G.sc) {
    if (e.code === 'Digit3' && !a && S.turboDirect && !Rew.on && !Rew.ask) { e.preventDefault(); Turbo.direct(G); }
    if (a === 'turbo' && !Rew.on && !Rew.ask) Turbo.cycle(G, e.shiftKey);
    if (a === 'wheelie' && !G.dead && !Rew.on) wheelieUp(true);
    if (a === 'dogaan') dogaan();
    if (a === 'rembobiner') Rew.start();
    if (a === 'ralenti') Rew.slow();
  }
  if (a === 'pause' && (mode === 'run' || mode === 'pause')) { e.preventDefault(); mode === 'run' ? pause() : resume(); return; }
  if (e.key?.toLowerCase() === 'm') toggleSound();
  if (mode === 'over' && e.key?.toLowerCase() === 'r') again();
  if (mode === 'menu' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { e.preventDefault(); pick(e.code === 'ArrowLeft' ? -1 : 1); }
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { if (Benchmark.enfant) return; doubleTap.reset(); keys.clear(); boosters.clear(); touch.id = null; annuleTurboGeste(); boostAppui = null; resetPad(); if (mode === 'run') pause(); });
document.addEventListener('visibilitychange', () => { if (Benchmark.enfant) return; if (document.hidden) { resetPad(); doubleTap.reset(); if (mode === 'run') pause(); Snd.pause(true); } else Snd.pause(false); });
const gl = $('gl');
// Un tap sur le HUD ou un changement d'orientation ne compte jamais dans la séquence.
document.addEventListener('pointerdown', e => { if (e.target !== gl) doubleTap.reset(); }, true);
addEventListener('resize', doubleTap.reset);
gl.addEventListener('pointerdown', e => { if (mode !== 'run' && mode !== 'count') return; if(e.pointerType!=='mouse')modeCommande('touch'); if (mode === 'run' && touch.id === null) { if (doubleTap.down(e, performance.now()) && gest()) Rew.slow(); } else doubleTap.reset(); if (touch.id === null) { touch.id = e.pointerId; touch.turboGeste = false; touch.trajetX = 0; annuleTurboGeste(); touch.x = touch.x0 = e.clientX; touch.y = e.clientY; touch.t = performance.now(); G.tx = G.x; try { gl.setPointerCapture(e.pointerId); } catch { } } else if (gest()) Rew.slow(); }); // le deuxième pouce bascule le ralenti
gl.addEventListener('pointermove', e => { if (e.pointerId !== touch.id || !G) return; doubleTap.move(e);
  if (Rew.on || Rew.ask) { annuleTurboGeste(); touch.trajetX = 0; touch.x = touch.x0 = e.clientX; touch.y = e.clientY; touch.t = performance.now(); return; } // pendant le retour, le doigt tient la bande et ne dirige pas
  const w = Math.min(innerWidth, 720); touch.trajetX = (touch.trajetX || 0) + Math.abs(e.clientX - touch.x); G.tx = clamp(G.tx + (e.clientX - touch.x) * 17 / (w * .58), -8.3, 8.3); touch.x = e.clientX;
  if (!gest()) { annuleTurboGeste(); return; }
  if (attenteTurbo) {
    const a=attenteTurbo; a.trajetX+=Math.abs(e.clientX-a.prevX); a.prevX=e.clientX;
    const dy=e.clientY-a.y, duree=performance.now()-a.t;
    if (dy > -SWIPE.d / 2 || a.trajetX > -dy * .45 || G.wa > 0 || G.dead) { annuleTurboGeste(); touch.turboGeste=true; }
    else if (Turbo.gesteFort(dy,a.trajetX,duree)) valideTurboGeste(true);
    else if (duree > 160) valideTurboGeste();
    if (attenteTurbo) return;
  }
  const dy = e.clientY - touch.y, dx = Math.abs(e.clientX - touch.x0), now = performance.now(), rew = swipeRew() && !G.dead; if (dy < -SWIPE.d || dy > (rew ? SWIPE.rew : SWIPE.d)) { // un glisser en biais reste un virage
    if (dy < 0 && G.wa > 0) G.wh = 0; // roue levée, le geste vers le haut la repose au lieu de lancer le turbo
    else if (-dy > dx && !touch.turboGeste) {
      if (mode === 'run' && S.turboDirect && G.energy >= 75 && Turbo.niveau(G) < 3 && now-touch.t<=160 && (touch.trajetX||0)<=-dy*.28) {
        armerTurbo(e,now); if(Turbo.gesteFort(dy,touch.trajetX||0,now-touch.t)) valideTurboGeste(true); if(attenteTurbo)return;
      } else { if (mode === 'run') Turbo.cycle(G); touch.turboGeste = true; }
    } // un palier par geste, pas par évènement du doigt
    else if (dy > dx * (rew ? 2 : 1)) { Turbo.coupe(G); swipeRew() ? Rew.start(e.pointerId) : wheelieUp(); }
    touch.x0 = e.clientX; touch.y = e.clientY; touch.t = now; touch.trajetX = 0;
  } else if (now - touch.t > 200) { touch.x0 = e.clientX; touch.y = e.clientY; touch.t = now; touch.trajetX = 0; } });
const up = e => {
  if (e.pointerId === touch.id) {
    if (attenteTurbo) valideTurboGeste();
    if (mode === 'run') doubleTap.up(e, performance.now());
    touch.id = null;
  }
  boosters.delete(e.pointerId);
};
addEventListener('pointerup', up);
addEventListener('pointercancel', e => { doubleTap.reset(); if (e.pointerId === touch.id) { annuleTurboGeste(); touch.id = null; } if (boostAppui?.id === e.pointerId) boostAppui = null; boosters.delete(e.pointerId); });
gl.addEventListener('lostpointercapture', e => { doubleTap.cancel(e); if (e.pointerId === touch.id) { annuleTurboGeste(); touch.id = null; } });
$('boost').addEventListener('pointerdown', e => { e.preventDefault(); doubleTap.reset(); if (e.pointerType !== 'mouse') modeCommande('touch'); if(mode !== 'run' || Rew.on || Rew.ask) return; if (!S.turboDirect) { Turbo.cycle(G); return; } boostAppui={id:e.pointerId,t:performance.now()}; try{$('boost').setPointerCapture(e.pointerId);}catch{} });
$('boost').addEventListener('pointerup', e => { if(boostAppui?.id!==e.pointerId)return; const d=performance.now()-boostAppui.t;boostAppui=null;if(mode==='run'&&!Rew.on&&!Rew.ask){if(d<350||!Turbo.direct(G))Turbo.cycle(G);} });
$('boost').addEventListener('lostpointercapture',()=>{boostAppui=null;});
$('boost').addEventListener('click',e=>{if(e.detail===0&&mode==='run'&&!Rew.on&&!Rew.ask)Turbo.cycle(G);}); // chaque appui choisit le palier suivant
$('dog').addEventListener('pointerdown', e => { e.preventDefault(); doubleTap.reset(); if (e.pointerType !== 'mouse') modeCommande('touch'); dogaan(); });
$('slo').addEventListener('pointerdown', e => { e.preventDefault(); doubleTap.reset(); if (e.pointerType !== 'mouse') modeCommande('touch'); Rew.slow(); });
$('whl').addEventListener('pointerdown', e => { e.preventDefault(); doubleTap.reset(); if (e.pointerType !== 'mouse') modeCommande('touch'); if (G.wa > 0) G.wh = 0; else wheelieUp(); });
for (const ev of ['touchmove', 'gesturestart']) document.addEventListener(ev, e => { if (!e.target.closest || !e.target.closest('.veil,#menu,#optionsPanel,#defisPanel,#arcadeUpPanel,#succesPanel')) e.preventDefault(); }, { passive: false }); addEventListener('contextmenu', e => e.preventDefault());

// ---------------------------------------------------------------- Simulation
// Wheelie : roue levée, la moto va plus vite mais répond moins. dur = durée maximale (s), v = vitesse gagnée (m/s), grip = part de maniabilité perdue
const WHEELIE = { dur: 2.2, v: 14, grip: .5 };
function wheelieUp(key = false) {
  const g = G; if (mode !== 'run' || !moto() || g.wa > 0 || g.y > 0 || g.coast || g.sp || g.hang || g.fly) return;
  g.wh = WHEELIE.dur; g.whK = key; if(!g.defi) S.whl = 1; Snd.play('whoosh'); feel(.12, 0, 6); lag = Math.max(lag, .6); buzz(15); 
}
function wheelieStep(dt, live) {
  const g = G; if (g.wh > 0) { g.wh = g.y > 0 || g.coast || g.sp || g.hang || g.fly || g.whK && !kDown() ? 0 : Math.max(0, g.wh - dt); g.wv = 0; g.wa += (1 - g.wa) * (1 - Math.exp(-dt * 9)); return; }
  if (g.wa > 0) { g.wv += 9 * dt; g.wa -= g.wv * dt; if (g.wa <= 0) { g.wa = 0; if (live && g.y <= 0) { Snd.play('land'); sqv -= 2.5; kickCam(0, -2); buzz(12); } } } // la roue retombe sous son poids
}
// Trou de souris à moto : mise en scène quand la moto s'engage entre deux voitures côte à côte.
// max = plans par course, wait = pause entre deux (s), spread = décalage maximal des deux voitures (m), side = marge latérale maximale (m), lead = distance de déclenchement (m), clear = route libre exigée derrière elles (m), hold = durée réelle (s)
const DUO = { max: 5, wait: 5, spread: 6, side: 1.7, lead: 11, clear: 45, hold: 3.9, pts: 1800 };
// Frôlement à très haute vitesse en voiture (#53) : même mise en scène, plus brève et bien plus rare, pour un seul véhicule. kmh = vitesse au compteur ; g.cine garde le compte et l'heure du dernier, que le rembobinage ne remet pas à zéro
const CINE = { kmh: 250, max: 3, wait: 40, side: .6, lead: 9, clear: 90, hold: 1.9 };
const shotOk = () => { const g = G, J = g.J; return !(g.duo || g.y > 0 || g.inv > 0 || g.pw.hyper > 0 || g.coast || g.rush || g.sw || g.sp || g.hang || g.fly || g.wr || g.wall && g.wall.a - g.s < 150 && g.wall.b > g.s || gateS() - g.s < forkL() + 60 || J && J.st < 3 && J.a - g.s < 150); };
const steady = c => !c.fly && !c.jam && !c.done && !(c.blink > 0) && Math.abs(c.x - LANES[c.l]) < .1;
const blocked = (far, ...but) => { const g = G; return g.cars.some(c => !but.includes(c) && c.s > g.s && c.s < far + c.len / 2 && Math.abs(c.x - g.x) < c.w / 2 + halfW() + .5) || g.items.some(o => (o.k === 'ramp' || o.k === 'lift' || o.k === 'hangar') && o.s > g.s && o.s < far && Math.abs(o.x - g.x) < 4); };
function cineFind() {
  const g = G; if (moto() || g.deuxRoues?.elapsed > 0 || !S.cine || displaySpeed(g.v) < CINE.kmh || g.dg > 0 || g.cine.n >= CINE.max || clock - g.cine.at < CINE.wait || !shotOk()) return;
  const c = g.cars.find(c => { // la marge prévue au passage compte aussi : foncer dessus reste un accident, s'en écarter n'est plus un frôlement
    const rear = c.s - c.len / 2 - 2 - g.s, q = Math.sign(c.x - g.x) || 1, m = (c.x - g.x) * q - c.w / 2 - halfW(), then = m - g.vx * q * Math.max(0, rear) / (g.v - TRAFFIC_V);
    return (c.k === 'sedan' || c.k === 'truck' || c.k === 'bike') && steady(c) && rear > -1 && rear < CINE.lead && m > .05 && m < CINE.side && then > 0 && then < CINE.side; });
  if (!c || blocked(c.s + CINE.clear, c)) return;
  const q = Math.sign(c.x - g.x) || 1, m = halfW() + .12, d = g.duo = { L: c, R: c, t: 0, n: 0, lo: -8.45, hi: 8.45 };
  for (const o of g.cars) if (!o.fly && Math.abs(o.s - c.s) < 30) o.x < g.x ? d.lo = Math.max(d.lo, o.x + o.w / 2 + m) : d.hi = Math.min(d.hi, o.x - o.w / 2 - m); // couloir libre entre les voisins
  d.len = duoLeft(d); d.f = clamp(d.len / ((g.v - TRAFFIC_V) * (S.calm ? CINE.hold / 2 : CINE.hold)), .015, .8);
  g.cine.n++; g.cine.at = lastSlo = clock; shot = { cine: true, side: q, p: 0 }; Snd.play('whoosh', 0, q * .5); Snd.slam(CINE.hold, 420); buzz(20);
}
function duoFind() {
  const g = G; if (!moto() || g.duoN >= DUO.max || clock - g.duoAt < DUO.wait || g.v < TRAFFIC_V + 15 || !shotOk()) return;
  const lead = DUO.lead + (g.v - TRAFFIC_V) * .06, pair = [-1, 1].map(q => g.cars.filter(c => { const rear = c.s - c.len / 2 - 2 - g.s, m = (c.x - g.x) * q - c.w / 2 - halfW(); return (c.k === 'sedan' || c.k === 'truck') && steady(c) && rear > 0 && rear < lead + DUO.spread && m > .05 && m < DUO.side; }).sort((a, b) => a.s - b.s)[0]), [L, R] = pair;
  if (!L || !R || Math.abs(L.s - R.s) > DUO.spread || Math.min(...pair.map(c => c.s - c.len / 2)) - 2 - g.s > lead) return;
  const far = Math.max(L.s, R.s) + DUO.clear, side = Math.abs(g.x) > 2 ? -Math.sign(g.x) : R.k === 'truck' ? -1 : 1; if ((side > 0 ? R : L).k === 'truck') return; // un camion cacherait la moto
  if (blocked(far, L, R)) return; // la moto ressort toujours sur une route libre
  const m = halfW() + .12, d = g.duo = { L, R, side, t: 0, n: 0, lo: L.x + L.w / 2 + m, hi: R.x - R.w / 2 - m, len: 0 }; d.len = duoLeft(d); d.f = clamp(d.len / ((g.v - TRAFFIC_V) * (S.calm ? DUO.hold / 2 : DUO.hold)), .015, .8);
  g.duoN++; g.duoAt = lastSlo = clock; shot = { near: S.duoCam === 'proche', side, p: 0 }; Snd.play('whoosh', 0, -side * .5); Snd.slam(DUO.hold, 420); buzz(20);
}
const duoLeft = d => Math.max(d.L.s + d.L.len / 2, d.R.s + d.R.len / 2) + 4 - G.s;
function duoStep(dt) { // pendant le plan, le guidon répond mais reste dans le couloir ; aucune chute n'est possible, ni juste après
  const g = G, d = g.duo; if (!d) { g.safe = Math.max(0, g.safe - dt); return; }
  const x = clamp(g.x, d.lo, d.hi); if (x !== g.x) { g.x = x; g.vx = 0; } g.tx = clamp(g.tx, d.lo, d.hi); g.safe = .4; d.t += dt; shot.p = clamp(1 - duoLeft(d) / d.len, 0, 1); if (duoLeft(d) <= 0 || d.t > 1.5 || g.y > 0) g.duo = null;
}
function step(dt, budget=dt) {
  if (G.sc) return Story.step(dt);
  const car = CARS[carI], g = G, live = mode === 'run', hyper = g.pw.hyper > 0; g.inv = Math.max(0, g.inv - budget);
  // Turbo : le niveau choisi reste actif jusqu’au prochain geste ou à l’épuisement.
  const avantTurbo = g.boostActif || 0, niveauTurbo = live ? Turbo.avance(g, budget, hyper) : 0;
  if (niveauTurbo && niveauTurbo !== avantTurbo) { if (niveauTurbo > avantTurbo) impulsionTurbo(niveauTurbo); Snd.play('boost', niveauTurbo); feel(.25 + .08 * niveauTurbo, 0, 9 + niveauTurbo * 3); lag = 1.7; wheelie = 1; sqv -= 4; Snd.slam(.45, 500); buzz(12 + niveauTurbo * 6); kickCam(0, 2 + niveauTurbo); if(ImpulsionIII.entree(turboIII,avantTurbo,niveauTurbo,bloqueImpulsionIII())) Snd.impulsionIII(); }
  g.boostActif = niveauTurbo;
  if(g.defi && niveauTurbo && !g.dead)g.st.boostSec=(g.st.boostSec||0)+dt;
  dogaanStep(dt);
  g.boost = g.boostT > 0; g.pad = Math.max(0, g.pad - budget); g.pw.hyper = Math.max(0, g.pw.hyper - budget); g.pw.magnet = Math.max(0, g.pw.magnet - budget); if (hyper && g.pw.hyper <= 0) { g.inv = .8; g.fury = g.combo + g.furyN; g.hx = 0; }
  wheelieStep(dt, live);
  if(g.defi && live && !g.dead && g.wa>.6)g.st.wheelieSec=(g.st.wheelieSec||0)+dt;
  // Vitesse
  let vt = g.demo ? 34 : baseV(g.cp) + (g.boost ? Turbo.vitesse(niveauTurbo, hyper) : 0) + (g.pad > 0 ? 24 : 0) + (hyper ? 40 : 0) + (g.dg > 0 ? DOGAAN.v : 0) + (g.sp ? 58 : 0) + g.wa * WHEELIE.v; const rushV = g.J?.wall && g.J.st < 3; if (rushV) vt = Math.max(vt, baseV(g.cp) + WALL.v); else if (!g.sp && !g.wr) vt = Math.min(vt, baseV(g.cp) + WALL.v); if (g.coast) vt = 0; // du tremplin au bout du bouchon : la plus grande vitesse du jeu, et l'élan reste
  if(g.defi && Defis.get(g.defi).minV && !g.coast)vt=Math.max(vt,Defis.get(g.defi).minV);
  g.v += (vt - g.v) * (1 - Math.exp(-dt * (g.coast ? .62 : vt > g.v ? (g.boost || hyper || g.pad > 0 || g.wh > 0 || rushV ? 2.6 : 1.15) * (1 + lvl('a') * UPS.a.step) : 1.3)));
  // Direction
  const dir2 = live && Math.abs(directionPad())>.35 ? Math.sign(directionPad()) : 0, d2=g.deuxRoues;
  const eligible2=DeuxRoues.allowed(g, live, car.moto) && gateS()-g.s>forkL()+60 && !g.J?.wall;
  if (DeuxRoues.step(d2, dt, DeuxRoues.intent(d2, dir2, live && touch.id!==null ? touch.x : null, dt, 17 / (Math.min(innerWidth,720) * .58)), g.vx, eligible2, niveauTurbo, !live || car.moto || !!(g.dead || g.sc || g.wr || g.sw || g.sp || g.hang || g.fly || g.coast || g.y>.1))) { pop('Sur deux roues !', '#ff9d29'); Snd.play('whoosh'); buzz(18); }
  if(g.defi && live && !g.dead && DeuxRoues.active(d2) && !d2.retour)g.st.twoWheelSec=(g.st.twoWheelSec||0)+dt;
  const grip = car.grip * (1 - WHEELIE.grip * g.wa) * DeuxRoues.grip(d2), k = curve(g.s), push = -k * (g.v / SPD()) ** 2 * (car.moto ? .08 + .06 * g.wa : .2) * (g.wr ? 0 : g.y > .1 ? .2 : 1), dir = live ? directionPad() : 0, x0 = g.x;
  if (touch.id !== null && live && !dir) { g.tx = clamp(g.tx + push * .45 * dt, -8.3, 8.3); const lim = 34 * grip, [p, a] = car.moto ? [11 - 4 * g.wa, 44] : [8.2, 15]; g.vx += (clamp((g.tx - g.x) * p * grip, -lim, lim) - g.vx) * (1 - Math.exp(-dt * a * grip)); } // moto : amortissement critique, elle se pose sur le doigt sans le dépasser
  else { const [turn, back, stop] = car.moto ? [10, 18, 24] : [7, 9.5, 9]; g.vx += (dir * 23 * grip - g.vx) * (1 - Math.exp(-dt * (dir ? dir * g.vx < 0 ? back : turn : stop) * grip)); g.x += push * dt; g.tx = g.x; }
  if (g.demo) { g.vx = 0; g.x += (0 - g.x) * dt * 2; }
  g.x += g.vx * dt; if (Math.abs(g.x) > 8.45) { g.x = 8.45 * Math.sign(g.x); if (Math.abs(g.vx) > 2) g.vx = 0; if (live && g.y < .5 && !g.sp) { g.v *= Math.exp(-dt * .55); trauma = Math.max(trauma, .28); } }
  // Embranchement : la glissière centrale fixe le choix, sans punir
  if (!g.demo) { const d = gateS() - g.s; if (d < forkL()) { U.uFk.value.x = d; U.uFk.value.z = forkL(); const w = forkW(0); if (w < .35 || !g.side) g.side = Math.sign(g.x) || 1; const lim = 1.85 * clamp((w - .35) * 1.2, 0, 1); if (g.x * g.side < lim) { g.x = Math.max(g.x * g.side + 15 * dt, 0) * g.side; if (g.x * g.side > lim) g.x = lim * g.side; if (g.vx * g.side < 0) g.vx = 0; } if (touch.id !== null) g.tx = Math.max(g.tx * g.side, lim) * g.side; } else g.side = 0; }
  if (live) { duoFind(); cineFind(); duoStep(dt); }
  if (g.hang) hangar(dt);
  if (g.fly) { g.x = g.tx = g.fly.x; g.v = g.fly.v; }
  const lat = (g.x - x0) / Math.max(dt, .001); g.steer += (lat - g.steer) * (1 - Math.exp(-dt * 9)); { const M = car.moto, w = M ? 20 : 12, h = Math.min(dt, .02); swv += (((M ? g.vx + k * g.v * g.v * .8 : g.steer) - sway) * w * w - swv * w * (M ? 1.5 : .75)) * h; sway += swv * h; } // la caisse balance avec retard ; la moto penche dès la commande, et dans les virages
  g.spin *= Math.exp(-dt * 4); // la voiture se redresse après un choc
  const sk = g.y <= 0 && !g.wr && live && !car.moto ? clamp((Math.abs(g.steer) - 13) / 14, 0, 1) : 0; g.skid = sk; if (sk > .2 && !g.demo && Math.random() < dt * 26 * sk) fire(g.x - Math.sign(g.steer) * .8, .25, g.s - 1.8, g.v * .82, .75 + Math.random() * .4, .45, 1, -g.steer * .1, 1);
  if (live) wallStep(dt);
  // Saut
  if (g.y > 0 || g.vy > 0) { g.y += g.vy * dt; g.vy -= 27 * dt; if (g.fly && g.fly.space) { g.vy += 27 * dt; if (g.y > 24) enterSpace(); } else if (g.fly && g.y <= .4 && g.vy < 0) { enterSewer(); } else if (g.y <= 0) { const vy0 = g.vy; g.y = 0; g.vy = 0; g.ramp = null; { const hit = clamp(-vy0 / 16, .5, 1.6); Snd.play('land'); feel(.4 * hit, hit > 1 ? .045 : 0, 0); sqv -= 6 * hit; kickCam(0, -7 * hit); buzz(20 * hit); g.rings.push({ x: g.x, s: g.s, v: g.v * .9, t: 0, d: .35, r: 5 + 5 * hit, k: 0 }); for (const q of [-1, 1]) for (let i = 0; i < 2; i++) fire(g.x + q * (1.1 + i * .6), .4, g.s - 1, g.v * .93, .8 + .5 * hit, .4, 1, q * 5, 1.2); } } }
  const ds = g.v * dt; g.s += ds; headAcc += k * ds; clock += dt; U.uS.value = g.s; stepFx(dt);
  if (g.demo) { buildPath(); return; }
  if (!live) { buildPath(); traffic(dt, 0); return; }
  if (g.story) Story.tick(dt);
  if(g.defi && Rew.slo && !g.dead)g.st.slowMeters=(g.st.slowMeters||0)+Math.max(0,ds); g.st.dist = g.s - 40; g.st.top = Math.max(g.st.top, displaySpeed(g.v)); g.st.clean = Math.max(g.st.clean, g.s - g.cleanS); g.score += ds * g.mult * (g.boost || hyper ? 2 : 1) * PF();
  if (g.comboT > 0 && (g.comboT -= budget) <= 0) bank(); if ((g.chainT -= budget) <= 0) g.chain = 0;
  // Chrono : à zéro la voiture roule encore sur son élan, un checkpoint peut tout sauver
  if (!g.defi && !g.sw && !g.sp && !g.hang && !g.fly) g.t -= budget; if (g.t <= 0) { g.t = 0; if (g.rush) return over(); if (!g.coast) { g.coast = true; if (g.story && Story.act() === 3) Snd.play('flat'); big('Panne sèche', 'Atteins le checkpoint sur l\'élan'); } if (g.v < 16) return over(); }
  { const n = Math.ceil(g.t); if (n > 0 && n < 6 && n < g.lastTick) Snd.play('tick', [n, g.story ? Story.act() : 0]); g.lastTick = n; } // compte à rebours : un son par seconde franchie, réarmé dès que du temps est rendu
  if (g.sw) sewer(); if (g.sp) space();
  // Le camion-tremplin roule avec le trafic
  if (g.liftS && g.s > g.liftS && !g.sw && !g.sp) { g.liftS = 0; const l = 1 + Math.floor(g.Ri() * 2), s = g.s + 465; g.items.push({ k: g.liftK, s, x: LANES[l], y: 0, v: TRAFFIC_V }); g.cars = g.cars.filter(c => c.l !== l || Math.abs(c.s - s) > 45); g.nextRow = Math.max(g.nextRow, 60); }
  // Checkpoint
  if (g.s >= g.cpS[g.cp] && story20()) return Story.scene();
  if (g.s >= g.cpS[g.cp]) { const o = g.opt[g.side || 1], m = g.mg = g.coast ? 0 : g.t, ext = m < EXTREMIS, clean = !g.hitN && g.st.near - g.near0 >= 3; g.hitN = 0; g.near0 = g.st.near; g.perf = clean ? g.perf + 1 : 0; g.cp++; g.z = o.z; g.risk = o.risk; g.path = (g.path * 2 + (g.side > 0 ? 1 : 0)) & 0xfffff; g.route.push(o.z); g.items = []; g.cars = []; zc.init = false; section(g.cpS[g.cp - 1]); g.st.cps++; const add = (g.story ? grantStory : grant)(g.cp) + (g.risk ? 0 : 2); g.t = Math.min(KEEP, m) + add; g.coast = false; rechargeVisuelle('chrono', g.t - m); const ahead = Math.max(0, m - KEEP), gift = (Math.round(ahead) * 200 * g.cp + (clean ? 2000 * Math.min(g.perf, 5) : 0) + (ext ? 3000 : 0)) * motoF(); g.score += 1000 * g.cp * motoF() + gift; if (m < 3) g.st.extr++; if (clean) g.st.perf++; if (g.comboT > 0) { g.pool += 500 * motoF(); g.comboT = g.comboM; } gainE(25); Snd.play('check'); Snd.zone = g.cp; feel(.35, .05, 14); sqv += 3; $('time').animate([{ transform: 'scale(1.8)', color: '#f7f5ee' }, { transform: 'scale(1)' }], { duration: 600, easing: 'cubic-bezier(.2,1.4,.4,1)' }); buzz([20, 30, 40]); big(g.story && g.cp === GOAL ? tr('Checkpoint {n} !', { n: GOAL }) : ext ? 'In extremis !' : clean ? shout(tr('Sans faute') + (g.perf > 1 ? ' ×' + g.perf : '')) : ZN().name, (ext ? (m > 0 ? tr('À {s} s près', { s: sec(m) }) : tr('Sur l\'élan')) + ', ' : '') + '+' + Math.round(add) + ' s' + (g.risk ? ', points ×2' : ''), !(g.story && g.cp === GOAL) && !ext && !clean); // seul le nom d'ambiance passe en pancarte
    if (gift) pop((ext ? tr('Moins une') : clean ? tr('Sans faute') : tr('{n} s d\'avance', { n: Math.round(ahead) })) + ' +' + fmt(gift), ext ? '#ff3dac' : '#fff07a');
    if (ext) { lastSlo = -9; slowmo(.7); Snd.play('fury'); Snd.slam(1, 300); feel(.6, .09, 18); buzz([40, 30, 120]); } else if (clean) Snd.play('level', Math.min(8, 2 + g.perf)); if (g.story) Story.pass(g.cp); }
  if (!g.defi && !g.daily && !g.rush && !g.story && !g.rec && S.best > 0 && g.score > S.best) { g.rec = true; big('Nouveau record !'); Snd.play('buy'); }
  // Apparition du trafic, en distance relative
  if (!g.sw && !g.sp) { g.nextRow -= (g.v - TRAFFIC_V) * dt; if (g.nextRow <= 0) { row(g.s + 465); g.nextRow = g.defi ? (Defis.get(g.defi).espacement || 55) : gap(); } if (!g.defi) { jam(); spawnItems(); } else if (g.defi==='wall') jam(); }
  traffic(dt, ds); if (mode === 'run' && !g.dead) { items(dt, ds); Rew.rec(dt); } buildPath();
}
function traffic(dt, ds) {
  const g = G; for (let i = g.cars.length - 1; i >= 0; i--) {
    const c = g.cars[i]; c.s += c.v * dt; const dz = c.s - g.s;
    if (c.s > gateS()) { g.cars.splice(i, 1); continue; }
    if (c.fly) { const f = c.fly; f.y += f.vy * dt; f.vy -= 24 * dt; c.x += f.vx * dt; f.a += f.rx * dt; f.b += f.rz * dt; if (f.fuse > 0 && (f.fuse -= dt) <= 0 && dz < 110 && dz > 6) { boom(c.x, f.y + .8, c.s, c.v, .9, c.c); f.vy += 9; f.rx *= 1.7; c.c = [.13, .12, .15]; f.hot = .55; if (clock - lastPow > .12) { lastPow = clock; Snd.play('pow', 0, clamp(c.x * .12, -.8, .8)); } } if (f.hot > 0) { f.hot -= dt; if (Math.random() < dt * 16) fire(c.x, f.y + .7, c.s - 1, c.v * .9, 1.1, .4, Math.random() < .5 ? 1 : 0, 0, 2); } if (f.y < 0) { f.y = 0; f.vy = Math.abs(f.vy) * .45; f.vx *= .7; c.v *= .7; } if (dz < -12 || dz > 300) g.cars.splice(i, 1); continue; }
    if (dz < -14) { g.cars.splice(i, 1); continue; }
    if (c.dom > 0 && (c.dom -= dt) <= 0) { blast(c, true); continue; }
    { const J = g.J, w = J && J.path && J.path[0].l; // le trafic rejoint la file, derrière le dernier arrêté, et dégage la voie libre
      if (J && J.path && !c.jam && J.st < 3 && c.s < J.a) { if (c.s > J.a - 330) c.move = 0; if (c.l === w && c.s > J.a - 260 && dz > 34) { c.l += w === 3 || w > 0 && c.x < LANES[w] - .2 ? -1 : 1; c.blink = .4; } if (c.l !== w && c.s + c.len / 2 > J.tail[c.l]) { c.jam = true; c.v = c.move = 0; J.all++; J.tail[c.l] = c.s - c.len / 2 - 5; } } }
    { const W = g.wall, e = W && (W.q > 0 ? 3 : 0); if (W && c.l === e && !c.jam && c.s > W.a - 120 && c.s < W.a + WALL.ramp + 5 && (dz > 34 || c.s < W.a)) { c.l -= W.q; c.move = 0; c.blink = .4; } } // le trafic laisse la voie du tremplin
    if (c.move && dz < c.move && dz > 34) { const o = [c.l - 1, c.l + 1].filter(l => l >= 0 && l < 4 && !g.cars.some(q => q !== c && q.l === l && Math.abs(q.s - c.s) < 22)); if (o.length) { c.l = o[Math.floor(c.rd * o.length)]; c.blink = 1.1; } c.move = 0; }
    if (c.k === 'rock') c.x += c.dx * dt; else if (c.blink > 0) c.blink -= dt; else if (Math.abs(c.x - LANES[c.l]) > .02 && !c.done) c.x += clamp(LANES[c.l] - c.x, -4.5 * dt, 4.5 * dt);
    if (mode !== 'run' || g.dead || c.done || g.wr) continue; // depuis la façade, rien ne touche le trafic
    const dx = Math.abs(c.x - g.x), over = dz < c.len / 2 + 2.05 && dz > -c.len / 2 - 2, hy = c.k === 'truck' ? 2.7 : c.k === 'block' ? 2 : c.k === 'rock' ? 4 : 1.15;
    // Aura : trois largeurs de voiture autour du joueur ; dans un embouteillage, la réaction en chaîne prend toute la route
    if (g.dg > 0 && g.y < DOGAAN.r && (c.jam || dx - c.w / 2 < DOGAAN.r) && Math.abs(dz) - c.len / 2 < DOGAAN.r) { c.jam ? blast(c, dx >= c.w / 2 + halfW()) : crash(c); continue; }
    if (over && dx < c.w / 2 + halfW() && g.y < hy && (g.inv <= 0 && g.safe <= 0 || g.pw.hyper > 0)) { c.oz && !DeuxRoues.active(g.deuxRoues) && !(g.pw.hyper > 0) && !g.pw.shield ? sideswipe(c) : crash(c); continue; }
    c.oz = over; if (over && g.y < hy) { const m=dx-c.w/2-halfW(); c.min=Math.min(c.min??9,m); if(CARW[c.k] && !c.jam && DeuxRoues.near(g.deuxRoues,m,g.inv>0 || g.safe>0 || g.pw.hyper>0)) c.twoWheelNear=true; }
    if (dz < -c.len / 2 - 1) { c.done = true;
      if (dx < c.w / 2 + 1 && g.y > 0) { act('Survolé', 400, 2, '#66ffb0'); Snd.play('near', g.combo); }
      else if (!c.jam && c.min < 1.7 && g.inv <= 0) { const tight = c.min < .7, sd = Math.sign(c.x - g.x) || 1, D = g.duo && (c === g.duo.L || c === g.duo.R) ? g.duo : null, duo = D ? ++D.n === 2 : clock - (sd > 0 ? g.sideL : g.sideR) < .3; g[sd > 0 ? 'sideR' : 'sideL'] = duo ? -9 : clock; g.st.near++; gainE(duo ? 30 : tight ? 17 : 11, sd);
        if (c.twoWheelNear && !D && !g.pw.hyper && !g.dg) { act('Deux roues', 625, 3, '#ff9d29'); bonusT(.3); if (S.cine && !S.calm && g.cine.n<CINE.max && clock-g.cine.at>=CINE.wait*.65 && slowmo(.38)) { g.cine.n++; g.cine.at=clock; } } else if (duo) { act('Trou de souris', D ? DUO.pts : 900, 3, '#fff07a'); bonusT(1); if (D) { big('Au millimètre !'); fovKick = 12; } else slowmo(.35); Snd.play('level', 5); } else { act(tight ? 'Ras la tôle' : 'Frôlé', tight ? 250 : 120, tight ? 2 : 1, tight ? '#ff3dac' : '#29e6ff'); if (tight) bonusT(.3); } Snd.play('near', g.combo, sd * .8); feel(tight ? .3 : .13, tight ? .05 : 0, tight ? 8 : 3.5); lean += sd * (tight ? -.16 : -.07); kickCam(-sd * (tight ? 3.2 : 1.1), 0); if (tight) Snd.play('whoosh', 0, sd * .8); buzz(tight ? 16 : 8); } }
  }
}
// Prendre des risques fait gagner du temps, sauf en Story : ni frôlement, ni bonus, ni égout n'y rend du temps, seulement les citernes sous DOGAAN (story = true, #52)
function bonusT(n, story = false) { const g = G; if (g.coast || g.rush || g.story && !story || g.sw || g.sp) return; g.t += n; rechargeVisuelle('chrono', n); const e = $('tPlus'); e.textContent = '+' + sec(n); e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }
function items(dt, ds) {
  const g = G; for (let i = g.items.length - 1; i >= 0; i--) {
    const o = g.items[i]; if (o.v) { if (!g.hang) o.s += o.v * dt; if (!o.said && o.s - g.s < 230) { o.said = true; o.k === 'hangar' ? big('Camion-fusée !', 'Entre dans la remorque') : big('Tremplin !', 'Monte sur le camion'); Snd.play('horn'); } if (o.s > g.cpS[g.cp] - FORK_L - 230 && !g.fly && !g.hang) { g.items.splice(i, 1); continue; } } const dz = o.s - g.s; if (dz < -8) { g.items.splice(i, 1); continue; } if (!o.w !== !g.wr) continue; // la route et la façade ne se ramassent pas l'une depuis l'autre
    if (o.k === 'hangar') { if (!g.hang && !g.fly && !o.used && dz < 9 && dz > 0 && Math.abs(o.x - g.x) < 2.6 && g.y < 2) { o.used = true; g.hang = { t: 0, d: dz - 1.5, o }; Snd.play('land'); feel(.3, 0, 0); g.cars = g.cars.filter(c => Math.abs(c.x - o.x) > 3.4 || Math.abs(c.s - g.s) > 60); } continue; }
    if (o.k === 'orb') {
      if ((g.pw.magnet > 0 || g.pw.hyper > 0) && dz < 46 && (!g.side || o.x * g.side > 0)) { const f = 1 - Math.exp(-dt * 9); o.x += (g.x - o.x) * f; o.y += (g.y + .8 - o.y) * f; o.s += (g.s - o.s) * f * .35; }
      if ((g.story || lvl('m') > 0) && dz < 46 && Math.abs(o.x - g.x) < magnetR(lvl('m')) && (!g.side || o.x * g.side > 0)) { const f = 1 - Math.exp(-dt * 9); o.x += (g.x - o.x) * f; o.y += (g.y + .8 - o.y) * f; }
      if (Math.abs(dz) < 2.6 + ds && Math.abs(o.x - g.x) < 1.75 && Math.abs(o.y - g.y - .7) < 1.9) { g.items.splice(i, 1); const rk = g.risk ? 2 : 1; g.st.orbs += rk; if(g.defi){if(o.w)g.st.wallOrbs=(g.st.wallOrbs||0)+1;if(g.sp)g.st.spaceOrbs=(g.st.spaceOrbs||0)+1;if(g.pw.magnet>0)g.st.magnetOrbs=(g.st.magnetOrbs||0)+1;} if (g.comboT > 0) g.pool += 25 * PF(); else g.score += 25 * PF(); gainE(2.6); if (o.w) { fovKick = Math.max(fovKick, 7); sqv += 1.5; } g.chain = g.chainT > 0 ? g.chain + 1 : 0; g.chainT = .7; if (g.comboT > 0) g.comboT = Math.min(g.comboM, g.comboT + .3); Snd.play('orb', g.chain); }
    } else if (o.k === 'pow') { if (Math.abs(dz) < 2.8 + ds && Math.abs(o.x - g.x) < 2.3 && g.y < 3) { g.items.splice(i, 1); power(o.id); } }
    else if (o.k === 'lift') { if (!g.fly && dz < 6 && dz > -5 && Math.abs(o.x - g.x) < 3.1 && g.y < .6) takeOff(o); }
    else if (!o.hit && dz < 3 && dz > -4 && Math.abs(o.x - g.x) < 2.7 && g.y < .4) { o.hit = true;
      if (o.k === 'ramp') { g.vy = 15.5; g.y = .4; g.st.jumps++; act('Envol', 200, 1, '#66ffb0'); Snd.play('jump'); feel(.25, 0, 11); sqv += 5; wheelie = .6; buzz(24); g.v += 8; }
      else { g.pad = 1.5; g.v += 14; if (g.comboT > 0) g.comboT = g.comboM; gainE(8); Snd.play('boost'); feel(.25, 0, 11); lag = 1.1; wheelie = .7; buzz(18); } }
  }
}

// ---------------------------------------------------------------- Mise en image
const zc = { init: false };
function ambience(dt) {
  const z = ZN(), f = zc.init ? 1 - Math.exp(-dt * 1.9) : 1, s = U.uSky.value; zc.init = true;
  U.uAmp.value = lerp(U.uAmp.value, z.amp, f * .8); s.set(lerp(s.x, z.sky === 3 ? 1 : 0, f), lerp(s.y, z.sky === 2 ? 1 : 0, f));
}
// Plan du trou de souris, mêlé à la caméra de course : de profil par-dessus la voiture la plus proche, ou au ras de la roue arrière
const shotFrom = new THREE.Vector3(), shotQ = new THREE.Quaternion();
function shotCam(rdt, por) {
  const on = G.duo && !S.calm && mode !== 'over' && !(shot.cine && shot.p > .8); shotK += ((on ? 1 : 0) - shotK) * (1 - Math.exp(-rdt * (shot?.cine ? 12 : on ? 6 : 8))); // en voiture, la vue de course revient avant la fin du ralenti
  $('hud').classList.toggle('cine', !!on); if (!shot || shotK < .004) return;
  const { near, cine, side, p } = shot, x = G.x, k = shotK, fov = near || cine ? lerp(66, 82, por) : lerp(52, 70, por); shotFrom.copy(camera.position); shotQ.copy(camera.quaternion);
  if (cine) { camera.position.set(x + side * lerp(.9, .7, por), 1.05 + G.y, lerp(4.6, 5.4, por)); camera.lookAt(x + side * .9, .8 + G.y, -6); camera.rotateZ(side * .07); }
  else if (near) { camera.position.set(x + side * lerp(.7, .4, por), lerp(1.2, 1.45, por) + G.y, lerp(3.8, 4.6, por)); camera.lookAt(x + side * .1, .95 + G.y, -6); camera.rotateZ(side * .07); }
  else { const z = lerp(-1.6, .4, p); camera.position.set(clamp(x + side * lerp(6.8, 8.6, por), -10.2, 10.2), lerp(2, 2.4, por) + G.y, z); camera.lookAt(x, .8 + G.y, z); } // plein profil : perpendiculaire à la route, la caméra glisse le long de la moto
  camera.position.lerpVectors(shotFrom, camera.position, k); camera.quaternion.slerp(shotQ, 1 - k); camera.fov = lerp(camera.fov, fov, k); U.uRoll.value = lerp(U.uRoll.value, near || cine ? side * .07 : 0, k);
}
// Façade : un seul mouvement continu. La caméra part de la vue de course, s'écarte un peu côté route pendant la bascule, se colle au pare-chocs arrière sur le mur, puis recule pour montrer le saut.
// Tout dépend de la place dans le passage (k, t) : ni coupe ni à-coup, et le rembobinage la repasse à l'envers. Effets réduits : plus loin, sans écart, vue presque droite.
// Caméra turbo : une distance graduée, sans modifier la conduite ni sacrifier la route devant le capot.
const TURBO_CAM = [0, .10, .20, .50];
const TURBO_CAM_RETOUR = 1.8;
let turboCam = 0, turboCamRecul = 0;
function zoomTurboCam(g, rdt, bloque) {
  const cible = bloque ? 0 : TURBO_CAM[clamp(g.boostActif || 0, 0, 3)] || 0;
  const retour = 1 - Math.exp(-Math.max(0, rdt) * TURBO_CAM_RETOUR);
  turboCam += (cible - turboCam) * (cible > turboCam || bloque ? 1 - Math.exp(-Math.max(0, rdt) * (bloque ? 6 : 5)) : retour);
  // L'ancien recul de 0,9 m dû à « fast » doit lui aussi disparaître en douceur.
  turboCamRecul = bloque ? 0 : cible > 0 ? .9 : turboCamRecul * (1 - retour);
  if (turboCamRecul < .001) turboCamRecul = 0;
  if (turboCam < .001) turboCam = 0;
  return turboCam;
}
let wallK = 0; const wallLast = { r: 0, o: 0, h: 0, z: 0, f: 0, x: 0, y: 0, side: 0 };
function wallCam(rdt, por, wr, back, hgt) {
  const w = G.wr, soft = S.calm, L = wallLast, ease = u => { u = clamp(u, 0, 1); return u * u * u * (u * (6 * u - 15) + 10); };
  wallK += ((w && mode !== 'over' ? 1 : 0) - wallK) * (1 - Math.exp(-rdt * (w ? 14 : 6))); if (wallK < .004) { wallK = 0; return; }
  if (w) {
    const u = w.out ? w.t / leapT(w.y0) : 0, e = w.out ? 1 - ease(u * 1.3) : ease(w.k), swing = soft || w.out ? 0 : Math.sin(Math.PI * w.k) ** 2, a = w.out ? w.q * Math.PI / 2 * e : wr.a;
    L.r = a * (soft ? .16 : .88); L.o = soft ? L.r : a; L.h = lerp(w.out ? 2.6 : hgt, soft ? 2.6 : lerp(2.7, 2.9, por), e) - swing * .9; L.z = lerp(w.out ? lerp(8.6, 10.5, por) : back, soft ? lerp(7.6, 10, por) : lerp(3.7, 4.2, por), e); L.f = lerp(lerp(66, 80, por), soft ? lerp(70, 84, por) : lerp(112, 118, por), e); // L.o : la caméra monte droit au-dessus du toit, pas en biais, pour laisser voir les éclats devant
    L.side = -w.q * (soft ? lerp(4.5, 2.6, por) * e : swing * lerp(4.2, 2.4, por)); // effets réduits : assez loin du mur pour voir la voiture par-dessus
    const cx = w.out ? 0 : lerp(camX, G.x, .9 * e); L.x = wr.x + cx * Math.cos(wr.a); L.y = wr.y + cx * Math.sin(wr.a); // de si près, la caméra suit de plus près aussi
  } else { L.x = camX / .86; L.y = G.y; }
  const c = Math.cos(L.o), s = Math.sin(L.o), sh = trauma * trauma * calm() * .4, base = U.uRoll.value, T = DUR.t * 30, at = (u, h) => [L.x + u * c - h * s, L.y + u * s + h * c];
  shotFrom.copy(camera.position); shotQ.copy(camera.quaternion); const [x, y] = at(L.side + Math.sin(T * 1.7) * sh, L.h + Math.sin(T * 2.3) * sh), [tx, ty] = at(L.side * (soft ? .5 : -.25), L.h * .55);
  camera.position.set(x, Math.max(.6, y), L.z); camera.lookAt(tx, ty, -14); camera.rotateZ(L.r);
  camera.position.lerpVectors(shotFrom, camera.position, wallK); camera.quaternion.slerp(shotQ, 1 - wallK); camera.fov = lerp(camera.fov, L.f + fovKick * calm() * .5, wallK); U.uRoll.value = lerp(base, L.r, wallK);
}
const DUR = { t: 0 };
let wheelS = 0;
const RED = [1, 0, 0], WHITE = [1, 1, 1];
function draw(rdt) {
  if (!GFX.calm) U.uWheelTravel.value += clamp((G.s - wheelS) * .12, 0, .13); wheelS = G.s; // plafond par image : au-delà d'un demi-écart de rayons, la roue semble reculer ou se figer
  const g = G, car = CARS[carI], t = clock, hyper = g.pw.hyper > 0, fast = g.boost || hyper || g.pad > 0; DUR.t += rdt;
  for (const k in P) P[k].begin(); for (const p of carPools) p.begin();
  U.uSp.value = g.sp ? 1 : 0; for (const m of world) m.visible = !g.sw && !g.sp; tunnel.visible = !!g.sw;
  const captureClean = document.body.classList.contains('capture-clean');
  const labelRoute = S.forkLabels !== false && !captureClean;
  const sdGate = g.sw ? (g.sw.room === 2 ? g.sw.end : g.sw.gate) - g.s : 1e5;
  tunnelCap.visible = !!g.sw && sdGate >= 0 && sdGate < 488;
  if (tunnelCap.visible) { tunnelCap.position.set(g.sw.room===2 ? 0 : -U.uFk.value.w,4.75,-sdGate-.18); tunnelCap.scale.x=g.sw.room===2 ? 21.3 : 37.3; }

  // Décor calculé depuis la distance : identique d'une image à l'autre, rien à stocker
  const each = (sp, n0, f) => { if (!g.sw && !g.sp) for (let i = Math.floor((g.s - 14) / sp); i * sp < g.s + 495; i++) f(i, g.s - i * sp, ZN()); };
  const W = g.wall, onWall = (q, z) => W && q === W.q && g.s - z > W.a - 15 && g.s - z < W.b + 15;
  each(11, 0, (i, z, Z) => { for (const q of [-1, 1]) if (!onWall(q, z) || g.s - z > W.a + WALL.ramp) P.post.add(q * 11.2, 0, z, 1, 1, 1, 0, 0, 0, i % 4 ? Z.neon2 : Z.neon); });
  each(44, 0, (i, z, Z) => { if (Z.props !== 'ring' && !Story.near(i * 44)) for (const q of g.sc ? [-1] : [-1, 1]) if (!onWall(q, z)) P.pole.add(q * 13, 0, z, q, 1, 1, 0, 0, 0, q > 0 ? Z.neon : Z.neon2); });
  each(19, 0, (i, z, Z) => { const h = hash(i), h2 = hash(i + 77), q = i % 2 ? 1 : -1;
    if (Z.props === 'palm') for (const w of g.sc ? [-1] : [-1, 1]) if (i % 2 === 0) P.palm.add(w * (17.5 + h * 3), -.2, z, -w, 1 + h2 * .35, 1, 0, h2 * .8, 0, Z.neon2);
    if (Z.props === 'tower') for (const w of [-1, 1]) { const r = hash(i * 2 + w * 31), r2 = hash(i * 3 + w * 57); P.tower.add(w * (24 + r * 9), -.3, z, 9 + r2 * 8, 18 + r * r * 85, 13, 0, 0, 0, r2 > .5 ? Z.neon : Z.neon2, r); if (i % 2) P.tower.add(w * (52 + r2 * 36), -.3, z, 17, 40 + r2 * 95, 17, 0, 0, 0, Z.neon2, r2); }
    if (Z.props === 'crystal') { P.crystal.add(q * (18 + h * 16), -.3, z, 1 + h2 * .9, .8 + h * 1.5, 1 + h2 * .9, 0, h * 6, 0, h2 > .5 ? Z.neon : Z.neon2); }
    if (Z.props === 'ring' && -z + 2.2 < gateS() - g.s) { const [y, sx, sy] = ringPose(forkW(-z)); P.ring.add(0, y, z, sx, sy, 1, 0, 0, i * .12 + t * .15, i % 3 ? Z.neon : Z.neon2); } });
  if (W) { P.side.add(0, 0, g.s - W.a, W.q, 1, 1, 0, 0, 0, RED); for (let s = W.a + 10, i = 0; s < W.b; s += 30, i++) { const l = Math.min(30, W.b - s), h = hash(i + W.a), z = g.s - s - l / 2; if (z < 40 && z > -495) P.tower.add(W.q * (WALL.x + 6), -.3, z, 12, 24 + h * 26, l - .4, 0, 0, 0, WHITE, h); } } // immeubles jointifs, au ras du trottoir
  each(210, 0, (i, z, Z) => { const q = i % 2 ? 1 : -1; if (Z.props !== 'ring' && !g.sc && !Story.near(i * 210) && !onWall(q, z)) { P.board.add(q * 16.5, 0, z, 1, 1, 1, 0, -q * .3, 0, Z.neon2); } });
  const N_ = ZONES[7]; if (!g.demo) { const cz = g.s - gateS(), F = U.uFk.value; for (const q of [-1, 1]) { const a = portals[q], b = signs[q], x = q * ((g.sw ? 5.25 : 4.7) + F.y) - F.w; a.visible = cz > -486; b.visible = a.visible && !captureClean && (!!g.sw || !!g.sp || labelRoute); if (!a.visible) continue; a.scale.x = 1; a.position.set(x, 4.55, cz); const labelScale = (g.sw || g.sp) ? 1 : .82; b.scale.set(labelScale,labelScale,1); b.position.set(x, g.sw ? 7.2 : 10.25, cz + (g.sw ? 1 : 0)); a.material.uniforms.uSel.value = cz > -750 && g.x * q > 0 ? 1 : 0; }
    if (g.sw && g.sw.room === 2) { const ez = g.s - g.sw.end, a = portals[-1], b = signs[-1]; a.visible = ez > -486; b.visible = a.visible && !captureClean; b.scale.set(1,1,1); a.scale.x = 2.1; a.material.uniforms.uSel.value = 1; a.position.set(0, 4.7, ez); b.position.set(0, 7.2, ez + 1); }
    if (g.sp) { const ez = g.s - g.sp.end, a = portals[-1], b = signs[-1]; a.visible = ez > -486; b.visible = a.visible && !captureClean; b.scale.set(1,1,1); a.scale.x = 2; a.material.uniforms.uSel.value = 1; a.position.set(0, 3, ez); b.position.set(0, 9.6, ez + 1);
      for (let i = Math.floor((g.s - 10) / 11); i * 11 < g.s + 480; i++) { const h = hash(i), h2 = hash(i + 50), q = i % 2 ? 1 : -1, R = .6 + h2 * h2 * 6; P.rock.add(q * (13 + R + h * 40), (hash(i + 9) - .45) * 44, g.s - i * 11, R, R * (.7 + h * .5), R, t * (h - .5), t * (h2 - .5) + i, 0, h > .5 ? N_.neon : N_.neon2); } }
    const dist0 = g.story ? S.story.dist : S.dist, rz = g.s - 40 - dist0; recordLine.visible = !g.sw && !g.sp && !g.daily && !g.rush && dist0 > 800 && !g.rec && rz > -480 && -rz < -cz - FORK_L; if (recordLine.visible) recordLine.position.set(0, 4.6, rz); } else recordLine.visible = false;
  if (g.fly) { P.hole.add(g.fly.x, 0, g.s - g.fly.s, 1, 1, 1, 0, 0, 0, [.55, 1, .3]); } if (g.s - holeS < 60 && !g.sw) P.hole.add(0, 0, g.s - holeS, 1, 1, 1, 0, 0, 0, [.55, 1, .3]);
  Story.draw();
  // Trafic
  const tanks = []; for (const c of g.cars) { const z = g.s - c.s; if (z < (c.jam ? -240 : -488)) continue; const f = c.fly; if (c.k === 'rock') { const w = f ? f.a : t * .5 + c.rd; P.rock.add(c.x, 1.1 + (f ? f.y : 0), z, c.R, c.R * .86, c.R, w, w * .7 + c.rd, f ? f.b : 0, c.c); continue; } const y = f ? f.y : 0; P[c.gold ? 'tank' : c.k === 'sedan' ? ['sedan','compact','wagon'][Math.floor(c.rd * 15) % 3] : c.k].add(c.x, y, z, 1, 1, 1, f ? f.a : 0, f ? f.b * .5 : 0, f ? f.b : 0, c.c); if (c.jam && c.gold) tanks.push([c.x, z]);
    const to = LANES[c.l] - c.x, dir = Math.sign(to); if (!f && !c.done && !c.jam && Math.abs(to) > .8 && (GFX.calm || (t * 3 + c.rd) % 1 < .6)) { const k = clamp(-z / 32, 1, 2.6); P.turn.add(c.x + dir * (c.w / 2 + .25 + k / 2), .5 + k / 2, z + c.len / 2, dir * k, k, 1, 0, 0, 0, RED); } } // clignotant : avant puis pendant le changement de file, plus grand au loin
  for (const c of g.cars) if (g.s - c.s > -300) { const h = c.fly ? c.fly.y : 0; P.shadow.add(c.x, .03, g.s - c.s + .5, c.w * .82 + h * .3, 1, c.len * .72 + h * .3, 0, 0, 0, [0, 0, 0], .92 / (1 + h * .5)); }
  // Objets
  for (const b of badges) b.visible = false; let bi = 0; const N2 = ZN().neon2;
  for (const o of g.items) { const z = g.s - o.s; if (z < -480) continue; if (o.k === 'orb') { POSE.at = o.w && W ? wallAt(W.q, 1) : null; P.orb.add(o.x, o.y + Math.sin(t * 5 + o.s) * .08, z, 1, 1, 1, 0, t * 5 + o.s, 0, [1, .85, .35]); POSE.at = null; } else if (o.k === 'pow') { const b = badges[bi++]; if (b) { const c = hex(POWERS[o.id].col); b.visible = true; b.material.uniforms.map.value = badgeTex[o.id]; const h = (o.w ? 1.4 : 1.95) + Math.sin(t * 4) * .15, w = o.w && W ? wallAt(W.q, 1) : { x: 0, y: 0, a: 0 }, c1 = Math.cos(w.a), s1 = Math.sin(w.a); b.position.set(w.x + o.x * c1 - h * s1, w.y + o.x * s1 + h * c1, z); b.rotation.set(0, Math.sin(t * 3) * .35, w.a); b.scale.setScalar(1.12); } } else if (o.k === 'hangar') { P.hangar.add(o.x, 0, z, 1, 1, 1, 0, 0, 0, [.25, .9, 1]); } else if (o.k === 'lift') { P.lift.add(o.x, 0, z, 1, 1, 1, 0, 0, 0, [1, .8, .2]); } else P[o.k].add(o.x, 0, z, 1, 1, 1, 0, 0, 0, o.k === 'ramp' ? [.4, 1, .7] : N2); }
  for (const [x, z] of tanks) { const b = badges[bi++]; if (b) { b.visible = true; b.material.uniforms.map.value = badgeTex[g.rush || g.dg > 0 && g.J.ext < DOGAAN.ext ? 'chrono' : 'hyper']; b.position.set(x, 5.6 + Math.sin(t * 6) * .3, z); b.rotation.set(0, 0, 0); b.scale.setScalar(1.9); } }
  // Feu, débris, anneaux
  { const F = g.fx.map(o => [o, g.s - o.s]).filter(q => q[1] < 5).sort((a, b) => a[1] - b[1]); FIRE.n = 0; for (const [o, z] of F) { const i = FIRE.n++, e = 1 - Math.pow(1 - o.t, 3); FIRE.p.setXYZ(i, o.x, o.y, z); FIRE.a.setXYZW(i, o.r * (o.k ? .53 : .68) * (.45 + e * .75) * (z > -3 ? .6 : 1), o.t, o.h, o.k); } FIRE.g.instanceCount = FIRE.n; FIRE.m.visible = FIRE.n > 0; FIRE.p.needsUpdate = FIRE.a.needsUpdate = true; }
  for (const o of g.bits) { const z = g.s - o.s, k = o.z * .56 * Math.min(1, o.l * 3); if (z < -2.5) P[o.k].add(o.x, o.y, z, k, k, k, o.a, o.b, 0, o.c); }
  for (const o of g.rings) { const e = (1 - Math.pow(1 - o.t, 2.4)) * o.r; P.blast.add(o.x, .12, g.s - o.s, e, 1, e, 0, 0, 0, [1, 1, 1], -2); }
  // Voiture du joueur : sur la façade, tout ce qui la compose passe dans le repère de la paroi
  const wr = POSE.at = wrAt();
  const M = car.moto, roll = M ? clamp(-sway * .042, -1, 1) + g.fall : clamp(sway * .0075 - g.steer * .003, -.22, .22), yaw = (M ? clamp(-Math.atan2(g.steer, g.v), -.42, .42) : clamp(-g.steer * .0095 - (g.steer - sway) * .01, -.34, .34)) + g.spin, pit = g.y > 0 ? clamp(g.vy * .018, -.2, .28) : clamp((baseV(g.cp) - g.v) * -.0008, -.02, .035) - g.crush * .06, Y = g.y + .03 + Math.sin(t * 38) * .006 + (g.y > 0 || g.demo ? 0 : (Math.sin(g.s * .21) * .014 + Math.sin(g.s * .083) * .018) * clamp(g.v / 90, 0, 1)) + (g.sp ? .75 + Math.sin(t * 2.4) * .22 : 0), bl = g.inv > 0 && g.inv < 1.4 && Math.sin(DUR.t * 40) > .3 && !g.pw.shield && !g.hang && !g.fly && !g.wr && mode === 'run';
  const wy = M ? g.wa * .6 : 0, tip = (y, z) => [.42 + (y - .42) * Math.cos(wy) - (z - 1) * Math.sin(wy), 1 + (y - .42) * Math.sin(wy) + (z - 1) * Math.cos(wy)], [wY, wZ] = tip(0, 0); U.uRider.value = M ? g.wa * .26 : 0; // wheelie : tout pivote autour du moyeu arrière, le pilote se redresse
  const [roll2,lift2] = M ? [roll+lean,0] : DeuxRoues.pose(g.deuxRoues,roll+lean);
  const caisse = carPools[carI];
  // Le poids de la voiture vient du tangage et des ressorts de caméra ; pas d'étirement du capot.
  const iCaisse = !bl ? caisse.add(g.x, Y + wY + lift2, wZ, M ? 1 - sq * .35 : 1, M ? 1 + sq : 1, M ? 1 - sq * .5 + wheelie * .06 : 1, pit + wheelie * .085 + wy, yaw, roll2, hyper ? RED : WHITE, 1 + g.crush) : undefined;
  // Les phares et les silhouettes de la scène finale sont dessinés par Story.draw avant la caisse.
  for (const p of [P.beams, P.pair]) if (p.n) { p.begin(); caisse.attache(iCaisse, p, 0, 0, 0, 1, 1, 1, WHITE); }
  if (g.thr > 0) {
    const iThr = caisse.attache(iCaisse, P.thruster, 0, (M ? .12 : 0) + (1 - clamp(g.thr * 60, 0, 1)) * 2, 0, 1, 1, 1, WHITE);
    if (g.thr > .02) for (const [x, y, z, r] of [[0, 1.22, 2.5, .3], [-1.32, .72, 2.45, .22], [1.32, .72, 2.45, .22]])
      P.thruster.attache(iThr, P.flame, x, y, z, r, r, g.thr * (x ? 3.4 : 4.6) * (.8 + Math.random() * .4), x ? WHITE : RED);
  }
  { const up = g.wr?.out ? wr.y : g.y; if (g.wr?.out) POSE.at = null; P.shadow.add(g.wr?.out ? wr.x : g.x, .045, .5 + up * .3, (M ? .8 : 1.65) + up * .35, 1, (M ? 2.1 : 3.3) + up * .4, 0, yaw, 0, [0, 0, 0], .95 / (1 + up * .5)); POSE.at = wr; } // en plein saut, l'ombre reste sur la route
  const fl = (fast ? 2.4 + Math.random() * .9 : .5 + Math.random() * .2) * (g.coast ? 0 : 1), fr = (fast ? (M ? .13 : .2) : M ? .08 : .12) * .58;
  if (!g.crush) for (const q of [-1, 1]) {
    // Sorties et feux de mangaCar / mangaMoto : leur position suit toute la caisse.
    if (fl > 0) caisse.attache(iCaisse, P.flame, q * (M ? .22 : .3), M ? .605 : .415, M ? 1.4 : 2.29, fr, fr, fl, fast ? RED : WHITE);
    caisse.attache(iCaisse, P.trail, q * (M ? .1 : .84), M ? 1.05 : .65, M ? 1.42 : 2.281, .025, 1, fast ? 9 : clamp(g.v * .045, .5, 4), RED, fast ? 1 : .6);
  }
  if (g.pw.shield) P.shell.add(g.x, Y - .1, 0, 1.75, 1.7, 3, 0, t * .8, 0, WHITE, -1);
  POSE.at = null; if (g.sp) P.shadow.n = 0; // pas de sol, donc pas d'ombre
  for (const k in P) P[k].end(); for (const p of carPools) p.end();
  // Caméra : la vitesse élargit le champ, la proue plonge dans les virages
  const por = clamp((1.15 - camera.aspect) / .7, 0, 1), sh = trauma * trauma * calm(), T = DUR.t * 30; trauma = Math.max(0, trauma - rdt * 1.5); fovKick *= Math.exp(-rdt * 4.5); const sv = clamp((g.v - 60) / 70, 0, 1.4);
  // Ressorts de la carrosserie et retard de caméra
  { const h = Math.min(rdt, .033); sqv += (-sq * 260 - sqv * 15) * h; sq = clamp(sq + sqv * h, -.28, .28); wheelie *= Math.exp(-h * 2.6); lag *= Math.exp(-h * 2.4); lean *= Math.exp(-h * 7); kvx += (-kx * 210 - kvx * 17) * h; kvy += (-ky * 210 - kvy * 17) * h; kx += kvx * h; ky += kvy * h; }
  flyK += ((g.fly ? 1 : 0) - flyK) * (1 - Math.exp(-rdt * (g.fly ? 5 : 3))); // en plein vol, la caméra monte avec la voiture
  const bx = camX + (wr ? g.wr.q * (g.wr.out ? WALL.land : WALL.mid) * .86 : 0), by = wr ? wr.y : g.y; // la caméra de course reste dans le repère de la route
  { const h = Math.min(rdt, .033); camV += ((g.x * .86 - camX) * 170 - camV * 21) * h; camX += camV * h; const w = lerp(4.4, car.moto ? .7 : 2.3, por); camX = clamp(camX, g.x * .86 - w, g.x * .86 + w); } // la caméra a sa propre masse
  const turboVue = zoomTurboCam(g, rdt, S.calm || mode !== 'run' || g.demo || car.moto || g.dead || g.y > .1 || g.fly || g.wr || g.sp || g.hang || g.duo || g.sc || g.dg > 0 || Rew.on || wallK > .01 || shotK > .01);
  if (g.demo) { menuT += rdt; const wide = innerWidth >= 900 || innerHeight < 480, a = .5 + Math.sin(menuT * .35) * .28; camera.fov = lerp(48, 58, por); let D = por ? 10.6 : 7.2, ox = 1.7, ly = .85; const cy = 1.9 + por * .5;
    if (!wide) { // le véhicule tient entre l'en-tête et les boutons, quelle que soit leur hauteur : on recule s'il manque de place, puis on vise pour le centrer
      const top = $('menu').firstElementChild.getBoundingClientRect().bottom, h = Math.max(60, document.querySelector('.deck').getBoundingClientRect().top - top), f = Math.tan(camera.fov * Math.PI / 360); ox = 0; D = clamp(1.9 * innerHeight / h, D, 26);
      ly = cy + D * Math.tan(Math.atan((.65 - cy) / D) - Math.atan((1 - (2 * top + h) / innerHeight) * f)); }
    camera.position.set(Math.sin(a) * D, cy, Math.cos(a) * D); camera.lookAt(ox * Math.cos(a), ly, -ox * Math.sin(a)); U.uRoll.value = 0; }
  else {
    const tf = lerp(63, 76, por) + clamp((g.v - 70) * .27, -4, 24) * (S.calm ? .5 : 1) + fovKick * calm(); camera.fov += (clamp(tf, 45, 108) - camera.fov) * (1 - Math.exp(-rdt * 7));
    const baseBack = lerp(6.7, 8.1, por) - (fast ? .9 : turboCamRecul), hgt = lerp(2.75, 3.7, por);
    // Laisser la caméra au-dessus du toit, avec une distance minimale au pare-chocs ; l'objectif grand-angle et le point de fuite ne changent pas.
    const back = Math.max(lerp(4.35, 5.25, por), baseBack / (1 + turboVue)) + lag; intro = mode === 'count' ? Math.pow(clamp(cd / 3.2, 0, 1), 1.6) : intro * Math.exp(-rdt * 6); camera.position.set(bx + intro * 4.6 + Math.sin(T * 1.7) * .5 * sh + kx * calm(), hgt + by * (.62 + .36 * flyK) + Math.sin(T * 2.3) * .35 * sh + ky * calm() + Math.sin(T * .9) * .012 * sv - intro * 2, back - intro * 3.2); spK += ((g.sp ? 1 : 0) - spK) * (1 - Math.exp(-rdt * 4)); camera.position.y += spK * 1.7; camera.position.z += spK * 1.2; camera.lookAt(bx * .97 + g.steer * .02, lerp(1.35, .85, por) + by * .7, -13);
    const cr = lean * .12 + clamp(-g.steer * .0028 - curve(g.s) * 22, -.11, .11) * calm() + Math.sin(T * 1.1) * .05 * sh + kx * .11 * calm(); camera.rotateZ(cr); U.uRoll.value = cr;
    shotCam(rdt, por); wallCam(rdt, por, wr, back, hgt); Story.cam(por);
  }
  const [px, py] = wr ? [wr.x + g.x * Math.cos(wr.a), wr.y + g.x * Math.sin(wr.a)] : [g.x, g.y]; U.uCar.value.set(px, py); GFX.dgT += rdt; GFX.dg = lerp(GFX.dg, g.dg > 0 && !g.demo ? 1 : 0, 1 - Math.exp(-rdt * (g.dg > 0 ? 18 : 7))); GFX.at.set(px, 1 + py, 0); GFX.rad = DOGAAN.r;
  GFX.spd = mode === 'run' && !g.demo && !GFX.calm ? (fast || g.wr?.k === 1 ? 1 : clamp((g.v - 110) / 18, 0, 1)) : 0;
  GFX.spd2 = GFX.spd && !g.dg && shotK < .004 && (!wallK || g.wr?.k === 1 && !g.wr.out) ? clamp((displaySpeed(g.v) - 250) / 30, 0, 1) : 0; // au compteur ; DOGAAN a déjà ses traits, et le plan de côté n'a pas de point de fuite
  { const w = g.wr, f = GFX.calm || mode !== 'run' ? 0 : w ? (w.out ? .3 : .7 * w.k) : g.J?.wall && g.J.st < 3 ? .3 : 0; GFX.fish += (f - GFX.fish) * (1 - Math.exp(-rdt * 7)); if (GFX.fish < .004) GFX.fish = 0; }
  U.uHead.value = headAcc * .22; U.uT.value = DUR.t % 1000;
  ambience(rdt); render();
}

// ---------------------------------------------------------------- Interface
const last = {}; const put = (id, v) => { if (last[id] !== v) { last[id] = v; $(id).textContent = v; } };
const css = (id, p, v) => { const k = id + p; if (last[k] !== v) { last[k] = v; $(id).style.setProperty(p, v); } };
function hud() { if (G.sc) return put('time', Story.time(20, G.sc.late ? 8 : 7)); drone(G, G.boost || G.pw.hyper > 0 || G.pad > 0 || G.sp);
  const g = G; put('score', fmt(g.score)); put('mult', '×' + g.mult); css('comboBar', '--c', Math.round(clamp(g.comboT / g.comboM, 0, 1) * 50) * 2 + '%'); put('time', g.t.toFixed(1)); const rage = g.pw.hyper > 0, held = !!g.rush && g.J.st === 2, left = held ? 1 : g.dg > 0 ? g.dg / DOGAAN.dur : clamp(g.pw.hyper / POWERS.hyper.dur, 0, 1); $('hud').classList.toggle('rage', rage); $('hud').classList.toggle('ending', rage && !held && g.pw.hyper < 1.2); css('furyEdge', '--f', left.toFixed(2)); $('combo').classList.toggle('on', g.combo > 0 || rage); $('combo').classList.toggle('solo', rage && !g.combo); if (g.combo || rage) { put('pool', fmt(g.pool)); put('cnt', 'Combo ' + g.combo); css('fury', '--f', (rage ? left : Math.round((g.combo - g.fury + g.furyN) / g.furyN * 15) / 15) * 100 + '%'); put('furyT', g.dg > 0 ? 'Dogaan' : rage ? tr('Fureur') : tr('Fureur dans {n}', { n: g.fury - g.combo })); } put('kmh', String(Math.round(displaySpeed(g.v))));
  const a = g.cp ? g.cpS[g.cp - 1] : 40, f = clamp((g.s - a) / (g.cpS[g.cp] - a), 0, 1), L = $('cp').firstChild; L.style.transform = `scaleX(${f.toFixed(3)})`; put('cpTxt', fmt(Math.max(0, Math.round((g.cpS[g.cp] - g.s) / 10) * 10)) + ' m' + (g.risk ? ', points ×2' : '')); { const d = g.cpS[g.cp] - g.s, on = mode === 'run' && d < 900 && !g.coast && !g.rush && !g.sw && !g.sp && !g.fly && !(g.J && g.J.st < 3 && g.J.b > g.s); if (mode !== 'pause') g.vs = lerp(g.vs || g.v, g.v, .05); const e = g.t - d / Math.max(g.vs, 40), c = !on ? '' : e < 0 ? 'late' : e < 3 ? 'tight' : ''; if (on) put('cpTxt', Math.round(d / 10) * 10 + ' m, ' + tr(e < 0 ? 'retard {s} s' : 'avance {s} s', { s: sec(Math.abs(e)) })); if (last.pace !== c) { last.pace = c; $('cp').parentNode.dataset.pace = c; } } { const d = gateS() - g.s, v = mode === 'run' && !g.sp && !g.hang && !g.fly && d < (g.sw ? 330 : 780) && d > (g.sw ? 60 : 110) && !(g.J && (g.J.st === 2 || g.J.st === 3 && clock - g.J.end < 1.4)); const f = $('fork'), ordinary = !g.sw && !g.sp, labels = v && (!ordinary || S.forkLabels !== false) && !document.body.classList.contains('capture-clean'); if (last.forkOrdinary !== ordinary) { last.forkOrdinary = ordinary; f.classList.toggle('ordinary', ordinary); } if (last.forkLabels !== labels) { last.forkLabels = labels; f.classList.toggle('on', labels); f.setAttribute('aria-hidden',String(!labels)); } if (last.fk !== v) { last.fk = v; if (v) Snd.play('ui'); } const q = g.x < 0; if (last.fq !== q) { last.fq = q; $('fkL').classList.toggle('sel', q); $('fkR').classList.toggle('sel', !q); } } $('hud').classList.toggle('low', g.t < 6);
  if (g.defi) { const e=Defis.get(g.defi),v=Defis.valeur(e,defiStats());put('cpTxt', tr(e.unite)+' '+fmt(v)+' · '+'★'.repeat(Defis.etoiles(e,v))+'☆'.repeat(3-Defis.etoiles(e,v)));L.style.transform='scaleX('+clamp(defiChrono/e.duree,0,1)+')'; }
  if (g.rush) { put('cpTxt', S.rush ? tr('Record : {n}', { n: fmt(S.rush) }) : tr('Citerne dorée : +1 s')); L.style.transform = `scaleX(${clamp(g.t / 30, 0, 1).toFixed(3)})`; }
  if (g.sw) { put('cpTxt', tr('Points ×{n}, chrono arrêté', { n: roadF() })); L.style.transform = `scaleX(${clamp((g.s - g.sw.s0) / (g.sw.end - g.sw.s0), 0, 1).toFixed(3)})`; } if (g.sp && !g.defi) { put('cpTxt', tr('Astéroïdes')); L.style.transform = `scaleX(${clamp((g.s - g.sp.s0) / (g.sp.end - g.sp.s0), 0, 1).toFixed(3)})`; } $('hud').classList.toggle('sewer', !!(g.sw || g.sp || g.hang || g.fly));
  css('dog', '--g', Math.round(g.dg > 0 ? g.dg / DOGAAN.dur * 100 : g.dog)); $('dog').classList.toggle('ready', g.dog >= 100); $('dog').classList.toggle('on', g.dg > 0);
  Rew.hud(); css('boost', '--g', Math.round(g.energy)); css('nrj', '--g', Math.round(g.energy) + '%'); const palier = Turbo.niveau(g); if ($('nrj').dataset.level !== String(palier)) { $('nrj').dataset.level = palier; $('boost').dataset.level = palier; Array.from($('nrj').querySelectorAll('.turboLevels b')).forEach((b,i) => b.classList.toggle('on', i < palier)); $('boost').setAttribute('aria-label', tr('Turbo : palier {n}', {n:palier})); } $('nrj').classList.toggle('on', g.boost); $('nrj').classList.toggle('low', g.energy < 12); $('boost').classList.toggle('ready', g.energy >= 12); $('boost').classList.toggle('on', g.boost); css('tach', '--v', Math.round(clamp((g.v - 40) / 130, 0, 1) * 20) * 5 + '%'); $('hud').classList.toggle('fast', g.boost || g.pw.hyper > 0); $('hud').classList.toggle('ram', ramReady()); css('hud', '--k', g.mult);
  if (g.story) put('tag', g.cp + (g.cp < GOAL ? ' / ' + GOAL : ''));
  const act = (g.pw.shield ? 's' : '') + (g.pw.magnet > 0 ? 'm' : ''); if (last.act !== act) { last.act = act; $('active').replaceChildren(...[['shield', g.pw.shield], ['magnet', g.pw.magnet > 0]].filter(q => q[1]).map(([k]) => { const d = document.createElement('div'); d.style.backgroundImage = `url(${badgeUrl[k]})`; d.dataset.k = k; if (POWERS[k].dur) d.append(document.createElement('i')); return d; })); }
  for (const d of $('active').children) if (d.firstChild) d.firstChild.style.transform = `scaleX(${Math.min(1, g.pw[d.dataset.k] / POWERS[d.dataset.k].dur)})`;
  const k = device !== 'touch'; let h = '';
  if (Tuto.seen('dogaan') && g.mult === 8 && g.dog < 100 && !(g.dg > 0) && !g.rush && !(g.J?.wall && g.J.st === 2)) h = 'Reste à ×8 : chaque action charge DOGAAN';
  { const c = document.body.classList; c.toggle('key', k); c.toggle('nobtn', k && !S.btn); c.toggle('few', few()); } // au doigt, les boutons reviennent toujours
  if (g.dead) h = Rew.on || !Tuto.seen('rew') ? '' : Rew.hint(); document.body.classList.toggle('ko', !!g.dead);
  if (h) $('hint').textContent = tr(h); $('hint').classList.toggle('on', !!h); Tuto.hud();
}
function setMode(m) { if (m !== 'run') { annuleImpulsionIII(); annuleTurboGeste(); boostAppui=null; RechargeFX.efface(); OndeTurbo.efface(); } if ($('optionsPanel').open) $('optionsPanel').close(); if ($('defisPanel').open) $('defisPanel').close(); if ($('arcadeUpPanel').open) $('arcadeUpPanel').close(); if ($('succesPanel').open) $('succesPanel').close(); doubleTap.reset(); if (m !== 'run' && m !== 'count') keys.clear(); mode = m; document.body.dataset.mode = m; $('over').hidden = m !== 'over'; $('pause').hidden = m !== 'pause'; $('tuto').hidden = m !== 'tuto'; $('log').hidden = true; $('logBtn').hidden = $('logBtn2').hidden = !Story.log.length; Snd.lvl = m === 'run' || m === 'count' ? 1 : 0; const f = { menu: 'play', over: 'again', pause: 'resume', tuto: 'tutoOk' }[m]; if (f) $(f).focus({ preventScroll: true }); else if (document.activeElement) document.activeElement.blur(); }
let cd = 0;
function start(daily = false) {
  if (EDITION_ARCADE && daily === 'story') return;
  if(typeof daily==='string' && daily.startsWith('defi:') && !Defis.disponible(S,Defis.get(daily.slice(5))))return;
  Snd.init(); const e = typeof daily === 'string' && daily.startsWith('defi:') ? Defis.get(daily.slice(5)) : null, D = e ? {defi:e.id, seed:e.seed, z:e.zone, bend:e.seed % 1000,car:CARS.findIndex(c=>c.id===e.voiture)} : daily === true ? dayInfo() : null, rush = daily === 'rush', story = daily === 'story'; if (D) carI = D.car; else if (G.daily || G.defi || rush || story) carI = myCar(); if (!D && !S.cars.includes(CARS[carI].id)) return; newGame(false, D, rush, story); if (!D) seed = Math.random() * 1000; zc.init = false; Snd.zone = 0; last.fk = false; Snd.startRun(); lag = lean = wheelie = sq = sqv = 0; $('word').classList.remove('go'); $('banked').classList.remove('go'); camX = 0; keys.clear(); boosters.clear(); touch.id = null; trauma = 0; sway = swv = camV = 0; Snd.moto = moto(); $('tag').hidden = !moto() && !story; $('tag').textContent = tr('Moto ×2'); delete last.tag; $('hud').classList.toggle('story', story); Story.leave(); Rew.reset(); if (story) Story.start(); $('dog').hidden = rush; $('whl').hidden = !moto(); kx = kvx = ky = kvy = sloT = shotK = 0; duoF = 1; lastSlo = lastBoom = lastPow = serieT = clock - 9; $('pops').replaceChildren(); $('big').classList.remove('go'); setMode('count'); cd = 3.2; cdN = 4; buildPath(); hud();
}
let cdN = 4;
const myCar = () => Math.max(0, CARS.findIndex(c => c.id === (S.mode === 'story' ? S.story : S).car)), again = () => start(G.defi ? 'defi:'+G.defi : G.rush ? 'rush' : G.story ? 'story' : !!G.daily);
function countdown(dt) { cd -= dt * 1.55; const n = Math.ceil(cd); if (n < cdN) { cdN = n; if (n > 0 && n < 4) { big(String(n)); Snd.play('count'); } if (n <= 0) { big('Fonce !', G.defi ? tr(Defis.get(G.defi).titre) : G.daily ? 'Défi du jour' : G.rush ? 'Vise les citernes dorées : +1 s' : moto() ? 'Points ×2' : G.story ? tr('Objectif : checkpoint {n}', { n: GOAL }) : ''); Snd.play('go'); feel(.3, 0, 10); setMode('run'); } } }
function pause() { refresh(); Rew.stop(); setMode('pause'); Snd.drive(0, false, false); } function resume() { if (Benchmark.fermer()) return; if ($('keySettings').open) { $('keySettings').close(); return; } if (fermerOptions()) return; keys.clear(); lastT = performance.now(); setMode('run'); }
function over(abandon=false) {
  if(G.defi) return bilanDefi(abandon);
  Story.leave(); if (G.dead) Snd.hush(false); bank(true); const g = G, st = g.st, left = Math.round(g.cpS[g.cp] - g.s), dy = g.daily && (S.dy && S.dy.d === g.daily.k ? { ...S.dy } : { d: g.daily.k, best: 0, n: 0, medal: 0 }), W = g.story ? S.story : S, best0 = dy ? dy.best : g.rush ? S.rush || 0 : g.story ? W.cp : S.best, res = g.story ? st.cps : g.score, rec = res > best0; setMode('over'); Snd.play('over'); Snd.drive(0, false, false);
  const pay = st.orbs + st.cps * 25 + (g.rush ? Math.floor(g.J.n / 10) : 0), earned = pay - (g.paid || 0); g.paid = pay; S.bank += earned; if (!g.counted) { $('ovSucces').hidden = true; succesResultats = []; if (!Benchmark.enfant) Succes.collecte(S, g); S.runs++; if (g.story) W.runs++; g.counted = true; }
  if (g.bestPool > (S.bestCombo || 0)) S.bestCombo = g.bestPool;
  $('ovWhy').textContent = g.dead ? tr('Arrêté net à {n} m du checkpoint', { n: fmt(left) }) : left < 500 ? tr('À {n} m du checkpoint, il manquait {s} s', { n: fmt(left), s: sec(Math.max(.1, left / baseV(g.cp))) }) : tr('Temps écoulé : {zone}', { zone: tr(ZN().name) }); { const e = $('ovScore'), T0 = performance.now(), to = res, of = g.story ? (st.cps < GOAL ? ' / ' + GOAL : '') : '', up = () => { if(G !== g || mode !== 'over') return; const f = clamp((performance.now() - T0) / 900, 0, 1); e.textContent = fmt(to * (1 - Math.pow(1 - f, 3))) + of; if (f < 1 && mode === 'over') { if (Math.random() < .35) Snd.play('ui'); setTimeout(up, 32); } else if (f >= 1) e.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(.2,1.6,.4,1)' }); }; up(); } $('ovBest').textContent = rec ? tr(dy ? 'Nouveau record du jour' : 'Nouveau record') : tr(dy ? 'Record du jour : {n}' : 'Record : {n}', { n: fmt(best0) });
  $('ovDay').hidden = !dy; if (dy) { // médailles payées une seule fois par jour
    dy.best = Math.max(dy.best, Math.round(g.score)); dy.n++; while (dy.medal < 3 && dy.best >= MEDALS[dy.medal][1]) { S.bank += MEDALS[dy.medal][2]; dy.medal++; Snd.play('buy'); } S.dy = dy;
    $('ovDay').innerHTML = MEDALS.map(([n, v, pay, c], i) => `<div class="${i < dy.medal ? 'got' : ''}" style="--m:${c}"><b>${tr(n)}</b>${i < dy.medal ? '+' + shards(pay) : fmt(v)}</div>`).join('');
  } else if (g.story) { W.cp = Math.max(W.cp, st.cps); W.dist = Math.max(W.dist, st.dist); W.best = Math.max(W.best, Math.round(g.score)); } else if (g.rush) S.rush = Math.max(best0, Math.round(g.score)); else { S.best = Math.max(S.best, Math.round(g.score)); S.dist = Math.max(S.dist, st.dist); }
  $('ovClock').hidden = !g.story; if (g.story) { $('ovClock').textContent = Story.clock(); Story.lost(); }
  $('ovRoute').innerHTML = g.route.slice(-12).map(z => `<i style="--n:rgb(${ZONES[z].neon.map(v => Math.round(v * 255))})"></i>`).join('');
  $('ovStats').innerHTML = [['Distance', sec(st.dist / 1000) + ' km'], ['Pointe', fmt(st.top)], g.story ? ['Score', fmt(g.score)] : ['Top combo', fmt(g.bestPool)], ['Éclats', '+' + earned]].map(([a, b]) => `<div><dt>${tr(a)}</dt><dd>${b}</dd></div>`).join('');
  if (g.rush) $('ovWhy').textContent = fmt(g.J.n) + ' ' + tr('voitures pulvérisées'); $('ovRoute').hidden = !!g.rush; $('ovMiss').hidden = g.rush || g.story; $('ovUps').hidden = !g.story; $('ovBar').parentNode.hidden = g.story; $('toMenu').textContent = tr(g.story ? 'Garage et modes' : 'Garage et missions'); // les missions se jouent en Arcade
  // Missions
  $('ovMiss').innerHTML = g.rush || g.story ? '' : S.act.map((a, i) => { const v = Math.min(st[MISSIONS[a.m][1]], mGoal(a)), ok = v >= mGoal(a), pay = mPay(a), tx = mText(a); if (ok) { S.bank += pay; S.act[i] = { m: S.mi % MISSIONS.length, t: Math.floor(S.mi / MISSIONS.length) }; S.mi++; Snd.play('buy'); } return `<li class="${ok ? 'done' : ''}" style="--p:${v / mGoal(a) * 100}%">${ok ? tr('Réussie : {mission}', { mission: tx }) : tx}<span>${ok ? '+' + pay : fmt(Math.floor(v)) + ' / ' + fmt(mGoal(a))}</span></li>`; }).join('');
  const nx = CARS.filter(c => !S.cars.includes(c.id)).sort((a, b) => a.price - b.price)[0]; $('ovNext').textContent = nx ? (S.bank >= nx.price ? tr("{car} t'attend au garage", { car: nx.name }) : tr('{car} : encore {n} éclats', { car: nx.name, n: fmt(nx.price - S.bank) })) : tr('{n} éclats en banque', { n: fmt(S.bank) }); if (g.story) { $('ovNext').textContent = shards(S.bank); showUps(); } $('ovBar').style.width = '0'; setTimeout(() => $('ovBar').style.width = (nx ? clamp(S.bank / nx.price, 0, 1) * 100 : 100) + '%', 30);
  save();
}
// Jauges d'amélioration, au garage et à la fin d'une course Story
const shards = n => tr('{n} éclats', { n: fmt(n) });
function showUps() {
  const k0 = document.activeElement?.dataset.up, at = document.activeElement?.closest('.ups')?.id;
  for (const e of document.querySelectorAll('.ups')) {
    const arcade = e.id === 'arcadeUps', up = pilotUp();
    e.innerHTML = Object.entries(UPS).map(([k, u]) => {
      const n = up[k], c = u.cost[n];
      const valeur = x => arcade && k === 'm' && x === 0 ? tr('Désactivé') : u.val(x);
      return `<button type="button" data-up="${k}" class="${c > S.bank || !c ? 'off' : ''}" ${!c || c > S.bank ? 'disabled' : ''}><b>${tr(u.name)}</b><i style="--n:${n}" role="img" aria-label="${tr('palier {n} sur {max}', { n, max: u.cost.length })}"></i><span>${valeur(n)}${c ? ' → ' + valeur(n + 1) : ''}</span><em>${c ? shards(c) : tr('Au maximum')}</em></button>`;
    }).join('');
  }
  $('arcadeUpgradeBank').textContent = shards(S.bank);
  if (k0 && at) $(at)?.querySelector(`[data-up=${k0}]`)?.focus();
}
function buyUp(k, arcade = false) {
  if (!Object.hasOwn(UPS, k) || (EDITION_ARCADE && !arcade)) return;
  const up = pilotUp(), c = UPS[k].cost[up[k]];
  if (!c || S.bank < c) return Snd.play('no');
  S.bank -= c; up[k]++; save(); Snd.play('buy'); refresh();
  if (G.story) $('ovNext').textContent = shards(S.bank);
}
function ouvrirArcadeUps() { if (mode !== 'menu' || S.mode !== 'arcade') return; showUps(); $('arcadeUpPanel').showModal(); $('arcadeUpClose').focus(); }
function menu() {
  GFX.spd = GFX.spd2 = 0; Story.leave();
  carI = myCar(); newGame(true); Snd.track(0); Snd.clear(); headAcc = 0; seed = Math.random() * 1000; zc.init = false; setMode('menu'); $('hint').classList.remove('on'); refresh(); }
// Le badge reste présent jusqu'à consultation ; le résultat n'annonce que les découvertes de cette course.
let succesResultats = [];
function succesNotif(lignes) {
  succesResultats.push(...lignes);
  const el = $('ovSucces');
  el.hidden = false;
  el.textContent = succesResultats.length === 1 ? tr('Succès débloqué : {nom}', { nom: tr(succesResultats[0].titre) }) : tr('{n} succès débloqués', { n: succesResultats.length });
}
function succesBadge() {
  if (Benchmark.enfant) return;
  if (Succes.actualise(S, EDITION_ARCADE).length) save(); // reprendre les records/collections existants sans inventer d'historique
  const lignes = Succes.lignes(S, EDITION_ARCADE), b = $('succesBtn');
  const n = lignes.filter(e => e.acquis).length, nv = lignes.some(e => e.nouveau);
  b.textContent = tr('Succès · {n}/{t}', { n, t: lignes.length }) + (nv ? ' • ' + tr('Nouveau') : '');
  b.classList.toggle('nouveau', nv);
}
function ouvrirSucces() {
  if (Benchmark.enfant) return;
  succesBadge();
  const lignes = Succes.lignes(S, EDITION_ARCADE);
  $('succesCount').textContent = tr('{n} / {t} succès débloqués', { n: lignes.filter(e => e.acquis).length, t: lignes.length });
  $('succesList').innerHTML = Succes.cat.map((g, i) => !lignes.some(e => e.groupe === i) ? '' : '<section><h3>' + tr(g) + '</h3><ul>' + lignes.filter(e => e.groupe === i).map(e => '<li class="' + (e.acquis ? 'acquis' : '') + '"><div class="succesNom"><strong>' + tr(e.titre) + '</strong><span>' + tr(e.nouveau ? 'Nouveau' : e.acquis ? 'Débloqué' : 'Verrouillé') + '</span></div><p>' + tr(e.description) + '</p>' + (e.secret ? '' : '<progress aria-label="' + tr(e.titre) + '" value="' + e.valeur + '" max="' + e.but + '"></progress><small>' + fmt(e.valeur) + ' / ' + fmt(e.but) + '</small>') + '</li>').join('') + '</ul></section>').join('');
  $('succesPanel').showModal(); $('succesPanel').scrollTop = 0; $('succesClose').focus();
  if (lignes.some(e => e.nouveau)) { Succes.consultes(S, EDITION_ARCADE); save(); succesBadge(); }
}
// Un seul rendu partagé entre le bilan et le record au garage.
const etoilesDefi = n => '<span class="defi-stars" role="img" aria-label="'+tr('{n} étoiles',{n})+'">'+Array.from({length:3},(_,i)=>'<span aria-hidden="true" class="'+(i<n?'earned':'unearned')+'">'+(i<n?'★':'☆')+'</span>').join('')+'</span>';
function ouvrirDefis() {
  const d=Defis.normalise(S.defis);
  const visibles=Defis.visibles(S); $('defisEmpty').hidden=visibles.length>0;
  $('defisList').innerHTML=visibles.map(e=>'<button type="button" data-defi="'+e.id+'"><strong>'+tr(e.titre)+'</strong><span>'+tr(e.conseil)+'</span><small>'+e.duree+' s · '+CARS.find(c=>c.id===e.voiture).name+' · '+tr(e.unite)+': '+e.buts.join(' / ')+'</small>'+etoilesDefi(d[e.id].n)+'</button>').join('');
  $('defisPanel').showModal();$('defisClose').focus();
}
function bilanDefi(abandon) {
 const g=G,e=Defis.get(g.defi);
 if(g.counted) return;
 g.counted=true;$('ovSucces').hidden=true;succesResultats=[];Story.leave(); Snd.hush(false);bank(true);setMode('over');Snd.drive(0,false,false);
 const r=Benchmark.enfant?{n:0,v:0,gain:0}:Defis.bilan(S,e,defiStats(),abandon);save();
 // Pas de jingle de défaite après un objectif réussi. Un seul son, même si le record est égalé.
 if (!abandon && r.n > 0) Snd.victory(); else Snd.play('over');
 $('ovWhy').textContent=tr(e.titre);
 $('ovScore').innerHTML=etoilesDefi(r.n);
 $('ovBest').textContent=abandon?tr('Défi abandonné'):r.n?tr('Défi réussi'):tr('Objectif non atteint');
 $('ovClock').hidden=$('ovDay').hidden=$('ovRoute').hidden=$('ovMiss').hidden=$('ovUps').hidden=true;
 $('ovStats').innerHTML='<div><dt>'+tr(e.unite)+'</dt><dd>'+fmt(r.v)+'</dd></div><div><dt>'+tr('Éclats')+'</dt><dd>+'+r.gain+'</dd></div>';
 $('ovNext').textContent=tr('Record : {n}',{n:fmt(Defis.normalise(S.defis)[e.id].v)});
 $('ovBar').parentNode.hidden=true; $('toMenu').textContent=tr('Garage et modes');
}
function refresh() {
  const c = CARS[carI], own = S.cars.includes(c.id); $('carName').textContent = c.name; $('carDesc').textContent = tr(c.desc); $('carDesc').classList.toggle('risk', !!c.moto); const story = S.mode === 'story', t = S.story; $('menu').classList.toggle('story', story); for (const m of ['story', 'arcade']) $(m).setAttribute('aria-pressed', S.mode === m);
  $('record').textContent = story ? (t.cp ? tr('Record : checkpoint {n}', { n: t.cp + (t.cp < GOAL ? ' / ' + GOAL : '') }) : tr('Atteins le checkpoint {n}', { n: GOAL })) : S.best ? tr('Record : {n}', { n: fmt(S.best) }) : tr('Atteins le checkpoint avant la fin du chrono'); $('bank').textContent = shards(S.bank); $('pagesBtn').hidden = !story || EDITION_ARCADE; $('arcadeUpBtn').hidden = story; Story.mark(); succesBadge(); $('missT').textContent = tr(story ? 'Améliorations' : 'Missions'); $('prev').hidden = $('nextc').hidden = story && S.cars.filter(rides).length < 2; showUps();
  $('stats').innerHTML = [['Vitesse', (c.speed - .9) / .22], ['Tenue', (c.grip - .75) / .5], ['Turbo', (c.turbo - .7) / .75]].map(([a, v]) => `<div>${tr(a)}<i style="--v:${Math.round(clamp(v, .1, 1) * 100)}%"></i></div>`).join('');
  const p = $('play'); p.textContent = own ? tr('Jouer') : tr(S.bank >= c.price ? 'Débloquer pour {n} éclats' : '{n} éclats pour débloquer', { n: fmt(c.price) }); p.classList.toggle('lock', !own && S.bank < c.price);
  { const D = dayInfo(), d = dayRec(); $('dayTxt').textContent = d.n ? tr('Record {n}', { n: fmt(d.best) }) : tr('En {car}', { car: CARS[D.car].name }); $('rushTxt').textContent = S.rush ? tr('Record {n}', { n: fmt(S.rush) }) : tr('30 s de carnage'); }
  $('missions').innerHTML = S.act.map(a => `<li>${mText(a)}<span>+${mPay(a)}</span></li>`).join('');
  { const v = S.calm ? 'fixe' : S.duoCam === 'proche' ? 'rapprochée' : 'de profil', full = tr('Trou de souris : caméra {view}', { view: tr(v) }); $('duoBtn').textContent = full; $('duoBtn2').textContent = tr('Caméra : {view}', { view: tr(S.calm ? v : S.duoCam) }); $('duoBtn2').setAttribute('aria-label', full); for (const i of ['duoBtn', 'duoBtn2']) { $(i).disabled = moto() && S.calm; if (!moto()) { $(i).textContent = tr('Ralenti des frôlements : {state}', { state: tr(S.cine ? 'activé' : 'désactivé') }); $(i).removeAttribute('aria-label'); } } } // un seul bouton : la caméra à moto, le ralenti en voiture
  for (const i of ['fastTurboBtn','fastTurboBtn2']) { $(i).textContent = tr(S.turboDirect ? 'Turbo direct : activé' : 'Turbo direct : désactivé'); $(i).setAttribute('aria-pressed', S.turboDirect); }
  $('boost').setAttribute('title',tr(S.turboDirect ? 'Appui long : Turbo III (réserve 75 %)' : 'Turbo'));
  for (const i of ['forkLabelsBtn','forkLabelsBtn2']) { $(i).textContent = tr(S.forkLabels !== false ? 'Destinations : affichées' : 'Destinations : masquées'); $(i).setAttribute('aria-pressed',String(S.forkLabels !== false)); }
  for (const i of ['cmdBtn', 'cmdBtn2']) $(i).textContent = tr('Commandes : {mode}', { mode: tr(S.cmd) });
  for (const i of ['swipeBtn', 'swipeBtn2']) { $(i).hidden = !moto() || !gest(); $(i).textContent = tr('Glisser vers le bas : {action}', { action: tr(S.swipe) }); }
  for (const [ids, off, label] of [[['musicBtn', 'musicBtn2'], S.musicMute, S.musicMute ? 'Musique : coupée' : 'Musique : activée'], [['sndBtn', 'sndBtn2'], S.fxMute, S.fxMute ? 'Effets : coupés' : 'Effets : activés']]) for (const i of ids) { $(i).textContent = tr(label); $(i).setAttribute('aria-pressed', !off); } audioJauges(); Tuto.buttons(); for (const i of ['discoveryHudBtn','discoveryHudBtn2']) $(i).textContent = tr('HUD : {state}', {state:tr(S.discoveryHud === 'full' ? 'complet' : S.discoveryHud === 'hidden' ? 'masqué' : 'découverte')}); for (const i of ['hudBtn', 'hudBtn2']) $(i).textContent = tr(S.btn ? 'Boutons : affichés' : 'Boutons : masqués'); for (const i of ['gfxBtn', 'gfxBtn2']) $(i).textContent = tr('Qualité : {level}', { level: tr(S.gfx) }); for (const i of ['tutoBtn', 'tutoBtn2']) $(i).textContent = tr(S.tuto ? 'Tutoriels : activés' : 'Tutoriels : désactivés'); fullLabel(); clavierLabels();
}
// En Story, seulement les voitures déjà débloquées : pas de moto, pas d'achat
const rides = id => S.mode !== 'story' || S.cars.includes(id) && !CARS.find(c => c.id === id)?.moto;
function setGame(m) { if (EDITION_ARCADE && m !== 'arcade') return; Snd.init(); S.mode = m; carI = myCar(); save(); Snd.play('ui'); refresh(); }
function pick(d) { Snd.init(); do carI = (carI + d + CARS.length) % CARS.length; while (!rides(CARS[carI].id)); if (S.cars.includes(CARS[carI].id)) { (S.mode === 'story' ? S.story : S).car = CARS[carI].id; save(); } Snd.play('ui'); refresh(); }
function audioSettings() { S.mute = S.musicMute && S.fxMute; Snd.muteMusic(S.musicMute, S.musicVol); Snd.muteEffects(S.fxMute, S.fxVol); save(); refresh(); }
function audioJauges() {
  for (const e of document.querySelectorAll('.volumeRange')) {
    const k = e.dataset.volume, n = S[k + 'Mute'] ? 0 : Math.round(S[k + 'Vol'] * 10);
    e.value = n; e.setAttribute('aria-valuetext', n * 10 + ' %');
    const cadre = e.parentElement; cadre.querySelector('output').textContent = n * 10 + ' %';
    Array.from(cadre.querySelectorAll('.volumeSegments i')).forEach((q, i) => q.classList.toggle('on', i < n));
  }
}
function toggleSound() { S.musicMute = S.fxMute = !S.mute; audioSettings(); } // M et le bouton du titre restent le raccourci global
function toggleMusic() { S.musicMute = !S.musicMute; audioSettings(); }
function toggleEffects() { S.fxMute = !S.fxMute; audioSettings(); }
const on = (id, f) => $(id).addEventListener('click', f);
// Un seul écran de réglages, accessible depuis le garage et la pause sans changer de mode.
let optionsOrigin = null;
function ouvrirOptions(e) {
  if (!['menu','pause'].includes(mode) || $('optionsPanel').open) return;
  optionsOrigin = e.currentTarget; keys.clear(); doubleTap.reset();
  $('optionsGarage').hidden = mode !== 'menu'; $('optionsPause').hidden = mode !== 'pause';
  refresh(); $('optionsPanel').showModal(); $('optionsPanel').scrollTop = 0;
  $('optionsClose').focus({ preventScroll: true }); Snd.play('ui');
}
function fermerOptions() { if (!$('optionsPanel').open) return false; $('optionsPanel').close(); return true; }
for (const id of ['optionsBtn','optionsBtn2']) on(id, ouvrirOptions);
on('optionsClose', fermerOptions);
$('optionsPanel').addEventListener('close', () => { keys.clear(); doubleTap.reset(); if (optionsOrigin?.isConnected && optionsOrigin.getClientRects().length && ['menu','pause'].includes(mode)) optionsOrigin.focus({ preventScroll: true }); optionsOrigin = null; });
// Un panneau distinct du HUD : la touche pressée ne doit jamais agir sur la course.
let choixTouche = null;
const titreTouche = a => tr(Clavier.titres[a]);
function clavierLabels() {
  for (const [id, a] of [['boost','turbo'], ['dog','dogaan'], ['rew','rembobiner'], ['slo','ralenti'], ['whl','wheelie']]) {
    const b = $(id); b.querySelector('kbd').textContent = device==='pad' ? padNames[a] : nomTouche(a);
    b.setAttribute('aria-keyshortcuts', S.clavier[a].code.replace(/^(Key|Digit)/, ''));
  }
  const d = $('keySummary'); d.replaceChildren();
  for (const [label, action] of [[nomTouche('gauche') + ' / ' + nomTouche('droite'), 'Diriger'], [nomTouche('turbo'), 'Turbo'], [nomTouche('rembobiner'), 'Rembobiner'], [nomTouche('dogaan'), 'DOGAAN'], [nomTouche('ralenti'), 'Ralenti'], ...(moto() ? [[nomTouche('wheelie'), 'Wheelie']] : []), [nomTouche('pause'), 'Pause']]) {
    const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = label; dd.textContent = tr(action); d.append(dt, dd);
  }
  if ($('keySettings').open) for (const b of $('keyRows').querySelectorAll('button[data-action]')) { b.textContent = nomTouche(b.dataset.action); b.setAttribute('aria-label', titreTouche(b.dataset.action) + ' : ' + b.textContent); }
}
function choisirTouche(a) {
  choixTouche = a;
  for (const b of $('keyRows').querySelectorAll('button[data-action]')) b.setAttribute('aria-pressed', b.dataset.action === a);
  $('keyStatus').textContent = a ? tr('Appuie sur une touche pour {action}', { action: titreTouche(a) }) : '';
}
function ouvrirClavier() {
  keys.clear(); doubleTap.reset(); choixTouche = null; $('keyStatus').textContent = '';
  $('keyRows').replaceChildren();
  for (const a of Clavier.actions) {
    const line = document.createElement('div'), t = document.createElement('span'), b = document.createElement('button');
    t.textContent = titreTouche(a); b.type = 'button'; b.dataset.action = a; b.textContent = nomTouche(a); b.setAttribute('aria-label', titreTouche(a) + ' : ' + nomTouche(a)); b.setAttribute('aria-pressed', false);
    b.addEventListener('click', () => choisirTouche(a)); line.append(t, b); $('keyRows').append(line);
  }
  $('keySettings').showModal(); $('keyClose').focus();
}
for (const id of ['keyBtn', 'keyBtn2']) on(id, ouvrirClavier);
on('keyClose', () => $('keySettings').close());
on('keyReset', () => { S.clavier = Clavier.defauts(); save(); choisirTouche(null); clavierLabels(); });
$('keySettings').addEventListener('close', () => { choixTouche = null; keys.clear(); });
$('keySettings').addEventListener('keydown', e => {
  if (e.code === 'Tab') { choisirTouche(null); return; }
  if (!choixTouche) return;
  e.preventDefault(); e.stopPropagation();
  if (e.repeat) return;
  if (e.code === 'Escape') return choisirTouche(null);
  const a = choixTouche, r = e.altKey || e.ctrlKey || e.metaKey || e.isComposing ? { erreur: 'Touche réservée ou non prise en charge' } : Clavier.attribue(S.clavier, a, e.code, e.key);
  if (r.erreur || r.conflit) { $('keyStatus').textContent = r.erreur ? tr(r.erreur) : tr('Déjà utilisée : {action}', { action: titreTouche(r.conflit) }); return; }
  S.clavier = r.map; save(); choisirTouche(null); clavierLabels();
  const b = $('keyRows').querySelector('[data-action="' + a + '"]'); b.focus();
});

on('play', () => { Snd.init(); const c = CARS[carI]; if (S.cars.includes(c.id)) return Tuto.play(S.mode === 'story' ? 'story' : false); if (S.bank < c.price) return Snd.play('no'); S.bank -= c.price; S.cars.push(c.id); S.car = c.id; save(); Snd.play('buy'); refresh(); });
for (const m of ['story', 'arcade']) on(m, () => setGame(m));
for (const i of ['ups', 'ovUps', 'arcadeUps']) on(i, e => { const k = e.target.closest('[data-up]')?.dataset.up; if (k) buyUp(k, i === 'arcadeUps'); });
on('arcadeUpBtn', ouvrirArcadeUps); on('arcadeUpClose', () => $('arcadeUpPanel').close());
on('defisBtn', ouvrirDefis); on('defisClose',()=>$('defisPanel').close()); on('defisList',ev=>{const id=ev.target.closest('[data-defi]')?.dataset.defi;if(id && Defis.disponible(S,Defis.get(id))){$('defisPanel').close();start('defi:'+id);}});
on('succesBtn', ouvrirSucces); on('succesClose', () => $('succesPanel').close());
on('pagesBtn', () => Story.open()); on('pagesOk', () => Story.pagesOk()); on('goOn', () => Story.goOn()); on('finMenu', () => { Story.home = true; over(); Story.home = false; menu(); }); // rentrer après la fin n'est pas une défaite
on('prev', () => pick(-1)); on('nextc', () => pick(1)); on('again', again); on('daily', () => Tuto.play(true)); on('rush', () => Tuto.play('rush')); on('toMenu', menu); on('pauseBtn', () => mode === 'run' && pause()); on('resume', resume); on('quit', () => over(!!G.defi));
for (const i of ['duoBtn', 'duoBtn2']) on(i, () => { if (moto()) S.duoCam = S.duoCam === 'proche' ? 'profil' : 'proche'; else S.cine = !S.cine; save(); refresh(); Snd.play('ui'); });
for (const i of ['swipeBtn', 'swipeBtn2']) on(i, () => { S.swipe = S.swipe === 'wheelie' ? 'rembobinage' : 'wheelie'; save(); refresh(); Snd.play('ui'); });
for (const i of ['forkLabelsBtn','forkLabelsBtn2']) on(i,()=>{ S.forkLabels = S.forkLabels === false; save(); refresh(); Snd.play('ui'); });
for(const i of ['fastTurboBtn','fastTurboBtn2'])on(i,()=>{S.turboDirect=!S.turboDirect;annuleTurboGeste();boostAppui=null;save();refresh();});
for (const i of ['cmdBtn', 'cmdBtn2']) on(i, () => { S.cmd = CMDS[(CMDS.indexOf(S.cmd) + 1) % CMDS.length]; save(); refresh(); if (mode === 'pause') hud(); Snd.play('ui'); });
// Plein écran du navigateur ; absent là où il est impossible (iPhone, application, page intégrée)
function fullLabel() { for (const i of ['fullBtn', 'fullBtn2']) { $(i).hidden = !document.fullscreenEnabled; $(i).textContent = tr(document.fullscreenElement ? 'Quitter le plein écran' : 'Plein écran'); } }
document.addEventListener('fullscreenchange', fullLabel);
for (const i of ['fullBtn', 'fullBtn2']) on(i, () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => { }); Snd.play('ui'); });
for (const i of ['gfxBtn', 'gfxBtn2']) on(i, () => { S.gfx = LEVELS[(LEVELS.indexOf(S.gfx) + 1) % LEVELS.length]; save(); setQuality(); refresh(); Snd.play('ui'); });
for (const e of document.querySelectorAll('.volumeRange')) e.addEventListener('input', () => {
  const k = e.dataset.volume, n = Number(e.value); if (n > 0) S[k + 'Vol'] = n / 10;
  S[k + 'Mute'] = n === 0; audioSettings();
});
for (const i of ['musicBtn', 'musicBtn2']) on(i, toggleMusic); for (const i of ['sndBtn', 'sndBtn2']) on(i, toggleEffects); for (const i of ['discoveryHudBtn','discoveryHudBtn2']) on(i, () => { const modes=['auto','full','hidden']; S.discoveryHud=modes[(modes.indexOf(S.discoveryHud || 'auto')+1)%3]; save(); Tuto.hud(); refresh(); Snd.play('ui'); }); for (const i of ['hudBtn', 'hudBtn2']) on(i, () => { S.btn = !S.btn; save(); refresh(); Snd.play('ui'); });

for (const button of document.querySelectorAll('[data-lang]')) button.addEventListener('click', () => {
  if (button.dataset.lang === document.documentElement.lang) return;
  Language.set(button.dataset.lang);
  refresh();
  translateBanners();
  if (mode === 'pause') {
    // Réafficher sans relancer la course, les animations ni les voix.
    if (!G.story) $('tag').textContent = tr('Moto ×2');
    const tier = TIERS.filter(([n]) => n <= G.J?.n).pop();
    $('jam').lastChild.textContent = tier ? shout(tier[1]) : tr('voitures pulvérisées');
    Story.translate();
    hud();
    for (const id of ['big', 'word']) $(id).classList.remove('go');
    $('pops').replaceChildren();
  }
});

// Bonus quotidien : la série grimpe jusqu'à 7 jours
function daily() { const d = new Date(), k = x => `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`; if (S.day === k(d)) return; const y = new Date(d); y.setDate(d.getDate() - 1); const first = !S.day; S.streak = S.day === k(y) ? S.streak + 1 : 1; S.day = k(d); if (!first) { const b = 40 * Math.min(S.streak, 7); S.bank += b; refresh(); $('record').textContent = tr('Bonus du jour {day} : +{n} éclats', { day: S.streak, n: b }); } save(); }

// ---------------------------------------------------------------- Boucle
let lastT = 0, slow = 0, avg = 16;
// Qualité graphique (#57) : Auto part de la pleine résolution et baisse si le téléphone peine, Élevée n'y touche jamais, Économie part de 1,2 pixel par point avec moins de feu et de débris
const LEVELS = ['Auto', 'Élevée', 'Économie', '80 % fixe'];
function fit() { resizeGfx(); if (mode === 'pause' || mode === 'tuto') render(); } // changer de taille vide l'image, et la pause ne redessine pas
function setQuality() { GFX.q = S.gfx === '80 % fixe' ? .8 : S.gfx === 'Économie' ? Math.min(1, 1.2 / Math.min(devicePixelRatio || 1, 2)) : 1; slow = 0; avg = 16; fit(); }
function adaptQuality(raw) {
  // Résolution adaptative : la fluidité passe avant les pixels
  if (mode === 'run' && S.gfx !== 'Élevée' && S.gfx !== '80 % fixe') { avg = lerp(avg, raw * 1000, .04); slow = avg > 21.5 ? slow + raw : 0; if (slow > 1.2 && GFX.q > .45) { GFX.q = Math.max(.45, GFX.q * .8); slow = 0; avg = 16; resizeGfx(); } }
}
function frame(now) {
  requestAnimationFrame(frame); const raw = Math.min(.1, (now - lastT) / 1000 || .016); lastT = now; pollPad(); if (Benchmark.ouvert() || mode === 'pause' || mode === 'tuto' || mode === 'load' || !$('trailer').hidden) return; // ne pas dessiner le garage sous la vidéo ou le benchmark
  adaptQuality(raw);
  tick(raw, now);
}
// Pré-écoute de freinage si la collision paraît imminente. Ce calcul ne modifie aucune décision de physique.
function dangerSonore(g = G) {
  if (mode !== 'run' || g.dead || Rew.on || g.wr || g.fly || g.hang || g.sp || g.sc || g.y > .3 || g.inv > 0 || g.safe > 0 || g.dg > 0 || g.pw.hyper > 0 || g.pw.shield || moto()) return null;
  let meilleur = null;
  for (const c of g.cars) {
    if (c.done || c.fly || c.jam && (g.rush || g.J?.wall) || RAM.keep[c.k] && (ramReady() || g.boostT > 0 && c.k === 'bike')) continue;
    const rel = g.v - c.v, distance = c.s - g.s - c.len / 2 - 2.05;
    if (rel <= 0 || distance <= 0) continue;
    const ttc = distance / rel;
    if (ttc > .40 || ttc < .06 || meilleur && ttc >= meilleur.ttc) continue;
    const x = clamp(g.x + g.vx * ttc, -8.45, 8.45);
    if (Math.abs(c.x - x) < (c.w / 2 + halfW()) * .88) meilleur = { c, ttc };
  }
  return meilleur;
}
function tick(raw, now = performance.now()) {
  { const f = G.duo ? G.duo.f : G.wr ? wrF() : 1; duoF += (f - duoF) * (1 - Math.exp(-raw * (G.duo ? 22 : G.wr ? 12 : 7))); }
  const cam = sloT > 0 ? 1 - .8 * Math.pow(sloT / sloD, .6) : 1; sloT = Math.max(0, sloT - (now < stopUntil ? 0 : raw));
  const baseDt = raw * (now < stopUntil ? .04 : Math.min(cam, duoF, Rew.flow(raw))); // arrêt sur image, puis ralenti qui se relâche
  const impulseBloquee=bloqueImpulsionIII();
  if(impulseBloquee) annuleImpulsionIII();
  const impulsion=ImpulsionIII.avance(turboIII,raw,impulseBloquee), dt=baseDt*impulsion;
  // La route ralentit un instant, mais chrono et réserve turbo dépensent le budget normal.
  // Les points restent liés à la vraie distance, jamais à la durée supplémentaire de mise en scène.
  if(mode==='run' && G.defi){defiChrono=Math.max(0,defiChrono-raw);G.t=defiChrono;if (!defiChrono && !Rew.on) over();}
  if (mode === 'count') countdown(raw);
  if (Rew.on) { Rew.play(raw); if(G.defi && !Rew.on && !G.dead)defiRewindBest=Math.max(defiRewindBest,Rew.back||0); } else if (mode !== 'over' && !G.dead) { let r = dt; while (r > .0001) { const h = Math.min(r, 1 / 60); step(h,h/impulsion); r -= h; if (mode === 'over' || G.dead) break; } } else { if (mode === 'run' && (Rew.wait -= raw) <= 0) over(); const d = mode === 'run' ? dt : raw; G.v *= Math.exp(-d * 2); G.s = Math.min(G.s + G.v * d, G.cpS[G.cp] - 4); if (G.dead) { G.fall += (-G.dead * 1.45 - G.fall) * (1 - Math.exp(-d * 8)); G.wa *= Math.exp(-d * 6); traffic(d, 0); if (G.crush) wreckStep(d); } U.uS.value = G.s; buildPath(); stepFx(d); if (mode === 'run') Rew.recWreck(d); }
  if (bloqueImpulsionIII()) annuleImpulsionIII();
  if (mode === 'run') { Snd.lvl = G.boost || G.pw.hyper > 0 ? 1.6 : G.mult >= 3 ? 1.2 : 1; Snd.lead = G.pw.hyper > 0 ? 2 : G.mult >= 4 ? 1 : 0; }
  Snd.power(mode === 'run' && G.dg > 0 && !Rew.on, G.dog > 0);
  if (Snd.sons?.['avant-choc']) Snd.avantChoc(dangerSonore());
  if (mode === 'run' || mode === 'count') { if(G.defi) G.t=defiChrono; hud(); Snd.drive(G.v, G.boost || G.pw.hyper > 0, !G.dead && !Rew.on && G.sc?.st !== 'hit', G.skid || 0, G.y > .5); }
  draw(raw); if (mode === 'run' && !G.dead && !Rew.on && !G.sc) RechargeFX.affiche(now, origineRecharge, {reduit:S.calm, leger:HEAVY()}); else { RechargeFX.efface(); OndeTurbo.efface(); } if (S.calm) OndeTurbo.efface(); if(!G.defi) Tuto.check();
}
addEventListener('resize', () => GFX.r && fit());
(async () => {
  document.fonts.load('40px "Reggae One"', ONO).catch(() => { });
  try { await Promise.race([document.fonts.load('italic 900 100px "Exo 2"'), new Promise(r => setTimeout(r, 1500))]); } catch { }
  try { initGfx(gl); } catch (e) { if(Benchmark.enfant)Benchmark.message('erreur',null); console.error(e); window.DogaanTitle?.cancel(); window.DogaanTrailer?.cancel(); $('fail').hidden = false; return; }
  gl.addEventListener('webglcontextlost', e => { e.preventDefault(); if (Benchmark.enfant) { Benchmark.message('erreur',null); return; } if (mode === 'run') pause(); }); gl.addEventListener('webglcontextrestored', () => { GFX.w = 0; resizeGfx(); });
  if (Benchmark.enfant) { Benchmark.demarrerEnfant(); return; }
  Benchmark.monter(); Snd.muteMusic(S.musicMute, S.musicVol); Snd.muteEffects(S.fxMute, S.fxVol); GFX.calm = S.calm; setQuality(); menu(); daily(); window.DogaanTitle?.ready({music:()=>{Snd.init();Snd.track(0);},muted:()=>S.mute,toggle:()=>toggleSound()}); requestAnimationFrame(frame);
})();
