import './styles/main.css';
import { initOpening } from './lib/opening';
import { isMotionOff, onMotion, setMotionOff } from './lib/motion';
import { QUALITY_LABEL, currentFps, initialQuality, onQuality, perf } from './lib/perf';

initialQuality();
const opening = initOpening();
onQuality(() => opening.band.resize());

// ---------- 演出をオフにする ----------
const motionBtn = document.getElementById('motion-btn')!;
const syncMotionBtn = (off: boolean) => motionBtn.setAttribute('aria-pressed', String(off));
syncMotionBtn(isMotionOff());
onMotion(syncMotionBtn);
motionBtn.addEventListener('click', () => setMotionOff(!isMotionOff()));

// ---------- スクロール：リールの回転と大きさ、現在位置 ----------
const sections = ['top', 'side-a', 'side-b', 'contact'].map((id) => document.getElementById(id)!);
const navLinks = [...document.querySelectorAll<HTMLAnchorElement>('.nav a')];
const sideCard = document.querySelector<HTMLElement>('.side-card-in')!;
const miniL = document.querySelector('.mini-l .mini-pack')!;
const miniR = document.querySelector('.mini-r .mini-pack')!;
const miniHubs = [...document.querySelectorAll('.mini-hub')];
let ticking = false;
let lastIdx = -1;

function onScroll() {
  ticking = false;
  const max = document.documentElement.scrollHeight - innerHeight;
  const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
  // 進み具合：左が巻き取り、右が送り出し（面積一定）
  const a = 5 * 5, b = 9.5 * 9.5;
  miniL.setAttribute('r', Math.sqrt(a + p * (b - a)).toFixed(2));
  miniR.setAttribute('r', Math.sqrt(b - p * (b - a)).toFixed(2));
  if (!isMotionOff()) {
    const deg = -scrollY * 0.6;
    miniHubs.forEach((h, i) => h.setAttribute('transform', `rotate(${deg.toFixed(1)} ${i ? 39 : 17} 12)`));
    opening.spin(deg * 0.5);
  }
  // 現在の場面
  let idx = 0;
  sections.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * 0.45) idx = i; });
  if (p > 0.995) idx = sections.length - 1;
  if (idx !== lastIdx) {
    lastIdx = idx;
    sideCard.style.transform = `translateY(${-20 * idx}px)`;
    navLinks.forEach((a) => {
      if (a.dataset.sec === sections[idx].id) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  }
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
addEventListener('resize', () => requestAnimationFrame(onScroll));
onScroll();

// ---------- 作品カード：画面に入ったら、テープを読み込むように表示 ----------
const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
}, { rootMargin: '0px 0px -12% 0px' });
document.querySelectorAll('.track').forEach((t) => io.observe(t));

// ---------- 実物の埋め込み：押したときだけ読み込む ----------
document.querySelectorAll<HTMLElement>('.pv[data-embed]').forEach((pv) => {
  const btn = pv.querySelector<HTMLButtonElement>('.pv-load')!;
  const screen = pv.querySelector<HTMLElement>('.pv-screen')!;
  const original = btn.innerHTML;
  btn.addEventListener('click', () => {
    const existing = screen.querySelector('iframe');
    if (existing) {
      existing.remove();
      btn.innerHTML = original;
      return;
    }
    const f = document.createElement('iframe');
    f.src = pv.dataset.embed!;
    f.title = `${pv.dataset.title}（実物）`;
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-pointer-lock');
    f.setAttribute('referrerpolicy', 'no-referrer');
    f.loading = 'lazy';
    screen.append(f);
    btn.textContent = '実物を閉じる';
  });
});

// ---------- 連絡する（メール未設定のあいだは押せない） ----------
document.querySelectorAll<HTMLElement>('[aria-disabled="true"]').forEach((el) => {
  if (el.tagName === 'A') el.addEventListener('click', (e) => e.preventDefault());
});

// ---------- 裏側ビュー ----------
const insideBtn = document.getElementById('inside-btn')!;
const inside = document.getElementById('inside')!;
const $ = (id: string) => document.getElementById(id)!;
let insideTimer = 0;
function updateInside() {
  const fps = currentFps();
  $('i-fps').textContent = fps ? String(fps) : '0（止まっているので描画なし）';
  $('i-ft').textContent = fps ? `${perf.work.toFixed(2)} ms` : '—';
  $('i-q').textContent = QUALITY_LABEL[perf.quality];
  $('i-dpr').textContent = `×${perf.dpr}`;
  $('i-state').textContent = perf.state;
  $('i-motion').textContent = isMotionOff() ? 'オフ' : 'オン';
}
insideBtn.addEventListener('click', () => {
  const open = inside.hidden;
  inside.hidden = !open;
  insideBtn.setAttribute('aria-pressed', String(open));
  clearInterval(insideTimer);
  if (open) { updateInside(); insideTimer = window.setInterval(updateInside, 500); }
});
