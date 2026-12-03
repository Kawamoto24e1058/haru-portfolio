/**
 * 各ページの HTML をビルド時に作る（vite.config.ts から呼ぶ）。
 * ブラウザ側の JavaScript は、演出と操作だけを担当する。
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
  `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}<span class="arrow" aria-hidden="true">↗</span>${NEW_TAB}</a>`;

export interface Page {
  path: string;
  key: 'home' | 'track' | 'artist' | 'discography';
  title: string;
  description: string;
  main: string;
  /** 再生バーに出す */
  now: string;
  counter: string;
}

// ---------- 曲順（サイト全体を1本のテープとして、前後に移動できる） ----------
const order: { path: string; label: string }[] = [
  { path: '/', label: 'ホーム（曲目）' },
  ...deepTracks.map((t) => ({ path: `/tracks/${t.slug}/`, label: `${t.id} ${t.title}` })),
  { path: '/artist/', label: 'アーティスト' },
  { path: '/discography/', label: '全58本' },
];

// ---------- 共通部品 ----------
function badges(t: Track) {
  return t.badges.length ? `<ul class="badges" aria-label="区分">${t.badges.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : '';
}

function linkItem(l: { label: string; href: string; note?: string }) {
  if (l.href === 'PREPARING')
    return `<li><span class="link-preparing"><span class="lamp" aria-hidden="true"></span>${esc(l.label)}：準備中（修正中のため、公開までお待ちください）</span></li>`;
  if (l.href.startsWith('TODO:')) return `<li>${esc(l.label)}：${text(l.href)}</li>`;
  return `<li>${ext(l.href, esc(l.label))}${l.note ? `<span class="link-note">${esc(l.note)}</span>` : ''}</li>`;
}

function trackRow(t: Track) {
  const idl = t.id.toLowerCase();
  const body = `
      <span class="tr-no" aria-hidden="true">${t.id}</span>
      <span class="tr-main">
        <span class="tr-title" id="tr-${idl}"><span class="vh">${t.id} </span>${esc(t.title)}</span>
        <span class="tr-lead">${text(t.lead)}</span>
        ${t.note ? `<span class="tr-note">${esc(t.note)}</span>` : ''}
      </span>
      <span class="tr-time">${t.made ? `<span class="tr-time-lbl">形になるまで</span><span class="tr-time-v">${esc(t.made)}</span>` : ''}</span>`;
  if (t.slug)
    return `<li class="tr tr-deep"><a class="tr-row" href="/tracks/${t.slug}/">${body}<span class="tr-go" aria-hidden="true">›</span></a></li>`;
  const links = t.links.length ? `<ul class="tr-links">${t.links.map(linkItem).join('')}</ul>` : '';
  return `<li class="tr${t.plain ? ' tr-plain' : ''}"><div class="tr-row">${body}<span class="tr-go" aria-hidden="true"></span></div>${links}</li>`;
}

function contact() {
  return `
  <section class="block contact" id="contact" aria-labelledby="contact-h">
    <h2 class="block-h" id="contact-h">このテープを、あなたへ</h2>
    <p class="block-txt">最後まで聴いてくださり、ありがとうございます。気になる曲があれば、お気軽にご連絡ください。</p>
    <dl class="kv">
      <div><dt>メール</dt><dd>${text(site.email)}</dd></div>
      <div><dt>GitHub</dt><dd>${ext(site.github, 'Kawamoto24e1058')}</dd></div>
    </dl>
  </section>`;
}

// ---------- ホーム（アルバム） ----------
function home(): Page {
  const side = (s: 'A' | 'B') => tracks.filter((t) => t.side === s).map(trackRow).join('');
  const main = `
  <section class="album" id="top" aria-labelledby="album-h">
    <div class="album-jacket">
      ${deck()}
    </div>
    <div class="album-info">
      <p class="eyebrow">MIXTAPE ・ 全7曲</p>
      <h1 class="album-h" id="album-h">${esc(site.catch).replace('、', '、<wbr>')}</h1>
      <p class="album-artist"><a href="/artist/">${esc(site.name)}</a><span class="sep" aria-hidden="true">・</span><span>${esc(site.affiliation)}</span></p>
      <div class="landing" id="landing">
        <p class="stamp"><span class="stamp-in">約11か月で<b>58</b>本</span></p>
        <p class="stamp-cap">${esc(site.statNote)}<a href="/discography/">全58本を見る</a></p>
      </div>
      <p class="album-intro">${text(profile.intro)}</p>
    </div>
  </section>

  <section class="block" id="tracks" aria-labelledby="tracks-h">
    <h2 class="block-h" id="tracks-h">曲目</h2>
    <p class="block-txt">作品を「曲」として並べています。<span class="chip-i">›</span> の付いた曲は、詳しいライナーノーツがあります。</p>
    <h3 class="side-h"><span class="side-tag">A面</span>使われたもの</h3>
    <ol class="tracklist">${side('A')}</ol>
    <h3 class="side-h"><span class="side-tag">B面</span>試したもの</h3>
    <ol class="tracklist">${side('B')}</ol>
  </section>

  <section class="block artist-teaser" aria-labelledby="teaser-h">
    <h2 class="block-h" id="teaser-h">アーティスト</h2>
    <p class="teaser-catch">${esc(profile.headline)}</p>
    <p class="block-txt">${esc(profile.body[0])}</p>
    <p><a class="btn btn-ghost" href="/artist/">人となり・スキル・作り方を見る<span aria-hidden="true"> ›</span></a></p>
  </section>
  ${contact()}`;
  return { path: '/', key: 'home', title: site.title, description: `${site.catch}${site.stat}。${site.name}のポートフォリオ。`, main, now: 'ミックステープ 全7曲', counter: '058' };
}

/** カセットデッキ（ホームの開幕と、全58本のページで使う） */
export function deck(withCtrl = true) {
  return `
    <div class="unit deck" id="deck">
      <span class="screw tl" aria-hidden="true"></span><span class="screw tr" aria-hidden="true"></span>
      <span class="screw bl" aria-hidden="true"></span><span class="screw br" aria-hidden="true"></span>
      <div class="deck-plate" aria-hidden="true"><span>HH-58</span><span>2025.12 — 2026.11</span></div>
      <div class="cassette-bay">
        <svg class="cassette" viewBox="0 0 360 228" role="img" aria-label="カセットテープ。約11か月の制作を、1本のテープとして表したもの。">
          <defs><clipPath id="win"><rect x="92" y="70" width="176" height="62" rx="8"/></clipPath></defs>
          <rect class="c-shell" x="1.5" y="1.5" width="357" height="225" rx="8"/>
          <rect class="c-face" x="14" y="14" width="332" height="150" rx="5"/>
          <rect class="c-band" x="24" y="22" width="312" height="22" rx="2"/>
          <text class="c-txt" x="34" y="37.5">MIXTAPE</text>
          <text class="c-txt c-num" x="112" y="37.5">58 TRACKS</text>
          <text class="c-side" x="316" y="38" text-anchor="middle">A</text>
          <text class="c-hand" x="34" y="62">川本 晴春 ・ 2025.12 – 2026.11</text>
          <rect class="c-win" x="92" y="70" width="176" height="62" rx="8"/>
          <g clip-path="url(#win)">
            <circle class="c-pack" id="pack-l" cx="140" cy="101" r="14"/>
            <circle class="c-pack" id="pack-r" cx="220" cy="101" r="36"/>
          </g>
          <g class="c-hub" id="hub-l"><circle cx="140" cy="101" r="11"/><path d="M140 91.5v4M140 106.5v4M130.5 101h4M145.5 101h4M133.3 94.3l2.8 2.8M143.9 104.9l2.8 2.8M146.7 94.3l-2.8 2.8M136.1 104.9l-2.8 2.8"/></g>
          <g class="c-hub" id="hub-r"><circle cx="220" cy="101" r="11"/><path d="M220 91.5v4M220 106.5v4M210.5 101h4M225.5 101h4M213.3 94.3l2.8 2.8M223.9 104.9l2.8 2.8M226.7 94.3l-2.8 2.8M216.1 104.9l-2.8 2.8"/></g>
          <rect class="c-win-edge" x="92" y="70" width="176" height="62" rx="8"/>
          <path class="c-bottom" d="M66 226.5 92 176h176l26 50.5"/>
          <circle class="c-hole" cx="112" cy="204" r="7"/><circle class="c-hole" cx="248" cy="204" r="7"/>
          <rect class="c-hole" x="150" y="196" width="10" height="10" rx="1.5"/><rect class="c-hole" x="200" y="196" width="10" height="10" rx="1.5"/>
          <g class="c-screw"><circle cx="24" cy="206" r="5"/><path d="M21 206h6"/></g>
          <g class="c-screw"><circle cx="336" cy="206" r="5"/><path d="M333 206h6"/></g>
          <g class="c-screw"><circle cx="180" cy="190" r="4.5"/><path d="M177.5 190h5"/></g>
        </svg>
      </div>
      <div class="band" id="band">
        <div class="band-head" aria-hidden="true"><span>HEAD</span></div>
        <canvas id="band-canvas" tabindex="0" role="img" aria-label="制作の帯。58本を作成日の順に並べたもの。左右の矢印キーで1本ずつ選べます。" aria-describedby="band-help"></canvas>
        <p class="band-legend" id="band-help"><span class="legend-dot" aria-hidden="true"></span>1つ＝1本の制作物。左から右へ、作った日の順に並んでいます。</p>
        <div class="tip" id="tip" aria-live="polite" hidden></div>
      </div>
      ${withCtrl ? `<div class="ctrl">
        <button type="button" class="play" id="play-btn"><span class="play-ico" aria-hidden="true"></span><span class="play-txt">再生</span></button>
        <div class="counter" aria-hidden="true"><span class="counter-lbl">COUNT</span><span class="counter-num" id="counter">000</span></div>
        <p class="ctrl-hint" id="ctrl-hint">押すと、約11か月の制作を8秒で再生します</p>
      </div>` : ''}
    </div>`;
}

// ---------- 曲の詳細（ライナーノーツ） ----------
function trackPage(t: Track): Page {
  const sections = t.sections ?? [];
  const shots = (t.shots ?? [])
    .map((s, i) => `<figure class="shot${s.tall ? ' shot-tall' : ''}"><img src="${s.src}" alt="${esc(s.alt)}" width="${s.w}" height="${s.h}" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></figure>`)
    .join('');
  const main = `
  <article class="liner" aria-labelledby="liner-h">
    <p class="crumb"><a href="/#tracks">曲目</a><span aria-hidden="true"> › </span>${t.side}面</p>
    <header class="liner-hd">
      <span class="liner-no" aria-hidden="true">${t.id}</span>
      <div>
        <h1 class="liner-h" id="liner-h"><span class="vh">${t.id} </span>${esc(t.title)}</h1>
        <p class="liner-lead">${text(t.lead)}</p>
        ${badges(t)}
      </div>
      ${t.made ? `<p class="liner-time"><span class="tr-time-lbl">形になるまで</span><span class="liner-time-v">${esc(t.made)}</span><span class="liner-time-note">${esc(t.madeNote ?? '')}</span></p>` : ''}
    </header>
    <div class="shots${(t.shots ?? []).some((s) => s.tall) ? ' shots-2' : ''}">${shots}</div>
    <nav class="roles" aria-label="観点ごとに読む">
      <span class="roles-lbl">観点ごとに読む</span>
      ${sections.map((s) => `<a href="#${s.key}"><span class="role-tag">${esc(s.role)}</span>${esc(s.title)}</a>`).join('')}
    </nav>
    <div class="notes">
      ${sections.map((s, i) => `
      <section class="note" id="${s.key}" aria-labelledby="${s.key}-h">
        <p class="note-no" aria-hidden="true">${String(i + 1).padStart(2, '0')}</p>
        <div>
          <h2 class="note-h" id="${s.key}-h">${esc(s.title)}<span class="role-tag">${esc(s.role)}</span></h2>
          ${s.body.map((p) => `<p>${text(p)}</p>`).join('')}
        </div>
      </section>`).join('')}
    </div>
    <section class="credits" aria-labelledby="credits-h">
      <h2 class="credits-h" id="credits-h">クレジット（使った技術）</h2>
      <ul class="tags">${t.tech.map((x) => `<li>${text(x)}</li>`).join('')}</ul>
    </section>
    ${t.links.length ? `<section class="liner-links" aria-label="${esc(t.title)}のリンク"><ul>${t.links.map(linkItem).join('')}</ul></section>` : ''}
  </article>`;
  return {
    path: `/tracks/${t.slug}/`, key: 'track', title: `${t.id} ${t.title} ― ${site.name}`,
    description: `${t.lead}`, main, now: `${t.id} ${t.title}`,
    counter: t.date ? t.date.slice(2).replaceAll('-', '.') : '--.--.--',
  };
}

// ---------- アーティスト ----------
function artist(): Page {
  // スキル：技術ごとに、使った作品へつなげる
  const credits = new Map<string, Track[]>();
  for (const t of deepTracks) for (const x of t.tech) credits.set(x, [...(credits.get(x) ?? []), t]);
  const creditRows = [...credits.entries()]
    .map(([x, ts]) => `<li><span class="cr-name">${text(x)}</span><span class="cr-in">${ts.map((t) => `<a href="/tracks/${t.slug}/#tech">${t.id} ${esc(t.title)}</a>`).join('')}</span></li>`)
    .join('');
  const main = `
  <article class="artist" aria-labelledby="artist-h">
    <header class="artist-hd">
      <p class="eyebrow">ARTIST</p>
      <h1 class="artist-name" id="artist-h">${esc(site.name)}</h1>
      <p class="artist-aff">${esc(site.affiliation)}</p>
      <p class="artist-catch">${esc(profile.headline)}</p>
    </header>

    <section class="block" aria-labelledby="bio-h">
      <h2 class="block-h" id="bio-h">プロフィール</h2>
      <div class="prose">${profile.body.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
      <p class="said">周りからは、${profile.said.map((s) => `<q>${esc(s)}</q>`).join('、')}と言われます。</p>
    </section>

    <section class="block" id="process" aria-labelledby="process-h">
      <h2 class="block-h" id="process-h">作り方（メイキング）</h2>
      <ol class="steps">${process.steps.map((s) => `<li><span class="step-no" aria-hidden="true">${s.no}</span><h3>${esc(s.title)}</h3><p>${esc(s.body)}</p></li>`).join('')}</ol>
      <div class="split">${process.ai.map((c) => `<div class="split-col"><h3>${esc(c.who)}</h3><ul>${c.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}</div>
      <p class="block-txt">${esc(process.tools)}${esc(process.rule)}</p>
      <p class="meta-note">${esc(process.meta)}</p>
    </section>

    <section class="block" id="skills" aria-labelledby="skills-h">
      <h2 class="block-h" id="skills-h">スキル（クレジット）</h2>
      <p class="block-txt">使った技術と、使った作品です。押すと、その作品の「技術」の段に移動します。</p>
      <ul class="credit-list">${creditRows}</ul>
    </section>

    <section class="block" aria-labelledby="likes-h">
      <h2 class="block-h" id="likes-h">よく聴くもの（趣味）</h2>
      <ul class="tags tags-lg">${profile.likes.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
    </section>
    ${contact()}
  </article>`;
  return { path: '/artist/', key: 'artist', title: `アーティスト ― ${site.name}`, description: `${site.name}の人となり、スキル、作り方。`, main, now: 'アーティスト', counter: 'ART' };
}

// ---------- 全58本（ディスコグラフィ） ----------
function discography(): Page {
  const dots = buildDots();
  // リポジトリ名と、詳細ページのある曲の対応（確認できたものだけ）
  const bySlug = new Map<string, Track>([['hand-chess', deepTracks.find((t) => t.slug === 'hand-chess')!]]);
  const months = new Map<string, typeof dots>();
  for (const d of dots) {
    const k = d.date.slice(0, 7);
    months.set(k, [...(months.get(k) ?? []), d]);
  }
  const list = [...months.entries()].map(([k, ds]) => {
    const [y, m] = k.split('-').map(Number);
    return `<section class="month" aria-labelledby="m-${k}"><h2 class="month-h" id="m-${k}">${y}年${m}月<span class="month-n">${ds.length}本</span></h2><ol>${ds.map((d) => {
      const label = esc(dotLabel(d));
      const t = d.name ? bySlug.get(d.name) : undefined;
      const name = d.url ? ext(d.url, label) : `<span class="muted">${label}</span>`;
      return `<li><time datetime="${d.date}">${d.date.slice(5).replace('-', '.')}${d.approx ? '頃' : ''}</time>${name}${t ? `<a class="disc-track" href="/tracks/${t.slug}/">${t.id} ライナーノーツ</a>` : ''}</li>`;
    }).join('')}</ol></section>`;
  }).join('');
  const main = `
  <article class="disco" aria-labelledby="disco-h">
    <header class="disco-hd">
      <p class="eyebrow">DISCOGRAPHY</p>
      <h1 class="disco-h" id="disco-h">全58本</h1>
      <p class="block-txt">${esc(site.statNote)}</p>
      <p class="block-txt muted">「非公開扱い」は、取引先や依頼主などの許可を確認中のため、名前を伏せています。「頃」の付いた日付は、おおよその作成日です。</p>
    </header>
    <div class="disco-deck">${deck(false)}</div>
    <div class="months">${list}</div>
  </article>`;
  return { path: '/discography/', key: 'discography', title: `全58本 ― ${site.name}`, description: '約11か月で作った58本の一覧。', main, now: '全58本', counter: '058' };
}

export function pages(): Page[] {
  return [home(), ...deepTracks.map(trackPage), artist(), discography()];
}

/** シェル（index.html）に、ページの中身を差し込む */
export function fill(shell: string, p: Page): string {
  const i = order.findIndex((o) => o.path === p.path);
  const prev = order[(i - 1 + order.length) % order.length];
  const next = order[(i + 1) % order.length];
  const nav = [
    ['/', '曲目', '曲目', p.key === 'home' || p.key === 'track'],
    ['/artist/', 'アーティスト', '人物', p.key === 'artist'],
    ['/discography/', '全58本', '58本', p.key === 'discography'],
  ].map(([href, lg, sm, cur]) => `<a href="${href}"${cur ? ' aria-current="page"' : ''}><span class="lg">${lg}</span><span class="sm">${sm}</span></a>`).join('');
  const player = `
    <span class="pl-now"><span class="pl-lbl">NOW PLAYING</span><span class="pl-title">${esc(p.now)}</span></span>
    <span class="pl-counter" aria-hidden="true">${esc(p.counter)}</span>
    <span class="pl-ctrl">
      <a class="pl-btn" href="${prev.path}" aria-label="前の曲：${esc(prev.label)}"><span aria-hidden="true">◀◀</span></a>
      <a class="pl-btn pl-next" href="${next.path}" aria-label="次の曲：${esc(next.label)}"><span aria-hidden="true">▶▶</span><span class="pl-next-lbl" aria-hidden="true">${esc(next.label)}</span></a>
    </span>`;
  return shell
    .replaceAll('%TITLE%', esc(p.title))
    .replaceAll('%DESC%', esc(p.description))
    .replace('%PAGE%', p.key)
    .replace('<!--@nav-->', nav)
    .replace('<!--@player-->', player)
    .replace('<!--@main-->', p.main);
}
