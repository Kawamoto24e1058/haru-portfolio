import './styles/main.css';
import './styles/cinema.css';
import './styles/intro.css';
import { Band } from './lib/band';
import { initCinema } from './lib/cinema';
import { initIntro } from './lib/intro';
import { RANGE_DAYS, buildDots } from './lib/dots';
import { isMotionOff, onMotion, setMotionOff } from './lib/motion';
import { initialQuality, onQuality } from './lib/perf';

initialQuality();
const page = document.body.dataset.page;
const root = document.documentElement;

// ---------- 最初の画面：紙とメモ → アプリの画面（1回だけ自動で、あとはボタンで行き来） ----------
function initDx() {
  const dx = document.querySelector<HTMLElement>('.dx');
  const tog = document.getElementById('dx-tog') as HTMLButtonElement | null;
  if (!dx || !tog) return;
  const doc = document as Document & { startViewTransition?: (f: () => void) => unknown };
  const set = (app: boolean, animate = true) => {
    const apply = () => {
      dx.classList.toggle('is-app', app);
      tog.setAttribute('aria-pressed', String(app));
      tog.textContent = app ? '紙に戻して見る' : 'アプリにする';
    };
    if (animate && !isMotionOff() && doc.startViewTransition) doc.startViewTransition(apply); else apply();
  };
  tog.hidden = false;
  tog.addEventListener('click', () => set(!dx.classList.contains('is-app')));
  if (isMotionOff()) { set(true, false); return; }
  dx.classList.add('is-paper-start');
  set(false, false);
  // 読み終わる前に勝手に変わりすぎないよう、少し見せてから1回だけ変える
  window.setTimeout(() => { if (!dx.classList.contains('is-app') && !dx.dataset.touched) set(true); }, 1800);
  tog.addEventListener('click', () => { dx.dataset.touched = '1'; }, { once: true });
  onMotion((off) => { if (off) set(true, false); });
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
  initDx();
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
