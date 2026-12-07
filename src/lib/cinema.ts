/**
 * 試作「映画館」の動き。
 *   入口（入場券）→ 映写室（缶を映写機に掛ける）→ スクリーン（フィルムを手で引いて送る）
 * 場面は URL のハッシュで決める：#booth（映写室）、#next（次回作）、#shift など（上映）。ブラウザの「戻る」も効く。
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
  const nextPanel = $('bo-next');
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

  function enterBooth(withNext: boolean) {
    setScene('booth');
    nextPanel.hidden = !withNext;
    booth.classList.toggle('has-next', withNext);
    hintEl.textContent = wants3D() ? hint3D : hint0;
    ensure3D().then(() => { if (scene === 'booth' && b3d && booth.classList.contains('is-3d')) { b3d.reset(); b3d.start(); } });
    if (withNext) $('nx-h').focus({ preventScroll: true });
    else $('bo-h').focus({ preventScroll: true });
  }

  // =========================================================
  // スクリーン：フィルムを手で引いて送る
  // =========================================================
  const stage = $('cn-stage');
  const screen = $('cn-screen');
  const reels = new Map([...screen.querySelectorAll<HTMLElement>('.reel')].map((r) => [r.dataset.reel!, r]));
  const strip = $('strip');
  const stripIn = $('strip-in');
  const stripHint = $('strip-hint');
  const heads = [...document.querySelectorAll<HTMLElement>('.aud-row i')];
  const say = $('aud-say');
  let reel: HTMLElement | null = null;
  let cuts: HTMLElement[] = [];
  let cut = -1;
  let p = 0, v = 0, sraf = 0;
  let target: number | null = null;
  let sdragging = false;
  const GAP = 6;
  const FW = () => (stripIn.firstElementChild as HTMLElement | null)?.offsetWidth ?? 120;

  function layoutStrip() {
    const step = FW() + GAP;
    stripIn.style.setProperty('transform', `translateX(${strip.clientWidth / 2 - FW() / 2 - p * step}px)`);
  }
  function showCut(i: number) {
    if (i === cut) return;
    cut = i;
    cuts.forEach((c, k) => c.classList.toggle('is-on', k === i));
    stripIn.querySelectorAll('.fr').forEach((f, k) => f.classList.toggle('is-on', k === i));
    stripIn.setAttribute('aria-valuenow', String(i));
    stripIn.setAttribute('aria-valuetext', i === 0 ? 'タイトル' : i === cuts.length - 1 ? '分担' : `第${i}幕`);
    flicker = 1;
    // 最後の2つの幕（その後・分担）で、客席が灯る。灯る数は使った人数（分からないときは声の主の1人）
    const lit = Number(reel?.dataset.lit ?? 0);
    const on = i >= cuts.length - 2;
    const n = on ? Math.max(1, lit) : 0;
    const start = Math.floor((heads.length - n) / 2);
    heads.forEach((h, k) => h.classList.toggle('is-lit', k >= start && k < start + n));
    if (on) { say.replaceChildren(reel!.querySelector<HTMLTemplateElement>('template.say')!.content.cloneNode(true)); say.hidden = false; }
    else say.hidden = true;
  }
  function animate() {
    cancelAnimationFrame(sraf);
    const tick = () => {
      const max = cuts.length - 1;
      if (target !== null) {
        p += (target - p) * (isMotionOff() ? 1 : 0.18);
        if (Math.abs(target - p) < 0.003) { p = target; target = null; }
      } else if (Math.abs(v) > 0.004) {
        p += v; v *= 0.9;
      } else if (!sdragging) {
        target = Math.round(p);
      }
      if (p < 0) { p = 0; v = 0; }
      if (p > max) { p = max; v = 0; }
      layoutStrip();
      showCut(Math.round(p));
      const moving = target !== null || Math.abs(v) > 0.004 || sdragging;
      screen.classList.toggle('is-run', sdragging || Math.abs(v) > 0.03);
      if (moving) sraf = requestAnimationFrame(tick);
    };
    sraf = requestAnimationFrame(tick);
  }
  const goTo = (i: number) => { stripHint.classList.add('is-done'); target = Math.max(0, Math.min(cuts.length - 1, i)); v = 0; animate(); };

  let lx = 0, lt = 0;
  strip.addEventListener('pointerdown', (e) => {
    sdragging = true; lx = e.clientX; lt = performance.now(); v = 0; target = null;
    strip.setPointerCapture(e.pointerId);
    strip.classList.add('is-grab');
    stripHint.classList.add('is-done');
    animate();
  });
  strip.addEventListener('pointermove', (e) => {
    if (!sdragging) return;
    const now = performance.now();
    const dp = -(e.clientX - lx) / (FW() + GAP);
    p += dp;
    v = (dp / Math.max(1, now - lt)) * 16;
    lx = e.clientX; lt = now;
  });
  const sEnd = () => { if (!sdragging) return; sdragging = false; strip.classList.remove('is-grab'); animate(); };
  strip.addEventListener('pointerup', sEnd);
  strip.addEventListener('pointercancel', sEnd);
  let wheelT = 0;
  scenes.theater.addEventListener('wheel', (e) => {
    if (scene !== 'theater') return;
    e.preventDefault();
    stripHint.classList.add('is-done');
    p += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / 380;
    target = null; v = 0; sdragging = true;
    animate();
    clearTimeout(wheelT);
    wheelT = window.setTimeout(() => { sdragging = false; animate(); }, 140);
  }, { passive: false });
  addEventListener('keydown', (e) => {
    if (scene !== 'theater' || (e.target as HTMLElement).tagName === 'A') return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); goTo(Math.round(p) + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); goTo(Math.round(p) - 1); }
    else if (e.key === 'Home') goTo(0);
    else if (e.key === 'End') goTo(cuts.length - 1);
    else if (e.key === 'Escape') location.hash = 'booth';
  });
  screen.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('a')) goTo(Math.round(p) + 1); });
  addEventListener('resize', () => { if (scene === 'theater') layoutStrip(); });

  async function play(slug: string) {
    const r = reels.get(slug);
    if (!r) { location.hash = 'booth'; return; }
    reels.forEach((x) => { x.hidden = x !== r; });
    reel = r;
    cuts = [...r.querySelectorAll<HTMLElement>('.cut')];
    stripIn.replaceChildren(r.querySelector<HTMLTemplateElement>('template.frames')!.content.cloneNode(true));
    stripIn.setAttribute('aria-valuemax', String(cuts.length - 1));
    p = 0; v = 0; target = null; cut = -1;
    stripHint.classList.remove('is-done');
    stage.classList.remove('is-open');
    setScene('theater');
    layoutStrip();
    showCut(0);
    startBeam();
    await wait(350);
    stage.classList.add('is-open');
    stripIn.focus({ preventScroll: true });
  }

  // ---------- 映写の光（客席の後ろからスクリーンへ） ----------
  const beam = $<HTMLCanvasElement>('cn-beam');
  const bx = beam.getContext('2d')!;
  const motes = Array.from({ length: 160 }, () => ({ u: Math.random(), v: Math.random(), s: 0.4 + Math.random() * 1.3, ph: Math.random() * 6.28 }));
  let braf = 0;
  let flicker = 0;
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
    const run = screen.classList.contains('is-run') ? 1 : 0;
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
    if (h === 'booth' || h === 'next') { enterBooth(h === 'next'); return; }
    play(h);
  }
  setScene('entry');
  addEventListener('hashchange', route);
  if (location.hash) route();
}
