/**
 * 架空の島をその場で作る。seed が同じなら同じ島になる。
 * 地形 → 建物の置き場所 → 描画用の頂点データ、の順に作る。
 * 作品は「データの並び」から自動で置くので、作品を足してもデータを書き足すだけでよい。
 */

export const R = 10;          // 台座（円）の半径
const N = 96;                 // 地形の格子の細かさ（粗めにして、面が見える模型らしさを出す）
const BASE = -1.5;            // 断面の底

// ---------- 乱数とノイズ ----------
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(rand: () => number) {
  const p = new Uint8Array(512);
  const v = new Float32Array(256);
  for (let i = 0; i < 256; i++) { p[i] = i; v[i] = rand(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  const at = (x: number, z: number) => v[p[p[x & 255] + (z & 255)]];
  const s = (t: number) => t * t * (3 - 2 * t);
  const n = (x: number, z: number) => {
    const xi = Math.floor(x), zi = Math.floor(z);
    const fx = s(x - xi), fz = s(z - zi);
    const a = at(xi, zi), b = at(xi + 1, zi), c = at(xi, zi + 1), d = at(xi + 1, zi + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
  return (x: number, z: number, oct: number) => {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) { sum += n(x * f, z * f) * amp; norm += amp; amp *= 0.5; f *= 2.03; }
    return sum / norm;
  };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------- 地形 ----------
export interface Terrain { h: Float32Array; seed: number; land: number }

function terrainOnce(seed: number): Terrain {
  const rand = rng(seed);
  const fbm = makeNoise(rand);
  const ox = rand() * 100, oz = rand() * 100;
  const rot = rand() * Math.PI * 2;
  const stretch = 0.75 + rand() * 0.5;  // 細長い島・丸い島
  const h = new Float32Array((N + 1) * (N + 1));
  let land = 0, disk = 0;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = (i / N) * 2 - 1, z = (j / N) * 2 - 1;
    const rx = x * Math.cos(rot) - z * Math.sin(rot), rz = (x * Math.sin(rot) + z * Math.cos(rot)) * stretch;
    const r = Math.hypot(rx, rz);
    // 海岸線を歪ませ、入り江や小島を作る
    const warp = (fbm(x * 1.4 + ox, z * 1.4 + oz, 3) - 0.5) * 0.85;
    const mask = 1 - smooth(0.3, 0.8, r + warp);
    const e = fbm(x * 2.4 + oz, z * 2.4 + ox, 5);
    const ridge = Math.pow(1 - Math.abs(fbm(x * 1.7 + 40 + ox, z * 1.7 - 20, 4) * 2 - 1), 2.2);
    let y = mask * (0.15 + e * 1.1 + ridge * mask * 1.05) - (1 - mask) * 0.8 - 0.28;
    // 陸は少し段々にする（等高線の模型のように）
    if (y > 0) y = y * 0.75 + (Math.round(y * 5) / 5) * 0.25;
    h[j * (N + 1) + i] = y;
    if (x * x + z * z < 0.96) { disk++; if (y > 0) land++; }
  }
  return { h, seed, land: land / disk };
}

export function makeTerrain(seed: number): Terrain {
  // 陸が少なすぎ・多すぎる島は作り直す（最大20回）
  let best = terrainOnce(seed);
  for (let k = 1; k < 20 && (best.land < 0.22 || best.land > 0.42); k++) {
    const t = terrainOnce(seed + k * 7919);
    if (Math.abs(t.land - 0.32) < Math.abs(best.land - 0.32)) best = t;
  }
  return best;
}

export function heightAt(t: Terrain, x: number, z: number) {
  const fx = Math.min(N - 1e-4, Math.max(0, ((x / R + 1) / 2) * N));
  const fz = Math.min(N - 1e-4, Math.max(0, ((z / R + 1) / 2) * N));
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const g = (a: number, b: number) => t.h[b * (N + 1) + a];
  return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
}

const slopeAt = (t: Terrain, x: number, z: number) => {
  const e = 0.25;
  return Math.hypot(heightAt(t, x + e, z) - heightAt(t, x - e, z), heightAt(t, x, z + e) - heightAt(t, x, z - e)) / (2 * e);
};

// ---------- 建物の置き場所 ----------
export type Tier = 'featured' | 'work' | 'repo';
export interface Spot { x: number; z: number; y: number }

/**
 * 代表作は「島の真ん中寄り・少し高い所」、ほかの作品はその周り、
 * 小さな制作物は残りの平らな所へ散らす。
 */
export function placeAll(t: Terrain, tiers: Tier[], seed: number): Spot[] {
  const rand = rng(seed ^ 0x9e3779b9);
  const cands: { x: number; z: number; y: number; s: number; r: number }[] = [];
  const step = 0.32;
  for (let z = -R; z <= R; z += step) for (let x = -R; x <= R; x += step) {
    const jx = x + (rand() - 0.5) * step, jz = z + (rand() - 0.5) * step;
    const r = Math.hypot(jx, jz);
    if (r > R * 0.86) continue;
    const y = heightAt(t, jx, jz);
    if (y < 0.12 || y > 1.7) continue;
    const s = slopeAt(t, jx, jz);
    if (s > 0.55) continue;
    // 海から離れているか（周りが陸か）
    let coast = 0;
    for (let a = 0; a < 6; a++) if (heightAt(t, jx + Math.cos(a) * 0.7, jz + Math.sin(a) * 0.7) < 0.05) coast++;
    cands.push({ x: jx, z: jz, y, s, r: coast });
  }
  // 陸の重心（代表作をここへ寄せる）
  let cx = 0, cz = 0;
  for (const c of cands) { cx += c.x; cz += c.z; }
  cx /= cands.length || 1; cz /= cands.length || 1;

  const out: Spot[] = [];
  const taken: { x: number; z: number; d: number }[] = [];
  const free = (x: number, z: number, d: number) => taken.every((q) => Math.hypot(q.x - x, q.z - z) > Math.max(d, q.d));
  const pick = (score: (c: typeof cands[number]) => number, d: number) => {
    let best: typeof cands[number] | null = null, bs = -Infinity;
    for (const c of cands) {
      if (!free(c.x, c.z, d)) continue;
      const s = score(c);
      if (s > bs) { bs = s; best = c; }
    }
    return best;
  };
  const MIN: Record<Tier, number> = { featured: 3.2, work: 1.3, repo: 0.5 };
  for (const tier of tiers) {
    let c: typeof cands[number] | null = null;
    let d = MIN[tier];
    while (!c && d > 0.15) {
      if (tier === 'featured') c = pick((q) => -Math.hypot(q.x - cx, q.z - cz) * 0.9 + q.y * 0.9 - q.s * 2 - q.r * 2 + rand() * 0.6, d);
      else if (tier === 'work') c = pick((q) => -Math.hypot(q.x - cx, q.z - cz) * 0.5 - q.s - q.r + rand() * 1.5, d);
      else c = pick((q) => -q.s * 0.8 - q.r * 0.4 + rand() * 3, d);
      d *= 0.8;
    }
    if (!c) c = { x: cx + (rand() - 0.5), z: cz + (rand() - 0.5), y: 0.3, s: 0, r: 0 };
    taken.push({ x: c.x, z: c.z, d: MIN[tier] });
    out.push({ x: c.x, z: c.z, y: c.y });
  }
  return out;
}

// ---------- 頂点データ ----------
/** pos(3) col(3) ext(4: 光る窓か, 建物番号, u, v) */
export class Mesh {
  pos: number[] = []; col: number[] = []; ext: number[] = []; idx: number[] = [];
  vert(x: number, y: number, z: number, c: number[], emit = 0, id = 0, u = 0, v = 0) {
    this.pos.push(x, y, z); this.col.push(c[0], c[1], c[2]); this.ext.push(emit, id, u, v);
    return this.pos.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
}

type C3 = number[];
const hex = (s: string): C3 => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const jit = (c: C3, r: () => number, k = 0.06) => { const f = 1 + (r() - 0.5) * k * 2; return c.map((x) => Math.min(1, x * f)); };

const COL = {
  sand: hex('#d9c79a'), grass: hex('#7ea35a'), forest: hex('#557c44'), rock: hex('#8c857a'), snow: hex('#eeece4'),
  floor: hex('#8f8a6a'), soil: [hex('#5b4634'), hex('#6e5640'), hex('#4a3a2c')], wood: hex('#2a211b'),
  tree: [hex('#3f6a3a'), hex('#4f7a3f'), hex('#365c35')], trunk: hex('#5a4532'),
};

export function terrainMesh(t: Terrain): Mesh {
  const m = new Mesh();
  const r = rng(t.seed + 3);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = ((i / N) * 2 - 1) * R, z = ((j / N) * 2 - 1) * R;
    const y = t.h[j * (N + 1) + i];
    const s = slopeAt(t, x, z);
    let c: C3;
    if (y < 0) c = COL.floor;
    else if (y < 0.08) c = COL.sand;
    else if (s > 1.5) c = COL.rock;
    else if (y < 0.75) c = COL.grass;
    else if (y < 1.35) c = COL.forest;
    else if (y < 2.1) c = COL.rock;
    else c = COL.snow;
    m.vert(x, y, z, jit(c, r));
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i;
    m.quad(a, a + N + 1, a + N + 2, a + 1);
  }
  return m;
}

/** 台座の断面（土の層）と、木の台 */
export function baseMesh(t: Terrain, m: Mesh) {
  const S = 160;
  const rim: number[] = [];
  for (let k = 0; k <= S; k++) { const a = (k / S) * Math.PI * 2; rim.push(Math.min(heightAt(t, Math.cos(a) * R, Math.sin(a) * R), 0) + 0.01); }
  const layers = [BASE, -1.05, -0.7];
  for (let k = 0; k < S; k++) {
    const a0 = (k / S) * Math.PI * 2, a1 = ((k + 1) / S) * Math.PI * 2;
    const p = (a: number, rr: number) => [Math.cos(a) * rr, Math.sin(a) * rr];
    const [x0, z0] = p(a0, R), [x1, z1] = p(a1, R);
    for (let l = 0; l < layers.length; l++) {
      const y0 = layers[l];
      const ya = l + 1 < layers.length ? layers[l + 1] : rim[k], yb = l + 1 < layers.length ? layers[l + 1] : rim[k + 1];
      const c = COL.soil[l];
      m.quad(m.vert(x0, y0, z0, c), m.vert(x1, y0, z1, c), m.vert(x1, yb, z1, c), m.vert(x0, ya, z0, c));
    }
    // 木の台（少し大きい円）
    const W = R + 0.35;
    const [u0, w0] = p(a0, W), [u1, w1] = p(a1, W);
    m.quad(m.vert(u0, BASE - 0.35, w0, COL.wood), m.vert(u1, BASE - 0.35, w1, COL.wood), m.vert(u1, BASE, w1, COL.wood), m.vert(u0, BASE, w0, COL.wood));
    m.quad(m.vert(u0, BASE, w0, COL.wood), m.vert(u1, BASE, w1, COL.wood), m.vert(x1, BASE, z1, COL.wood), m.vert(x0, BASE, z0, COL.wood));
  }
  return rim;
}

/** 水面（円）と、断面に見える水の層 */
export function waterMesh(rim: number[]) {
  const pos: number[] = [];
  const S = rim.length - 1;
  for (let k = 0; k < S; k++) {
    const a0 = (k / S) * Math.PI * 2, a1 = ((k + 1) / S) * Math.PI * 2;
    pos.push(0, 0, 0, Math.cos(a1) * R, 0, Math.sin(a1) * R, Math.cos(a0) * R, 0, Math.sin(a0) * R);
    const x0 = Math.cos(a0) * R, z0 = Math.sin(a0) * R, x1 = Math.cos(a1) * R, z1 = Math.sin(a1) * R;
    pos.push(x0, rim[k], z0, x1, rim[k + 1], z1, x1, 0, z1, x0, rim[k], z0, x1, 0, z1, x0, 0, z0);
  }
  return new Float32Array(pos);
}

// ---------- 建物 ----------
function box(m: Mesh, cx: number, y0: number, cz: number, w: number, h: number, d: number, rot: number, c: C3, emit = 0, id = 0) {
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const P = (x: number, y: number, z: number) => [cx + x * cs - z * sn, y, cz + x * sn + z * cs];
  const hw = w / 2, hd = d / 2, y1 = y0 + h;
  // 側面4つ（u は横の長さ、v は高さ。窓の並びに使う）
  const sides: [number, number, number, number, number][] = [[-hw, -hd, hw, -hd, w], [hw, -hd, hw, hd, d], [hw, hd, -hw, hd, w], [-hw, hd, -hw, -hd, d]];
  const shade = [1, 0.9, 1, 0.9];
  sides.forEach(([ax, az, bx, bz, len], i) => {
    const cc = c.map((v) => v * shade[i]);
    const a = P(ax, y0, az), b = P(bx, y0, bz), b1 = P(bx, y1, bz), a1 = P(ax, y1, az);
    m.quad(m.vert(a[0], a[1], a[2], cc, emit, id, 0, 0), m.vert(b[0], b[1], b[2], cc, emit, id, len, 0), m.vert(b1[0], b1[1], b1[2], cc, emit, id, len, h), m.vert(a1[0], a1[1], a1[2], cc, emit, id, 0, h));
  });
  const t = [P(-hw, y1, -hd), P(hw, y1, -hd), P(hw, y1, hd), P(-hw, y1, hd)];
  m.quad(...(t.map((p) => m.vert(p[0], p[1], p[2], c, 0, id)) as [number, number, number, number]));
}

function roof(m: Mesh, cx: number, y0: number, cz: number, w: number, d: number, rh: number, rot: number, c: C3, id = 0) {
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const P = (x: number, y: number, z: number) => [cx + x * cs - z * sn, y, cz + x * sn + z * cs];
  const hw = w / 2 + 0.03, hd = d / 2 + 0.03;
  const a = P(-hw, y0, -hd), b = P(hw, y0, -hd), cc = P(hw, y0, hd), dd = P(-hw, y0, hd);
  const r0 = P(-hw, y0 + rh, 0), r1 = P(hw, y0 + rh, 0);
  const v = (p: number[], k = 1) => m.vert(p[0], p[1], p[2], c.map((x) => x * k), 0, id);
  m.quad(v(a), v(b), v(r1), v(r0));
  m.quad(v(cc, 0.85), v(dd, 0.85), v(r0, 0.85), v(r1, 0.85));
  const e1 = [v(b, 0.75), v(cc, 0.75), v(r1, 0.75)], e2 = [v(dd, 0.75), v(a, 0.75), v(r0, 0.75)];
  m.idx.push(...e1, ...e2);
}

function cone(m: Mesh, cx: number, y0: number, cz: number, r: number, h: number, c: C3, rot: number) {
  const top = m.vert(cx, y0 + h, cz, c);
  const k = 5;
  const ring: number[] = [];
  for (let i = 0; i < k; i++) { const a = rot + (i / k) * Math.PI * 2; ring.push(m.vert(cx + Math.cos(a) * r, y0 + h * 0.18, cz + Math.sin(a) * r, c.map((x) => x * (0.8 + 0.2 * Math.cos(a)))));}
  for (let i = 0; i < k; i++) m.idx.push(ring[i], ring[(i + 1) % k], top);
}

export interface Built { top: number; beam?: [number, number, number, number] }

const WALL = { featured: hex('#efe4cf'), work: hex('#b9b3a6') };
const ROOF_F = [hex('#c4553b'), hex('#d0873a'), hex('#3f7f9a')];
const ROOF_REPO = [hex('#8a7f73'), hex('#7a8590'), hex('#8c7b6b'), hex('#6f7c72')];

/** 建物を1棟つくる。代表作は大きく、窓が灯り、光の柱が立つ。ほかは小さく、色を抑える */
export function building(m: Mesh, t: Terrain, s: Spot, tier: Tier, id: number, style: number, muted: boolean, seed: number): Built {
  const r = rng(seed + id * 131);
  const rot = r() * Math.PI;
  let y0 = Infinity;
  const fp = tier === 'featured' ? 0.7 : tier === 'work' ? 0.45 : 0.22;
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) y0 = Math.min(y0, heightAt(t, s.x + dx * fp * 0.6, s.z + dz * fp * 0.6));
  y0 -= 0.08;
  const ground = heightAt(t, s.x, s.z);
  if (tier === 'featured') {
    const wall = WALL.featured, rc = ROOF_F[style % 3];
    if (style % 3 === 0) {
      // 塔
      box(m, s.x, y0, s.z, 1.0, ground - y0 + 0.35, 1.0, rot, wall.map((v) => v * 0.8), 0, id);
      const h = 1.9;
      box(m, s.x, ground + 0.35, s.z, 0.6, h, 0.6, rot, wall, 1, id);
      roof(m, s.x, ground + 0.35 + h, s.z, 0.6, 0.6, 0.35, rot, rc, id);
      return { top: ground + 0.35 + h + 0.35, beam: [s.x, ground + 0.35 + h + 0.35, s.z, 0] };
    }
    if (style % 3 === 1) {
      // 広い館
      const h = 0.75;
      box(m, s.x, y0, s.z, 1.5, ground - y0 + h, 0.9, rot, wall, 1, id);
      roof(m, s.x, ground + h, s.z, 1.5, 0.9, 0.5, rot, rc, id);
      box(m, s.x + Math.cos(rot) * 0.55, ground + h, s.z + Math.sin(rot) * 0.55, 0.28, 0.8, 0.28, rot, wall, 1, id);
      return { top: ground + h + 0.8, beam: [s.x + Math.cos(rot) * 0.55, ground + h + 0.8, s.z + Math.sin(rot) * 0.55, 1] };
    }
    // 段の塔
    box(m, s.x, y0, s.z, 1.0, ground - y0 + 0.6, 1.0, rot, wall, 1, id);
    box(m, s.x, ground + 0.6, s.z, 0.72, 0.6, 0.72, rot, wall, 1, id);
    box(m, s.x, ground + 1.2, s.z, 0.46, 0.5, 0.46, rot, wall, 1, id);
    roof(m, s.x, ground + 1.7, s.z, 0.46, 0.46, 0.3, rot, rc, id);
    return { top: ground + 2.0, beam: [s.x, ground + 2.0, s.z, 2] };
  }
  if (tier === 'work') {
    const h = 0.45 + r() * 0.2;
    box(m, s.x, y0, s.z, 0.6, ground - y0 + h, 0.45, rot, WALL.work, 0, id);
    roof(m, s.x, ground + h, s.z, 0.6, 0.45, 0.28, rot, hex('#6d7b87'), id);
    return { top: ground + h + 0.28 };
  }
  const h = 0.14 + r() * 0.1;
  const wall = muted ? hex('#7d7a74') : jit(hex('#c9c1b0'), r, 0.08);
  const rc = muted ? hex('#55534f') : ROOF_REPO[Math.floor(r() * ROOF_REPO.length)];
  box(m, s.x, y0, s.z, 0.26, ground - y0 + h, 0.2, rot, wall, 0, id);
  roof(m, s.x, ground + h, s.z, 0.26, 0.2, 0.12, rot, rc, id);
  return { top: ground + h + 0.12 };
}

/** 木を散らす（建物の近くと、急な斜面は避ける） */
export function trees(m: Mesh, t: Terrain, avoid: Spot[], seed: number) {
  const r = rng(seed + 77);
  const fbm = makeNoise(rng(seed + 78));
  let n = 0;
  for (let k = 0; k < 6000 && n < 650; k++) {
    const x = (r() * 2 - 1) * R * 0.9, z = (r() * 2 - 1) * R * 0.9;
    const y = heightAt(t, x, z);
    if (y < 0.15 || y > 1.7) continue;
    if (fbm(x * 0.25 + 9, z * 0.25 + 3, 3) < 0.5) continue;
    if (slopeAt(t, x, z) > 0.8) continue;
    if (avoid.some((s) => Math.hypot(s.x - x, s.z - z) < 0.55)) continue;
    const sz = 0.7 + r() * 0.6;
    cone(m, x, y - 0.02, z, 0.11 * sz, 0.34 * sz, COL.tree[Math.floor(r() * 3)], r() * 6);
    n++;
  }
}

/** 代表作の上に立てる光の柱（加算で重ねる）。pos(3) + (高さの割合, 位相) */
export function beams(list: [number, number, number, number][]) {
  const out: number[] = [];
  const H = 4.2, w = 0.09;
  for (const [x, y, z, ph] of list) {
    const c = [[-w, -w], [w, -w], [w, w], [-w, w]];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4];
      const v = (px: number, py: number, pz: number, tt: number) => out.push(x + px, py, z + pz, tt, ph);
      v(ax, y, az, 0); v(bx, y, bz, 0); v(bx, y + H, bz, 1);
      v(ax, y, az, 0); v(bx, y + H, bz, 1); v(ax, y + H, az, 1);
    }
  }
  return new Float32Array(out);
}
