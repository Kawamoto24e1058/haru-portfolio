/**
 * サイト全体を1枚の地図にする。WebGL2 で大きな島を描き、ドラッグ・ホイール・ピンチ・ダブルクリックで動かす。
 * 遠く：地形だけ（代表作などのある所だけ、ほのかに灯る）
 * 近づく：代表作と自己紹介などの場所が建ち、名前が出る → ほかの作品 → 小さな制作物、の順に見えてくる
 * いちばん近く：真ん中の場所の中身を出す。
 * 文字はすべて HTML（読み上げ・選択・リンクができるように）。位置だけを毎フレーム合わせる。
 */
import { Mesh, R, type Spot, type Style, TIER_NO, type Terrain, type Tier, building, heightAt, lights, makeTerrain, placeAll, terrainMesh, trees } from './island-gen';
import { type M4, inv, lookAt, mul, persp, xf } from './mat4';
import { isMotionOff, onMotion } from './motion';
import { frame, onQuality, perf } from './perf';

export interface Item {
  key: string;
  tier: Tier;
  style: Style;
  title: string;
  sub?: string;
  /** 色を抑える（非公開の制作物） */
  muted?: boolean;
  /** 海辺に置く */
  coast?: boolean;
  /** 中身が長い（自己紹介など）。大きな面で出す */
  wide?: boolean;
  card: () => HTMLElement;
}

// ---------- 見え方の段階（カメラの距離） ----------
/** この距離より近づくと、その種類の建物が生えはじめる。featured, section, work, repo, 木 */
const SHOW = [95, 95, 34, 17, 60];
/** この距離より近いと、真ん中の場所の中身を自動で出す */
const AUTO = [17, 16, 10, 7];
/** 選んだときに寄る距離 */
const NEAR = [12, 11.5, 8, 5.5];
const FOG = [0.21, 0.27, 0.33];

// ---------- シェーダー ----------
const LIT_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aCol; layout(location=2) in vec4 aExt; layout(location=3) in vec4 aGrp;
uniform mat4 uVP; uniform float uGrow[5];
out vec3 vPos, vColS; flat out vec3 vCol; flat out vec2 vInfo; out vec2 vUv;
void main(){
  vec3 p=aPos; vColS=aCol;
  if(aGrp.w>-.5){ float g=uGrow[int(aGrp.w+.5)]; p=aGrp.xyz+(aPos-aGrp.xyz)*g; if(g<.01) p=vec3(0.,-99.,0.); }
  vPos=p; vCol=aCol; vInfo=aExt.xy; vUv=aExt.zw; gl_Position=uVP*vec4(p,1.);
}`;
const LIT_FS = `#version 300 es
precision highp float;
in vec3 vPos, vColS; flat in vec3 vCol; flat in vec2 vInfo; in vec2 vUv;
uniform vec3 uSun, uEye, uFog; uniform vec2 uFogR; uniform float uT, uFocus, uSmooth;
out vec4 o;
void main(){
  vec3 n=normalize(cross(dFdx(vPos),dFdy(vPos)));
  float dif=max(dot(n,uSun),0.);
  vec3 c=mix(vCol,vColS,uSmooth)*(vec3(.34,.38,.48)*(.6+.4*n.y)+vec3(1.,.9,.76)*dif*.95);
  if(vPos.y<0.) c=mix(c,vec3(.05,.17,.24),clamp(.25-vPos.y*.3,0.,1.));
  if(vInfo.x>.5){
    vec2 g=fract(vUv*vec2(6.,6.5));
    float w=step(.3,g.x)*step(g.x,.7)*step(.28,g.y)*step(g.y,.72)*step(.12,vUv.y);
    float fl=.82+.18*sin(uT*1.4+vInfo.y*2.3+floor(vUv.x*6.)*1.9+floor(vUv.y*6.5));
    c=mix(c,vec3(1.,.74,.38)*1.35*fl,w);
  }
  if(abs(vInfo.y-uFocus)<.5) c+=vec3(.12,.09,.05);
  float f=smoothstep(uFogR.x,uFogR.y,distance(vPos,uEye));
  o=vec4(mix(c,uFog,f),1.);
}`;
const WATER_VS = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uVP; out vec3 vP;
void main(){ vP=aPos; gl_Position=uVP*vec4(aPos,1.); }`;
const WATER_FS = `#version 300 es
precision highp float;
in vec3 vP; uniform vec3 uEye, uFog; uniform vec2 uFogR; uniform float uT; out vec4 o;
void main(){
  vec3 v=normalize(uEye-vP);
  float a=mix(.55,.9,pow(1.-abs(v.y),2.));
  vec3 c=vec3(.15,.38,.49);
  float s=sin(vP.x*1.7+uT*.6)*sin(vP.z*1.9-uT*.5);
  c*=.95+.05*s;
  // 地形の外（下に何もない所）は、地形の上の海と同じ見た目になるように塗りつぶす
  float e=smoothstep(${(R * 0.8).toFixed(1)},${(R * 0.97).toFixed(1)},max(abs(vP.x),abs(vP.z)));
  vec3 pre=mix(c*a,vec3(.15,.38,.49)*a+vec3(.05,.17,.24)*(1.-a),e); a=mix(a,1.,e); c=pre/a;
  float f=smoothstep(uFogR.x,uFogR.y,distance(vP,uEye));
  c=mix(c,uFog,f); a=mix(a,1.,f);
  o=vec4(c*a,a);
}`;
const GLOW_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aB; layout(location=2) in vec2 aOff;
uniform mat4 uVP; uniform float uRad; out vec2 vB; out float vPh;
void main(){
  vB=aB; vPh=fract(sin(dot(aPos.xz,vec2(12.9898,78.233)))*43758.5);
  gl_Position=uVP*vec4(aPos+vec3(aOff.x,0.,aOff.y)*uRad,1.);
}`;
// 遠くからの灯り：芯の光と、外へ広がる波紋（地図アプリの「ここ」の印のように）。代表作は暖色、自己紹介などは寒色
const GLOW_FS = `#version 300 es
precision highp float;
in vec2 vB; in float vPh; uniform float uT, uOn, uBeam; out vec4 o;
void main(){
  float a; vec3 c;
  if(uBeam>.5){ a=pow(1.-vB.x,1.6)*(.3+.12*sin(uT*1.5)); c=vec3(1.,.78,.45); }
  else {
    float t=vB.x, hot=step(.9,vB.y);
    float core=exp(-t*t*60.)*1.4+exp(-t*t*9.)*.35;
    float ph=fract(uT*.42+vPh), ph2=fract(uT*.42+vPh+.5);
    float ring=(exp(-pow((t-ph)*10.,2.))*(1.-ph)+exp(-pow((t-ph2)*10.,2.))*(1.-ph2))*.85;
    a=(core+ring)*mix(.55,1.,hot);
    c=mix(vec3(.62,.82,1.),vec3(1.,.72,.36),hot);
  }
  a*=uOn;
  o=vec4(c*a,min(a,1.));
}`;

function prog(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const sh = gl.createShader(t)!;
    gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader');
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
  const u: Record<string, WebGLUniformLocation | null> = {};
  return { p, u: (n: string) => (n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n))) };
}

interface Geo { vao: WebGLVertexArrayObject; n: number; bufs: WebGLBuffer[] }

function upload(gl: WebGL2RenderingContext, m: Mesh): Geo {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const bufs: WebGLBuffer[] = [];
  const attr = (loc: number, data: number[], size: number) => {
    const b = gl.createBuffer()!; bufs.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };
  attr(0, m.pos, 3); attr(1, m.col, 3); attr(2, m.ext, 4); attr(3, m.grp, 4);
  const ib = gl.createBuffer()!; bufs.push(ib);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, n: m.idx.length, bufs };
}
function uploadRaw(gl: WebGL2RenderingContext, data: Float32Array, layout: [number, number][]): Geo {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const b = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const stride = layout.reduce((s, [, n]) => s + n, 0);
  let off = 0;
  for (const [loc, n] of layout) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride * 4, off * 4); off += n; }
  gl.bindVertexArray(null);
  return { vao, n: data.length / stride, bufs: [b] };
}

const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- 本体 ----------
export interface IslandUI {
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  labels: HTMLElement;
  card: HTMLElement;
  onSeed?: (seed: number) => void;
}

interface Placed { item: Item; spot: Spot; top: number; id: number; t: number; label: HTMLButtonElement; size?: number[] }

export const FOV = 0.7;

export class Island {
  private gl: WebGL2RenderingContext;
  private lit; private water; private glow;
  private geo: { terrain?: Geo; props?: Geo; water?: Geo; disc?: Geo; beam?: Geo } = {};
  private placed: Placed[] = [];
  private terrain!: Terrain;
  seed = 0;
  // カメラ
  private tx = 0; private tz = 0; private d = 100; private ty = 0;
  private dMax = 100; private readonly dMin = 3.5;
  private vp: M4 = new Float32Array(16); private ivp: M4 = new Float32Array(16);
  private eye = [0, 0, 0];
  private W = 1; private H = 1;
  private grow = new Float32Array(5);
  private landC = [0, 0];
  // 状態
  private selected: Placed | null = null;
  private focus: Placed | null = null;
  private autoOff = false;
  private fly: { t0: number; dur: number; from: number[]; to: number[] } | null = null;
  private dirty = true; private raf = 0; private visible = true; private lastInput = 0; private lastDraw = 0;
  private t0 = performance.now();

  constructor(private ui: IslandUI, private items: Item[]) {
    const gl = ui.canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.lit = prog(gl, LIT_VS, LIT_FS);
    this.water = prog(gl, WATER_VS, WATER_FS);
    this.glow = prog(gl, GLOW_VS, GLOW_FS);
    this.bind();
    new ResizeObserver(() => this.resize()).observe(ui.stage);
    new IntersectionObserver((en) => { this.visible = en[0].isIntersecting; this.kick(); }).observe(ui.stage);
    document.addEventListener('visibilitychange', () => this.kick());
    onQuality(() => this.resize());
    onMotion(() => this.kick());
    ui.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ui.stage.classList.add('is-lost'); });
  }

  /** 島を作る（作り直す） */
  /** intro=false のときは、地球儀から降りてくる位置（島の真上・いちばん遠く）で止めて待つ */
  build(seed: number, intro = true) {
    const gl = this.gl;
    for (const g of Object.values(this.geo)) if (g) { gl.deleteVertexArray(g.vao); g.bufs.forEach((b) => gl.deleteBuffer(b)); }
    this.seed = seed;
    const t = this.terrain = makeTerrain(seed);
    const spots = placeAll(t, this.items.map((i) => ({ tier: i.tier, coast: i.coast })), seed);
    const props = new Mesh();
    const lit: { x: number; y: number; z: number; top: number; glow: number }[] = [];
    this.ui.labels.textContent = '';
    this.placed = this.items.map((item, k) => {
      const id = k + 1;
      const b = building(props, t, spots[k], item.tier, item.style, id, !!item.muted, seed);
      lit.push({ ...spots[k], top: b.top, glow: b.glow });
      return { item, spot: spots[k], top: b.top, id, t: TIER_NO[item.tier], label: this.label(item, k) };
    });
    trees(props, t, spots, seed);
    let cx = 0, cz = 0, n = 0;
    for (const p of this.placed) if (p.t <= 1) { cx += p.spot.x; cz += p.spot.z; n++; }
    this.landC = n ? [cx / n, cz / n] : [0, 0];
    const L = lights(lit);
    this.geo.terrain = upload(gl, terrainMesh(t));
    this.geo.props = upload(gl, props);
    const S = R * 12;
    this.geo.water = uploadRaw(gl, new Float32Array([-S, 0, -S, S, 0, -S, S, 0, S, -S, 0, -S, S, 0, S, -S, 0, S]), [[0, 3]]);
    this.geo.disc = uploadRaw(gl, L.disc, [[0, 3], [1, 2], [2, 2]]);
    this.geo.beam = uploadRaw(gl, L.beam, [[0, 3], [1, 2]]);
    this.selected = null;
    this.setFocus(null);
    this.resize();
    if (intro) this.home(!isMotionOff(), true);
    else { this.fly = null; this.tx = 0; this.tz = 0; this.d = this.dMax; this.touch(); }
    this.ui.onSeed?.(seed);
  }

  private label(item: Item, k: number) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `il-lb il-lb--${item.tier}`;
    b.tabIndex = item.tier === 'repo' ? -1 : 0;
    const strong = document.createElement('b');
    strong.textContent = item.title;
    b.append(strong);
    if (item.sub) { const s = document.createElement('small'); s.textContent = item.sub; b.append(s); }
    b.addEventListener('click', () => this.select(k));
    this.ui.labels.append(b);
    return b;
  }

  // ---------- カメラ ----------
  private zoomT() { return Math.min(1, Math.max(0, (Math.log(this.d) - Math.log(this.dMin)) / (Math.log(this.dMax) - Math.log(this.dMin)))); }
  /** 遠くは真上から（地図）、近づくほど斜めから（街並み） */
  private pitch() { return 0.72 + 0.8 * sstep(0.15, 0.85, this.zoomT()); }
  private update() {
    const p = this.pitch();
    const gy = Math.max(0, heightAt(this.terrain, this.tx, this.tz));
    this.ty = gy * sstep(40, 12, this.d);
    this.eye = [this.tx, this.ty + this.d * Math.sin(p), this.tz + this.d * Math.cos(p)];
    const proj = persp(FOV, this.W / this.H, Math.max(0.05, this.d * 0.03), this.d * 8 + 200, 0);
    this.vp = mul(proj, lookAt(this.eye, [this.tx, this.ty, this.tz]));
    this.ivp = inv(this.vp);
  }
  private clampT() {
    const m = R * 0.9;
    this.tx = Math.min(m, Math.max(-m, this.tx)); this.tz = Math.min(m, Math.max(-m, this.tz));
    this.d = Math.min(this.dMax, Math.max(this.dMin, this.d));
  }
  /** 画面上の点 → 地面（見ている所の高さの面）の点 */
  private ground(sx: number, sy: number) {
    const nx = (sx / this.W) * 2 - 1, ny = 1 - (sy / this.H) * 2;
    const a = xf(this.ivp, nx, ny, -1), b = xf(this.ivp, nx, ny, 1);
    const p0 = [a[0] / a[3], a[1] / a[3], a[2] / a[3]], p1 = [b[0] / b[3], b[1] / b[3], b[2] / b[3]];
    const dy = p1[1] - p0[1];
    if (Math.abs(dy) < 1e-6) return null;
    const t = (this.ty - p0[1]) / dy;
    if (t < 0) return null;
    return [p0[0] + (p1[0] - p0[0]) * t, p0[2] + (p1[2] - p0[2]) * t];
  }
  private screen(x: number, y: number, z: number) {
    const c = xf(this.vp, x, y, z);
    if (c[3] <= 0) return null;
    return [((c[0] / c[3]) * 0.5 + 0.5) * this.W, (1 - ((c[1] / c[3]) * 0.5 + 0.5)) * this.H];
  }

  pan(x0: number, y0: number, x1: number, y1: number) {
    const a = this.ground(x0, y0), b = this.ground(x1, y1);
    if (!a || !b) return;
    this.tx += a[0] - b[0]; this.tz += a[1] - b[1];
    this.autoOff = false;
    this.clampT(); this.touch();
  }
  zoomAt(sx: number, sy: number, k: number) {
    const a = this.ground(sx, sy);
    this.d *= k; this.autoOff = false; this.clampT(); this.update();
    const b = this.ground(sx, sy);
    if (a && b) { this.tx += a[0] - b[0]; this.tz += a[1] - b[1]; this.clampT(); }
    this.touch();
  }
  zoomBy(k: number) { this.fly = null; this.zoomAt(this.W / 2, this.H / 2, k); }

  private flyTo(x: number, z: number, d: number, animate = !isMotionOff(), dur = 1200) {
    this.fly = null;
    if (!animate) { this.tx = x; this.tz = z; this.d = d; this.clampT(); this.touch(); return; }
    this.fly = { t0: performance.now(), dur: dur + Math.min(900, Math.hypot(x - this.tx, z - this.tz) * 12), from: [this.tx, this.tz, this.d], to: [x, z, d] };
    this.touch();
  }
  /** 全体が見える位置へ */
  home(animate = !isMotionOff(), intro = false) {
    this.selected = null;
    const [x, z] = [this.landC[0] * 0.3, this.landC[1] * 0.3];
    if (intro && animate) { this.tx = x; this.tz = z; this.d = this.dMax; this.fly = { t0: performance.now(), dur: 2000, from: [x, z, this.dMax], to: [x, z, this.dMax * 0.88] }; this.touch(); }
    else this.flyTo(x, z, this.dMax * 0.88, animate);
  }
  /** 地球儀から引き継ぐときの高さ（島の半分の幅を、地球の上で何ラジアンにするか s から求める） */
  handoffAlt(s: number) { return (this.dMax * s) / R; }
  get terrainData() { return this.terrain; }
  /** ある種類の場所が全部入るように寄る（例：代表作） */
  fitTier(tier: Tier) {
    const ps = this.placed.filter((p) => p.item.tier === tier);
    if (!ps.length) return;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of ps) { x0 = Math.min(x0, p.spot.x); x1 = Math.max(x1, p.spot.x); z0 = Math.min(z0, p.spot.z); z1 = Math.max(z1, p.spot.z); }
    const span = Math.max(x1 - x0, (z1 - z0) * (this.W / this.H), 10) + 14;
    const d = span / (2 * Math.tan(FOV / 2) * Math.min(1, this.W / this.H));
    this.selected = null;
    this.flyTo((x0 + x1) / 2, (z0 + z1) / 2, Math.min(SHOW[TIER_NO[tier]] * 0.6, Math.max(NEAR[TIER_NO[tier]], d)));
  }
  index(key: string) { return this.items.findIndex((i) => i.key === key); }

  select(k: number) {
    const p = this.placed[k];
    if (!p) return;
    this.selected = p;
    this.autoOff = false;
    this.flyTo(p.spot.x, p.spot.z, NEAR[p.t]);
    this.setFocus(p);
  }
  deselect() { this.autoOff = true; this.selected = null; this.setFocus(null); this.touch(); }
  /** 画面上の点に一番近い場所を選ぶ（まだ見えていない場所は選ばない） */
  pick(sx: number, sy: number) {
    let best = -1, bd = 34;
    this.placed.forEach((p, k) => {
      const g = this.grow[p.t];
      if (g < 0.5) return;
      for (const y of [p.top - 0.05, (p.top + p.spot.y) / 2]) {
        const s = this.screen(p.spot.x, p.spot.y + (y - p.spot.y) * g, p.spot.z);
        if (!s) continue;
        const dd = Math.hypot(s[0] - sx, s[1] - sy) - (p.t <= 1 ? 18 : p.t === 2 ? 8 : 0);
        if (dd < bd) { bd = dd; best = k; }
      }
    });
    if (best >= 0) this.select(best); else this.deselect();
  }

  private setFocus(p: Placed | null) {
    if (p === this.focus) return;
    this.focus = p;
    const card = this.ui.card;
    card.textContent = '';
    if (p) {
      const close = document.createElement('button');
      close.type = 'button'; close.className = 'il-close'; close.textContent = '×';
      close.setAttribute('aria-label', '閉じる');
      close.addEventListener('click', () => this.deselect());
      card.append(close, p.item.card());
      card.scrollTop = 0;
    }
    card.classList.toggle('is-on', !!p);
    card.classList.toggle('is-wide', !!p?.item.wide);
    card.hidden = !p;
    this.placed.forEach((q) => q.label.classList.toggle('is-focus', q === p));
  }

  // ---------- 描画 ----------
  resize() {
    const c = this.ui.canvas;
    const dpr = Math.min(devicePixelRatio || 1, perf.quality >= 2 ? 2 : perf.quality === 1 ? 1.5 : 1);
    this.W = Math.max(1, c.clientWidth); this.H = Math.max(1, c.clientHeight);
    c.width = Math.round(this.W * dpr); c.height = Math.round(this.H * dpr);
    const asp = this.W / this.H;
    this.dMax = (R * 0.98) / (Math.tan(FOV / 2) * Math.min(asp, 1));
    this.clampT();
    this.touch();
  }
  touch() { this.dirty = true; this.lastInput = performance.now(); this.kick(); }
  kick() { if (!this.raf && this.visible && !document.hidden) this.raf = requestAnimationFrame((n) => this.tick(n)); }

  private tick(now: number) {
    this.raf = 0;
    if (!this.visible || document.hidden) return;
    if (this.fly) {
      const k = Math.min(1, (now - this.fly.t0) / this.fly.dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const [a, b] = [this.fly.from, this.fly.to];
      this.tx = a[0] + (b[0] - a[0]) * e; this.tz = a[1] + (b[1] - a[1]) * e;
      // 離れた所への移動は、途中で少し引く（地図アプリのように）
      const hop = Math.min(this.dMax, Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.1);
      const ld = Math.log(a[2]) + (Math.log(b[2]) - Math.log(a[2])) * e;
      this.d = Math.max(Math.exp(ld), hop * Math.sin(Math.PI * e));
      this.clampT();
      if (k >= 1) this.fly = null;
      this.dirty = true;
    }
    const anim = !isMotionOff();
    const idle = now - this.lastInput > 2000;
    if (this.dirty || (anim && (!idle || now - this.lastDraw > 32))) {
      const s = performance.now();
      this.draw(now);
      this.lastDraw = now;
      frame(now, performance.now() - s);
      this.dirty = false;
    }
    if (anim || this.fly) this.kick();
  }

  private draw(now: number) {
    const gl = this.gl;
    this.update();
    for (let i = 0; i < 5; i++) this.grow[i] = sstep(SHOW[i], SHOW[i] * 0.62, this.d);
    this.layout();
    const t = isMotionOff() ? 0 : (now - this.t0) / 1000;
    const fogR = [this.d * 1.4, this.d * 4.5 + 30];
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(FOG[0], FOG[1], FOG[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.useProgram(this.lit.p);
    gl.uniformMatrix4fv(this.lit.u('uVP'), false, this.vp);
    const sun = [-0.45, 0.8, 0.4], l = Math.hypot(...sun);
    gl.uniform3f(this.lit.u('uSun'), sun[0] / l, sun[1] / l, sun[2] / l);
    gl.uniform3f(this.lit.u('uEye'), this.eye[0], this.eye[1], this.eye[2]);
    gl.uniform3f(this.lit.u('uFog'), FOG[0], FOG[1], FOG[2]);
    gl.uniform2f(this.lit.u('uFogR'), fogR[0], fogR[1]);
    gl.uniform1f(this.lit.u('uT'), t);
    gl.uniform1f(this.lit.u('uFocus'), this.focus ? this.focus.id : -1);
    gl.uniform1fv(this.lit.u('uGrow'), this.grow);
    for (const [g, sm] of [[this.geo.terrain, 1], [this.geo.props, 0]] as const) {
      if (!g) continue;
      // 地形は色を滑らかに（地図らしく）、建物と木は面ごとの色（模型らしく）
      gl.uniform1f(this.lit.u('uSmooth'), sm);
      gl.bindVertexArray(g.vao);
      gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (this.geo.water) {
      gl.useProgram(this.water.p);
      gl.uniformMatrix4fv(this.water.u('uVP'), false, this.vp);
      gl.uniform3f(this.water.u('uEye'), this.eye[0], this.eye[1], this.eye[2]);
      gl.uniform3f(this.water.u('uFog'), FOG[0], FOG[1], FOG[2]);
      gl.uniform2f(this.water.u('uFogR'), fogR[0], fogR[1]);
      gl.uniform1f(this.water.u('uT'), t);
      gl.bindVertexArray(this.geo.water.vao);
      gl.drawArrays(gl.TRIANGLES, 0, this.geo.water.n);
    }
    // 灯り：遠いほど地面の丸い光、中くらいで光の柱
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.glow.p);
    gl.uniformMatrix4fv(this.glow.u('uVP'), false, this.vp);
    gl.uniform1f(this.glow.u('uT'), t);
    // 丸い光は、画面上でいつも同じくらいの大きさに見えるよう、距離に合わせて広げる。山に隠れないよう前面に描く
    gl.uniform1f(this.glow.u('uRad'), this.d * 0.075 * Math.min(1, this.W / this.H));
    for (const [g, on, beam] of [[this.geo.disc, sstep(18, 55, this.d), 0], [this.geo.beam, this.grow[0] * sstep(8, 30, this.d), 1]] as const) {
      if (!g || !g.n || on < 0.01) continue;
      if (beam) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
      gl.uniform1f(this.glow.u('uOn'), on);
      gl.uniform1f(this.glow.u('uBeam'), beam);
      gl.bindVertexArray(g.vao);
      gl.drawArrays(gl.TRIANGLES, 0, g.n);
    }
    gl.bindVertexArray(null);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
  }

  /** 名前の札を建物の上に合わせ、見えている建物だけに出す */
  private layout() {
    const z = this.d;
    this.ui.stage.dataset.zoom = z > SHOW[0] * 0.8 ? '0' : z > SHOW[2] * 0.8 ? '1' : '2';
    const c = [this.W / 2, this.H / 2];
    const md = Math.min(this.W, this.H);
    let near: Placed | null = null, nd = md * 0.17;
    // 札が重なったら、優先度の低い方を隠す（選んだ場所 → 代表作 → 自己紹介など → ほかの作品 → 小さな制作物）
    const boxes: number[][] = [];
    const hit = (x0: number, y0: number, x1: number, y1: number) => boxes.some((r) => x0 < r[2] && x1 > r[0] && y0 < r[3] && y1 > r[1]);
    const order = this.focus ? [this.focus, ...this.placed.filter((q) => q !== this.focus)] : this.placed;
    for (const p of order) {
      const g = this.grow[p.t];
      const s = g > 0 ? this.screen(p.spot.x, p.spot.y + (p.top + 0.1 - p.spot.y) * g, p.spot.z) : null;
      const inView = !!s && s[0] > -40 && s[0] < this.W + 40 && s[1] > -20 && s[1] < this.H + 60;
      let on = inView && g > 0.55;
      if (on && p.t === 3 && s) on = Math.hypot(s[0] - c[0], s[1] - c[1]) < md * 0.45;
      if (p === this.focus && s) on = true;
      if (on && s) {
        if (!p.size) { p.label.classList.add('is-on'); p.size = [p.label.offsetWidth, p.label.offsetHeight]; }
        const [w, hh] = p.size;
        let y = s[1];
        for (let k = 0; k < 4 && hit(s[0] - w / 2, y - hh - 8, s[0] + w / 2, y - 8); k++) {
          if (p.t > 1 && p !== this.focus) { on = false; break; }
          y -= hh + 4;
        }
        if (on) {
          boxes.push([s[0] - w / 2 - 2, y - hh - 10, s[0] + w / 2 + 2, y - 6]);
          p.label.style.transform = `translate3d(${s[0].toFixed(1)}px,${y.toFixed(1)}px,0)`;
        }
      }
      p.label.classList.toggle('is-on', on);
      if (s && g > 0.9 && z < AUTO[p.t]) {
        const dd = Math.hypot(s[0] - c[0], s[1] - c[1] - 20);
        if (dd < nd) { nd = dd; near = p; }
      }
    }
    // 近くまで寄ったら、真ん中の場所の中身を出す。選んだ場所は、画面の端へ外れるか離れるまで出し続ける
    if (this.selected && !this.fly) {
      const sp = this.selected;
      const s = this.screen(sp.spot.x, sp.spot.y, sp.spot.z);
      if (!s || Math.hypot(s[0] - c[0], s[1] - c[1]) > md * 0.48 || z > AUTO[sp.t] * 1.8) this.selected = null;
    }
    this.setFocus(this.selected ?? (this.fly ? this.focus : this.autoOff ? null : near));
  }

  private bind() {
    const cv = this.ui.canvas;
    const pts = new Map<number, { x: number; y: number }>();
    let start = { x: 0, y: 0, t: 0, moved: 0 };
    let lastTap = 0;
    const rel = (e: PointerEvent | WheelEvent) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId);
      const p = rel(e);
      pts.set(e.pointerId, p);
      if (pts.size === 1) start = { ...p, t: performance.now(), moved: 0 };
      this.fly = null;
      this.ui.stage.classList.add('is-drag');
    });
    cv.addEventListener('pointermove', (e) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      const p = rel(e);
      if (pts.size === 1) {
        start.moved += Math.hypot(p.x - prev.x, p.y - prev.y);
        this.pan(prev.x, prev.y, p.x, p.y);
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const other = a === prev ? b : a;
        const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(p.x - other.x, p.y - other.y);
        if (d0 > 0 && d1 > 0) this.zoomAt((p.x + other.x) / 2, (p.y + other.y) / 2, d0 / d1);
        this.pan((prev.x + other.x) / 2, (prev.y + other.y) / 2, (p.x + other.x) / 2, (p.y + other.y) / 2);
        start.moved += 99;
      }
      pts.set(e.pointerId, p);
    });
    const up = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size) return;
      this.ui.stage.classList.remove('is-drag');
      if (e.type !== 'pointerup' || start.moved >= 6 || performance.now() - start.t > 600) return;
      const p = rel(e);
      // ダブルタップ（ダブルクリック）で、その場所へ寄る
      const now = performance.now();
      if (now - lastTap < 320) { lastTap = 0; this.fly = null; this.zoomAt(p.x, p.y, 0.45); return; }
      lastTap = now;
      this.pick(p.x, p.y);
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    // サイト全体が地図なので、ホイールとトラックパッドのピンチはいつも地図の拡大縮小にする（ページの拡大にしない）
    this.ui.stage.addEventListener('wheel', (e) => {
      // 中身の面・一覧の上では、その中のスクロールに任せる（ピンチは除く）
      if ((e.target as HTMLElement).closest?.('.il-card, .il-list') && !e.ctrlKey) return;
      e.preventDefault();
      const p = rel(e);
      const k = Math.exp(e.deltaY * (e.ctrlKey ? 0.012 : 0.0018) * (e.deltaMode === 1 ? 16 : 1));
      this.fly = null;
      this.zoomAt(p.x, p.y, k);
    }, { passive: false });
    // キーボード：矢印で移動、+ / - で拡大縮小、0 で全体
    this.ui.stage.addEventListener('keydown', (e) => {
      if (e.target !== this.ui.stage) return;
      const c = [this.W / 2, this.H / 2];
      const s = 80;
      const map: Record<string, () => void> = {
        ArrowLeft: () => this.pan(c[0], c[1], c[0] + s, c[1]), ArrowRight: () => this.pan(c[0], c[1], c[0] - s, c[1]),
        ArrowUp: () => this.pan(c[0], c[1], c[0], c[1] + s), ArrowDown: () => this.pan(c[0], c[1], c[0], c[1] - s),
        '+': () => this.zoomBy(0.7), '=': () => this.zoomBy(0.7), '-': () => this.zoomBy(1.4), '0': () => this.home(),
        Escape: () => this.deselect(),
      };
      const f = map[e.key];
      if (f) { e.preventDefault(); this.fly = null; f(); }
    });
  }
}
