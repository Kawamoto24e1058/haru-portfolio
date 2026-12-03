import { Band } from './band';
import { RANGE_DAYS, buildDots } from './dots';
import { isMotionOff, onMotion } from './motion';
import { frame, idle, perf } from './perf';

const AUTO_DELAY = 2500; // 再生前（0〜2.5秒）
const PLAY_MS = 8000;    // 再生中（約8秒）
const LAND_MS = 700;     // 着地の表示から、名前を出すまで
const R_MIN = 14;
const R_MAX = 36;

type Phase = 'idle' | 'playing' | 'landing' | 'landed';

/** 立ち上がりにだけ慣性を付け、終点ではそのまま止める（カチッ） */
const ACC = 0.08;
const ease = (u: number) => (u < ACC ? (u * u) / (2 * ACC) : u - ACC / 2) / (1 - ACC / 2);
const speed = (u: number) => (u < ACC ? u / ACC : 1);

export function initOpening() {
  const hero = document.querySelector<HTMLElement>('.album')!;
  const deck = document.getElementById('deck')!;
  const btn = document.getElementById('play-btn') as HTMLButtonElement;
  const btnTxt = btn.querySelector('.play-txt')!;
  const hint = document.getElementById('ctrl-hint')!;
  const counter = document.getElementById('counter')!;
  const counterBox = counter.parentElement!;
  const packL = document.getElementById('pack-l')!;
  const packR = document.getElementById('pack-r')!;
  const hubL = document.getElementById('hub-l')!;
  const hubR = document.getElementById('hub-r')!;
  const dots = buildDots();
  const band = new Band(document.getElementById('band-canvas') as HTMLCanvasElement, document.getElementById('tip')!, dots);
  const touch = matchMedia('(hover: none)').matches;

  let phase: Phase = 'idle';
  let raf = 0;
  let t0 = 0;
  let prev = 0;
  let angle = 0;
  let autoTimer = 0;
  let landTimer = 0;
  let lastCount = -1;

  const setPhase = (p: Phase) => {
    phase = p;
    hero.dataset.phase = p;
    perf.state = { idle: '再生前', playing: '再生中', landing: '着地', landed: '停止（描画なし）' }[p];
  };

  const setCounter = (n: number) => {
    if (n === lastCount) return;
    lastCount = n;
    counter.textContent = String(n).padStart(3, '0');
  };

  /** p: 0〜1。巻き取り側（左）が太り、送り出し側（右）が細る。テープの面積は一定 */
  const setReels = (p: number) => {
    const a = R_MIN * R_MIN;
    const b = R_MAX * R_MAX;
    const rl = Math.sqrt(a + p * (b - a));
    const rr = Math.sqrt(b - p * (b - a));
    packL.setAttribute('r', rl.toFixed(2));
    packR.setAttribute('r', rr.toFixed(2));
    return [rl, rr];
  };
  const rotate = (deg: number) => {
    hubL.setAttribute('transform', `rotate(${deg.toFixed(1)} 140 101)`);
    hubR.setAttribute('transform', `rotate(${(deg * 0.82).toFixed(1)} 220 101)`);
  };

  const setButton = (mode: 'play' | 'skip' | 'replay') => {
    btn.dataset.mode = mode;
    btnTxt.textContent = { play: '再生', skip: 'スキップ', replay: 'もう一度再生' }[mode];
  };

  const tick = (now: number) => {
    const w0 = performance.now();
    const u = Math.min(1, (now - t0) / PLAY_MS);
    const p = ease(u);
    const T = p * RANGE_DAYS;
    const [rl, rr] = setReels(p);
    const dt = prev ? Math.min(64, now - prev) : 16;
    prev = now;
    // テープの速さは一定なので、細いリールほど速く回る
    angle -= speed(u) * dt * 0.9 * (R_MAX / ((rl + rr) / 2));
    rotate(angle);
    band.setTime(T);
    band.draw();
    setCounter(band.countAt(T));
    frame(now, performance.now() - w0);
    if (u >= 1) return land(true);
    raf = requestAnimationFrame(tick);
  };

  const start = () => {
    clearTimeout(autoTimer);
    clearTimeout(landTimer);
    if (isMotionOff()) return;
    setPhase('playing');
    setButton('skip');
    hint.textContent = 'どこかを押すと、終点まで飛ばせます';
    band.setInteractive(false);
    t0 = performance.now();
    prev = 0;
    try { sessionStorage.setItem('played', '1'); } catch { /* noop */ }
    lastCount = -1;
    raf = requestAnimationFrame(tick);
  };

  /** 終点で止める。animate=false なら、着地の演出も省く */
  function land(animate: boolean) {
    cancelAnimationFrame(raf);
    clearTimeout(autoTimer);
    idle();
    band.setTime(RANGE_DAYS);
    setReels(1);
    band.setInteractive(true);
    band.draw();
    setCounter(dots.length);
    setButton('replay');
    hint.textContent = touch ? '帯の点を押すと、作品名が出ます' : '帯の点にカーソルを重ねると、作品名が出ます';
    if (animate && !isMotionOff()) {
      setPhase('landing');
      deck.classList.add('clunk');
      counterBox.classList.add('flash');
      setTimeout(() => deck.classList.remove('clunk'), 90);
      setTimeout(() => counterBox.classList.remove('flash'), 420);
      landTimer = window.setTimeout(() => setPhase('landed'), LAND_MS);
    } else {
      setPhase('landed');
    }
  }

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (phase === 'playing') land(false);
    else start();
  });
  // 再生中は、どこを押しても終点へスキップ
  hero.addEventListener('click', (e) => {
    if (phase !== 'playing') return;
    if ((e.target as Element).closest('a, summary')) return;
    land(false);
  });
  document.addEventListener('keydown', (e) => {
    if (phase === 'playing' && e.key === 'Escape') land(false);
  });
  // 再生前・再生中にスクロールしたら、終点へ（読みたい人を待たせない）
  addEventListener('scroll', () => {
    if ((phase === 'idle' || phase === 'playing') && scrollY > hero.offsetHeight * 0.5) land(false);
  }, { passive: true });

  const applyMotion = (off: boolean) => {
    btn.setAttribute('aria-disabled', String(off));
    if (off) {
      if (phase !== 'landed') land(false);
      hint.textContent = '演出をオフにしています（静止表示）';
    } else if (phase === 'landed') {
      hint.textContent = '「もう一度再生」で、約11か月の制作を8秒で再生します';
    }
  };
  btn.addEventListener('click', (e) => { if (btn.getAttribute('aria-disabled') === 'true') e.stopImmediatePropagation(); }, { capture: true });
  onMotion(applyMotion);

  // 大きさの変化に追従（止まっているときは描画しない）
  let rzRaf = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(rzRaf);
    rzRaf = requestAnimationFrame(() => band.resize());
  }).observe(document.getElementById('band-canvas')!);
  band.resize();

  // 初期状態
  setReels(0);
  if (isMotionOff()) {
    applyMotion(true);
  } else if (sessionStorage.getItem('played')) {
    land(false);
    hint.textContent = '「もう一度再生」で、約11か月の制作を8秒で再生します';
  } else {
    setPhase('idle');
    setButton('play');
    band.setTime(-1);
    band.setInteractive(false);
    band.draw();
    autoTimer = window.setTimeout(start, AUTO_DELAY);
  }

  return {
    band,
    /** 着地後、スクロールでリールを回す */
    spin(deg: number) { if (phase === 'landed') rotate(deg); },
    get phase() { return phase; },
  };
}
