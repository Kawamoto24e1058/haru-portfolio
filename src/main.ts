import './styles/main.css';
import { isMotionOff, onMotion, setMotionOff } from './lib/motion';
import { initialQuality } from './lib/perf';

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
function initReveal() {
  const els = document.querySelectorAll<HTMLElement>('.reveal');
  if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
  const io = new IntersectionObserver((list) => {
    for (const en of list) if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  els.forEach((e) => io.observe(e));
}

// ---------- 章ごとの動き：見えたら1度だけ（カードが起き上がる・棒が伸びる・左右に分かれる） ----------
function initFx() {
  const els = document.querySelectorAll<HTMLElement>('.card, .bar, .split-col, .skill, .hl-card, .tally');
  if (!('IntersectionObserver' in window)) return;
  root.classList.add('fx');
  const io = new IntersectionObserver((list) => {
    for (const en of list) if (en.isIntersecting) { en.target.classList.add('on'); io.unobserve(en.target); }
  }, { rootMargin: '0px 0px -12% 0px' });
  els.forEach((e, k) => {
    // 同じ列の中で、少しずつ遅らせる
    const sib = e.parentElement ? [...e.parentElement.children].indexOf(e) : k;
    e.style.setProperty('--d', `${Math.min(sib, 11) * 70}ms`);
    if (e.classList.contains('bar')) e.style.setProperty('--h', `${e.dataset.h}%`);
    io.observe(e);
  });
}

// ---------- 代表作：縦にスクロールすると、横に流れる展示（広い画面・演出オンのときだけ） ----------
function initShowcase() {
  const hs = document.querySelector<HTMLElement>('.hs');
  const track = hs?.querySelector<HTMLElement>('.cards');
  if (!hs || !track) return;
  const cards = [...track.querySelectorAll<HTMLElement>('.card')];
  const count = hs.querySelector<HTMLElement>('.hs-count b');
  const bar = hs.querySelector<HTMLElement>('.hs-bar i');
  const wide = matchMedia('(min-width: 900px) and (min-height: 600px)');
  let on = false;
  let dist = 0;
  let raf = 0;
  const layout = () => {
    const want = wide.matches && !isMotionOff();
    if (want !== on) {
      on = want;
      root.classList.toggle('hs-on', on);
      if (!on) {
        hs.style.removeProperty('height');
        track.style.removeProperty('transform');
        cards.forEach((c) => c.style.removeProperty('--z'));
      }
    }
    if (!on) return;
    dist = Math.max(0, track.scrollWidth - innerWidth);
    hs.style.setProperty('height', `${innerHeight + dist}px`);
    update();
  };
  const update = () => {
    raf = 0;
    if (!on) return;
    const top = hs.getBoundingClientRect().top;
    const p = Math.min(1, Math.max(0, -top / Math.max(1, dist)));
    track.style.setProperty('transform', `translate3d(${(-p * dist).toFixed(1)}px, 0, 0)`);
    // 真ん中に近いカードほど大きく、はっきり見せる（奥行き）
    const mid = innerWidth / 2;
    let best = 0;
    let bestD = Infinity;
    cards.forEach((c, k) => {
      const r = c.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - mid) / innerWidth;
      if (d < bestD) { bestD = d; best = k; }
      c.style.setProperty('--z', Math.min(1, d * 1.6).toFixed(3));
    });
    if (count) count.textContent = String(best + 1).padStart(2, '0');
    bar?.style.setProperty('transform', `scaleX(${p.toFixed(3)})`);
  };
  const kick = () => { if (on && !raf) raf = requestAnimationFrame(update); };
  addEventListener('scroll', kick, { passive: true });
  addEventListener('resize', layout);
  wide.addEventListener('change', layout);
  onMotion(layout);
  // 書体の読み込みなどで幅が変わったら、流れる距離を測り直す
  if ('ResizeObserver' in window) new ResizeObserver(() => { if (on) layout(); }).observe(track);
  // キーボードで横にあるカードへ移ったときは、その位置まで縦にスクロールする
  track.addEventListener('focusin', (e) => {
    if (!on) return;
    const c = (e.target as HTMLElement).closest<HTMLElement>('.card');
    if (!c) return;
    const k = cards.indexOf(c);
    const y = hs.getBoundingClientRect().top + scrollY + (dist * k) / Math.max(1, cards.length - 1);
    scrollTo({ top: y, behavior: 'auto' });
  });
  layout();
}

// ---------- できること：1つの束から、4枚が順に配られる（広い画面・演出オンのときだけ） ----------
function initSteps() {
  const pipe = document.querySelector<HTMLElement>('.pipe');
  if (!pipe) return;
  const cards = [...pipe.querySelectorAll<HTMLElement>('.skill')];
  const links = [...pipe.querySelectorAll<HTMLAnchorElement>('.stage-tabs a')];
  let raf = 0;
  let cur = -1;
  const set = (k: number) => {
    if (k === cur) return;
    cur = k;
    pipe.dataset.s = String(k);
    links.forEach((a, n) => {
      if (n === k) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
      a.parentElement!.classList.toggle('is-done', n < k);
    });
    cards.forEach((c, n) => c.classList.toggle('is-cur', n === k));
  };
  const update = () => {
    raf = 0;
    // 画面の 6 割の高さを越えたカードを「今読んでいるカード」にする
    const mark = innerHeight * 0.6;
    let k = 0;
    cards.forEach((c, n) => { if (c.getBoundingClientRect().top < mark) k = n; });
    set(k);
  };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
  addEventListener('resize', update);
  update();
}

// ---------- 人となり：質問を選ぶと、入力欄に打たれ、答えが1文字ずつ返ってくる ----------
function initQA() {
  const sec = document.getElementById('me');
  const box = sec?.querySelector<HTMLElement>('.qa-box');
  if (!sec || !box) return;
  const items = [...sec.querySelectorAll<HTMLElement>('.qa')].map((li) => {
    const q = li.querySelector('.qa-q')!.lastChild!.textContent || '';
    const ps = [...li.querySelectorAll<HTMLElement>('.qa-a p')];
    return { q, lead: ps[0].innerHTML, leadText: ps[0].textContent || '', more: ps.slice(1).map((p) => p.innerHTML), moreText: ps.slice(1).map((p) => p.textContent).join(' ') };
  });
  box.hidden = false;
  sec.classList.add('qa-on');
  const input = box.querySelector<HTMLElement>('.qa-input')!;
  const typed = box.querySelector<HTMLElement>('.qa-typed')!;
  const send = box.querySelector<HTMLElement>('.qa-send')!;
  const dots = box.querySelector<HTMLElement>('.qa-dots')!;
  const ans = box.querySelector<HTMLElement>('.qa-ans')!;
  const more = box.querySelector<HTMLElement>('.qa-more')!;
  const live = box.querySelector<HTMLElement>('.qa-live')!;
  const count = box.querySelector<HTMLElement>('.qa-count')!;
  const chips = [...box.querySelectorAll<HTMLButtonElement>('.qa-chip')];
  const asked = new Set<number>();
  let run = 0;
  const wait = (ms: number, id: number) => new Promise<boolean>((r) => setTimeout(() => r(id === run), ms));
  const typeInto = async (el: HTMLElement, text: string, ms: number, id: number) => {
    const chars = [...text];
    for (let i = 1; i <= chars.length; i++) {
      if (id !== run) return false;
      el.textContent = chars.slice(0, i).join('');
      // 句読点のあとは少し間を置く
      const c = chars[i - 1];
      if (!(await wait(/[、。？」]/.test(c) ? ms * 5 : ms, id))) return false;
    }
    return true;
  };
  const ask = async (i: number) => {
    const id = ++run;
    const it = items[i];
    asked.add(i);
    chips.forEach((c, n) => {
      c.setAttribute('aria-pressed', String(n === i));
      c.classList.toggle('is-asked', asked.has(n));
      c.classList.remove('is-next');
    });
    count.textContent = `${asked.size} / ${items.length}`;
    live.textContent = `${it.q} ${it.leadText} ${it.moreText}`;
    ans.classList.remove('is-done', 'is-typing');
    ans.textContent = '';
    more.classList.remove('is-on');
    more.innerHTML = '';
    dots.classList.remove('is-on');
    const fast = isMotionOff() || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (fast) {
      typed.textContent = it.q;
      ans.innerHTML = it.lead;
      ans.classList.add('is-done');
      more.innerHTML = it.more.map((m) => `<p>${m}</p>`).join('');
      more.classList.add('is-on');
    } else {
      typed.textContent = '';
      input.classList.add('is-typing');
      if (!(await typeInto(typed, it.q, 45, id))) return;
      if (!(await wait(250, id))) return;
      send.classList.add('is-hit');
      if (!(await wait(160, id))) return;
      send.classList.remove('is-hit');
      input.classList.remove('is-typing');
      dots.classList.add('is-on');
      if (!(await wait(750, id))) return;
      dots.classList.remove('is-on');
      ans.classList.add('is-typing');
      if (!(await typeInto(ans, it.leadText, 34, id))) return;
      ans.classList.remove('is-typing');
      ans.innerHTML = it.lead;
      requestAnimationFrame(() => ans.classList.add('is-done'));
      more.innerHTML = it.more.map((m) => `<p>${m}</p>`).join('');
      if (!(await wait(150, id))) return;
      more.classList.add('is-on');
    }
    const next = items.findIndex((_, n) => !asked.has(n));
    if (next >= 0) chips[next].classList.add('is-next');
  };
  chips.forEach((c) => c.addEventListener('click', () => ask(Number(c.dataset.i))));
  // 画面に入ったら、最初の質問を自動で聞く
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((list) => {
      if (list.some((e) => e.isIntersecting)) { io.disconnect(); if (!asked.size) ask(0); }
    }, { rootMargin: '0px 0px -25% 0px' });
    io.observe(box);
  } else ask(0);
}

// ---------- 最初に開いたときの登場演出が終わったら、印を外す ----------
function initIntro() {
  if (!root.classList.contains('intro')) return;
  setTimeout(() => root.classList.remove('intro'), 2200);
}

// ---------- 数字が数え上がる（約10人・3日間・58本） ----------
function initCount() {
  const els = document.querySelectorAll<HTMLElement>('.count');
  if (isMotionOff() || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((list) => {
    for (const en of list) {
      if (!en.isIntersecting) continue;
      io.unobserve(en.target);
      const el = en.target as HTMLElement;
      const full = el.textContent ?? '';
      const m = full.match(/\d+/);
      if (!m) continue;
      const to = Number(m[0]);
      const t0 = performance.now();
      const step = (now: number) => {
        const q = Math.min(1, (now - t0) / 900);
        const v = Math.round(to * (1 - (1 - q) ** 3));
        el.textContent = full.replace(m[0], String(v));
        if (q < 1 && !isMotionOff()) requestAnimationFrame(step);
        else el.textContent = full;
      };
      requestAnimationFrame(step);
    }
  }, { rootMargin: '0px 0px -10% 0px' });
  els.forEach((e) => { e.setAttribute('aria-label', e.textContent ?? ''); io.observe(e); });
}

// ---------- 作品ページ：「くわしく読む」の中へのリンクを押したら、開いてから進む ----------
function initDetail() {
  const d = document.getElementById('detail') as HTMLDetailsElement | null;
  if (!d) return;
  const open = (hash: string) => {
    const el = hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
    if (!el || !d.contains(el)) return;
    d.open = true;
    requestAnimationFrame(() => el.scrollIntoView({ behavior: isMotionOff() ? 'auto' : 'smooth', block: 'start' }));
  };
  document.querySelectorAll<HTMLAnchorElement>('a[href^="#cs-"]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    history.replaceState(null, '', a.hash);
    open(a.hash);
  }));
  if (location.hash) open(location.hash);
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
initPins();
initReveal();
initShowcase();
initSteps();
initQA();
initIntro();
initFx();
initCount();
initDetail();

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
