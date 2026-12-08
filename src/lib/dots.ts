import raw from '../data/dots.json';

export type DotKind = 'public' | 'hidden' | 'private';

export interface Dot {
  kind: DotKind;
  /** 公開リポジトリのみ。hidden / private は undefined */
  name?: string;
  date: string;
  /** 日付がおおよそか（private のみ true になり得る） */
  approx: boolean;
  url?: string;
  /** 起点からの経過日数 */
  day: number;
}

const GH = 'https://github.com/Kawamoto24e1058/';

/** 帯の時間軸。データの前後に少し余白を持たせる */
export const RANGE_START = '2025-12-18';
export const RANGE_END = '2026-12-04';

const MS_DAY = 86_400_000;
const toDay = (d: string) => Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(RANGE_START + 'T00:00:00Z')) / MS_DAY);
export const RANGE_DAYS = toDay(RANGE_END);

export function buildDots(): Dot[] {
  const hidden = new Set(raw.hidden_names);
  const list: Dot[] = [];
  // ブラウザ向けのビルドでは、非公開扱いの名前は null になっている（vite.config.ts の hideNames）
  for (const [name, date] of raw.public as [string | null, string][]) {
    if (!name || hidden.has(name)) list.push({ kind: 'hidden', date, approx: false, day: toDay(date) });
    else list.push({ kind: 'public', name, date, approx: false, url: GH + name, day: toDay(date) });
  }
  for (const p of raw.private) list.push({ kind: 'private', date: p.date, approx: p.approx, day: toDay(p.date) });
  // 作成日順。同日は元の並びを保つ（安定ソート）
  return list.sort((a, b) => a.day - b.day);
}

export function dotLabel(d: Dot): string {
  if (d.kind === 'public') return d.name!;
  if (d.kind === 'hidden') return '非公開扱い';
  return '非公開リポジトリ';
}

export function dotDate(d: Dot): string {
  const [y, m, day] = d.date.split('-').map(Number);
  return `${y}年${m}月${day}日${d.approx ? 'ごろ（おおよその日付）' : ''}`;
}

/** 帯の目盛り（各月の1日）。label は月の数字 */
export function monthTicks(): { day: number; label: string }[] {
  const out: { day: number; label: string }[] = [];
  for (let i = 0; i < 13; i++) {
    const dt = new Date(Date.UTC(2025, 11 + i, 1));
    const day = toDay(dt.toISOString().slice(0, 10));
    if (day >= -31 && day < RANGE_DAYS - 10) out.push({ day: Math.max(0, day), label: String(dt.getUTCMonth() + 1) });
  }
  return out;
}
