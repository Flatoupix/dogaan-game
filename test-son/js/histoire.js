// L'histoire du mode Story (#5) : répliques d'Akari, vignettes des défaites, planches du garage, indices du décor, scène du frein.
// Scénario : https://claude.ai/artifact/2dby4ybFSEmgstHMS6LeX8. Rien ici ne doit nommer l'accident, le coma ou la mort d'Akari.
'use strict';
const LINES = [
  'Tu es en retard. Comme toujours.', 'Regarde la route, pas l’heure.', 'Ne va pas si vite. Rien ne presse.', 'Tu as quelque chose dans ta poche. Non, ne me dis pas.', 'J’aime bien cette route. On la prend tout le temps.',
  'On est déjà passés ici, non ?', 'Pourquoi tu cours ? Je suis déjà là.', 'À qui tu dis que tu arrives ?', 'Il est encore 20 h 07. Tu as remarqué ?', 'Tu parles dans ton sommeil. Là, par exemple.',
  'Tu entends ce bip ? Il ralentit quand tu te calmes.', 'Quelqu’un te tient la main. Ce n’est pas moi.', 'Ta mère a encore changé les fleurs.', 'Il neige, dehors. Tu as raté l’automne.', 'Tu pourras ouvrir les yeux. Mais je ne serai plus là.',
  'Je t’ai vu arriver, tu sais. J’ai reconnu tes phares.', 'J’ai fait un pas pour te faire signe.', 'Tu regardais l’heure.', 'Cette fois, regarde-moi.'];
const BACK = [ // de retour sur un checkpoint déjà passé, par acte
  ['Tu conduis mieux quand tu ne dis rien.', 'Si tu es en retard, je t’attendrai. J’ai l’habitude.', 'Attention au camion. Enfin, je dis ça.', 'Mets de la musique. Non, pas celle-là.'],
  ['Tu vas plus vite que la dernière fois.', 'Ce camion, tu l’as doublé hier. Si c’était hier.', 'Tu me demandes toujours si j’ai froid. Je n’ai plus froid.', 'Tu as vu quelqu’un, dans les autres voitures ?', 'Et si tu arrivais plus vite, ça changerait quoi ?'],
  ['Ça sent le désinfectant.', 'La dame en blanc dit que tu as bougé un doigt.', 'Ils ont baissé la lumière. C’est la nuit, là-bas.', 'Tu as maigri.', 'Tu crois que tu peux tout changer.'],
  ['J’avais mis l’écharpe pour que tu me voies de loin.', 'Je ne t’en veux pas. Ralentis.', 'Tu n’as jamais eu besoin d’aller plus vite.', 'Tu ne serais pas arrivé plus tôt. Tu serais arrivé.', 'Il y a des choses qu’on ne rattrape pas. Même à cette vitesse.']];
const DEPART = [ // au départ, une seule fois chacune : [réplique, condition]
  ['Plus vite. Toujours plus vite.', () => S.story.up.v > 0], ['Tu reviens de plus en plus loin en arrière.', () => S.story.up.d > 0],
  ['Encore ? D’accord. On y va.', () => true], ['Tu recommences. Tu crois que cette fois sera différente ?', a => a > 0], ['Tu crois qu’en allant plus vite, tout va changer.', a => a > 1], ['Tu refuses que ce soit fini. Moi, j’ai accepté.', a => a > 2]];
const AFTER = ['Prends ton temps.', 'Tu regardes la route. C’est bien.', 'J’ai froid. Monte le chauffage.', 'On y retourne, l’été prochain ?'];
const TOKI = [ // Toki se réveille malgré lui, à chaque défaite, par acte : il refuse et veut y retourner
  ['Non. Pas comme ça.', 'Je ferme les yeux et j’y retourne.', 'Ça ne peut pas finir là.', 'Laissez-moi recommencer.', 'Je connais cette route. Je peux y arriver.', 'Une dernière fois. Après, j’arrête.'],
  ['J’ai dit une dernière fois. J’ai menti.', 'Si j’étais parti plus tôt…', 'Je refais tout dans ma tête. Tout le temps.', 'Je ne dors pas. Je recommence.', 'Il y a forcément un moyen. Il faut qu’il y en ait un.', 'Chaque fois, j’oublie un peu plus sa voix.'],
  ['Éteignez cette lumière.', 'Ne me réveillez pas.', 'Ici, il n’y a que le plafond.', 'On me parle. Je ne réponds pas.', 'Combien de nuits, déjà ? Pour moi, c’est la même.', 'Tout le monde me dit de me reposer. Je n’ai pas le temps.'],
  ['Je l’ai vue. J’étais à ça.', 'Rendez-moi cette minute.', 'Tant que je recommence, elle est encore là.', 'Je préfère cette nuit à tous les matins.', 'C’est ma faute. Alors c’est à moi de la refaire.', 'Et si je n’y arrive jamais ? Non. Encore.']];
const WAKE = 'js/assets/histoire/reveil.webp'; // les paupières de la case 8, sans texte : floues au premier acte, nettes au dernier
const CASES = [0, 1, 2, 4, 6, 7, 8, 9, 11, 12, 13, 14, 16, 17, 18, 19]; // meilleur checkpoint à partir duquel chaque case peut tomber
const REDRAWN = [2, 9, 10, 11, 13, 14]; // cases redessinées par la vraie fin
const CUT = .5; // part du freinage montrée sur la roue
const VIG = { blink: 1000, guard: 400 }; // ms : réveil avant une vignette, délai avant de pouvoir passer une image

const Story = {
  h: () => S.story.h,
  act: (cp = Math.max(S.story.cp, G.cp)) => S.story.h.end ? 0 : cp > 15 ? 3 : cp > 10 ? 2 : cp > 5 ? 1 : 0,
  src: (n, end = S.story.h.end) => `js/assets/histoire/${end && REDRAWN.includes(n) ? 'fin' : 'case'}-${String(n).padStart(2, '0')}.webp`,
  stop: n => `js/assets/histoire/arret-${n}.webp`,
  load(src) { const i = new Image(); i.src = src; return i; },

  // ---- Répliques : une case de manga, toujours au même endroit ; Story.log garde celles de la course pour le journal
  log: [],
  face(toki) { return `js/assets/histoire/voix-${toki ? 'toki' : 'akari-' + (S.story.h.end ? 3 : Math.min(2, this.act()))}.webp`; },
  fill(e, { t, toki, face }) { const i = document.createElement('i'), p = document.createElement('p'); i.style.backgroundImage = `url(${face})`; p.textContent = tr(t); e.classList.toggle('toki', !!toki); e.replaceChildren(i, p); return e; },
  say(t, toki = false, dur = Math.max(6, 3 + t.length * .09)) {
    const e = $('voix'), q = { t, toki, face: this.face(toki) }; this.log.push(q); Snd.voice(t); e.classList.remove('go'); e.style.setProperty('--d', dur + 's'); this.caption(q); e.classList.add('go');
  },
  translate() {
    if ($('voix').classList.contains('go') && this.log.length) this.caption(this.log.at(-1));
    if (!$('vig').hidden) {
      const img = $('vigImg');
      letterPanel(img, img.hidden ? '' : img.src);
      if (this.v) {
        $('vigTxt').textContent = tr(this.v.text);
        img.alt = tr(this.v.alt);
      } else if ($('vigTxt').textContent) $('vigTxt').textContent = tr('Non. Pas elle.');
    }
  },
  caption(q) {
    const e = $('voix'), p = this.fill(e, q).lastChild;
    for (let f = parseFloat(getComputedStyle(p).fontSize); f > 11 && p.scrollHeight > e.clientHeight; f -= .5) p.style.fontSize = f - .5 + 'px'; // une réplique longue se resserre au lieu de déborder
  },
  openLog() { this.from = document.activeElement; $('logs').replaceChildren(...this.log.map(q => { const d = document.createElement('div'); d.className = 'case'; return this.fill(d, q); })); $('log').hidden = false; $('log').scrollTop = 1e6; $('logOk').focus({ preventScroll: true }); },
  closeLog() { $('log').hidden = true; this.from?.focus({ preventScroll: true }); },
  hushVoice() { Snd.voice(); $('voix').classList.remove('go'); this.next = null; },
  draw1(list, used) { if (used.length >= list.length) used.length = 0; const left = list.map((_, i) => i).filter(i => !used.includes(i)), i = left[Math.floor(Math.random() * left.length)]; used.push(i); return list[i]; }, // aucune ne revient avant que toutes soient passées
  start() { // au départ d'une course
    const h = this.h(), a = this.act(); this.hushVoice(); this.log = []; this.said = 0; for (const k of [0, 1]) this.load(this.face(k)); this.v = null; clearTimeout(this.vt); $('vig').hidden = $('pages').hidden = $('fin').hidden = true; this.load(WAKE); if (CASES[h.v] <= S.story.cp + 3) this.load(this.src(h.v + 1));
    if (G.cp || h.end || !S.story.runs) return; const i = DEPART.findIndex(([, ok], k) => !h.d.includes(k) && ok(a)); if (i >= 0) { h.d.push(i); this.next = { t: 3, l: DEPART[i][0] }; }
  },
  pass(cp) { // au passage d'un checkpoint, une fois son annonce effacée
    const h = this.h(); let l = '';
    if (!h.end && cp > h.l && LINES[cp - 1]) { h.l = cp; l = LINES[cp - 1]; }
    else if (this.said < 2 && Math.random() < .5) { this.said++; const a = this.act(); if (h.end) l = this.draw1(AFTER, h.a); else { if (h.ra !== a) { h.ra = a; h.r = []; } l = this.draw1(BACK[a], h.r); } }
    if (l) this.next = { t: 1.9, l };
  },
  tick(dt) { const n = this.next; if (n && (n.t -= dt) <= 0) { this.next = null; this.say(n.l, n.toki); } },
  rewound() { const h = this.h(); if (h.end || h.w > 1) return; this.next = { t: .5, ...[{ l: 'Attends… Qu’est-ce qui vient de se passer, là ?', toki: true }, { l: 'Tu vois. Tu sais le faire.' }][h.w++] }; save(); }, // les deux premiers rembobinages

  // Les Astéroïdes s'ouvrent à l'acte 2, quand la route cesse d'être vraisemblable
  space() { return this.h().end || this.act() > 0; },
  enterSpace() { const h = this.h(); if (!h.sp && !h.end) this.next = { t: 1.9, l: 'Tout ça pour ne pas t’arrêter.' }; h.sp = 1; },

  // ---- Vignettes : plein écran, une seule à la fois. ms = 0 : reste jusqu'au toucher ; end : fin de course, avec Rejouer
  show({ src = '', text = '', ms = 0, alt = '', cls = '', end = false }, done) {
    const e = $('vig'), t0 = performance.now(); clearTimeout(this.vt); this.held = false; this.v = { ms, t0, done, end, text, alt }; $('vigEnd').hidden = !end; letterPanel($('vigImg'), src); $('vigImg').hidden = !src; if (src) { $('vigImg').src = src; $('vigImg').alt = tr(alt); } $('cri').hidden = true; $('vigTxt').textContent = tr(text); Snd.voice(text || alt); e.className = cls + (end ? ' end' : ''); e.hidden = false; if (end) $('vigAgain').focus({ preventScroll: true }); if (ms) this.vt = setTimeout(() => { if (!this.held) this.close(); }, ms);
  },
  close() { const v = this.v; if (!v) return; clearTimeout(this.vt); this.v = null; $('vig').hidden = true; Snd.voice(); v.done?.(); },
  down() { if (this.v) { this.held = true; this.at = performance.now(); } },
  replay() { if (this.v?.end && performance.now() - this.v.t0 > VIG.guard) again(); },
  up() { const v = this.v, now = performance.now(); if (!v || !this.held) return; this.held = false; if (this.at - v.t0 > VIG.guard || v.ms && now - v.t0 > v.ms) this.close(); },
  lost() { // après chaque défaite, Toki se réveille ; le record vient d'être mis à jour
    if (this.home) return; const h = this.h(), focus = () => { if (mode === 'over') $('again').focus({ preventScroll: true }); };
    if (h.end) { if (h.n++ % 3 === 0) this.show({ text: 'On rentre ?', end: true }, focus); return; }
    const n = h.v + 1, g = G, a = this.act(), due = h.v < CASES.length && S.story.cp >= CASES[h.v], src = due && this.src(n), ok = due && Promise.race([this.load(src).decode().then(() => true), new Promise(r => setTimeout(r, 1500))]).catch(() => false);
    if (h.ta !== a) { h.ta = a; h.t = []; } Snd.play('beep'); $('vig').style.setProperty('--b', [22, 11, 4, 0][a] + 'px');
    const cry = due ? '' : this.draw1(TOKI[a], h.t); if (cry) this.log.push({ t: cry, toki: true, face: this.face(true) });
    this.show({ src: WAKE, cls: 'wake', text: cry, ms: due ? VIG.blink : 0, end: !due }, async () => { // une vignette nouvelle suit le réveil ; pas encore chargée, elle attendra la prochaine défaite
      if (!due || !await ok || mode !== 'over' || g !== G || h.v !== n - 1) return focus(); h.v = n; h.nw.push(n); save(); this.show({ src, end: true, cls: 'new', alt: tr('Vignette {n}', { n }) }, focus);
    });
  },
  clock() { const h = this.h(), m = h.end ? 8 + h.n : 7; return this.time((20 + Math.floor(m / 60)) % 24, m % 60); },
  time(h, m) { return h + (Language.english ? ':' : ' h ') + String(m).padStart(2, '0'); },

  // ---- Planches du garage : quatre pages de quatre cases, vides tant qu'elles manquent
  mark() { const n = this.h().nw.length > 0, b = $('pagesBtn'); b.classList.toggle('new', n); if (n) b.setAttribute('aria-label', tr('Planches') + ', ' + tr('Nouvelle planche')); else b.removeAttribute('aria-label'); },
  seen(n) { const h = this.h(); if (!h.nw.includes(n)) return; h.nw = h.nw.filter(x => x !== n); save(); this.mark(); },
  pages(end = S.story.h.end) {
    const h = this.h(); $('pagesN').textContent = tr('Planches : {n} / {t}', { n: h.end ? CASES.length : h.v, t: CASES.length }); $('plates').innerHTML = [0, 4, 8, 12].map(k => `<div>${[1, 2, 3, 4].map(i => { const n = k + i, on = n <= h.v || S.story.h.end; const nw = h.nw.includes(n); return on ? `<button data-n="${n}"${nw ? ' class="new"' : ''} aria-label="${tr('Vignette {n}', { n })}${nw ? ', ' + tr('Nouvelle planche') : ''}">${nw ? `<b>${tr('Nouveau')}</b>` : ''}<img src="${this.src(n, end)}" alt="" loading="lazy" draggable="false"></button>` : '<i></i>'; }).join('')}</div>`).join('');
    for (const img of $('plates').querySelectorAll('img')) letterPanel(img, img.src);
  },
  open() { this.pages(); $('pages').hidden = false; $('menu').inert = true; $('pages').scrollTop = 0; $('pagesOk').textContent = tr('Retour'); $('pagesOk').hidden = false; $('pagesOk').focus({ preventScroll: true }); },
  pagesOk() { Snd.play('ui'); $('pages').hidden = true; $('menu').inert = false; if (G.sc) this.away(); else $('pagesBtn').focus({ preventScroll: true }); },
  async rewrite() { // la fin : les cases manquantes se remplissent, puis six cases se redessinent sous les yeux du joueur
    const wait = ms => new Promise(r => setTimeout(r, ms)), h = this.h(), had = h.v, sc = G.sc, q = S.calm ? .5 : 1; h.v = CASES.length; save(); this.pages(0); setMode('fin'); $('pages').hidden = false; $('pagesOk').hidden = true; $('pages').scrollTop = 0;
    const B = [...$('plates').querySelectorAll('button')]; for (const b of B) { b.disabled = true; if (+b.dataset.n > had) b.classList.add('off'); } await wait(700 * q);
    const see = b => b.scrollIntoView({ block: 'center', behavior: S.calm ? 'auto' : 'smooth' });
    for (const b of B.slice(had)) { if (G.sc !== sc) return; see(b); b.classList.remove('off'); await wait(170 * q); }
    for (const n of REDRAWN) { if (G.sc !== sc) return; const b = B[n - 1], i = this.load(this.src(n, 1)); i.alt = ''; i.className = 'redo'; see(b); await Promise.all([i.decode().catch(() => { }), wait(650 * q)]); b.append(i); Snd.play('whoosh'); await wait(1150 * q); }
    if (G.sc !== sc) return; for (const b of B) b.disabled = false; $('pagesOk').textContent = tr('Continuer'); $('pagesOk').hidden = false; $('pagesOk').focus({ preventScroll: true });
  },

  // ---- Indices du décor : chacun une fois par course au plus, hors des voies
  plan() { const n = shuffle([0, 1, 2, 3], Math.random); return ['sign', 'shelter', 'wreck'].map((k, i) => ({ k, n: n[i], s: 0, o: i })); },
  section(base) { const g = G; for (const c of g.clues || []) if (!c.s && c.n <= g.cp) { if (ZN().props === 'ring') continue; c.a = this.act(); c.s = Math.floor((base + 560 + c.o * 200) / 44) * 44 + 22; if (c.k === 'sign') this.sign(c.a); } },
  sign(a) { signPlate.material.uniforms.map.value = signTex(tr(a === 0 || a === 3 ? 'Mer' : 'Hôpital') + (a < 2 ? '|20 km' : '|0 km')); },
  shelter(x, z, lit, stop) { P.shelter.add(x, 0, z, 1, 1, 1, 0, 0, 0, [1, 1, 1]); if (lit) P.neon.add(x, 0, z, 1, 1, 1, 0, 0, 0, [1, 1, 1]); if (stop) P.dial.add(x - 1.7, 3.5, z + 1.1, 1, 1, 1, 0, 0, 0, [1, 1, 1]); },
  akari(x, z, arm, s = 1.12 * (1 + clamp(-z - 14, 0, 340) / 48)) { // agrandie de loin, sinon elle ne ferait que quelques pixels
    P.akari.add(x, 0, z, s, s, s, 0, 0, 0, [1, 1, 1]); P.arm.add(x - .19 * s, 1.36 * s, z, s, s, s, 0, 0, -.12 - 2.6 * arm, [1, 1, 1]); if (z < -60) { const k = Math.min(-z, 480) * .013; P.orb.add(x, 1.43 * s, z, k, k, k, 0, 0, 0, [1, .85, .35]); } }, // au loin, seule l'écharpe se voit : un point orange
  near: s => G.story && G.clues.some(c => c.s && Math.abs(c.s - s) < 70), // lampadaires et panneaux fléchés s'effacent près d'un indice
  draw() {
    const g = G, c = g.sc; signPlate.visible = false; if (!g.story || g.sw || g.sp) return;
    for (const q of g.clues) { const z = g.s - q.s; if (!q.s || z < -480 || z > 14 || c) continue;
      if (q.k === 'sign') { P.signpost.add(15.6, 0, z, 1, 1, 1, 0, 0, 0, [1, 1, 1]); signPlate.visible = true; signPlate.position.set(15.6, 6.5, z + .2); }
      if (q.k === 'shelter') { this.shelter(14.6, z, q.a !== 2, q.a === 1); if (q.a === 3 && z < -75) this.akari(12, z + 1, 0); }
      if (q.k === 'wreck' && q.a) { carPools[carI].add(-13.6, .06, z, 1, 1, 1, .05, Math.PI + .55, .13, [1, 1, 1]); if (q.a === 2) P.lamp.add(-12.9, .74, z + 2.5, 1.5, 1.5, 1, 0, 0, 0, [1, 1, 1]); if (q.a === 3) for (const [x, d, r] of [[-13.4, 1.3, 0], [-12.6, 1.6, 1.4], [-13, .7, 2.5]]) P.bouquet.add(x, .84, z + d, 1.7, 1.7, 1.7, 0, r, 0, [1, 1, 1]); }
    }
    if (!c) return; if (c.st === 'brake' ? c.t >= CUT * c.T : c.st === 'stop' && c.t < 1) P.beams.add(g.x, 0, 0, 1, 1, 1, 0, 0, 0, [1, 1, 1]); P.sea.add(0, -.2, -(240 - g.s % 24), 1, 1, 1, 0, 0, 0, [1, 1, 1]); if (!c.sA) return;
    const z = g.s - c.sA; if (z < 14) this.shelter(14.6, z - 6, true, false); if (c.st === 'away') P.pair.add(g.x, g.y + .03, 0, 1, 1, 1, 0, 0, 0, [1, 1, 1]); else if (c.st === 'stop' ? c.t >= 1 : !['hit', 'brake'].includes(c.st)) this.akari(c.ax, z + c.az, c.arm, c.st === 'stop' ? 1.12 : undefined); // pendant le freinage, on est à sa place
  },

  // ---- Découpage de l'arrêt, entre les images dessinées : la roue qui bloque, la voiture qui vient vers Akari, le silence de loin
  cam(por) {
    const g = G, c = g.sc; if (!c) return; const f = c.t / c.T, x = g.x, a = g.s - c.sA; let P_, L, F;
    if (c.st === 'brake' && f < CUT) { P_ = [x - lerp(3.6, 4.6, por), .5, -3.4 + f * 2]; L = [x, lerp(.62, 1.05, por), -.6]; F = lerp(46, 62, por); }
    else if (c.st === 'brake' || c.st === 'stop' && c.t < 1) { P_ = [c.ax - .5, 1.1, a - .4]; L = [x, lerp(.8, 1.5, por), 0]; F = clamp(360 / Math.PI * Math.atan(3 / -a), 13, lerp(42, 56, por)); } // les yeux d'Akari ; le cadre s'ouvre à mesure que la voiture approche
    else if (c.st === 'stop') { const k = (c.t - 3.2) / 2.6; if (por > .5) { P_ = [x - 9 + k * .8, 9.5 - k * .6, 9]; L = [x + 1.6, .6, -4.6]; F = 50; } else { P_ = [x - 17 + k * 1.4, 1.2, -3.4]; L = [x, 1.7, -3.4]; F = 40; } } // debout, à deux mètres du capot
    if (!P_) return; const q = c.st === 'brake' ? trauma * .05 * calm() : 0; camera.position.set(P_[0] + (Math.random() - .5) * q, P_[1] + (Math.random() - .5) * q, P_[2]); camera.lookAt(...L); camera.fov = F; U.uRoll.value = 0;
  },

  // ---- Le 20e checkpoint. V = vitesse d'approche (m/s), far = secondes de route avant Akari, step et brake = secondes restantes quand elle avance et quand le bouton apparaît
  K: { V: 82, far: 5.9, step: 4.5, brake: 4 },
  scene() {
    const g = G; g.cp++; g.st.cps++; g.sc = { st: 'void', t: 0, k: 0, n: 0, b: .6, ax: 10.6, az: 0, arm: 0, sA: 0, s0: g.s }; g.z = 0; g.risk = false; g.cars = []; g.items = []; g.coast = false; g.boostT = 0; g.boost = g.latch = g.held = false; g.pad = 0; g.side = 0; g.pool = g.combo = 0; g.mult = 1; g.comboT = 0; g.wh = 0; g.pw = { magnet: 0, hyper: 0, shield: false }; g.dg = 0; g.J = null; $('jam').classList.remove('on'); g.y = g.vy = 0; g.vx = 0; g.inv = 0;
    for (const i of ['fork', 'hint', 'combo']) $(i).classList.remove('on'); $('big').classList.remove('go'); $('word').classList.remove('go'); $('pops').replaceChildren(); this.hushVoice(); $('hud').classList.add('scene'); document.body.classList.add('scene'); Snd.hush(true); if (touch.id !== null) touch.id = null;
    for (const n of [16, ...REDRAWN]) { this.load(this.src(n, 0)); this.load(this.src(n, 1)); } this.load('js/assets/histoire/dogaan.svg'); for (const n of [1, 2, 3, 4]) this.load(this.stop(n));
  },
  to(st) { const c = G.sc; c.st = st; c.t = 0; },
  step(dt) {
    if (this.v) return; const g = G, c = g.sc, K = this.K, t0 = c.t; c.t += dt; const at = q => t0 < q && c.t >= q; let to = 0;
    c.k = Math.min(1, c.k + dt / 1.6); g.x += (LANES[3] - g.x) * (1 - Math.exp(-dt * 1.4)); g.tx = g.x; g.spin *= Math.exp(-dt * 4); g.steer *= Math.exp(-dt * 6); sway *= Math.exp(-dt * 6); g.skid = 0;
    if (c.st === 'void' || c.st === 'light') {
      g.v += (K.V - g.v) * (1 - Math.exp(-dt * 1.3)); g.s += g.v * dt;
      if (c.st === 'void' && c.t > 3) { c.sA = c.sA || g.s + g.v * K.far; this.to('light'); c.from = g.s; }
      else if (c.st === 'light') { to = (c.sA - 8 - g.s) / g.v; if (c.n > 1 && at(.4)) this.say('Ralentis.', false, 1.4); if (to < K.step) c.ax += (7.4 - c.ax) * (1 - Math.exp(-dt * 2.6)); if (to < K.step - .6) c.arm += (1 - c.arm) * (1 - Math.exp(-dt * 6)); $('frein').hidden = to > K.brake; if (to <= 0) { this.to('hit'); c.n++; $('frein').hidden = true; this.black(this.src(16, 0)); Snd.drive(0, false, false); buzz(0); } }
      if ((c.b -= dt) <= 0) { Snd.play('beep'); c.b = c.st === 'void' ? .95 : lerp(.42, .95, clamp(to / K.far, 0, 1)); }
    } else if (c.st === 'hit') { // l'écran passe au noir avant le choc : on n'entend et on ne voit rien
      if (at(.95)) this.black(); if (at(1.75)) { $('cri').hidden = false; buzz(60); } if (at(3)) Snd.play('flat'); if (at(4.4)) { this.black(); $('vigTxt').textContent = tr('Non. Pas elle.'); Snd.voice('Non. Pas elle.'); } if (at(7.7)) { c.sH = g.s; this.unblack(); Snd.play('rewind'); this.to('rew'); }
    } else if (c.st === 'rew') { const f = clamp(c.t / 1.2, 0, 1); g.s = lerp(c.sH, c.from, f * f * (3 - 2 * f)); g.v = K.V; c.arm *= Math.exp(-dt * 6); c.ax += (10.6 - c.ax) * (1 - Math.exp(-dt * 5)); trauma = Math.max(trauma, .25); if (f === 1) { c.ax = 10.6; c.arm = 0; c.b = .3; this.to('light'); } }
    else if (c.st === 'brake') { // la distance restante est toujours parcourue en entier : la voiture s'arrête juste devant elle
      if (at(.75)) this.unblack(); const f = Math.min(1, c.t / c.T); g.s = c.s1 + c.D * ((c.p + 1) * f - Math.pow(f, c.p + 1)) / c.p; g.v = c.v1 * (1 - Math.pow(f, c.p)); g.skid = f < 1 ? 1.6 : 0; trauma = Math.max(trauma, .42 * (1 - f * .6)); sqv -= 26 * dt; lag = -.5 * (1 - f); c.arm += (1 - c.arm) * (1 - Math.exp(-dt * 6)); c.ax += (7.4 - c.ax) * (1 - Math.exp(-dt * 2.6));
      if (f < 1 && Math.random() < dt * 40) for (const z of [1.5, -1.5]) { const q = Math.random() < .5 ? -1 : 1; fire(g.x + q * 2.6, .4, g.s + z - 1, g.v * .9, 1 + Math.random() * .7, .7, 1, q * 2.5, 1.4); } // hors de la bande où la fumée s'efface devant la voiture
      if ((c.b -= dt) <= 0 && f < 1) { Snd.play('beep'); c.b = .8 + f; } if (f === 1) { g.v = 0; sqv += 5; Snd.play('land'); const h = this.h(); h.end = 1; h.nw = CASES.map((_, i) => i + 1).filter(n => n > h.v || h.nw.includes(n) || REDRAWN.includes(n)); S.story.cp = Math.max(S.story.cp, GOAL); save(); this.to('stop'); }
    } else if (c.st === 'stop') { // elle est là ; silence, la montre de Toki repart ; puis ils se parlent
      g.v = 0; if (at(.7)) this.black(this.stop(2)); if (at(3.2)) this.unblack(); if (c.t > 3.2) c.arm *= Math.exp(-dt * 3); if (at(3.5) || at(4.3) || at(5.1)) Snd.play('watch'); if (at(3.5)) c.late = 1;
      if (c.t > 3.7) { c.ax += (g.x - 1.9 - c.ax) * (1 - Math.exp(-dt * 1.7)); if (c.t > 4.3) c.az += (4.5 - c.az) * (1 - Math.exp(-dt * 1.1)); }
      if (at(5.8)) this.show({ src: this.stop(3), alt: 'Tu es en retard.', cls: 'cut hold' }, () => this.show({ src: this.stop(4), alt: 'Je sais. J’ai pris mon temps.', cls: 'cut hold' }, () => { this.black(); this.to('plates'); })); // chacun attend un toucher
    } else if (c.st === 'plates') { if (at(.8)) { this.unblack(); this.rewrite(); } }
    else if (c.st === 'away') { g.v += (25.2 - g.v) * (1 - Math.exp(-dt * .7)); g.s += g.v * dt; $('finKmh').textContent = Math.round(displaySpeed(g.v)); if (at(3.2)) { $('fin').classList.add('on'); $('goOn').focus({ preventScroll: true }); } if (c.t > 2 && c.t < 2.5) g.v = Math.max(g.v, 12); }
    clock += dt; U.uS.value = g.s; stepFx(dt); buildPath();
  },
  brake() { const g = G, c = g.sc; if (!c || c.st !== 'light' || $('frein').hidden || mode !== 'run') return; $('frein').hidden = true; c.s1 = g.s; c.v1 = g.v; c.D = Math.max(4, c.sA - 5.2 - g.s); c.T = Math.max(2, 1.25 * c.D / g.v); const r = c.D / (c.v1 * c.T); c.p = r / (1 - r); this.hushVoice(); Snd.play('bump'); buzz([40, 20, 40, 20, 80]); this.to('brake'); this.black(this.stop(1)); },
  black(src = '', alt = '') { this.v = null; clearTimeout(this.vt); letterPanel($('vigImg'), src); $('vigImg').hidden = !src; if (src) { $('vigImg').src = src; $('vigImg').alt = tr(alt); } $('cri').hidden = true; $('vigTxt').textContent = ''; $('vigEnd').hidden = true; $('vig').className = 'cut'; $('vig').hidden = false; },
  unblack() { $('vig').hidden = true; $('cri').hidden = true; },
  away() { const c = G.sc; this.to('away'); G.v = 0; c.sA = G.s + 9; $('fin').classList.remove('on'); $('fin').hidden = false; $('finKmh').textContent = '0'; Snd.hush(false); },
  goOn() { // la course reprend après le 20e checkpoint, pour le score
    const g = G, L = g.s - g.sc.s0; for (let i = g.cp; i < g.cpS.length; i++) g.cpS[i] += L; this.leave(); g.t = KEEP + grantStory(g.cp) + 2; g.v = Math.max(g.v, 45); g.energy = 100; g.cleanS = g.s; g.hitN = 0; g.inv = 1.5; section(g.s); zc.init = false; keys.clear(); boosters.clear(); touch.id = null; setMode('run'); this.next = { t: 1.5, l: AFTER[0] };
  },
  leave() { // sortie de la scène, quelle qu'en soit la façon
    if (G?.sc) { G.sc = null; this.v = null; Snd.hush(false); this.unblack(); } for (const i of ['frein', 'fin', 'pages']) $(i).hidden = true; $('menu').inert = false; $('hud').classList.remove('scene'); document.body.classList.remove('scene'); this.hushVoice();
  },
};
const story20 = () => G.story && G.cp === GOAL - 1 && !S.story.h.end;

const el = id => document.getElementById(id); // $ n'existe qu'une fois game.js chargé
addEventListener('keydown', e => { if (el('log').hidden || ['Tab', 'Enter', 'Space'].includes(e.code)) return; e.stopImmediatePropagation(); if (e.code === 'Escape') Story.closeLog(); }, true); // le journal ouvert retient les raccourcis du jeu
for (const i of ['logBtn', 'logBtn2']) el(i).addEventListener('click', () => { Snd.play('ui'); Story.openLog(); }); el('logOk').addEventListener('click', () => Story.closeLog());
// Une vignette affichée retient le clavier : une touche la passe comme un toucher, la garder enfoncée la retient
addEventListener('keydown', e => { if (!Story.v || mode === 'pause') return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (Story.v.end && ['Enter', 'Space', 'KeyR'].includes(e.code)) Story.replay(); else Story.down(); }, true);
addEventListener('keyup', () => Story.up(), true);
el('vig').addEventListener('pointerdown', e => { if (e.target.closest('button')) return; e.preventDefault(); Story.down(); }); el('vigAgain').addEventListener('click', () => Story.replay()); el('vigNext').addEventListener('click', () => Story.close()); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => Story.up());
el('frein').addEventListener('pointerdown', e => { e.preventDefault(); Story.brake(); }); el('frein').addEventListener('click', () => Story.brake());
addEventListener('keydown', e => { if (!e.repeat && ['ArrowDown', 'KeyS', 'Enter'].includes(e.code) && typeof G === 'object' && G?.sc) Story.brake(); if (e.code === 'Escape' && !$('pages').hidden && !G.sc) Story.pagesOk(); });
el('plates').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const n = +b.dataset.n, alt = tr('Vignette {n}', { n }); Story.seen(n); b.classList.remove('new'); b.querySelector('b')?.remove(); b.setAttribute('aria-label', alt); Story.show({ src: b.lastElementChild.src, alt }, () => b.focus({ preventScroll: true })); });
