import './styles/main.css';
import { Band } from './lib/band';
import { RANGE_DAYS, buildDots } from './lib/dots';
import { initOpening } from './lib/opening';
import { isMotionOff, onMotion, setMotionOff } from './lib/motion';
import { QUALITY_LABEL, currentFps, initialQuality, onQuality, perf } from './lib/perf';

initialQuality();
const page = document.body.dataset.page;

// ---------- カセットの帯：ホームは開幕の演出、全58本のページは静止表示 ----------
let spin: (deg: number) => void = () => {};
if (page === 'home') {
  const opening = initOpening();
  onQuality(() => opening.band.resize());
  spin = opening.spin;
} else if (page === 'discography') {
  const canvas = document.getElementById('band-canvas') as HTMLCanvasElement;
  const band = new Band(canvas, document.getElementById('tip')!, buildDots());
  band.setTime(RANGE_DAYS);
  band.setInteractive(true);
  let raf = 0;
  new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => band.resize()); }).observe(canvas);
  document.querySelectorAll('#pack-l').forEach((c) => c.setAttribute('r', '36'));
  document.querySelectorAll('#pack-r').forEach((c) => c.setAttribute('r', '14'));
  perf.state = '停止（描画なし）';
  onQuality(() => band.resize());
}

// ---------- 演出をオフにする ----------
const motionBtn = document.getElementById('motion-btn')!;
const syncMotionBtn = (off: boolean) => motionBtn.setAttribute('aria-pressed', String(off));
syncMotionBtn(isMotionOff());
onMotion(syncMotionBtn);
motionBtn.addEventListener('click', () => setMotionOff(!isMotionOff()));
// ページの切り替えの動きも、演出オフなら省く
addEventListener('pageswap', (e) => {
  const vt = (e as Event & { viewTransition?: { skipTransition(): void } }).viewTransition;
  if (vt && isMotionOff()) vt.skipTransition();
});

// ---------- 再生バー：スクロールに合わせてリールが回り、巻き取り側が太る ----------
const miniL = document.querySelector('.mini-l .mini-pack')!;
const miniR = document.querySelector('.mini-r .mini-pack')!;
const miniHubs = [...document.querySelectorAll('.mini-hub')];
let ticking = false;
function onScroll() {
  ticking = false;
  const max = document.documentElement.scrollHeight - innerHeight;
  const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
  const a = 5 * 5, b = 9.5 * 9.5; // 面積一定
  miniL.setAttribute('r', Math.sqrt(a + p * (b - a)).toFixed(2));
  miniR.setAttribute('r', Math.sqrt(b - p * (b - a)).toFixed(2));
  if (!isMotionOff()) {
    const deg = -scrollY * 0.6;
    miniHubs.forEach((h, i) => h.setAttribute('transform', `rotate(${deg.toFixed(1)} ${i ? 39 : 17} 12)`));
    spin(deg * 0.5);
  }
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
addEventListener('resize', () => requestAnimationFrame(onScroll));
onScroll();

// ---------- 裏側ビュー ----------
const insideBtn = document.getElementById('inside-btn')!;
const inside = document.getElementById('inside')!;
const $ = (id: string) => document.getElementById(id)!;
let insideTimer = 0;
function updateInside() {
  const fps = currentFps();
  const hasBand = !!document.getElementById('band-canvas');
  $('i-renderer').textContent = hasBand ? 'Canvas 2D' : 'HTML / CSS のみ（このページは Canvas なし）';
  $('i-fps').textContent = fps ? String(fps) : '0（止まっているので描画なし）';
  $('i-ft').textContent = fps ? `${perf.work.toFixed(2)} ms` : '—';
  $('i-q').textContent = QUALITY_LABEL[perf.quality];
  $('i-dpr').textContent = hasBand ? `×${perf.dpr}` : '—';
  $('i-state').textContent = hasBand ? perf.state : '描画なし';
  $('i-motion').textContent = isMotionOff() ? 'オフ' : 'オン';
}
insideBtn.addEventListener('click', () => {
  const open = inside.hidden;
  inside.hidden = !open;
  insideBtn.setAttribute('aria-pressed', String(open));
  clearInterval(insideTimer);
  if (open) { updateInside(); insideTimer = window.setInterval(updateInside, 500); }
});
