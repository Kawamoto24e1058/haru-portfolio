import './styles/main.css';
import { Band } from './lib/band';
import { RANGE_DAYS, buildDots, dotDate, dotLabel } from './lib/dots';
import { FOV, type Item, Island } from './lib/island';
import { islandImage } from './lib/island-gen';
import { playGlobe } from './lib/globe';
import { skyAt } from './lib/sky';
import { process, stories, tracks } from './content/data';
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

function islandItems(): Item[] {
  const items: Item[] = [];
  const styles = ['tower', 'hall', 'stepped'] as const;
  stories.forEach((st, i) => {
    const t = tracks.find((x) => x.slug === st.slug)!;
    items.push({
      key: st.slug, tier: 'featured', style: styles[i % 3], title: t.title, sub: t.badges.slice(0, 2).join('・'),
      card: () => {
        const box = h('div', 'il-c il-c--f');
        const shot = t.shots?.[0];
        if (shot) { const img = h('img'); img.src = shot.src; img.alt = shot.alt; img.width = shot.w; img.height = shot.h; img.decoding = 'async'; box.append(img); }
        box.append(h('p', 'il-c-k', `代表作 ${st.no}・${st.triggerLabel}`), h('p', 'il-c-q', st.trigger), h('h2', 'il-c-t', t.title), h('p', 'il-c-d', t.lead));
        const ul = h('ul', 'il-c-badges');
        for (const b of [...t.badges, ...(t.made ? [`形になるまで ${t.made}`] : [])]) ul.append(h('li', '', b));
        const a = h('a', 'btn il-c-go', 'ケーススタディを読む');
        a.href = `/work/${st.slug}/`;
        box.append(ul, a);
        return box;
      },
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
  for (const t of tracks.filter((x) => !x.sections)) {
    items.push({
      key: t.slug ?? t.id, tier: 'work', style: 'house', title: t.title,
      card: () => {
        const box = h('div', 'il-c');
        box.append(h('p', 'il-c-k', t.plain ? '依頼案件' : 'ほかの作品'), h('h2', 'il-c-t', t.title), h('p', 'il-c-d', t.lead));
        if (t.note) box.append(h('p', 'il-c-n', t.note));
        const links = h('p', 'il-c-l');
        for (const l of t.links) links.append(l.href === 'PREPARING' ? h('span', 'muted', `${l.label}は準備中`) : extLink(l.href, l.label));
        if (links.childElementCount) box.append(links);
        return box;
      },
    });
  }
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

if (page === 'home') {
  initIsland();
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
