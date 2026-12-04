import './styles/main.css';
import { Band } from './lib/band';
import { type Box, type Shape, Particles } from './lib/particles';
import { RANGE_DAYS, buildDots } from './lib/dots';
import { isMotionOff, onMotion, setMotionOff } from './lib/motion';
import { initialQuality, onQuality, perf } from './lib/perf';

initialQuality();
const page = document.body.dataset.page;
const root = document.documentElement;

// ---------- 最初の画面：粒子が「困った」→ 3つの作品 → 「仕組み」と組み変わる ----------
function initHero() {
  const hero = document.getElementById('hero');
  const canvas = document.getElementById('kx-canvas') as HTMLCanvasElement | null;
  const bar = document.getElementById('kx-bar');
  if (!hero || !canvas || !bar) return;
  const caps = [...hero.querySelectorAll<HTMLElement>('.kx-cap')];
  const makeStatic = () => { hero.classList.add('is-static'); caps.forEach((c) => c.classList.add('on')); };
  if (isMotionOff() || !Particles.supported(canvas)) { makeStatic(); return; }

  const vw = () => canvas.clientWidth;
  const vh = () => canvas.clientHeight;
  const mobile = () => vw() < 760;
  const word = (): Box => (mobile()
    ? { x: vw() * 0.04, y: vh() * 0.1, w: vw() * 0.92, h: vh() * 0.42 }
    : { x: vw() * 0.1, y: vh() * 0.06, w: vw() * 0.8, h: vh() * 0.6 });
  /** 写真を、決めた枠に縦横比を保って収める */
  const fit = (iw: number, ih: number) => (): Box => {
    const area = mobile()
      ? { x: vw() * 0.06, y: vh() * 0.1, w: vw() * 0.88, h: vh() * 0.46 }
      : { x: vw() * 0.47, y: vh() * 0.1, w: vw() * 0.46, h: vh() * 0.74 };
    const k = Math.min(area.w / iw, area.h / ih);
    return { x: area.x + (area.w - iw * k) / 2, y: area.y + (area.h - ih * k) / 2, w: iw * k, h: ih * k };
  };
  const shots = [...hero.querySelectorAll<HTMLImageElement>('.kx-shot')];
  const placeShots = () => shots.forEach((im) => {
    const b = shapes[Number(im.dataset.i)].box();
    im.style.setProperty('left', `${b.x}px`);
    im.style.setProperty('top', `${b.y}px`);
    im.style.setProperty('width', `${b.w}px`);
    im.style.setProperty('height', `${b.h}px`);
  });
  const shapes: Shape[] = [
    { kind: 'text', text: '困った', box: word },
    { kind: 'image', src: '/shots/shift-admin.webp', box: fit(1200, 750) },
    { kind: 'image', src: '/shots/mogiten.webp', box: fit(1200, 750) },
    { kind: 'image', src: '/shots/handchess.webp', box: fit(1200, 750) },
    { kind: 'text', text: '仕組み', box: word },
  ];
  const low = perf.quality < 2 || (navigator.hardwareConcurrency ?? 8) <= 4;
  const n = (mobile() ? 9000 : 18000) >> (low ? 1 : 0);
  const pt = new Particles(canvas, shapes, n);
  const last = shapes.length - 1;

  let introStart = 0;
  let running = false;
  let raf = 0;
  let current = 0;
  const progress = () => {
    const r = hero.getBoundingClientRect();
    return Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
  };
  const show = (i: number) => {
    if (i === current) return;
    current = i;
    caps.forEach((c, k) => c.classList.toggle('on', k === i));
  };
  const frameFn = (now: number) => {
    const time = now / 1000;
    if (!introStart) introStart = now;
    const intro = Math.min(1, (now - introStart) / 1900);
    const p = progress();
    const seg = p * last;
    const i = Math.min(Math.floor(seg), last - 1);
    const f = seg - i;
    bar.style.setProperty('transform', `scaleY(${p.toFixed(4)})`);
    let from = i, to = i + 1, t = Math.min(1, Math.max(0, (f - 0.12) / 0.7));
    if (intro < 1 && p < 0.02) { from = -1; to = 0; t = intro; }
    pt.draw(from, to, t, time);
    // 粒が集まりきったら本物の画面をくっきり見せ、離れ始めたら消す
    const c01 = (x: number) => Math.min(1, Math.max(0, x));
    shots.forEach((im) => {
      const k = Number(im.dataset.i);
      const op = to === k ? c01((t - 0.78) / 0.2) : from === k ? 1 - c01(t / 0.12) : 0;
      im.style.setProperty('opacity', op.toFixed(3));
    });
    show(f > 0.55 ? i + 1 : i);
    if (running) raf = requestAnimationFrame(frameFn);
  };
  const start = () => { if (!running) { running = true; raf = requestAnimationFrame(frameFn); } };
  const stop = () => { running = false; cancelAnimationFrame(raf); };

  addEventListener('pointermove', (e) => pt.setMouse(e.clientX, e.clientY), { passive: true });
  document.addEventListener('pointerleave', () => { pt.mouse = [9, 9]; });
  let rz = 0;
  addEventListener('resize', () => { clearTimeout(rz); rz = window.setTimeout(() => pt.resize(), 150); });
  onMotion((off) => { if (off) { stop(); makeStatic(); } });

  placeShots();
  addEventListener('resize', placeShots);
  pt.load().then(() => {
    hero.classList.add('is-ready');
    // 画面に見えているあいだだけ描く
    new IntersectionObserver((en) => (en[0].isIntersecting ? start() : stop())).observe(hero);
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

if (page === 'home') { initHero(); initBand(); }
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
