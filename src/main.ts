import './styles/main.css';
import { Band } from './lib/band';
import { RANGE_DAYS, buildDots } from './lib/dots';
import { isMotionOff, onMotion, setMotionOff } from './lib/motion';
import { initialQuality, onQuality } from './lib/perf';
import { type Resolver, createResolver } from './lib/resolve';

initialQuality();
const page = document.body.dataset.page;
const root = document.documentElement;

// ---------- 最初の画面：スクロールで「ラフ画 → 設計図 → 本物」に仕上がる ----------
function initResolve() {
  const sec = document.querySelector<HTMLElement>('.rs');
  const canvas = sec?.querySelector<HTMLCanvasElement>('.rs-canvas');
  if (!sec || !canvas) return;
  const steps = [...sec.querySelectorAll<HTMLElement>('.rs-step')];
  const bars = [...sec.querySelectorAll<HTMLElement>('.rs-bar i')];
  const tech = document.getElementById('rs-tech');
  // スクロールの進み具合（0〜1）。最後の少しは、本物のまま止めて見せる
  const progress = () => {
    const r = sec.getBoundingClientRect();
    const span = sec.offsetHeight - innerHeight;
    return span > 0 ? Math.min(1, Math.max(0, -r.top / (span * 0.82))) : 1;
  };
  const mark = (p: number) => {
    const k = p < 0.28 ? 0 : p < 0.78 ? 1 : 2;
    steps.forEach((x, i) => x.classList.toggle('is-on', i === k));
    bars.forEach((x, i) => x.classList.toggle('is-on', i <= k));
  };
  if (isMotionOff()) { sec.classList.add('is-static'); return; }
  sec.classList.add('is-js');
  mark(progress());
  addEventListener('scroll', () => mark(progress()), { passive: true });

  let r: Resolver | null = null;
  const swap = (n: Resolver | null) => {
    r = n;
    if (!r) { sec.classList.remove('is-gpu'); return; }
    if (tech) tech.textContent = `描画：${r.kind}`;
    kick();
  };
  let kick = () => {};
  createResolver(canvas, canvas.previousElementSibling!.getAttribute('src')!, swap).then((first) => {
    r = first;
    if (!r || isMotionOff()) return;
    if (tech) tech.textContent = `描画：${r.kind}`;
    sec.classList.add('is-gpu');
    let visible = true;
    let raf = 0;
    const t0 = performance.now();
    // ラフ画の線を震わせるため、ラフ画が見えている間だけ描き続ける。ほかはスクロールした時だけ
    const loop = (now: number) => {
      raf = 0;
      if (!visible || document.hidden) return;
      if (!r) return;
      const p = progress();
      r.draw(p, (now - t0) / 1000);
      if (p < 0.55) raf = requestAnimationFrame(loop);
    };
    kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    new IntersectionObserver((en) => { visible = en[0].isIntersecting; if (visible) kick(); }).observe(sec);
    addEventListener('scroll', kick, { passive: true });
    addEventListener('resize', () => { r?.resize(); kick(); });
    document.addEventListener('visibilitychange', kick);
    onMotion((off) => { if (off) { sec.classList.remove('is-js', 'is-gpu'); sec.classList.add('is-static'); } });
    kick();
  });
}

// ---------- 作品の画面に、設計メモの番号を置く ----------
function initPins() {
  document.querySelectorAll<HTMLElement>('.pin').forEach((p) => {
    p.style.setProperty('left', `${p.dataset.x}%`);
    p.style.setProperty('top', `${p.dataset.y}%`);
  });
}

// ---------- スクロールで、各ブロックを順に見せる ----------
function initReveal() {
  const els = document.querySelectorAll<HTMLElement>('.reveal');
  if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
  const io = new IntersectionObserver((list) => {
    for (const en of list) if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  els.forEach((e) => io.observe(e));
}

// ---------- ほかの作品：58本の点 ----------
function initBand() {
  const canvas = document.getElementById('band-canvas') as HTMLCanvasElement | null;
  const tip = document.getElementById('tip');
  if (!canvas || !tip) return;
  // 見える少し前まで作らない（最初の画面の動きを邪魔しないため）
  const io = new IntersectionObserver((en) => {
    if (!en.some((e) => e.isIntersecting)) return;
    io.disconnect();
    startBand(canvas, tip);
  }, { rootMargin: '400px 0px' });
  io.observe(canvas);
}
function startBand(canvas: HTMLCanvasElement, tip: HTMLElement) {
  const band = new Band(canvas, tip, buildDots());
  band.setTime(RANGE_DAYS);
  band.setInteractive(true);
  band.resize();
  let rz = 0;
  addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => band.resize()); });
  onQuality(() => band.resize());
}

if (page === 'home') {
  initResolve();
  initBand();
}
initPins();
initReveal();

// ---------- 設計メモ（このサイト自体の設計意図を重ねて表示） ----------
const notesBtn = document.getElementById('notes-btn')!;
const syncNotes = () => notesBtn.setAttribute('aria-pressed', String(root.classList.contains('notes-on')));
syncNotes();
notesBtn.addEventListener('click', () => {
  const on = root.classList.toggle('notes-on');
  try { localStorage.setItem('notes', on ? 'on' : 'off'); } catch { /* 保存できなくても表示は切り替える */ }
  syncNotes();
});

// ---------- 演出オフ ----------
const motionBtn = document.getElementById('motion-btn')!;
const syncMotionBtn = (off: boolean) => motionBtn.setAttribute('aria-pressed', String(off));
syncMotionBtn(isMotionOff());
onMotion(syncMotionBtn);
motionBtn.addEventListener('click', () => setMotionOff(!isMotionOff()));
// 画面の切り替えの動きも、演出オフなら省く
addEventListener('pageswap', (e) => {
  const vt = (e as Event & { viewTransition?: { skipTransition(): void } }).viewTransition;
  if (vt && isMotionOff()) vt.skipTransition();
});
