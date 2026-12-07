/**
 * 試作「映画館」の動き。
 *   入口（入場券）→ 映写室（缶を映写機に掛ける）→ スクリーン（近づくと仮想デスクトップ。ウィンドウを開いて動かす）
 * 場面は URL のハッシュで決める：#booth（映写室）、#desk（スクリーン）、#next（次回作を開く）、#shift など（作品を開く）。
 * ブラウザの「戻る」も効く。
 * 映写室は、PC（マウス・広い画面・WebGL あり・演出オン）だけ立体。それ以外は同じ中身を平面で見せる。
 */
import { isMotionOff, onMotion, setMotionOff } from './motion';

type Scene = 'entry' | 'booth' | 'theater';
type Booth3D = Awaited<ReturnType<typeof import('./booth3d')['createBooth']>>;

export function initCinema() {
  const root = document.getElementById('cn');
  if (!root) return;
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, isMotionOff() ? 0 : ms));
  const scenes: Record<Scene, HTMLElement> = { entry: $('cn-entry'), booth: $('cn-booth'), theater: $('cn-theater') };
  let scene: Scene = 'entry';

  function setScene(to: Scene) {
    scene = to;
    root!.dataset.scene = to;
    for (const [k, el] of Object.entries(scenes)) el.inert = k !== to;
    if (to !== 'booth') b3d?.stop();
    if (to !== 'theater') stopBeam();
    window.scrollTo(0, 0);
  }

  // =========================================================
  // 入口：半券をもぎる
  // =========================================================
  const tk = $('tk');
  const stub = $('tk-stub');
  let torn = false;
  async function tear() {
    if (torn) return;
    torn = true;
    tk.classList.add('is-torn');
    await wait(600);
    location.hash = 'booth';
  }
  $('tk-tear').addEventListener('click', tear);
  let sx = 0, sy = 0, sdrag = false;
  stub.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    sdrag = true; sx = e.clientX; sy = e.clientY;
    stub.setPointerCapture(e.pointerId);
  });
  stub.addEventListener('pointermove', (e) => {
    if (!sdrag) return;
    const dx = Math.max(0, e.clientX - sx);
    stub.style.setProperty('--dx', `${dx}px`);
    stub.style.setProperty('--dy', `${(e.clientY - sy) * 0.4}px`);
    stub.style.setProperty('--rot', `${Math.min(14, dx / 10)}deg`);
    if (dx > 110) { sdrag = false; tear(); }
  });
  const sRelease = () => { if (!sdrag) return; sdrag = false; for (const k of ['--dx', '--dy', '--rot']) stub.style.removeProperty(k); };
  stub.addEventListener('pointerup', sRelease);
  stub.addEventListener('pointercancel', sRelease);

  // =========================================================
  // 映写室
  // =========================================================
  const booth = scenes.booth;
  const hintEl = $('bo-hint');
  const hint0 = hintEl.textContent ?? '';
  const tip = $('bo-tip');
  const shelf = $('bo-shelf');
  const shelfItems = [...shelf.querySelectorAll<HTMLElement>('.sc')];
  let b3d: Booth3D | null = null;
  let tipPinned = false;

  function showTip(i: number, x: number, y: number, pin = false) {
    if (i < 0) { if (!tipPinned) tip.hidden = true; return; }
    const it = shelfItems[i];
    const label = it.dataset.label ?? '', date = it.dataset.date ?? '', url = it.dataset.url;
    tip.replaceChildren();
    const head = document.createElement(url && pin ? 'a' : 'b');
    head.textContent = label;
    if (head instanceof HTMLAnchorElement) {
      head.href = url!; head.target = '_blank'; head.rel = 'noopener noreferrer';
      head.append(Object.assign(document.createElement('span'), { textContent: ' ↗' }));
    }
    const meta = document.createElement('small');
    meta.textContent = `${i + 1} / ${shelfItems.length}　${date}${url && !pin ? '　押すとリンク' : ''}`;
    tip.append(head, meta);
    tip.hidden = false;
    tipPinned = pin;
    const r = booth.getBoundingClientRect();
    tip.style.setProperty('left', `${Math.max(8, Math.min(r.width - 260, x - r.left + 14))}px`);
    tip.style.setProperty('top', `${Math.max(60, y - r.top + 16)}px`);
  }
  document.addEventListener('pointerdown', (e) => {
    const t = e.target as HTMLElement;
    if (tipPinned && !tip.contains(t) && !t.closest('.sc, #bo-3d')) { tipPinned = false; tip.hidden = true; }
  });

  // 平面の棚：触れる・押す・矢印キー
  let shelfSel = -1;
  shelf.addEventListener('pointerover', (e) => {
    const it = (e.target as HTMLElement).closest<HTMLElement>('.sc');
    if (it && !tipPinned) showTip(Number(it.dataset.i), e.clientX, e.clientY);
  });
  shelf.addEventListener('pointerleave', () => showTip(-1, 0, 0));
  shelf.addEventListener('click', (e) => {
    const it = (e.target as HTMLElement).closest<HTMLElement>('.sc');
    if (it) showTip(Number(it.dataset.i), e.clientX, e.clientY, true);
  });
  const selectShelf = (i: number) => {
    shelfSel = Math.max(0, Math.min(shelfItems.length - 1, i));
    shelfItems.forEach((s, k) => s.classList.toggle('is-sel', k === shelfSel));
    const r = shelfItems[shelfSel].getBoundingClientRect();
    showTip(shelfSel, r.left, r.bottom, true);
  };
  shelf.addEventListener('keydown', (e) => {
    const cols = Math.max(1, Math.round(shelf.clientWidth / (shelfItems[0].offsetWidth + 6)));
    const map: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols };
    if (e.key in map) { e.preventDefault(); selectShelf(shelfSel < 0 ? 0 : shelfSel + map[e.key]); }
    else if (e.key === 'Home') { e.preventDefault(); selectShelf(0); }
    else if (e.key === 'End') { e.preventDefault(); selectShelf(shelfItems.length - 1); }
    else if (e.key === 'Enter' && shelfSel >= 0) { const u = shelfItems[shelfSel].dataset.url; if (u) window.open(u, '_blank', 'noopener,noreferrer'); }
    else if (e.key === 'Escape') { tipPinned = false; tip.hidden = true; }
  });
  shelf.addEventListener('blur', (e) => { if (!tip.contains(e.relatedTarget as Node)) { tipPinned = false; tip.hidden = true; } });

  // 代表作の缶：立体なら映写機に掛ける動きを見せ、平面なら缶が回って吸い込まれる
  booth.querySelectorAll<HTMLAnchorElement>('.can-big').forEach((a) => a.addEventListener('click', async (e) => {
    e.preventDefault();
    const slug = a.dataset.slug!;
    if (b3d && booth.classList.contains('is-3d')) { b3d.play(slug); return; }
    a.classList.add('is-loading');
    await wait(650);
    a.classList.remove('is-loading');
    location.hash = slug;
  }));

  // 立体にするかどうか
  const wants3D = () => matchMedia('(min-width: 900px) and (pointer: fine)').matches && !isMotionOff() && !!document.createElement('canvas').getContext('webgl2');
  let loading3D: Promise<void> | null = null;
  function ensure3D(): Promise<void> {
    if (!wants3D()) { booth.classList.remove('is-3d'); b3d?.stop(); return Promise.resolve(); }
    if (b3d) { booth.classList.add('is-3d'); return Promise.resolve(); }
    loading3D ??= (async () => {
      const canvas = $<HTMLCanvasElement>('bo-3d');
      const { createBooth } = await import('./booth3d');
      const films = [...booth.querySelectorAll<HTMLAnchorElement>('.can-big')].map((a) => ({
        slug: a.dataset.slug!, no: a.querySelector('.can-disc span')!.textContent!,
        title: a.querySelector('.can-t')!.textContent!, tagline: a.querySelector('.can-tag')!.textContent!,
      }));
      canvas.hidden = false;
      b3d = await createBooth({
        canvas, films,
        shelf: shelfItems.map((s) => ({ kind: s.classList.contains('sc-public') ? 'public' : 'private' })),
        onPlay: (slug) => { location.hash = slug; },
        onNext: () => { location.hash = 'next'; },
        onShelf: (i, x, y, click) => showTip(i, x, y, click),
        onHint: (t) => { hintEl.textContent = t ?? hint3D; },
      });
      booth.classList.add('is-3d');
    })().catch(() => { booth.classList.remove('is-3d'); });
    return loading3D;
  }
  const hint3D = 'フィルム缶を、窓ぎわの映写機までドラッグしてください（クリックでも上映）。';

  function enterBooth() {
    setScene('booth');
    hintEl.textContent = wants3D() ? hint3D : hint0;
    ensure3D().then(() => { if (scene === 'booth' && b3d && booth.classList.contains('is-3d')) { b3d.reset(); b3d.start(); } });
    $('bo-h').focus({ preventScroll: true });
  }

  // =========================================================
  // スクリーン：近づくと仮想デスクトップ。ウィンドウを開き、つかんで動かし、重ねる
  // =========================================================
  const theater = scenes.theater;
  const stage = $('cn-stage');
  const screen = $('cn-screen');
  const deskEl = $('desk');
  const winsEl = $('dk-wins');
  const nowEl = $('dk-now');
  const tipEl = $('dk-tip');
  const hand = $('hand');
  const nearBtn = $('th-near');
  const heads = [...document.querySelectorAll<HTMLElement>('.aud-row i')];
  const say = $('aud-say');
  const wins = new Map([...winsEl.querySelectorAll<HTMLElement>('.win')].map((w) => [w.dataset.win!, w]));
  const bySlug = new Map([...wins.values()].filter((w) => w.dataset.slug).map((w) => [w.dataset.slug!, w.dataset.win!]));
  let zTop = 1;
  let cascade = 0;
  let flicker = 0;
  let lastReact: HTMLElement | null | undefined;
  const narrow = () => matchMedia('(max-aspect-ratio: 4 / 5), (max-width: 599px)').matches;

  /** 位置はスクリーンに対する割合（%）で持つ。スクリーンの大きさが変わっても崩れない */
  function place(w: HTMLElement, x: number, y: number) {
    const ww = (w.offsetWidth / (deskEl.clientWidth || 1)) * 100;
    const wh = (w.offsetHeight / (winsEl.clientHeight || 1)) * 100;
    x = Math.max(-ww + 12, Math.min(100 - 12, x));
    // 置いた直後は、なるべくスクリーンの中に収める（つかんで動かすときは下へはみ出してもよい）
    y = Math.max(0, Math.min(drag ? 100 - 8 : Math.max(0, 100 - wh), y));
    w.dataset.x = String(x); w.dataset.y = String(y);
    w.style.setProperty('--x', `${x}%`);
    w.style.setProperty('--y', `${y}%`);
  }
  function front(w: HTMLElement | null) {
    wins.forEach((x) => x.classList.toggle('is-front', x === w));
    if (w) w.style.setProperty('z-index', String(++zTop));
    nowEl.textContent = w ? (w.querySelector('.win-h')?.textContent ?? '') : 'スクリーン';
    react(w);
  }
  /** 客席：前に出ている作品を使った人の数だけ灯り、確認できた声を出す */
  function react(w: HTMLElement | null) {
    const t = w?.querySelector<HTMLTemplateElement>('template.say');
    const n = t ? Math.max(1, Number(w!.dataset.lit ?? 0)) : 0;
    const start = Math.floor((heads.length - n) / 2);
    heads.forEach((h, k) => h.classList.toggle('is-lit', k >= start && k < start + n));
    if (w === lastReact) return;
    lastReact = w;
    say.hidden = true;
    if (t) { say.replaceChildren(t.content.cloneNode(true)); void say.offsetWidth; say.hidden = false; flicker = 1; }
  }
  function topOpen(): HTMLElement | null {
    let best: HTMLElement | null = null, z = -1;
    wins.forEach((w) => { if (!w.hidden) { const k = Number(w.style.getPropertyValue('z-index') || 0); if (k > z) { z = k; best = w; } } });
    return best;
  }
  function openWin(id: string, focus = true) {
    const w = wins.get(id);
    if (!w) return;
    tipEl.classList.add('is-done');
    if (w.hidden) {
      w.hidden = false;
      w.classList.remove('is-pop');
      void w.offsetWidth;
      w.classList.add('is-pop');
      if (!w.dataset.x) {
        const W = winsEl.clientWidth, H = winsEl.clientHeight;
        const cx = 50 - (w.offsetWidth / W) * 50 + ((cascade % 5) - 2) * 3.2;
        const cy = 50 - (w.offsetHeight / H) * 50 + ((cascade % 5) - 2) * 3.6 + 2;
        cascade++;
        place(w, cx, cy);
      }
    }
    front(w);
    if (focus) w.querySelector<HTMLElement>('.win-h')?.focus({ preventScroll: true });
  }
  function closeWin(w: HTMLElement) {
    w.hidden = true;
    w.classList.remove('is-front');
    const t = topOpen();
    front(t);
    (t?.querySelector<HTMLElement>('.win-h') ?? deskEl.querySelector<HTMLElement>(`.dk-ico[data-open="${w.dataset.win}"]`))?.focus({ preventScroll: true });
    if (w.classList.contains('win-img')) w.remove(), wins.delete(w.dataset.win!);
  }

  // 画面写真は、別のウィンドウに大きく開く（作品のウィンドウと並べて見られる）
  let imgN = 0;
  function openImage(btn: HTMLElement) {
    const id = `img-${btn.dataset.img}`;
    if (!wins.has(id)) {
      const w = document.createElement('section');
      w.className = 'win win-img';
      w.dataset.win = id;
      w.setAttribute('role', 'dialog');
      const hid = `w-img${++imgN}-h`;
      w.setAttribute('aria-labelledby', hid);
      const title = btn.dataset.title ?? '画面';
      w.innerHTML = '<header class="win-bar"><h3 class="win-h" tabindex="-1"></h3><button type="button" class="win-x"><span aria-hidden="true">×</span></button></header><div class="win-body"><img decoding="async"></div>';
      const h = w.querySelector('h3')!; h.id = hid; h.textContent = title;
      w.querySelector('.win-x')!.setAttribute('aria-label', `${title}を閉じる`);
      const im = w.querySelector('img')!;
      im.src = btn.dataset.img!; im.alt = btn.dataset.alt ?? ''; im.width = Number(btn.dataset.w); im.height = Number(btn.dataset.h);
      if (Number(btn.dataset.h) > Number(btn.dataset.w)) w.classList.add('is-tall');
      w.hidden = true;
      winsEl.append(w);
      wins.set(id, w);
    }
    openWin(id);
  }

  deskEl.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const ico = t.closest<HTMLElement>('.dk-ico');
    if (ico) { openWin(ico.dataset.open!); return; }
    const x = t.closest<HTMLElement>('.win-x');
    if (x) { closeWin(x.closest<HTMLElement>('.win')!); return; }
    const shot = t.closest<HTMLElement>('.wk-shot');
    if (shot) openImage(shot);
  });
  deskEl.addEventListener('focusin', (e) => {
    const w = (e.target as HTMLElement).closest<HTMLElement>('.win');
    if (w && !w.classList.contains('is-front')) front(w);
  });

  // ウィンドウを動かす：上の帯をつかむ。押したウィンドウは前に出る
  let drag: { w: HTMLElement; sx: number; sy: number; x: number; y: number } | null = null;
  deskEl.addEventListener('pointerdown', (e) => {
    const w = (e.target as HTMLElement).closest<HTMLElement>('.win');
    if (!w) return;
    if (!w.classList.contains('is-front')) front(w);
    const bar = (e.target as HTMLElement).closest('.win-bar');
    if (!bar || (e.target as HTMLElement).closest('button') || narrow()) return;
    e.preventDefault();
    drag = { w, sx: e.clientX, sy: e.clientY, x: Number(w.dataset.x), y: Number(w.dataset.y) };
    (bar as HTMLElement).setPointerCapture(e.pointerId);
    w.classList.add('is-drag');
    hand.classList.add('is-grip');
  });
  deskEl.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const r = winsEl.getBoundingClientRect();
    place(drag.w, drag.x + ((e.clientX - drag.sx) / r.width) * 100, drag.y + ((e.clientY - drag.sy) / r.height) * 100);
  });
  const dragEnd = () => { if (!drag) return; drag.w.classList.remove('is-drag'); drag = null; hand.classList.remove('is-grip'); };
  deskEl.addEventListener('pointerup', dragEnd);
  deskEl.addEventListener('pointercancel', dragEnd);
  deskEl.addEventListener('lostpointercapture', dragEnd);
  // 帯をダブルクリックで、スクリーンいっぱいに広げる／戻す
  deskEl.addEventListener('dblclick', (e) => {
    if ((e.target as HTMLElement).closest('.win-bar') && !(e.target as HTMLElement).closest('button')) {
      (e.target as HTMLElement).closest('.win')!.classList.toggle('is-max');
    }
  });

  // 自分の手の影が、スクリーンに落ちる（光の中に立っている感じ）
  screen.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || isMotionOff()) return;
    const r = screen.getBoundingClientRect();
    hand.style.setProperty('--hx', `${e.clientX - r.left}px`);
    hand.style.setProperty('--hy', `${e.clientY - r.top}px`);
    hand.classList.add('is-on');
  });
  screen.addEventListener('pointerleave', () => hand.classList.remove('is-on'));

  // 近づく／席に戻る
  function setNear(on: boolean) {
    theater.classList.toggle('is-near', on);
    nearBtn.setAttribute('aria-pressed', String(on));
    nearBtn.textContent = on ? '客席に戻る' : 'スクリーンに近づく';
    // 大きさが変わり終わってから、ウィンドウの位置を収め直す
    setTimeout(() => wins.forEach((w) => { if (!w.hidden) place(w, Number(w.dataset.x), Number(w.dataset.y)); }), isMotionOff() ? 0 : 1150);
  }
  nearBtn.addEventListener('click', () => setNear(!theater.classList.contains('is-near')));

  addEventListener('keydown', (e) => {
    if (scene !== 'theater') return;
    if (e.key === 'Escape') {
      const t = topOpen();
      if (t) { e.preventDefault(); closeWin(t); }
      else location.hash = 'booth';
    }
  });

  async function enterTheater(open: string | null) {
    if (scene !== 'theater') {
      wins.forEach((w) => { if (w.classList.contains('win-img')) { w.remove(); wins.delete(w.dataset.win!); } else { w.hidden = true; delete w.dataset.x; } });
      cascade = 0;
      front(null);
      tipEl.classList.remove('is-done');
      stage.classList.remove('is-open');
      theater.classList.remove('is-near');
      setScene('theater');
      startBeam();
      await wait(350);
      stage.classList.add('is-open');
      await wait(900);
      setNear(true);
      await wait(1100);
    }
    if (open) openWin(open);
    else deskEl.querySelector<HTMLElement>('.dk-ico')?.focus({ preventScroll: true });
  }

  // ---------- 映写の光（客席の後ろからスクリーンへ） ----------
  const beam = $<HTMLCanvasElement>('cn-beam');
  const bx = beam.getContext('2d')!;
  const motes = Array.from({ length: 160 }, () => ({ u: Math.random(), v: Math.random(), s: 0.4 + Math.random() * 1.3, ph: Math.random() * 6.28 }));
  let braf = 0;
  function drawBeam(time: number) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = beam.clientWidth, h = beam.clientHeight;
    if (beam.width !== Math.round(w * dpr) || beam.height !== Math.round(h * dpr)) { beam.width = Math.round(w * dpr); beam.height = Math.round(h * dpr); }
    bx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bx.clearRect(0, 0, w, h);
    const r = screen.getBoundingClientRect();
    const br = beam.getBoundingClientRect();
    const L = r.left - br.left, T = r.top - br.top, R = L + r.width, B = T + r.height;
    const ox = w / 2, oy = h + 30;
    const on = stage.classList.contains('is-open') ? 1 : 0.35;
    flicker *= 0.88;
    const run = drag ? 1 : 0;
    const a = (0.085 + 0.015 * Math.sin(time / 70) * Math.sin(time / 23) + flicker * 0.06 + run * 0.04 * Math.random()) * on;
    const g = bx.createLinearGradient(ox, oy, ox, T);
    g.addColorStop(0, `rgba(255,238,210,${a * 2.4})`);
    g.addColorStop(0.6, `rgba(255,238,210,${a})`);
    g.addColorStop(1, `rgba(255,238,210,${a * 0.6})`);
    bx.fillStyle = g;
    bx.beginPath();
    bx.moveTo(ox - 6, oy); bx.lineTo(L, B); bx.lineTo(L, T); bx.lineTo(R, T); bx.lineTo(R, B); bx.lineTo(ox + 6, oy);
    bx.closePath();
    bx.fill();
    if (isMotionOff()) return;
    for (const m of motes) {
      m.v -= 0.0005 * m.s; if (m.v < 0) { m.v = 1; m.u = Math.random(); }
      m.u += Math.sin(time / 900 + m.ph) * 0.0004;
      const y = T + (oy - T) * m.v;
      const k = (y - T) / (oy - T);
      const xl = L + (ox - L) * k, xr = R + (ox - R) * k;
      bx.fillStyle = `rgba(255,244,225,${(0.1 + 0.35 * (1 - k)) * on * (0.6 + 0.4 * Math.sin(time / 300 + m.ph))})`;
      bx.fillRect(xl + (xr - xl) * m.u, y, m.s, m.s);
    }
  }
  function beamLoop(t: number) {
    drawBeam(t);
    if (scene === 'theater' && !isMotionOff() && !document.hidden) braf = requestAnimationFrame(beamLoop);
  }
  function startBeam() {
    cancelAnimationFrame(braf);
    if (isMotionOff()) requestAnimationFrame(() => drawBeam(0));
    else braf = requestAnimationFrame(beamLoop);
  }
  function stopBeam() { cancelAnimationFrame(braf); }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { b3d?.stop(); return; }
    if (scene === 'theater') startBeam();
    if (scene === 'booth' && booth.classList.contains('is-3d')) b3d?.start();
  });
  addEventListener('resize', () => { if (scene === 'theater') drawBeam(performance.now()); });

  // ---------- 演出オフ ----------
  const mbtn = $('cn-motion');
  const syncM = (off: boolean) => mbtn.setAttribute('aria-pressed', String(off));
  syncM(isMotionOff());
  onMotion((off) => {
    syncM(off);
    if (scene === 'theater') startBeam();
    if (scene === 'booth') ensure3D().then(() => { if (b3d && booth.classList.contains('is-3d')) b3d.start(); });
  });
  mbtn.addEventListener('click', () => setMotionOff(!isMotionOff()));

  // ---------- URL のハッシュで場面を決める ----------
  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (!h) {
      torn = false;
      tk.classList.remove('is-torn');
      setScene('entry');
      return;
    }
    if (h === 'booth') { enterBooth(); return; }
    if (h === 'desk') { enterTheater(null); return; }
    if (h === 'next' || h === 'me' || h === 'shelf') { enterTheater(h); return; }
    const id = bySlug.get(h);
    if (id) enterTheater(id); else location.hash = 'booth';
  }
  setScene('entry');
  addEventListener('hashchange', route);
  if (location.hash) route();
}
