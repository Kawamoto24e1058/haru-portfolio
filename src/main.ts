import './styles/main.css';
import { Band } from './lib/band';
import { RANGE_DAYS, buildDots } from './lib/dots';
import { isMotionOff, onMotion, setMotionOff } from './lib/motion';
import { initialQuality, onQuality } from './lib/perf';

initialQuality();
const page = document.body.dataset.page;
const root = document.documentElement;

// ---------- 最初の画面の右：スマホのチャットが順に流れる（約3秒。待たせない・縛らない） ----------
function initChat() {
  const ph = document.querySelector<HTMLElement>('.ph');
  if (!ph) return;
  const chats = [...ph.querySelectorAll<HTMLElement>('.ph-chat')];
  const tabs = [...ph.querySelectorAll<HTMLButtonElement>('.ph-tab')];
  const again = document.getElementById('ph-again') as HTMLButtonElement;
  let timers: number[] = [];
  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  const play = (c: HTMLElement) => {
    clear();
    const items = [...c.querySelectorAll<HTMLElement>('.cm')];
    const log = c.querySelector<HTMLElement>('.ph-log')!;
    if (isMotionOff()) { items.forEach((x) => x.classList.add('is-in')); log.scrollTop = log.scrollHeight; return; }
    items.forEach((x) => x.classList.remove('is-in'));
    log.scrollTop = 0;
    let t = -300; // 最初の1通は、ほぼすぐ出す
    items.forEach((x) => {
      // 相手の言葉の前だけ、少し間をあける（入力中の気配）
      const wait = x.classList.contains('cm-them') ? 650 : x.classList.contains('cm-shot') ? 550 : 420;
      t += wait;
      timers.push(window.setTimeout(() => {
        x.classList.add('is-in');
        log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' });
      }, t));
    });
  };
  const show = (slug: string) => {
    chats.forEach((c) => { c.hidden = c.dataset.chat !== slug; });
    tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.to === slug)));
    play(chats.find((c) => c.dataset.chat === slug)!);
  };
  ph.classList.add('is-js');
  again.hidden = false;
  tabs.forEach((b) => b.addEventListener('click', () => show(b.dataset.to!)));
  again.addEventListener('click', () => play(chats.find((c) => !c.hidden)!));
  onMotion(() => play(chats.find((c) => !c.hidden)!));
  // 見えてから流す（スマホでは下にあるため）。見る前に流れ終わらないように
  const first = chats[0].dataset.chat!;
  if (!('IntersectionObserver' in window)) { show(first); return; }
  const io = new IntersectionObserver((en) => {
    if (!en.some((e) => e.isIntersecting)) return;
    io.disconnect();
    show(first);
  }, { threshold: 0.35 });
  io.observe(ph);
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
  initChat();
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
