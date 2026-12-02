/** 描画の負荷を測り、品質を自動で落とす */
export type Quality = 0 | 1 | 2;
export const QUALITY_LABEL = ['低（目盛り・残像なし、倍率1）', '中（倍率1.5まで）', '高（倍率2まで）'];

export const perf = {
  quality: 2 as Quality,
  /** 直近1秒の描画回数 */
  fps: 0,
  /** 1フレームの描画処理にかかった時間（ms） */
  work: 0,
  dpr: 1,
  state: '待機中',
  frames: [] as number[],
};

const qListeners = new Set<() => void>();
export const onQuality = (f: () => void) => qListeners.add(f);

let slow = 0;
let last = 0;

/** rAF の中で毎フレーム呼ぶ。now は rAF のタイムスタンプ、work は描画処理の時間 */
export function frame(now: number, work: number) {
  perf.frames.push(now);
  while (perf.frames.length && now - perf.frames[0] > 1000) perf.frames.shift();
  perf.work = perf.work * 0.9 + work * 0.1;
  const gap = last ? now - last : 16.7;
  last = now;
  if (gap > 200) return; // タブが裏に回っていた等は無視
  // 50fps を下回る、または描画処理が重いフレームが続いたら品質を1段落とす
  if (gap > 21 || work > 8) slow++;
  else slow = Math.max(0, slow - 1);
  if (slow > 24 && perf.quality > 0) {
    perf.quality = (perf.quality - 1) as Quality;
    slow = 0;
    qListeners.forEach((f) => f());
  }
}

export function idle() {
  last = 0;
  perf.frames.length = 0;
}

export function currentFps(now = performance.now()) {
  while (perf.frames.length && now - perf.frames[0] > 1000) perf.frames.shift();
  return perf.frames.length;
}

/** 低スペックの手がかりがあれば、最初から品質を下げておく */
export function initialQuality() {
  const nav = navigator as Navigator & { deviceMemory?: number };
  if ((nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) || (nav.deviceMemory && nav.deviceMemory <= 2)) perf.quality = 1;
}
