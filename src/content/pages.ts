/**
 * テープを入れ替えて見るサイト。各画面の HTML をビルド時に作る（vite.config.ts から呼ぶ）。
 *   /            デッキとテープの棚（最初は「58本の記録」が入っていて、自動で再生）
 *   /tapes/<id>/ テープを入れたあとの画面（配信アプリで、そのテープの中身を再生）
 */
import { buildDots, dotLabel } from '../lib/dots';
import { type Track, deepTracks, process, profile, site, tracks } from './data';

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** "TODO:" で始まる値は、画面上でダミーと分かる目印を付ける */
export const text = (s: string) =>
  s.startsWith('TODO:') ? `<mark class="todo">［要入力］${esc(s.slice(5))}</mark>` : esc(s);

const NEW_TAB = '<span class="vh">（新しいタブで開きます）</span>';
const ext = (href: string, label: string, cls = '') =>
  `<a${cls ? ` class="${cls}"` : ''} href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}<span class="arrow" aria-hidden="true">↗</span>${NEW_TAB}</a>`;

export interface Page {
  path: string;
  slug: string;
  scene: 'deck' | 'app';
  title: string;
  description: string;
  main: string;
}

// =========================================================
// テープの棚（10本）
// =========================================================
type Kind = 'log' | 'a' | 'b' | 'me';
interface Tape { slug: string; id: string; label: string; sub: string; kind: Kind; disabled?: string }

const short = (s: string, n = 20) => (s.startsWith('TODO:') ? '' : s.length > n ? s.slice(0, n - 1) + '…' : s);

export const TAPES: Tape[] = [
  { slug: 'all', id: '58', label: '58本の記録', sub: '2025.12 – 2026.11', kind: 'log' },
  ...tracks.map((t): Tape => ({
    slug: t.slug ?? '', id: t.id, label: t.title, kind: t.side === 'A' ? 'a' : 'b',
    sub: t.plain ? '掲載許可を確認中' : t.made ? `形になるまで ${t.made}` : short(t.lead),
    disabled: t.plain ? '依頼主の掲載許可を確認中のため、まだ再生できません' : undefined,
  })),
  { slug: 'demo', id: 'ME', label: 'デモテープ', sub: '人となり・スキル', kind: 'me' },
  { slug: 'rec', id: 'REC', label: '録音の記録', sub: '作り方・AIとの分担', kind: 'me' },
  { slug: 'letter', id: '♪', label: 'あなたへ', sub: 'お礼と連絡先', kind: 'me' },
];
const tapePath = (slug: string) => `/tapes/${slug}/`;

function spine(t: Tape, current = '') {
  const data = `data-tape="${t.slug}" data-l1="${esc(t.label)}" data-l2="${esc(t.sub)}" data-side="${esc(t.id)}"`;
  const inner = `<span class="sp-id" aria-hidden="true">${esc(t.id)}</span><span class="sp-t">${esc(t.label)}</span><span class="sp-s">${esc(t.sub)}</span>`;
  if (t.disabled) return `<li><span class="spine spine-${t.kind} spine-off" title="${esc(t.disabled)}">${inner}<span class="vh">（${esc(t.disabled)}）</span></span></li>`;
  return `<li><a class="spine spine-${t.kind}" href="${tapePath(t.slug)}" ${data}${current === t.slug ? ' aria-current="page"' : ''}>${inner}</a></li>`;
}

/** カセットのアートワーク。label を入れ替えると、別のテープになる */
let artN = 0;
function cassette(line1: string, line2: string, side: string, live = false) {
  const id = `cw${artN++}`;
  const ids = (n: string) => (live ? ` id="${n}"` : '');
  return `<svg class="cassette" viewBox="0 0 360 228" aria-hidden="true">
    <defs><clipPath id="${id}"><rect x="92" y="96" width="176" height="52" rx="8"/></clipPath></defs>
    <rect class="c-shell" x="1.5" y="1.5" width="357" height="225" rx="10"/>
    <rect class="c-label" x="20" y="16" width="320" height="140" rx="5"/>
    <rect class="c-stripe" x="20" y="16" width="320" height="20"/>
    <text class="c-side" x="326" y="31" text-anchor="end"${ids('lbl-side')}>${esc(side)}</text>
    <text class="c-l1" x="36" y="66"${ids('lbl-1')}>${esc(line1)}</text>
    <text class="c-l2" x="36" y="90"${ids('lbl-2')}>${esc(line2)}</text>
    <rect class="c-win" x="92" y="96" width="176" height="52" rx="8"/>
    <g clip-path="url(#${id})">
      <circle class="c-pack"${ids('pack-l')} cx="140" cy="122" r="${live ? 13 : 30}"/>
      <circle class="c-pack"${ids('pack-r')} cx="220" cy="122" r="${live ? 34 : 20}"/>
    </g>
    <g class="c-hub"${ids('hub-l')}><circle cx="140" cy="122" r="10"/><path d="M140 113.5v4M140 126.5v4M131.5 122h4M144.5 122h4"/></g>
    <g class="c-hub"${ids('hub-r')}><circle cx="220" cy="122" r="10"/><path d="M220 113.5v4M220 126.5v4M211.5 122h4M224.5 122h4"/></g>
    <rect class="c-win-edge" x="92" y="96" width="176" height="52" rx="8"/>
    <path class="c-bottom" d="M66 226.5 92 178h176l26 48.5"/>
    <circle class="c-hole" cx="112" cy="204" r="7"/><circle class="c-hole" cx="248" cy="204" r="7"/>
    <rect class="c-hole" x="150" y="196" width="10" height="10" rx="1.5"/><rect class="c-hole" x="200" y="196" width="10" height="10" rx="1.5"/>
    <g class="c-screw"><circle cx="24" cy="206" r="5"/><path d="M21 206h6"/></g>
    <g class="c-screw"><circle cx="336" cy="206" r="5"/><path d="M333 206h6"/></g>
  </svg>`;
}

// =========================================================
// デッキと棚（/）
// =========================================================
function deck(): Page {
  const main = `
  <section class="deckpage" id="tape" aria-labelledby="deck-h">
    <h1 class="vh" id="deck-h">${esc(site.name)}のミックステープ。${esc(site.catch)}</h1>
    <div class="unit deck" id="deck">
      <span class="screw tl" aria-hidden="true"></span><span class="screw tr" aria-hidden="true"></span>
      <span class="screw bl" aria-hidden="true"></span><span class="screw br" aria-hidden="true"></span>
      <div class="deck-plate" aria-hidden="true"><span>HH-58</span><span>CASSETTE DECK</span></div>
      <div class="slot">
        <div class="slot-tape" id="slot-tape">
          ${cassette('思いついたら、まず動くものにする。', `${site.name} ・ 58本の記録`, '58', true)}
          <p class="sticker" id="landing"><span>約11か月で</span><b>58</b><span>本</span></p>
        </div>
      </div>
      <div class="band" id="band">
        <canvas id="band-canvas" tabindex="0" role="img" aria-label="テープ。58本の制作物を、作った日の順に並べたもの。左右の矢印キーで1本ずつ選べます。" aria-describedby="band-help"></canvas>
        <div class="tip" id="tip" aria-live="polite" hidden></div>
      </div>
      <p class="band-legend" id="band-help"><span class="legend-dot" aria-hidden="true"></span>点1つ＝1本の制作物。左から右へ、作った日の順。</p>
      <div class="ctrl">
        <button type="button" class="play" id="play-btn"><span class="play-ico" aria-hidden="true"></span><span class="play-txt">再生</span></button>
        <div class="counter" aria-hidden="true"><span class="counter-lbl">COUNT</span><span class="counter-num" id="counter">000</span></div>
      </div>
      <p class="ctrl-hint" id="ctrl-hint">押すと、約11か月の制作を8秒で再生します</p>
      <p class="deck-cap" id="tape-cap">${esc(site.statNote)}</p>
    </div>

    <div class="shelf" aria-labelledby="shelf-h">
      <h2 class="shelf-h" id="shelf-h">テープの棚</h2>
      <p class="shelf-p">テープを押すと、デッキに入って中身が開きます。</p>
      <ol class="spines">${TAPES.map((t) => spine(t)).join('')}</ol>
    </div>
  </section>`;
  return { path: '/', slug: 'deck', scene: 'deck', title: site.title, description: `${site.catch}${site.stat}。${site.name}のポートフォリオ。`, main };
}

// =========================================================
// テープを入れたあと（配信アプリ）
// =========================================================
function app(t: Tape, content: string, opts: { kind: string; title?: string; meta?: string; actions?: string } ) {
  return `
  <div class="app">
    <header class="app-bar">
      <a class="eject" href="/" data-eject><span class="eject-ico" aria-hidden="true">⏏</span>取り出す</a>
      <p class="app-now"><span class="app-now-l">NOW PLAYING</span><span class="app-now-t">${esc(t.id)} ${esc(t.label)}</span></p>
    </header>
    <div class="app-main">
      <header class="hero">
        <div class="hero-art">${cassette(t.label, t.sub, t.id)}</div>
        <div class="hero-txt">
          <p class="hero-kind">${esc(opts.kind)}</p>
          <h1 class="hero-h">${esc(opts.title ?? t.label)}</h1>
          ${opts.meta ?? ''}
          ${opts.actions ? `<p class="hero-actions">${opts.actions}</p>` : ''}
        </div>
      </header>
      ${content}
      ${nextTape(t)}
    </div>
  </div>`;
}

function nextTape(t: Tape) {
  const list = TAPES.filter((x) => !x.disabled);
  const i = list.findIndex((x) => x.slug === t.slug);
  const n = list[(i + 1) % list.length];
  return `<p class="next"><a href="${tapePath(n.slug)}" data-tape="${n.slug}" data-l1="${esc(n.label)}" data-l2="${esc(n.sub)}" data-side="${esc(n.id)}">次のテープ：${esc(n.id)} ${esc(n.label)} ›</a></p>`;
}

function linkItem(l: { label: string; href: string; note?: string }) {
  if (l.href === 'PREPARING')
    return `<li><span class="link-preparing"><span class="lamp" aria-hidden="true"></span>${esc(l.label)}：準備中（修正中のため、公開までお待ちください）</span></li>`;
  if (l.href.startsWith('TODO:')) return `<li>${esc(l.label)}：${text(l.href)}</li>`;
  return `<li>${ext(l.href, esc(l.label))}</li>`;
}

function trackTape(tr: Track): Page {
  const t = TAPES.find((x) => x.slug === tr.slug)!;
  const playLink = tr.links.find((l) => !l.href.includes('github.com') && l.href.startsWith('http'));
  const other = tr.links.filter((l) => l !== playLink);
  const shots = (tr.shots ?? [])
    .map((s, k) => `<figure class="shot${s.tall ? ' shot-tall' : ''}"><img src="${s.src}" alt="${esc(s.alt)}" width="${s.w}" height="${s.h}" ${k === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></figure>`)
    .join('');
  const sections = tr.sections ?? [];
  const content = `
    ${tr.made ? `<p class="made"><span class="made-l">形になるまで</span><span class="made-v">${esc(tr.made)}</span><span class="made-n">${esc(tr.madeNote ?? '')}</span></p>` : ''}
    ${shots ? `<div class="shots${(tr.shots ?? []).some((s) => s.tall) ? ' shots-2' : ''}">${shots}</div>` : ''}
    ${sections.length ? `
    <nav class="roles" aria-label="観点ごとに読む"><span class="roles-l">観点ごとに読む</span>${sections.map((s) => `<a href="#${s.key}">${esc(s.role)}</a>`).join('')}</nav>
    <h2 class="sub-h">ライナーノーツ</h2>
    <div class="liner">${sections.map((s) => `
      <section class="note" id="${s.key}" aria-labelledby="${s.key}-h">
        <h3 class="note-h" id="${s.key}-h">${esc(s.title)}<span class="role">${esc(s.role)}</span></h3>
        ${s.body.map((p) => `<p>${text(p)}</p>`).join('')}
      </section>`).join('')}
    </div>` : tr.note ? `<div class="liner"><section class="note"><p>${esc(tr.note)}</p></section></div>` : ''}
    ${tr.tech.length ? `<h2 class="sub-h" id="tech">クレジット</h2><ul class="chips">${tr.tech.map((x) => `<li>${text(x)}</li>`).join('')}</ul>` : ''}
    ${other.length ? `<ul class="links">${other.map(linkItem).join('')}</ul>` : ''}`;
  const badges = tr.badges.length ? `<ul class="badges" aria-label="区分">${tr.badges.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : '';
  const actions = playLink
    ? `<a class="btn-play" href="${esc(playLink.href)}" target="_blank" rel="noopener noreferrer"><span class="btn-play-ico" aria-hidden="true"></span>実物を開く${NEW_TAB}</a>${playLink.note ? `<span class="play-note">${esc(playLink.note)}</span>` : ''}`
    : '';
  return {
    path: tapePath(t.slug), slug: t.slug, scene: 'app', title: `${tr.id} ${tr.title} ― ${site.name}`, description: tr.lead.startsWith('TODO:') ? tr.title : tr.lead,
    main: app(t, content, { kind: `${tr.side}面「${tr.side === 'A' ? '使われたもの' : '試したもの'}」・ ${tr.id}`, title: tr.title, meta: `<p class="hero-meta">${text(tr.lead)}</p>${badges}`, actions }),
  };
}

function allTape(): Page {
  const t = TAPES[0];
  const dots = buildDots();
  const months = new Map<string, typeof dots>();
  for (const d of dots) months.set(d.date.slice(0, 7), [...(months.get(d.date.slice(0, 7)) ?? []), d]);
  // リポジトリ名と、テープ（曲）の対応。確認できたものだけ
  const REPO: Record<string, string> = { 'hand-chess': 'hand-chess', 'rakugaki-battle': 'rakugaki', 'kaku-shogi': 'kaku-shogi' };
  const toTape = new Map(Object.entries(REPO).map(([repo, slug]) => [repo, tracks.find((x) => x.slug === slug)!]));
  let n = 0;
  const groups = [...months.entries()].map(([k, ds]) => {
    const [y, m] = k.split('-').map(Number);
    return `<h2 class="side-h">${y}年${m}月<span class="side-n">${ds.length}本</span></h2><ol class="rows">${ds.map((d) => {
      n++;
      const label = esc(dotLabel(d));
      const tr = d.name ? toTape.get(d.name) : undefined;
      const name = d.url ? ext(d.url, label) : `<span class="muted">${label}</span>`;
      return `<li class="row"><span class="row-no" aria-hidden="true">${n}</span><span class="row-t">${name}${tr ? ` <a class="row-tag" href="${tapePath(tr.slug!)}">${tr.id} のテープ</a>` : ''}</span><time class="row-time" datetime="${d.date}">${d.date.slice(5).replace('-', '/')}${d.approx ? '頃' : ''}</time></li>`;
    }).join('')}</ol>`;
  }).join('');
  const content = `<p class="app-note">「非公開扱い」は、取引先や依頼主などの許可を確認中のため、名前を伏せています。「頃」の付いた日付は、おおよその作成日です。</p>${groups}`;
  return { path: tapePath('all'), slug: 'all', scene: 'app', title: `58本の記録 ― ${site.name}`, description: '約11か月で作った58本の一覧。', main: app(t, content, { kind: 'ディスコグラフィ', meta: `<p class="hero-meta">${esc(site.statNote)}</p>` }) };
}

function demoTape(): Page {
  const t = TAPES.find((x) => x.slug === 'demo')!;
  const credits = new Map<string, Track[]>();
  for (const tr of deepTracks) for (const x of tr.tech) credits.set(x, [...(credits.get(x) ?? []), tr]);
  const content = `
    <h2 class="sub-h">プロフィール</h2>
    <div class="bio">${profile.body.map((p) => `<p>${esc(p)}</p>`).join('')}<p>周りからは、${profile.said.map((s) => `<q>${esc(s)}</q>`).join('、')}と言われます。</p></div>
    <h2 class="sub-h">クレジット（スキル）</h2>
    <p class="app-note">使った技術と、使った曲のテープです。</p>
    <ul class="credits">${[...credits.entries()].map(([x, ts]) => `<li><span class="cr-t">${text(x)}</span><span class="cr-in">${ts.map((tr) => `<a href="${tapePath(tr.slug!)}#tech">${tr.id} ${esc(tr.title)}</a>`).join('')}</span></li>`).join('')}</ul>
    <h2 class="sub-h">よく聴くもの（趣味）</h2>
    <ul class="chips">${profile.likes.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
  return { path: tapePath('demo'), slug: 'demo', scene: 'app', title: `デモテープ ― ${site.name}`, description: `${site.name}の人となりとスキル。`,
    main: app(t, content, { kind: 'デモテープ（アーティスト）', title: site.name, meta: `<p class="hero-meta">${esc(site.affiliation)}</p><p class="hero-catch">${esc(profile.headline)}</p>` }) };
}

function recTape(): Page {
  const t = TAPES.find((x) => x.slug === 'rec')!;
  const [ai, me] = process.ai;
  const content = `
    <ol class="steps">${process.steps.map((s) => `<li><span class="step-no">STEP ${s.no}</span><h2 class="step-h">${esc(s.title)}</h2><p>${esc(s.body)}</p></li>`).join('')}</ol>
    <h2 class="sub-h">AIと自分の分担</h2>
    <div class="channels">
      <div class="ch"><p class="ch-h"><span class="ch-tag">L</span>${esc(ai.who)}</p><ul>${ai.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div class="ch ch-me"><p class="ch-h"><span class="ch-tag">R</span>${esc(me.who)}</p><ul>${me.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    </div>
    <p class="app-note">${esc(process.tools)}${esc(process.rule)}</p>
    <p class="meta-note">${esc(process.meta)}</p>`;
  return { path: tapePath('rec'), slug: 'rec', scene: 'app', title: `録音の記録 ― ${site.name}`, description: '着想から動くまでの進め方と、AIとの役割分担。',
    main: app(t, content, { kind: '録音の記録（作り方）', title: '着想から、動くまで', meta: '<p class="hero-meta">思いついてから最初に動くものができるまで、4つの手順で進めます。</p>' }) };
}

function letterTape(): Page {
  const t = TAPES.find((x) => x.slug === 'letter')!;
  const content = `
    <div class="letter">
      <p>最後まで聴いてくださり、ありがとうございます。気になる曲があれば、お気軽にご連絡ください。</p>
      <dl class="kv">
        <div><dt>メール</dt><dd>${text(site.email)}</dd></div>
        <div><dt>GitHub</dt><dd>${ext(site.github, 'Kawamoto24e1058')}</dd></div>
      </dl>
      <p class="sign">${esc(site.name)}</p>
    </div>
    <p class="app-note">Font: Zen Kaku Gothic New（<a href="/fonts/OFL.txt">SIL Open Font License 1.1</a>）。このサイトは、外部への通信をしません。© 2026 ${esc(site.name)}</p>`;
  return { path: tapePath('letter'), slug: 'letter', scene: 'app', title: `あなたへ ― ${site.name}`, description: 'お礼と連絡先。',
    main: app(t, content, { kind: '最後のテープ', title: 'このテープを、あなたへ' }) };
}

export function pages(): Page[] {
  artN = 0;
  return [
    deck(), allTape(),
    ...tracks.filter((x) => x.slug && !x.plain).map(trackTape),
    demoTape(), recTape(), letterTape(),
  ];
}

/** シェル（index.html）に、ページの中身を差し込む */
export function fill(shell: string, p: Page): string {
  const shelf = p.scene === 'app'
    ? `<nav class="minishelf" aria-label="テープの棚"><ol class="spines spines-mini">${TAPES.map((t) => spine(t, p.slug)).join('')}</ol></nav>`
    : '';
  return shell
    .replaceAll('%TITLE%', esc(p.title))
    .replaceAll('%DESC%', esc(p.description))
    .replace('%PAGE%', p.slug)
    .replace('%SCENE%', p.scene)
    .replace('<!--@shelf-->', shelf)
    .replace('<!--@main-->', p.main);
}
