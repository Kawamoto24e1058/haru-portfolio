import './styles/main.css';
import { initOpening } from './lib/opening';
import { isMotionOff, onMotion, setMotionOff } from './lib/motion';
import { QUALITY_LABEL, currentFps, initialQuality, onQuality, perf } from './lib/perf';

initialQuality();
const page = document.body.dataset.page;

// ---------- テープ：カセットの開幕演出 ----------
if (page === 'tape') {
  const opening = initOpening();
  onQuality(() => opening.band.resize());
}

// ---------- 作り方：録音デッキのキー（タブ） ----------
if (page === 'making') {
  const keys = [...document.querySelectorAll<HTMLButtonElement>('.key')];
  const panels = [...document.querySelectorAll<HTMLElement>('.lcd-panel')];
  const select = (i: number, focus = false) => {
    keys.forEach((k, j) => {
      k.setAttribute('aria-selected', String(i === j));
      k.tabIndex = i === j ? 0 : -1;
      panels[j].toggleAttribute('data-off', i !== j);
    });
    if (focus) keys[i].focus();
  };
  keys.forEach((k, i) => {
    k.addEventListener('click', () => select(i));
    k.addEventListener('keydown', (e) => {
      const n = keys.length;
      const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
      if (to !== undefined) { e.preventDefault(); select(to, true); }
    });
  });
}

// ---------- 演出をオフにする ----------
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

// ---------- 裏側ビュー ----------
const insideBtn = document.getElementById('inside-btn')!;
const inside = document.getElementById('inside')!;
const $ = (id: string) => document.getElementById(id)!;
const SCENE: Record<string, string> = { tape: 'カセット', works: '配信アプリ', artist: '配信アプリ', making: '録音デッキ', letter: 'カセットのケース' };
let insideTimer = 0;
function updateInside() {
  const fps = currentFps();
  const hasBand = !!document.getElementById('band-canvas');
  $('i-scene').textContent = SCENE[page ?? ''] ?? '—';
  $('i-renderer').textContent = hasBand ? 'Canvas 2D ＋ SVG' : 'HTML / CSS / SVG';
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
