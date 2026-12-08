/** 描画の負荷を測り、品質を自動で落とす */
export type Quality = 0 | 1 | 2;

export const perf = {
  quality: 2 as Quality,
  /** 直近1秒の描画回数 */
  fps: 0,
  /** 1フレームの描画処理にかかった時間（ms） */
  work: 0,
  dpr: 1,
  frames: [] as number[],
};

const qListeners = new Set<() => void>();
export const onQuality = (f: () => void) => qListeners.add(f);

let slow = 0;
/** 軽く描けているフレームの連続数。下げたあと、十分に軽ければ1回だけ戻す（行ったり来たりしないように） */
let fast = 0;
let raised = false;
/** ?q=0〜2 で品質を固定する（確認用。自動で落とさない） */
const fixedQ = /^[012]$/.exec(new URLSearchParams(location.search).get('q') ?? '');
if (fixedQ) perf.quality = Number(fixedQ[0]) as Quality;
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
  if (slow > 24 && perf.quality > 0 && !fixedQ) {
    perf.quality = (perf.quality - 1) as Quality;
    slow = 0;
    qListeners.forEach((f) => f());
  }
  fast = gap < 18 && work < 3 ? fast + 1 : 0;
  if (fast > 300 && perf.quality < 2 && !raised && !fixedQ) {
    perf.quality = (perf.quality + 1) as Quality;
    raised = true; fast = 0; slow = 0;
    qListeners.forEach((f) => f());
  }
}

/** 低スペックの手がかりがあれば、最初から品質を下げておく */
export function initialQuality() {
  if (fixedQ) return;
  const nav = navigator as Navigator & { deviceMemory?: number };
  if ((nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) || (nav.deviceMemory && nav.deviceMemory <= 2)) perf.quality = 1;
}
