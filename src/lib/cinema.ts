/**
 * 試作「映画館」の動き。
 *   入口（入場券）→ 映写室（缶を映写機に掛ける）→ スクリーン（客席から映画として観る。触れると止まって近づき、場面を引き出す）
 * 場面は URL のハッシュで決める：#booth（映写室）、#next（次回作）、#shift など（上映）。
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
    if (to !== 'theater') { stopBeam(); setPlaying(false); }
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
  // スクリーン：ふだんは客席から映画として観る。触れると止まって近づき、場面を光のコマとして引き出す
  // =========================================================
  const theater = scenes.theater;
  const stage = $('cn-stage');
  const screen = $('cn-screen');
  const layer = $('lf-layer');
  const pzStrip = $('pz-strip');
  const hand = $('hand');
  const playBtn = $('th-play');
  const pinBtn = $('th-pin');
  const thHint = $('th-hint');
  const heads = [...document.querySelectorAll<HTMLElement>('.aud-row i')];
  const say = $('aud-say');
  const filmEls = new Map([...screen.querySelectorAll<HTMLElement>('.film')].map((f) => [f.dataset.film!, f]));
  let filmEl: HTMLElement | null = null;
  let shots: HTMLElement[] = [];
  let idx = 0;
  let tIn = 0;
  let playing = false;
  let paused = false;
  let praf = 0;
  let plast = 0;
  let flicker = 0;
  let pulling = false;

  function show(i: number) {
    idx = Math.max(0, Math.min(shots.length - 1, i));
    tIn = 0;
    shots.forEach((sc, k) => {
      sc.classList.toggle('is-on', k === idx);
      // ゆっくり動くカメラを、場面が始まるたびに最初から
      if (k === idx) sc.querySelectorAll<HTMLElement>('.kb').forEach((kb) => { kb.classList.remove('kb-go'); void kb.offsetWidth; kb.classList.add('kb-go'); });
    });
    pzStrip.querySelectorAll('li').forEach((li, k) => li.classList.toggle('is-on', k === idx));
    flicker = 1;
    react();
  }
  /** 客席：物語の終わり（その後・分担）で、使った人の数だけ灯る */
  let saidFor: HTMLElement | null = null;
  function react() {
    const sc = shots[idx];
    const on = !!sc && sc.hasAttribute('data-lit');
    const n = on ? Math.max(1, Number(filmEl?.dataset.litN ?? 0)) : 0;
    const start = Math.floor((heads.length - n) / 2);
    heads.forEach((h, k) => h.classList.toggle('is-lit', k >= start && k < start + n));
    const t = filmEl?.querySelector<HTMLTemplateElement>('template.say');
    if (on && t && saidFor !== filmEl) {
      saidFor = filmEl;
      say.hidden = true;
      say.replaceChildren(t.content.cloneNode(true));
      void say.offsetWidth;
      say.hidden = false;
    }
    if (!on) say.hidden = true;
  }
  function tick(now: number) {
    const dt = plast ? Math.min(0.1, (now - plast) / 1000) : 0;
    plast = now;
    if (playing && !paused) {
      tIn += dt;
      const dur = Number(shots[idx]?.dataset.dur ?? 0);
      if (dur && tIn >= dur) {
        if (idx < shots.length - 1) show(idx + 1);
      }
      // 最後（つづく）まで来たら、そのまま映しておく
      if (!shots[idx]?.dataset.dur) { setPlaying(false); setEnd(true); }
    }
    if (playing) praf = requestAnimationFrame(tick);
  }
  function setPlaying(on: boolean) {
    playing = on;
    cancelAnimationFrame(praf);
    if (on) { plast = 0; praf = requestAnimationFrame(tick); }
  }

  // ---------- 止める・再生する ----------
  function pause() {
    if (paused) return;
    setEnd(false);
    paused = true;
    theater.classList.add('is-paused', 'is-near');
    playBtn.textContent = '再生';
    playBtn.setAttribute('aria-pressed', 'true');
    pinBtn.hidden = false;
    thHint.classList.add('is-done');
    flicker = 1;
  }
  function resume() {
    if (!paused) return;
    paused = false;
    theater.classList.remove('is-paused', 'is-near');
    playBtn.textContent = '一時停止';
    playBtn.setAttribute('aria-pressed', 'false');
    pinBtn.hidden = true;
    // 引き出したコマは、映写が再開すると光が消える
    layer.querySelectorAll<HTMLElement>('.lf').forEach((f) => fade(f));
    if (!shots[idx]?.dataset.dur) return;
    setPlaying(true);
  }
  /** 最後まで来たら、ボタンは「最初から」になる */
  function setEnd(on: boolean) {
    playBtn.dataset.end = on ? '1' : '';
    if (on) { playBtn.textContent = '最初から'; playBtn.setAttribute('aria-pressed', 'false'); }
    else if (!paused) playBtn.textContent = '一時停止';
  }
  playBtn.addEventListener('click', () => {
    if (playBtn.dataset.end) { setEnd(false); if (paused) resume(); show(0); setPlaying(true); playBtn.textContent = '一時停止'; return; }
    if (paused) resume(); else pause();
  });

  // ---------- 光のコマ：場面を引き出し、並べる ----------
  let lfN = 0;
  function makeFrame(i: number, cx: number, cy: number) {
    const src = shots[i];
    const f = document.createElement('figure');
    f.className = 'lf';
    f.tabIndex = 0;
    f.setAttribute('aria-label', `引き出した場面：${src.dataset.label ?? ''}（矢印キーで動かす、Delete で消す）`);
    const c = src.cloneNode(true) as HTMLElement;
    c.classList.add('is-on');
    c.removeAttribute('data-lit');
    c.querySelectorAll('.kb').forEach((k) => k.classList.remove('kb-go'));
    const cap = document.createElement('figcaption');
    cap.textContent = src.dataset.label ?? '';
    f.append(c, cap);
    f.style.setProperty('z-index', String(10 + ++lfN));
    layer.append(f);
    moveFrame(f, cx, cy);
    return f;
  }
  /** 位置はスクリーンに対する割合（%）。cx, cy はコマの中心 */
  function moveFrame(f: HTMLElement, cx: number, cy: number) {
    f.dataset.x = String(cx); f.dataset.y = String(cy);
    f.style.setProperty('--x', `${cx}%`);
    f.style.setProperty('--y', `${cy}%`);
  }
  function fade(f: HTMLElement) {
    f.classList.add('is-gone');
    setTimeout(() => f.remove(), isMotionOff() ? 0 : 450);
  }
  const pct = (e: PointerEvent) => {
    const r = screen.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100];
  };
  // つかむ：場面（今の場面）、下の一覧のコマ、引き出したコマ
  let grab: { kind: 'scene' | 'strip' | 'frame'; i: number; f: HTMLElement | null; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null = null;
  screen.addEventListener('pointerdown', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('a, button')) return;
    if (!paused) { pause(); return; }
    const fr = t.closest<HTMLElement>('.lf');
    const li = t.closest<HTMLElement>('.pz-strip li');
    if (fr) {
      fr.style.setProperty('z-index', String(10 + ++lfN));
      const [px, py] = pct(e);
      grab = { kind: 'frame', i: -1, f: fr, sx: e.clientX, sy: e.clientY, ox: Number(fr.dataset.x) - px, oy: Number(fr.dataset.y) - py, moved: false };
    } else if (li) {
      grab = { kind: 'strip', i: Number(li.dataset.i), f: null, sx: e.clientX, sy: e.clientY, ox: 0, oy: 0, moved: false };
    } else if (t.closest('.film')) {
      grab = { kind: 'scene', i: idx, f: null, sx: e.clientX, sy: e.clientY, ox: 0, oy: 0, moved: false };
    } else return;
    e.preventDefault();
    screen.setPointerCapture(e.pointerId);
    hand.classList.add('is-grip');
  });
  screen.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && !isMotionOff()) {
      const r = screen.getBoundingClientRect();
      hand.style.setProperty('--hx', `${e.clientX - r.left}px`);
      hand.style.setProperty('--hy', `${e.clientY - r.top}px`);
      hand.classList.add('is-on');
    }
    if (!grab) return;
    if (!grab.moved && Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy) < 6) return;
    const [px, py] = pct(e);
    if (!grab.moved) {
      grab.moved = true;
      if (grab.kind !== 'frame') {
        if (shots[grab.i]?.hasAttribute('data-end')) { grab = null; return; }
        grab.f = makeFrame(grab.i, px, py);
        grab.f.classList.add('is-pull');
        pulling = true;
      }
      grab.f!.classList.add('is-drag');
    }
    moveFrame(grab.f!, px + grab.ox, py + grab.oy);
  });
  const release = () => {
    hand.classList.remove('is-grip');
    if (!grab) return;
    const g = grab;
    grab = null;
    pulling = false;
    if (g.f) {
      g.f.classList.remove('is-drag', 'is-pull');
      const x = Number(g.f.dataset.x), y = Number(g.f.dataset.y);
      // スクリーンの外へ投げたら、光が消える
      if (x < -4 || x > 104 || y < -4 || y > 104) fade(g.f);
      else g.f.focus({ preventScroll: true });
    }
    if (g.moved) return;
    // 動かさずに押しただけ：一覧のコマならその場面へ、場面なら再生
    if (g.kind === 'strip') show(g.i);
    else if (g.kind === 'scene') resume();
  };
  screen.addEventListener('pointerup', release);
  screen.addEventListener('pointercancel', release);
  screen.addEventListener('pointerleave', () => hand.classList.remove('is-on'));
  // 引き出したコマ：ダブルクリックで大きく／戻す
  screen.addEventListener('dblclick', (e) => { (e.target as HTMLElement).closest('.lf')?.classList.toggle('is-big'); });
  layer.addEventListener('keydown', (e) => {
    const f = (e.target as HTMLElement).closest<HTMLElement>('.lf');
    if (!f) return;
    const d: Record<string, [number, number]> = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] };
    if (e.key in d) { e.preventDefault(); e.stopPropagation(); moveFrame(f, Number(f.dataset.x) + d[e.key][0], Number(f.dataset.y) + d[e.key][1]); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); fade(f); playBtn.focus(); }
    else if (e.key === 'Enter') f.classList.toggle('is-big');
  });
  // キーボード：今の場面を引き出す
  pinBtn.addEventListener('click', () => {
    if (shots[idx]?.hasAttribute('data-end')) return;
    const n = layer.children.length;
    makeFrame(idx, 30 + (n % 3) * 20, 34 + (n % 2) * 14).focus({ preventScroll: true });
  });

  addEventListener('keydown', (e) => {
    if (scene !== 'theater') return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'A' || tag === 'BUTTON' || (e.target as HTMLElement).closest('.lf')) return;
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); if (paused) resume(); else pause(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); show(idx + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); show(idx - 1); }
    else if (e.key === 'Escape') location.hash = 'booth';
  });

  async function enterTheater(slug: string) {
    const f = filmEls.get(slug);
    if (!f) { location.hash = 'booth'; return; }
    const fresh = scene !== 'theater';
    filmEls.forEach((x) => { x.hidden = x !== f; });
    filmEl = f;
    saidFor = null;
    shots = [...f.querySelectorAll<HTMLElement>('.scene')];
    layer.replaceChildren();
    // 止めたときに出す、場面の一覧
    pzStrip.replaceChildren(...shots.map((sc, k) => {
      const li = document.createElement('li');
      li.dataset.i = String(k);
      const im = sc.querySelector<HTMLImageElement>('img');
      if (im) { const c = document.createElement('img'); c.src = im.src; c.alt = ''; li.append(c); }
      const b = document.createElement('span');
      b.textContent = sc.dataset.label ?? '';
      li.append(b);
      return li;
    }));
    paused = true; resume();
    setPlaying(false);
    setEnd(false);
    show(0);
    // 次回作（1場面だけ）は流さないので、再生の操作と案内を出さない
    const still = !shots[0].dataset.dur;
    playBtn.hidden = still;
    thHint.classList.toggle('is-done', still);
    if (fresh) {
      stage.classList.remove('is-open');
      setScene('theater');
      startBeam();
      await wait(350);
      stage.classList.add('is-open');
      await wait(1200);
    }
    if (scene !== 'theater' || filmEl !== f) return;
    // 演出オフのときは自動で進めず、止めた状態から始める（矢印キーや一覧で送る）
    if (isMotionOff() || !shots[0].dataset.dur) { if (shots[0].dataset.dur) pause(); }
    else setPlaying(true);
    if (!still) playBtn.focus({ preventScroll: true });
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
    const run = pulling ? 1 : 0;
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
    enterTheater(h);
  }
  setScene('entry');
  addEventListener('hashchange', route);
  if (location.hash) route();
}
