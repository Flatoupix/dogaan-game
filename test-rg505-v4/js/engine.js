// Rendu : route courbée, décor instancié, ciel, puis encrage manga.
// Repère : la voiture du joueur est à z = 0, la route file vers -z. "s" = distance parcourue en mètres.
'use strict';
THREE.ColorManagement.enabled = false;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------------------------------------------------------------- Ambiances
// Manga noir : encre noire, papier blanc, une seule couleur, le rouge. c = haut, milieu, horizon, soleil x2, sol, néons x2
const ZONES = [
  { name: 'Côte néon',       amp: 0,  sky: 0, props: 'palm',    c: '080808 6b6b6b dbdbdb ffffff f2f2f2 0d0d0d ffffff cccccc' },
  { name: 'Mégapole',        amp: 0,  sky: 0, props: 'tower',   c: '080808 383838 a8a8a8 ffffff f2f2f2 080808 ffffff 999999' },
  { name: 'Canyon magenta',  amp: 34, sky: 0, props: 'crystal', c: '0d0d0d 737373 e6e6e6 ffffff f2f2f2 4a4a4a ffffff b2b2b2' },
  { name: 'Hypertunnel',     amp: 5,  sky: 3, props: 'ring',    c: '080808 5c5c5c e6e6e6 ffffff f2f2f2 080808 ffffff b2b2b2' },
  { name: 'Aurore boréale',  amp: 24, sky: 1, props: 'crystal', c: '080808 666666 c8c8c8 ffffff f2f2f2 1a1a1a ffffff b2b2b2' },
  { name: 'Soleil noir',     amp: 14, sky: 2, props: 'tower',   c: '080808 3c3c3c b8b8b8 ffffff ffffff 0d0d0d ffffff 999999' },
  { name: 'Égouts',          amp: 0,  sky: 0, props: 'sewer',   c: '0a0a0a 505050 0a0a0a ffffff e0e0e0 0c0c0c ffffff 808080' },
  { name: 'Astéroïdes',      amp: 0,  sky: 0, props: 'space',   c: '050505 3a3a3a 6a6a6a f4f4f4 a0a0a0 050505 ffffff c8c8c8' },
].map(({ c, ...z }) => { c.split(' ').forEach((v, i) => z[['top', 'mid', 'hor', 'sunA', 'sunB', 'ground', 'neon', 'neon2'][i]] = hex('#' + v)); return z; });

// ---------------------------------------------------------------- Géométries
class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.wheels = []; }
  tagWheel(from, y, z, r) { this.wheels.push([from, this.p.length / 3, y, z, r]); }
  tri(a, b, c, col, o = {}) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1; n = n.map(x => x / l);
    const e = o.e || 0, ev = o.ev || [e, e, e];
    [a, b, c].forEach((q, i) => { this.p.push(...q); this.n.push(...n); this.c.push(...col); this.k.push(ev[i], o.t || 0, o.k || 0); });
  }
  quad(a, b, c, d, col, o = {}) {
    const ev = o.ev;
    this.tri(a, b, c, col, ev ? { ...o, ev: [ev[0], ev[1], ev[2]] } : o);
    this.tri(a, c, d, col, ev ? { ...o, ev: [ev[0], ev[2], ev[3]] } : o);
  }
  // Boîte centrée en x/z, posée en y. o.tx / o.tz = resserrement du sommet
  box(x, y, z, w, h, d, col, o = {}) {
    const a = w / 2, b = d / 2, tx = a * (o.tx ?? 1), tz = b * (o.tz ?? 1), sz = o.sz || 0;
    const P = [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b], [x - tx, y + h, z - tz + sz], [x + tx, y + h, z - tz + sz], [x + tx, y + h, z + tz + sz], [x - tx, y + h, z + tz + sz]];
    [[3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4], [7, 6, 5, 4], [0, 1, 2, 3]].forEach(f => this.quad(P[f[0]], P[f[1]], P[f[2]], P[f[3]], col, o));
  }
  // Carrosserie : sections successives {z, pts:[[x,y]...]} (demi-profil, mis en miroir)
  loft(secs, col, o = {}) {
    const full = secs.map(s => [...s.pts.map(([x, y]) => [x, y, s.z]), ...s.pts.slice().reverse().map(([x, y]) => [-x, y, s.z])]);
    const N = full[0].length;
    for (let i = 0; i < full.length - 1; i++) for (let j = 0; j < N; j++) { const k = (j + 1) % N; this.quad(full[i][j], full[i][k], full[i + 1][k], full[i + 1][j], col, o); }
    for (const f of [full[0], full[full.length - 1]]) for (let j = 1; j < N - 1; j++) this.tri(f[0], f[j], f[j + 1], col, o);
  }
  wheel(x, y, z, r, w, rim, t = 0) {
    const from = this.p.length / 3, n = 14;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, A = [Math.sin(a) * r + y, Math.cos(a) * r + z], B = [Math.sin(b) * r + y, Math.cos(b) * r + z];
      this.quad([x - w / 2, ...A], [x + w / 2, ...A], [x + w / 2, ...B], [x - w / 2, ...B], [.03, .03, .05]);
      for (const s of [-1, 1]) {
        const X = x + s * w / 2, m = (q, f) => [X + s * .005, (q[0] - y) * f + y, (q[1] - z) * f + z];
        this.quad([X, ...A], [X, ...B], m(B, .74), m(A, .74), [.03, .03, .05]);
        this.quad(m(A, .74), m(B, .74), m(B, .6), m(A, .6), rim, { e: 1, t });
        this.tri(m(A, .6), m(B, .6), [X, y, z], [.06, .06, .1]);
      }
    }
    this.tagWheel(from,y,z,r);
  }
  // Normales lissées, sauf aux arêtes vives
  smooth() {
    const M = new Map(), out = new Array(this.n.length), key = i => `${this.p[i].toFixed(3)},${this.p[i + 1].toFixed(3)},${this.p[i + 2].toFixed(3)}`;
    for (let i = 0; i < this.p.length; i += 3) { const k = key(i); M.has(k) ? M.get(k).push(i) : M.set(k, [i]); }
    for (const L of M.values()) for (const i of L) { let x = 0, y = 0, z = 0; for (const j of L) { const d = this.n[i] * this.n[j] + this.n[i + 1] * this.n[j + 1] + this.n[i + 2] * this.n[j + 2]; if (Math.abs(d) > .55) { const q = Math.sign(d); x += this.n[j] * q; y += this.n[j + 1] * q; z += this.n[j + 2] * q; } } const l = Math.hypot(x, y, z) || 1; out[i] = x / l; out[i + 1] = y / l; out[i + 2] = z / l; }
    return out;
  }
  build() {
    const g = new THREE.InstancedBufferGeometry();
    const at = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    at('aSn', this.smooth(), 3); at('position', this.p, 3); at('normal', this.n, 3); at('color', this.c, 3); at('aK', this.k, 3);
    const wheels = new Float32Array(this.p.length);
    for (const [from,to,y,z,r] of this.wheels) for (let i=from;i<to;i++) wheels.set([y,z,r],i*3);
    at('aWheel',wheels,3);
    return g;
  }
}

// ---------------------------------------------------------------- Shaders
const PATH_N = 65, PATH_STEP = 8;
const U = {
  uWheelTravel: { value: 0 }, uRider: { value: 0 },
  uPath: { value: Array.from({ length: PATH_N }, () => new THREE.Vector2()) }, uS: { value: 0 }, uT: { value: 0 }, uInk: { value: 0 },
  uAmp: { value: 0 }, uSky: { value: new THREE.Vector2() }, // relief du sol ; tunnel, éclipse
  uFk: { value: new THREE.Vector4(1e5, 8, 300, 0) }, // embranchement : distance de la porte, écart, longueur, décalage de la voie choisie
  uAsp: { value: new THREE.Vector2(1, 1) }, uHor: { value: new THREE.Vector2() }, uRoll: { value: 0 }, uHead: { value: 0 }, uCar: { value: new THREE.Vector2() }, uSp: { value: 0 },
};
// Écart latéral de chaque branche à la distance d devant la voiture (même formule côté shaders)
const forkW = d => { const f = U.uFk.value, u = clamp((d - f.x + f.z) / (f.z * .75), 0, 1); return f.y * u * u * (3 - 2 * u); };
const FORK = `
uniform vec4 uFk; float fw(float d){ float u=clamp((d-uFk.x+uFk.z)/(uFk.z*.75),0.,1.); return uFk.y*u*u*(3.-2.*u); }`;
const BEND = FORK + `
uniform vec2 uPath[${PATH_N}];
vec3 bend(vec3 p){ float d=clamp(-p.z,0.,${(PATH_N - 1) * PATH_STEP - 1}.)/${PATH_STEP}.; int i=int(d); p.xy+=mix(uPath[i],uPath[i+1],fract(d)); return p; }`;
const INST = `
uniform float uWheelTravel,uRider; attribute vec3 aWheel; attribute vec3 iP,iS,iR,iC; attribute float iD; attribute vec3 color; attribute vec3 aK; attribute vec3 aSn; varying vec3 vSn;
varying vec3 vC,vK,vN,vO,vI; varying float vD,vS;
mat3 rot(vec3 r){ vec3 s=sin(r),c=cos(r);
 return mat3(c.y,0.,-s.y, 0.,1.,0., s.y,0.,c.y)*mat3(1.,0.,0., 0.,c.x,s.x, 0.,-s.x,c.x)*mat3(c.z,s.z,0., -s.z,c.z,0., 0.,0.,1.); }
void main(){ vec3 lp=position, ln=normal, ls=aSn; if(uWheelTravel>0. && aWheel.z>0. || aWheel.z<0.){ float a=aWheel.z<0.?-aWheel.z*uRider:-uWheelTravel/aWheel.z, c=cos(a), s=sin(a); mat2 W=mat2(c,s,-s,c); lp.yz=aWheel.xy+W*(lp.yz-aWheel.xy); ln.yz=W*ln.yz; ls.yz=W*ls.yz; }
 if(iD>1.){ float k=iD-1., f=clamp((-lp.z-.1)/2.2,0.,1.); // épave : roues avant et aileron arrachés, avant écrasé ; le pilote (aWheel.z<0) reste entier
  if(aWheel.z>0. && aWheel.y<0. || aWheel.z==0. && lp.y>.93 && lp.z>1.6) lp=vec3(0.,.5,1.);
  else if(aWheel.z==0.) lp+=k*f*vec3(.16*sin(lp.z*9.)+.1*lp.x,.2*sin(lp.x*5.+lp.z*6.)+.14*f,.95+.28*sin(lp.x*4.+1.)); }
 vO=lp*iS; mat3 R=rot(iR); vec3 p=R*vO+iP; vec3 is=sign(iS+1e-6)*max(abs(iS),vec3(.001)); vN=R*normalize(ln/is); vSn=R*normalize(ls/is);
 vD=-p.z; vC=color; vK=aK; vI=iC; vS=iD; gl_Position=projectionMatrix*viewMatrix*vec4(bend(p),1.); }`;

const solidMat = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide, vertexShader: BEND + INST,
  fragmentShader: `
varying vec3 vC,vK,vN,vO,vI,vSn; varying float vD,vS; uniform float uInk; uniform vec2 uSky;
float lum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
  vec3 base=mix(vC,vI,vK.y); float e=vK.x;
  // Le rôle du modèle commande la couleur, jamais la teinte de sa peinture.
  vec3 ink=vec3(0.), paper=vec3(1.), accent=vec3(1.,0.,0.);
  vec3 paint=ink;
  float mask=uInk>.9?1.:uInk>.4?.5:0.;
  float x=abs(vO.x), y=vO.y, z=vO.z;
  if(uInk>.9){
    paint=max(base.r,max(base.g,base.b))>.13?paper:ink;
    if(e>.2 || vK.z>7.5) paint=accent;
    if(vK.z>3.5 && vK.z<5.5){
      bool shell=vK.z<4.5;
      bool roof=y>1.04 && abs(z-.14)<.43+.15*x*x;
      if(shell || roof || (x>.61 && abs(z-.14)<.045)){
        paint=x>.045 && x<.242?accent:paper;
        if(y<.32 || (z>2.17 && (abs(y-.51)<.009 || abs(y-.782)<.009))) paint=ink;
      } else paint=ink;
    }
    // Fureur ou DOGAAN (couleur d'instance rouge) : carrosserie orange, bandes blanches ; feux et jantes gardent leur couleur
    if(vI.g<.5 && vK.z>1.5 && vK.z<7.5) paint=paint==paper?accent:paint==accent?paper:ink;
  } else if(uInk>.65) paint=accent;
  else if(uInk>.55) paint=uInk<.595 && vK.y<.5?ink:e>.2?accent:paper;
  else if(uInk>.53) paint=dot(normalize(vSn),vec3(-.6,.7,.4))>-.25?paper:ink;
  else if(uInk>.46){
    paint=vK.y>.5 || lum(base)>.14?paper:ink;
    if(e>.2) paint=uInk>.51 && e<.7?accent:uInk>.51 && e<.9?paper:ink;
    if(vK.z>2.5) {
      bool roof=y>1.13 && abs(z-.16)<.53;
      bool pillar=x>.61 && abs(z-.18)<.055;
      paint=roof || pillar || y<.81?paper:ink;
    } else if(vK.z>1.5 && (y<.29 || abs(y-.48)<.014 || (x>.83 && abs(z-.1)<.016))) paint=ink;
  } else if(uInk>.4) paint=paper;
  else if(vK.z>.5 && vK.z<1.5){
    float side=step(.5,abs(n.x));
    vec2 pane=(side>.5?vO.zy:vO.xy)/vec2(3.2,4.4);
    vec2 f=abs(fract(pane)-.5);
    float group=h21(floor(pane*.5)+floor(vS*256.));
    bool window=abs(n.y)<.5 && f.x<.31 && f.y<.28 && group>.46+smoothstep(46.,104.,vD);
    paint=vec3(window?1.-side:side);
  } else if(vK.z>6.5) paint=dot(n,vec3(-.7,.5,.4))>.45?paper:ink;
  else if(e>.2 || uSky.x>.5) paint=paper;
  gl_FragColor=vec4(paint,mask);
}` });
const addMat = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide, vertexShader: BEND + INST, transparent: true, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  fragmentShader: `
varying vec3 vK,vO,vI; varying float vS;
void main(){
  if(vS< -1.5){ // Onde de choc
    if(vK.x<.83) discard;
    gl_FragColor=vec4(1.); return;
  }
  if(vS<0.){ // Bouclier : ne garder que le liseré au sol.
    if(vO.y>.09) discard;
    gl_FragColor=vec4(1.); return;
  }
  if(vK.x<.12 || vS<.45) discard;
  gl_FragColor=vec4(vI.r>vI.b?vec3(1.,0.,0.):vec3(1.),1.);
}` });
// Ombres douces : assombrissent la route au lieu d'ajouter de la lumière
const shadowMat = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: BEND + INST, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  fragmentShader: `varying vec3 vK; varying float vS; void main(){ float a=vK.x;
  gl_FragColor=vec4(0.,0.,0.,step(.22,a));
}` });
// Façade (#56), réglages et repère ; les règles sont dans js/game.js
// from, pick = place après la porte ; ramp = longueur du tremplin ; time = durée visée sur la façade (s) ; edge = où le tremplin prend la voiture ; x = plan de la façade ; mid, h = milieu du tremplin et du passage ; w = marge pour monter et descendre
// slow = part de vitesse du temps perdue au milieu de la bascule et du saut ; up, g, land = élan (m/s), gravité et point de chute du retour ; hit = longueur de route soufflée à l'atterrissage ; v = vitesse gagnée (turbo, Fureur et plaque réunis), len = façade en mètres, wave = secondes par ondulation des éclats ; jam = début du bouchon après le mur, jamMin et jamMax = sa longueur selon la place
const WALL = { from: 240, pick: 40, ramp: 60, v: 102, len: 480, wave: 2.4, edge: 5.2, x: 13.6, mid: 8.6, h: 7.5, w: 4, slow: .6, up: 8, g: 27, land: 5, hit: 60, jam: 140, jamMin: 330, jamMax: 520, pts: 1500 };
// Repère du passage : k = 0 à plat sur la route, 1 sur la façade. Dans ce repère, x traverse la voie et y s'écarte de la paroi. p, w = nez levé et cap, pour épouser la pente du tremplin.
function wallAt(q, k) { const m = k * k * k * (k * (6 * k - 15) + 10), d = 30 * k * k * (1 - k) * (1 - k) / WALL.ramp; return { x: q * lerp(WALL.mid, WALL.x, m), y: WALL.h * m, a: q * m * Math.PI / 2, p: Math.atan(WALL.h * d), w: -q * Math.atan((WALL.x - WALL.mid) * d) }; }
// Retour : saut depuis la hauteur y0, trois quarts de tonneau, puis la route. t = temps depuis le mur
const leapT = y0 => (WALL.up + Math.sqrt(WALL.up * WALL.up + 2 * WALL.g * y0)) / WALL.g;
function leapAt(q, y0, t) { const u = clamp(t / leapT(y0), 0, 1), e = u * u * (3 - 2 * u); return { x: q * lerp(WALL.x, WALL.land, u), y: Math.max(0, y0 + WALL.up * t - WALL.g * t * t / 2), a: q * Math.PI / 2 * (1 + 3 * e), p: clamp((WALL.up - WALL.g * t) * .018, -.3, .2), w: 0 }; }
const POSE = { at: null }; // repère de la façade : tant qu'il est posé, tout ce qu'on ajoute y est tourné
class Pool {
  constructor(geo, max, mat = solidMat, far = false) {
    this.far = far; // le décor lointain reste visible au-delà de la porte
    this.g = geo.build(); this.max = max; this.n = 0; this.a = {};
    for (const [k, s] of [['iP', 3], ['iS', 3], ['iR', 3], ['iC', 3], ['iD', 1]]) { const b = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); b.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(k, b); this.a[k] = b; }
    this.m = new THREE.Mesh(this.g, mat); this.m.frustumCulled = false; this.m.renderOrder = mat === addMat ? 5 : mat === shadowMat ? 3 : 1; scene.add(this.m);
  }
  begin() { this.n = 0; }
  add(x, y, z, sx, sy, sz, rx, ry, rz, c, d = 1) {
    const F = POSE.at; if (F) { const u = x, c_ = Math.cos(F.a), s_ = Math.sin(F.a); x = F.x + u * c_ - y * s_ + z * F.w; y = F.y + u * s_ + y * c_ - z * F.p; rx += F.p; ry += F.w; rz += F.a; }
    if (this.n >= this.max || !this.far && -z > U.uFk.value.x + 1) return; x += Math.sign(x) * forkW(-z) - U.uFk.value.w; const i = this.n++, j = i * 3, a = this.a;
    a.iP.array[j] = x; a.iP.array[j + 1] = y; a.iP.array[j + 2] = z; a.iS.array[j] = sx; a.iS.array[j + 1] = sy; a.iS.array[j + 2] = sz;
    a.iR.array[j] = rx; a.iR.array[j + 1] = ry; a.iR.array[j + 2] = rz; a.iC.array[j] = c[0]; a.iC.array[j + 1] = c[1]; a.iC.array[j + 2] = c[2]; a.iD.array[i] = d;
  }
  end() {
    this.g.instanceCount = this.n; this.m.visible = this.n > 0;
    // Les pools vides ne sont pas dessinés. Ne transfère que la plage réellement utilisée.
    if (!this.n) return;
    for (const k in this.a) {
      const attr=this.a[k], count=this.n*attr.itemSize;
      if (typeof attr.clearUpdateRanges === 'function' && typeof attr.addUpdateRange === 'function') {attr.clearUpdateRanges();attr.addUpdateRange(0,count);}
      else if (attr.updateRange) {attr.updateRange.offset=0;attr.updateRange.count=count;}
      attr.needsUpdate=true;
    }
  }
}

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, .3, 900);

// ---- Ciel : trame, nuages, soleil ou éclipse ; planète à anneaux dans l'espace
const skyMat = new THREE.ShaderMaterial({
  uniforms: U, depthTest: false, depthWrite: false,
  vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=vec4(position.xy,1.,1.); }`,
  fragmentShader: `
varying vec2 vP; uniform vec2 uAsp,uHor,uSky; uniform float uRoll,uHead,uSp,uT;
float rh(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float rn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(rh(i),rh(i+vec2(1,0)),f.x),mix(rh(i+vec2(0,1)),rh(i+vec2(1,1)),f.x),f.y); }
float rf(vec2 p){ return rn(p)*.5+rn(p*2.03+7.)*.26+rn(p*4.1+3.)*.14+rn(p*8.2+5.)*.1; }
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  vec2 p=(vP-uHor)*uAsp; float c=cos(uRoll),s=sin(uRoll); p=mat2(c,-s,s,c)*p;
  vec2 sun=p-vec2(-.075,.23);
  float tone=.48;
  if(uSp>.5){
    vec2 q=mat2(.94,-.34,.34,.94)*(p-vec2(.105,.265));
    float r=length(q), ring=length(q*vec2(1.,4.6));
    vec2 cell=p*24.;
    tone=h2(floor(cell))>.88 && length(fract(cell)-.5)<.036?1.:0.;
    if(r<.165) tone=q.y<-.065 || abs(q.y-.05)<.022?.48:1.;
    if((q.y<0. || r>.165) && ring>.205 && ring<.37)
      tone=ring<.22 || (ring>.32 && ring<.34)?0.:ring<.29?1.:.48;
  } else {
    vec2 cloud=vec2((p.x+uHead)*1.7+uT*.006,p.y*7.);
    if(p.y>.05 && rf(cloud)>.57) tone=0.;
    if(length(sun)<.205+.04*uSky.y) tone=1.;
    if(p.y<.015) tone=0.;
  }
  gl_FragColor=vec4(vec3(tone),0.);
}` });
{ const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat); m.frustumCulled = false; m.renderOrder = -10; scene.add(m); }

const world = []; // sol et route, masqués dans les égouts
// ---- Sol : grille façon terrain filaire
const CELL = 8;
{
  const cols = [], pos = [], idx = []; for (let i = -34; i <= 34; i++) cols.push(i * CELL);
  const R0 = -4, R1 = 63, w = cols.length;
  for (let r = R0; r <= R1; r++) for (const x of cols) pos.push(x, 0, r);
  for (let r = 0; r < R1 - R0; r++) for (let c = 0; c < w - 1; c++) { const a = r * w + c; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide,
    vertexShader: BEND + `
uniform float uS,uAmp; varying vec2 vG; varying float vD; varying vec3 vB;
float h(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
void main(){ float row=floor(uS/${CELL}.)+position.z, cx=position.x/${CELL}.; float k=mod(row,100.);
  float d0=position.z*8.-mod(uS,8.), a=smoothstep(16.,95.,abs(position.x)-fw(d0)); float n=h(vec2(cx+40.,k)); float n2=h(vec2(floor(cx/3.)+90.,floor(k/4.)));
  float vH=uAmp*a*(.25*n+.95*n*n2+.35*n2);
  vec3 p=vec3(position.x-uFk.w,vH-.25,-(position.z*${CELL}.-mod(uS,${CELL}.)));
  vG=vec2(cx,position.z); vD=-p.z; vB=bend(p); gl_Position=projectionMatrix*viewMatrix*vec4(vB,1.); }`,
    fragmentShader: `uniform float uAmp;` + FORK + `
varying vec2 vG; varying float vD; varying vec3 vB;
void main(){ if(abs(vG.x)*8.<9.76+fw(vD)&&vD<uFk.x) discard; vec3 n=normalize(cross(dFdx(vB),dFdy(vB)));
  gl_FragColor=vec4(vec3(uAmp<1.?1.:step(.25,n.y)),0.);
}` }));
  m.frustumCulled = false; scene.add(m); world.push(m);
}

// ---- Route
{
  const prof = [[-10.5, -.3], [-10.3, .75], [-10, .75], [-9.7, 0], [-5, 0], [-1, 0], [-.8, .7], [-.5, .7], [-.01, .05], [.01, .05], [.5, .7], [.8, .7], [1, 0], [5, 0], [9.7, 0], [10, .75], [10.3, .75], [10.5, -.3]];
  const pos = [], idx = [], w = prof.length, R = 130;
  for (let r = 0; r <= R; r++) { const z = r < 8 ? 28 - r * 4 : -Math.pow((r - 7) / (R - 7), 1.35) * 505; for (const [x, y] of prof) pos.push(x, y, z); }
  for (let r = 0; r < R; r++) for (let c = 0; c < w - 1; c++) { const a = r * w + c; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide,
    vertexShader: BEND + `uniform float uS; varying vec3 vL; varying float vD,vF; void main(){ vD=-position.z; vF=fw(vD); vec3 p=position; if(abs(p.x)<.9) p.y*=min(vF*.6,1.); vL=vec3(p.xy,mod(uS,960.)-p.z); p.x+=sign(p.x)*vF-uFk.w; gl_Position=projectionMatrix*viewMatrix*vec4(bend(p),1.); }`,
    fragmentShader: FORK + `
varying vec3 vL; varying float vD,vF;
float line(float x,float c,float w){ float f=fwidth(x); return smoothstep(w+f,w,abs(x-c))*clamp(w*2./max(f,1e-4),0.,1.); }
void main(){ if(vD>uFk.x) discard; float x=vL.x,s=vL.z;
  float dash=smoothstep(.0,.04,fract(s/16.))*smoothstep(.46,.42,fract(s/16.)); dash=mix(dash,.42,smoothstep(120.,260.,vD));
  float l=max(line(x,-4.7,.1),line(x,4.7,.1))*dash; l=max(l,line(x,0.,.1)*dash*step(vF,.02));
  float ed=max(line(x,-9.35,.13),line(x,9.35,.13));
  float mark=max(ed,l*(1.-smoothstep(70.,145.,vD)));
  if(abs(x)>9.7 || (smoothstep(.02,.5,vF)>.4 && abs(x)<.98)) mark=step(.42,vL.y);
  gl_FragColor=vec4(vec3(step(.45,mark)),0.);
}` }));
  m.frustumCulled = false; m.renderOrder = 0; scene.add(m); world.push(m);
}
// ---- Égouts : deux demi-voûtes jointives et un séparateur continu, jamais une fente vers l'autre branche.
let tunnel, tunnelCap;
{
  const prof = [[0, 0, 0], [-1, 0, 0], [-7.6, 0, 0], [-8.7, -.12, 0], [-9.3, .5, 1], [-10.3, 1.6, 1], [-10.5, 4.6, 1], [-8.8, 7.4, 1], [-4.6, 9.1, 1], [0, 9.5, 1]];
  // q est explicite aux arêtes x=0 : sign(x) y perdrait le décalage quand les branches s'écartent.
  const pos = [], idx = [], aq = [], at = [], R = 118;
  const strip = (P) => {
    const w0=pos.length/3, n=P.length;
    for (let r=0;r<=R;r++) {
      const z=r<6 ? 24-r*4 : -Math.pow((r-6)/(R-6),1.35)*505;
      for (const [x,y,t,q] of P) { pos.push(x,y,z); aq.push(q); at.push(t); }
    }
    for (let c=0;c<n-1;c++) for (let r=0;r<R;r++) { const a=w0+r*n+c,b=a+n; idx.push(a,a+1,b,a+1,b+1,b); }
  };
  for (const q of [-1,1]) {
    strip(prof.map(([x,y,t])=>[-q*x,y,t,q]));
    // La paroi intérieure relie exactement le sol et la voûte, du même côté que sa branche.
    strip([[0,0,2,q],[0,9.5,2,q]]);
  }
  // Fermeture horizontale de la masse centrale. Les quatre surfaces se recouvrent aux arêtes, même en courbe.
  strip([[0,0,2,-1],[0,0,2,1]]);
  strip([[0,9.5,2,-1],[0,9.5,2,1]]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aQ',new THREE.Float32BufferAttribute(aq,1));g.setAttribute('aT',new THREE.Float32BufferAttribute(at,1));g.setIndex(idx);
  tunnel = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: BEND + `uniform float uS; attribute float aT,aQ; varying vec3 vL; varying float vD,vF,vT; void main(){ vD=-position.z; vF=fw(vD); vec3 p=position; vT=aT; vL=vec3(p.xy,mod(uS,960.)-p.z); p.x+=aQ*vF-uFk.w; gl_Position=projectionMatrix*viewMatrix*vec4(bend(p),1.); }`,
    fragmentShader: `
varying vec3 vL; varying float vD,vF,vT;
void main(){ float s=vL.z;
  if(vT>1.5 && vF<.015) discard; // pas de mur invisible dans le tunnel encore commun
  float ax=abs(vL.x);
  float lane=max(step(abs(ax-4.7),.12),step(ax,.12)*step(vF,.02));
  float mark=max(step(7.5,ax),lane*step(fract(s/12.),.5)*(1.-smoothstep(60.,120.,vD)));
  if(vT>.02){
    float span=abs(fract(s/16.+.5)-.5);
    bool rib=span<.036 && vD<145.;
    bool light=vT<1.5 && span>.31 && abs(vL.y-5.2)<.32;
    mark=rib || light || vL.y<1. || abs(vL.y-7.4)<.085?1.:0.;
  }
  gl_FragColor=vec4(vec3(step(.5,mark)),0.);
}` }));
  tunnel.frustumCulled = false; tunnel.visible = false; scene.add(tunnel);
  // Les portails transparents sont devant un tympan opaque : même les angles hors de leur ouverture sont fermés.
  // Pas d'objet ajouté sur la chaussée, le tympan est exactement au changement de salle.
  tunnelCap = new THREE.Mesh(new THREE.PlaneGeometry(1,10.1),new THREE.ShaderMaterial({uniforms:U,side:THREE.DoubleSide,
    vertexShader:BEND+`varying vec2 vU;void main(){vU=uv;vec4 p=modelMatrix*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*vec4(bend(p.xyz),1.);}`,
    fragmentShader:`varying vec2 vU;void main(){float stripe=step(.93,vU.y);gl_FragColor=vec4(vec3(stripe),0.);}`}));
  tunnelCap.frustumCulled=false;tunnelCap.visible=false;scene.add(tunnelCap);
}
// ---------------------------------------------------------------- Voitures du garage
const CARS = [
  { id: 'vx', name: 'Vector 84', price: 0, wing: 1, speed: 1,    grip: 1,    turbo: 1,    desc: 'Équilibrée, idéale pour débuter' },
  { id: 'mi', name: 'Mirage',    price: 400,  wing: 0, speed: 1.01, grip: 1.25, turbo: 1,    desc: 'Vive comme une lame dans le trafic' },
  { id: 'ro', name: 'Rouge 9',   price: 1100, wing: 2, speed: 1.07, grip: 1,    turbo: 1.1,  desc: 'Très rapide en ligne droite' },
  { id: 'fa', name: 'Fantôme',   price: 2400, wing: 0, speed: 1.05, grip: 1.15, turbo: 1.45, desc: 'Les frôlements rechargent bien plus' },
  { id: 'so', name: 'Solaris',   price: 5000, wing: 2, speed: 1.12, grip: 1.25, turbo: 1.35, desc: 'La machine ultime' },
  { id: 'ron', moto: true, name: 'Ronin', price: 0, speed: 1.02, grip: 1.3, turbo: 1.1, desc: 'Moto. Points ×2, se faufile partout' },
  { id: 'kit', moto: true, name: 'Kitsune', price: 3200, speed: 1.1, grip: 1.45, turbo: 1.35, desc: 'Moto vive. Points ×2, se faufile partout' },
];
// Anneaux dans le plan XY, parcourus dans le sens direct.
// Les permutations cycliques permettent aussi de balayer selon X ou Y.
function mangaShell(g, n, steps, power, point, color, opt = {}) {
  const pow = x => Math.abs(x) < 1e-10 ? 0 : Math.sign(x) * Math.pow(Math.abs(x), power);
  let prev;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, ring = [];
    for (let j = 0; j < n; j++) {
      const a = j * 2 * Math.PI / n;
      ring.push(point(t, pow(Math.cos(a)), pow(Math.sin(a)), a));
    }
    const center = point(t, 0, 0, 0);
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      if (prev) g.quad(prev[j], prev[k], ring[k], ring[j], color, opt);
      if (!i) g.tri(center, ring[k], ring[j], color, opt);
      if (i === steps) g.tri(center, ring[j], ring[k], color, opt);
    }
    prev = ring;
  }
}
const R_ = hex('#ff2440');
const inkDark = [.04,.05,.08], inkWhite = [1,1,1], inkPaint = { t:1, k:2 };
function mangaOval(g,x,y,z,w,h,d,c,o,n=12,p=.55) {
  mangaShell(g,n,d<.16?2:5,p,(t,u,v) => {
    const a = (t-.5)*3, r = d<.16 ? .88+.12*Math.cos(a) : Math.pow(Math.cos(a),p);
    return [x+w*u*r,y+h*v*r,z+d*Math.sign(a)*Math.pow(Math.abs(Math.sin(a)),p)];
  },c,o);
}
function mangaWheel(g,x,y,z,r,w,hero=false) {
  const from=g.p.length/3, side=Math.sign(x)||1, n=hero?28:12;
  mangaShell(g,n,hero?5:3,1,(t,u,v)=>{
    const R=r*(t===0 || t===1 ? .85 : 1);
    return [x+w*(t-.5),y+R*u,z+R*v];
  },inkDark);
  if (!hero) { g.tagWheel(from,y,z,r); return; }
  const X=x+side*(w/2+.006);
  for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n, b=a+side*2*Math.PI/n;
    const P=(q,f)=>[X,y+r*f*Math.cos(q),z+r*f*Math.sin(q)];
    g.quad(P(a,.73),P(b,.73),P(b,.62),P(a,.62),inkWhite);
    if(i%4===0) g.quad(P(a,.62),P(b,.62),P(b+.35*side,.12),P(a-.35*side,.12),inkWhite);
  }
  g.tagWheel(from,y,z,r);
}
function mangaCar(v, type=0) {
  const hero=!!v, g=new Geo(), paint=hero?{k:4}:inkPaint;
  // Courbe de Catmull-Rom : largeur, ceinture et bas de caisse.
  const profile=[[.78,.5,.31],[.99,.68,.2],[1.045,.76,.18],[.99,.76,.17],
    [1,.8,.17],[1.105,.9,.19],[1.12,.91,.23],[.96,.81,.34]];
  const spline=new THREE.CatmullRomCurve3(profile.map(p=>new THREE.Vector3(...p)),false,'catmullrom');
  mangaShell(g,hero?24:16,hero?26:12,.52,(t,u,b)=>{
    const {x:w,y:h,z:l}=spline.getPoint(t), z=(hero?-2.35:-2.1)+t*(hero?4.55:4.2);
    const arch=Math.exp(-Math.pow((Math.abs(z)-1.37)/.54,2));
    return [w*u*(hero?1:.89), l+(h-l)*(1+b)/2+.105*arch*u*u*Math.max(b,0),z];
  },inkWhite,paint);
  const end=hero?1.68:[1.65,1.81,1.94][type], start=hero?-1.28:[-1.22,-1.47,-1.3][type];
  mangaShell(g,hero?24:16,hero?17:10,.69,(t,u,b)=>{
    const q=Math.pow(Math.sin(Math.PI*t),hero ? .82 : type===2 ? .32 : type===1 ? .52 : .76);
    return [u*(.68+.13*q)*(1-.13*b),.72+.05*t+(b+1)*.5*(.08+q*(hero?.43:.52)),start+(end-start)*t];
  },inkDark,{k:hero?5:3});
  for(const s of [-1,1]) {
    for(const z of [-1,1]) mangaWheel(g,s*(hero?(z>0?.99:.94):.89),hero?.36:.33,z*(hero?1.38:1.25),hero?.38:.34,hero?.32:.24,hero);
  }
  if(!hero){
    mangaOval(g,0,.62,2.095,.84,.065,.04,R_,{e:1});
    return g;
  }
  mangaOval(g,0,.64,2.19,1,.145,.05,inkWhite,paint,20);
  mangaOval(g,0,.365,2.16,.83,.105,.065,inkWhite,paint);
  for(const s of [-1,1]){
    for(const x of [.58,.84]){
      mangaOval(g,s*x,.65,2.238,.112,.112,.022,inkDark,{},20,1);
      mangaOval(g,s*x,.65,2.259,.094,.094,.012,R_,{e:1},20,1);
      mangaOval(g,s*x,.658,2.273,.055,.055,.008,inkWhite,{k:8},16,1);
    }
    mangaOval(g,s*.3,.415,2.22,.128,.09,.055,inkWhite,{},16,1);
    mangaOval(g,s*.3,.415,2.27,.098,.064,.02,inkDark,{},16,1);
  }
  const H=v.wing===2?1.31:v.wing?1.17:1.05;
  for(const s of [-1,1]){
    mangaOval(g,s*.65,(H+.83)/2,1.9,.038,(H-.8)/2,.095,inkDark);
    mangaOval(g,s*1.065,H-.035,1.93,.031,.139,.176,inkWhite,{k:2},12,.85);
    mangaOval(g,s*.92,.875,-.62,.135,.028,.046,inkDark);
    mangaOval(g,s*1.06,.92,-.62,.127,.073,.085,inkWhite,{k:2},16,.91);
    mangaOval(g,s*1.06,.92,-.548,.101,.052,.022,inkDark,{},12,.91);
  }
  mangaShell(g,16,6,.68,(t,u,b)=>[
    2.14*(t-.5),H+.035*u,1.93+.156*b
  ],inkWhite,{k:2});
  return g;
}
// Tube galbé le long d'une courbe : pts = [x, y, z, demi-largeur, demi-épaisseur]
function mangaLimb(g,pts,c,o={},n=10,steps=7){
  const V=THREE.Vector3, C=new THREE.CatmullRomCurve3(pts.map(p=>new V(p[0],p[1],p[2])),false,'catmullrom');
  const S=new THREE.CatmullRomCurve3(pts.map(p=>new V(p[3],p[4]??p[3],0)),false,'catmullrom'), X=new V(1,0,0);
  mangaShell(g,n,steps,1,(t,u,v)=>{
    const q=C.getPoint(t), T=C.getTangent(t), r=S.getPoint(t), k=.45+.55*Math.pow(Math.sin(Math.PI*clamp(t,.0,1)),.4);
    const W=X.clone().addScaledVector(T,-T.x).normalize(), N=W.clone().cross(T);
    q.addScaledVector(W,r.x*k*u).addScaledVector(N,r.y*k*v);
    return [q.x,q.y,q.z];
  },c,o);
}
// Moto carénée et pilote couché dessus ; sans v, version allégée de la circulation
const RIDER=[1.13,.55]; // hanche du pilote (y, z), pivot du buste pendant un wheelie ; un rayon négatif dans aWheel marque le pilote
function mangaMoto(v){
  const hero=!!v, g=new Geo(), paint=hero?{k:2}:inkPaint, stripe={e:1,k:6}, n=hero?18:9, m=hero?12:7, l=hero?12:7, a=hero?8:4, fox=hero&&v.id==='kit';
  for(const s of hero?[-1,1]:[1]){ mangaWheel(g,s*.001,.42,1,.42,.3,hero); mangaWheel(g,s*.001,.42,-1.05,.42,.2,hero); }
  const hull=(prof,z0,z1,c,o,pw=.8)=>{
    const C=new THREE.CatmullRomCurve3(prof.map(q=>new THREE.Vector3(...q)),false,'catmullrom');
    mangaShell(g,n,m,pw,(t,u,b)=>{ const q=C.getPoint(t); return [q.x*u,q.z+(q.y-q.z)*(1+b)/2,z0+(z1-z0)*t]; },c,o);
  };
  hull([[.05,.84,.7],[.19,1.02,.5],[.27,1.1,.3],[.27,1.08,.22],[.22,1,.26],[.12,.9,.45]],-1.36,.42,inkWhite,paint);
  hull([[.13,.96,.8],[.2,1.05,.84],[.16,1.13,.98],[.04,1.22,1.15]],.28,fox?1.62:1.5,inkWhite,paint);
  mangaOval(g,0,1.18,-.84,.15,.15,.2,inkDark,{},n);
  mangaOval(g,0,1.05,1.36,.13,.045,.06,R_,{e:1},n);
  for(const s of [-1,1]){
    mangaLimb(g,[[s*.14,.42,1,.05],[s*.17,.4,.3,.07]],inkDark,{},a,3);
    mangaLimb(g,[[s*.13,.42,-1.05,.045],[s*.15,.98,-.76,.045]],inkDark,{},a,3);
    mangaLimb(g,[[s*.17,.3,.2,.06],[s*.24,.42,.8,.08],[s*.22,.6,1.36,.095]],hero?inkWhite:inkDark,hero?paint:{},l);
    if(hero){
      mangaOval(g,s*.22,.605,1.35,.06,.06,.05,inkDark,{},12,1);
      mangaOval(g,s*.262,.64,-.42,.022,.05,.5,R_,stripe,10,.9);
      mangaOval(g,s*.4,1.2,-.84,.07,.05,.06,inkWhite,paint);
    }
    // jambe repliée, botte, bras, gant
    mangaLimb(g,[[s*.15,1.08,.52,.12],[s*.35,.84,-.08,.115],[s*.27,.44,.4,.075]],inkDark,{},l);
    mangaOval(g,s*.27,.42,.42,.065,.07,.15,hero?inkWhite:inkDark,hero?paint:{},a+2);
    const arm=g.p.length/3;
    mangaLimb(g,[[s*.22,1.42,-.18,.1],[s*.43,1.2,-.34,.085],[s*.35,1.04,-.7,.055]],inkDark,{},l);
    if(hero) for(let i=arm;i<g.p.length/3;i++) g.wheels.push([i,i+1,...RIDER,-Math.min(1,Math.max(0,(g.p[i*3+1]-1.04)/.38))]); // l'épaule suit le buste, la main reste au guidon
    if(hero) mangaOval(g,s*.36,1.05,-.68,.06,.055,.07,inkWhite,paint);
  }
  mangaOval(g,0,1.1,.52,.23,.16,.2,inkDark,{},n);
  const torso=g.p.length/3;
  mangaLimb(g,[[0,1.13,.62,.19,.13],[0,1.38,.16,.29,.17],[0,1.47,-.34,.2,.13]],inkWhite,paint,n,m);
  mangaOval(g,0,1.67,-.38,.17,.19,.225,inkWhite,paint,n,.9);
  mangaOval(g,0,1.66,-.5,.15,.075,.125,inkDark,{},n);
  if(hero){
    for(const s of [-1,1]) mangaLimb(g,[[s*.075,1.27,.62,.034,.02],[s*.075,1.445,.4,.038,.02],[s*.075,1.575,.15,.04,.02],[s*.065,1.625,-.1,.036,.02],[s*.06,1.6,-.24,.03,.02]],R_,stripe,8,12);
    mangaOval(g,0,1.72,-.34,.035,.152,.215,R_,stripe,12,.9);
  }
  if(fox) for(const s of [-1,1]) mangaLimb(g,[[s*.1,1.78,-.34,.075,.05],[s*.135,1.9,-.33,.045,.035],[s*.155,2,-.32,.012]],inkWhite,paint,8,4); // Kitsune : le renard
  if(hero) g.tagWheel(torso,...RIDER,-1);
  return g;
}
function mangaTruck(gold){
  const g=new Geo();
  mangaOval(g,0,2,.9,1.2,1.25,3.1,gold?[1,.66,.08]:[.16,.17,.19],gold?{e:.62}:inkPaint,20,.23);
  mangaOval(g,0,1.6,-3.1,1.15,1.1,.8,inkWhite,inkPaint,16,.32);
  mangaOval(g,0,2.09,-3.19,1.16,.39,.735,inkDark,{k:3},12,.32);
  g.box(0,.35,.55,2.1,.45,6.9,inkDark);
  mangaOval(g,0,.88,4,1.08,.08,.05,R_,{e:1});
  for(const s of [-1,1]){
    for(const z of [-3,2,3.2]) mangaWheel(g,s, .45,z,.46,.34);
    if(!gold) g.box(s*.18,1.56,4.01,.065,.8,.05,inkDark);
    else for(const y of [1.35,1.85,2.35]){
      const a=[0,y+.42,4.025],b=[0,y+.24,4.025],c=[s*.68,y,4.025],d=[s*.68,y+.18,4.025];
      g.quad(...(s>0?[a,b,c,d]:[d,c,b,a]),inkWhite,{e:.75});
    }
  }
  return g;
}
function mangaPalm(){
  const g=new Geo();
  mangaShell(g,8,12,1,(t,u,v)=>[1.3*t*t+v*(.23-.12*t),8.4*t,u*(.23-.12*t)], [.29,.19,.19]);
  for(let i=0;i<11;i++){
    const a=i*2.4, c=Math.cos(a), s=Math.sin(a);
    mangaShell(g,6,12,1,(t,u,v)=>{
      const w=.025+.49*Math.sin(Math.PI*t), r=t*(3.4+i%3*.42);
      return [1.3+c*r+s*u*w,8.4+t*(4+i%4)-(6.8+i%3)*t*t+v*w*.21,s*r-c*u*w];
    },i%2?[.25,.39,.31]:[95/255,138/255,107/255],{k:6});
  }
  return g;
}
function mangaCrystal(){
  const g=new Geo();
  for(const [x,z,h,r,l] of [[0,0,9,1.5,.8],[1.7,.5,5.5,1,1.9],[-1.5,.7,4.5,.9,-1.6],[.4,1.6,3,.7,.4]]){
    mangaShell(g,7,3,1,(t,u,v,a)=>{
      const i=Math.round(t*3), w=r*[1.22,1.05,.86,.61][i]*(1+.17*Math.sin(3*a+h));
      const y=[0,.44,.78,.96][i]+t*(.09*u+.045*Math.sin(2*a+l));
      return [x+l*t*.64+w*v,h*y,z+w*u+.22*Math.sin(i+h)];
    },[.48,.33,.32],{t:.38,k:7});
  }
  return g;
}
function mangaRock(){
  const g=new Geo();
  mangaShell(g,16,12,1,(t,u,v,a)=>{
    const b=(t-.5)*3.05, r=Math.cos(b)*(1+.09*Math.sin(3*a+4*b)+.06*Math.cos(5*a-2*b));
    return [r*u+.08*Math.sin(4*b),r*v,Math.sin(b)];
  },inkWhite);
  return g;
}
const mangaPanel = () => { const g = new Geo(); mangaOval(g, 0, 0, 0, .68, .16, .75, inkDark); return g; }, mangaRim = () => { const g = new Geo(); mangaWheel(g, 0, 0, 0, .42, .32); return g; };
// Pièces arrachées au joueur dans un accident à très haute vitesse : capot à bandes orange, aileron
const hoodGeo = () => { const g = new Geo(); mangaOval(g, 0, 0, 0, .8, .06, .7, inkWhite); for (const s of [-1, 1]) mangaOval(g, s * .15, .02, 0, .1, .06, .69, R_, { e: 1 }); return g; }, wingGeo = () => { const g = new Geo(); mangaOval(g, 0, 0, 0, 1.07, .05, .18, inkWhite); for (const s of [-1, 1]) mangaOval(g, s * 1.07, 0, 0, .04, .15, .2, inkWhite); return g; };
// Véhicules spéciaux, obstacles et décor
function liftGeo() { // camion-tremplin : plateau incliné et cabine
  const g = new Geo(), w = 2.5, a = 6.5, b = -5, h = 3.3, c = [.07, .06, .16], f = z => .05 + h * (a - z) / (a - b); g.quad([-w, .05, a], [w, .05, a], [w, f(b), b], [-w, f(b), b], c, { k: 2 }); g.quad([-w, .3, b], [w, .3, b], [w, f(b), b], [-w, f(b), b], c);
  for (const s of [-1, 1]) { g.tri([s * w, .05, a], [s * w, f(b), b], [s * w, .3, b], c); g.quad([s * w, .1, a], [s * (w - .22), .1, a], [s * (w - .22), f(b) + .08, b], [s * w, f(b) + .08, b], [1, 1, 1], { t: 1, e: 1 }); for (const z of [-6.6, -3, 1]) g.wheel(s * 1.7, .5, z, .5, .4, [1, .8, .2]); }
  for (let i = 0; i < 5; i++) { const z = 4.8 - i * 2; for (const s of [-1, 1]) g.quad([0, f(z - .9) + .06, z - .9], [0, f(z - .2) + .06, z - .2], [s * 1.8, f(z + .8) + .06, z + .8], [s * 1.8, f(z + .1) + .06, z + .1], [1, .85, .2], { e: 1 }); }
  g.box(0, .5, -6.6, 2.7, 2.5, 2, [1, .55, .08], { k: 2, tz: .8, e: .25 }); for (const s of [-1, 1]) g.box(s * 2.2, .5, 6.3, .3, .22, .1, R_, { e: 1 }); return g; }
function holeGeo() { const g = new Geo(), n = 20; for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283, P = (q, r, y) => [Math.cos(q) * r, y, Math.sin(q) * r * 1.5]; g.tri([0, .05, 0], P(b, 3, .05), P(a, 3, .05), [0, 0, 0], { e: .9 }); g.quad(P(a, 3, .07), P(b, 3, .07), P(b, 3.45, .07), P(a, 3.45, .07), [1, 1, 1], { t: 1, e: 1 }); } return g; }
function blockGeo() { // barrage de béton rayé, large de deux mètres de chaque côté
  const g = new Geo(); g.box(0, 0, 0, 4.1, 2.1, 1.3, [.1, .11, .12], { tz: .6 }); for (let i = 0; i < 5; i++) { const x = -1.75 + i * .8; g.quad([x - .2, .35, .67], [x + .2, .35, .67], [x + .55, 1.75, .5], [x + .15, 1.75, .5], [1, .72, .1], { e: .85 }); } g.box(0, 2.1, 0, 4.1, .12, .5, [1, .16, .2], { e: 1 }); for (const s of [-1, 1]) g.box(s * 1.85, 2.2, 0, .3, .34, .3, [1, .3, .2], { e: 1 }); return g; }
function hangarGeo() { // camion-fusée : remorque ouverte à l'arrière, assez grande pour y entrer
  const g = new Geo(), c = [.09, .09, .16], n = [1, 1, 1], W = 2.75, H = 4.5; g.box(0, .02, 0, W * 2, .06, 17, [.05, .05, .09], { k: 2 }); for (const s of [-1, 1]) { g.box(s * W, .02, 0, .16, H, 17, c, { k: 2 }); for (const y of [.5, 2.4]) g.box(s * (W - .1), y, 0, .05, .1, 16.6, n, { t: 1, e: 1 }); g.box(s * (W + .1), 3.1, 0, .05, .5, 16.6, n, { t: 1, e: 1 }); for (const z of [-6, -3, 4, 6.5]) g.wheel(s * (W + .15), .5, z, .5, .3, [1, .8, .2]); }
  g.box(0, H, 0, W * 2 + .2, .14, 17, c, { k: 2 }); for (let i = 0; i < 5; i++) g.box(0, H - .1, 7 - i * 3.5, W * 2, .08, .18, n, { t: 1, e: 1 }); g.box(0, H + .1, 8.4, W * 2 + .3, .3, .2, [1, .35, .15], { e: 1 }); for (const s of [-1, 1]) g.box(s * (W + .05), .02, 8.45, .2, H + .1, .12, [1, .35, .15], { e: 1 });
  g.box(0, .02, -8.5, W * 2, H, .15, R_, { e: .5 }); g.box(0, .5, -10, 3.4, 3.4, 2.6, [.85, .88, .95], { k: 2, tz: .75 }); for (const s of [-1, 1]) { g.loft([{ z: 5, pts: [[.42, H + .5], [.42, H + 1.1]] }, { z: -4, pts: [[.42, H + .5], [.42, H + 1.1]] }, { z: -6, pts: [[.05, H + .75], [.05, H + .85]] }], [.9, .9, .95], { k: 2 }); break; } return g; }
function thrusterGeo() { // réacteur central et deux propulseurs latéraux
  const g = new Geo(), N = 12, tube = (x, y, secs) => { for (let j = 0; j < secs.length - 1; j++) for (let i = 0; i < N; i++) { const a = i / N * 6.283, b = (i + 1) / N * 6.283, [z0, r0, c, o] = secs[j], [z1, r1] = secs[j + 1], P = (q, r, z) => [x + Math.cos(q) * r, y + Math.sin(q) * r, z]; g.quad(P(a, r0, z0), P(b, r0, z0), P(b, r1, z1), P(a, r1, z1), c, o); } }, w = [.8, .84, .92], k = { k: 2 }, d = [.06, .06, .1], hot = [1, .6, .2];
  tube(0, 1.22, [[-.6, .06, hot, { e: .8 }], [-.2, .24, w, k], [.3, .34, w, k], [1.6, .34, [1, .35, .15], { e: .9 }], [1.72, .34, w, k], [2.1, .28, d, k], [2.55, .42, [.3, .3, .36], k], [2.5, .35, hot, { e: .7 }], [2.0, .12, d, {}]]);
  for (const s of [-1, 1]) { tube(s * 1.32, .72, [[-.7, .04, hot, { e: .8 }], [-.2, .24, w, k], [1.6, .27, [1, .35, .15], { e: .9 }], [1.7, .27, w, k], [2.1, .2, d, k], [2.5, .3, [.3, .3, .36], k], [2.45, .24, hot, { e: .7 }], [2.0, .08, d, {}]]); g.box(s * .95, .74, .7, .6, .08, .9, d, k); g.box(s * .55, 1.24, 1.5, .8, .06, .7, w, k); }
  g.box(0, 1.5, 1.6, .07, .55, .8, w, { k: 2, tz: .5, sz: .25 }); return g; }
function towerGeo() { const g = new Geo(); g.box(0, 0, 0, 1, 1, 1, [.035, .035, .1], { k: 1 }); g.box(0, 1, 0, 1.02, .008, 1.02, [1, 1, 1], { t: 1, e: 1 }); for (const s of [-1, 1]) g.box(s * .5, 0, .5, .025, 1, .025, [1, 1, 1], { t: 1, e: .9 }); g.box(0, 1, 0, .03, .16, .03, [1, 1, 1], { t: 1, e: .8 }); return g; }
function ringGeo() { const g = new Geo(), n = 8; for (let i = 0; i < n; i++) { const a = (i + .5) / n * 6.283, b = (i + 1.5) / n * 6.283, P = (q, r, z) => [Math.cos(q) * r, Math.sin(q) * r * .82, z]; g.quad(P(a, 14, .6), P(b, 14, .6), P(b, 15.4, .6), P(a, 15.4, .6), [.04, .05, .12]); g.quad(P(a, 13.7, .7), P(b, 13.7, .7), P(b, 14.05, .7), P(a, 14.05, .7), [1, 1, 1], { t: 1, e: 1 }); g.quad(P(a, 14, .6), P(b, 14, .6), P(b, 14, -2), P(a, 14, -2), [.05, .05, .14]); } return g; }
// La rotation ne doit jamais déplacer le centre d'un anneau ni réduire son ouverture.
function ringPose(w) {
  const y = 3.5;
  // Rayon inscrit conservateur de l'octogone intérieur elliptique (liseré inclus).
  const innerRadius = 13.7 * .82 * Math.cos(Math.PI / 8);
  // Demi-largeur de la route (profil jusqu'à 10,5), écart de bifurcation,
  // marge pour la profondeur de l'anneau et le bord inférieur de la chaussée.
  const scale = Math.max(1, (Math.hypot(10.5 + w + .2, y + .3) + .4) / innerRadius);
  return [y, scale, scale];
}
function poleGeo() { const g = new Geo(); g.box(0, 0, 0, .22, 7, .22, [.05, .04, .1]); g.box(-1.4, 6.9, 0, 3, .14, .3, [.05, .04, .1]); g.box(-1.9, 6.8, 0, 1.9, .1, .22, [1, 1, 1], { t: 1, e: 1 }); g.box(0, .8, .13, .1, 4.6, .03, [1, 1, 1], { t: 1, e: 1 }); return g; }
function postGeo() { const g = new Geo(); g.box(0, 0, 0, .16, 1.5, .16, [1, 1, 1], { t: 1, e: 1 }); return g; }
function orbGeo() { const g = new Geo(), t = [0, .42, 0], b = [0, -.42, 0]; for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283, c = (i + 1) / 4 * 6.283, A = [Math.cos(a) * .3, 0, Math.sin(a) * .3], B = [Math.cos(c) * .3, 0, Math.sin(c) * .3]; g.tri(A, B, t, [1, 1, 1], { t: .6, e: 1 }); g.tri(A, B, b, [1, 1, 1], { t: 1, e: .8 }); } return g; }
function rampGeo() { const g = new Geo(), w = 2.3, l = 9, h = 1.9, c = [.06, .05, .14]; g.quad([-w, .02, l / 2], [w, .02, l / 2], [w, h, -l / 2], [-w, h, -l / 2], c, { k: 2 }); for (const s of [-1, 1]) { g.tri([s * w, 0, l / 2], [s * w, h, -l / 2], [s * w, 0, -l / 2], c); g.quad([s * w, .06, l / 2], [s * (w - .16), .06, l / 2], [s * (w - .16), h + .05, -l / 2], [s * w, h + .05, -l / 2], [1, 1, 1], { t: 1, e: 1 }); }
  for (let i = 0; i < 4; i++) { const f = z => .06 + h * (l / 2 - z) / l, z = 3.2 - i * 2; for (const s of [-1, 1]) g.quad([0, f(z - .9), z - .9], [0, f(z - .3), z - .3], [s * 1.5, f(z + .6), z + .6], [s * 1.5, f(z), z], [1, 1, 1], { t: 1, e: .9 }); } return g; }
function sideGeo() { // tremplin de la façade : une bande qui se vrille de la route au mur, sur le repère de wallAt()
  const g = new Geo(), N = 24, w = 2, F = Array.from({ length: N + 1 }, (_, i) => wallAt(1, i / N)), P_ = (i, u, up = 0) => { const f = F[Math.min(N, i)], c = Math.cos(f.a), s = Math.sin(f.a); return [f.x + u * c - (up - .1) * s, f.y + u * s + (up - .1) * c, -Math.min(N, i) * WALL.ramp / N]; };
  for (let i = 0; i < N; i++) { g.quad(P_(i, -w), P_(i, w), P_(i + 1, w), P_(i + 1, -w), [.06, .05, .14], { k: 2 }); for (const s of [-1, 1]) g.quad(P_(i, s * w, .12), P_(i, s * (w - .5), .12), P_(i + 1, s * (w - .5), .12), P_(i + 1, s * w, .12), [1, 1, 1], { t: 1, e: 1 }); }
  for (let i = 0; i < N - 2; i += 4) for (const s of [-1, 1]) g.quad(P_(i, s * 1.4, .12), P_(i + 1, s * 1.4, .12), P_(i + 2, 0, .12), P_(i + 1, 0, .12), [1, 1, 1], { t: 1, e: 1 }); return g; }
function padGeo() { const g = new Geo(); for (let i = 0; i < 4; i++) { const z = 3.4 - i * 2.2; for (const s of [-1, 1]) g.quad([0, .05, z - 1.4], [0, .05, z - .5], [s * 1.7, .05, z + .7], [s * 1.7, .05, z - .2], [1, 1, 1], { t: 1, e: 1 }); } return g; }
function boardGeo() { const g = new Geo(); g.box(0, 0, 0, .5, 7, .5, [.05, .04, .1]); g.box(0, 6.6, 0, 8.6, 4.6, .3, [.03, .03, .08]); for (const [x, y, w, h] of [[0, 6.55, 8.7, .12], [0, 11.1, 8.7, .12], [-4.3, 6.6, .12, 4.6], [4.3, 6.6, .12, 4.6]]) g.box(x, y, .18, w, h, .1, [1, 1, 1], { t: 1, e: 1 });
  for (let i = 0; i < 4; i++) { const x = -2.4 + i * 1.6; g.quad([x - .7, 7.4, .2], [x, 7.4, .2], [x + .9, 8.85, .2], [x + .2, 8.85, .2], [1, .85, .3], { e: .9 }); g.quad([x + .2, 8.85, .2], [x + .9, 8.85, .2], [x, 10.3, .2], [x - .7, 10.3, .2], [1, .85, .3], { e: .9 }); } return g; }
function turnGeo() { const g = new Geo(); for (const x of [-.5, .05]) for (const s of [-1, 1]) g.quad([x, s * .5, 0], [x + .22, s * .5, 0], [x + .5, 0, 0], [x + .28, 0, 0], [1, 1, 1], { e: 1 }); return g; } // clignotant : double chevron debout, pointe vers +x
// Disque dégradé : les ombres
function haloGeo() { const g = new Geo(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, b = (i + 1) / 16 * 6.283; g.tri([0, 0, 0], [Math.cos(a), 0, Math.sin(a)], [Math.cos(b), 0, Math.sin(b)], [1, 1, 1], { ev: [1, 0, 0] }); } return g; }
function flameGeo() { const g = new Geo(), n = 8; for (const [r, t] of [[1, 0], [.5, 1]]) for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283; g.tri([Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(b) * r, Math.sin(b) * r, 0], [0, 0, r > .9 ? 1 : .6], [1, 1, 1], { ev: [.9, .9, 0], t }); } return g; }
function trailGeo() { const g = new Geo(); g.quad([-1, 0, 0], [1, 0, 0], [1, 0, 1], [-1, 0, 1], [1, 1, 1], { ev: [.9, .9, 0, 0] }); return g; }
function shellGeo() { const g = new Geo(), n = 12, m = 6; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const P = (u, v) => { const a = u / n * 6.283, b = v / m * 1.57; return [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; }; const e = (i + j) % 2 ? .42 : .2; g.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), [1, 1, 1], { ev: [e + .25, e + .25, e, e] }); } return g; }
function blastGeo() { const g = new Geo(), n = 40; for (let i = 0; i < n; i++) { const P = (q, r) => { const a = q / n * 6.283; return [Math.cos(a) * r, 0, Math.sin(a) * r]; }; g.quad(P(i, .8), P(i + 1, .8), P(i + 1, 1), P(i, 1), [1, 1, 1], { ev: [0, 0, .95, .95] }); } return g; }
// ---- Histoire (#5) : Akari, l'abribus, l'épave et la mer. Tout est debout face à la route, vers +z
function akariGeo() {
  const g = new Geo();
  for (const s of [-1, 1]) { mangaLimb(g, [[s * .08, .62, 0, .07], [s * .08, .3, .01, .055], [s * .08, .06, 0, .045]], inkDark, {}, 8, 4); mangaOval(g, s * .08, .045, .05, .055, .045, .12, inkDark, {}, 8); }
  mangaShell(g, 14, 9, 1, (t, u, v) => { const r = t < .5 ? lerp(.29, .145, t * 2) : lerp(.145, .205, (t - .5) * 2); return [u * r, .42 + t * 1.02, v * r * .72]; }, inkWhite); // manteau évasé
  mangaOval(g, 0, .94, 0, .155, .035, .115, inkDark, {}, 12); // ceinture
  for (const y of [.62, .8, 1.12]) mangaOval(g, .05, y, .2 - (y - .6) * .12, .02, .02, .05, inkDark, {}, 6);
  mangaLimb(g, [[.2, 1.36, 0, .07], [.29, 1.1, .02, .06], [.26, .84, .06, .05]], inkWhite, {}, 8, 5);
  mangaOval(g, 0, 1.63, -.02, .15, .17, .16, inkDark, {}, 14, 1); mangaShell(g, 14, 6, 1, (t, u, v) => { const r = .19 * Math.sqrt(1 - .75 * t * t); return [u * r, 1.36 + t * .32, Math.min(v * r * .85, .05) - .04]; }, inkDark); // carré de cheveux
  mangaOval(g, 0, 1.59, .06, .088, .115, .085, inkWhite, {}, 12);
  mangaOval(g, 0, 1.43, .02, .19, .085, .17, R_, { e: 1 }, 12); mangaLimb(g, [[.1, 1.44, .06, .05, .07], [.38, 1.47, -.02, .04, .1], [.62, 1.38, -.06, .03, .09], [.86, 1.45, -.1, .02, .06]], R_, { e: 1 }, 8, 9); // écharpe au vent
  return g;
}
function armGeo() { const g = new Geo(); mangaLimb(g, [[0, 0, 0, .07], [-.02, -.28, .01, .062], [0, -.52, .02, .05]], inkWhite, {}, 8, 5); mangaOval(g, 0, -.6, .02, .042, .07, .03, inkWhite, {}, 8); return g; } // pendu à l'épaule, il pivote pour faire signe
function shelterGeo() {
  const g = new Geo(), k = [.03, .03, .04]; g.box(0, 0, 0, 4.4, .16, 2.4, inkWhite); g.box(0, 2.75, .1, 4.9, .3, 2.7, inkWhite); g.box(0, 2.68, .1, 4.7, .07, 2.5, k);
  for (const s of [-1, 1]) { g.box(s * 2.1, .16, -1, .13, 2.55, .13, inkWhite); g.box(s * 2.1, .16, 1, .13, 2.55, .13, inkWhite); g.box(s * 2.1, .5, 0, .05, 1.9, 1.9, k); }
  g.box(0, .5, -1.05, 4.1, 1.9, .05, k); g.box(0, .66, -.45, 3.1, .1, .5, inkWhite); g.box(0, 1.02, -.75, 3.1, .3, .07, inkWhite); for (const s of [-1, 1]) g.box(s * 1.2, .16, -.45, .1, .5, .4, inkWhite);
  g.box(-3, 0, .9, .1, 3.1, .1, inkWhite); g.box(-3, 2.5, .93, .7, 1, .08, inkWhite); return g;
}
function neonGeo() { const g = new Geo(); g.box(0, 2.45, -.2, 3.4, .16, .2, inkWhite); g.box(0, 1.5, -1, 4, .88, .04, inkWhite); return g; } // tube allumé et vitre éclairée
function dialGeo() { const g = new Geo(), hand = (h, l, w) => { const a = h * 6.2832, s = Math.sin(a), c = Math.cos(a); g.quad([-c * w, s * w, .1], [c * w, -s * w, .1], [c * w + s * l, -s * w + c * l, .1], [-c * w + s * l, s * w + c * l, .1], inkDark); }; mangaOval(g, 0, 0, 0, .62, .62, .08, inkDark, {}, 24, 1); mangaOval(g, 0, 0, .06, .54, .54, .02, inkWhite, {}, 24, 1); hand((8 + 7 / 60) / 12, .3, .05); hand(7 / 60, .44, .035); return g; } // 20 h 07
function signpostGeo() { const g = new Geo(); for (const s of [-1, 1]) g.box(s * 3, 0, 0, .22, 4, .22, inkWhite); g.box(0, 4, .05, 8.4, 5, .12, inkWhite); return g; }
function bouquetGeo() { const g = new Geo(); mangaLimb(g, [[0, .02, .3, .03], [0, .1, 0, .1], [0, .16, -.2, .16]], inkDark, {}, 7, 3); for (let i = 0; i < 6; i++) { const a = i * 1.05; mangaOval(g, Math.cos(a) * .17, .24 + Math.sin(a) * .1, -.26 - (i % 2) * .1, .1, .1, .08, inkWhite, {}, 7); } return g; }
function lampGeo() { const g = new Geo(); mangaOval(g, 0, 0, 0, .2, .2, .06, inkWhite, {}, 16, 1); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + .2, l = i % 2 ? .75 : 1.3, c = Math.cos(a), s = Math.sin(a); g.tri([-s * .06, c * .06, .05], [s * .06, -c * .06, .05], [c * l, s * l, .05], R_, { e: 1 }); } return g; }
function seaGeo() { const g = new Geo(); for (let i = 0; i < 22; i++) for (let j = 0; j < 9; j++) { const h = hash(i % 1 + j * 13 + 5), z = 240 - i * 24 - h * 9, x = 24 + j * 15 + h * 8, l = 7 + h * 8, w = .35 + j * .09; g.quad([x - l, 0, z], [x, 0, z + w], [x + l, 0, z], [x, 0, z - w], inkDark); } g.box(20.5, 0, -10, .5, .05, 520, inkDark); return g; } // vagues à l'encre sur le papier, motif répété tous les 24 m
function beamsGeo() { const g = new Geo(); for (const s of [-1, 1]) { mangaOval(g, s * .66, .6, -2.2, .25, .125, .1, inkDark, {}, 16, 1); for (const q of [-.09, .09]) mangaOval(g, s * .66 + q, .6, -2.27, .085, .085, .06, inkWhite, {}, 12, 1); } return g; } // phares, seulement quand on voit la voiture de face
function pairGeo() { const g = new Geo(); for (const s of [-1, 1]) { mangaOval(g, s * .27, 1.07, 1.24, .1, .1, .12, inkWhite, {}, 14, 1); mangaOval(g, s * .27, .93, 1.42, .19, .05, .1, inkWhite, {}, 14); } mangaOval(g, .27, .975, 1.4, .13, .035, .12, R_, { e: 1 }, 14); return g; } // deux silhouettes derrière la lunette arrière
const P = {
  shadow: new Pool(haloGeo(), 60, shadowMat), wheel: new Pool(mangaRim(), 60), panel: new Pool(mangaPanel(), 60), hood: new Pool(hoodGeo(), 1), wing: new Pool(wingGeo(), 1), blast: new Pool(blastGeo(), 8, addMat),
  palm: new Pool(mangaPalm(), 40, solidMat, true), side: new Pool(sideGeo(), 1, solidMat, true), tower: new Pool(towerGeo(), 110, solidMat, true), crystal: new Pool(mangaCrystal(), 44, solidMat, true), ring: new Pool(ringGeo(), 34, solidMat, true), pole: new Pool(poleGeo(), 26), post: new Pool(postGeo(), 90), board: new Pool(boardGeo(), 8, solidMat, true),
  sedan: new Pool(mangaCar(), 110), compact: new Pool(mangaCar(null, 1), 110), wagon: new Pool(mangaCar(null, 2), 110), truck: new Pool(mangaTruck(false), 36), tank: new Pool(mangaTruck(true), 6), bike: new Pool(mangaMoto(), 36),
  block: new Pool(blockGeo(), 40), rock: new Pool(mangaRock(), 130), hangar: new Pool(hangarGeo(), 1), thruster: new Pool(thrusterGeo(), 1), lift: new Pool(liftGeo(), 2), hole: new Pool(holeGeo(), 2), orb: new Pool(orbGeo(), 120), ramp: new Pool(rampGeo(), 4), pad: new Pool(padGeo(), 6),
  turn: new Pool(turnGeo(), 24, addMat), flame: new Pool(flameGeo(), 14, addMat), trail: new Pool(trailGeo(), 6, addMat), shell: new Pool(shellGeo(), 1, addMat),
};
Object.assign(P, { akari: new Pool(akariGeo(), 1), arm: new Pool(armGeo(), 1), shelter: new Pool(shelterGeo(), 2), neon: new Pool(neonGeo(), 2), dial: new Pool(dialGeo(), 1), signpost: new Pool(signpostGeo(), 1), bouquet: new Pool(bouquetGeo(), 3), lamp: new Pool(lampGeo(), 1), sea: new Pool(seaGeo(), 1), pair: new Pool(pairGeo(), 1), beams: new Pool(beamsGeo(), 1) });
const carPools = CARS.map(c => new Pool((c.moto ? mangaMoto : mangaCar)(c), 2)); // le joueur, et l'épave de la Story
// Rôle de chaque objet pour l'encrage : le joueur vaut 1, le décor 0
const ROLE = { akari: .95, arm: .95, shelter: .95, neon: .95, dial: .95, signpost: .95, bouquet: .95, lamp: .95, pair: .95, beams: 1, hood: 1, wing: 1, thruster: .95, orb: .7, pad: .7, block: .6, hole: .59, rock: .54, tank: .52, sedan: .5, compact: .5, wagon: .5, truck: .5, bike: .5, hangar: .52, lift: .5, ramp: .5, side: .59, wheel: .45, panel: .45 };
for (const [p, role] of [...carPools.map(p => [p, 1]), ...Object.keys(P).map(k => [P[k], ROLE[k] || 0])]) if (p.m.material === solidMat) p.m.onBeforeRender = () => { U.uInk.value = role; solidMat.uniformsNeedUpdate = true; };
// ---- Boules de feu : panneaux face caméra, aplats découpés comme peints image par image ; le feu refroidit en fumée
const FIRE = { max: 56, n: 0 };
{
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  FIRE.p = new THREE.InstancedBufferAttribute(new Float32Array(FIRE.max * 3), 3); FIRE.a = new THREE.InstancedBufferAttribute(new Float32Array(FIRE.max * 4), 4); FIRE.p.setUsage(THREE.DynamicDrawUsage); FIRE.a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iP', FIRE.p); g.setAttribute('iA', FIRE.a); FIRE.g = g;
  const m = FIRE.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: BEND + `attribute vec3 iP; attribute vec4 iA; varying vec2 vP; varying vec3 vA;
varying vec2 vLane;
void main(){ vP=position.xy; vA=iA.yzw; float a=iA.z*6.283+iA.y*(iA.z-.5)*1.6;
 vLane=vec2(iP.x+position.x*iA.x,-iP.z);
 mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a)); vec4 q=viewMatrix*vec4(bend(iP),1.); q.xy+=position.xy*iA.x; vP=R*vP; gl_Position=projectionMatrix*q; }`,
    fragmentShader: `uniform vec2 uCar;
varying vec2 vLane;
varying vec2 vP; varying vec3 vA; // âge 0-1, graine, nature : 0 feu, 1 fumée
void main(){ float t=vA.x; if(length(vP)>1.) discard;
  // Nuages en lobes, avec une ouverture dans la voie du joueur.
  float cloud=min(length(vP-vec2(.32,.08))-.49,length(vP+vec2(.28,.11))-.54);
  cloud=min(cloud,min(length(vP-vec2(-.14,.36))-.45,length(vP-vec2(.13,-.37))-.41));
  cloud+=.32*smoothstep(.64,1.,t);
  float rim=clamp(fwidth(cloud)*1.1,.02,.11);
  bool hot=vA.z<.5 && t<.58;
  if(cloud>0. || (!hot && abs(vLane.x-uCar.x)<2.2) || t>.96) discard;
  vec3 fill=hot && cloud<-.1?vec3(1.,0.,0.):vec3(1.);
  gl_FragColor=vec4(cloud> -rim?vec3(0.):fill,1.);
}` })); m.frustumCulled = false; m.renderOrder = 5; scene.add(m);
}
// ---- Panneaux dessinés (portique, record, bonus)
const PLATES = [];
function plate(w, h, tex) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: { ...U, map: { value: tex } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: BEND + `varying vec2 vU; varying float vD; void main(){ vU=uv; vec4 p=modelMatrix*vec4(position,1.); vD=-p.z; gl_Position=projectionMatrix*viewMatrix*vec4(bend(p.xyz),1.); }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vU; varying float vD; void main(){ vec4 c=texture2D(map,vU);
  float light=dot(c.rgb,vec3(.3,.59,.11));
  c.rgb=vec3(step(.55,light));
  if(${w === 3 ? 'true' : 'false'} && light<.94 && light>.075) c.rgb=vec3(1.,0.,0.);
 float f=1.-smoothstep(300.,480.,vD); gl_FragColor=vec4(c.rgb,c.a*f); }`,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }));
  m.frustumCulled = false; m.renderOrder = 4; m.visible = false; scene.add(m); PLATES.push(m); return m;
}
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }
function bannerTex(txt, col, bg) { return canvasTex(1024, 128, (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.font = 'italic 900 100px "Exo 2",Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(txt, w / 2, h / 2 + 6, w - 60); }); }

const POWERS = {
  nitro:  { name: 'Turbo plein',  col: '#ff3dac', dur: 0 },
  shield: { name: 'Bouclier',     col: '#29e6ff', dur: 0 },
  magnet: { name: 'Aimant',       col: '#ffb03a', dur: 9 },
  chrono: { name: 'Temps +6 s',   col: '#66ffb0', dur: 0 },
  hyper:  { col: '#fff07a', dur: 5.5 }, // la Fureur, et l'étoile des citernes dorées : jamais un bonus sur la route
};
function drawIcon(x, id, s) { // icône centrée dans un carré de côté s
  x.save(); x.translate(s / 2, s / 2); x.scale(s / 100, s / 100); const poly = p => { x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); };
  x.fillStyle = x.strokeStyle = '#fff'; x.lineJoin = 'round';
  if (id === 'nitro') poly([[6, -28], [-18, 6], [-3, 6], [-8, 28], [18, -8], [3, -8]]);
  if (id === 'shield') { x.beginPath(); x.moveTo(0, -27); x.lineTo(22, -18); x.quadraticCurveTo(22, 14, 0, 28); x.quadraticCurveTo(-22, 14, -22, -18); x.closePath(); x.fill(); }
  if (id === 'magnet') { x.lineWidth = 13; x.beginPath(); x.moveTo(-15, -24); x.lineTo(-15, 4); x.arc(0, 4, 15, Math.PI, 0, true); x.lineTo(15, -24); x.stroke(); x.fillStyle = POWERS.magnet.col; x.fillRect(-23, -16, 16, 5); x.fillRect(7, -16, 16, 5); }
  if (id === 'chrono') { x.lineWidth = 7; x.beginPath(); x.arc(0, 3, 21, 0, 7); x.stroke(); x.fillRect(-7, -31, 14, 8); x.beginPath(); x.moveTo(0, -9); x.lineTo(0, 4); x.lineTo(9, 9); x.stroke(); }
  if (id === 'hyper') poly(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 12 : 29, a = i / 10 * 6.283 - 1.571; return [Math.cos(a) * r, Math.sin(a) * r]; }));
  x.restore();
}
function badge(x, id, s) { const c = POWERS[id].col, h = r => { x.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + .5236; x.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r); } x.closePath(); }; h(s * .46); x.fillStyle = 'rgba(10,4,32,.9)'; x.fill(); h(s * .42); x.globalAlpha = .5; x.fillStyle = c; x.fill(); x.globalAlpha = 1; x.lineWidth = s * .055; x.strokeStyle = c; x.stroke(); drawIcon(x, id, s); }
const badgeTex = {}, badgeUrl = {}; for (const id in POWERS) { badgeTex[id] = canvasTex(192, 192, x => badge(x, id, 192)); badgeUrl[id] = badgeTex[id].image.toDataURL(); }
const badges = Array.from({ length: 4 }, () => plate(3, 3, badgeTex.nitro));
const signPlate = plate(8, 4.6, null), signTex = t => { signPlate.material.uniforms.map.value?.dispose(); return canvasTex(512, 294, (x, w, h) => { x.fillStyle = '#0a0a0b'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = '900 122px "Exo 2",Arial,sans-serif'; t.split('|').forEach((l, i) => x.fillText(l, w / 2, 84 + i * 130, w - 40)); }); }; // panneau routier de la Story
let recordLine; const portals = {}, signs = {};
// Portail : une fenêtre sur la prochaine ambiance (ciel, soleil, grille), une par branche
function portal() {
  const m = plate(10.4, 9.2, null), V = () => ({ value: new THREE.Vector3() }); Object.assign(m.material.uniforms, { a0: V(), a1: V(), a2: V(), a3: V(), a4: V(), a5: V(), a6: V(), uSel: { value: 0 } });
  m.material.fragmentShader = `uniform vec3 a0,a1,a2,a3,a4,a5,a6; uniform float uT,uSel; varying vec2 vU; varying float vD;
void main(){ vec2 p=(vU-.5)*vec2(10.4,9.2); float d=max(max(abs(p.x)-5.1,p.y-4.5),(abs(p.x)+p.y)*.707-5.4); if(d>0.) discard;
  p.x+=sin(p.y*2.+uT*3.)*.07; float h=-1.5,y=p.y-h; vec3 c=mix(a2,mix(a1,a0,smoothstep(1.6,5.6,y)),smoothstep(0.,2.4,y));
  vec2 s=p-vec2(0.,.7); float r=length(s),t=(s.y+2.)/4.; float bar=1.-step(fract(t*8.-uT*.25),smoothstep(.62,0.,t)*.62); float k=smoothstep(2.05,1.98,r)*bar; c+=a4*exp(-max(r-2.,0.)*1.3)*.4; c=mix(c,mix(a4,a3,t),k);
  if(y<0.){ float z=1./(.12-y); float gx=abs(fract(p.x*z*1.1)-.5),gy=abs(fract(z*2.4+uT*3.)-.5); float l=max(smoothstep(.44,.5,gx),smoothstep(.4,.5,gy))*smoothstep(0.,-.5,y); c=mix(a5*1.4+a2*.12,a6,l); }
  float e=smoothstep(-.42,-.3,d); c=mix(c,mix(a6,vec3(1.),.25+.35*uSel),e); c+=a6*exp(d*1.6)*(.3+.4*uSel)*(.8+.2*sin(uT*9.));
  c=vec3(d>-.3?1.:step(.65,c.g));
  gl_FragColor=vec4(c*(.75+.35*uSel),1.-smoothstep(400.,485.,vD)); }`; return m;
}
function setPortal(q, z, risk, name = ZONES[z].name, sub = risk ? 'Points ×2' : 'Temps +2 s') {
  const u = portals[q].material.uniforms, Z = ZONES[z]; ['top', 'mid', 'hor', 'sunA', 'sunB', 'ground', 'neon'].forEach((k, i) => u['a' + i].value.set(...Z[k]));
  const m = signs[q].material.uniforms.map, col = '#' + Z.neon.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); if (m.value) m.value.dispose();
  m.value = canvasTex(512, 144, (x, w, h) => { x.fillStyle = '#0a0420e6'; x.fillRect(0, 0, w, h); x.fillStyle = col; x.fillRect(0, h - 8, w, 8); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = 'italic 900 62px "Exo 2",Arial,sans-serif'; x.fillText(tr(name), w / 2, 44, w - 30); x.fillStyle = risk ? '#fff07a' : '#8dffce'; x.font = 'italic 900 46px "Exo 2",Arial,sans-serif'; x.fillText(tr(sub), w / 2, 102, w - 30); });
}
function translateBanners() {
  const map = recordLine.material.uniforms.map;
  map.value.dispose();
  map.value = bannerTex(tr('TON RECORD'), '#ffffff', 'rgba(255,61,172,.6)');
  if (G.sp) setPortal(-1, G.sp.z, false, 'Retour', 'Vers la route');
  else if (G.sw?.room === 2) setPortal(-1, G.sw.z, false, 'Sortie', 'Retour à la route');
  else if (G.opt) showOpt();
  const sign = G.clues?.find(c => c.k === 'sign' && c.s);
  if (sign) Story.sign(sign.a);
}
function buildBanners() { for (const q of [-1, 1]) { portals[q] = portal(); signs[q] = plate(10.4, 2.9, null); } recordLine = plate(19, 2.4, bannerTex(tr('TON RECORD'), '#ffffff', 'rgba(255,61,172,.6)')); }

// ---------------------------------------------------------------- Post-traitement
// dg, dgT, at, rad : pouvoir DOGAAN (force, temps depuis le déclenchement, centre, rayon) ; spd, spd2 : traits de vitesse, premier et second palier ; calm : effets réduits
const GFX = { lite:false,dg: 0, dgT: 9, at: new THREE.Vector3(), rad: 1, spd: 0, spd2: 0, fish: 0, calm: false, r: null, q: 1, dpr: 1, w: 0, h: 0 };
const VS = `varying vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const mk = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, depthTest: false, depthWrite: false });
const fsScene = new THREE.Scene(), fsCam = new THREE.Camera(), fsMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
const RT = {};
// inkM : contours tirés de la profondeur, traits de vitesse, pouvoir DOGAAN. softM : lissage et couleurs finales.
const inkM = mk({ t: { value: null }, dp: { value: null }, px: { value: new THREE.Vector2() }, lw: { value: 1 }, asp: { value: 1 }, spd: { value: 0 }, spd2: { value: 0 }, hor: U.uHor, dg: { value: new THREE.Vector4() }, dt: { value: new THREE.Vector2(9, 1) }, fe: { value: new THREE.Vector4() }, uT: U.uT, lite:{value:0} }, `
varying vec2 v; uniform sampler2D t,dp; uniform vec2 px,dt,hor; uniform float lw,uT,asp,spd,spd2,lite; uniform vec4 dg,fe;
float k(vec2 u){ return 1.-texture2D(dp,u).r; } float h1(float n){ return fract(sin(n*91.17)*4758.5453); }
void tapDepth(vec2 u,inout float mx,inout float mn,inout vec2 un){float K=k(u);if(K>mx){mx=K;un=u;}mn=min(mn,K);}
vec4 paletteFinal(vec3 c){float red=clamp(c.r-c.g,0.,1.);vec3 paper=vec3(248.,247.,243.)/255.,ink=vec3(9.,9.,10.)/255.;return vec4(ink+(paper-ink)*c.g+(vec3(232.,74.,52.)/255.-ink)*red,1.);}
void main(){ vec2 V=v; float zoom=1.;
  // Fisheye : fe = point de fuite, force, rayon max au carré. Le centre grossit, les bords se courbent et filent.
  if(fe.z>0.){ vec2 d=v-fe.xy,e=d*vec2(asp,1.); zoom=(1.+fe.z*dot(e,e)/fe.w)/(1.+fe.z); V=fe.xy+d*zoom; }
  // DOGAAN : dg = centre de l'aura à l'écran, rayon (en hauteurs d'écran), force ; dt = temps depuis le déclenchement, 0 si effets réduits
  vec2 dq=vec2(0.); float dr=0.,dn=0.,dwv=0.;
  // Uniform branches: no expensive angle or distance when the power and shock are inactive.
  if(dg.w>.01||dt.x<.7){dq=(V-dg.xy)*vec2(asp,1.);dr=length(dq);dwv=dr-dt.x*2.6;if(dg.w>.01||dt.x<.13)dn=atan(dq.y,dq.x)*.15915+.5;if(dt.x<.7)V+=normalize(dq+1e-4)*dt.y*.05*exp(-dwv*dwv*90.);}
  vec4 c0=texture2D(t,V); vec3 col=c0.rgb; float k0=k(V),mx=k0,mn=k0; vec2 un=V;
  float nearWeight=1.-smoothstep(12.,85.,.3/max(k0,1e-5));
  float radius=
    c0.a>.84 ? 1.05 : mix(.36,.7,nearWeight);
  // Trait noir continu des deux côtés de la silhouette.
  if(c0.a<.3) radius=1.;
  vec2 dpx=px*lw*radius*zoom;
  tapDepth(V+vec2(1.,0.)*dpx,mx,mn,un);tapDepth(V+vec2(.7071068,.7071068)*dpx,mx,mn,un);
  tapDepth(V+vec2(0.,1.)*dpx,mx,mn,un);tapDepth(V+vec2(-.7071068,.7071068)*dpx,mx,mn,un);
  tapDepth(V+vec2(-1.,0.)*dpx,mx,mn,un);tapDepth(V+vec2(-.7071068,-.7071068)*dpx,mx,mn,un);
  tapDepth(V+vec2(0.,-1.)*dpx,mx,mn,un);tapDepth(V+vec2(.7071068,-.7071068)*dpx,mx,mn,un);
  vec4 o=texture2D(t,un);
  if(o.a>.3){
    float z=.3/max(mx,1e-5);
    float edge=smoothstep(.055,.13,(mx-mn)/max(mx,1e-5))*(1.-smoothstep(35.,132.,z));
    // Liseré extérieur sur les fonds noirs, encrage sur le papier.
    bool outside=k0<mx*.94 && col.g<.35 && col.r<.5;
    col=mix(col,vec3(outside?1.:0.),edge);
  }
  float margin=min(v.x,1.-v.x);
  if(spd>0. && margin<.115 && v.y>.23 && v.y<.66){
    float slope=(v.y-.5)/(.5-margin);
    float band=slope*13.+step(.5,v.x)*.37;
    float seed=h1(floor(band)+floor(uT*9.)*17.);
    float taper=1.-margin/(.035+.08*seed);
    if(abs(fract(band)-.5)<taper*px.y*22.*spd)
      col=vec3(1.-step(.4,col.g));
  }
  // Second palier : lignes de concentration vers le point de fuite, autour du ciel ; la chaussée et la voiture, en bas, restent dégagées. Sur la façade (fisheye fort), pas d'orange : il désigne ce qui s'attrape
  if(spd2>0. && v.y>.36){
    vec2 q=(v-.5-clamp(hor*.5,-.12,.12))*vec2(asp,1.); float n=(atan(q.y,q.x)*.15915+.5)*84.,s=h1(floor(n)+floor(uT*14.)*11.),f=abs(fract(n)-.5);
    float w=min((max(abs(v.x-.5),abs(v.y-.5))*2.-1.+(.1+.34*s)*spd2)*1.5*smoothstep(.36,.5,v.y),.34);
    if(s>.3 && f<w) col=s>.88 && fe.z<.35?vec3(1.,0.,0.):vec3(1.-step(f,w*.6));
  }
  if(dg.w>.01){
    float beat=floor(uT*12.),red=step(.4,col.r-col.g),aa=px.y*1.5;
    float n=dn*64.,sd=h1(floor(n)+beat*7.),tooth=1.-abs(fract(n)-.5)*2.;
    // Dehors : le monde passe en négatif et des traits d'encre convergent vers la voiture
    float R=dg.z*dg.w,out_=smoothstep(R-aa,R+aa,dr);
    if(dt.y>.5){ col=mix(col,vec3(1.-col.g),out_*(1.-red));
      float m=dn*150.,sm=h1(floor(m)+beat*13.),far=R*(1.5+1.6*sm); if(sm>.45 && dr>far && abs(fract(m)-.5)<min((dr-far)*1.1,.32)) col=vec3(step(.75,sm)); }
    // L'aura : couronne orange hérissée, cernée d'encre
    float spike=R*(1.+.2*sd*tooth),ring=smoothstep(R*.95-aa,R*.95+aa,dr)*(1.-smoothstep(spike-aa,spike+aa,dr)),rim=smoothstep(R*.93-aa,R*.93+aa,dr)*(1.-smoothstep(spike+R*.03-aa,spike+R*.03+aa,dr));
    col=mix(col,vec3(0.),rim); col=mix(col,vec3(1.,0.,0.),ring);
  }
  if(dt.x<.7){ // image d'impact, puis onde de choc : deux traits d'encre qui s'écartent
    if(dt.x<.13 && dt.y>.5){ float a=floor(dn*46.),s=h1(a+3.),L=step(.45,col.g); col=dt.x<.06?vec3(1.-L):mix(vec3(1.,0.,0.),vec3(0.),L); if(s>.5 && dr>.16+.3*h1(a+9.)) col=vec3(dt.x<.06?0.:1.); }
    float w=.018*(1.-dt.x/.7)+.002; if(abs(dwv)<w*2.2) col=vec3(0.); if(abs(dwv)<w) col=vec3(1.); if(abs(dwv+.09)<w*.6) col=vec3(1.,0.,0.);
  }
  gl_FragColor=lite>.5?paletteFinal(col):vec4(col,1.); }`);
const softM = mk({ t: { value: null }, px: { value: new THREE.Vector2() } }, `
varying vec2 v; uniform sampler2D t; uniform vec2 px; float L(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
vec4 fin(vec3 c){
  // Rouge pur en interne, orange de l'icône (#e84a34) à l'écran, pour conserver la couverture après anticrénelage.
  float red=clamp(c.r-c.g,0.,1.);
  vec3 paper=vec3(248.,247.,243.)/255., ink=vec3(9.,9.,10.)/255.;
  return vec4(ink+(paper-ink)*c.g+(vec3(232.,74.,52.)/255.-ink)*red,1.); }
void main(){ vec3 m=texture2D(t,v).rgb; float a=L(texture2D(t,v+vec2(-.5,-.5)*px).rgb),b=L(texture2D(t,v+vec2(.5,-.5)*px).rgb),c=L(texture2D(t,v+vec2(-.5,.5)*px).rgb),d=L(texture2D(t,v+vec2(.5,.5)*px).rgb),e=L(m);
  float lo=min(e,min(min(a,b),min(c,d))),hi=max(e,max(max(a,b),max(c,d))); if(hi-lo<.04){ gl_FragColor=fin(m); return; }
  vec2 r=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); r=clamp(r/(min(abs(r.x),abs(r.y))+max((a+b+c+d)*.03,.008)),-8.,8.)*px;
  vec3 A=.5*(texture2D(t,v-r*.1667).rgb+texture2D(t,v+r*.1667).rgb),B=A*.5+.25*(texture2D(t,v-r*.5).rgb+texture2D(t,v+r*.5).rgb); float l=L(B); gl_FragColor=fin(l<lo||l>hi?A:B); }`);
function initGfx(canvas) {
  const r = GFX.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = true; r.setPixelRatio(1);
  buildBanners(); resizeGfx();
}
function resizeGfx() {
  const w = innerWidth, h = innerHeight; GFX.dpr = Math.min(devicePixelRatio || 1, 2) * GFX.q; const W = Math.max(2, Math.round(w * GFX.dpr)), H = Math.max(2, Math.round(h * GFX.dpr));
  if (W === GFX.w && H === GFX.h) return; GFX.w = W; GFX.h = H; GFX.r.setSize(W, H, false); for (const k in RT) RT[k].dispose();
  RT.main = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }); RT.ink = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
  camera.aspect = w / h;
}
function pass(m, rt) { fsMesh.material = m; GFX.r.setRenderTarget(rt); GFX.r.render(fsScene, fsCam); }
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3();
function render() {
  const measuring=typeof Benchmark!=='undefined'&&Benchmark.enfant, started=measuring?performance.now():0;
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  // Le ciel suit la fin visible de la route : l'horizon ne se décolle jamais du sol
  const e = U.uPath.value[PATH_N - 2], tn = Math.tan(camera.fov * Math.PI / 360); _v.set(e.x * .55, e.y, -(PATH_N - 2) * PATH_STEP).project(camera);
  const d = camera.getWorldDirection(_d), h = Math.hypot(d.x, d.z); if (-d.z < .35 * h) { _v.set(camera.position.x + d.x / h * 1e3, camera.position.y, camera.position.z + d.z / h * 1e3).project(camera); _v.x = -Math.sign(d.x) * 2.68 / (tn * camera.aspect); } // vue de côté : la route fuit hors champ, l'horizon se prend droit devant
  U.uHor.value.set(_v.x, _v.y); U.uAsp.value.set(tn * camera.aspect, tn);
  const f = inkM.uniforms, o = _a.copy(GFX.at).project(camera); GFX.r.setRenderTarget(RT.main); GFX.r.render(scene, camera); if(measuring){GFX.perfCalls=GFX.r.info.render.calls;GFX.perfTriangles=GFX.r.info.render.triangles;}
  f.dg.value.set(o.x * .5 + .5, o.y * .5 + .5, GFX.rad / (2 * tn * camera.position.distanceTo(GFX.at)), GFX.dg); f.dt.value.set(GFX.dgT, GFX.calm ? 0 : 1); f.spd.value = GFX.spd; f.spd2.value = GFX.spd2;
  { const x = clamp(_v.x * .5 + .5, .3, .7), y = clamp(_v.y * .5 + .5, .3, .7), a = Math.max(x, 1 - x) * camera.aspect, b = Math.max(y, 1 - y); f.fe.value.set(x, y, GFX.fish, a * a + b * b); }
  f.t.value = RT.main.texture; f.dp.value = RT.main.depthTexture; f.px.value.set(1 / GFX.w, 1 / GFX.h); f.lw.value = Math.max(1.25, GFX.dpr * Math.max(1, innerHeight / 844)); f.asp.value=camera.aspect;f.lite.value=GFX.lite?1:0;
  if(GFX.lite) {pass(inkM,null);} else {pass(inkM,RT.ink);softM.uniforms.t.value=RT.ink.texture;softM.uniforms.px.value.set(1/GFX.w,1/GFX.h);pass(softM,null);}
  if(measuring)GFX.perfRender=performance.now()-started;
}
