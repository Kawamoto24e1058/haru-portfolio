/**
 * 見ている人の時刻に合わせた空と光。
 * 位置情報は使わず（許可を求めない・外へ送らない）、端末の時刻とタイムゾーンから太陽の高さを計算する。
 *   緯度：北緯35度（日本の本州あたり）と仮定
 *   経度：タイムゾーンの時差 × 15度 と仮定（日本なら東経135度）
 * そのため日の出・日の入りは数分〜数十分ずれることがある。
 */
const RAD = Math.PI / 180;
const LAT = 35 * RAD;

export interface Sun { elev: number; azim: number; sunrise: number; sunset: number }

/** 太陽の高さ（度）と方角（北から時計回り、度）、日の出・日の入り（その日の0時からの分） */
export function sunAt(d: Date): Sun {
  const start = new Date(d.getFullYear(), 0, 1);
  const doy = Math.floor((d.getTime() - start.getTime()) / 86400000) + 1;
  const min = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  const g = ((2 * Math.PI) / 365) * (doy - 1 + (min / 60 - 12) / 24);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  // 経度をタイムゾーンから決めているので、真太陽時 = 時計の時刻 + 均時差
  const ha = ((min + eq) / 4 - 180) * RAD;
  const cz = Math.sin(LAT) * Math.sin(decl) + Math.cos(LAT) * Math.cos(decl) * Math.cos(ha);
  const elev = 90 - Math.acos(Math.min(1, Math.max(-1, cz))) / RAD;
  const azim = (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(LAT) - Math.tan(decl) * Math.cos(LAT)) / RAD + 180 + 360) % 360;
  const h0 = Math.acos(Math.min(1, Math.max(-1, Math.cos(90.833 * RAD) / (Math.cos(LAT) * Math.cos(decl)) - Math.tan(LAT) * Math.tan(decl)))) / RAD;
  return { elev, azim, sunrise: 720 - 4 * h0 - eq, sunset: 720 + 4 * h0 - eq };
}

export interface Sky {
  /** 地図の座標での、光の来る向き（北 = -z、東 = +x、上 = +y）。沈んでいる間も地平線の少し上に置く */
  dir: number[];
  /** 本当の太陽の向き（沈んでいれば下を向く。地球儀の昼と夜の境目に使う） */
  sunDir: number[];
  sun: number[]; amb: number[]; fog: number[]; water: number[]; moon: number[];
  /** 0 = 昼、1 = 夜（窓の灯りに使う） */
  night: number;
  label: string;
}

type V3 = number[];
// 太陽の高さ（度）ごとの色。間はなめらかにつなぐ
const KEYS: [number, { sun: V3; amb: V3; fog: V3; water: V3; moon: V3 }][] = [
  [-14, { sun: [0, 0, 0], amb: [0.11, 0.13, 0.23], fog: [0.04, 0.05, 0.1], water: [0.05, 0.1, 0.18], moon: [0.16, 0.19, 0.3] }],
  [-5, { sun: [0, 0, 0], amb: [0.17, 0.17, 0.3], fog: [0.15, 0.14, 0.25], water: [0.08, 0.15, 0.27], moon: [0.05, 0.06, 0.1] }],
  [3, { sun: [1, 0.58, 0.32], amb: [0.32, 0.29, 0.42], fog: [0.44, 0.35, 0.4], water: [0.15, 0.29, 0.41], moon: [0, 0, 0] }],
  [14, { sun: [1, 0.93, 0.82], amb: [0.4, 0.45, 0.56], fog: [0.42, 0.55, 0.65], water: [0.17, 0.42, 0.53], moon: [0, 0, 0] }],
];

const mix = (a: V3, b: V3, t: number) => a.map((x, i) => x + (b[i] - x) * t);
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hm = (m: number) => { const x = ((Math.round(m) % 1440) + 1440) % 1440; return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };

export function skyAt(d: Date): Sky {
  const s = sunAt(d);
  const e = s.elev;
  let i = 0;
  while (i < KEYS.length - 1 && e > KEYS[i + 1][0]) i++;
  const [e0, a] = KEYS[i], [e1, b] = KEYS[Math.min(i + 1, KEYS.length - 1)];
  const t = e1 === e0 ? 0 : sm(e0, e1, e);
  const c = {
    sun: mix(a.sun, b.sun, t), amb: mix(a.amb, b.amb, t), fog: mix(a.fog, b.fog, t),
    water: mix(a.water, b.water, t), moon: mix(a.moon, b.moon, t),
  };
  // 光の向き：沈んでいる間も、影の向きが急に変わらないよう地平線の少し上に置く
  const el = Math.max(e, 4) * RAD, az = s.azim * RAD;
  const dir = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
  const te = e * RAD;
  const sunDir = [Math.sin(az) * Math.cos(te), Math.sin(te), -Math.cos(az) * Math.cos(te)];
  const night = 1 - sm(-6, 6, e);
  const now = d.getHours() * 60 + d.getMinutes();
  const name = e > 12 ? '昼' : e > 0 ? (now < 720 ? '朝' : '夕方') : e > -8 ? (now < 720 ? '夜明け' : '日の入り後') : '夜';
  const label = `${hm(now)} ${name}・日の出 ${hm(s.sunrise)}／日の入り ${hm(s.sunset)}`;
  return { dir, sunDir, ...c, night, label };
}
