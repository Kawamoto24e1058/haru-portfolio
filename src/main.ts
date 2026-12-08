import './styles/main.css';
import { Band } from './lib/band';
import { RANGE_DAYS, buildDots, dotDate, dotLabel } from './lib/dots';
import { type Item, Island } from './lib/island';
import { stories, tracks } from './content/data';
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

function islandItems(): Item[] {
  const items: Item[] = [];
  for (const st of stories) {
    const t = tracks.find((x) => x.slug === st.slug)!;
    items.push({
      key: st.slug, tier: 'featured', title: t.title, sub: t.badges.slice(0, 2).join('・'),
      card: () => {
        const box = h('div', 'il-c il-c--f');
        const shot = t.shots?.[0];
        if (shot) { const img = h('img'); img.src = shot.src; img.alt = shot.alt; img.width = shot.w; img.height = shot.h; img.decoding = 'async'; box.append(img); }
        box.append(h('p', 'il-c-k', `CASE ${st.no}・${st.triggerLabel}`), h('p', 'il-c-q', st.trigger), h('h2', 'il-c-t', t.title), h('p', 'il-c-d', t.lead));
        const ul = h('ul', 'il-c-badges');
        for (const b of [...t.badges, ...(t.made ? [`形になるまで ${t.made}`] : [])]) ul.append(h('li', '', b));
        const a = h('a', 'btn il-c-go', 'ケーススタディを読む');
        a.href = `/work/${st.slug}/`;
        box.append(ul, a);
        return box;
      },
    });
  }
  // 作品として載せたものは、小さな制作物の側に重ねて出さない
  const shown = new Set<string>();
  for (const t of tracks) for (const l of t.links) { const m = l.href.match(/github\.com\/Kawamoto24e1058\/([^/]+)/); if (m) shown.add(m[1]); }
  for (const t of tracks.filter((x) => !x.sections)) {
    items.push({
      key: t.slug ?? t.id, tier: 'work', title: t.title,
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
      key: d.name ?? `${d.kind}-${d.date}`, tier: 'repo', title: label, sub: d.date.replaceAll('-', '.'), muted: d.kind !== 'public',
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
  if (!sec || !stage) return;
  const items = islandItems();
  const seedEl = document.getElementById('il-seed');
  let island: Island;
  try {
    island = new Island({
      stage,
      canvas: stage.querySelector('canvas')!,
      labels: stage.querySelector('.il-labels')!,
      card: stage.querySelector('.il-card')!,
      onSeed: (n) => { if (seedEl) seedEl.textContent = `島 No.${n}`; },
    }, items);
  } catch {
    sec.classList.add('is-fallback');
    return;
  }
  sec.classList.add('is-js');
  const q = Number(new URLSearchParams(location.search).get('seed'));
  const fresh = () => 1 + Math.floor(Math.random() * 99999);
  island.build(Number.isInteger(q) && q > 0 && q < 1e6 ? q : fresh());

  // 作品一覧（地図を使わずに探す人のため）
  const list = stage.querySelector<HTMLElement>('.il-list')!;
  const listBtn = stage.querySelector<HTMLButtonElement>('[data-act="list"]')!;
  const groups: [string, Item['tier']][] = [['代表作', 'featured'], ['ほかの作品', 'work'], ['小さな制作物', 'repo']];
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
    if (act === 'in') island.zoomBy(0.6);
    else if (act === 'out') island.zoomBy(1.6);
    else if (act === 'home') island.home(!isMotionOff());
    else if (act === 'list') toggleList(Boolean(list.hidden));
    else if (act === 'new') {
      const n = fresh();
      island.build(n);
      history.replaceState(null, '', `?seed=${n}${location.hash}`);
    }
  }));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !list.hidden) toggleList(false); });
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
