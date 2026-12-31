// Tutoriel (#51) : à la première rencontre d'une mécanique, un encart fige la course, chrono compris, jusqu'à « Compris ».
// S.tuto : absent = jamais demandé, false = refusé, tableau = accepté, avec les encarts déjà vus. Le remettre en marche les remontre tous.
'use strict';
const Tuto = {
  at: -9, // heure de course du dernier encart : deux encarts ne s'enchaînent jamais, sauf ceux marqués now, liés à un instant
  // when = moment où la mécanique devient utile ; spot = élément montré à l'écran, ou fonction qui le donne ; text(k) : k = clavier. Le premier de la liste l'emporte.
  CARDS: [
    { id: 'rew', now: true, spot: 'rew', title: 'Rembobinage', when: g => g.dead && Rew.ready() && Rew.wait <= REW.wait - REW.hold, text: k => k ? tr('Maintiens {key} : tu reviens avant l’accident.', { key: nomTouche('rembobiner') }) : swipeRew() ? 'Glisse vers le bas sans lâcher, ou maintiens ce bouton : tu reviens avant l’accident.' : 'Maintiens ce bouton : tu reviens avant l’accident.' },
    { id: 'cine', now: true, title: 'Frôlement au ralenti', when: g => g.duo && shot.cine && shot.p > .3, text: () => 'Frôler à plus de 250 km/h ralentit le temps. Tu peux couper cet effet dans les options.' },
    { id: 'steer', title: 'Diriger', when: () => true, text: k => k ? tr('{left} / {right} pour diriger. Raccourcis modifiables dans les options.', { left: nomTouche('gauche'), right: nomTouche('droite') }) : 'Glisse un doigt pour diriger' },
    { id: 'slo', spot: () => few() ? 'temps' : 'slo', title: 'Ralenti', when: g => g.st.dist > 300 && Rew.canSlow() && !(g.pw.hyper > 0) && g.cars.filter(c => c.s - g.s > 30 && c.s - g.s < 130).length > 1, text: k => k ? tr('Touche {key} : le temps ralentit, faufile-toi au plus près. Rappuie pour l’arrêter.', { key: nomTouche('ralenti') }) : gest() ? 'Tape deux fois sur la route et garde le doigt posé : le temps ralentit, faufile-toi au plus près. Recommence pour l’arrêter.' : 'Appuie ici : le temps ralentit, faufile-toi au plus près. Rappuie pour l’arrêter.' },
    { id: 'temps', spot: 'temps', title: 'Jauge Temps', when: g => !g.dead && !Rew.slo && Rew.left < Rew.max() - .3, text: () => 'Ralenti et rembobinage vident la même jauge. Chaque checkpoint la remplit. Le ralenti s’arrête au trait : il te reste toujours de quoi rembobiner.' },
    { id: 'fury', spot: 'combo', title: 'Fureur', when: g => g.pw.hyper > 0 && !(g.dg > 0) && !g.J?.wall, text: () => 'Ton combo l’a déclenchée. Fonce dans les voitures : rien ne t’arrête.' },
    { id: 'dogaan', spot: 'dog', title: 'DOGAAN', when: g => g.dog >= 100, text: k => k ? tr('Rester à ×8 l’a chargé. Touche {key} : tout explose autour de toi.', { key: nomTouche('dogaan') }) : gest() ? 'Rester à ×8 l’a chargé. Pose ton deuxième pouce sur la route, ou appuie ici : tout explose autour de toi.' : 'Rester à ×8 l’a chargé. Appuie ici : tout explose autour de toi.' },
    { id: 'deux-roues', title: 'Deux roues', when: g => !moto() && g.deuxRoues.seen && !g.deuxRoues.elapsed, text: () => 'Deux contre-braquages francs et rapides à bonne vitesse lèvent deux roues. Frôler rapporte davantage, mais un contact est dangereux.' },
    { id: 'near', spot: 'combo', title: 'Frôlé', when: g => ['Frôlé', 'Ras la tôle'].includes(g.acts.at(-1)), text: () => 'Passer tout près lance un combo et recharge le turbo. Enchaîne, mais un accident fait tout perdre.' },
    { id: 'dodge', title: 'Esquive', when: g => !(g.pw.hyper > 0) && g.cars.some(c => CARW[c.k] && !c.jam && !c.fly && c.s - g.s > 35 && c.s - g.s < 90 && Math.abs(c.x - g.x) < 2.6), text: () => 'Change de file : un choc, et c’est fini.' },
    { id: 'boost', spot: () => few() ? 'nrj' : 'boost', title: 'Turbo', when: g => g.st.dist > 700 && g.energy >= 40 && !g.boost, text: k => k ? tr('Appuie sur {key} pour monter d’un palier. Trois paliers, puis arrêt. Maj + {key} redescend.', { key: nomTouche('turbo') }) : gest() ? 'Glisse vers le haut pour monter d’un palier. Trois paliers, puis arrêt. Plus tu vas vite, plus tu consommes.' : 'Appuie sur l’éclair pour monter d’un palier. Trois paliers, puis arrêt.' },
    { id: 'pad', title: 'Flèches au sol', when: g => g.st.dist > 900 && g.items.some(o => ['pad', 'ramp', 'lift'].includes(o.k) && o.s - g.s > 40 && o.s - g.s < 110), text: () => 'Vise-les : elles te lancent en avant.' },
    { id: 'wheelie', title: 'Wheelie', when: g => moto() && g.st.dist > 450, text: k => k ? tr('Maintiens {key} : plus vite, mais moins précis.', { key: nomTouche('wheelie') }) : !gest() ? 'Bouton flèche : plus vite, mais moins précis.' : swipeRew() ? 'Plus vite, mais moins précis. Pour lever la roue d’un geste, règle « Glisser vers le bas » sur wheelie dans les options.' : 'Glisse vers le bas : plus vite, mais moins précis.' },
    { id: 'cmd', title: 'À ta main', when: g => device !== 'key' && g.st.dist > 2500, text: () => 'Gestes, boutons ou les deux : choisis tes commandes dans les options, au garage ou en pause.' },
  ],
  due: id => Array.isArray(S.tuto) && !S.tuto.includes(id),
  check() { // après chaque image de course
    const g = G; if (!Array.isArray(S.tuto) || mode !== 'run' || Rew.on || Rew.ask || g.sc || g.coast || g.fly || g.hang || g.wr) return; if (clock < this.at) this.at = -9;
    const c = this.CARDS.find(c => this.due(c.id) && (!g.dead || c.id === 'rew') && (!g.rush || c.id === 'steer') && (c.now || clock - this.at > 2) && c.when(g)); if (!c) return;
    S.tuto.push(c.id); save(); this.at = clock; this.t0 = performance.now(); Snd.play('ui'); Snd.drive(0, false, false); this.show(c.title, c.text(device === 'key'), typeof c.spot === 'function' ? c.spot() : c.spot); setMode('tuto');
  },
  show(title, text, spot = '', ask = false) {
    $('tutoT').textContent = tr(title); $('tutoP').textContent = tr(text).replace(/ :/g, '\u00a0:'); this.spot = spot; $('tutoOk').hidden = ask; $('tutoAsk').hidden = !ask; $('tuto').classList.toggle('ask', ask); $('tuto').hidden = false; this.place();
  },
  place() { // le cercle montre l'élément, l'encart se met de l'autre côté de l'écran
    for (const a of $('combo').getAnimations()) a.finish(); // le combo vient souvent de rebondir : mesurer sa vraie taille
    const e = $('tutoSpot'), r = this.spot && $(this.spot).getBoundingClientRect(); e.hidden = !r; $('tuto').classList.toggle('low', !!r && r.top + r.height / 2 < innerHeight / 2); if (r) e.style.cssText = `left:${r.left - 10}px;top:${r.top - 10}px;width:${r.width + 20}px;height:${r.height + 20}px;border-radius:${['combo', 'temps', 'nrj'].includes(this.spot) ? '18px' : '50%'}`;
  },
  ok() { // un court ralenti laisse le temps de reprendre la main
    if (mode !== 'tuto' || performance.now() - this.t0 < 350) return; Snd.play('ui'); if (!G.dead && !G.duo) { lastSlo = -9; slowmo(1.2); } resume();
  },
  // Avant la toute première course
  play(daily) { if (S.tuto !== undefined) return start(daily); this.next = daily; $('menu').inert = true; this.show('Activer les tutoriels ?', 'Vous pourrez les réactiver à tout moment dans les options.', '', true); $('tutoYes').focus({ preventScroll: true }); },
  answer(yes) { S.tuto = yes && []; save(); $('tuto').hidden = true; $('menu').inert = false; refresh(); start(this.next); },
  toggle() { S.tuto = !S.tuto && []; save(); refresh(); Snd.play('ui'); },
};
document.getElementById('tutoOk').addEventListener('click', () => Tuto.ok()); // $ n'existe qu'une fois game.js chargé
document.getElementById('tutoYes').addEventListener('click', () => Tuto.answer(true));
document.getElementById('tutoNo').addEventListener('click', () => Tuto.answer(false));
for (const i of ['tutoBtn', 'tutoBtn2']) document.getElementById(i).addEventListener('click', () => Tuto.toggle());
addEventListener('resize', () => { if (mode === 'tuto') Tuto.place(); });
