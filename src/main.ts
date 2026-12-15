import './styles/main.css';
import { Band } from './lib/band';
import { RANGE_DAYS, buildDots, dotDate, dotLabel } from './lib/dots';
import { FOV, type Item, Island } from './lib/island';
import { islandImage } from './lib/island-gen';
import { playGlobe } from './lib/globe';
import { skyAt } from './lib/sky';
import { type Shot, type Story, type Track, process, stories, tracks } from './content/data';
import { isMotionOff, onMotion, setMotionOff } from './lib/motion';
import { initialQuality, onQuality } from './lib/perf';

initialQuality();
const page = document.body.dataset.page;
const root = document.documentElement;

// ---------- 最初の画面：作品の島 ----------
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', txt = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) {
    // "TODO:" は［要入力］の目印付きで出す（ページの他の所と同じ）
    if (txt.startsWith('TODO:')) { const m = document.createElement('mark'); m.className = 'todo'; m.textContent = `［要入力］${txt.slice(5)}`; e.append(m); }
    else e.textContent = txt;
  }
  return e;
};
const extLink = (href: string, label: string) => {
  const a = h('a', 'il-ext', label);
  a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
  a.append(h('span', 'vh', '（新しいタブで開きます）'));
  return a;
};

/** 文章のページにある節を、地図の中身として写す（同じ内容を2か所に書かないため） */
function sectionCard(id: string) {
  const box = h('div', 'il-c il-c--sec');
  const src = document.getElementById(id);
  if (!src) return box;
  const c = src.cloneNode(true) as HTMLElement;
  for (const e of [c, ...c.querySelectorAll<HTMLElement>('[id]')]) e.removeAttribute('id');
  for (const e of [c, ...c.querySelectorAll<HTMLElement>('[aria-labelledby]')]) e.removeAttribute('aria-labelledby');
  c.querySelectorAll('.reveal').forEach((e) => e.classList.add('in'));
  box.append(c);
  return box;
}

const STEP_NAMES: Record<string, [string, string]> = { plan: ['01', 'きっかけと判断'], ux: ['02', '画面と体験'], tech: ['03', '仕組み'], ops: ['04', '結果'] };
const img = (s: Shot, eager = false) => {
  const e = h('img'); e.src = s.src; e.alt = s.alt; e.width = s.w; e.height = s.h; e.decoding = 'async';
  if (!eager) e.loading = 'lazy';
  return e;
};
/** 主なリンク（ボタン）と、その他のリンク（枠だけのボタン） */
function linkRow(links: Track['links']) {
  const row = h('p', 'il-x-cta');
  const main = links.find((l) => !l.label.startsWith('GitHub') && l.href !== 'PREPARING');
  for (const l of links) {
    if (l.href === 'PREPARING') { row.append(h('span', 'muted', `${l.label}は準備中`)); continue; }
    const a = extLink(l.href, l.label);
    a.className = l === main ? 'btn' : 'btn btn-ghost';
    row.append(a);
    if (l === main && l.note) row.append(h('span', 'muted il-x-note', l.note));
  }
  return row;
}
/** 次の建物へ（外に出ずに、中身だけ入れ替わる） */
function nextBtn(key: string, k: string, title: string) {
  const b = h('button', 'il-x-next');
  b.type = 'button'; b.dataset.enter = key;
  b.append(h('span', 'muted', k), h('b', '', `${title} →`));
  return b;
}

/** 代表作の建物の中：ケーススタディの中身を、この場で読めるようにする */
function featuredCard(st: Story, t: Track, next: Story) {
  const box = h('div', 'il-c il-x');
  // 見出し：きっかけ → 何を作ったか → 事実
  const head = h('header', 'il-x-head');
  head.append(h('p', 'il-x-no', `CASE ${st.no}・代表作`), h('h2', 'il-x-t', t.title), h('p', 'il-x-lead', t.lead));
  const q = h('div', 'il-x-q');
  q.append(h('p', 'il-x-qk', st.triggerLabel), h('p', 'il-x-qt', st.trigger), h('p', 'il-x-qc', st.context));
  const dl = h('dl', 'case-meta il-x-meta');
  const fact = (k: string, v: string, note?: string) => { const d = h('div'); const dd = h('dd', '', v); if (note) dd.append(h('small', '', note)); d.append(h('dt', '', k), dd); dl.append(d); };
  if (t.made) fact('形になるまで', t.made, t.madeNote);
  fact('使われ方', t.badges.join('・'));
  fact('担当', st.role);
  head.append(q, dl, linkRow(t.links));
  box.append(head);
  // 画面と、番号付きの設計メモ
  const s = t.shots?.[st.pinShot];
  if (s) {
    const fig = h('figure', `pinned il-x-shot${s.tall ? ' is-tall' : ''}`);
    const wrap = h('div', 'pinned-img');
    wrap.append(img(s, true));
    st.pins.forEach((p, k) => { const e = h('span', 'pin', String(k + 1)); e.setAttribute('aria-hidden', 'true'); e.style.setProperty('left', `${p.x}%`); e.style.setProperty('top', `${p.y}%`); wrap.append(e); });
    const cap = h('figcaption');
    const ol = h('ol', 'pin-list');
    for (const p of st.pins) ol.append(h('li', '', p.text));
    cap.append(h('p', 'pinned-h', '画面の設計メモ'), ol);
    fig.append(wrap, cap);
    box.append(fig);
  }
  // 観点ごとに拾い読みできるように、目次を置く（押すとその段へ）
  const steps = h('div', 'il-x-steps');
  const toc = h('nav', 'il-x-toc');
  toc.setAttribute('aria-label', 'この作品の目次');
  toc.append(h('span', 'muted', '観点で読む'));
  for (const sec of t.sections ?? []) {
    const [no, name] = STEP_NAMES[sec.key];
    const el = h('section', 'il-x-step');
    const hd = h('h3', 'il-x-sh', name);
    hd.append(h('span', 'role', sec.role));
    const body = h('div');
    body.append(hd, ...sec.body.map((p) => h('p', '', p)));
    el.append(h('p', 'il-x-sn', no), body);
    steps.append(el);
    const b = h('button', 'il-x-jump', sec.role);
    b.type = 'button';
    b.addEventListener('click', () => { el.scrollIntoView({ behavior: isMotionOff() ? 'auto' : 'smooth', block: 'start' }); hd.setAttribute('tabindex', '-1'); hd.focus({ preventScroll: true }); });
    toc.append(b);
  }
  box.append(toc, steps);
  for (const x of t.shots ?? []) if (x !== s) { const f = h('figure', `il-x-extra${x.tall ? ' is-tall' : ''}`); f.append(img(x)); box.append(f); }
  if (t.tech.length) {
    const tech = h('section', 'il-x-step');
    const ul = h('ul', 'chips');
    for (const x of t.tech) ul.append(h('li', '', x));
    const body = h('div');
    body.append(h('h3', 'il-x-sh', '使った技術'), ul);
    tech.append(h('p', 'il-x-sn', '05'), body);
    box.append(tech);
  }
  const foot = h('div', 'il-x-foot');
  // 共有用のURL（文章だけの軽いページ）をコピーする。地図の中からは移動しない
  const page = h('button', 'il-x-page', '共有用URLをコピー');
  page.type = 'button';
  const live = h('span', 'vh');
  live.setAttribute('aria-live', 'polite');
  page.addEventListener('click', async () => {
    const url = new URL(`/work/${st.slug}/`, location.origin).href;
    let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; } catch { /* 使えない環境では、URLを見せる */ }
    page.textContent = ok ? 'コピーしました' : url;
    live.textContent = ok ? '共有用URLをコピーしました' : '';
    setTimeout(() => { page.textContent = '共有用URLをコピー'; }, 2400);
  });
  const nt = tracks.find((x) => x.slug === next.slug)!;
  foot.append(nextBtn(next.slug, `次の代表作 CASE ${next.no}`, nt.title), page, live);
  box.append(foot);
  return box;
}

/** ほかの作品の建物の中 */
function workCard(t: Track, next: Track) {
  const box = h('div', 'il-c il-x il-x--w');
  const head = h('header', 'il-x-head');
  head.append(h('p', 'il-x-no', t.plain ? '依頼案件' : 'ほかの作品'), h('h2', 'il-x-t', t.title), h('p', 'il-x-lead', t.lead));
  if (t.badges.length) { const ul = h('ul', 'il-c-badges'); for (const b of t.badges) ul.append(h('li', '', b)); head.append(ul); }
  if (t.note) head.append(h('p', 'il-x-qc', t.note));
  if (t.tech.length) { const ul = h('ul', 'chips il-x-chips'); for (const x of t.tech) ul.append(h('li', '', x)); head.append(ul); }
  if (t.links.length) head.append(linkRow(t.links));
  box.append(head);
  const foot = h('div', 'il-x-foot');
  if (next !== t) foot.append(nextBtn(next.slug ?? next.id, 'ほかの作品', next.title));
  box.append(foot);
  return box;
}

function islandItems(): Item[] {
  const items: Item[] = [];
  const styles = ['tower', 'hall', 'stepped'] as const;
  stories.forEach((st, i) => {
    const t = tracks.find((x) => x.slug === st.slug)!;
    items.push({
      key: st.slug, tier: 'featured', style: styles[i % 3], title: t.title, sub: t.badges.slice(0, 2).join('・'),
      card: () => featuredCard(st, t, stories[(i + 1) % stories.length]),
    });
  });
  // 自己紹介などのページも、作品と同じように地図の中の「場所」にする
  const secs: [string, Item['style'], string, string, boolean?][] = [
    ['can', 'workshop', 'できること', '企画・設計・実装・運用'],
    ['how', 'school', '進め方', process.steps.map((x) => x.title).join(' → ')],
    ['me', 'home', '人となり', '自己紹介'],
    ['contact', 'lighthouse', '連絡先', 'お話ししましょう', true],
  ];
  for (const [id, style, title, sub, coast] of secs) items.push({ key: id, tier: 'section', style, title, sub, coast, wide: true, card: () => sectionCard(id) });
  // 作品として載せたものは、小さな制作物の側に重ねて出さない
  const shown = new Set<string>();
  for (const t of tracks) for (const l of t.links) { const m = l.href.match(/github\.com\/Kawamoto24e1058\/([^/]+)/); if (m) shown.add(m[1]); }
  const works = tracks.filter((x) => !x.sections);
  works.forEach((t, wi) => {
    items.push({
      key: t.slug ?? t.id, tier: 'work', style: 'house', title: t.title,
      card: () => workCard(t, works[(wi + 1) % works.length]),
    });
  });
  for (const d of buildDots()) {
    if (d.name && shown.has(d.name)) continue;
    const label = dotLabel(d);
    items.push({
      key: d.name ?? `${d.kind}-${d.date}`, tier: 'repo', style: 'house', title: label, sub: d.date.replaceAll('-', '.'), muted: d.kind !== 'public',
      card: () => {
        const box = h('div', 'il-c il-c--r');
        box.append(h('p', 'il-c-k', d.kind === 'public' ? '公開リポジトリ' : '名前は出していない制作物'), h('h2', 'il-c-t', label), h('p', 'il-c-n', `作った日：${dotDate(d)}`));
        if (d.url) { const p = h('p', 'il-c-l'); p.append(extLink(d.url, 'GitHub で見る')); box.append(p); }
        return box;
      },
    });
  }
  return items;
}

function initIsland() {
  const sec = document.querySelector<HTMLElement>('.il');
  const stage = sec?.querySelector<HTMLElement>('.il-stage');
  const read = document.getElementById('read');
  if (!sec || !stage || !read) return;
  const items = islandItems();
  const seedEl = document.getElementById('il-seed');
  let island: Island;
  try {
    island = new Island({
      stage,
      canvas: stage.querySelector('canvas')!,
      labels: stage.querySelector('.il-labels')!,
      room: stage.querySelector('.il-room')!,
      inset: () => {
        const info = sec.querySelector('.il-info');
        if (!info) return [0, 0];
        const r = info.getBoundingClientRect(), st = stage.getBoundingClientRect();
        // 横に余裕があれば左の枠を、なければ（スマホ）上の枠をよける
        return r.width < st.width * 0.6 ? [Math.max(0, r.right - st.left), 0] : [0, Math.max(0, r.bottom - st.top)];
      },
      onSeed: (n) => { if (seedEl) seedEl.textContent = `島 No.${n}`; },
      // 建物に入ったら履歴を1つ積む（ブラウザの「戻る」で外に出られるように）
      onEnter: (key) => {
        const url = `${location.search}#${key}`;
        if (history.state?.room) history.replaceState({ room: key }, '', url);
        else history.pushState({ room: key }, '', url);
      },
      onExit: (byHistory) => { if (!byHistory && history.state?.room) history.back(); },
    }, items);
  } catch {
    sec.classList.add('is-fallback');
    return;
  }
  // ここから先は、サイト全体が地図になる（ページはスクロールしない）
  root.classList.add('has-map');
  sec.classList.add('is-js');
  const foot = document.querySelector('.foot');
  if (foot) read.append(foot);
  // 地図の上でのピンチ・Ctrl+ホイールが、ページ（サイト）の拡大にならないようにする。
  // 「文章で読む」を開いている間は、文字を大きくできるよう元に戻す
  const vp = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  const vpBase = vp?.content ?? '';
  const lockZoom = (on: boolean) => { if (vp) vp.content = on ? `${vpBase}, maximum-scale=1, user-scalable=no` : vpBase; };
  lockZoom(true);
  const reading = () => read.classList.contains('is-open');
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => { if (!reading()) e.preventDefault(); });
  document.addEventListener('wheel', (e) => { if (e.ctrlKey && !reading()) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && !reading()) e.preventDefault(); }, { passive: false });

  addEventListener('popstate', () => { if (island.isInside) island.exit(true); });

  // 空：見ている人の時刻に合わせる（?time=21:30 で時刻を指定して確かめられる）
  const skyEl = document.getElementById('il-sky');
  const tq = /^(\d{1,2}):(\d{2})$/.exec(new URLSearchParams(location.search).get('time') ?? '');
  const nowFor = () => {
    const d = new Date();
    if (tq) d.setHours(Number(tq[1]) % 24, Number(tq[2]) % 60, 0, 0);
    return d;
  };
  const applySky = () => {
    const s = skyAt(nowFor());
    island.setSky(s);
    if (skyEl) skyEl.textContent = s.label;
    sec.dataset.night = s.night > 0.5 ? '1' : '0';
    return s;
  };
  const sky0 = applySky();
  if (!tq) setInterval(applySky, 30000);

  const q = Number(new URLSearchParams(location.search).get('seed'));
  const fresh = () => 1 + Math.floor(Math.random() * 99999);
  // 始まり：宇宙の地球儀から、この島へ降りてくる（読み込むたびに毎回。演出オフでは出さない。スキップできる）
  const globe = sec.querySelector<HTMLCanvasElement>('.il-globe');
  const skip = sec.querySelector<HTMLButtonElement>('.il-skip');
  // ?globe=0 で省ける（確認用）。#shift など場所を指定して開いたときは、その場所へすぐ行く
  const intro = !!globe && !!skip && !isMotionOff() && new URLSearchParams(location.search).get('globe') !== '0' && !location.hash;
  island.build(Number.isInteger(q) && q > 0 && q < 1e6 ? q : fresh(), !intro);
  if (intro && globe && skip) {
    sec.classList.add('is-intro');
    globe.hidden = false; skip.hidden = false;
    const S = 0.05;
    island.pause(true);
    const finish = playGlobe(globe, {
      fov: FOV, ...islandImage(island.terrainData), s: S, endAlt: island.handoffAlt(S), sky: sky0,
      onHandoff: () => { sec.classList.remove('is-intro'); skip.remove(); island.pause(false); island.home(true); },
      onDone: () => globe.remove(),
    });
    skip.addEventListener('click', finish);
    globe.addEventListener('pointerdown', finish);
    globe.addEventListener('wheel', (e) => { e.preventDefault(); finish(); }, { passive: false });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') finish(); }, { once: true });
  }

  // 文章で読む
  const openRead = (id?: string) => {
    lockZoom(false);
    read.classList.add('is-open');
    root.classList.add('read-open');
    if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
    else { read.scrollTop = 0; read.focus({ preventScroll: true }); }
  };
  const closeRead = () => { lockZoom(true); read.classList.remove('is-open'); root.classList.remove('read-open'); stage.focus({ preventScroll: true }); };
  document.getElementById('read-close')?.addEventListener('click', closeRead);

  // 上のメニュー（代表作・できること…）は、地図のその場所へ飛ぶ
  const go = (key: string) => {
    if (key === 'work') island.fitTier('featured');
    else if (key === 'hero' || key === '') { if (island.isInside) island.exit(); }
    else if (key === 'more') openRead('more');
    else if (island.index(key) >= 0) island.select(island.index(key));
    else return false;
    return true;
  };
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a || read.classList.contains('is-open')) return;
    const u = new URL(a.href, location.href);
    if (u.pathname !== '/' || !u.hash || u.origin !== location.origin) return;
    if (go(u.hash.slice(1))) e.preventDefault();
  });
  if (location.hash) setTimeout(() => go(location.hash.slice(1)), 300);

  // 一覧（地図を動かさずに探す人のため）
  const list = stage.querySelector<HTMLElement>('.il-list')!;
  const listBtn = stage.querySelector<HTMLButtonElement>('[data-act="list"]')!;
  const groups: [string, Item['tier']][] = [['代表作', 'featured'], ['自己紹介など', 'section'], ['ほかの作品', 'work'], ['小さな制作物', 'repo']];
  for (const [name, tier] of groups) {
    list.append(h('p', 'il-list-h', name));
    const ul = h('ul', `il-list-ul il-list-ul--${tier}`);
    items.forEach((it, k) => {
      if (it.tier !== tier) return;
      const b = h('button', '', it.title);
      b.type = 'button';
      b.addEventListener('click', () => { toggleList(false); island.select(k); });
      const li = h('li'); li.append(b); ul.append(li);
    });
    list.append(ul);
  }
  const toggleList = (on: boolean) => { list.hidden = !on; listBtn.setAttribute('aria-expanded', String(on)); };
  stage.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((b) => b.addEventListener('click', () => {
    const act = b.dataset.act;
    if (act === 'in') island.zoomBy(0.55);
    else if (act === 'out') island.zoomBy(1.8);
    else if (act === 'home') island.home();
    else if (act === 'list') toggleList(Boolean(list.hidden));
    else if (act === 'read') openRead();
    else if (act === 'new') {
      const n = fresh();
      island.build(n);
      history.replaceState(null, '', `?seed=${n}${location.hash}`);
    }
  }));
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (read.classList.contains('is-open')) closeRead();
    else if (island.isInside) island.exit();
    else if (!list.hidden) toggleList(false);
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

if (page === 'island') initIsland();
if (page === 'home') initNav();
initBand();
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
