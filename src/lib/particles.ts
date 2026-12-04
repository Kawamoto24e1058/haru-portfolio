/**
 * 文字と画面写真のあいだを行き来する粒子（WebGL、ライブラリなし）。
 * 各「形」を画面の位置に合わせて点の集まりに変換し、2つの形のあいだを頂点シェーダーで補間する。
 */

export type Shape =
  | { kind: 'text'; text: string; box: () => Box }
  | { kind: 'image'; src: string; box: () => Box };

export interface Box { x: number; y: number; w: number; h: number }

const VS = `
attribute vec2 a_from;
attribute vec2 a_to;
attribute vec3 a_cf;
attribute vec3 a_ct;
attribute float a_rnd;
uniform float u_t;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_aspect;
uniform float u_size;
varying vec3 v_col;
varying float v_fade;
void main() {
  float d = a_rnd * 0.4;
  float t = clamp((u_t - d) / 0.6, 0.0, 1.0);
  t = t * t * (3.0 - 2.0 * t);
  vec2 p = mix(a_from, a_to, t);
  // 移動の途中で、少し渦を巻くように散る
  float arc = sin(t * 3.14159);
  float ang = a_rnd * 6.2831 + u_time * 0.35;
  p += arc * vec2(cos(ang), sin(ang)) * (0.12 + 0.25 * fract(a_rnd * 13.7));
  // 止まっているあいだも、わずかに揺れる
  p += vec2(sin(u_time * 1.3 + a_rnd * 40.0), cos(u_time * 1.1 + a_rnd * 30.0)) * 0.0018;
  // カーソルから逃げる
  vec2 dv = p - u_mouse;
  dv.x *= u_aspect;
  float dist = length(dv);
  vec2 push = dv / (dist + 1e-4) * 0.09 * exp(-dist * dist * 70.0);
  push.x /= u_aspect;
  p += push;
  gl_Position = vec4(p, 0.0, 1.0);
  gl_PointSize = u_size * (1.0 + arc * 0.6);
  v_col = mix(a_cf, a_ct, t);
  v_fade = 1.0 - arc * 0.35;
}`;

const FS = `
precision mediump float;
varying vec3 v_col;
varying float v_fade;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = dot(c, c);
  if (r > 0.25) discard;
  gl_FragColor = vec4(v_col * v_fade, 1.0);
}`;

interface Target { pos: Float32Array; col: Float32Array }

export class Particles {
  private gl: WebGLRenderingContext;
  private prog: WebGLProgram;
  private n: number;
  private targets: (Target | undefined)[] = [];
  private gen = 0;
  private scatter: Target;
  private buf: Record<string, WebGLBuffer> = {};
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private pair = [-1, -1];
  private images = new Map<string, HTMLImageElement>();
  private w = 1;
  private h = 1;
  private dpr = 1;
  mouse = [9, 9];

  static supported(canvas: HTMLCanvasElement) {
    return !!canvas.getContext('webgl', { antialias: false });
  }

  constructor(private canvas: HTMLCanvasElement, private shapes: Shape[], n: number) {
    this.n = n;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: false })!;
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    gl.useProgram(p);
    this.prog = p;
    for (const u of ['u_t', 'u_time', 'u_mouse', 'u_aspect', 'u_size']) this.loc[u] = gl.getUniformLocation(p, u);
    const rnd = new Float32Array(n);
    for (let i = 0; i < n; i++) rnd[i] = Math.random();
    this.attr('a_rnd', rnd, 1);
    this.scatter = this.randomTarget();
  }

  private attr(name: string, data: Float32Array, size: number) {
    const gl = this.gl;
    let b = this.buf[name];
    if (!b) { b = gl.createBuffer()!; this.buf[name] = b; }
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    const l = gl.getAttribLocation(this.prog, name);
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0);
  }

  private randomTarget(): Target {
    const pos = new Float32Array(this.n * 2);
    const col = new Float32Array(this.n * 3);
    for (let i = 0; i < this.n; i++) {
      pos[i * 2] = Math.random() * 2.4 - 1.2;
      pos[i * 2 + 1] = Math.random() * 2.4 - 1.2;
      col.set([0.35, 0.36, 0.42], i * 3);
    }
    return { pos, col };
  }

  /** 画像を読み込み、すべての形を点に変換する */
  async load() {
    await Promise.all(this.shapes.map((s) => (s.kind === 'image' ? this.img(s.src) : document.fonts?.load(`700 200px ZKGN`))));
    this.resize();
  }

  private img(src: string) {
    return new Promise<void>((ok) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => { this.images.set(src, im); ok(); };
      im.onerror = () => ok();
      im.src = src;
    });
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    // 最初の形だけすぐ作り、残りは手が空いたときに1つずつ作る（読み込み直後の処理を軽くするため）
    const gen = ++this.gen;
    this.targets = this.shapes.map((sh, i) => (i === 0 ? this.sample(sh) : undefined));
    this.pair = [-1, -1];
    const later = (i: number) => {
      if (gen !== this.gen || i >= this.shapes.length) return;
      if (!this.targets[i]) this.targets[i] = this.sample(this.shapes[i]);
      const idle = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
      if (idle) idle(() => later(i + 1), { timeout: 600 }); else setTimeout(() => later(i + 1), 50);
    };
    setTimeout(() => later(1), 400);
  }

  private target(i: number): Target {
    return (this.targets[i] ??= this.sample(this.shapes[i]));
  }

  /** 形を描いて、色のある画素から n 個の点を選ぶ */
  private sample(s: Shape): Target {
    const box = s.box();
    const k = Math.min(1, Math.sqrt((this.n * 5) / Math.max(1, box.w * box.h)));
    const bw = Math.max(8, Math.round(box.w * k));
    const bh = Math.max(8, Math.round(box.h * k));
    const c = document.createElement('canvas');
    c.width = bw; c.height = bh;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    if (s.kind === 'text') {
      let size = bh * 0.86;
      x.font = `700 ${size}px ZKGN, sans-serif`;
      const tw = x.measureText(s.text).width;
      if (tw > bw) { size *= bw / tw; x.font = `700 ${size}px ZKGN, sans-serif`; }
      x.fillStyle = '#fff';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(s.text, bw / 2, bh / 2);
    } else {
      const im = this.images.get(s.src);
      if (im) x.drawImage(im, 0, 0, bw, bh);
    }
    const d = x.getImageData(0, 0, bw, bh).data;
    const pos = new Float32Array(this.n * 2);
    const col = new Float32Array(this.n * 3);
    const put = (i: number, j: number) => {
      const px = (j % bw) + Math.random();
      const py = Math.floor(j / bw) + Math.random();
      pos[i * 2] = ((box.x + (px / bw) * box.w) / this.w) * 2 - 1;
      pos[i * 2 + 1] = 1 - ((box.y + (py / bh) * box.h) / this.h) * 2;
    };
    if (s.kind === 'text') {
      const cand: number[] = [];
      for (let i = 0; i < bw * bh; i++) if (d[i * 4 + 3] > 140) cand.push(i);
      if (!cand.length) return this.randomTarget();
      for (let i = 0; i < this.n; i++) { put(i, cand[(Math.random() * cand.length) | 0]); col.set([0.96, 0.95, 0.92], i * 3); }
      return { pos, col };
    }
    // 画面写真：明るさが変わる所（輪郭・文字・ボタンの縁）に点を集め、線画のように見せる
    const L = new Float32Array(bw * bh);
    for (let i = 0; i < bw * bh; i++) L[i] = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255;
    const edge: number[] = [];
    const fill: number[] = [];
    for (let y = 1; y < bh - 1; y++) {
      for (let xx = 1; xx < bw - 1; xx++) {
        const i = y * bw + xx;
        const g = Math.abs(L[i + 1] - L[i - 1]) + Math.abs(L[i + bw] - L[i - bw]);
        if (g > 0.16) edge.push(i); else fill.push(i);
      }
    }
    if (!edge.length) return this.randomTarget();
    const nFill = Math.round(this.n * 0.1);
    for (let i = 0; i < this.n; i++) {
      const isFill = i < nFill && fill.length > 0;
      const j = isFill ? fill[(Math.random() * fill.length) | 0] : edge[(Math.random() * edge.length) | 0];
      put(i, j);
      const r = d[j * 4] / 255, g = d[j * 4 + 1] / 255, b = d[j * 4 + 2] / 255;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (isFill) col.set([0.16, 0.16, 0.18], i * 3); // 画面の面は、うっすら
      else if (sat > 0.25) col.set([0.2 + r * 0.8, 0.2 + g * 0.8, 0.25 + b * 0.75], i * 3); // 色のある所は、その色で
      else col.set([0.93, 0.92, 0.88], i * 3);
    }
    return { pos, col };
  }

  /** from（-1 は散らばった状態）から to への途中 t を描く */
  draw(from: number, to: number, t: number, time: number) {
    const gl = this.gl;
    if (this.pair[0] !== from || this.pair[1] !== to) {
      const a = from < 0 ? this.scatter : this.target(from);
      const b = this.target(to);
      this.attr('a_from', a.pos, 2); this.attr('a_cf', a.col, 3);
      this.attr('a_to', b.pos, 2); this.attr('a_ct', b.col, 3);
      this.pair = [from, to];
    }
    gl.uniform1f(this.loc.u_t, t);
    gl.uniform1f(this.loc.u_time, time);
    gl.uniform2f(this.loc.u_mouse, this.mouse[0], this.mouse[1]);
    gl.uniform1f(this.loc.u_aspect, this.w / this.h);
    gl.uniform1f(this.loc.u_size, (this.w < 700 ? 1.9 : 2.3) * this.dpr);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, this.n);
  }

  /** 画面上の座標（CSSピクセル）を、カーソル用の座標に変換する */
  setMouse(cx: number, cy: number) {
    const r = this.canvas.getBoundingClientRect();
    this.mouse = [((cx - r.left) / r.width) * 2 - 1, 1 - ((cy - r.top) / r.height) * 2];
  }
}
