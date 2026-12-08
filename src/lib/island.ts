/**
 * 島の模型を WebGL2 で描き、ドラッグ・ホイール・ピンチで動かす。
 * 遠く → 代表作の名前だけ / 中くらい → ほかの作品の名前 / 近く → 小さな制作物の名前と、中央の建物の中身。
 * 文字はすべて HTML（読み上げ・選択・リンクができるように）。位置だけを毎フレーム合わせる。
 */
import { Mesh, R, heightAt, type Spot, type Terrain, type Tier, baseMesh, beams, building, makeTerrain, placeAll, terrainMesh, trees, waterMesh } from './island-gen';
import { isMotionOff, onMotion } from './motion';
import { frame, onQuality, perf } from './perf';

export interface Item {
  key: string;
  tier: Tier;
  title: string;
  sub?: string;
  /** 色を抑える（非公開の制作物） */
  muted?: boolean;
  card: () => HTMLElement;
}

// ---------- 行列 ----------
type M4 = Float32Array;
const mul = (a: M4, b: M4) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
};
function persp(fovy: number, asp: number, n: number, f: number, shift: number): M4 {
  const t = 1 / Math.tan(fovy / 2);
  const m = new Float32Array(16);
  m[0] = t / asp; m[5] = t; m[8] = -shift; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = (2 * f * n) / (n - f);
  return m;
}
function lookAt(e: number[], c: number[]): M4 {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
  let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = zz, xy = 0, xz = -zx; // up=(0,1,0) × z
  l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
    -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
}
function inv(m: M4): M4 {
  const o = new Float32Array(16);
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * d; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * d;
  o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * d; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * d;
  o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * d; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * d;
  o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * d; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * d;
  o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * d; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * d;
  o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * d; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * d;
  o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * d; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * d;
  o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * d; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * d;
  return o;
}
const xf = (m: M4, x: number, y: number, z: number) => [
  m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14], m[3] * x + m[7] * y + m[11] * z + m[15]];

// ---------- シェーダー ----------
const LIT_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aCol; layout(location=2) in vec4 aExt;
uniform mat4 uVP;
out vec3 vPos; flat out vec3 vCol; flat out vec2 vInfo; out vec2 vUv;
void main(){ vPos=aPos; vCol=aCol; vInfo=aExt.xy; vUv=aExt.zw; gl_Position=uVP*vec4(aPos,1.); }`;
const LIT_FS = `#version 300 es
precision highp float;
in vec3 vPos; flat in vec3 vCol; flat in vec2 vInfo; in vec2 vUv;
uniform vec3 uSun; uniform float uT, uFocus, uMode;
out vec4 o;
void main(){
  if(uMode<.5 && dot(vPos.xz,vPos.xz)>${(R * R).toFixed(1)}) discard;
  vec3 n=normalize(cross(dFdx(vPos),dFdy(vPos)));
  float dif=max(dot(n,uSun),0.);
  vec3 c=vCol*(vec3(.30,.33,.42)*(.6+.4*n.y)+vec3(1.,.9,.76)*dif*.95);
  if(uMode<.5 && vPos.y<0.) c=mix(c,vec3(.05,.17,.24),clamp(.35-vPos.y*1.1,0.,.9));
  if(vInfo.x>.5){
    vec2 g=fract(vUv*vec2(6.,6.5));
    float w=step(.3,g.x)*step(g.x,.7)*step(.28,g.y)*step(g.y,.72)*step(.12,vUv.y);
    float fl=.82+.18*sin(uT*1.4+vInfo.y*2.3+floor(vUv.x*6.)*1.9+floor(vUv.y*6.5));
    c=mix(c,vec3(1.,.74,.38)*1.35*fl,w);
  }
  if(abs(vInfo.y-uFocus)<.5) c+=vec3(.12,.09,.05);
  o=vec4(c,1.);
}`;
const WATER_VS = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uVP; out vec3 vP;
void main(){ vP=aPos; gl_Position=uVP*vec4(aPos,1.); }`;
const WATER_FS = `#version 300 es
precision highp float;
in vec3 vP; uniform vec3 uEye; uniform float uT; out vec4 o;
void main(){
  vec3 v=normalize(uEye-vP);
  float side=step(.001,-vP.y);
  float a=mix(.5,.82,pow(1.-abs(v.y),2.))*(1.-side*.25);
  vec3 c=mix(vec3(.16,.42,.52),vec3(.10,.30,.42),side);
  float s=sin(vP.x*5.7+uT*.9)*sin(vP.z*6.1-uT*.7)+sin((vP.x-vP.z)*8.3-uT*1.3)*.4;
  c*=.93+.07*s*(1.-side);
  o=vec4(c*a,a);
}`;
const BEAM_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aB; uniform mat4 uVP; out vec2 vB;
void main(){ vB=aB; gl_Position=uVP*vec4(aPos,1.); }`;
const BEAM_FS = `#version 300 es
precision highp float;
in vec2 vB; uniform float uT, uOn; out vec4 o;
void main(){
  float a=pow(1.-vB.x,1.6)*(.32+.14*sin(uT*1.5+vB.y*2.1))*uOn;
  o=vec4(vec3(1.,.78,.45)*a,a);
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

interface Geo { vao: WebGLVertexArrayObject; n: number; bufs: WebGLBuffer[]; indexed: boolean }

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
  attr(0, m.pos, 3); attr(1, m.col, 3); attr(2, m.ext, 4);
  const ib = gl.createBuffer()!; bufs.push(ib);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, n: m.idx.length, bufs, indexed: true };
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
  return { vao, n: data.length / stride, bufs: [b], indexed: false };
}

// ---------- 本体 ----------
export interface IslandUI {
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  labels: HTMLElement;
  card: HTMLElement;
  /** 島の番号が変わったとき */
  onSeed?: (seed: number) => void;
}

interface Placed { item: Item; spot: Spot; top: number; id: number; label: HTMLButtonElement; size?: number[] }

const FOV = 0.62;
const YAW = 0.68;

export class Island {
  private gl: WebGL2RenderingContext;
  private lit; private water; private beam;
  private geo: { terrain?: Geo; props?: Geo; water?: Geo; beams?: Geo } = {};
  private placed: Placed[] = [];
  private terrain!: Terrain;
  seed = 0;
  // カメラ
  private tx = 0; private tz = 0; private d = 30;
  private dMax = 30; private readonly dMin = 3.2; private ty = 0.3;
  private vp: M4 = new Float32Array(16); private ivp: M4 = new Float32Array(16);
  private eye = [0, 0, 0];
  private W = 1; private H = 1; private shift = 0;
  // 状態
  private selected: Placed | null = null;
  private focus: Placed | null = null;
  private fly: { t0: number; dur: number; from: number[]; to: number[] } | null = null;
  private dirty = true; private raf = 0; private visible = true; private lastInput = 0; private lastDraw = 0;
  private t0 = performance.now();

  constructor(private ui: IslandUI, private items: Item[]) {
    const gl = ui.canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.lit = prog(gl, LIT_VS, LIT_FS);
    this.water = prog(gl, WATER_VS, WATER_FS);
    this.beam = prog(gl, BEAM_VS, BEAM_FS);
    this.bind();
    new ResizeObserver(() => { this.resize(); }).observe(ui.stage);
    new IntersectionObserver((en) => { this.visible = en[0].isIntersecting; this.kick(); }).observe(ui.stage);
    document.addEventListener('visibilitychange', () => this.kick());
    onQuality(() => this.resize());
    onMotion(() => this.kick());
    ui.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ui.stage.classList.add('is-lost'); });
  }

  /** 島を作る（作り直す） */
  build(seed: number) {
    const gl = this.gl;
    for (const g of Object.values(this.geo)) if (g) { gl.deleteVertexArray(g.vao); g.bufs.forEach((b) => gl.deleteBuffer(b)); }
    this.seed = seed;
    this.terrain = makeTerrain(seed);
    const t = this.terrain;
    const spots = placeAll(t, this.items.map((i) => i.tier), seed);
    const props = new Mesh();
    const rim = baseMesh(t, props);
    const beamList: [number, number, number, number][] = [];
    let fi = 0;
    this.ui.labels.textContent = '';
    this.placed = this.items.map((item, k) => {
      const id = k + 1;
      const b = building(props, t, spots[k], item.tier, id, item.tier === 'featured' ? fi++ : 0, !!item.muted, seed);
      if (b.beam) beamList.push(b.beam);
      return { item, spot: spots[k], top: b.top, id, label: this.label(item, k) };
    });
    trees(props, t, spots, seed);
    this.geo.terrain = upload(gl, terrainMesh(t));
    this.geo.props = upload(gl, props);
    this.geo.water = uploadRaw(gl, waterMesh(rim), [[0, 3]]);
    this.geo.beams = uploadRaw(gl, beams(beamList), [[0, 3], [1, 2]]);
    this.selected = null;
    this.setFocus(null);
    this.resize();
    this.home(!isMotionOff());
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
  private zoomT() { return (Math.log(this.d) - Math.log(this.dMin)) / (Math.log(this.dMax) - Math.log(this.dMin)); }
  private pitch() { return 0.66 + 0.32 * Math.min(1, Math.max(0, this.zoomT())); }
  private update() {
    const p = this.pitch();
    // 見ている所の高さに合わせる（山の上の建物を見るときに、カメラが地面にめり込まないように）
    const ty = this.ty = Math.max(0, heightAt(this.terrain, this.tx, this.tz)) * 0.8 + 0.3;
    this.eye = [this.tx + this.d * Math.cos(p) * Math.sin(YAW), ty + this.d * Math.sin(p), this.tz + this.d * Math.cos(p) * Math.cos(YAW)];
    const proj = persp(FOV, this.W / this.H, 0.1, 200, this.shift);
    this.vp = mul(proj, lookAt(this.eye, [this.tx, ty, this.tz]));
    this.ivp = inv(this.vp);
  }
  private clampT() {
    const r = Math.hypot(this.tx, this.tz), m = R * 0.85;
    if (r > m) { this.tx *= m / r; this.tz *= m / r; }
    this.d = Math.min(this.dMax, Math.max(this.dMin, this.d));
  }
  /** 画面上の点 → 地面（y=0.3）の点 */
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
  zoomBy(k: number) { const c = this.center(); this.zoomAt(c[0], c[1], k); }
  atMax() { return this.d >= this.dMax - 1e-3; }
  private center() { return this.screen(this.tx, this.ty, this.tz) ?? [this.W / 2, this.H / 2]; }

  private flyTo(x: number, z: number, d: number, animate = !isMotionOff()) {
    this.fly = null;
    if (!animate) { this.tx = x; this.tz = z; this.d = d; this.clampT(); this.touch(); return; }
    this.fly = { t0: performance.now(), dur: 1000, from: [this.tx, this.tz, this.d], to: [x, z, d] };
    this.touch();
  }
  /** 全体が見える位置へ */
  home(animate = false) {
    let fx = 0, fz = 0, n = 0;
    for (const p of this.placed) if (p.item.tier === 'featured') { fx += p.spot.x; fz += p.spot.z; n++; }
    const x = n ? (fx / n) * 0.4 : 0, z = n ? (fz / n) * 0.4 : 0;
    this.selected = null;
    if (animate) { this.fly = { t0: performance.now(), dur: 1800, from: [x * 0.2, z * 0.2, this.dMax], to: [x, z, this.dMax * 0.97] }; this.touch(); }
    else this.flyTo(x, z, this.dMax * 0.97, false);
  }

  select(k: number) {
    const p = this.placed[k];
    if (!p) return;
    this.selected = p;
    this.autoOff = false;
    const d = p.item.tier === 'featured' ? 9.5 : p.item.tier === 'work' ? 6 : 4.4;
    this.flyTo(p.spot.x, p.spot.z, d);
    this.setFocus(p);
  }
  /** 中身を閉じたら、次に島を動かすまで自動では開き直さない */
  private autoOff = false;
  deselect() { this.autoOff = true; this.selected = null; this.setFocus(null); this.touch(); }
  /** 画面上の点に一番近い建物を選ぶ */
  pick(sx: number, sy: number) {
    let best = -1, bd = 34;
    this.placed.forEach((p, k) => {
      for (const y of [p.top - 0.05, (p.top + p.spot.y) / 2]) {
        const s = this.screen(p.spot.x, y, p.spot.z);
        if (!s) continue;
        const dd = Math.hypot(s[0] - sx, s[1] - sy) - (p.item.tier === 'featured' ? 18 : p.item.tier === 'work' ? 8 : 0);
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
    }
    card.classList.toggle('is-on', !!p);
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
    // 横長の画面では、左に文字を置くので島を右へずらす
    this.shift = asp > 1.25 && this.W > 900 ? 0.26 : 0;
    const half = Math.tan(FOV / 2) * Math.min(asp * (1 - this.shift * 0.9), 1.15);
    this.dMax = (R + (asp < 1 ? 0.6 : 2.2)) / half;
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
      this.d = Math.exp(Math.log(a[2]) + (Math.log(b[2]) - Math.log(a[2])) * e);
      this.clampT();
      if (k >= 1) this.fly = null;
      this.dirty = true;
    }
    const anim = !isMotionOff();
    // 操作がない間は 30fps に落とす（光の揺らぎだけなので）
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
    this.layout();
    const t = isMotionOff() ? 0 : (now - this.t0) / 1000;
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.useProgram(this.lit.p);
    gl.uniformMatrix4fv(this.lit.u('uVP'), false, this.vp);
    const sun = [-0.45, 0.78, 0.43], l = Math.hypot(...sun);
    gl.uniform3f(this.lit.u('uSun'), sun[0] / l, sun[1] / l, sun[2] / l);
    gl.uniform1f(this.lit.u('uT'), t);
    gl.uniform1f(this.lit.u('uFocus'), this.focus ? this.focus.id : -1);
    for (const [g, mode] of [[this.geo.terrain, 0], [this.geo.props, 1]] as const) {
      if (!g) continue;
      gl.uniform1f(this.lit.u('uMode'), mode);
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
      gl.uniform1f(this.water.u('uT'), t);
      gl.bindVertexArray(this.geo.water.vao);
      gl.drawArrays(gl.TRIANGLES, 0, this.geo.water.n);
    }
    if (this.geo.beams) {
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.beam.p);
      gl.uniformMatrix4fv(this.beam.u('uVP'), false, this.vp);
      gl.uniform1f(this.beam.u('uT'), t);
      // 近づくほど柱は薄くする（建物の中身を読む邪魔をしない）
      gl.uniform1f(this.beam.u('uOn'), 0.12 + 0.88 * Math.min(1, Math.max(0, this.zoomT() * 1.4)));
      gl.bindVertexArray(this.geo.beams.vao);
      gl.drawArrays(gl.TRIANGLES, 0, this.geo.beams.n);
    }
    gl.bindVertexArray(null);
    gl.depthMask(true);
  }

  /** 名前の札を建物の上に合わせ、近さに応じて出し分ける */
  private layout() {
    const z = this.d;
    const stage = z > 15 ? 0 : z > 7.2 ? 1 : 2;
    this.ui.stage.dataset.zoom = String(stage);
    const c = this.center();
    const md = Math.min(this.W, this.H);
    let near: Placed | null = null, nd = md * 0.16;
    // 札が重なったら：代表作は上へずらし、ほかは隠す（選んだ建物 → 代表作 → ほかの作品 → 小さな制作物 の順に優先）
    const boxes: number[][] = [];
    const hit = (x0: number, y0: number, x1: number, y1: number) => boxes.some((r) => x0 < r[2] && x1 > r[0] && y0 < r[3] && y1 > r[1]);
    const order = this.focus ? [this.focus, ...this.placed.filter((q) => q !== this.focus)] : this.placed;
    for (const p of order) {
      const s = this.screen(p.spot.x, p.top + 0.08, p.spot.z);
      const tier = p.item.tier;
      const inView = !!s && s[0] > -40 && s[0] < this.W + 40 && s[1] > -20 && s[1] < this.H + 40;
      let on = inView && (tier === 'featured' || (tier === 'work' && stage >= 1) || (tier === 'repo' && stage === 2));
      if (on && tier === 'repo' && s) on = Math.hypot(s[0] - c[0], s[1] - c[1]) < md * 0.42;
      if (p === this.focus && s) on = true;
      if (on && s) {
        if (!p.size) { p.label.classList.add('is-on'); p.size = [p.label.offsetWidth, p.label.offsetHeight]; }
        const [w, hh] = p.size;
        let y = s[1];
        for (let k = 0; k < 4 && hit(s[0] - w / 2, y - hh - 8, s[0] + w / 2, y - 8); k++) {
          if (tier !== 'featured' && p !== this.focus) { on = false; break; }
          y -= hh + 4;
        }
        if (on) {
          boxes.push([s[0] - w / 2 - 2, y - hh - 10, s[0] + w / 2 + 2, y - 6]);
          p.label.style.transform = `translate3d(${s[0].toFixed(1)}px,${y.toFixed(1)}px,0)`;
        }
      }
      p.label.classList.toggle('is-on', on);
      if (s && stage === 2) {
        const dd = Math.hypot(s[0] - c[0], s[1] - c[1] - 30);
        if (dd < nd) { nd = dd; near = p; }
      }
    }
    // 近くまで寄ったら、真ん中の建物の中身を出す。選んだ建物は、画面の端へ外れるまで出し続ける
    if (this.selected) {
      const s = this.screen(this.selected.spot.x, this.selected.spot.y, this.selected.spot.z);
      if (!this.fly && (!s || Math.hypot(s[0] - c[0], s[1] - c[1]) > md * 0.45 || z > 16)) this.selected = null;
    }
    this.setFocus(this.selected ?? (this.fly ? this.focus : this.autoOff ? null : near));
  }

  private bind() {
    const cv = this.ui.canvas;
    const pts = new Map<number, { x: number; y: number }>();
    let start = { x: 0, y: 0, t: 0, moved: 0 };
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
      if (pts.size === 0) {
        this.ui.stage.classList.remove('is-drag');
        if (e.type === 'pointerup' && start.moved < 6 && performance.now() - start.t < 600) { const p = rel(e); this.pick(p.x, p.y); }
      }
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => {
      // 島が画面の上端まで来ていない（ページの途中）ときと、いちばん引いた状態でさらに引くときは、ページのスクロールに任せる
      if (this.ui.stage.getBoundingClientRect().top < 50) return;
      if (e.deltaY > 0 && this.atMax()) return;
      e.preventDefault();
      const p = rel(e);
      const k = Math.exp(e.deltaY * (e.ctrlKey ? 0.012 : 0.0016) * (e.deltaMode === 1 ? 16 : 1));
      this.fly = null;
      this.zoomAt(p.x, p.y, k);
    }, { passive: false });
    // キーボード：矢印で移動、+ / - で拡大縮小、0 で全体
    this.ui.stage.addEventListener('keydown', (e) => {
      if (e.target !== this.ui.stage) return;
      const c = this.center();
      const s = 60;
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
