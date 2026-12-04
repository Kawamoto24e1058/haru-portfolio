import './styles/main.css';
import { Band } from './lib/band';
import { RANGE_DAYS, buildDots } from './lib/dots';
import { isMotionOff, onMotion, setMotionOff } from './lib/motion';
import { initialQuality, onQuality } from './lib/perf';

initialQuality();
const page = document.body.dataset.page;
const root = document.documentElement;

// ---------- 最初の画面：「声」が、仕組み（アプリの画面）に変わる ----------
// 動きは Web Animations API で transform と opacity だけを動かす（描画の重さを抑えるため）
function initHero() {
  const hero = document.getElementById('hero');
  const voice = document.getElementById('voice');
  const replay = document.getElementById('replay');
  if (!hero || !voice || !replay) return;
  const q = <T extends Element = HTMLElement>(sel: string) => [...hero.querySelectorAll<T & Element>(sel)];

  const DUR = 2800;
  const OUT = 'cubic-bezier(.2, .8, .2, 1)';
  let running: Animation[] = [];

  const part = (el: Element, kf: Keyframe[], from: number, to: number, easing = OUT) =>
    running.push(el.animate(kf, { duration: (to - from) * DUR, delay: from * DUR, easing, fill: 'both' }));

  function done() {
    running.forEach((x) => x.cancel());
    running = [];
    hero!.dataset.state = 'done';
    replay!.hidden = isMotionOff();
    removeEventListener('wheel', done);
    removeEventListener('keydown', done);
    removeEventListener('touchmove', done);
  }

  function play() {
    done();
    if (isMotionOff()) return;
    // 「声」の最終位置から、画面の中央までのずれを測る
    const h = hero!.getBoundingClientRect();
    const r = voice!.getBoundingClientRect();
    const vh = Math.min(h.height, innerHeight);
    const dx = h.left + h.width / 2 - (r.left + r.width / 2);
    const dy = h.top + vh * 0.45 - (r.top + r.height / 2);
    const sc = Math.max(1, Math.min(1.9, (Math.min(h.width, 900) * 0.82) / r.width));
    const far = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${sc.toFixed(3)})`;

    hero!.dataset.state = 'playing';
    replay!.hidden = true;
    running.push(voice!.animate([
      { offset: 0, opacity: 0, transform: `translate(${dx.toFixed(1)}px, ${(dy + 14).toFixed(1)}px) scale(${sc.toFixed(3)})`, easing: OUT },
      { offset: 0.12, opacity: 1, transform: far },
      { offset: 0.36, opacity: 1, transform: far, easing: 'cubic-bezier(.65, 0, .35, 1)' },
      { offset: 0.62, opacity: 1, transform: 'none' },
      { offset: 1, opacity: 1, transform: 'none' },
    ], { duration: DUR, fill: 'both' }));
    q('.voice-q em').forEach((em) => part(em, [{ backgroundSize: '0% 100%' }, { backgroundSize: '100% 100%' }], 0.16, 0.3));
    q('.voice-c').forEach((el) => part(el, [{ opacity: 0 }, { opacity: 1 }], 0.16, 0.3));
    q('.link-line path').forEach((el) => part(el, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 0.56, 0.72));
    q('.phone').forEach((el) => part(el, [{ opacity: 0, transform: 'translateY(28px) scale(.94)' }, { opacity: 1, transform: 'none' }], 0.55, 0.76));
    q('.hero-fig').forEach((el) => part(el, [{ opacity: 0 }, { opacity: 1 }], 0.6, 0.76));
    q('.ph-row').forEach((el, i) => part(el, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 0.62 + i * 0.09, 0.74 + i * 0.09));
    q('.hero-copy, .hero-foot').forEach((el) => part(el, [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], 0.7, 0.96));
    const last = running[running.length - 1];
    last.finished.then(() => { if (running.includes(last)) done(); }).catch(() => {});
    // 見終わるのを待たずに読み進めたい人のため、操作したらすぐ完成形に
    addEventListener('wheel', done, { passive: true });
    addEventListener('keydown', done);
    addEventListener('touchmove', done, { passive: true });
  }

  hero.addEventListener('click', (e) => { if (hero.dataset.state === 'playing' && e.target !== replay) done(); });
  replay.addEventListener('click', () => setTimeout(play, 0));
  onMotion((off) => { if (off) done(); });
  if (!voice.animate) { done(); return; }
  play();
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
