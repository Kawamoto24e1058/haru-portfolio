/**
 * 「サイトが出来上がっていく」演出。
 * 最初は設計図（方眼・点線の枠・要素名のラベル・灰色の仮の文字・×印の画像枠）で、
 * スクロールすると、そこから見出しが打たれ、文が入り、線が引かれ、部品が組み上がり、画面が現像される。
 * 一度できた所は、戻っても崩さない。演出オフでは、最初から完成した形で出す。
 *
 * 見た目は CSS 側。ここでは要素ごとの進み具合（--p: 0〜1）と段階（s1〜s3）だけを決める。
 * セレクタは CSS（main.css の「出来上がっていく」）と揃えること。
 */
import { isMotionOff, onMotion } from './motion';

const HEAD = '.hero-h, .sec-h, .case-h, .card-t, .cs-h, .skill-a, .step-t, .fix-t, .split-h';
const TEXT = '.hero-who, .hero-roles, .hero-sub, .hero-note, .sec-no, .sec-lead, .card-no, .card-lead, .card-more, .flow dd, .skill-what, .skill-proof dd, .step p, .cs p, .case-lead, .case-trigger p, .pin-list li, .pinned-h, .more-t, .more-d, .me-body p, .me-kv dd, .voice, .band-hint, .how-note, .split li, .contact-sub';
const BOX = '.proof, .card, .skill, .step, .hero-cta, .chips, .fix, .me-kv, .more-row, .case-cta, .split-col, .band, .case-trigger, .contact-mail';
const IMG = '.card-img, .hero-art, .pinned-img, .extra';
const LINE = '.card-a, .flow > div, .skill-proof > div, .me-kv > div';

interface Item { el: HTMLElement; p: number; shown: number; intro: number; stage: number }

/** 見出しを1文字ずつに分ける。読み上げは見出し全体の aria-label で行う */
function split(h: HTMLElement) {
  h.setAttribute('aria-label', [...h.childNodes].map((n) => (n.textContent ?? '').trim()).filter(Boolean).join(' '));
  let i = 0;
  const walk = (n: Node) => {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        for (const ch of c.textContent ?? '') {
          if (/\s/.test(ch)) { frag.append(ch); continue; }
          const s = document.createElement('span');
          s.className = 'ch';
          s.textContent = ch;
          s.setAttribute('aria-hidden', 'true');
          s.style.setProperty('--i', String(i++));
          frag.append(s);
        }
        c.replaceWith(frag);
      } else if (c instanceof HTMLElement) walk(c); // 手書きの線（SVG）は分けない
    }
  };
  walk(h);
  h.style.setProperty('--n', String(Math.max(i, 1)));
  h.dataset.split = '';
}

/** 開発者ツールのような要素名のラベル（例：ul.proof ×3、img 1200×750） */
function label(el: HTMLElement) {
  const img = el.querySelector('img');
  if (el.matches(IMG) && img) return `img ${img.getAttribute('width')}×${img.getAttribute('height')}`;
  const cls = [...el.classList].find((c) => !/^(reveal|in|s\d|is-|vt-)/.test(c));
  const kids = el.matches('ul, ol, dl') ? ` ×${el.children.length}` : '';
  return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}${kids}`;
}

const SECTION_NAME: Record<string, string> = {
  hero: '最初の画面', work: '代表作', can: 'できること', how: '進め方', me: '人となり', more: 'ほかの作品', contact: '連絡先',
};

export function initBuild() {
  const root = document.documentElement;
  if (!root.classList.contains('building')) return;
  root.classList.add('build-on'); // 読み込みに失敗したときの保険（index.html）を止める

  document.querySelectorAll<HTMLElement>(HEAD).forEach(split);
  document.querySelectorAll<HTMLElement>(`${BOX}, ${IMG}`).forEach((el) => { el.dataset.bl = label(el); });

  const items: Item[] = [...document.querySelectorAll<HTMLElement>([HEAD, TEXT, BOX, IMG, LINE].join(','))]
    .map((el) => ({ el, p: 0, shown: -1, intro: 0, stage: 0 }));

  // 進み具合を表示する小さな札
  const hud = document.createElement('div');
  hud.className = 'build-hud';
  hud.setAttribute('aria-hidden', 'true');
  hud.innerHTML = '<span class="bh-k">BUILD</span><span class="bh-n">0%</span><span class="bh-bar"><i></i></span><span class="bh-s"></span>';
  document.body.append(hud);
  const hudN = hud.querySelector<HTMLElement>('.bh-n')!;
  const hudBar = hud.querySelector<HTMLElement>('.bh-bar i')!;
  const hudS = hud.querySelector<HTMLElement>('.bh-s')!;
  const sections = [...document.querySelectorAll<HTMLElement>('main section[id], main .case')];

  const write = (it: Item) => {
    if (Math.abs(it.p - it.shown) < 0.002 && it.p < 1) return;
    it.shown = it.p;
    it.el.style.setProperty('--p', it.p.toFixed(3));
    const st = it.p >= 0.98 ? 3 : it.p >= 0.45 ? 2 : it.p > 0.001 ? 1 : 0;
    if (st !== it.stage) {
      it.el.classList.toggle('s1', st >= 1);
      it.el.classList.toggle('s2', st >= 2);
      it.el.classList.toggle('s3', st >= 3);
      it.stage = st;
    }
  };

  let done = false;
  const finishAll = () => {
    for (const it of items) { it.p = 1; write(it); }
    root.style.setProperty('--P', '1');
    root.classList.add('built');
    done = true;
  };
  if (isMotionOff()) { finishAll(); return; }
  onMotion((off) => { if (off && !done) finishAll(); });

  // 最初から見えている所は、読み込み後に順番に組み上げる
  const t0 = performance.now() + 350;
  let k = 0;
  const vh0 = innerHeight;
  for (const it of items) {
    const r = it.el.getBoundingClientRect();
    if (r.top < vh0 * 0.92 && r.bottom > 0) it.intro = t0 + k++ * 70;
  }

  let last = performance.now();
  let raf = 0;
  const frame = (now: number) => {
    raf = 0;
    const dt = Math.min(now - last, 64);
    last = now;
    const vh = innerHeight;
    const atEnd = scrollY + vh >= document.documentElement.scrollHeight - 4;
    // 読み取りをまとめてから書き込む（レイアウトのやり直しを防ぐ）
    const targets = items.map((it) => {
      if (it.p >= 1) return 1;
      if (it.intro) return Math.min(1, Math.max(0, (now - it.intro) / 1300));
      const top = it.el.getBoundingClientRect().top;
      if (atEnd) return 1;
      return Math.min(1, Math.max(0, (vh * 0.95 - top) / (vh * 0.42)));
    });
    let sum = 0;
    let pending = false;
    items.forEach((it, i) => {
      const tg = targets[i];
      // 一気に飛んでも、最低 0.6 秒かけて組み上がる
      if (tg > it.p) it.p = it.intro ? tg : Math.min(tg, it.p + dt / 600);
      if (it.p < 1) pending = true;
      write(it);
      sum += it.p;
    });
    const P = sum / items.length;
    root.style.setProperty('--P', P.toFixed(3));
    const pct = Math.floor(P * 100);
    hudN.textContent = `${pct}%`;
    hudBar.style.setProperty('--w', P.toFixed(3));
    const mid = vh * 0.5;
    const cur = sections.find((s) => { const r = s.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
    const name = cur ? (SECTION_NAME[cur.id] ?? cur.querySelector('h1')?.getAttribute('aria-label') ?? '') : '';
    hudS.textContent = pending ? (name ? `${name}を組み立て中` : '組み立て中') : '完成';
    if (!pending) {
      root.classList.add('built');
      done = true;
      setTimeout(() => hud.classList.add('is-done'), 1600);
      return;
    }
    // 自動で組み上げる途中か、見えている所に未完成があれば、次のフレームも回す
    if (items.some((it, i) => it.p < targets[i] || (it.intro && it.p < 1))) raf = requestAnimationFrame(frame);
    else hudS.textContent = '↓ スクロールすると、続きが組み上がります';
  };
  const kick = () => { if (!raf && !done) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  addEventListener('scroll', kick, { passive: true });
  addEventListener('resize', kick);
  kick();
}
