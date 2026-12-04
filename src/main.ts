import './styles/main.css';
import { initOpening } from './lib/opening';
import { isMotionOff, onMotion, setMotionOff } from './lib/motion';
import { QUALITY_LABEL, currentFps, initialQuality, onQuality, perf } from './lib/perf';

initialQuality();
const page = document.body.dataset.page;

// ---------- デッキ：最初は「58本の記録」が入っていて、自動で再生 ----------
if (page === 'deck') {
  const opening = initOpening();
  onQuality(() => opening.band.resize());
  initInsert();
}

/**
 * 棚のテープを押すと、デッキの扉からいま入っているテープが出て、選んだテープが入る。
 * カチッと止まり、リールが少し回ってから、そのテープの中身（配信アプリ）へ切り替わる。
 * 演出オフのときは、すぐに切り替える。リンクなので、JavaScript がなくても移動できる。
 */
function initInsert() {
  const slot = document.getElementById('slot-tape')!;
  const deckEl = document.getElementById('deck')!;
  const set = (id: string, v: string) => { document.getElementById(id)!.textContent = v; };
  let busy = false;
  document.querySelectorAll<HTMLAnchorElement>('a.spine').forEach((a) => {
    a.addEventListener('click', async (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      if (isMotionOff() || !slot.animate) return; // そのまま移動
      e.preventDefault();
      if (busy) return;
      busy = true;
      a.classList.add('is-pulling');
      slot.classList.add('swapping');
      await slot.animate([{ transform: 'none' }, { transform: 'translateY(-115%)' }], { duration: 200, easing: 'cubic-bezier(.5,0,1,1)', fill: 'forwards' }).finished;
      set('lbl-1', a.dataset.l1 ?? '');
      set('lbl-2', a.dataset.l2 ?? '');
      set('lbl-side', a.dataset.side ?? '');
      await slot.animate([{ transform: 'translateY(-115%)' }, { transform: 'translateY(3px)', offset: 0.8 }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.9,.1,1)', fill: 'forwards' }).finished;
      deckEl.classList.add('clunk');
      setTimeout(() => deckEl.classList.remove('clunk'), 90);
      // リールを少し回す
      const hubs = [document.getElementById('hub-l')!, document.getElementById('hub-r')!];
      const t0 = performance.now();
      await new Promise<void>((done) => {
        const tick = (now: number) => {
          const k = Math.min(1, (now - t0) / 260);
          hubs[0].setAttribute('transform', `rotate(${-240 * k} 140 122)`);
          hubs[1].setAttribute('transform', `rotate(${-190 * k} 220 122)`);
          if (k < 1) requestAnimationFrame(tick); else done();
        };
        requestAnimationFrame(tick);
      });
      location.href = a.href;
    });
  });
  // ブラウザの「戻る」で、途中の状態のまま表示されないようにする
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    busy = false;
    slot.classList.remove('swapping');
    slot.getAnimations().forEach((x) => x.cancel());
    document.querySelectorAll('.is-pulling').forEach((x) => x.classList.remove('is-pulling'));
  });
}

// ---------- アプリ画面：下の棚で、いま再生中のテープを見える位置に ----------
document.querySelector('.minishelf [aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });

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
const SCENE = (p: string) => (p === 'deck' ? 'カセットデッキとテープの棚' : `配信アプリ（テープ「${p}」を再生中）`);
let insideTimer = 0;
function updateInside() {
  const fps = currentFps();
  const hasBand = !!document.getElementById('band-canvas');
  $('i-scene').textContent = SCENE(page ?? '');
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
