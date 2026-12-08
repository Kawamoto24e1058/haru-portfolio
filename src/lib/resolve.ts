/**
 * 「解像度が上がる」画面。
 * 本物の画面写真を GPU でその場で加工し、p = 0 → 1 で「ラフ画 → 設計図 → 本物」に仕上げる。
 *   0.0  ラフ画：輪郭を鉛筆の線にし、少しだけ震わせる（手描きらしさ）。暗い所は斜線
 *   0.5  設計図：青い地に白い輪郭と方眼
 *   1.0  本物：写真そのまま
 * 段階の境目は、斜めに走る光の線で切り替える。
 * WebGPU を優先し、使えなければ WebGL2。どちらも無ければ null（写真をそのまま見せる）。
 * ラフ画・設計図は本物の画面から作った見た目で、当時の下書きではない（画面にもそう書く）。
 */

export interface Resolver {
  kind: 'WebGPU' | 'WebGL2';
  canvas: HTMLCanvasElement;
  draw(p: number, t: number): void;
  resize(): void;
}

// ---------- 2つの描画方式で同じ計算をする（WGSL と GLSL） ----------
const WGSL = /* wgsl */ `
struct U { p: f32, t: f32, tw: f32, th: f32 };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var tex: texture_2d<f32>;
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  var q = array<vec2f, 3>(vec2f(-1., -1.), vec2f(3., -1.), vec2f(-1., 3.));
  var o: VO;
  o.pos = vec4f(q[i], 0., 1.);
  o.uv = vec2f((q[i].x + 1.) * .5, 1. - (q[i].y + 1.) * .5);
  return o;
}
fn S(uv: vec2f) -> vec3f { return textureSampleLevel(tex, smp, uv, 0.).rgb; }
fn L(uv: vec2f) -> f32 { return dot(S(uv), vec3f(.299, .587, .114)); }
fn hash(q: vec2f) -> f32 { return fract(sin(dot(q, vec2f(127.1, 311.7))) * 43758.5453); }
fn edge(uv: vec2f, px: vec2f) -> f32 {
  let a = L(uv + px * vec2f(-1., -1.)); let b = L(uv + px * vec2f(0., -1.)); let c = L(uv + px * vec2f(1., -1.));
  let d = L(uv + px * vec2f(-1., 0.));                                       let f = L(uv + px * vec2f(1., 0.));
  let g = L(uv + px * vec2f(-1., 1.));  let h = L(uv + px * vec2f(0., 1.));  let k = L(uv + px * vec2f(1., 1.));
  let gx = -a - 2. * d - g + c + 2. * f + k;
  let gy = -a - 2. * b - c + g + 2. * h + k;
  return length(vec2f(gx, gy));
}
fn band(d: f32, s: f32) -> f32 { return smoothstep(d - .035, d + .035, s * 1.14 - .07); }
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let uv = i.uv;
  let res = vec2f(u.tw, u.th);
  let px = 1. / res;
  // ラフ画：線を少し震わせる（1秒に8回だけ変える）
  let f = floor(u.t * 8.);
  let cell = floor(uv * vec2f(70., 44.));
  let j = (vec2f(hash(cell + f), hash(cell + f + 7.)) - .5) * px * 2.4;
  let e1 = edge(uv + j, px * 1.2);
  let e = edge(uv, px);
  let l = L(uv);
  let real = S(uv);
  let dark = 1. - l;
  let pp = uv * res;
  let h1 = step(.42, dark) * step(.62, fract((pp.x + pp.y) / 7.)) * .45;
  let h2 = step(.68, dark) * step(.62, fract((pp.x - pp.y) / 7.)) * .45;
  let grain = .975 + .025 * hash(floor(pp));
  let paper = vec3f(.965, .95, .915) * grain;
  let ink = clamp(smoothstep(.07, .3, e1) * .92 + h1 + h2, 0., 1.);
  let sketch = mix(paper, vec3f(.2, .19, .18), ink);
  // 設計図
  let gl = max(step(fract(pp.x / 24.), .045), step(fract(pp.y / 24.), .045));
  let bp = vec3f(.05, .17, .40) + gl * .07;
  let blue = mix(bp, vec3f(.86, .93, 1.), smoothstep(.05, .24, e));
  // 段階：斜めの境目で切り替える
  let s = u.p * 2.;
  let d = uv.x * .76 + uv.y * .24;
  let s1 = clamp(s, 0., 1.);
  let s2 = clamp(s - 1., 0., 1.);
  var col = mix(mix(sketch, blue, band(d, s1)), real, band(d, s2));
  let g1 = exp(-abs(d - (s1 * 1.14 - .07)) * 90.) * step(.001, s1) * step(s1, .999);
  let g2 = exp(-abs(d - (s2 * 1.14 - .07)) * 90.) * step(.001, s2) * step(s2, .999);
  col += vec3f(.45, .75, 1.) * (g1 + g2) * .55;
  return vec4f(col, 1.);
}`;

const GLSL_V = `#version 300 es
out vec2 uv;
void main() {
  vec2 q = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2. - 1.;
  uv = vec2((q.x + 1.) * .5, 1. - (q.y + 1.) * .5);
  gl_Position = vec4(q, 0., 1.);
}`;
const GLSL_F = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 o;
uniform vec4 U; // p, t, tw, th
uniform sampler2D tex;
vec3 S(vec2 q) { return textureLod(tex, q, 0.).rgb; }
float L(vec2 q) { return dot(S(q), vec3(.299, .587, .114)); }
float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float edge(vec2 q, vec2 px) {
  float a = L(q + px * vec2(-1., -1.)), b = L(q + px * vec2(0., -1.)), c = L(q + px * vec2(1., -1.));
  float d = L(q + px * vec2(-1., 0.)), f = L(q + px * vec2(1., 0.));
  float g = L(q + px * vec2(-1., 1.)), h = L(q + px * vec2(0., 1.)), k = L(q + px * vec2(1., 1.));
  float gx = -a - 2. * d - g + c + 2. * f + k;
  float gy = -a - 2. * b - c + g + 2. * h + k;
  return length(vec2(gx, gy));
}
float band(float d, float s) { return smoothstep(d - .035, d + .035, s * 1.14 - .07); }
void main() {
  vec2 res = U.zw, px = 1. / res;
  float f = floor(U.y * 8.);
  vec2 cell = floor(uv * vec2(70., 44.));
  vec2 j = (vec2(hash(cell + f), hash(cell + f + 7.)) - .5) * px * 2.4;
  float e1 = edge(uv + j, px * 1.2), e = edge(uv, px), l = L(uv);
  vec3 real = S(uv);
  float dark = 1. - l;
  vec2 pp = uv * res;
  float h1 = step(.42, dark) * step(.62, fract((pp.x + pp.y) / 7.)) * .45;
  float h2 = step(.68, dark) * step(.62, fract((pp.x - pp.y) / 7.)) * .45;
  vec3 paper = vec3(.965, .95, .915) * (.975 + .025 * hash(floor(pp)));
  float ink = clamp(smoothstep(.07, .3, e1) * .92 + h1 + h2, 0., 1.);
  vec3 sketch = mix(paper, vec3(.2, .19, .18), ink);
  float gl = max(step(fract(pp.x / 24.), .045), step(fract(pp.y / 24.), .045));
  vec3 blue = mix(vec3(.05, .17, .40) + gl * .07, vec3(.86, .93, 1.), smoothstep(.05, .24, e));
  float s = U.x * 2., d = uv.x * .76 + uv.y * .24;
  float s1 = clamp(s, 0., 1.), s2 = clamp(s - 1., 0., 1.);
  vec3 col = mix(mix(sketch, blue, band(d, s1)), real, band(d, s2));
  float g1 = exp(-abs(d - (s1 * 1.14 - .07)) * 90.) * step(.001, s1) * step(s1, .999);
  float g2 = exp(-abs(d - (s2 * 1.14 - .07)) * 90.) * step(.001, s2) * step(s2, .999);
  col += vec3(.45, .75, 1.) * (g1 + g2) * .55;
  o = vec4(col, 1.);
}`;

const keep: unknown[] = [];

const fit = (c: HTMLCanvasElement) => {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const w = Math.max(1, Math.round(c.clientWidth * dpr));
  const h = Math.max(1, Math.round(c.clientHeight * dpr));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; return true; }
  return false;
};

/* WebGPU の型定義は入れていないため、この関数の中だけ any で扱う */
async function webgpu(canvas: HTMLCanvasElement, img: ImageBitmap, onLost: () => void): Promise<Resolver | null> {
  const gpu = (navigator as any).gpu;
  if (!gpu) return null;
  const adapter = await gpu.requestAdapter();
  if (!adapter) return null;
  const device = await adapter.requestDevice();
  // GPU が途中で使えなくなったら（ドライバの再起動など）、WebGL2 に切り替える
  device.lost.then(onLost);
  const ctx = canvas.getContext('webgpu') as any;
  if (!ctx) return null;
  const format = gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format, alphaMode: 'opaque' });
  // 0x4 TEXTURE_BINDING | 0x2 COPY_DST | 0x10 RENDER_ATTACHMENT
  const tex = device.createTexture({ size: [img.width, img.height], format: 'rgba8unorm', usage: 0x4 | 0x2 | 0x10 });
  device.queue.copyExternalImageToTexture({ source: img }, { texture: tex }, [img.width, img.height]);
  const ubuf = device.createBuffer({ size: 16, usage: 0x40 | 0x8 }); // UNIFORM | COPY_DST
  const mod = device.createShaderModule({ code: WGSL });
  const pipe = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module: mod, entryPoint: 'vs' },
    fragment: { module: mod, entryPoint: 'fs', targets: [{ format }] },
    primitive: { topology: 'triangle-list' },
  });
  const bind = device.createBindGroup({
    layout: pipe.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: ubuf } },
      { binding: 1, resource: device.createSampler({ magFilter: 'linear', minFilter: 'linear' }) },
      { binding: 2, resource: tex.createView() },
    ],
  });
  const u = new Float32Array([0, 0, img.width, img.height]);
  // GPU との接続（adapter）を手放すと、ブラウザによっては device ごと片付けられるため、持ち続ける
  keep.push(gpu, adapter, device);
  return {
    kind: 'WebGPU',
    canvas,
    resize: () => { fit(canvas); },
    draw(p, t) {
      fit(canvas);
      u[0] = p; u[1] = t;
      device.queue.writeBuffer(ubuf, 0, u);
      const enc = device.createCommandEncoder();
      const pass = enc.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }] });
      pass.setPipeline(pipe);
      pass.setBindGroup(0, bind);
      pass.draw(3);
      pass.end();
      device.queue.submit([enc.finish()]);
    },
  };
}

function webgl2(canvas: HTMLCanvasElement, img: ImageBitmap): Resolver | null {
  const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: false });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, GLSL_V));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, GLSL_F));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  const uU = gl.getUniformLocation(prog, 'U');
  gl.uniform1i(gl.getUniformLocation(prog, 'tex'), 0);
  return {
    kind: 'WebGL2',
    canvas,
    resize: () => { fit(canvas); },
    draw(p, t) {
      fit(canvas);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform4f(uU, p, t, img.width, img.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

/** onSwap：WebGPU が途中で使えなくなり、WebGL2 に切り替えたときに呼ぶ */
export async function createResolver(canvas: HTMLCanvasElement, src: string, onSwap: (r: Resolver | null) => void): Promise<Resolver | null> {
  try {
    const img = await createImageBitmap(await (await fetch(src)).blob());
    // 一度 webgpu の描画先として取った canvas からは WebGL2 を取れないため、差し替えて作る
    const toGl = (old: HTMLCanvasElement) => {
      const c = old.cloneNode(false) as HTMLCanvasElement;
      old.replaceWith(c);
      return webgl2(c, img);
    };
    if ('gpu' in navigator) {
      let ready = false;
      let lostEarly = false;
      try {
        const r = await webgpu(canvas, img, () => {
          if (ready) onSwap(toGl(canvas));
          else lostEarly = true;
        });
        ready = true;
        if (r && !lostEarly) return r;
      } catch { /* WebGPU が動かなければ WebGL2 へ */ }
      return toGl(canvas);
    }
    return webgl2(canvas, img);
  } catch {
    return null;
  }
}
