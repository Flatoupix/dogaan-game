// Rendu : route courbée, décor instancié, ciel, bloom et flou de vitesse.
// Repère : la voiture du joueur est à z = 0, la route file vers -z. "s" = distance parcourue en mètres.
'use strict';
THREE.ColorManagement.enabled = false;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------------------------------------------------------------- Ambiances
const ZONES = [
  { name: 'Côte néon',      top: '#12052e', mid: '#6a1b8f', hor: '#ff4f9a', sunA: '#fff07a', sunB: '#ff2d87', ground: '#0b1238', grid: '#2a6cff', neon: '#ff3dac', neon2: '#29e6ff', amp: 0,  city: 0, sky: 0, props: 'palm' },
  { name: 'Mégapole',       top: '#040720', mid: '#1b2170', hor: '#7a3cff', sunA: '#ff9df5', sunB: '#8a2bff', ground: '#070a22', grid: '#5b35ff', neon: '#19f0ff', neon2: '#ff2fd0', amp: 0,  city: 1, sky: 0, props: 'tower' },
  { name: 'Canyon magenta', top: '#1c0626', mid: '#8c1c4e', hor: '#ff7a3d', sunA: '#ffe9a0', sunB: '#ff3b3b', ground: '#1d0722', grid: '#ff2f7e', neon: '#ff9a3d', neon2: '#ff3dac', amp: 34, city: 0, sky: 0, props: 'crystal' },
  { name: 'Hypertunnel',    top: '#02040f', mid: '#07205a', hor: '#1f8dff', sunA: '#d8fbff', sunB: '#1fb5ff', ground: '#030818', grid: '#0fd0ff', neon: '#5affff', neon2: '#a24bff', amp: 5,  city: 0, sky: 0, props: 'ring' },
  { name: 'Aurore boréale', top: '#030d1f', mid: '#0a3a52', hor: '#25d6b0', sunA: '#eafff4', sunB: '#38ffc0', ground: '#04141f', grid: '#1fe0b4', neon: '#66ffd0', neon2: '#ff5fd2', amp: 24, city: 0, sky: 1, props: 'crystal' },
  { name: 'Soleil noir',    top: '#080006', mid: '#3a0420', hor: '#ff2a3a', sunA: '#ffd0a0', sunB: '#ff1e3c', ground: '#120208', grid: '#ff2038', neon: '#ff3a4a', neon2: '#ffb03a', amp: 14, city: 1, sky: 2, props: 'tower' },
].map(z => { for (const k of ['top', 'mid', 'hor', 'sunA', 'sunB', 'ground', 'grid', 'neon', 'neon2']) z[k] = hex(z[k]); return z; });

// ---------------------------------------------------------------- Géométries
class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; }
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
    const n = 14;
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
  }
  build() {
    const g = new THREE.InstancedBufferGeometry();
    const at = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    at('position', this.p, 3); at('normal', this.n, 3); at('color', this.c, 3); at('aK', this.k, 3);
    return g;
  }
}

// ---------------------------------------------------------------- Shaders
const PATH_N = 65, PATH_STEP = 8;
const U = {
  uPath: { value: Array.from({ length: PATH_N }, () => new THREE.Vector2()) }, uS: { value: 0 }, uT: { value: 0 },
  uTop: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uHorC: { value: new THREE.Vector3() }, uSunA: { value: new THREE.Vector3() }, uSunB: { value: new THREE.Vector3() },
  uGround: { value: new THREE.Vector3() }, uGrid: { value: new THREE.Vector3() }, uNeon: { value: new THREE.Vector3() }, uNeon2: { value: new THREE.Vector3() },
  uAmp: { value: 0 }, uCity: { value: 0 }, uSky: { value: new THREE.Vector3() },
  uAsp: { value: new THREE.Vector2(1, 1) }, uHor: { value: new THREE.Vector2() }, uRoll: { value: 0 }, uHead: { value: 0 }, uRes: { value: new THREE.Vector2() }, uBeat: { value: 0 }, uBoost: { value: 0 },
};
const BEND = `
uniform vec2 uPath[${PATH_N}];
vec3 bend(vec3 p){ float d=clamp(-p.z,0.,${(PATH_N - 1) * PATH_STEP - 1}.)/${PATH_STEP}.; int i=int(d); p.xy+=mix(uPath[i],uPath[i+1],fract(d)); return p; }`;
const FOG = `
uniform vec3 uTop,uMid,uHorC,uSunA,uSunB,uGround,uGrid,uNeon,uNeon2; uniform float uT,uBeat,uBoost;
vec4 fog(vec4 c,float d){ float f=smoothstep(140.,495.,d); f*=f*(.55+.45*f); return vec4(mix(c.rgb,uHorC*.82,f),c.a*(1.-f)); }`;
const INST = `
attribute vec3 iP,iS,iR,iC; attribute float iD; attribute vec3 color; attribute vec3 aK;
varying vec3 vC,vK,vN,vO,vB,vI; varying float vD,vS;
mat3 rot(vec3 r){ vec3 s=sin(r),c=cos(r);
 return mat3(c.y,0.,-s.y, 0.,1.,0., s.y,0.,c.y)*mat3(1.,0.,0., 0.,c.x,s.x, 0.,-s.x,c.x)*mat3(c.z,s.z,0., -s.z,c.z,0., 0.,0.,1.); }
void main(){ vO=position*iS; mat3 R=rot(iR); vec3 p=R*vO+iP; vN=R*normalize(normal/max(iS,vec3(.001)));
 vD=-p.z; vC=color; vK=aK; vI=iC; vS=iD; vB=bend(p); gl_Position=projectionMatrix*viewMatrix*vec4(vB,1.); }`;

const solidMat = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide, vertexShader: BEND + INST,
  fragmentShader: FOG + `
varying vec3 vC,vK,vN,vO,vB,vI; varying float vD,vS;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
  vec3 v=normalize(cameraPosition-vB), base=mix(vC,vI,vK.y); float e=vK.x;
  if(vK.z>.5&&vK.z<1.5){ // façades : fenêtres allumées
    vec2 q=abs(n.x)>.5?vO.zy:vO.xy; vec2 g=q/vec2(2.2,3.); vec2 c=floor(g),f=fract(g);
    float w=step(.18,f.x)*step(f.x,.82)*step(.3,f.y)*step(f.y,.75)*step(abs(n.y),.5), r=h21(c+vS*97.);
    float on=step(.62,r)*w; on*=1.-smoothstep(150.,420.,vD)*.5;
    float band=step(.93,h21(vec2(c.y,vS*31.)))*step(.3,f.y)*step(f.y,.55)*step(abs(n.y),.5);
    vec3 wc=mix(uNeon2,vec3(1.,.82,.55),step(.8,r));
    base=mix(base,wc,max(on*.75,band)); e=max(on*.5,band*.9);
    if(band>.5) base=vI;
  }
  vec3 r=reflect(-v,n);
  vec3 env=mix(uGround*.6,mix(uHorC,mix(uMid,uTop,smoothstep(.15,.9,r.y)),smoothstep(-.02,.35,r.y)),smoothstep(-.12,.03,r.y));
  float fr=pow(1.-max(dot(n,v),0.),3.), gloss=vK.z>1.5?.95:.34;
  float dif=.3+.45*max(n.y,0.)+.35*max(dot(n,normalize(vec3(-.4,.5,.75))),0.);
  vec3 col=base*(dif*(.55+uMid*.9)+.12)+env*(gloss*(.22+.78*fr));
  col=mix(col,base*1.12,clamp(e,0.,1.));
  gl_FragColor=fog(vec4(col,clamp(e,0.,1.)),vD);
}` });

const addMat = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide, vertexShader: BEND + INST, transparent: true, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  fragmentShader: FOG + `
varying vec3 vC,vK,vN,vO,vB,vI; varying float vD,vS;
void main(){ float a=vK.x*vK.x*vS*(1.-smoothstep(200.,470.,vD)); gl_FragColor=vec4(mix(vI,vec3(1.),vK.y*vK.x*.7)*a,a*.6); }` });

class Pool {
  constructor(geo, max, mat = solidMat) {
    this.g = geo.build(); this.max = max; this.n = 0; this.a = {};
    for (const [k, s] of [['iP', 3], ['iS', 3], ['iR', 3], ['iC', 3], ['iD', 1]]) { const b = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); b.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(k, b); this.a[k] = b; }
    this.m = new THREE.Mesh(this.g, mat); this.m.frustumCulled = false; this.m.renderOrder = mat === addMat ? 5 : 1; scene.add(this.m);
  }
  begin() { this.n = 0; }
  add(x, y, z, sx, sy, sz, rx, ry, rz, c, d = 1) {
    if (this.n >= this.max) return; const i = this.n++, j = i * 3, a = this.a;
    a.iP.array[j] = x; a.iP.array[j + 1] = y; a.iP.array[j + 2] = z; a.iS.array[j] = sx; a.iS.array[j + 1] = sy; a.iS.array[j + 2] = sz;
    a.iR.array[j] = rx; a.iR.array[j + 1] = ry; a.iR.array[j + 2] = rz; a.iC.array[j] = c[0]; a.iC.array[j + 1] = c[1]; a.iC.array[j + 2] = c[2]; a.iD.array[i] = d;
  }
  end() { this.g.instanceCount = this.n; this.m.visible = this.n > 0; for (const k in this.a) this.a[k].needsUpdate = true; }
}

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, .3, 900);

// ---- Ciel : dégradé, étoiles, soleil à bandes, montagnes ou skyline, aurore, éclipse
const skyMat = new THREE.ShaderMaterial({
  uniforms: U, depthTest: false, depthWrite: false,
  vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=vec4(position.xy,1.,1.); }`,
  fragmentShader: FOG + `
varying vec2 vP; uniform vec2 uAsp,uHor; uniform float uRoll,uHead,uCity; uniform vec3 uSky;
float h1(float n){ return fract(sin(n*91.17)*4758.5453); }
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h1(i),h1(i+1.),f); }
float ridge(float x){ float i=floor(x),f=fract(x); return mix(h1(i),h1(i+1.),f); }
void main(){
  vec2 p=(vP-uHor)*uAsp; float c=cos(uRoll),s=sin(uRoll); p=mat2(c,-s,s,c)*p;
  float y=p.y; vec3 col=mix(uHorC*.82,uMid,smoothstep(0.,.3,y)); col=mix(col,uTop,smoothstep(.18,.85,y)); float g=0.;
  vec2 q=vec2(p.x+uHead,p.y);
  // étoiles
  vec2 sc=q*46.; vec2 id=floor(sc); float r=h2(id); vec2 o=fract(sc)-.5-.35*(vec2(h2(id+7.),h2(id+3.))-.5);
  float st=smoothstep(.09,.0,length(o))*step(.86,r)*smoothstep(.12,.5,y)*(.55+.45*sin(uT*2.+r*80.)); col+=st; g+=st*.6;
  // aurore
  if(uSky.y>.01){ for(int i=0;i<3;i++){ float fi=float(i); float w=.42+.12*fi+.07*sin(q.x*3.+uT*.35+fi*2.)+.05*sin(q.x*7.-uT*.5+fi);
    float a=smoothstep(w,w+.012,y)*exp(-(y-w)*(7.-fi))*(.55+.45*sin(q.x*38.+sin(q.x*9.+uT)*3.)); col+=a*uSky.y*mix(uNeon,uNeon2,fi*.45)*.6; g+=a*uSky.y*.25; } }
  // soleil
  vec2 sp=p-vec2(0.,.205); float R=.235*(1.+uBeat*.012), d=length(sp);
  float disc=smoothstep(R,R-.004,d), t=clamp((sp.y+R)/(2.*R),0.,1.);
  float cut=smoothstep(.62,.0,t); float ln=fract(t*11.-uT*.12); float bars=1.-step(ln,cut*.62)*step(t,.62);
  vec3 sun=mix(uSunB,uSunA,smoothstep(.1,.95,t));
  float halo=exp(-max(d-R,0.)*5.2);
  col+=uSunB*halo*.42*(1.-disc);
  col=mix(col,mix(uMid,uHorC,.3)*.75,disc*(1.-uSky.z)); col=mix(col,sun,disc*bars*(1.-uSky.z)); g+=disc*bars*.42*(1.-uSky.z)+halo*.05;
  if(uSky.z>.01){ float an=atan(sp.y,sp.x); float co=exp(-abs(d-R)*(26.+9.*sin(an*7.+uT*.6)+6.*sin(an*13.-uT)));
    col=mix(col,vec3(.01,0.,.01),disc*uSky.z); col+=co*uSky.z*mix(uSunB,uSunA,co); g+=co*uSky.z*.8; }
  // relief lointain
  float side=.35+.65*smoothstep(.05,.55,abs(p.x));
  float m1=(ridge(q.x*5.)*.10+ridge(q.x*13.+9.)*.045)*side;
  float bx=q.x*17.; float bi=floor(bx); float c1=(.03+.17*h1(bi)*h1(bi+40.)+.05*step(.8,h1(bi+9.)))*(.45+.55*side);
  float h=mix(m1,c1,uCity); float in1=step(y,h)*step(0.,y);
  vec3 mc=mix(uHorC*.42,uTop*1.1,smoothstep(0.,.12,y));
  vec2 wv=vec2(fract(bx)*4.,y*110.); float win=uCity*step(.72,h2(floor(wv)+bi*3.))*step(.3,fract(wv.x))*step(.4,fract(wv.y));
  mc+=win*uNeon2*.55; col=mix(col,mc,in1); g*=1.-in1; g+=in1*win*.25;
  float ed=smoothstep(.006,.0,abs(y-h))*(1.-uCity); col+=ed*uNeon*.75; g+=ed*.45;
  col=mix(uHorC*.82,col,smoothstep(-.004,.012,y));
  gl_FragColor=vec4(col,clamp(g,0.,1.)); }` });
{ const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat); m.frustumCulled = false; m.renderOrder = -10; scene.add(m); }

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
uniform float uS,uAmp; varying vec2 vG; varying float vD,vH; varying vec3 vB;
float h(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
void main(){ float row=floor(uS/${CELL}.)+position.z, cx=position.x/${CELL}.; float k=mod(row,100.);
  float a=smoothstep(16.,95.,abs(position.x)); float n=h(vec2(cx+40.,k)); float n2=h(vec2(floor(cx/3.)+90.,floor(k/4.)));
  vH=uAmp*a*(.25*n+.95*n*n2+.35*n2); vec3 p=vec3(position.x,vH-.25,-(position.z*${CELL}.-mod(uS,${CELL}.)));
  vG=vec2(cx,position.z); vD=-p.z; vB=bend(p); gl_Position=projectionMatrix*viewMatrix*vec4(vB,1.); }`,
    fragmentShader: `uniform vec2 uHor,uRes; uniform float uAmp;` + FOG + `
varying vec2 vG; varying float vD,vH; varying vec3 vB;
void main(){ vec3 n=normalize(cross(dFdx(vB),dFdy(vB))); vec2 w=fwidth(vG)+1e-4; vec2 a=abs(fract(vG-.5)-.5);
  vec2 l=smoothstep(w*1.4+.012,w*.4+.004,a)*clamp(.09/w,0.,1.); float li=clamp(max(l.x,l.y),0.,1.);
  vec3 v=normalize(cameraPosition-vB); vec3 col=uGround*(.6+.9*abs(n.x))+uMid*.10;
  float flat_=1.-clamp(uAmp*.12,0.,1.); vec2 sc=gl_FragCoord.xy/uRes*2.-1.;
  float sh=exp(-abs(sc.x-uHor.x)*3.2)*smoothstep(20.,260.,vD)*flat_; // reflet du soleil
  col+=uSunB*sh*.5*(.6+.4*sin(vD*.9+uT*3.));
  col+=uHorC*pow(1.-abs(dot(v,vec3(0.,1.,0.))),6.)*.22;
  float pulse=.62+.3*uBeat; col=mix(col,uGrid*1.1,li*pulse); gl_FragColor=fog(vec4(col,li*.42*pulse),vD); }` }));
  m.frustumCulled = false; scene.add(m);
}

// ---- Route
const ROAD_W = 9.4;
{
  const prof = [[-10.5, -.3], [-10.3, .75], [-10, .75], [-9.7, 0], [-5, 0], [0, 0], [5, 0], [9.7, 0], [10, .75], [10.3, .75], [10.5, -.3]];
  const pos = [], idx = [], w = prof.length, R = 130;
  for (let r = 0; r <= R; r++) { const z = r < 8 ? 28 - r * 4 : -Math.pow((r - 7) / (R - 7), 1.35) * 505; for (const [x, y] of prof) pos.push(x, y, z); }
  for (let r = 0; r < R; r++) for (let c = 0; c < w - 1; c++) { const a = r * w + c; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide,
    vertexShader: BEND + `uniform float uS; varying vec3 vL; varying float vD; void main(){ vL=vec3(position.xy,mod(uS,960.)-position.z); vD=-position.z; gl_Position=projectionMatrix*viewMatrix*vec4(bend(position),1.); }`,
    fragmentShader: `uniform vec2 uHor,uRes;` + FOG + `
varying vec3 vL; varying float vD;
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float line(float x,float c,float w){ float f=fwidth(x); return smoothstep(w+f,w,abs(x-c))*clamp(w*2./max(f,1e-4),0.,1.); }
void main(){ float x=vL.x,s=vL.z,g=0.; vec2 sc=gl_FragCoord.xy/uRes*2.-1.;
  vec3 col=vec3(.022,.018,.05)+uMid*.07; float far=1.-smoothstep(30.,170.,vD);
  float tile=step(.5,fract(s/12.)); col+=uMid*.035*tile*far; // bandes alternées : défilement
  float str=h2(floor(vec2(x*5.,s*.12))); col+=uNeon2*.03*str*far;
  float sh=exp(-abs(sc.x-uHor.x)*4.5)*smoothstep(4.,200.,vD); col+=mix(uSunB,uSunA,.25)*sh*.62*(.8+.2*str); g+=sh*.12;
  col+=uHorC*smoothstep(20.,330.,vD)*.18;
  float dash=smoothstep(.0,.04,fract(s/16.))*smoothstep(.46,.42,fract(s/16.)); dash=mix(dash,.42,smoothstep(120.,260.,vD));
  float l=max(line(x,-4.7,.1),line(x,4.7,.1))*dash; l=max(l,line(x,0.,.1)*dash); col=mix(col,vec3(.92,.95,1.),l*.9); g+=l*.4;
  float ed=max(line(x,-9.35,.13),line(x,9.35,.13)); col=mix(col,uNeon,ed); g=max(g,ed*.95);
  // reflets des rails sur l'asphalte
  col+=uNeon*exp(-(9.4-abs(x))*1.1)*.3*step(abs(x),9.3);
  if(abs(x)>9.7){ float r=smoothstep(.55,.72,vL.y); float mv=step(.25,fract(s/24.)); col=mix(vec3(.03,.02,.07)+uNeon2*.12,mix(uNeon2,vec3(1.),.15),r*mix(.55,1.,mv)); g=r*.9*mix(.45,1.,mv); }
  gl_FragColor=fog(vec4(col,g),vD); }` }));
  m.frustumCulled = false; scene.add(m);
}

// ---------------------------------------------------------------- Voitures du garage
const CARS = [
  { id: 'vx', name: 'Vector 84', price: 0,    body: '#3a1468', neon: '#ff3dac', wing: 1, speed: 1,    grip: 1,    turbo: 1,    desc: 'Équilibrée, idéale pour débuter' },
  { id: 'mi', name: 'Mirage',    price: 400,  body: '#c9e6f5', neon: '#19f0ff', wing: 0, speed: 1.01, grip: 1.25, turbo: 1,    desc: 'Vive comme une lame dans le trafic' },
  { id: 'ro', name: 'Rouge 9',   price: 1100, body: '#c4122f', neon: '#ffb03a', wing: 2, speed: 1.07, grip: 1,    turbo: 1.1,  desc: 'Très rapide en ligne droite' },
  { id: 'fa', name: 'Fantôme',   price: 2400, body: '#0c1016', neon: '#5affb0', wing: 0, speed: 1.05, grip: 1.15, turbo: 1.45, desc: 'Les frôlements rechargent bien plus' },
  { id: 'so', name: 'Solaris',   price: 5000, body: '#e8a21c', neon: '#fff3a0', wing: 2, speed: 1.12, grip: 1.25, turbo: 1.35, desc: 'La machine ultime' },
];
function carGeo(v) {
  const g = new Geo(), b = hex(v.body), n = hex(v.neon), k = { k: 2 }, dk = [.035, .035, .06], L = (y0, y1, y2, x0, x1, x2) => [[x0, y0], [x1, y1], [x2, y2]];
  // z négatif = avant
  g.loft([{ z: -2.35, pts: [[.55, .24], [.72, .3], [.5, .36]] }, { z: -2.0, pts: [[.9, .2], [1.0, .4], [.7, .5]] }, { z: -1.1, pts: [[.95, .18], [1.05, .52], [.8, .68]] },
    { z: .2, pts: [[.9, .18], [.98, .54], [.82, .74]] }, { z: 1.2, pts: [[.98, .2], [1.12, .62], [.94, .86]] }, { z: 2.0, pts: [[1.0, .3], [1.12, .66], [.98, .9]] }, { z: 2.2, pts: [[.9, .4], [1.06, .66], [.94, .84]] }], b, k);
  g.loft([{ z: -1.05, pts: [[.7, .64], [.62, .68], [.5, .69]] }, { z: -.2, pts: [[.78, .7], [.64, .98], [.45, 1.06]] }, { z: .55, pts: [[.78, .72], [.62, 1.04], [.42, 1.12]] }, { z: 1.75, pts: [[.74, .84], [.58, .9], [.4, .93]] }], [.03, .03, .07], k);
  // capot moteur : ouïes lumineuses
  for (let i = 0; i < 4; i++) g.box(0, 1.09 - i * .055, .72 + i * .27, .72 - i * .05, .035, .1, n, { e: .75 });
  // arrière : bandeau lumineux, diffuseur, tuyères
  g.box(0, .44, 2.13, 1.7, .3, .14, dk); g.box(0, .66, 2.2, 1.96, .075, .06, n, { e: 1 }); g.box(-.78, .56, 2.21, .34, .05, .05, n, { e: 1 }); g.box(.78, .56, 2.21, .34, .05, .05, n, { e: 1 });
  for (const s of [-1, 1]) {
    g.box(s * .3, .4, 2.2, .3, .16, .12, [.75, .9, 1], { e: .85 }); g.box(s * .55, .16, 2.05, .05, .22, .4, dk); g.box(s * .2, .16, 2.05, .05, .22, .4, dk);
    g.box(s * 1.04, .2, .1, .05, .05, 2.1, n, { e: 1 }); g.box(s * .66, .42, -2.12, .34, .05, .1, [.9, .97, 1], { e: 1 }); // bas de caisse, phares
    g.quad([s * .9, .885, 2.02], [s * .74, .905, 2.02], [s * .68, .7, -.95], [s * .78, .67, -.95], n, { e: .7 }); // liseré de capot
    g.wheel(s * .98, .36, 1.38, .4, .36, n); g.wheel(s * .94, .33, -1.4, .34, .28, n);
  }
  if (v.wing) { const h = v.wing === 2 ? 1.28 : 1.12; g.box(0, h, 1.95, 2.14, .05, .44, b, k); g.box(0, h + .01, 2.18, 2.14, .035, .03, n, { e: 1 }); for (const s of [-1, 1]) { g.box(s * .7, .84, 1.95, .06, h - .84, .28, dk); if (v.wing === 2) g.box(s * 1.07, h - .14, 1.95, .04, .28, .5, b, k); } }
  else for (const s of [-1, 1]) g.box(s * .86, .84, 1.8, .05, .36, .55, b, { k: 2, tz: .5, sz: .16 });
  return g;
}
// Trafic : berline, utilitaire, moto (teinte de carrosserie par instance)
const R_ = hex('#ff2440');
function sedanGeo() {
  const g = new Geo(), w = [1, 1, 1], o = { t: 1, k: 2 };
  g.loft([{ z: -2.1, pts: [[.8, .28], [.9, .45], [.75, .62]] }, { z: -.9, pts: [[.92, .24], [1, .55], [.85, .8]] }, { z: 1.2, pts: [[.92, .24], [1, .6], [.88, .86]] }, { z: 2.1, pts: [[.85, .3], [.96, .6], [.84, .84]] }], w, o);
  g.loft([{ z: -.9, pts: [[.78, .78], [.7, .82]] }, { z: -.1, pts: [[.8, .8], [.62, 1.28]] }, { z: 1.0, pts: [[.8, .84], [.62, 1.3]] }, { z: 1.7, pts: [[.78, .85], [.7, .88]] }], [.03, .04, .09], { k: 2 });
  g.box(0, .62, 2.1, 1.75, .1, .07, R_, { e: 1 }); g.box(0, .3, 2.08, 1.3, .2, .1, [.03, .03, .05]);
  for (const s of [-1, 1]) { g.wheel(s * .9, .33, 1.25, .34, .26, [.6, .7, .9]); g.wheel(s * .9, .33, -1.25, .34, .26, [.6, .7, .9]); }
  return g;
}
function truckGeo() {
  const g = new Geo(), w = [1, 1, 1];
  g.box(0, .75, .9, 2.4, 2.5, 6.2, [.1, .1, .2], { tx: .96 }); g.box(0, .5, -3.1, 2.3, 2.2, 1.6, w, { t: 1, k: 2, tz: .75, sz: .15 }); g.box(0, .35, .6, 2.1, .4, 7, [.04, .04, .07]);
  g.box(0, .78, 4.02, 2.3, .16, .06, R_, { e: 1 }); for (const s of [-1, 1]) { g.box(s * 1.13, 2, 4.01, .07, 2.2, .06, w, { t: 1, e: 1 }); g.box(s * 1.21, 1.9, .9, .03, .09, 6, w, { t: 1, e: 1 }); for (const z of [-3, 2, 3.2]) g.wheel(s * 1, .45, z, .46, .34, [.5, .6, .8]); }
  g.box(0, 3.12, 4.01, 2.24, .07, .06, w, { t: 1, e: 1 }); for (let i = 0; i < 3; i++) { const y = 1.35 + i * .45; for (const s of [-1, 1]) g.quad([0, y + .42, 4.03], [0, y + .24, 4.03], [s * .7, y, 4.03], [s * .7, y + .18, 4.03], [1, .8, .2], { e: .75 }); }
  return g;
}
function bikeGeo() {
  const g = new Geo(), w = [1, 1, 1];
  g.wheel(0, .42, .85, .44, .26, w, 1); g.wheel(0, .42, -.85, .44, .2, w, 1); g.box(0, .5, 0, .34, .42, 1.7, w, { t: 1, k: 2, tz: .7 }); g.box(0, .78, 1.02, .4, .1, .1, R_, { e: 1 });
  g.box(0, .9, .25, .46, .62, .4, [.05, .05, .1], { sz: -.35, tx: 1.1 }); g.box(0, 1.46, -.18, .3, .3, .34, w, { t: 1, k: 2 }); g.box(0, 1.55, 0, .24, .05, .03, w, { t: 1, e: 1 });
  return g;
}
// Décor
function palmGeo() {
  const g = new Geo(), tr = [.07, .03, .13]; let px = 0;
  for (let i = 0; i < 7; i++) { const nx = Math.pow((i + 1) / 7, 2) * 1.3; g.box((px + nx) / 2, i * 1.2, 0, .42 - i * .03, 1.22, .42 - i * .03, tr); g.box(nx, i * 1.2 + 1.14, 0, .46 - i * .03, .07, .46 - i * .03, [1, 1, 1], { t: 1, e: .8 }); px = nx; }
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + .2, c = Math.cos(a), s = Math.sin(a); let q = [1.3, 8.4, 0], w = .1;
    for (let j = 1; j <= 5; j++) { const r = j * .82, y = 8.4 + Math.sin(j * .62) * 1.0 - j * j * .1, p = [1.3 + c * r, y, s * r], W = [.16, .5, .55, .4, .22, .02][j]; const o = { t: 1, ev: [.12, .12, .12, .12] };
      g.quad([q[0] - s * w, q[1] - w * .5, q[2] + c * w], q, p, [p[0] - s * W, p[1] - W * .5, p[2] + c * W], [.1, .6, .6], o); g.quad(q, [q[0] + s * w, q[1] - w * .5, q[2] - c * w], [p[0] + s * W, p[1] - W * .5, p[2] - c * W], p, [.1, .6, .6], o);
      g.quad([q[0], q[1] + .02, q[2]], [q[0], q[1] + .09, q[2]], [p[0], p[1] + .09, p[2]], [p[0], p[1] + .02, p[2]], [1, 1, 1], { t: 1, e: .9 }); q = p; w = W; } }
  return g;
}
function towerGeo() { const g = new Geo(); g.box(0, 0, 0, 1, 1, 1, [.035, .035, .1], { k: 1 }); g.box(0, 1, 0, 1.02, .008, 1.02, [1, 1, 1], { t: 1, e: 1 }); for (const s of [-1, 1]) g.box(s * .5, 0, .5, .025, 1, .025, [1, 1, 1], { t: 1, e: .9 }); g.box(0, 1, 0, .03, .16, .03, [1, 1, 1], { t: 1, e: .8 }); return g; }
function crystalGeo() { const g = new Geo(); for (const [x, z, h, r, l] of [[0, 0, 9, 1.5, .8], [1.7, .5, 5.5, 1, 1.9], [-1.5, .7, 4.5, .9, -1.6], [.4, 1.6, 3, .7, .4]]) { const n = 5, T = [x + l, h, z]; for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283, A = [x + Math.cos(a) * r, 0, z + Math.sin(a) * r], B = [x + Math.cos(b) * r, 0, z + Math.sin(b) * r], m = q => [q[0] * 1 + l * .55, h * .68, q[2]]; g.quad(A, B, m(B), m(A), [.1, .04, .2], { k: 2, t: .35, e: .06 }); g.tri(m(A), m(B), T, [.2, .1, .3], { k: 2, t: .6, e: .28 }); const e = [A[0] * 1.01, 0, A[2] * 1.01], f = m(A); g.quad(e, [e[0] + .07, 0, e[2]], [f[0] + .07, f[1], f[2]], f, [1, 1, 1], { t: 1, e: 1 }); } } return g; }
function ringGeo() { const g = new Geo(), n = 8; for (let i = 0; i < n; i++) { const a = (i + .5) / n * 6.283, b = (i + 1.5) / n * 6.283, P = (q, r, z) => [Math.cos(q) * r, Math.sin(q) * r * .82 + 3.5, z]; g.quad(P(a, 14, .6), P(b, 14, .6), P(b, 15.4, .6), P(a, 15.4, .6), [.04, .05, .12]); g.quad(P(a, 13.7, .7), P(b, 13.7, .7), P(b, 14.05, .7), P(a, 14.05, .7), [1, 1, 1], { t: 1, e: 1 }); g.quad(P(a, 14, .6), P(b, 14, .6), P(b, 14, -2), P(a, 14, -2), [.05, .05, .14]); } return g; }
function poleGeo() { const g = new Geo(); g.box(0, 0, 0, .22, 7, .22, [.05, .04, .1]); g.box(-1.4, 6.9, 0, 3, .14, .3, [.05, .04, .1]); g.box(-1.9, 6.8, 0, 1.9, .1, .22, [1, 1, 1], { t: 1, e: 1 }); g.box(0, .8, .13, .1, 4.6, .03, [1, 1, 1], { t: 1, e: 1 }); return g; }
function postGeo() { const g = new Geo(); g.box(0, 0, 0, .16, 1.5, .16, [1, 1, 1], { t: 1, e: 1 }); return g; }
function archGeo() { const g = new Geo(); for (const s of [-1, 1]) { g.box(s * 11.4, -.3, 0, .9, 9.5, .9, [.05, .04, .1], { k: 2 }); g.box(s * 10.9, 0, .5, .16, 9, .1, [1, 1, 1], { t: 1, e: 1 }); } g.box(0, 9, 0, 23.7, 1, .9, [.05, .04, .1], { k: 2 }); g.box(0, 8.8, .5, 21.8, .16, .1, [1, 1, 1], { t: 1, e: 1 }); return g; }
function orbGeo() { const g = new Geo(), t = [0, .42, 0], b = [0, -.42, 0]; for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283, c = (i + 1) / 4 * 6.283, A = [Math.cos(a) * .3, 0, Math.sin(a) * .3], B = [Math.cos(c) * .3, 0, Math.sin(c) * .3]; g.tri(A, B, t, [1, 1, 1], { t: .6, e: 1 }); g.tri(A, B, b, [1, 1, 1], { t: 1, e: .8 }); } return g; }
function rampGeo() { const g = new Geo(), w = 2.3, l = 9, h = 1.9, c = [.06, .05, .14]; g.quad([-w, .02, l / 2], [w, .02, l / 2], [w, h, -l / 2], [-w, h, -l / 2], c, { k: 2 }); for (const s of [-1, 1]) { g.tri([s * w, 0, l / 2], [s * w, h, -l / 2], [s * w, 0, -l / 2], c); g.quad([s * w, .06, l / 2], [s * (w - .16), .06, l / 2], [s * (w - .16), h + .05, -l / 2], [s * w, h + .05, -l / 2], [1, 1, 1], { t: 1, e: 1 }); }
  for (let i = 0; i < 4; i++) { const f = z => .06 + h * (l / 2 - z) / l, z = 3.2 - i * 2; for (const s of [-1, 1]) g.quad([0, f(z - .9), z - .9], [0, f(z - .3), z - .3], [s * 1.5, f(z + .6), z + .6], [s * 1.5, f(z), z], [1, 1, 1], { t: 1, e: .9 }); } return g; }
function padGeo() { const g = new Geo(); for (let i = 0; i < 4; i++) { const z = 3.4 - i * 2.2; for (const s of [-1, 1]) g.quad([0, .05, z - 1.4], [0, .05, z - .5], [s * 1.7, .05, z + .7], [s * 1.7, .05, z - .2], [1, 1, 1], { t: 1, e: 1 }); } return g; }
function boardGeo() { const g = new Geo(); g.box(0, 0, 0, .5, 7, .5, [.05, .04, .1]); g.box(0, 6.6, 0, 8.6, 4.6, .3, [.03, .03, .08]); for (const [x, y, w, h] of [[0, 6.55, 8.7, .12], [0, 11.1, 8.7, .12], [-4.3, 6.6, .12, 4.6], [4.3, 6.6, .12, 4.6]]) g.box(x, y, .18, w, h, .1, [1, 1, 1], { t: 1, e: 1 });
  for (let i = 0; i < 4; i++) { const x = -2.4 + i * 1.6; g.quad([x - .7, 7.4, .2], [x, 7.4, .2], [x + .9, 8.85, .2], [x + .2, 8.85, .2], [1, .85, .3], { e: .9 }); g.quad([x + .2, 8.85, .2], [x + .9, 8.85, .2], [x, 10.3, .2], [x - .7, 10.3, .2], [1, .85, .3], { e: .9 }); } return g; }
// Halos additifs
function haloGeo() { const g = new Geo(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, b = (i + 1) / 16 * 6.283; g.tri([0, 0, 0], [Math.cos(a), 0, Math.sin(a)], [Math.cos(b), 0, Math.sin(b)], [1, 1, 1], { ev: [1, 0, 0] }); } return g; }
function streakGeo() { const g = new Geo(); for (const [x, y] of [[1, 0], [0, 1]]) { g.quad([-x, -y, .5], [x, y, .5], [x, y, 0], [-x, -y, 0], [1, 1, 1], { ev: [0, 0, 1, 1], t: 1 }); g.quad([-x, -y, 0], [x, y, 0], [x, y, -.5], [-x, -y, -.5], [1, 1, 1], { ev: [1, 1, 0, 0], t: 1 }); } return g; }
function flameGeo() { const g = new Geo(), n = 8; for (const [r, t] of [[1, 0], [.5, 1]]) for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283; g.tri([Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(b) * r, Math.sin(b) * r, 0], [0, 0, r > .9 ? 1 : .6], [1, 1, 1], { ev: [.9, .9, 0], t }); } return g; }
function trailGeo() { const g = new Geo(); g.quad([-1, 0, 0], [1, 0, 0], [1, 0, 1], [-1, 0, 1], [1, 1, 1], { ev: [.9, .9, 0, 0] }); return g; }
function shellGeo() { const g = new Geo(), n = 12, m = 6; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const P = (u, v) => { const a = u / n * 6.283, b = v / m * 1.57; return [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; }; const e = (i + j) % 2 ? .42 : .2; g.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), [1, 1, 1], { ev: [e + .25, e + .25, e, e] }); } return g; }

const P = {
  palm: new Pool(palmGeo(), 40), tower: new Pool(towerGeo(), 90), crystal: new Pool(crystalGeo(), 44), ring: new Pool(ringGeo(), 34), pole: new Pool(poleGeo(), 26), post: new Pool(postGeo(), 90), board: new Pool(boardGeo(), 8), arch: new Pool(archGeo(), 3),
  sedan: new Pool(sedanGeo(), 40), truck: new Pool(truckGeo(), 20), bike: new Pool(bikeGeo(), 20), orb: new Pool(orbGeo(), 120), ramp: new Pool(rampGeo(), 4), pad: new Pool(padGeo(), 6),
  halo: new Pool(haloGeo(), 200, addMat), streak: new Pool(streakGeo(), 120, addMat), flame: new Pool(flameGeo(), 6, addMat), trail: new Pool(trailGeo(), 6, addMat), shell: new Pool(shellGeo(), 1, addMat),
};
const carPools = CARS.map(c => new Pool(carGeo(c), 1));

// ---- Étincelles
const SP = { n: 260, i: 0, p: new Float32Array(780), v: new Float32Array(780), c: new Float32Array(780), l: new Float32Array(260) };
{
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(SP.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(SP.c, 3)); g.setAttribute('life', new THREE.BufferAttribute(SP.l, 1));
  SP.g = g; const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: addMat.blending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute vec3 col; attribute float life; uniform vec2 uRes; varying vec3 vC; varying float vL; void main(){ vC=col; vL=life; vec4 q=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=life<=0.?0.:uRes.y*.10*min(life*2.,1.)/max(-q.z,1.); }`,
    fragmentShader: `varying vec3 vC; varying float vL; void main(){ float a=smoothstep(.5,.1,length(gl_PointCoord-.5))*min(vL*2.,1.); gl_FragColor=vec4(vC*a,a*.8); }` }));
  m.frustumCulled = false; m.renderOrder = 6; scene.add(m);
}
function spark(x, y, z, n, col, pow = 8, vz = 6) {
  for (let k = 0; k < n; k++) { const i = SP.i = (SP.i + 1) % SP.n, j = i * 3; SP.p[j] = x + (Math.random() - .5) * .5; SP.p[j + 1] = y + Math.random() * .3; SP.p[j + 2] = z; SP.v[j] = (Math.random() - .5) * pow * 2; SP.v[j + 1] = Math.random() * pow; SP.v[j + 2] = vz * (.4 + Math.random()); const w = Math.random() * .5; for (let q = 0; q < 3; q++) SP.c[j + q] = lerp(col[q], 1, w); SP.l[i] = .35 + Math.random() * .5; }
}
function stepSparks(dt) { for (let i = 0; i < SP.n; i++) if (SP.l[i] > 0) { const j = i * 3; SP.l[i] -= dt; SP.v[j + 1] -= 22 * dt; for (let q = 0; q < 3; q++) SP.p[j + q] += SP.v[j + q] * dt; if (SP.p[j + 1] < .05) { SP.p[j + 1] = .05; SP.v[j + 1] *= -.45; } } for (const k of ['position', 'col', 'life']) SP.g.attributes[k].needsUpdate = true; }

// ---- Panneaux dessinés (portique, record, bonus)
function plate(w, h, tex) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: { ...U, map: { value: tex } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: BEND + `varying vec2 vU; varying float vD; void main(){ vU=uv; vec4 p=modelMatrix*vec4(position,1.); vD=-p.z; gl_Position=projectionMatrix*viewMatrix*vec4(bend(p.xyz),1.); }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vU; varying float vD; void main(){ vec4 c=texture2D(map,vU); float f=1.-smoothstep(300.,480.,vD); gl_FragColor=vec4(c.rgb,c.a*f); }`,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }));
  m.frustumCulled = false; m.renderOrder = 4; m.visible = false; scene.add(m); return m;
}
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }
function bannerTex(txt, col, bg) { return canvasTex(1024, 128, (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.font = 'italic 900 100px "Exo 2",Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(txt, w / 2, h / 2 + 6, w - 60); }); }

const POWERS = {
  nitro:  { name: 'Turbo plein',  col: '#ff3dac', dur: 0 },
  shield: { name: 'Bouclier',     col: '#29e6ff', dur: 0 },
  magnet: { name: 'Aimant',       col: '#ffb03a', dur: 9 },
  chrono: { name: 'Temps +6 s',   col: '#66ffb0', dur: 0 },
  hyper:  { name: 'Hyperdrive',   col: '#fff07a', dur: 5.5 },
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
let gate, recordLine;
function buildBanners() { gate = plate(20, 2.5, bannerTex('CHECKPOINT  ›››', '#0a0420', '#fff07a')); recordLine = plate(19, 2.4, bannerTex('TON RECORD', '#ffffff', 'rgba(255,61,172,.6)')); }

// ---------------------------------------------------------------- Post-traitement
const GFX = { r: null, q: 1, dpr: 1, blur: 0, flash: [0, 0, 0], flashA: 0, w: 0, h: 0 };
const VS = `varying vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const mk = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, depthTest: false, depthWrite: false });
const brightM = mk({ t: { value: null } }, `varying vec2 v; uniform sampler2D t; void main(){ vec4 c=texture2D(t,v); gl_FragColor=vec4(c.rgb*c.a,1.); }`);
const blurM = mk({ t: { value: null }, d: { value: new THREE.Vector2() } }, `varying vec2 v; uniform sampler2D t; uniform vec2 d; void main(){ vec3 c=texture2D(t,v).rgb*.227; c+=(texture2D(t,v+d*1.385).rgb+texture2D(t,v-d*1.385).rgb)*.316; c+=(texture2D(t,v+d*3.23).rgb+texture2D(t,v-d*3.23).rgb)*.0703; gl_FragColor=vec4(c,1.); }`);
const finalM = mk({ t: { value: null }, b1: { value: null }, b2: { value: null }, c: { value: new THREE.Vector2(.5, .5) }, blur: { value: 0 }, fl: { value: new THREE.Vector4() }, uT: U.uT }, `
varying vec2 v; uniform sampler2D t,b1,b2; uniform vec2 c; uniform float blur,uT; uniform vec4 fl;
void main(){ vec2 d=v-c; float r=length(d); vec3 col;
  if(blur>.004){ float k=blur*smoothstep(.12,.75,r); vec3 a=vec3(0.); for(int i=0;i<7;i++){ float f=float(i)/6.; vec2 u=v-d*k*f; float ca=k*.12; a+=vec3(texture2D(t,u-d*ca).r,texture2D(t,u).g,texture2D(t,u+d*ca).b); } col=a/7.; } else col=texture2D(t,v).rgb;
  col+=texture2D(b1,v).rgb*.75+texture2D(b2,v).rgb*1.05;
  float vg=dot(v-.5,v-.5); col*=1.-vg*.75; col=mix(col,fl.rgb,fl.a*(.35+vg*1.6));
  col=1.-exp(-col*1.45); col=pow(col,vec3(1.16)); col=max(mix(vec3(dot(col,vec3(.3,.59,.11))),col,1.22),0.); float n=fract(sin(dot(gl_FragCoord.xy+uT,vec2(12.9898,78.233)))*43758.5); gl_FragColor=vec4(col+(n-.5)/90.,1.); }`);
const fsScene = new THREE.Scene(), fsCam = new THREE.Camera(), fsMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
const RT = {};
function initGfx(canvas) {
  const r = GFX.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = true; r.setPixelRatio(1);
  buildBanners(); resizeGfx();
}
function resizeGfx() {
  const w = innerWidth, h = innerHeight; GFX.dpr = Math.min(devicePixelRatio || 1, 2) * GFX.q; const W = Math.max(2, Math.round(w * GFX.dpr)), H = Math.max(2, Math.round(h * GFX.dpr));
  if (W === GFX.w && H === GFX.h) return; GFX.w = W; GFX.h = H; GFX.r.setSize(W, H, false); for (const k in RT) RT[k].dispose();
  const mkRT = (d, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(W / d)), Math.max(2, Math.round(H / d)), { depthBuffer: false, ...o });
  RT.main = mkRT(1, { depthBuffer: true, samples: GFX.q > .7 ? 4 : 0 }); RT.a = mkRT(4); RT.b = mkRT(4); RT.c = mkRT(12); RT.d = mkRT(12);
  camera.aspect = w / h; U.uRes.value.set(W, H);
}
function pass(m, rt) { fsMesh.material = m; GFX.r.setRenderTarget(rt); GFX.r.render(fsScene, fsCam); }
const _v = new THREE.Vector3();
function render() {
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  // Le ciel suit la fin visible de la route : l'horizon ne se décolle jamais du sol
  const e = U.uPath.value[PATH_N - 2], tn = Math.tan(camera.fov * Math.PI / 360); _v.set(e.x * .55, e.y, -(PATH_N - 2) * PATH_STEP).project(camera);
  U.uHor.value.set(_v.x, _v.y); U.uAsp.value.set(tn * camera.aspect, tn);
  const r = GFX.r; r.setRenderTarget(RT.main); r.render(scene, camera);
  brightM.uniforms.t.value = RT.main.texture; pass(brightM, RT.a);
  const bl = (s, d, x, y) => { blurM.uniforms.t.value = s.texture; blurM.uniforms.d.value.set(x, y); pass(blurM, d); };
  bl(RT.a, RT.b, 1 / RT.a.width, 0); bl(RT.b, RT.a, 0, 1 / RT.a.height); bl(RT.a, RT.c, 1.5 / RT.a.width, 0); bl(RT.c, RT.d, 1 / RT.c.width, 0); bl(RT.d, RT.c, 0, 1 / RT.c.height); bl(RT.c, RT.d, 2.2 / RT.c.width, 0); bl(RT.d, RT.c, 0, 2.2 / RT.c.height);
  const f = finalM.uniforms; f.t.value = RT.main.texture; f.b1.value = RT.a.texture; f.b2.value = RT.c.texture; f.c.value.set(clamp(_v.x * .5 + .5, .2, .8), clamp(_v.y * .5 + .5, .3, .8)); f.blur.value = GFX.blur; f.fl.value.set(...GFX.flash, GFX.flashA);
  pass(finalM, null);
}
