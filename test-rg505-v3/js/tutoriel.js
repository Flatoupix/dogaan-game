// #99 : découverte après usage réel. Rien ne conditionne les actions à la découverte.
'use strict';
const Tuto = {
  pending: [], until: 0, at: 0,
  seen(id) { return Array.isArray(S.discovery) && S.discovery.includes(id); },
  due(id) { return !this.seen(id); },
  discover(id) {
    if (Benchmark.enfant || this.seen(id)) return;
    const avantDefis=Defis.visibles(S).length;
    if (!Array.isArray(S.discovery)) S.discovery = [];
    S.discovery.push(id);
    this.defiUnlocked ||= Defis.visibles(S).length>avantDefis;
    if (this.cards[id] && Array.isArray(S.tuto) && !S.tuto.includes(id)) this.pending.push(id);
    save();
  },
  cards: {
    combo: ['Combo', 'Enchaîne les actions pour augmenter ton multiplicateur.'],
    'boost-1': ['Turbo I', 'Le turbo consomme ta réserve.'],
    'boost-2': ['Turbo II', 'Plus de vitesse, plus de consommation.'],
    'boost-3': ['Turbo III', 'Pleine puissance.'],
    slo: ['Ralenti', 'Le ralenti consomme la jauge Temps. Deuxième pouce ou double tap : bascule du ralenti.'],
    rew: ['Rembobinage', 'Le chrono ne remonte pas avec toi.'],
    dogaan: ['DOGAAN', 'À ×8, les actions rechargent ce pouvoir.'],
    fury: ['Fureur', 'Ton combo a déclenché la Fureur.'],
    'deux-roues': ['Deux roues', 'La voiture devient moins stable, les frôlements rapportent davantage.'],
    wheelie: ['Wheelie', 'Plus vite, mais moins précis.'],
    magnet: ['Aimant', 'Les éclats proches viennent à toi.'],
    shield: ['Bouclier', 'Le bouclier absorbe un impact.'],
    wall: ['Wall ride', 'La façade permet de contourner le trafic.'],
    space: ['Astéroïdes', 'Une course au milieu des astéroïdes.'],
    near: ['Frôlé', 'Frôler recharge le turbo et le combo.'],
    cine: ['Frôlement au ralenti', 'Cet effet peut être désactivé dans les options.'],
  },
  buttons() {
    for (const host of document.querySelectorAll('[data-discovery-buttons]')) {
      host.setAttribute('aria-label', tr('Visibilité des boutons'));
      if (!host.children.length) for (const [id,label] of [['boost','Turbo'],['slo','Ralenti'],['rew','Rembobiner'],['whl','Wheelie'],['dog','DOGAAN']]) {
        const b=document.createElement('button'); b.type='button'; b.dataset.id=id; b.dataset.label=label;
        b.addEventListener('click',()=> { S.discoveryButtons ||= {}; S.discoveryButtons[id] = S.discoveryButtons[id] === false; save(); this.buttons(); this.hud(); }); host.append(b);
      }
      for (const b of host.children) {
        const canHide = device === 'key' || gest() && (['boost','slo'].includes(b.dataset.id) || b.dataset.id === 'rew' && swipeRew() || b.dataset.id === 'whl' && moto() && !swipeRew());
        b.disabled = !canHide; b.title = !canHide ? tr('Bouton requis pour cette commande') : '';
        b.textContent=tr(b.dataset.label); b.setAttribute('aria-pressed', !canHide || S.discoveryButtons?.[b.dataset.id] !== false);
      }
    }
  },
  hud() {
    if (Benchmark.enfant) return;
    const c = document.body.classList;
    c.toggle('discovery', !S.discoveryHud || S.discoveryHud === 'auto');
    c.toggle('discovery-hidden', S.discoveryHud === 'hidden');
    c.toggle('capture-clean', new URLSearchParams(location.search).get('capture') === '1');
    c.toggle('wheelie-button', moto() && swipeRew());
    // La préférence d’affichage ne peut retirer le seul moyen d’usage.
    for (const [id,shortcut] of [['boost',true],['slo',true],['rew',swipeRew()],['whl',moto() && !swipeRew()],['dog',false]]) {
      c.toggle('hide-discovery-'+id, S.discoveryButtons?.[id] === false && (device === 'key' || (gest() && shortcut)));
    }
    for (const id of ['combo','fury','boost-1','boost-2','boost-3','slo','rew','dogaan','wheelie']) c.toggle('discovered-'+id, this.seen(id));
  },
  check() {
    if (Benchmark.enfant || mode !== 'run') return;
    const g = G; this.defiUnlocked=false;
    if (g.combo > 0) this.discover('combo');
    if (!g.dead && !Rew.on) {
      // Only a level actually applied by Turbo.avance counts, not a rejected input.
      if (g.boostActif > 0) this.discover('boost-'+g.boostActif);
      if (Rew.slo && Rew.left < Rew.max()) this.discover('slo');
      if (g.dg > 0) this.discover('dogaan');
      if (g.pw.hyper > 0 && !(g.dg > 0)) this.discover('fury');
      if (g.deuxRoues?.seen) this.discover('deux-roues');
      if (g.wa > .15) this.discover('wheelie');
      if (g.pw.magnet > 0) this.discover('magnet');
      if (g.pw.shield) this.discover('shield');
      if (g.wr) this.discover('wall');
      if (g.sp) this.discover('space');
      if (g.st.near > 0) { this.discover('near'); if(moto())this.discover('moto-near'); }
      if (g.duo && shot?.cine) this.discover('cine');
    }
    if (Rew.back > 0 && (Rew.on || !g.dead)) this.discover('rew');
    if(this.defiUnlocked)pop('Nouveau défi débloqué','#e84a34');
    const el = $('discoveryNote'), now = performance.now();
    const safe = !g.dead && !Rew.on && !Rew.ask && !Rew.slo && !g.sc && !g.duo && !g.fly && !g.hang && !g.wr && !g.coast && !g.deuxRoues?.elapsed && !g.deuxRoues?.retour && !g.wa;
    if (!safe || now >= this.until) el.hidden = true;
    if (!safe || now < this.until || !this.pending.length || !Array.isArray(S.tuto)) return;
    const id = this.pending.shift(), card = this.cards[id];
    if (!card || S.tuto.includes(id)) return;
    S.tuto.push(id); save();
    el.replaceChildren();
    const title = document.createElement('b'), detail = document.createElement('span');
    title.textContent = tr(card[0]); detail.textContent = tr(id === 'slo' && device === 'key' ? 'Le ralenti consomme la jauge Temps.' : id === 'slo' && !gest() ? 'Le ralenti consomme la jauge Temps.' : card[1]);
    el.append(title, detail); el.hidden = false; this.until = now + 2800;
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
  toggle() { S.tuto = !S.tuto && []; this.pending = []; save(); refresh(); Snd.play('ui'); },
};
document.getElementById('tutoOk').addEventListener('click', () => Tuto.ok()); // $ n'existe qu'une fois game.js chargé
document.getElementById('tutoYes').addEventListener('click', () => Tuto.answer(true));
document.getElementById('tutoNo').addEventListener('click', () => Tuto.answer(false));
for (const i of ['tutoBtn', 'tutoBtn2']) document.getElementById(i).addEventListener('click', () => Tuto.toggle());
addEventListener('resize', () => { if (mode === 'tuto') Tuto.place(); });
