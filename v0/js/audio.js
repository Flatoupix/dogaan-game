// Bande-son synthwave générée en direct : les couches s'ajoutent avec la vitesse et le combo.
'use strict';
const Snd = {
  c: null, on: true, lvl: 0, zone: 0, lead: 0, beat: 0,
  init() {
    if (this.c) { this.c.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.c = new AC(), g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(c.destination);
    this.out = g(this.on ? .85 : 0, comp); this.musF = c.createBiquadFilter(); this.musF.type = 'lowpass'; this.musF.frequency.value = 700; this.musF.connect(this.out);
    this.mus = g(.62, this.musF); this.pump = g(1, this.mus); this.fx = g(.8, this.out);
    // réverbération et écho
    const L = c.sampleRate * 1.8, ir = c.createBuffer(2, L, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 2.6); }
    const rv = c.createConvolver(); rv.buffer = ir; const rg = g(.3, this.mus); rv.connect(rg); this.rev = rv;
    const dl = c.createDelay(1), fb = g(.38, dl); dl.delayTime.value = 60 / 124 * .75; dl.connect(fb); dl.connect(g(.32, this.mus)); this.del = dl;
    const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; this.noise = nb;
    // moteur
    this.eg = g(0, this.out); this.ef = c.createBiquadFilter(); this.ef.type = 'lowpass'; this.ef.frequency.value = 400; this.ef.Q.value = 3; this.ef.connect(this.eg);
    this.eo = [['sawtooth', 1], ['square', .502], ['sawtooth', 1.51]].map(([t, m]) => { const o = c.createOscillator(); o.type = t; o.frequency.value = 50 * m; o.connect(this.ef); o.start(); return [o, m]; });
    const w = c.createBufferSource(); w.buffer = nb; w.loop = true; this.wf = c.createBiquadFilter(); this.wf.type = 'bandpass'; this.wf.frequency.value = 900; this.wf.Q.value = .6; this.wg = g(0, this.out); w.connect(this.wf); this.wf.connect(this.wg); w.start();
    this.step = 0; this.next = c.currentTime + .1; setInterval(() => this.sched(), 25);
  },
  mute(m) { this.on = !m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : .85, this.c.currentTime, .03); },
  pause(p) { if (this.c) p ? this.c.suspend() : this.c.resume(); },
  osc(type, f, t, d, v, to, o = {}) {
    const c = this.c, n = c.createOscillator(), g = c.createGain(); n.type = type; n.frequency.setValueAtTime(f, t); if (o.to) n.frequency.exponentialRampToValueAtTime(o.to, t + (o.sl || d)); if (o.det) n.detune.value = o.det;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + (o.a || .004)); g.gain.exponentialRampToValueAtTime(.0008, t + d);
    let q = n; if (o.lp) { const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.Q.value = o.q || 4; f2.frequency.setValueAtTime(o.lp, t); f2.frequency.exponentialRampToValueAtTime(o.lp2 || 200, t + d); n.connect(f2); q = f2; }
    q.connect(g); g.connect(to); if (o.send) g.connect(o.send); n.start(t); n.stop(t + d + .05);
  },
  nz(t, d, v, type, f, to, o = {}) { const c = this.c, s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; q.type = type; q.Q.value = o.q || .8; q.frequency.setValueAtTime(f, t); if (o.to) q.frequency.exponentialRampToValueAtTime(o.to, t + d); g.gain.setValueAtTime(o.a ? .0001 : v, t); if (o.a) g.gain.linearRampToValueAtTime(v, t + o.a); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(q); q.connect(g); g.connect(to); if (o.send) g.connect(o.send); s.start(t, Math.random() * .5); s.stop(t + d + .02); },
  sched() {
    const c = this.c; if (c.state !== 'running') return; if (this.next < c.currentTime - .3) this.next = c.currentTime + .05;
    while (this.next < c.currentTime + .13) { this.note(this.step, this.next); this.next += 60 / (124 + Math.min(this.zone, 6) * 2) / 4; this.step++; }
  },
  note(st, t) {
    const s = st % 16, bar = Math.floor(st / 16), hz = m => 440 * Math.pow(2, (m - 69) / 12), tr = [0, 3, -2, 5, 2, -4][this.zone % 6], L = this.lvl;
    const prog = [[[45, 0], [41, 1], [36, 1], [43, 1]], [[45, 0], [48, 1], [43, 1], [41, 1]], [[45, 0], [40, 0], [41, 1], [43, 1]]][this.zone % 3], [root, maj] = prog[Math.floor(bar) % 4], r = root + tr, ch = [0, maj ? 4 : 3, 7, 12];
    if (s === 0) for (const k of [0, 1, 2]) for (const d of [-9, 9]) this.osc('sawtooth', hz(r + 12 + ch[k]), t, 2, .035, this.pump, { a: .12, det: d, lp: 900 + L * 900, lp2: 500, q: 1, send: this.rev });
    const oct = [0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 12, 0, 0, 12, 0, 12][s]; if (L > 0) this.osc('sawtooth', hz(r - 12 + oct), t, .16, .23, this.pump, { lp: 500 + L * 1500 + (s % 4 === 0 ? 500 : 0), lp2: 160, q: 7 });
    if (s % 2 === 0 || L > 1.4) { const a = [0, 1, 2, 3, 2, 1, 3, 2][(st >> (L > 1.4 ? 0 : 1)) % 8]; this.osc('square', hz(r + 24 + ch[a]), t, .13, .045, this.pump, { lp: 2600, lp2: 700, q: 2, send: this.del }); }
    if (L > 0) {
      if (s % 4 === 0) { this.osc('sine', 150, t, .26, .8, this.mus, { to: 42, sl: .1 }); this.pump.gain.cancelScheduledValues(t); this.pump.gain.setValueAtTime(.35, t); this.pump.gain.linearRampToValueAtTime(1, t + .2); this.beat = t; }
      if (s === 4 || s === 12) { this.nz(t, .2, .4, 'highpass', 1400, this.mus, { send: this.rev }); this.osc('triangle', 210, t, .13, .35, this.mus, { to: 140, send: this.rev }); }
      if (s % 2 === 0 || L > 1) this.nz(t, s % 4 === 2 ? .11 : .035, s % 4 === 2 ? .13 : .07, 'highpass', 8000, this.mus);
      if (bar % 8 === 7 && s > 11) this.osc('triangle', 330 - (s - 11) * 45, t, .18, .4, this.mus, { to: 70, send: this.rev });
    }
    if (this.lead > 0 || (L > 0 && bar % 16 >= 8)) { const M = [[12, 3], 0, 0, [10, 3], 0, 0, [7, 2], 0, [12, 4], 0, 0, 0, [15, 2], 0, [14, 2], 0], M2 = [[17, 5], 0, 0, 0, 0, 0, [15, 2], 0, [14, 3], 0, 0, [12, 3], 0, 0, [10, 2], 0], m = (bar % 2 ? M2 : M)[s];
      if (m) { const k = 45 + 24 + tr + m[0]; for (const d of [-7, 7]) this.osc('sawtooth', hz(k), t, m[1] * .13 + .12, .05 + this.lead * .025, this.mus, { det: d, lp: 3800, lp2: 1300, q: 2, a: .012, send: this.del }); } }
  },
  drive(v, boost, active) { if (!this.c) return; const t = this.c.currentTime, k = clamp(v / 110, 0, 1.6), gear = (k * 5.2) % 1, f = 42 + k * 62 + gear * 34 + (boost ? 26 : 0); for (const [o, m] of this.eo) o.frequency.setTargetAtTime(f * m, t, .05); this.ef.frequency.setTargetAtTime(260 + k * 900 + (boost ? 900 : 0), t, .08); this.eg.gain.setTargetAtTime(active ? .055 : 0, t, .1); this.wg.gain.setTargetAtTime(active ? .02 + k * k * .06 + (boost ? .07 : 0) : 0, t, .12); this.wf.frequency.setTargetAtTime(500 + k * 1300, t, .1); this.musF.frequency.setTargetAtTime(active ? 6000 + k * 9000 : 900, t, .35); },
  play(n, k = 0) {
    if (!this.c || this.c.state !== 'running') return; const t = this.c.currentTime, F = this.fx, h = m => 440 * Math.pow(2, (m - 69) / 12);
    if (n === 'orb') { const m = 76 + [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24][Math.min(k, 10)]; this.osc('triangle', h(m), t, .16, .2, F); this.osc('sine', h(m + 12), t + .03, .12, .1, F); }
    if (n === 'near') { this.nz(t, .34, .5, 'bandpass', 500, F, { to: 3600, a: .1, q: 1.6 }); this.osc('square', h(69 + Math.min(k, 14)), t + .04, .12, .07, F, { send: this.del }); }
    if (n === 'crash') { this.nz(t, .7, 1, 'lowpass', 2600, F, { to: 90 }); this.osc('sawtooth', 160, t, .5, .5, F, { to: 30 }); this.osc('sine', 70, t, .6, .9, F, { to: 28 }); }
    if (n === 'smash') { this.nz(t, .35, .7, 'lowpass', 4000, F, { to: 200 }); this.osc('square', 220, t, .25, .3, F, { to: 660 }); }
    if (n === 'bump') { this.nz(t, .16, .45, 'bandpass', 1600, F, { to: 400 }); }
    if (n === 'boost') { this.nz(t, .7, .55, 'bandpass', 300, F, { to: 5200, a: .08 }); this.osc('sawtooth', 90, t, .6, .3, F, { to: 420, lp: 2400, lp2: 700 }); }
    if (n === 'power') [0, 4, 7, 12, 16].forEach((m, i) => this.osc('square', h(72 + m), t + i * .045, .2, .11, F, { send: this.del }));
    if (n === 'check') [[0, 0], [7, .09], [12, .18], [16, .27], [19, .36], [24, .45]].forEach(([m, d]) => { for (const e of [-8, 8]) this.osc('sawtooth', h(69 + m), t + d, .5, .1, F, { det: e, lp: 5000, lp2: 900, send: this.rev }); });
    if (n === 'jump') this.osc('sine', 260, t, .45, .35, F, { to: 900 });
    if (n === 'land') { this.osc('sine', 120, t, .2, .7, F, { to: 40 }); this.nz(t, .12, .3, 'lowpass', 900, F); }
    if (n === 'tick') this.osc('square', 880, t, .09, .13, F);
    if (n === 'count') this.osc('square', 440, t, .16, .18, F); if (n === 'go') { this.osc('square', 880, t, .5, .2, F, { send: this.rev }); this.nz(t, .5, .3, 'highpass', 2000, F); }
    if (n === 'over') [12, 7, 3, 0].forEach((m, i) => this.osc('sawtooth', h(57 + m), t + i * .17, .5, .18, F, { lp: 1800, lp2: 300, send: this.rev }));
    if (n === 'ui') this.osc('triangle', 660, t, .07, .18, F); if (n === 'no') this.osc('square', 150, t, .16, .16, F);
    if (n === 'buy') [0, 4, 7, 11, 14, 19].forEach((m, i) => this.osc('triangle', h(69 + m), t + i * .06, .35, .2, F, { send: this.del }));
  },
};
