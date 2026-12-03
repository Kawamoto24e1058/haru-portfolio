import { type Dot, RANGE_DAYS, dotDate, dotLabel, monthTicks } from './dots';
import { perf } from './perf';

/** 色は Canvas 要素の CSS 変数から読む（テープの上に描くため、背景に合わせて変えられる） */
let INK = '#14161A';
let SUB = '#5E635F';
let LINE = '#C9CCC9';
let ACCENT = '#1F3FD6';
const MONO = 'ui-monospace, Menlo, Consolas, monospace';

interface Placed { dot: Dot; x: number; y: number }

/**
 * 制作の帯。1つの Canvas 2D に、58個の点を時間軸に比例させて描く。
 * T（起点からの日数）までに作られた点だけが、右端のヘッドから左へ流れ出る。
 */
export class Band {
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private pad = 12;
  private r = 3;
  private placed: Placed[] = [];
  private ticks = monthTicks();
  private T = RANGE_DAYS;
  private interactive = false;
  private sel = -1;
  private pinned = false;
  private hideTimer = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private tip: HTMLElement,
    private dots: Dot[],
  ) {
    this.ctx = canvas.getContext('2d', { alpha: true })!;
    this.bind();
  }

  /** 大きさが変わったときに呼ぶ。描画倍率は品質レベルに合わせて最大2まで */
  resize() {
    const cs = getComputedStyle(this.canvas);
    const v = (n: string, d: string) => cs.getPropertyValue(n).trim() || d;
    INK = v('--dot', INK); SUB = v('--label', SUB); LINE = v('--rule', LINE); ACCENT = v('--head', ACCENT);
    const rect = this.canvas.getBoundingClientRect();
    this.w = Math.round(rect.width);
    this.h = Math.round(rect.height);
    const cap = [1, 1.5, 2][perf.quality];
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, cap));
    perf.dpr = dpr;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.r = this.w < 480 ? 2.6 : 3.2;
    this.pad = this.w < 480 ? 8 : 14;
    this.layout();
    this.draw();
  }

  private sx() { return (this.w - this.pad * 2) / RANGE_DAYS; }
  private headX() { return this.w - this.pad; }

  /** 重ならないように、点を段（レーン）に振り分ける */
  private layout() {
    const lanes = 5;
    const gap = this.r * 2 + 1.6;
    const top = 22;
    const step = Math.min(8, (this.h - top - 8) / (lanes - 1));
    const order = [2, 1, 3, 0, 4];
    const lastX = new Array(lanes).fill(-Infinity);
    const s = this.sx();
    this.placed = this.dots.map((dot) => {
      const x = this.pad + dot.day * s;
      let lane = order.find((l) => x - lastX[l] >= gap);
      if (lane === undefined) lane = order.reduce((a, b) => (lastX[b] < lastX[a] ? b : a), order[0]);
      lastX[lane] = x;
      return { dot, x, y: top + lane * step };
    });
  }

  setTime(T: number) { this.T = T; }

  setInteractive(on: boolean) {
    this.interactive = on;
    if (!on) this.hideTip(true);
    this.canvas.style.cursor = on ? 'crosshair' : 'pointer';
  }

  draw() {
    const { ctx, w, h } = this;
    if (!w) return;
    const s = this.sx();
    const off = (RANGE_DAYS - this.T) * s; // テープの送り量
    const head = this.headX();
    ctx.clearRect(0, 0, w, h);

    // テープの目盛り（品質が低いときは省く）
    if (perf.quality > 0) {
      ctx.fillStyle = LINE;
      const pitch = 6;
      const start = ((this.pad + off) % pitch) - pitch;
      for (let x = start; x < head; x += pitch) ctx.fillRect(Math.round(x), h - 6, 1, 3);
    }
    // 基準線
    ctx.fillStyle = LINE;
    ctx.fillRect(this.pad, 16, head - this.pad, 1);
    ctx.fillRect(this.pad, h - 9, head - this.pad, 1);

    // 月の目盛り
    ctx.font = `600 9px ${MONO}`;
    ctx.textBaseline = 'top';
    let lastRight = -Infinity;
    for (const t of this.ticks) {
      if (t.day > this.T) continue;
      const x = this.pad + t.day * s + off;
      if (x < this.pad - 1) continue;
      ctx.fillStyle = LINE;
      ctx.fillRect(Math.round(x), 12, 1, 5);
      if (x + 3 < lastRight + 3) continue; // 文字が重なるときは数字を省く
      ctx.fillStyle = SUB;
      ctx.fillText(t.label, Math.round(x) + 3, 3);
      lastRight = x + 3 + ctx.measureText(t.label).width;
    }

    // 点（再生中はすべて同じ形・同じ大きさ）
    ctx.fillStyle = INK;
    ctx.beginPath();
    for (const p of this.placed) {
      if (p.dot.day > this.T) break;
      const x = p.x + off;
      ctx.moveTo(x + this.r, p.y);
      ctx.arc(x, p.y, this.r, 0, Math.PI * 2);
    }
    ctx.fill();

    // 選択中の点（現在位置）
    if (this.sel >= 0 && this.interactive) {
      const p = this.placed[this.sel];
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, this.r + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = ACCENT;
      ctx.fillRect(Math.round(p.x), 17, 1, h - 26);
    }

    // ヘッド（現在位置）
    ctx.fillStyle = ACCENT;
    ctx.fillRect(head, 10, 2, h - 14);
    if (perf.quality === 2 && this.T < RANGE_DAYS) {
      const g = ctx.createLinearGradient(head - 24, 0, head, 0);
      g.addColorStop(0, 'rgba(31,63,214,0)');
      g.addColorStop(1, 'rgba(31,63,214,.12)');
      ctx.fillStyle = g;
      ctx.fillRect(head - 24, 17, 24, h - 26);
    }
  }

  /** T までに通過した点の数 */
  countAt(T: number) {
    let n = 0;
    for (const d of this.dots) if (d.day <= T) n++;
    return n;
  }

  // ---------- 操作 ----------
  private nearest(x: number, y: number, tol: number) {
    let best = -1;
    let bd = tol * tol;
    this.placed.forEach((p, i) => {
      const d = (p.x - x) ** 2 + ((p.y - y) * 0.6) ** 2;
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  private select(i: number, pin = false) {
    this.sel = i;
    this.pinned = pin;
    this.draw();
    if (i < 0) return this.hideTip(true);
    const { dot, x } = this.placed[i];
    const label = dotLabel(dot).replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
    const pos = `<span class="k">${i + 1} / ${this.placed.length}</span>`;
    this.tip.innerHTML = dot.url
      ? `<a href="${dot.url}" target="_blank" rel="noopener noreferrer">${label}<span aria-hidden="true"> ↗</span><span class="vh">（GitHub。新しいタブで開きます）</span></a>${pos}<time datetime="${dot.date}">${dotDate(dot)}</time>`
      : `<span>${label}</span>${pos}<time datetime="${dot.date}">${dotDate(dot)}</time>`;
    this.tip.hidden = false;
    const tw = this.tip.offsetWidth;
    const left = Math.max(0, Math.min(this.w - tw, x - 20));
    this.tip.style.left = `${left}px`;
    this.tip.style.setProperty('--tip-x', `${x - left}px`);
  }

  private hideTip(now = false) {
    clearTimeout(this.hideTimer);
    const go = () => { this.tip.hidden = true; this.sel = -1; this.pinned = false; this.draw(); };
    if (now) go(); else this.hideTimer = window.setTimeout(go, 280);
  }

  private bind() {
    const c = this.canvas;
    const local = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top] as const;
    };
    c.addEventListener('pointermove', (e) => {
      if (!this.interactive || e.pointerType === 'touch' || this.pinned) return;
      const [x, y] = local(e);
      const i = this.nearest(x, y, 12);
      if (i >= 0) { clearTimeout(this.hideTimer); if (i !== this.sel) this.select(i); }
      else if (this.sel >= 0) this.hideTip();
    });
    c.addEventListener('pointerleave', () => { if (!this.pinned && this.sel >= 0) this.hideTip(); });
    c.addEventListener('click', (e) => {
      if (!this.interactive) return;
      const [x, y] = local(e as PointerEvent);
      const i = this.nearest(x, y, e instanceof PointerEvent && e.pointerType === 'mouse' ? 12 : 18);
      if (i >= 0) this.select(i, true); else this.hideTip(true);
    });
    this.tip.addEventListener('pointerenter', () => clearTimeout(this.hideTimer));
    this.tip.addEventListener('pointerleave', () => { if (!this.pinned) this.hideTip(); });
    document.addEventListener('pointerdown', (e) => {
      if (this.pinned && !c.contains(e.target as Node) && !this.tip.contains(e.target as Node)) this.hideTip(true);
    });
    c.addEventListener('keydown', (e) => {
      if (!this.interactive) return;
      const n = this.placed.length;
      let i = this.sel;
      if (e.key === 'ArrowRight') i = i < 0 ? 0 : Math.min(n - 1, i + 1);
      else if (e.key === 'ArrowLeft') i = i < 0 ? n - 1 : Math.max(0, i - 1);
      else if (e.key === 'Home') i = 0;
      else if (e.key === 'End') i = n - 1;
      else if (e.key === 'Escape') { this.hideTip(true); return; }
      else if (e.key === 'Enter' && this.sel >= 0) {
        const url = this.placed[this.sel].dot.url;
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
        return;
      } else return;
      e.preventDefault();
      this.select(i, true);
    });
    c.addEventListener('blur', (e) => {
      if (!this.tip.contains(e.relatedTarget as Node)) this.hideTip();
    });
    this.tip.addEventListener('focusout', (e) => {
      if (e.relatedTarget !== c && !this.tip.contains(e.relatedTarget as Node)) this.hideTip();
    });
  }
}
