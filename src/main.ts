import './styles/main.css';
import { Band } from './lib/band';
import { RANGE_DAYS, buildDots } from './lib/dots';
import { isMotionOff, onMotion, setMotionOff } from './lib/motion';
import { initialQuality, onQuality } from './lib/perf';

initialQuality();
const page = document.body.dataset.page;
const root = document.documentElement;

// ---------- 作品の画面に、設計メモの番号を置く ----------
function initPins() {
  document.querySelectorAll<HTMLElement>('.pin').forEach((p) => {
    p.style.setProperty('left', `${p.dataset.x}%`);
    p.style.setProperty('top', `${p.dataset.y}%`);
  });
}

// ---------- スクロールで、各ブロックを順に見せる ----------
/**
 * 見出しを1文字ずつに分け、スクロールで「書かれていく」ようにする。
 * 読み上げは見出し全体の aria-label で行い、1文字ずつの span は読み上げない
 */
function initInk() {
  document.querySelectorAll<HTMLElement>('.hero-h, .sec-h, .case-h').forEach((h) => {
    h.setAttribute('aria-label', (h.textContent ?? '').trim());
    let i = 0;
    const walk = (n: Node) => {
      for (const c of [...n.childNodes]) {
        if (c.nodeType === Node.TEXT_NODE) {
          const frag = document.createDocumentFragment();
          for (const ch of c.textContent ?? '') {
            if (/\s/.test(ch)) { frag.append(ch); continue; }
            const s = document.createElement('span');
            s.className = 'ch';
            s.textContent = ch;
            s.setAttribute('aria-hidden', 'true');
            s.style.setProperty('--i', String(i++));
            frag.append(s);
          }
          c.replaceWith(frag);
        } else if (c instanceof HTMLElement) walk(c); // 下線の SVG はそのまま
      }
    };
    walk(h);
    h.dataset.ink = '';
  });
}

function initReveal() {
  const els = document.querySelectorAll<HTMLElement>('.reveal, [data-ink]');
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

// ---------- 上の帯：今読んでいる節を示す（どこまで読んだか分かるように） ----------
function initNav() {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.top-nav a[href^="/#"]')];
  const secs = links.map((a) => document.getElementById(a.hash.slice(1))).filter((e): e is HTMLElement => !!e);
  if (!secs.length || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((list) => {
    for (const en of list) {
      if (!en.isIntersecting) continue;
      for (const a of links) {
        if (a.hash.slice(1) === en.target.id) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      }
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  secs.forEach((e) => io.observe(e));
}

if (page === 'home') initNav();
initBand();
initPins();
initInk();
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
