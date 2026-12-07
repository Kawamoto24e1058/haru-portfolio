/**
 * 試作「映画館」の動き。
 *   入口（入場券）→ 場内（映写機の光でスクリーンに映す）
 *   スクリーンには「リール」を順に映す：プログラム → 作品3本 → 上映記録 → 次回作
 * 今どのリールかは URL のハッシュで決める（#program、#shift など）。ブラウザの「戻る」も効く。
 */
import { Band } from './band';
import { RANGE_DAYS, buildDots } from './dots';
import { isMotionOff, onMotion, setMotionOff } from './motion';

export function initCinema() {
  const root = document.getElementById('cn');
  if (!root) return;
  const entry = document.getElementById('cn-entry')!;
  const theater = document.getElementById('cn-theater')!;
  const stage = document.getElementById('cn-stage')!;
  const screen = document.getElementById('cn-screen')!;
  const reels = new Map([...screen.querySelectorAll<HTMLElement>('.reel')].map((r) => [r.dataset.reel!, r]));
  const order = [...reels.keys()]; // DOM に並んだ順＝「次へ」で進む順
  const count = document.getElementById('th-count')!;
  const next = document.getElementById('th-next') as HTMLButtonElement;
  const prev = document.getElementById('th-prev') as HTMLButtonElement;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, isMotionOff() ? 0 : ms));

  let inside = false; // 場内にいるか
  let reel = '';
  let cut = 0;
  let busy = false;

  // ---------- 入口と場内の切り替え ----------
  theater.inert = true;
  async function enter() {
    if (inside) return;
    inside = true;
    root!.dataset.scene = 'theater';
    entry.inert = true;
    theater.inert = false;
    window.scrollTo(0, 0);
    startBeam();
    await wait(500);
    stage.classList.add('is-open'); // 幕が開く
    await wait(900);
    // 最初の1回だけ、フィルムの頭の数字（3・2・1）を映す
    if (!isMotionOff() && !sessionStorage.getItem('leader')) {
      try { sessionStorage.setItem('leader', '1'); } catch { /* noop */ }
      screen.classList.add('is-leader');
      await wait(2100);
      screen.classList.remove('is-leader');
    }
  }
  function leave() {
    inside = false;
    root!.dataset.scene = 'entry';
    stage.classList.remove('is-open');
    tk.classList.remove('is-torn');
    torn = false;
    entry.inert = false;
    theater.inert = true;
    cancelAnimationFrame(raf);
  }

  // ---------- 入口：半券をもぎる ----------
  const tk = document.getElementById('tk')!;
  const stub = document.getElementById('tk-stub')!;
  let torn = false;
  async function tear() {
    if (torn) return;
    torn = true;
    tk.classList.add('is-torn');
    await wait(600);
    location.hash = 'program';
  }
  document.getElementById('tk-tear')!.addEventListener('click', tear);
  let sx = 0, sy = 0, drag = false;
  stub.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    drag = true; sx = e.clientX; sy = e.clientY;
    stub.setPointerCapture(e.pointerId);
  });
  stub.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = Math.max(0, e.clientX - sx);
    stub.style.setProperty('--dx', `${dx}px`);
    stub.style.setProperty('--dy', `${(e.clientY - sy) * 0.4}px`);
    stub.style.setProperty('--rot', `${Math.min(14, dx / 10)}deg`);
    if (dx > 110) { drag = false; tear(); }
  });
  const release = () => {
    if (!drag) return;
    drag = false;
    for (const k of ['--dx', '--dy', '--rot']) stub.style.removeProperty(k);
  };
  stub.addEventListener('pointerup', release);
  stub.addEventListener('pointercancel', release);

  // ---------- スクリーン：リールと幕 ----------
  const cuts = () => [...(reels.get(reel)?.querySelectorAll<HTMLElement>('.cut') ?? [])];
  function setCut(i: number) {
    const list = cuts();
    cut = Math.max(0, Math.min(list.length - 1, i));
    list.forEach((c, k) => c.classList.toggle('is-on', k === cut));
    const ri = order.indexOf(reel);
    const film = list.length > 1;
    count.textContent = film ? (cut === 0 ? 'タイトル' : `第${cut}幕 / ${list.length - 1}`) : '';
    prev.disabled = ri <= 0 && cut === 0;
    next.disabled = ri === order.length - 1 && cut === list.length - 1;
    flicker = 1;
  }
  async function project(name: string, atEnd = false) {
    if (!reels.has(name)) name = 'program';
    if (name === reel) return;
    busy = true;
    if (reel) {
      // フィルムを掛け替えるあいだ、光が一瞬揺れて暗くなる
      screen.classList.add('is-swap');
      await wait(260);
    }
    reels.forEach((r, k) => { r.hidden = k !== name; });
    reel = name;
    setCut(atEnd ? Infinity : 0);
    if (name === 'record') ensureBand();
    screen.classList.remove('is-swap');
    busy = false;
  }
  const forward = () => {
    if (busy) return;
    if (cut < cuts().length - 1) return setCut(cut + 1);
    const ri = order.indexOf(reel);
    if (ri < order.length - 1) location.hash = order[ri + 1];
  };
  const back = () => {
    if (busy) return;
    if (cut > 0) return setCut(cut - 1);
    const ri = order.indexOf(reel);
    if (ri > 0) { backTo = true; location.hash = order[ri - 1]; }
  };
  let backTo = false;
  next.addEventListener('click', forward);
  prev.addEventListener('click', back);
  screen.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('a, button, canvas, .tip')) return;
    forward();
  });
  addEventListener('keydown', (e) => {
    if (!inside) return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'CANVAS') return; // 上映記録の点は矢印キーで選ぶ
    if (e.key === 'ArrowRight') { e.preventDefault(); forward(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
    else if (e.key === 'Escape') location.hash = 'program';
  });

  // ---------- 上映記録（58本の点）は初めて映すときに作る ----------
  let band: Band | null = null;
  function ensureBand() {
    requestAnimationFrame(() => {
      if (band) { band.resize(); return; }
      const c = document.getElementById('band-canvas') as HTMLCanvasElement | null;
      const tip = document.getElementById('tip');
      if (!c || !tip) return;
      band = new Band(c, tip, buildDots());
      band.setTime(RANGE_DAYS);
      band.setInteractive(true);
      band.resize();
      addEventListener('resize', () => { if (reel === 'record') band?.resize(); });
    });
  }

  // ---------- 映写の光（客席の後ろの映写窓からスクリーンへ） ----------
  const beam = document.getElementById('cn-beam') as HTMLCanvasElement;
  const bx = beam.getContext('2d')!;
  const motes = Array.from({ length: 160 }, () => ({ u: Math.random(), v: Math.random(), s: 0.4 + Math.random() * 1.3, p: Math.random() * 6.28 }));
  let raf = 0;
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
    const a = (0.085 + 0.015 * Math.sin(time / 70) * Math.sin(time / 23) + flicker * 0.06) * on;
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
      m.u += Math.sin(time / 900 + m.p) * 0.0004;
      const y = T + (oy - T) * m.v;
      const k = (y - T) / (oy - T);
      const x = L + (ox - L) * k + ((R + (ox - R) * k) - (L + (ox - L) * k)) * m.u;
      bx.fillStyle = `rgba(255,244,225,${(0.1 + 0.35 * (1 - k)) * on * (0.6 + 0.4 * Math.sin(time / 300 + m.p))})`;
      bx.fillRect(x, y, m.s, m.s);
    }
  }
  function loop(t: number) {
    drawBeam(t);
    if (inside && !isMotionOff() && !document.hidden) raf = requestAnimationFrame(loop);
  }
  function startBeam() {
    cancelAnimationFrame(raf);
    if (isMotionOff()) requestAnimationFrame(() => drawBeam(0));
    else raf = requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && inside) startBeam(); });
  addEventListener('resize', () => { if (inside) drawBeam(performance.now()); });

  // ---------- 演出オフ ----------
  const mbtn = document.getElementById('cn-motion')!;
  const syncM = (off: boolean) => mbtn.setAttribute('aria-pressed', String(off));
  syncM(isMotionOff());
  onMotion((off) => { syncM(off); if (inside) startBeam(); });
  mbtn.addEventListener('click', () => setMotionOff(!isMotionOff()));

  // ---------- URL のハッシュで決める ----------
  async function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (!h) { leave(); return; }
    const first = !inside;
    const atEnd = backTo;
    backTo = false;
    if (first) {
      await project(h);
      await enter();
    } else {
      await project(h, atEnd);
    }
  }
  addEventListener('hashchange', route);
  if (location.hash) route();
}
