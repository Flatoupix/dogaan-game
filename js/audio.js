// Bande-son synthwave générée en direct : les couches s'ajoutent avec la vitesse et le combo.
'use strict';
// Morceaux Suno, un par ambiance. Liste vide = musique générée en direct.
const TRACKS = ['cote-neon', 'incoming-menace', 'megapole', 'canyon', 'hypertunnel', 'aurore', 'soleil-noir'].map(n => `music/${n}.mp3`);
const CRI = 36; // s : juste avant le « Dogaan ! » du refrain, dans le morceau d'accueil
const BOOST = TRACKS.length, FILES = [...TRACKS, 'music/dogaan.mp3']; // hors rotation : le morceau du pouvoir DOGAAN
const VOIX = 'js/assets/voix/';
const SONS = 'js/assets/sons/';
const VICTORY_FILE = null; // 'victoire.mp3' lorsque la prise originale choisie est disponible localement
// Régimes mesurés sur la Mercedes au banc, et non le chiffre approximatif du nom de fichier.
const MOTEUR = { bas: 2544, haut: 6210, min: 1800, max: 6300, fonduBas: 3100, fonduHaut: 5500, rapports: [30, 48, 70, 95, 125, 185], hysterese: 3, reprise: .18, volume: .52 };
const PNEUS = { seuil: .23, pause: .10, volume: .68 };

const Snd = {
  tr: [], cur: -1,
  // Chaque morceau reprend là où il s'était arrêté ; fondu enchaîné au changement d'ambiance
  load(i) {
    if (!FILES[i] || this.tr[i]) return; const T = this.tr[i] = { ok: false }, a = T.a = new Audio(); a.loop = true; a.preload = 'auto';
    fetch(FILES[i]).then(r => { if (!r.ok) throw r.status; return r.blob(); }).then(b => { a.src = URL.createObjectURL(b); if (i === 0) a.currentTime = CRI; T.g = this.c.createGain(); T.g.gain.value = 0; this.c.createMediaElementSource(a).connect(T.g); T.g.connect(this.duck); T.ok = true; if (this.want === i) this.track(i); }).catch(e => { console.warn('musique', i, e); T.bad = true; });
  },
  track(i) {
    this.want = i; if (!this.c || !TRACKS.length) return; this.load(i); const T = this.tr[i]; if (!T.ok || this.cur === i && !T.a.paused) return; const t = this.c.currentTime;
    for (const [k, o] of this.tr.entries()) if (o && o.ok && k !== i && !o.a.paused) { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, .3); setTimeout(() => this.want !== k && o.a.pause(), 1500); }
    this.cur = i; T.a.play().then(() => { T.g.gain.cancelScheduledValues(t); T.g.gain.setTargetAtTime(1, this.c.currentTime, i === BOOST ? .01 : .18); }).catch(() => { this.cur = -1; });
    setTimeout(() => { for (const n of this.nx || []) this.load(n); }, 2500); // les deux destinations possibles
  },
  // Pouvoir DOGAAN : son morceau repart du début à chaque fois, puis celui de la course reprend où il en était. Pas encore chargé : la course garde le sien.
  power(on, soon) {
    if (!this.c) return; if (soon) this.load(BOOST);
    if (!on) { if (this.want === BOOST) this.track(this.back); return; }
    const T = this.tr[BOOST]; if (this.want === BOOST || !T?.ok) return; this.back = this.want; T.a.currentTime = 0; this.track(BOOST);
    const q = this.df.frequency, t = this.c.currentTime; q.cancelScheduledValues(t); q.setValueAtTime(18000, t); // le cri et la frappe tombent dès la première note : on lève l'étouffement du choc
  },
  // Une chanson par run, les pistes déjà présentes tournent dans l'ordre.
  startRun() {
    this.coupeCrash(); this.coupeInverse(); this.coupeNouvellesVoix(); this.rapport = this.changement = null;
    if (!TRACKS.length) return;
    const i = this.runTrack = ((this.runTrack ?? 0) + 1) % TRACKS.length;
    this.nx = [(i + 1) % TRACKS.length];
    const T = this.tr[i]; if (T?.ok) T.a.currentTime = 0;
    this.track(i);
  },
  // Accueil et garage : musique franche, pour que le chant s'entende (elle est étouffée en pause et au bilan)
  clear() { if (this.c) this.musF.frequency.setTargetAtTime(18000, this.c.currentTime, .3); },
  live() { const T = this.tr[this.cur]; return !!(T && T.ok && !T.a.paused); },
  hush(q) { this.quiet = q; if (!this.c) return; for (const [n, v] of [[this.duck, .95], [this.mus, .62]]) n.gain.setTargetAtTime(q ? 0 : v, this.c.currentTime, q ? .12 : .5); }, // la musique se tait, elle reprend où elle en est
  // Voix japonaises des répliques, retrouvées par leur texte français dans js/assets/voix/repliques.json. Sans texte : silence. La musique baisse pendant qu'on parle.
  async voice(text = '') {
    const n = this.vn = (this.vn || 0) + 1, c = this.c, duck = v => this.duck.gain.setTargetAtTime(this.quiet ? 0 : v, c.currentTime, .15); if (!c) return; if (this.vs) { this.vs.stop(); this.vs = null; duck(.95); } if (!text || !this.fxOn) return;
    try {
      const id = (await (this.vx ||= fetch(VOIX + 'repliques.json').then(r => r.json()))).find(v => v.fr === text)?.id; if (!id) return;
      const r = await fetch(VOIX + id + '.mp3'); if (!r.ok) throw r.status; const b = await c.decodeAudioData(await r.arrayBuffer()); if (n !== this.vn) return; // une autre réplique, ou le silence, est passée devant
      const s = this.vs = c.createBufferSource(); s.buffer = b; s.connect(this.fxOut); s.onended = () => { if (this.vs === s) { this.vs = null; duck(.95); } }; s.start(); duck(.35);
    } catch (e) { console.warn('voix', text, e); }
  },
  slam(d = .7, f = 260) { if (!this.c) return; const q = this.df.frequency, t = this.c.currentTime; q.cancelScheduledValues(t); q.setValueAtTime(f, t); q.exponentialRampToValueAtTime(18000, t + d); },
  // Choc sourd non musical, séparé du vrai échantillon de turbo III validé.
  impulsionIII() {
    const c=this.c, q=this.impulsionF?.frequency;
    if(!c || !q || c.state!=='running' || !this.fxOn) return;
    this.coupeImpulsionIII();
    const t=c.currentTime, duree=.24;
    q.cancelScheduledValues(t); q.setValueAtTime(22000,t);
    q.exponentialRampToValueAtTime(620,t+.015);
    q.exponentialRampToValueAtTime(22000,t+duree);
    const g=c.createGain(), o=c.createOscillator(), n=c.createBufferSource(), f=c.createBiquadFilter(), ng=c.createGain();
    g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(.24,t+.009); g.gain.exponentialRampToValueAtTime(.0001,t+.20);
    o.type='triangle'; o.frequency.setValueAtTime(82,t); o.frequency.exponentialRampToValueAtTime(43,t+.13);
    n.buffer=this.noise; f.type='lowpass'; f.frequency.setValueAtTime(440,t); f.frequency.exponentialRampToValueAtTime(120,t+.16); f.Q.value=.5;
    ng.gain.value=.29; n.connect(f); f.connect(ng); ng.connect(g); o.connect(g); g.connect(this.fx);
    const a=this.impulsionAudio={t,fin:t+duree,g,o,n};
    o.onended=()=>{o.disconnect(); if(this.impulsionAudio===a && c.currentTime>=a.fin) this.impulsionAudio=null;};
    n.onended=()=>{n.disconnect(); f.disconnect(); ng.disconnect(); g.disconnect(); if(this.impulsionAudio===a) this.impulsionAudio=null;};
    n.start(t); o.start(t); o.stop(t+.215); n.stop(t+duree);
  },
  coupeImpulsionIII() {
    const a=this.impulsionAudio, c=this.c, q=this.impulsionF?.frequency;
    if(!a || !c || !q)return;
    const t=c.currentTime;
    this.impulsionAudio=null;
    q.cancelScheduledValues(t); q.setTargetAtTime(22000,t,.015);
    a.g.gain.cancelScheduledValues(t); a.g.gain.setTargetAtTime(.0001,t,.008);
    try{a.o.stop(t+.035);a.n.stop(t+.035);}catch{}
  },
  impulsionRatio(t) {
    const a=this.impulsionAudio; return a && t<a.fin ? .82+.18*clamp((t-a.t)/(a.fin-a.t),0,1) : 1;
  },
  c: null, musicOn: true, fxOn: true, musicVolume: 1, fxVolume: 1, lvl: 0, zone: 0, lead: 0,
  init() {
    if (this.c) { this.c.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.c = new AC(), g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(c.destination);
    this.out = g(.85, comp); this.impulsionF=c.createBiquadFilter(); this.impulsionF.type='lowpass'; this.impulsionF.frequency.value=22000; this.impulsionF.Q.value=.7; this.impulsionF.connect(this.out); this.musicOut = g(this.musicOn ? this.musicVolume : 0, this.impulsionF); this.fxOut = g(this.fxOn ? this.fxVolume : 0, this.impulsionF); this.musF = c.createBiquadFilter(); this.musF.type = 'lowpass'; this.musF.frequency.value = 18000; this.musF.connect(this.musicOut);
    this.df = c.createBiquadFilter(); this.df.type = 'lowpass'; this.df.frequency.value = 18000; this.df.connect(this.musF); this.mus = g(.62, this.df); this.duck = g(.95, this.df); this.pump = g(1, this.mus); this.fx = g(.8, this.fxOut);
    // réverbération et écho
    const L = c.sampleRate * 1.8, ir = c.createBuffer(2, L, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 2.6); }
    // Les retours d'effets restent dans leur propre bus : pas de son résiduel si l'un des deux est coupé.
    const espace = (to, v) => { const rv = c.createConvolver(); rv.buffer = ir; rv.connect(g(.3 * v, to)); const dl = c.createDelay(1), fb = g(.38, dl); dl.delayTime.value = 60 / 124 * .75; dl.connect(fb); dl.connect(g(.32 * v, to)); return [rv, dl]; };
    [this.rev, this.del] = espace(this.mus, 1);
    [this.fxRev, this.fxDel] = espace(this.fxOut, .62);
    const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; this.noise = nb;
    // moteur
    this.eg = g(0, this.fxOut); this.ef = c.createBiquadFilter(); this.ef.type = 'lowpass'; this.ef.frequency.value = 400; this.ef.Q.value = 3; this.ef.connect(this.eg);
    this.eo = [['sawtooth', 1], ['square', .502], ['sawtooth', 1.51]].map(([t, m]) => { const o = c.createOscillator(); o.type = t; o.frequency.value = 50 * m; o.connect(this.ef); o.start(); return [o, m]; });
    const w = c.createBufferSource(); w.buffer = nb; w.loop = true; this.wf = c.createBiquadFilter(); this.wf.type = 'bandpass'; this.wf.frequency.value = 900; this.wf.Q.value = .6; this.wg = g(0, this.fxOut); w.connect(this.wf); this.wf.connect(this.wg); w.start();
    const k = c.createBufferSource(); k.buffer = nb; k.loop = true; const kf = c.createBiquadFilter(); kf.type = 'bandpass'; kf.frequency.value = 2300; kf.Q.value = 5; this.kg = g(0, this.fxOut); k.connect(kf); kf.connect(this.kg); k.start(); // pneus
    this.chargeSons();
    if (this.want !== undefined) this.track(this.want);
    this.step = 0; this.next = c.currentTime + .1; setInterval(() => this.sched(), 25);
  },
  // Les sons locaux sont chargés une seule fois ; l'ancien synthé reste le secours hors réseau.
  chargeSons() {
    if (this.chargementSons || !this.c?.decodeAudioData || typeof fetch !== 'function') return;
    const c = this.c, son = this.sons = {}, charge = async nom => {
      const r = await fetch(SONS + nom); if (!r.ok) throw new Error(nom);
      return c.decodeAudioData(await r.arrayBuffer());
    };
    this.chargementSons = Promise.allSettled([
      ...(VICTORY_FILE ? [charge(VICTORY_FILE).then(b => { son.victory = { b, plages:[[0, Math.min(3,b.duration)]], dernier:-1 }; })] : []),
      ...['accrochages', 'pneus', 'avant-choc', 'crash', 'camions', 'citernes', 'secondaires', 'klaxons', 'turbo-1', 'turbo-2', 'turbo-3'].map(async nom => {
        const [b, plages] = await Promise.all([charge(nom + '.mp3'), fetch(SONS + nom + '.json').then(r => { if (!r.ok) throw new Error(nom); return r.json(); })]);
        if (!Array.isArray(plages) || !plages.length || plages.some(p => !Array.isArray(p) || p.length !== 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || p[0] < 0 || p[1] <= 0 || p[0] + p[1] > b.duration + .02)) throw new Error(nom);
        son[nom] = { b, plages, dernier: -1 };
        if (nom === 'crash') {
          const [debut, duree] = plages[0], n = Math.min(Math.round(duree * b.sampleRate), b.length - Math.round(debut * b.sampleRate)), inverse = c.createBuffer(b.numberOfChannels, n, b.sampleRate);
          for (let k = 0; k < b.numberOfChannels; k++) { const d = b.getChannelData(k), r = inverse.getChannelData(k), fin = Math.round(debut * b.sampleRate) + n - 1; for (let j = 0; j < n; j++) r[j] = d[fin - j]; }
          son.crash.inverse = inverse;
        }
      }),
      Promise.all(['mid', 'exhaust-mid', 'high', 'exhaust-high'].map(n => charge('moteur-' + n + '.wav'))).then(bs => {
        this.moteurs = bs.map((b, i) => {
          const s = c.createBufferSource(), g = c.createGain();
          s.buffer = b; s.loop = true; s.connect(g); g.gain.value = 0; g.connect(this.fxOut); s.start();
          return { s, g, rpm: i < 2 ? MOTEUR.bas : MOTEUR.haut };
        });
      })
    ]);
  },
  echantillon(nom, to, volume, vitesse = 1, court = 0) {
    const B = this.sons?.[nom]; if (!B || !this.fxOn || this.c.state !== 'running') return null;
    const n = B.plages.length; let i = Math.floor(Math.random() * n);
    if (n > 1 && i === B.dernier) i = (i + 1 + Math.floor(Math.random() * (n - 1))) % n;
    B.dernier = i;
    const c = this.c, s = c.createBufferSource(), g = c.createGain(), [debut, duree] = B.plages[i];
    s.buffer = B.b; s.playbackRate.value = vitesse; g.gain.value = volume; s.connect(g); g.connect(to);
    const longueur = court ? Math.min(court, duree) : duree, fin = c.currentTime + longueur / vitesse;
    if (court) { g.gain.setValueAtTime(volume, Math.max(c.currentTime, fin - .055)); g.gain.linearRampToValueAtTime(0, fin); }
    s.onended = () => { s.disconnect(); g.disconnect(); };
    s.start(c.currentTime, debut, longueur); return { s, g, fin, i };
  },
  // Les explosions en chaîne restent lisibles : saturation de la famille = pas de voix supplémentaire.
  coupeVoix(a) {
    if (!a || !this.c) return;
    const t = this.c.currentTime; a.g.gain.setTargetAtTime(0, t, .012); try { a.s.stop(t + .045); } catch {}
  },
  coupeNouvellesVoix() {
    for (const vs of Object.values(this.nouvellesVoix || {})) for (const a of vs) this.coupeVoix(a);
    this.nouvellesVoix = {};
  },
  effetEnregistre(nom, famille, cap, to, volume, vitesse = 1, remplace = false) {
    const t = this.c.currentTime, voix = this.nouvellesVoix ||= {};
    // Même si une famille est chargée, ne jamais relancer le vieux synthé à cause du plafond.
    if (!this.sons?.[nom]) return false;
    const actives = (voix[famille] || []).filter(a => a.fin > t);
    if (remplace) { for (const a of actives) this.coupeVoix(a); voix[famille] = []; }
    else { voix[famille] = actives; if (actives.length >= cap) return true; }
    const a = this.echantillon(nom, to, volume, vitesse);
    if (a) voix[famille].push(a);
    return true;
  },
  // Le crissement est une alerte seule : jamais de crash programmé sur une prédiction.
  annuleAlerteChoc() {
    const a = this.avantVoix; if (a && this.c) { const t = this.c.currentTime; a.g.gain.setTargetAtTime(0, t, .012); try { a.s.stop(t + .05); } catch {} }
    this.avantVoix = null; this.avantCible = null;
  },
  avantChoc(alerte) {
    if (!alerte || !this.fxOn || !this.c || this.c.state !== 'running') { if (this.avantCible) this.annuleAlerteChoc(); return; }
    if (this.avantCible === alerte.c) return;
    if (this.avantVoix) this.annuleAlerteChoc();
    const t = this.c.currentTime;
    if (t < (this.avantProchain || 0) || alerte.ttc < .06) return;
    this.avantVoix = this.echantillon('avant-choc', this.fxOut, .8);
    if (this.avantVoix) { this.avantCible = alerte.c; this.avantProchain = t + .30; }
  },
  roulement(v, boost, actif, t) {
    if (!this.moteurs) return false;
    const r = MOTEUR.rapports, u = clamp(v / r.at(-1), 0, 1);
    // Rapport sonore uniquement : la boîte ne modifie ni vitesse ni physique.
    const allume = actif && !this.moto;
    if (!allume) { this.rapport = null; this.changement = null; }
    let rapport = this.rapport ?? r.findIndex(s => v < s);
    if (rapport < 0) rapport = r.length - 1;
    const ancien = rapport;
    while (rapport < r.length - 1 && v >= r[rapport]) rapport++;
    while (rapport > 0 && v < r[rapport - 1] - MOTEUR.hysterese) rapport--;
    if (allume && this.rapport != null && rapport !== ancien) this.changement = t;
    if (allume) this.rapport = rapport;
    const debut = rapport ? r[rapport - 1] : 0, progression = clamp((v - debut) / (r[rapport] - debut), 0, 1);
    const bas = rapport ? 3600 : MOTEUR.min;
    const rpm = clamp(bas + progression * (MOTEUR.max - bas) + (boost ? 150 : 0), MOTEUR.min, MOTEUR.max);
    const embrayage = this.changement == null ? 1 : .48 + .52 * clamp((t - this.changement) / MOTEUR.reprise, 0, 1);
    const w0 = Math.max(0, Math.min(1, (rpm - MOTEUR.fonduBas) / (MOTEUR.fonduHaut - MOTEUR.fonduBas))), w = w0 * w0 * (3 - 2 * w0);
    const volume = allume ? (.66 + .34 * u) * MOTEUR.volume * embrayage : 0, gains = [Math.cos(w * Math.PI / 2) * .83, Math.cos(w * Math.PI / 2) * .30, Math.sin(w * Math.PI / 2) * .83, Math.sin(w * Math.PI / 2) * .30];
    for (const [i, m] of this.moteurs.entries()) { m.s.playbackRate.setTargetAtTime(rpm / m.rpm * this.impulsionRatio(t), t, .045); m.g.gain.setTargetAtTime(volume * gains[i], t, .04); }
    return !this.moto;
  },
  crissement(skid, actif, t) {
    if (!this.sons?.pneus) return false;
    const p = this.pneuVoix; if (p && t >= p.fin) this.pneuVoix = null;
    const joue = actif && this.fxOn && skid >= PNEUS.seuil && this.c.state === 'running';
    if (!joue) {
      if (this.pneuVoix) { const a = this.pneuVoix; a.g.gain.setTargetAtTime(0, t, .018); try { a.s.stop(t + .08); } catch {} this.pneuVoix = null; this.pneuProchain = t + PNEUS.pause; }
      return true;
    }
    const vol = PNEUS.volume * Math.max(.18, Math.min(1, skid));
    if (this.pneuVoix) this.pneuVoix.g.gain.setTargetAtTime(vol, t, .04);
    else if (t >= (this.pneuProchain || 0)) {
      this.pneuVoix = this.echantillon('pneus', this.fxOut, vol, .93 + Math.random() * .14);
      this.pneuProchain = this.pneuVoix ? this.pneuVoix.fin + PNEUS.pause : t + PNEUS.pause;
    }
    return true;
  },
  muteMusic(m, v = this.musicVolume) { this.musicVolume = v; this.musicOn = !m; if (this.c) this.musicOut.gain.setTargetAtTime(m ? 0 : v, this.c.currentTime, .03); },
  muteEffects(m, v = this.fxVolume) { this.fxVolume = v; this.fxOn = !m; if (this.c) { this.fxOut.gain.setTargetAtTime(m ? 0 : v, this.c.currentTime, .03); if (m) { this.coupeImpulsionIII(); this.voice(''); this.coupeCrash(); this.coupeInverse(); this.crissement(0, false, this.c.currentTime); this.annuleAlerteChoc(); this.coupeNouvellesVoix(); } } },
  coupeCrash() {
    const a = this.crashVoix, t = this.c?.currentTime; if (a && t < a.fin) { a.g.gain.setTargetAtTime(0, t, .012); try { a.s.stop(t + .05); } catch {} }
    this.crashVoix = null;
  },
  coupeInverse() {
    const a = this.crashInverse, t = this.c?.currentTime; if (a && t < a.fin) { a.g.gain.setTargetAtTime(0, t, .012); try { a.s.stop(t + .05); } catch {} }
    this.crashInverse = null;
  },
  reboursCrash(duree) {
    this.coupeCrash(); this.coupeInverse();
    const c = this.c, b = this.sons?.crash?.inverse;
    if (!b || !this.fxOn || c.state !== 'running') return;
    // Le début du choc, retourné : la pointe de l'impact tombe quand les pièces reviennent en place.
    const extrait = Math.min(b.duration, Math.max(duree, Math.min(1.25, c.currentTime - (this.dernierCrash ?? c.currentTime))));
    const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime;
    s.buffer = b; s.playbackRate.value = extrait / duree; s.connect(g); g.connect(this.fx);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.85, t + .025); g.gain.setValueAtTime(.85, t + duree - .025); g.gain.linearRampToValueAtTime(0, t + duree);
    s.onended = () => { s.disconnect(); g.disconnect(); }; s.start(t, b.duration - extrait, extrait);
    this.crashInverse = { s, g, fin: t + duree }; return true;
  },
  mute(m) { this.muteMusic(m); this.muteEffects(m); },
  pause(p) { if (!this.c) return; const T = this.tr[this.cur]; if (p) { this.c.suspend(); if (T && T.ok) T.a.pause(); } else { this.c.resume(); if (this.want !== undefined) this.track(this.want); } },
  osc(type, f, t, d, v, to, o = {}) {
    const c = this.c, n = c.createOscillator(), g = c.createGain(); n.type = type; n.frequency.setValueAtTime(f, t); if (o.to) n.frequency.exponentialRampToValueAtTime(o.to, t + (o.sl || d)); if (o.det) n.detune.value = o.det;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + (o.a || .004)); g.gain.exponentialRampToValueAtTime(.0008, t + d);
    let q = n; if (o.lp) { const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.Q.value = o.q || 4; f2.frequency.setValueAtTime(o.lp, t); f2.frequency.exponentialRampToValueAtTime(o.lp2 || 200, t + d); n.connect(f2); q = f2; }
    q.connect(g); g.connect(to); if (o.send) g.connect(o.send); n.start(t); n.stop(t + d + .05);
  },
  nz(t, d, v, type, f, to, o = {}) { const c = this.c, s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; q.type = type; q.Q.value = o.q || .8; q.frequency.setValueAtTime(f, t); if (o.to) q.frequency.exponentialRampToValueAtTime(o.to, t + d); g.gain.setValueAtTime(o.a ? .0001 : v, t); if (o.a) g.gain.linearRampToValueAtTime(v, t + o.a); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(q); q.connect(g); g.connect(to); if (o.send) g.connect(o.send); s.start(t, Math.random() * .5); s.stop(t + d + .02); },
  sched() {
    const c = this.c; const T = this.tr[this.want]; if (c.state !== 'running' || this.live() || this.lvl === 0 && T && !T.bad) return; // au menu, on attend le morceau en silence
    if (this.next < c.currentTime - .3) this.next = c.currentTime + .05;
    while (this.next < c.currentTime + .13) { this.note(this.step, this.next); this.next += 60 / (124 + Math.min(this.zone, 6) * 2) / 4; this.step++; }
  },
  note(st, t) {
    const s = st % 16, bar = Math.floor(st / 16), hz = m => 440 * Math.pow(2, (m - 69) / 12), tr = [0, 3, -2, 5, 2, -4][this.zone % 6], L = this.lvl;
    const prog = [[[45, 0], [41, 1], [36, 1], [43, 1]], [[45, 0], [48, 1], [43, 1], [41, 1]], [[45, 0], [40, 0], [41, 1], [43, 1]]][this.zone % 3], [root, maj] = prog[Math.floor(bar) % 4], r = root + tr, ch = [0, maj ? 4 : 3, 7, 12];
    if (s === 0) for (const k of [0, 1, 2]) for (const d of [-9, 9]) this.osc('sawtooth', hz(r + 12 + ch[k]), t, 2, .035, this.pump, { a: .12, det: d, lp: 900 + L * 900, lp2: 500, q: 1, send: this.rev });
    const oct = [0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 12, 0, 0, 12, 0, 12][s]; if (L > 0) this.osc('sawtooth', hz(r - 12 + oct), t, .16, .23, this.pump, { lp: 500 + L * 1500 + (s % 4 === 0 ? 500 : 0), lp2: 160, q: 7 });
    if (s % 2 === 0 || L > 1.4) { const a = [0, 1, 2, 3, 2, 1, 3, 2][(st >> (L > 1.4 ? 0 : 1)) % 8]; this.osc('square', hz(r + 24 + ch[a]), t, .13, .045, this.pump, { lp: 2600, lp2: 700, q: 2, send: this.del }); }
    if (L > 0) {
      if (s % 4 === 0) { this.osc('sine', 150, t, .26, .8, this.mus, { to: 42, sl: .1 }); this.pump.gain.cancelScheduledValues(t); this.pump.gain.setValueAtTime(.35, t); this.pump.gain.linearRampToValueAtTime(1, t + .2); }
      if (s === 4 || s === 12) { this.nz(t, .2, .4, 'highpass', 1400, this.mus, { send: this.rev }); this.osc('triangle', 210, t, .13, .35, this.mus, { to: 140, send: this.rev }); }
      if (s % 2 === 0 || L > 1) this.nz(t, s % 4 === 2 ? .11 : .035, s % 4 === 2 ? .13 : .07, 'highpass', 8000, this.mus);
      if (bar % 8 === 7 && s > 11) this.osc('triangle', 330 - (s - 11) * 45, t, .18, .4, this.mus, { to: 70, send: this.rev });
    }
    if (this.lead > 0 || (L > 0 && bar % 16 >= 8)) { const M = [[12, 3], 0, 0, [10, 3], 0, 0, [7, 2], 0, [12, 4], 0, 0, 0, [15, 2], 0, [14, 2], 0], M2 = [[17, 5], 0, 0, 0, 0, 0, [15, 2], 0, [14, 3], 0, 0, [12, 3], 0, 0, [10, 2], 0], m = (bar % 2 ? M2 : M)[s];
      if (m) { const k = 45 + 24 + tr + m[0]; for (const d of [-7, 7]) this.osc('sawtooth', hz(k), t, m[1] * .13 + .12, .05 + this.lead * .025, this.mus, { det: d, lp: 3800, lp2: 1300, q: 2, a: .012, send: this.del }); } }
  },
  drive(v, boost, active, skid = 0, air = 0) {
    if (!this.c) return;
    if (!active && this.avantCible) this.annuleAlerteChoc();
    const t = this.c.currentTime, k = clamp(v / 110, 0, 1.6), enregistre = this.roulement(v, boost, active, t), pneus = this.crissement(skid, active, t);
    // Le moteur synthétique reste celui de la moto, ou celui de secours tant que les fichiers ne sont pas décodés.
    const gear = (k * 5.2) % 1, f = (this.moto ? 88 + k * 96 + gear * 66 : 34 + k * 54 + gear * 34) + (boost ? 26 : 0);
    for (const [o, m] of this.eo) o.frequency.setTargetAtTime(f * m * this.impulsionRatio(t), t, .05);
    this.ef.frequency.setTargetAtTime(260 + k * 900 + (boost ? 900 : 0), t, .08);
    this.eg.gain.setTargetAtTime(active && !enregistre ? this.moto ? .042 : .07 : 0, t, .1);
    this.wg.gain.setTargetAtTime(active ? .02 + k * k * .06 + (boost ? .07 : 0) : 0, t, .12); this.wf.frequency.setTargetAtTime(500 + k * 1300, t, .1);
    this.musF.frequency.setTargetAtTime(active ? (air ? 1100 : 6000 + k * 9000) : this.live() ? 1500 : 900, t, air ? .06 : .3);
    this.kg.gain.setTargetAtTime(active && !pneus ? skid * .1 : 0, t, .04);
  },
  victory() {
    if (!this.c || this.c.state !== 'running' || !this.fxOn) return;
    if (this.echantillon('victory', this.fx, .72)) return;
    this.play('buy'); // confirmation existante, positive, en attendant le fichier local
  },
  play(n, k = 0, pan = 0) {
    if (!this.c || this.c.state !== 'running' || !this.fxOn) return; const t = this.c.currentTime; let F = this.fx; if (pan && this.c.createStereoPanner) { F = this.c.createStereoPanner(); F.pan.value = clamp(pan, -.9, .9); F.connect(this.fx); setTimeout(() => F.disconnect(), 1500); } const h = m => 440 * Math.pow(2, (m - 69) / 12);
    if (n === 'truck') {
      if (this.effetEnregistre('camions', 'camions', 3, F, .75, .94 + Math.random() * .1)) return;
      n = 'boom'; // à défaut, le choc réel validé, pas un bruit métallique inventé
    }
    if (n === 'tank' && this.effetEnregistre('citernes', 'citernes', 2, F, .92, .99)) return;
    if (n === 'pow' && this.effetEnregistre('secondaires', 'secondaires', 2, F, .40, .9 + Math.random() * .18)) return;
    if (n === 'horn' && this.effetEnregistre('klaxons', 'klaxons', 1, F, .52)) return;
    if (n === 'boost') {
      const palier = clamp(Math.round(Number(k) || 1), 1, 3);
      if (this.effetEnregistre('turbo-' + palier, 'turbo', 1, F, [.54, .69, .86][palier - 1], 1, true)) return;
    }
    if (n === 'crash') {
      this.annuleAlerteChoc();
      if (this.crashVoix && t < this.crashVoix.fin) { const a = this.crashVoix; a.g.gain.setTargetAtTime(0, t, .018); try { a.s.stop(t + .08); } catch {} }
      this.coupeInverse(); this.dernierCrash = t; this.crashVoix = this.echantillon('crash', F, k ? 1 : .86, k ? .96 : 1);
      if (this.crashVoix) return;
    }
    if (n === 'wreck' && this.sons?.crash) return; // ce bruitage comprend les débris ; ne pas doubler le choc avec le synthé
    if (n === 'rewind' && this.crashVoix) this.coupeCrash();
    if (n === 'smash' && this.echantillon('crash', F, .74, .94, .55)) return;
    if (n === 'boom') {
      // Deux prises réelles validées, en extraits courts pour ne pas saturer dans le bouchon.
      const nom = k % 2 ? 'accrochages' : 'crash', vitesse = .88 + Math.min(k, 11) * .018 + Math.random() * .06;
      if (this.echantillon(nom, F, .56 + Math.min(k, 11) * .012, vitesse, nom === 'crash' ? .31 : .22)) return;
    }
    if (n === 'bump' && this.echantillon('accrochages', F, .9, .92 + Math.random() * .16)) return;
    if (n === 'orb') { const m = 76 + [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24][Math.min(k, 10)]; this.osc('triangle', h(m), t, .16, .2, F); this.osc('sine', h(m + 12), t + .03, .12, .1, F); }
    if (n === 'near') { this.nz(t, .34, .5, 'bandpass', 500, F, { to: 3600, a: .1, q: 1.6 }); this.osc('square', h(69 + Math.min(k, 14)), t + .04, .12, .07, F, { send: this.fxDel }); }
    if (n === 'crash') { this.nz(t, .7, 1, 'lowpass', 2600, F, { to: 90 }); this.osc('sawtooth', 160, t, .5, .5, F, { to: 30 }); this.osc('sine', 70, t, .6, .9, F, { to: 28 }); }
    if (n === 'wreck') { this.osc('sine', 62, t, 1.1, .9, F, { to: 22 }); this.nz(t, 1.3, .8, 'lowpass', 5200, F, { to: 70, send: this.fxRev }); for (let i = 0; i < 9; i++) { const q = t + .12 + i * .1 + Math.random() * .06; this.osc('square', 300 + Math.random() * 1300, q, .08, .05, F); this.nz(q, .12, .2, 'bandpass', 2400 + Math.random() * 1500, F, { to: 900, q: 4 }); } } // par-dessus 'crash' : souffle grave, tôle et pièces qui retombent
    if (n === 'horn') for (let i = 0; i < 4; i++) { const h = [370, 311, 440, 349][i], q = t + i * .13; this.osc('square', h, q, .32, .1, F); this.osc('sawtooth', h * 1.26, q, .32, .07, F); } // concert de klaxons
    if (n === 'smash') { this.nz(t, .35, .7, 'lowpass', 4000, F, { to: 200 }); this.osc('square', 220, t, .25, .3, F, { to: 660 }); }
    if (n === 'boom') { // explosion en trois couches : coup, souffle, tôle. La note grimpe avec la série
      const u = .85 + Math.random() * .3; this.osc('sine', 125 * u, t, .42, .85, F, { to: 30 }); this.nz(t, .5, .75, 'lowpass', 3200 * u, F, { to: 90 }); this.nz(t + .03, .28, .16, 'bandpass', 2600 * u, F, { to: 700, q: 3 }); for (const q of [1, 1.53, 2.19]) this.osc('square', 420 * u * q, t, .09, .035, F, { to: 300 * u * q });
      const m = 57 + [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27][Math.min(k, 11)]; this.osc('sawtooth', h(m), t, .2, .13, F, { lp: 4200, lp2: 700 }); this.osc('triangle', h(m + 12), t, .16, .12, F); }
    if (n === 'pow') { const u = .8 + Math.random() * .5; this.nz(t, .55, .34, 'lowpass', 1700 * u, F, { to: 70 }); this.osc('sine', 88 * u, t, .32, .36, F, { to: 32 }); } // éclatement au loin
    if (n === 'tank') { this.osc('sine', 92, t, 1.25, .72, F, { to: 23 }); this.osc('triangle', 180, t, .3, .36, F, { to: 40 }); this.nz(t, 1.5, .62, 'lowpass', 6500, F, { to: 60, send: this.fxRev }); this.nz(t + .05, .9, .3, 'bandpass', 1800, F, { to: 300, q: 2 }); for (let i = 0; i < 7; i++) this.osc('square', 500 + Math.random() * 1500, t + .16 + i * .07 + Math.random() * .05, .07, .03, F); [0, 7, 12].forEach(q => this.osc('sawtooth', h(45 + q), t, .9, .14, F, { lp: 3600, lp2: 200, send: this.fxRev })); }
    if (n === 'whoosh') this.nz(t, .42, .5, 'bandpass', 2600, F, { to: 260, a: .13, q: 1.3 });
    if (n === 'bump') { this.nz(t, .16, .45, 'bandpass', 1600, F, { to: 400 }); }
    if (n === 'boost') { this.osc('sine', 95, t, .45, .9, F, { to: 32 }); this.nz(t, .9, .6, 'bandpass', 300, F, { to: 6200, a: .08 }); this.osc('sawtooth', 90, t, .6, .3, F, { to: 420, lp: 2400, lp2: 700 }); }
    if (n === 'power') [0, 4, 7, 12, 16].forEach((m, i) => this.osc('square', h(72 + m), t + i * .045, .2, .11, F, { send: this.fxDel }));
    if (n === 'check') [[0, 0], [7, .09], [12, .18], [16, .27], [19, .36], [24, .45]].forEach(([m, d]) => { for (const e of [-8, 8]) this.osc('sawtooth', h(69 + m), t + d, .5, .1, F, { det: e, lp: 5000, lp2: 900, send: this.fxRev }); });
    if (n === 'level') { this.osc('sawtooth', h(57 + k * 2), t, .4, .16, F, { to: h(69 + k * 2), sl: .12, lp: 5000, lp2: 1200, send: this.fxRev }); this.osc('square', h(76 + k * 2), t + .1, .25, .07, F, { send: this.fxDel }); }
    if (n === 'bank') { const m = [0, 4, 7, 12, 16, 19, 24].slice(0, 3 + k); m.forEach((q, i) => { this.osc('square', h(69 + q), t + i * .05, .22, .1, F, { send: this.fxDel }); this.osc('triangle', h(81 + q), t + i * .05, .3, .12, F); }); this.nz(t + m.length * .05, .4, .12 * k, 'highpass', 5000, F); }
    if (n === 'lost') this.osc('sawtooth', 330, t, .6, .22, F, { to: 55, lp: 1600, lp2: 200 });
    if (n === 'fury') { this.osc('sawtooth', 55, t, 1.1, .45, F, { to: 440, sl: .7, lp: 3000, lp2: 900, send: this.fxRev }); this.nz(t, 1, .6, 'bandpass', 200, F, { to: 7000, a: .5 }); }
    if (n === 'jump') this.osc('sine', 260, t, .45, .35, F, { to: 900 });
    if (n === 'land') { this.osc('sine', 120, t, .2, .7, F, { to: 40 }); this.nz(t, .12, .3, 'lowpass', 900, F); }
    if (n === 'tick') { // k = [secondes restantes, acte] : plus fort et plus aigu vers zéro ; en Story, le bip devient celui d'un moniteur
      const [left, act] = k, p = 5 - left, m = (act ? 71 : 81) + [0, 2, 4, 7, 12][p], d = left > 1 ? .16 : .4;
      if (act > 1) this.osc('sine', 980, t, d, .4 + p * .1, F); else { this.osc('square', h(m), t, d, .22 + p * .05, F); this.osc('triangle', h(m + 12), t, d, .3 + p * .06, F); }
    }
    if (n === 'beep') this.osc('sine', 980, t, .17, .34, F, { a: .008 });
    if (n === 'flat') { const o = this.c.createOscillator(), g = this.c.createGain(); o.frequency.value = 980; g.gain.value = .24; o.connect(g); g.connect(F); o.start(t); o.stop(t + 1.4); } // un seul long bip, coupé net
    if (n === 'watch') for (const d of [0, .13]) this.osc('square', 2050, t + d, .06, .07, F);
    if (n === 'rewind') { this.nz(t, 1.2, .4, 'bandpass', 300, F, { to: 4200, a: .9, q: 1.4 }); this.osc('sawtooth', 70, t, 1.2, .14, F, { to: 620, a: .9, lp: 2600, lp2: 900 }); }
    if (n === 'count') this.osc('square', 440, t, .16, .18, F); if (n === 'go') { this.osc('square', 880, t, .5, .2, F, { send: this.fxRev }); this.nz(t, .5, .3, 'highpass', 2000, F); }
    if (n === 'over') [12, 7, 3, 0].forEach((m, i) => this.osc('sawtooth', h(57 + m), t + i * .17, .5, .18, F, { lp: 1800, lp2: 300, send: this.fxRev }));
    if (n === 'ui') this.osc('triangle', 660, t, .07, .18, F); if (n === 'no') this.osc('square', 150, t, .16, .16, F);
    if (n === 'buy') [0, 4, 7, 11, 14, 19].forEach((m, i) => this.osc('triangle', h(69 + m), t + i * .06, .35, .2, F, { send: this.fxDel }));
  },
};
