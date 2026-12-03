/**
 * 5つのタブ（画面）の HTML をビルド時に作る（vite.config.ts から呼ぶ）。
 * 1つの画面には、1つのものだけを置く。
 *   テープ＝カセット／作品・アーティスト＝配信アプリ／作り方＝録音デッキ／手紙＝カセットのケース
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

type Tab = 'tape' | 'works' | 'artist' | 'making' | 'letter';
export interface Page {
  path: string;
  tab: Tab;
  scene: 'device' | 'app';
  title: string;
  description: string;
  main: string;
}

// =========================================================
// 部品：カセットのアートワーク（作品のジャケットに使う）
// =========================================================
let artN = 0;
function cassetteArt(line1: string, line2: string, side = 'A') {
  const id = `ca${artN++}`;
  return `<svg class="art" viewBox="0 0 360 228" aria-hidden="true">
    <defs><clipPath id="${id}"><rect x="92" y="96" width="176" height="52" rx="8"/></clipPath></defs>
    <rect class="c-shell" x="1.5" y="1.5" width="357" height="225" rx="10"/>
    <rect class="c-label" x="20" y="16" width="320" height="140" rx="5"/>
    <rect class="c-stripe" x="20" y="16" width="320" height="20"/>
    <text class="c-l1" x="36" y="66">${esc(line1)}</text>
    <text class="c-l2" x="36" y="90">${esc(line2)}</text>
    <text class="c-side" x="326" y="31" text-anchor="end">${esc(side)}</text>
    <rect class="c-win" x="92" y="96" width="176" height="52" rx="8"/>
    <g clip-path="url(#${id})"><circle class="c-pack" cx="140" cy="122" r="30"/><circle class="c-pack" cx="220" cy="122" r="20"/></g>
    <circle class="c-hubc" cx="140" cy="122" r="10"/><circle class="c-hubc" cx="220" cy="122" r="10"/>
    <path class="c-bottom" d="M66 226.5 92 178h176l26 48.5"/>
    <circle class="c-hole" cx="112" cy="204" r="7"/><circle class="c-hole" cx="248" cy="204" r="7"/>
  </svg>`;
}

// =========================================================
// タブ1：テープ（カセットだけ）
// =========================================================
function tape(): Page {
  const main = `
  <section class="tape" id="tape" aria-labelledby="tape-h">
    <h1 class="vh" id="tape-h">${esc(site.name)}のミックステープ。${esc(site.catch)}</h1>
    <div class="tape-obj" id="deck">
      <div class="tape-cassette">
        <svg class="cassette" viewBox="0 0 360 228" aria-hidden="true">
          <defs><clipPath id="win"><rect x="92" y="96" width="176" height="52" rx="8"/></clipPath></defs>
          <rect class="c-shell" x="1.5" y="1.5" width="357" height="225" rx="10"/>
          <rect class="c-label" x="20" y="16" width="320" height="140" rx="5"/>
          <rect class="c-stripe" x="20" y="16" width="320" height="20"/>
          <text class="c-l1" x="36" y="66">思いついたら、まず動くものにする。</text>
          <text class="c-l2" x="36" y="90">${esc(site.name)} ・ 2025.12 – 2026.11</text>
          <text class="c-side" x="326" y="31" text-anchor="end">A</text>
          <rect class="c-win" x="92" y="96" width="176" height="52" rx="8"/>
          <g clip-path="url(#win)">
            <circle class="c-pack" id="pack-l" cx="140" cy="122" r="14"/>
            <circle class="c-pack" id="pack-r" cx="220" cy="122" r="36"/>
          </g>
          <g class="c-hub" id="hub-l"><circle cx="140" cy="122" r="10"/><path d="M140 113.5v4M140 126.5v4M131.5 122h4M144.5 122h4"/></g>
          <g class="c-hub" id="hub-r"><circle cx="220" cy="122" r="10"/><path d="M220 113.5v4M220 126.5v4M211.5 122h4M224.5 122h4"/></g>
          <rect class="c-win-edge" x="92" y="96" width="176" height="52" rx="8"/>
          <path class="c-bottom" d="M66 226.5 92 178h176l26 48.5"/>
          <circle class="c-hole" cx="112" cy="204" r="7"/><circle class="c-hole" cx="248" cy="204" r="7"/>
          <rect class="c-hole" x="150" y="196" width="10" height="10" rx="1.5"/><rect class="c-hole" x="200" y="196" width="10" height="10" rx="1.5"/>
          <g class="c-screw"><circle cx="24" cy="206" r="5"/><path d="M21 206h6"/></g>
          <g class="c-screw"><circle cx="336" cy="206" r="5"/><path d="M333 206h6"/></g>
          <g class="c-screw"><circle cx="180" cy="190" r="4.5"/><path d="M177.5 190h5"/></g>
        </svg>
        <p class="sticker" id="landing"><span>約11か月で</span><b>58</b><span>本</span></p>
      </div>
      <div class="band" id="band">
        <canvas id="band-canvas" tabindex="0" role="img" aria-label="テープ。58本の制作物を、作った日の順に並べたもの。左右の矢印キーで1本ずつ選べます。" aria-describedby="band-help"></canvas>
        <div class="tip" id="tip" aria-live="polite" hidden></div>
      </div>
      <p class="band-legend" id="band-help"><span class="legend-dot" aria-hidden="true"></span>テープの点1つ＝1本の制作物。左から右へ、作った日の順に並んでいます。</p>
    </div>
    <div class="ctrl">
      <button type="button" class="play" id="play-btn"><span class="play-ico" aria-hidden="true"></span><span class="play-txt">再生</span></button>
      <div class="counter" aria-hidden="true"><span class="counter-lbl">COUNT</span><span class="counter-num" id="counter">000</span></div>
    </div>
    <p class="ctrl-hint" id="ctrl-hint">押すと、約11か月の制作を8秒で再生します</p>
    <p class="tape-cap" id="tape-cap">${esc(site.statNote)}</p>
  </section>`;
  return { path: '/', tab: 'tape', scene: 'device', title: site.title, description: `${site.catch}${site.stat}。${site.name}のポートフォリオ。`, main };
}

// =========================================================
// タブ2・3：配信アプリ
// =========================================================
function appShell(current: 'mix' | 'all' | 'artist', content: string) {
  const item = (href: string, key: string, label: string, sub: string) =>
    `<li><a href="${href}"${current === key ? ' aria-current="page"' : ''}><span class="lib-art lib-${key}" aria-hidden="true"></span><span><span class="lib-t">${label}</span><span class="lib-s">${sub}</span></span></a></li>`;
  return `
  <div class="app">
    <aside class="app-side" aria-label="ライブラリ">
      <p class="app-logo"><span class="app-logo-mark" aria-hidden="true"></span>MIXTAPE</p>
      <h2 class="app-side-h">ライブラリ</h2>
      <ul class="lib">
        ${item('/works/', 'mix', 'ミックステープ', 'プレイリスト・7曲')}
        ${item('/works/all/', 'all', '全58本', 'ディスコグラフィ')}
        ${item('/artist/', 'artist', esc(site.name), 'アーティスト')}
      </ul>
    </aside>
    <div class="app-main">${content}</div>
  </div>`;
}

function badges(t: Track) {
  return t.badges.length ? `<ul class="badges" aria-label="区分">${t.badges.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : '';
}

function linkItem(l: { label: string; href: string; note?: string }) {
  if (l.href === 'PREPARING')
    return `<li><span class="link-preparing"><span class="lamp" aria-hidden="true"></span>${esc(l.label)}：準備中（修正中のため、公開までお待ちください）</span></li>`;
  if (l.href.startsWith('TODO:')) return `<li>${esc(l.label)}：${text(l.href)}</li>`;
  return `<li>${ext(l.href, esc(l.label))}</li>`;
}

function row(t: Track) {
  const main = `
      <span class="row-no" aria-hidden="true">${t.id}</span>
      <span class="row-main"><span class="row-t"><span class="vh">${t.id} </span>${esc(t.title)}</span><span class="row-s">${text(t.lead)}</span>${t.note ? `<span class="row-note">${esc(t.note)}</span>` : ''}</span>
      <span class="row-badge">${t.badges[0] ? esc(t.badges[0]) : ''}</span>
      <span class="row-time">${t.made ? `<span class="vh">形になるまで </span>${esc(t.made)}` : '—'}</span>`;
  if (t.slug) return `<li class="row row-link"><a href="/works/${t.slug}/">${main}</a></li>`;
  return `<li class="row${t.plain ? ' row-plain' : ''}"><div class="row-in">${main}</div>${t.links.length ? `<ul class="row-links">${t.links.map(linkItem).join('')}</ul>` : ''}</li>`;
}

function mixtape(): Page {
  const side = (s: 'A' | 'B') => tracks.filter((t) => t.side === s).map(row).join('');
  const content = `
    <header class="hero">
      <div class="hero-art">${cassetteArt('MIXTAPE', `${site.name} ・ 7曲`, 'A/B')}</div>
      <div class="hero-txt">
        <p class="hero-kind">プレイリスト</p>
        <h1 class="hero-h">ミックステープ</h1>
        <p class="hero-meta"><a href="/artist/">${esc(site.name)}</a> ・ 7曲 ・ 約11か月で作った58本から選曲</p>
        <p class="hero-actions"><a class="btn-play" href="/works/shift/"><span class="btn-play-ico" aria-hidden="true"></span>A1から聴く</a></p>
      </div>
    </header>
    <div class="list-head" aria-hidden="true"><span>#</span><span>タイトル</span><span>区分</span><span>形になるまで</span></div>
    <h2 class="side-h">A面　使われたもの</h2>
    <ol class="rows">${side('A')}</ol>
    <h2 class="side-h">B面　試したもの</h2>
    <ol class="rows">${side('B')}</ol>
    <p class="app-foot">「形になるまで」は、思いついてから最初に動くものができるまでの時間です。</p>`;
  return { path: '/works/', tab: 'works', scene: 'app', title: `作品 ― ${site.name}`, description: '使われたもの（A面）と、試したもの（B面）の7曲。', main: appShell('mix', content) };
}

function trackPage(t: Track, i: number): Page {
  const next = deepTracks[i + 1];
  const playLink = t.links.find((l) => !l.href.includes('github.com') && l.href.startsWith('http'));
  const other = t.links.filter((l) => l !== playLink);
  const shots = (t.shots ?? [])
    .map((s, k) => `<figure class="shot${s.tall ? ' shot-tall' : ''}"><img src="${s.src}" alt="${esc(s.alt)}" width="${s.w}" height="${s.h}" ${k === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></figure>`)
    .join('');
  const sections = t.sections ?? [];
  const content = `
    <p class="back"><a href="/works/">‹ ミックステープ</a></p>
    <header class="hero">
      <div class="hero-art">${cassetteArt(t.title, t.lead.length > 22 ? t.lead.slice(0, 21) + '…' : t.lead, t.id)}</div>
      <div class="hero-txt">
        <p class="hero-kind">曲 ・ ${t.side}面 ・ ${t.id}</p>
        <h1 class="hero-h">${esc(t.title)}</h1>
        <p class="hero-meta">${text(t.lead)}</p>
        ${badges(t)}
        <p class="hero-actions">
          ${playLink ? `<a class="btn-play" href="${esc(playLink.href)}" target="_blank" rel="noopener noreferrer"><span class="btn-play-ico" aria-hidden="true"></span>実物を開く${NEW_TAB}</a><span class="play-note">${esc(playLink.note ?? '')}</span>` : ''}
        </p>
      </div>
    </header>
    ${t.made ? `<p class="made"><span class="made-l">形になるまで</span><span class="made-v">${esc(t.made)}</span><span class="made-n">${esc(t.madeNote ?? '')}</span></p>` : ''}
    <div class="shots${(t.shots ?? []).some((s) => s.tall) ? ' shots-2' : ''}">${shots}</div>
    <nav class="roles" aria-label="観点ごとに読む"><span class="roles-l">観点ごとに読む</span>${sections.map((s) => `<a href="#${s.key}">${esc(s.role)}</a>`).join('')}</nav>
    <h2 class="sub-h">ライナーノーツ</h2>
    <div class="liner">
      ${sections.map((s) => `
      <section class="note" id="${s.key}" aria-labelledby="${s.key}-h">
        <h3 class="note-h" id="${s.key}-h">${esc(s.title)}<span class="role">${esc(s.role)}</span></h3>
        ${s.body.map((p) => `<p>${text(p)}</p>`).join('')}
      </section>`).join('')}
    </div>
    <h2 class="sub-h" id="tech">クレジット</h2>
    <ul class="chips">${t.tech.map((x) => `<li>${text(x)}</li>`).join('')}</ul>
    ${other.length ? `<ul class="links">${other.map(linkItem).join('')}</ul>` : ''}
    <p class="next">${next ? `<a href="/works/${next.slug}/">次の曲：${next.id} ${esc(next.title)} ›</a>` : `<a href="/artist/">アーティストを見る ›</a>`}</p>`;
  return { path: `/works/${t.slug}/`, tab: 'works', scene: 'app', title: `${t.id} ${t.title} ― ${site.name}`, description: t.lead, main: appShell('mix', content) };
}

function all58(): Page {
  const dots = buildDots();
  const pages = new Map<string, Track>([['hand-chess', deepTracks.find((t) => t.slug === 'hand-chess')!]]);
  const months = new Map<string, typeof dots>();
  for (const d of dots) months.set(d.date.slice(0, 7), [...(months.get(d.date.slice(0, 7)) ?? []), d]);
  let n = 0;
  const groups = [...months.entries()].map(([k, ds]) => {
    const [y, m] = k.split('-').map(Number);
    return `<h2 class="side-h">${y}年${m}月<span class="side-n">${ds.length}本</span></h2><ol class="rows rows-58">${ds.map((d) => {
      n++;
      const label = esc(dotLabel(d));
      const t = d.name ? pages.get(d.name) : undefined;
      const name = d.url ? ext(d.url, label) : `<span class="muted">${label}</span>`;
      return `<li class="row"><div class="row-in"><span class="row-no" aria-hidden="true">${n}</span><span class="row-main"><span class="row-t">${name}</span>${t ? `<a class="row-tag" href="/works/${t.slug}/">${t.id} の詳細</a>` : ''}</span><span class="row-badge"></span><span class="row-time"><time datetime="${d.date}">${d.date.slice(5).replace('-', '/')}${d.approx ? '頃' : ''}</time></span></div></li>`;
    }).join('')}</ol>`;
  }).join('');
  const content = `
    <header class="hero">
      <div class="hero-art">${cassetteArt('58 TRACKS', '2025.12 – 2026.11', 'ALL')}</div>
      <div class="hero-txt">
        <p class="hero-kind">ディスコグラフィ</p>
        <h1 class="hero-h">全58本</h1>
        <p class="hero-meta">${esc(site.statNote)}</p>
        <p class="hero-meta muted">「非公開扱い」は、取引先や依頼主などの許可を確認中のため、名前を伏せています。「頃」の付いた日付は、おおよその作成日です。</p>
      </div>
    </header>
    ${groups}`;
  return { path: '/works/all/', tab: 'works', scene: 'app', title: `全58本 ― ${site.name}`, description: '約11か月で作った58本の一覧。', main: appShell('all', content) };
}

function artist(): Page {
  const credits = new Map<string, Track[]>();
  for (const t of deepTracks) for (const x of t.tech) credits.set(x, [...(credits.get(x) ?? []), t]);
  const content = `
    <header class="artist-hero">
      <p class="hero-kind">アーティスト</p>
      <h1 class="artist-name">${esc(site.name)}</h1>
      <p class="hero-meta">${esc(site.affiliation)}</p>
      <p class="artist-catch">${esc(profile.headline)}</p>
      <p class="hero-actions"><a class="btn-play" href="/works/"><span class="btn-play-ico" aria-hidden="true"></span>作品を聴く</a><a class="btn-sub" href="/letter/">手紙を開く</a></p>
    </header>
    <h2 class="sub-h">人気の曲</h2>
    <ol class="rows">${deepTracks.map(row).join('')}</ol>
    <h2 class="sub-h">プロフィール</h2>
    <div class="bio">${profile.body.map((p) => `<p>${esc(p)}</p>`).join('')}<p>周りからは、${profile.said.map((s) => `<q>${esc(s)}</q>`).join('、')}と言われます。</p></div>
    <h2 class="sub-h">クレジット（スキル）</h2>
    <p class="app-foot">使った技術と、使った曲です。</p>
    <ul class="credits">${[...credits.entries()].map(([x, ts]) => `<li><span class="cr-t">${text(x)}</span><span class="cr-in">${ts.map((t) => `<a href="/works/${t.slug}/#tech">${t.id} ${esc(t.title)}</a>`).join('')}</span></li>`).join('')}</ul>
    <h2 class="sub-h">よく聴くもの（趣味）</h2>
    <ul class="chips">${profile.likes.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
  return { path: '/artist/', tab: 'artist', scene: 'app', title: `アーティスト ― ${site.name}`, description: `${site.name}の人となりとスキル。`, main: appShell('artist', content) };
}

// =========================================================
// タブ4：作り方（録音デッキ）
// =========================================================
function making(): Page {
  const [ai, me] = process.ai;
  const main = `
  <section class="rec" aria-labelledby="rec-h">
    <div class="unit recdeck">
      <span class="screw tl" aria-hidden="true"></span><span class="screw tr" aria-hidden="true"></span>
      <span class="screw bl" aria-hidden="true"></span><span class="screw br" aria-hidden="true"></span>
      <div class="rec-top">
        <h1 class="rec-h" id="rec-h">作り方<span>着想から、動くまで</span></h1>
        <p class="rec-lamp"><span class="rec-dot" aria-hidden="true"></span>REC</p>
      </div>
      <div class="lcd" id="lcd">
        ${process.steps.map((s, i) => `
        <div class="lcd-panel" role="tabpanel" id="step-${i}" aria-labelledby="key-${i}"${i ? ' data-off' : ''}>
          <p class="lcd-no">STEP ${s.no} / 04</p>
          <h2 class="lcd-h">${esc(s.title)}</h2>
          <p class="lcd-p">${esc(s.body)}</p>
        </div>`).join('')}
      </div>
      <div class="keys" role="tablist" aria-label="作り方の手順">
        ${process.steps.map((s, i) => `<button type="button" class="key" role="tab" id="key-${i}" aria-controls="step-${i}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ''}><span class="key-no">${s.no}</span>${esc(s.title)}</button>`).join('')}
      </div>
      <div class="channels">
        <div class="ch"><p class="ch-h"><span class="ch-tag">L</span>${esc(ai.who)}</p><ul>${ai.items.map((x, i) => `<li><span class="meter" data-lv="${4 - i}" aria-hidden="true"></span>${esc(x)}</li>`).join('')}</ul></div>
        <div class="ch ch-me"><p class="ch-h"><span class="ch-tag">R</span>${esc(me.who)}</p><ul>${me.items.map((x) => `<li><span class="meter" data-lv="5" aria-hidden="true"></span>${esc(x)}</li>`).join('')}</ul></div>
      </div>
      <p class="rec-note">${esc(process.tools)}${esc(process.rule)}</p>
      <p class="rec-meta">${esc(process.meta)}</p>
    </div>
  </section>`;
  return { path: '/making/', tab: 'making', scene: 'device', title: `作り方 ― ${site.name}`, description: '着想から動くまでの進め方と、AIとの役割分担。', main };
}

// =========================================================
// タブ5：手紙（カセットのケース）
// =========================================================
function letter(): Page {
  const main = `
  <section class="letter" aria-labelledby="letter-h">
    <div class="case">
      <div class="jcard">
        <div class="jc-spine" aria-hidden="true"><span>MIXTAPE</span><span>${esc(site.name)}</span><span>2025.12 – 2026.11</span></div>
        <div class="jc-front">
          <h1 class="jc-h" id="letter-h">このテープを、あなたへ</h1>
          <p class="jc-p">最後まで聴いてくださり、ありがとうございます。気になる曲があれば、お気軽にご連絡ください。</p>
          <dl class="jc-kv">
            <div><dt>メール</dt><dd>${text(site.email)}</dd></div>
            <div><dt>GitHub</dt><dd>${ext(site.github, 'Kawamoto24e1058')}</dd></div>
          </dl>
          <p class="jc-sign">${esc(site.name)}</p>
        </div>
        <div class="jc-back">
          <h2 class="jc-sub">曲目</h2>
          <ol class="jc-list">${tracks.map((t) => `<li><span>${t.id}</span>${t.slug ? `<a href="/works/${t.slug}/">${esc(t.title)}</a>` : esc(t.title)}</li>`).join('')}</ol>
        </div>
      </div>
    </div>
    <p class="letter-foot">Font: Zen Kaku Gothic New（<a href="/fonts/OFL.txt">SIL Open Font License 1.1</a>）／ このサイトは、外部への通信をしません。／ © 2026 ${esc(site.name)}</p>
  </section>`;
  return { path: '/letter/', tab: 'letter', scene: 'device', title: `手紙 ― ${site.name}`, description: 'お礼と連絡先。', main };
}

export function pages(): Page[] {
  artN = 0;
  return [tape(), mixtape(), ...deepTracks.map(trackPage), all58(), artist(), making(), letter()];
}

const TABS: { tab: Tab; href: string; label: string; icon: string }[] = [
  { tab: 'tape', href: '/', label: 'テープ', icon: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8.5" cy="11" r="2"/><circle cx="15.5" cy="11" r="2"/><path d="M6 19l2-3h8l2 3"/>' },
  { tab: 'works', href: '/works/', label: '作品', icon: '<path d="M4 6h11M4 11h11M4 16h7"/><path d="M18 8v9"/><circle cx="16.5" cy="17" r="2"/>' },
  { tab: 'artist', href: '/artist/', label: 'アーティスト', icon: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>' },
  { tab: 'making', href: '/making/', label: '作り方', icon: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="7" cy="12" r="2.2" class="ico-fill"/><path d="M12 10h7M12 14h5"/>' },
  { tab: 'letter', href: '/letter/', label: '手紙', icon: '<rect x="3" y="6" width="18" height="13" rx="1.5"/><path d="M3 7l9 6 9-6"/>' },
];

/** シェル（index.html）に、ページの中身を差し込む */
export function fill(shell: string, p: Page): string {
  const tabs = TABS.map((t) => `<a class="tab" href="${t.href}"${t.tab === p.tab ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${t.icon}</svg><span>${t.label}</span></a>`).join('');
  return shell
    .replaceAll('%TITLE%', esc(p.title))
    .replaceAll('%DESC%', esc(p.description))
    .replace('%PAGE%', p.tab)
    .replace('%SCENE%', p.scene)
    .replace('<!--@tabs-->', tabs)
    .replace('<!--@main-->', p.main);
}
