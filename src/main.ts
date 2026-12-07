import './styles/main.css';
import './styles/cinema.css';
import './styles/intro.css';
import { Band } from './lib/band';
import { initCinema } from './lib/cinema';
import { initIntro } from './lib/intro';
import { type Box, type Shape, Particles } from './lib/particles';
import { RANGE_DAYS, buildDots } from './lib/dots';
import { isMotionOff, onMotion, setMotionOff } from './lib/motion';
import { initialQuality, onQuality, perf } from './lib/perf';

initialQuality();
const page = document.body.dataset.page;
const root = document.documentElement;

// ---------- 最初の画面の右側：粒が「困った」→ 3つの作品 → 「仕組み」と自動で組み変わる ----------
// 作品の場面では、粒が集まりきると本物の画面写真に切り替わる。スクロールは縛らない
function initHero() {
  const fig = document.getElementById('kx');
  const canvas = document.getElementById('kx-canvas') as HTMLCanvasElement | null;
  const label = document.getElementById('kx-label');
  if (!fig || !canvas || !label) return;
  const dots = [...fig.querySelectorAll<HTMLElement>('.kx-dots i')];
  const shots = [...fig.querySelectorAll<HTMLImageElement>('.kx-shot')];
  const setStage = (i: number) => {
    label.textContent = dots[i]?.dataset.label ?? '';
    dots.forEach((d, k) => d.classList.toggle('on', k === i));
  };
  const makeStatic = () => { fig.classList.add('is-static'); setStage(1); };
  if (isMotionOff() || !Particles.supported(canvas)) { makeStatic(); return; }

  const W = () => canvas.clientWidth;
  const H = () => canvas.clientHeight;
  const word = (): Box => ({ x: W() * 0.04, y: H() * 0.12, w: W() * 0.92, h: H() * 0.76 });
  const fit = (iw: number, ih: number) => (): Box => {
    const k = Math.min(W() / iw, H() / ih);
    return { x: (W() - iw * k) / 2, y: (H() - ih * k) / 2, w: iw * k, h: ih * k };
  };
  const shapes: Shape[] = [
    { kind: 'text', text: '困った', box: word },
    { kind: 'image', src: '/shots/shift-admin.webp', box: fit(1200, 750) },
    { kind: 'image', src: '/shots/mogiten.webp', box: fit(1200, 750) },
    { kind: 'image', src: '/shots/handchess.webp', box: fit(1200, 750) },
    { kind: 'text', text: '仕組み', box: word },
  ];
  const placeShots = () => shots.forEach((im) => {
    const bx = shapes[Number(im.dataset.i)].box();
    im.style.setProperty('left', `${bx.x}px`);
    im.style.setProperty('top', `${bx.y}px`);
    im.style.setProperty('width', `${bx.w}px`);
    im.style.setProperty('height', `${bx.h}px`);
  });
  const low = perf.quality < 2 || (navigator.hardwareConcurrency ?? 8) <= 4;
  const n = (W() < 500 ? 7000 : 12000) >> (low ? 1 : 0);
  const pt = new Particles(canvas, shapes, n);

  // 1つの場面：粒が組み変わる 1.5秒 ＋ そのまま見せる時間
  const MORPH = 1.5;
  const HOLD = [1.6, 3.2, 3.2, 3.2, 1.8];
  const total = HOLD.reduce((a, h) => a + MORPH + h, 0);
  const c01 = (x: number) => Math.min(1, Math.max(0, x));
  let running = false;
  let raf = 0;
  let clock = 0; // 止めているあいだは進めない
  let last = 0;
  let stage = -1;
  const frameFn = (now: number) => {
    if (last) clock += Math.min(0.1, (now - last) / 1000);
    last = now;
    // 最初の1回だけ、散らばった状態から「困った」へ
    let from: number, to: number, t: number;
    if (clock < MORPH) { from = -1; to = 0; t = clock / MORPH; }
    else {
      let x = (clock - MORPH) % total;
      to = 0;
      for (;;) {
        const span = HOLD[to] + MORPH;
        if (x < span) break;
        x -= span; to = (to + 1) % HOLD.length;
      }
      // x は「to の形を見せ始めてからの時間」。最初の HOLD は止まって見せ、最後の MORPH で次へ
      from = to;
      t = 1;
      if (x >= HOLD[to]) { t = (x - HOLD[to]) / MORPH; to = (to + 1) % HOLD.length; }
    }
    pt.draw(from, to, t, now / 1000);
    const showing = t >= 0.5 ? to : Math.max(0, from);
    if (showing !== stage) { stage = showing; setStage(stage); }
    shots.forEach((im) => {
      const k = Number(im.dataset.i);
      const op = from === k && to === k ? 1 : to === k ? c01((t - 0.8) / 0.18) : from === k ? 1 - c01(t / 0.12) : 0;
      im.style.setProperty('opacity', op.toFixed(3));
    });
    if (running) raf = requestAnimationFrame(frameFn);
  };
  const start = () => { if (!running && !document.hidden) { running = true; last = 0; raf = requestAnimationFrame(frameFn); } };
  const stop = () => { running = false; cancelAnimationFrame(raf); };

  canvas.addEventListener('pointermove', (e) => pt.setMouse(e.clientX, e.clientY), { passive: true });
  canvas.addEventListener('pointerleave', () => { pt.mouse = [9, 9]; });
  let rz = 0;
  addEventListener('resize', () => { clearTimeout(rz); rz = window.setTimeout(() => { pt.resize(); placeShots(); }, 150); });
  onMotion((off) => { if (off) { stop(); makeStatic(); } });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

  placeShots();
  setStage(0);
  pt.load().then(() => {
    fig.classList.add('is-ready');
    let visible = false;
    new IntersectionObserver((en) => { visible = en[0].isIntersecting; if (visible) start(); else stop(); }).observe(fig);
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
  // 左側の情報が先に表示されるよう、粒の準備はページの読み込みが終わり、手が空いてから始める
  const later = () => {
    const idle = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
    if (idle) idle(initHero, { timeout: 1500 }); else setTimeout(initHero, 300);
  };
  if (document.readyState === 'complete') later(); else addEventListener('load', later, { once: true });
  initBand();
}
if (page === 'cinema') initCinema();
if (page?.startsWith('intro-')) initIntro();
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
