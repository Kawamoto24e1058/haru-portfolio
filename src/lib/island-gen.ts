/**
 * 架空の大きな島（地図）をその場で作る。seed が同じなら同じ島になる。
 * 地形 → 場所（作品・自己紹介など）の配置 → 描画用の頂点データ、の順に作る。
 * 場所は「データの並び」から自動で置くので、作品を足してもデータを書き足すだけでよい。
 */

export const R = 60;          // 地図の半分の大きさ（-R〜R）
export const N = 260;         // 地形の格子の細かさ
const HS = 3.4;               // 高さの倍率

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
  const stretch = 0.6 + rand() * 0.7;   // 細長い島・丸い島
  const lobes = 2 + Math.floor(rand() * 3);
  const lp = rand() * Math.PI * 2;
  const h = new Float32Array((N + 1) * (N + 1));
  let land = 0, all = 0;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = (i / N) * 2 - 1, z = (j / N) * 2 - 1;
    const rx = x * Math.cos(rot) - z * Math.sin(rot), rz = (x * Math.sin(rot) + z * Math.cos(rot)) * stretch;
    const ang = Math.atan2(rz, rx);
    // 半島（でっぱり）と、入り江・小島を作るための歪み
    const r = Math.hypot(rx, rz) * (1 - 0.16 * Math.cos(ang * lobes + lp));
    const warp = (fbm(x * 2.2 + ox, z * 2.2 + oz, 4) - 0.5) * 0.8;
    const mask = 1 - smooth(0.3, 0.78, r + warp);
    const e = fbm(x * 4.5 + oz, z * 4.5 + ox, 6);
    const ridge = Math.pow(1 - Math.abs(fbm(x * 3 + 40 + ox, z * 3 - 20, 5) * 2 - 1), 2.4);
    // 沖の小さな島
    const islet = Math.max(0, fbm(x * 7 + 9, z * 7 + ox, 3) - 0.62) * 3.2 * (1 - mask) * (1 - smooth(0.7, 0.95, Math.max(Math.abs(x), Math.abs(z))));
    let y = mask * (0.12 + e * 1.0 + ridge * mask * 1.35) + islet - (1 - mask) * 0.7 - 0.26;
    // 縁は必ず深い海にする
    y -= smooth(0.82, 1, Math.max(Math.abs(x), Math.abs(z))) * 1.2;
    if (y > 0) y = y * 0.82 + (Math.round(y * 6) / 6) * 0.18;
    h[j * (N + 1) + i] = y * HS;
    all++; if (y > 0) land++;
  }
  return { h, seed, land: land / all };
}

export function makeTerrain(seed: number): Terrain {
  // 陸が少なすぎ・多すぎる島は作り直す（最大20回）
  let best = terrainOnce(seed);
  for (let k = 1; k < 20 && (best.land < 0.2 || best.land > 0.36); k++) {
    const t = terrainOnce(seed + k * 7919);
    if (Math.abs(t.land - 0.28) < Math.abs(best.land - 0.28)) best = t;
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
  const e = 0.7;
  return Math.hypot(heightAt(t, x + e, z) - heightAt(t, x - e, z), heightAt(t, x, z + e) - heightAt(t, x, z - e)) / (2 * e);
};

// ---------- 場所の配置 ----------
/** featured=代表作 / section=自己紹介などのページ / work=ほかの作品 / repo=小さな制作物 */
export type Tier = 'featured' | 'section' | 'work' | 'repo';
export const TIER_NO: Record<Tier, number> = { featured: 0, section: 1, work: 2, repo: 3 };
export interface Spot { x: number; z: number; y: number }
export interface PlaceReq { tier: Tier; coast?: boolean }

/**
 * 代表作は「陸の真ん中寄り・少し高い所」に離して置く。自己紹介などはその間に。
 * ほかの作品・小さな制作物は、それらの近くに集まるように置く（ズームすると町が見えてくる）。
 */
export function placeAll(t: Terrain, reqs: PlaceReq[], seed: number): Spot[] {
  const rand = rng(seed ^ 0x9e3779b9);
  type C = { x: number; z: number; y: number; s: number; coast: number };
  const cands: C[] = [];
  const step = 0.9;
  for (let z = -R; z <= R; z += step) for (let x = -R; x <= R; x += step) {
    const jx = x + (rand() - 0.5) * step, jz = z + (rand() - 0.5) * step;
    const y = heightAt(t, jx, jz);
    if (y < 0.35 || y > 5.2) continue;
    const s = slopeAt(t, jx, jz);
    if (s > 0.7) continue;
    let coast = 0;
    for (let a = 0; a < 8; a++) if (heightAt(t, jx + Math.cos(a * 0.785) * 3, jz + Math.sin(a * 0.785) * 3) < 0.05) coast++;
    cands.push({ x: jx, z: jz, y, s, coast });
  }
  let cx = 0, cz = 0;
  for (const c of cands) { cx += c.x; cz += c.z; }
  cx /= cands.length || 1; cz /= cands.length || 1;

  const out: Spot[] = [];
  const taken: { x: number; z: number; d: number }[] = [];
  const anchors: Spot[] = [];
  const free = (x: number, z: number, d: number) => taken.every((q) => Math.hypot(q.x - x, q.z - z) > Math.max(d, Math.min(q.d, d * 3)));
  const pick = (score: (c: C) => number, d: number) => {
    let best: C | null = null, bs = -Infinity;
    for (const c of cands) {
      if (!free(c.x, c.z, d)) continue;
      const s = score(c);
      if (s > bs) { bs = s; best = c; }
    }
    return best;
  };
  const MIN: Record<Tier, number> = { featured: 15, section: 10, work: 6, repo: 1.1 };
  const dc = (q: C) => Math.hypot(q.x - cx, q.z - cz);
  for (const req of reqs) {
    const tier = req.tier;
    let c: C | null = null;
    let d = MIN[tier];
    // 小さな制作物は、どこかの場所の近くに寄せる
    const an = anchors.length ? anchors[Math.floor(rand() * anchors.length)] : { x: cx, z: cz, y: 0 };
    const ring = 3 + rand() * 6;
    while (!c && d > 0.3) {
      if (tier === 'featured') c = pick((q) => -dc(q) * 0.5 + q.y * 1.2 - q.s * 6 - q.coast * 3 + rand() * 4, d);
      else if (tier === 'section') c = pick((q) => (req.coast ? q.coast * 4 - (q.coast > 5 ? 20 : 0) : -q.coast * 2) - dc(q) * 0.35 - q.s * 4 + rand() * 5, d);
      else if (tier === 'work') c = pick((q) => -dc(q) * 0.25 - q.s * 3 - q.coast + rand() * 8, d);
      else c = pick((q) => -Math.abs(Math.hypot(q.x - an.x, q.z - an.z) - ring) * 1.5 - q.s * 2 + rand() * 2, d);
      d *= 0.8;
    }
    if (!c) c = { x: cx + (rand() - 0.5) * 4, z: cz + (rand() - 0.5) * 4, y: 1, s: 0, coast: 0 };
    taken.push({ x: c.x, z: c.z, d: MIN[tier] });
    const sp = { x: c.x, z: c.z, y: c.y };
    if (tier !== 'repo') anchors.push(sp);
    out.push(sp);
  }
  return out;
}

// ---------- 頂点データ ----------
/**
 * pos(3) col(3) ext(4: 窓（0 なし・1 いつも灯る・2 夜だけ灯る・3 夜は全体が光る）, 場所の番号, u, v) grp(4: 根元の x, y, z, 種類)
 * 種類は 0〜3 が場所、4 が木、-1 が地面。ズームに合わせて、種類ごとに建物を「生やす」のに使う。
 */
export class Mesh {
  pos: number[] = []; col: number[] = []; ext: number[] = []; grp: number[] = []; idx: number[] = [];
  g = [0, 0, 0, -1];
  vert(x: number, y: number, z: number, c: number[], emit = 0, id = 0, u = 0, v = 0) {
    this.pos.push(x, y, z); this.col.push(c[0], c[1], c[2]); this.ext.push(emit, id, u, v); this.grp.push(...this.g);
    return this.pos.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
}

type C3 = number[];
const hex = (s: string): C3 => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const jit = (c: C3, r: () => number, k = 0.06) => { const f = 1 + (r() - 0.5) * k * 2; return c.map((x) => Math.min(1, x * f)); };

const COL = {
  sand: hex('#d6c493'), grass: hex('#7fa457'), grass2: hex('#93b061'), forest: hex('#4f7a40'), rock: hex('#8a8276'), snow: hex('#eeece4'),
  floor: hex('#8f8a6a'), deep: hex('#4b5a52'),
  tree: [hex('#3c6a38'), hex('#4c7a3d'), hex('#335a33')],
};

export function terrainMesh(t: Terrain): Mesh {
  const m = new Mesh();
  const r = rng(t.seed + 3);
  const f = makeNoise(rng(t.seed + 4));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = ((i / N) * 2 - 1) * R, z = ((j / N) * 2 - 1) * R;
    const y = t.h[j * (N + 1) + i];
    const s = slopeAt(t, x, z);
    let c: C3;
    if (y < -1.5) c = COL.deep;
    else if (y < 0) c = COL.floor;
    else if (y < 0.3) c = COL.sand;
    else if (s > 1.1) c = COL.rock;
    else if (y < 2.6) c = f(x * 0.08, z * 0.08, 3) > 0.52 ? COL.grass2 : COL.grass;
    else if (y < 4.2) c = COL.forest;
    else if (y < 6.9) c = COL.rock;
    else c = COL.snow;
    m.vert(x, y, z, jit(c, r));
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i;
    m.quad(a, a + N + 1, a + N + 2, a + 1);
  }
  return m;
}

// ---------- 建物 ----------
function box(m: Mesh, cx: number, y0: number, cz: number, w: number, h: number, d: number, rot: number, c: C3, emit = 0, id = 0) {
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const P = (x: number, y: number, z: number) => [cx + x * cs - z * sn, y, cz + x * sn + z * cs];
  const hw = w / 2, hd = d / 2, y1 = y0 + h;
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

/** 角錐（木・灯台の屋根など） */
function cone(m: Mesh, cx: number, y0: number, cz: number, r: number, h: number, c: C3, rot: number, k = 5, id = 0) {
  const top = m.vert(cx, y0 + h, cz, c, 0, id);
  const ring: number[] = [];
  for (let i = 0; i < k; i++) { const a = rot + (i / k) * Math.PI * 2; ring.push(m.vert(cx + Math.cos(a) * r, y0, cz + Math.sin(a) * r, c.map((x) => x * (0.8 + 0.2 * Math.cos(a))), 0, id)); }
  for (let i = 0; i < k; i++) m.idx.push(ring[i], ring[(i + 1) % k], top);
}

/** 筒（灯台） */
function tube(m: Mesh, cx: number, y0: number, cz: number, r0: number, r1: number, h: number, bands: C3[], id: number) {
  const k = 8, nb = bands.length;
  for (let b = 0; b < nb; b++) {
    const ya = y0 + (h * b) / nb, yb = y0 + (h * (b + 1)) / nb;
    const ra = r0 + ((r1 - r0) * b) / nb, rb = r0 + ((r1 - r0) * (b + 1)) / nb;
    for (let i = 0; i < k; i++) {
      const a0 = (i / k) * Math.PI * 2, a1 = ((i + 1) / k) * Math.PI * 2;
      const c = bands[b];
      m.quad(m.vert(cx + Math.cos(a0) * ra, ya, cz + Math.sin(a0) * ra, c, 0, id), m.vert(cx + Math.cos(a1) * ra, ya, cz + Math.sin(a1) * ra, c, 0, id),
        m.vert(cx + Math.cos(a1) * rb, yb, cz + Math.sin(a1) * rb, c, 0, id), m.vert(cx + Math.cos(a0) * rb, yb, cz + Math.sin(a0) * rb, c, 0, id));
    }
  }
}

/** 入口の窓：中心、外向きの向き（水平）、幅と高さ、格子の何列目・何段目か */
export interface Win { x: number; y: number; z: number; nx: number; nz: number; w: number; h: number; cell: number[] }
/** top = 屋根の高さ、glow = 周りを明るくする強さ（代表作 1、自己紹介など 0.5、ほか 0）、col = 屋根の色、win = 近づくと入れる窓 */
export interface Built { top: number; glow: number; col: number[]; win: Win }

/**
 * 入口にする窓を、壁に並んでいる窓（シェーダーで描く 6 × 6.5 の格子）の中から1枚選ぶ。新しく描き足さない。
 * 地図はいつも南（+z）から見ているので、いちばん南を向いた壁の、真ん中の列で、y に近い段の窓。
 * 格子の u, v は箱の角・箱の底からの長さ（box() と同じ）。cell が [-1, -1] のときは、その面全体（灯台の灯室）。
 */
function entry(cx: number, y0: number, cz: number, w: number, h: number, d: number, rot: number, y: number, whole = false): Win {
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const hw = w / 2, hd = d / 2;
  // box() の4つの壁と同じ順・同じ向き：[始まりの角 x, z, 終わりの角 x, z, 長さ, 外向き x, z]
  const sides = [[-hw, -hd, hw, -hd, w, 0, -1], [hw, -hd, hw, hd, d, 1, 0], [hw, hd, -hw, hd, w, 0, 1], [-hw, hd, -hw, -hd, d, -1, 0]];
  let f = sides[0], bz = -Infinity;
  for (const sd of sides) { const nz = sd[5] * sn + sd[6] * cs; if (nz > bz) { bz = nz; f = sd; } }
  const P = (x: number, z: number) => [cx + x * cs - z * sn, cz + x * sn + z * cs];
  const nx = f[5] * cs - f[6] * sn, nz = f[5] * sn + f[6] * cs;
  const at = (u: number) => { const k = u / f[4]; return P(f[0] + (f[2] - f[0]) * k, f[1] + (f[3] - f[1]) * k); };
  if (whole) { const [x, z] = at(f[4] / 2); return { x: x + nx * 0.004, y: y0 + h / 2, z: z + nz * 0.004, nx, nz, w: f[4], h, cell: [-1, -1] }; }
  const CU = 1 / 6, CV = 1 / 6.5;
  // 列：壁の真ん中を含む列（窓が壁からはみ出さないように）
  let i = Math.floor((f[4] / 2) / CU);
  while (i > 0 && (i + 0.7) * CU > f[4]) i--;
  // 段：窓の下の端が底から 0.12 より上（シェーダーと同じ）、上の端が壁の中
  let j = Math.round((y - y0) / CV - 0.5);
  j = Math.max(1, Math.min(j, Math.floor(h / CV - 0.72)));
  const [x, z] = at((i + 0.5) * CU);
  return { x: x + nx * 0.004, y: y0 + (j + 0.5) * CV, z: z + nz * 0.004, nx, nz, w: 0.4 * CU, h: 0.44 * CV, cell: [i, j] };
}

const WALL_F = hex('#efe4cf');
const ROOF_F = [hex('#c4553b'), hex('#d0873a'), hex('#3f7f9a')];
const DOOR = hex('#5a4536');
/** 扉：いちばん南を向いた壁の、真ん中から少し横（入口の窓の列と重ならないように）。地面から立てる */
function door(m: Mesh, cx: number, cz: number, w: number, d: number, rot: number, g: number, dw: number, dh: number, id: number) {
  const cs = Math.cos(rot), sn = Math.sin(rot);
  // 4つの壁の外向き（箱の向きで）と、その壁の半分の厚み・横の長さ
  const f = [[0, -1, d / 2, w], [1, 0, w / 2, d], [0, 1, d / 2, w], [-1, 0, w / 2, d]]
    .reduce((a, b) => (b[0] * sn + b[1] * cs > a[0] * sn + a[1] * cs ? b : a));
  const off = -f[3] * 0.27;
  // 壁の上の横方向（箱の向きで）
  const lx = f[0] * (f[2] + 0.012) + -f[1] * off, lz = f[1] * (f[2] + 0.012) + f[0] * off;
  const x = cx + lx * cs - lz * sn, z = cz + lx * sn + lz * cs;
  const [bw, bd] = f[0] === 0 ? [dw, 0.03] : [0.03, dw];
  box(m, x, g - 0.05, z, bw, dh + 0.05, bd, rot, DOOR, 0, id);
}
/** 煙突：屋根の上、棟から少し横 */
function chimney(m: Mesh, cx: number, cz: number, w: number, d: number, rot: number, y: number, h: number, c: C3, id: number) {
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const lx = w * 0.28, lz = -d * 0.18;
  const s = Math.min(w, d) * 0.14;
  box(m, cx + lx * cs - lz * sn, y, cz + lx * sn + lz * cs, s, h, s, rot, c, 0, id);
}

const ROOF_REPO = [hex('#8a7f73'), hex('#7a8590'), hex('#8c7b6b'), hex('#6f7c72')];

/**
 * 建物を1棟つくる。style は見た目の種類：
 * tower / hall / stepped（代表作）、workshop / school / home / lighthouse（自己紹介など）、house（ほか）
 */
export type Style = 'tower' | 'hall' | 'stepped' | 'workshop' | 'school' | 'home' | 'lighthouse' | 'house';

export function building(m: Mesh, t: Terrain, s: Spot, tier: Tier, style: Style, id: number, muted: boolean, seed: number): Built {
  const r = rng(seed + id * 131);
  const rot = r() * Math.PI;
  const fp = tier === 'featured' || tier === 'section' ? 0.8 : tier === 'work' ? 0.5 : 0.25;
  let y0 = Infinity;
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) y0 = Math.min(y0, heightAt(t, s.x + dx * fp * 0.6, s.z + dz * fp * 0.6));
  y0 -= 0.12;
  const g = heightAt(t, s.x, s.z);
  m.g = [s.x, y0, s.z, TIER_NO[tier]];
  let win: Win = { x: s.x, y: g, z: s.z, nx: 0, nz: 1, w: 0.1, h: 0.1, cell: [-1, -1] };
  const ret = (top: number, glow: number, col: number[]): Built => { m.g = [0, 0, 0, -1]; return { top, glow, col, win }; };
  const W = WALL_F;
  switch (style) {
    case 'tower': {
      box(m, s.x, y0, s.z, 1.1, g - y0 + 0.4, 1.1, rot, W.map((v) => v * 0.8), 0, id);
      door(m, s.x, s.z, 1.1, 1.1, rot, g, 0.16, 0.3, id);
      box(m, s.x, g + 0.4, s.z, 0.65, 2.1, 0.65, rot, W, 1, id);
      win = entry(s.x, g + 0.4, s.z, 0.65, 2.1, 0.65, rot, g + 1.25);
      roof(m, s.x, g + 2.5, s.z, 0.65, 0.65, 0.4, rot, ROOF_F[0], id);
      return ret(g + 2.9, 1, ROOF_F[0]);
    }
    case 'hall': {
      box(m, s.x, y0, s.z, 1.7, g - y0 + 0.85, 1.0, rot, W, 1, id);
      win = entry(s.x, y0, s.z, 1.7, g - y0 + 0.85, 1.0, rot, g + 0.42);
      door(m, s.x, s.z, 1.7, 1.0, rot, g, 0.2, 0.34, id);
      roof(m, s.x, g + 0.85, s.z, 1.7, 1.0, 0.55, rot, ROOF_F[1], id);
      box(m, s.x + Math.cos(rot) * 0.6, g + 0.85, s.z + Math.sin(rot) * 0.6, 0.3, 0.95, 0.3, rot, W, 1, id);
      return ret(g + 1.8, 1, ROOF_F[1]);
    }
    case 'stepped': {
      box(m, s.x, y0, s.z, 1.1, g - y0 + 0.7, 1.1, rot, W, 1, id);
      win = entry(s.x, y0, s.z, 1.1, g - y0 + 0.7, 1.1, rot, g + 0.36);
      door(m, s.x, s.z, 1.1, 1.1, rot, g, 0.16, 0.3, id);
      box(m, s.x, g + 0.7, s.z, 0.8, 0.7, 0.8, rot, W, 1, id);
      box(m, s.x, g + 1.4, s.z, 0.5, 0.55, 0.5, rot, W, 1, id);
      roof(m, s.x, g + 1.95, s.z, 0.5, 0.5, 0.35, rot, ROOF_F[2], id);
      return ret(g + 2.3, 1, ROOF_F[2]);
    }
    case 'workshop': {
      box(m, s.x, y0, s.z, 1.5, g - y0 + 0.6, 0.9, rot, hex('#d9d2c3'), 2, id);
      win = entry(s.x, y0, s.z, 1.5, g - y0 + 0.6, 0.9, rot, g + 0.3);
      door(m, s.x, s.z, 1.5, 0.9, rot, g, 0.26, 0.36, id);
      roof(m, s.x, g + 0.6, s.z, 1.5, 0.9, 0.45, rot, hex('#5f7f92'), id);
      box(m, s.x - Math.cos(rot) * 0.45, g + 0.6, s.z - Math.sin(rot) * 0.45, 0.18, 0.9, 0.18, rot, hex('#8a7f73'), 0, id);
      return ret(g + 1.5, 0.5, hex('#5f7f92'));
    }
    case 'school': {
      box(m, s.x, y0, s.z, 1.6, g - y0 + 0.75, 0.7, rot, hex('#e3dccd'), 2, id);
      win = entry(s.x, y0, s.z, 1.6, g - y0 + 0.75, 0.7, rot, g + 0.38);
      door(m, s.x, s.z, 1.6, 0.7, rot, g, 0.18, 0.32, id);
      box(m, s.x, g + 0.75, s.z, 0.4, 0.7, 0.4, rot, hex('#e3dccd'), 0, id);
      roof(m, s.x, g + 1.45, s.z, 0.4, 0.4, 0.3, rot, hex('#6a8f5c'), id);
      return ret(g + 1.75, 0.5, hex('#6a8f5c'));
    }
    case 'home': {
      box(m, s.x, y0, s.z, 1.0, g - y0 + 0.6, 0.8, rot, hex('#ece3d3'), 2, id);
      win = entry(s.x, y0, s.z, 1.0, g - y0 + 0.6, 0.8, rot, g + 0.3);
      door(m, s.x, s.z, 1.0, 0.8, rot, g, 0.16, 0.3, id);
      chimney(m, s.x, s.z, 1.0, 0.8, rot, g + 0.6, 0.55, hex('#8a7466'), id);
      roof(m, s.x, g + 0.6, s.z, 1.0, 0.8, 0.5, rot, hex('#b35a44'), id);
      cone(m, s.x + Math.cos(rot) * 0.9, g - 0.05, s.z + Math.sin(rot) * 0.9, 0.3, 0.9, COL.tree[1], rot, 6, id);
      return ret(g + 1.1, 0.5, hex('#b35a44'));
    }
    case 'lighthouse': {
      box(m, s.x, y0, s.z, 0.9, g - y0 + 0.2, 0.9, rot, hex('#9a958c'), 0, id);
      tube(m, s.x, g + 0.2, s.z, 0.32, 0.22, 2.2, [hex('#f1eee6'), hex('#c4553b'), hex('#f1eee6'), hex('#c4553b')], id);
      box(m, s.x, g + 2.4, s.z, 0.34, 0.3, 0.34, 0, hex('#ffd38a'), 3, id);
      win = entry(s.x, g + 2.4, s.z, 0.34, 0.3, 0.34, 0, 0, true);
      cone(m, s.x, g + 2.7, s.z, 0.28, 0.35, hex('#3a3f44'), 0, 8, id);
      return ret(g + 3.05, 0.5, hex('#c4553b'));
    }
    default: {
      const big = tier === 'work';
      const w = big ? 0.6 : 0.28, d = big ? 0.45 : 0.22, h = big ? 0.5 + r() * 0.2 : 0.16 + r() * 0.1;
      const wall = big ? hex('#bdb6a8') : muted ? hex('#7d7a74') : jit(hex('#c9c1b0'), r, 0.08);
      const rc = big ? hex('#6d7b87') : muted ? hex('#55534f') : ROOF_REPO[Math.floor(r() * ROOF_REPO.length)];
      box(m, s.x, y0, s.z, w, g - y0 + h, d, rot, wall, 2, id);
      win = entry(s.x, y0, s.z, w, g - y0 + h, d, rot, g + h * 0.5);
      if (big) door(m, s.x, s.z, w, d, rot, g, 0.1, Math.min(0.24, h * 0.5), id);
      if (r() < 0.45) chimney(m, s.x, s.z, w, d, rot, g + h, (big ? 0.3 : 0.13) + 0.06, wall.map((v) => v * 0.75), id);
      roof(m, s.x, g + h, s.z, w, d, big ? 0.3 : 0.13, rot, rc, id);
      return ret(g + h + (big ? 0.3 : 0.13), 0, rc);
    }
  }
}

/** 木を散らす（場所の近くと、急な斜面は避ける）。遠くでは見えないので、近づくと生える */
export function trees(m: Mesh, t: Terrain, avoid: Spot[], seed: number) {
  const r = rng(seed + 77);
  const fbm = makeNoise(rng(seed + 78));
  let n = 0;
  for (let k = 0; k < 90000 && n < 7000; k++) {
    const x = (r() * 2 - 1) * R * 0.92, z = (r() * 2 - 1) * R * 0.92;
    const y = heightAt(t, x, z);
    if (y < 0.5 || y > 5) continue;
    if (fbm(x * 0.06 + 9, z * 0.06 + 3, 3) < 0.48) continue;
    if (slopeAt(t, x, z) > 1) continue;
    if (avoid.some((s) => Math.abs(s.x - x) < 1 && Math.abs(s.z - z) < 1)) continue;
    const sz = 0.8 + r() * 0.7;
    m.g = [x, y - 0.05, z, 4];
    cone(m, x, y - 0.05, z, 0.16 * sz, 0.5 * sz, COL.tree[Math.floor(r() * 3)], r() * 6);
    n++;
  }
  m.g = [0, 0, 0, -1];
}

/** 地球儀に貼る、上から見た島の絵（RGBA）。a は陸ほど 1、浅い海ほど少し残す */
export function islandImage(t: Terrain) {
  const n = N + 1;
  const img = new Uint8Array(n * n * 4);
  const sun = [-0.45, 0.8, 0.4], sl = Math.hypot(...sun);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const y = t.h[j * n + i];
    const gx = (t.h[j * n + Math.min(n - 1, i + 1)] - t.h[j * n + Math.max(0, i - 1)]) / (2 * (2 * R / N));
    const gz = (t.h[Math.min(n - 1, j + 1) * n + i] - t.h[Math.max(0, j - 1) * n + i]) / (2 * (2 * R / N));
    const nl = Math.hypot(gx, 1, gz);
    const dif = Math.max(0, (-gx * sun[0] + sun[1] - gz * sun[2]) / (nl * sl));
    const s = Math.hypot(gx, gz);
    let c: C3 = y < 0 ? COL.sand : y < 0.3 ? COL.sand : s > 1.1 ? COL.rock : y < 2.6 ? COL.grass : y < 4.2 ? COL.forest : y < 6.9 ? COL.rock : COL.snow;
    const k = 0.42 + 0.75 * dif;
    const a = y >= 0 ? 1 : Math.max(0, 1 + y / 2.2) * 0.35;
    const o = (j * n + i) * 4;
    for (let q = 0; q < 3; q++) img[o + q] = Math.min(255, c[q] * k * 255);
    img[o + 3] = a * 255;
  }
  return { img, size: n };
}
