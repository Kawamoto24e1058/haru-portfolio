/**
 * 各ページの HTML をビルド時に作る（vite.config.ts から呼ぶ）。
 *   /                 トップ（縦に読むページ：最初の画面、代表作、できること、進め方、人となり、ほかの作品、島の地図への入口、連絡先）
 *   /island/          同じ中身を、1つの島の地図として探索するページ（おまけ）
 *   /work/<slug>/     作品のケーススタディ（シフトアプリ・模擬店会計・Hand Chess）
 */
import { buildDots } from '../lib/dots';
import { type Shot, type Story, type Track, process, profile, site, siteNotes, skills, stories, tracks } from './data';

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
  title: string;
  description: string;
  main: string;
}

const workPath = (slug: string) => `/work/${slug}/`;
const track = (slug: string) => tracks.find((t) => t.slug === slug)!;

/** このサイト自体の設計メモ。右上の「設計メモ」を押したときだけ見える */
const memo = (s: string) => `<aside class="memo" aria-label="設計メモ"><span class="memo-tag" aria-hidden="true">設計メモ</span>${esc(s)}</aside>`;

function shotImg(s: Shot, cls = '', eager = false) {
  return `<img class="${cls}" src="${s.src}" alt="${esc(s.alt)}" width="${s.w}" height="${s.h}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
}

/** 作品の画面と、その上に重ねる番号付きの設計メモ */
function pinnedShot(st: Story, t: Track) {
  const s = t.shots![st.pinShot];
  return `<figure class="pinned${s.tall ? ' is-tall' : ''}">
    <div class="pinned-img">
      ${shotImg(s, '', true)}
      ${st.pins.map((p, i) => `<span class="pin" data-x="${p.x}" data-y="${p.y}" aria-hidden="true">${i + 1}</span>`).join('')}
    </div>
    <figcaption>
      <p class="pinned-h">画面の設計メモ</p>
      <ol class="pin-list">${st.pins.map((p) => `<li>${esc(p.text)}</li>`).join('')}</ol>
    </figcaption>
  </figure>`;
}

// =========================================================
// 島の地図（/island/）
// =========================================================
/**
 * サイト全体を1枚の地図にしたページ。遠くからは地形だけが見え、近づくと作品や自己紹介の「場所」が建ってくる。
 * 代表作は大きく・灯りがともり・遠くからでもほのかに光る（説明せずに目が向くように）。
 * 地図を使わない人・使えない端末のために、同じ中身を「文章で読む」（下の .read）でも読めるようにする。
 * JS がないときは、一言と文章のページがそのまま普通に読める。
 */
function islandHero() {
  return `<section class="il" id="hero" aria-labelledby="hero-h">
  <div class="il-info">
    <p class="il-who"><b>${esc(site.name)}</b><span>${esc(site.affiliation)}</span><span>${esc(site.roles)}</span></p>
    <h1 class="il-h" id="hero-h"><span>現場の困りごとを聞いて、</span><span>実際に使われるアプリにする。</span></h1>
    <p class="il-lead">これまで作ったものと自己紹介を、1つの島の地図にしました。気になる建物に近づいてみてください。<a href="/">縦に読むページに戻る</a></p>
  </div>
  <div class="il-stage" tabindex="0" aria-label="作品の地図。矢印キーで移動、プラスとマイナスで拡大と縮小、0で全体に戻ります">
    <canvas class="il-canvas" aria-hidden="true"></canvas>
    <div class="il-tilt il-tilt--t" aria-hidden="true"></div>
    <div class="il-tilt il-tilt--b" aria-hidden="true"></div>
    <div class="il-labels"></div>
    <section class="il-room" role="dialog" aria-labelledby="il-room-h" hidden>
      <div class="il-room-bar"><button type="button" class="il-b il-room-out">← 外に出る</button><p class="il-room-h" id="il-room-h"></p></div>
      <div class="il-room-body"></div>
      <p class="il-room-foot">いちばん下からさらにスクロールする・ピンチで縮める・Esc・ブラウザの「戻る」でも外に出られます</p>
    </section>
    <div class="il-ui">
      <p class="il-hint"><span class="il-hint-pc">スクロールで拡大・ドラッグで移動・建物はクリックか近づくと中へ</span><span class="il-hint-sp">ピンチで拡大・指で移動・建物はタップか近づくと中へ</span></p>
      <div class="il-ctrl">
        <button type="button" class="il-b" data-act="in" aria-label="近づく">＋</button>
        <button type="button" class="il-b" data-act="out" aria-label="離れる">－</button>
        <button type="button" class="il-b" data-act="home">全体</button>
        <button type="button" class="il-b" data-act="list" aria-expanded="false" aria-controls="il-list">一覧</button>
        <button type="button" class="il-b" data-act="read">文章で読む</button>
        <button type="button" class="il-b" data-act="new">別の島</button>
        <span class="il-seed" id="il-seed"></span>
        <span class="il-sky" id="il-sky" title="見ている端末の時刻に合わせた空です（日の出・日の入りは北緯35度・タイムゾーンから求めた目安）"></span>
      </div>
    </div>
    <div class="il-list" id="il-list" hidden></div>
  </div>
  <canvas class="il-globe" aria-hidden="true" hidden></canvas>
  <button type="button" class="il-b il-skip" hidden>スキップ</button>
  <p class="il-fallback">この端末では地図を表示できないため、文章で紹介しています。</p>
  ${memo(siteNotes.map)}
</section>`;
}

function can() {
  return `<section class="sec" id="can" aria-labelledby="can-h">
  <div class="sec-head reveal">
    <p class="sec-no">02</p>
    <h2 class="sec-h" id="can-h">できること</h2>
    <p class="sec-lead">企画・設計・実装・運用の4つに分けて、どの作品で何をしたかを並べます。</p>
  </div>
  <ol class="skills reveal">${skills.map((k) => `<li class="skill">
    <div class="skill-head"><h3 class="skill-a">${esc(k.area)}</h3><span class="role">${esc(k.role)}</span></div>
    <p class="skill-what">${esc(k.what)}</p>
    <dl class="skill-proof">${k.proof.map(([w, d]) => `<div><dt>${esc(w)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>
  </li>`).join('')}</ol>
  ${memo(siteNotes.can)}
</section>`;
}

/** 代表作のカード。3つとも「きっかけ → やったこと → 結果」の同じ欄で並べる（最初の1つだけ大きく） */
function caseCard(st: Story, i: number) {
  const t = track(st.slug);
  const s = t.shots![0];
  return `<li class="card${i === 0 ? ' is-lead' : ''} reveal" id="case-${st.slug}">
    <a class="card-a" href="${workPath(st.slug)}">
      <div class="card-img vt-${st.slug}">${shotImg(s)}</div>
      <div class="card-text">
        <p class="card-no">CASE ${st.no}<span>${esc(t.badges.join('・'))}</span></p>
        <h3 class="card-t">${esc(t.title)}</h3>
        <p class="card-lead">${esc(t.lead)}</p>
        <dl class="flow">
          <div><dt>きっかけ</dt><dd><b>${esc(st.trigger)}</b><span>${esc(st.context)}</span></dd></div>
          <div><dt>やったこと</dt><dd>${esc(st.did)}</dd></div>
          <div><dt>結果</dt><dd>${esc(st.result)}</dd></div>
        </dl>
        ${st.quote ? `<blockquote class="voice"><p>「${esc(st.quote.text)}」</p><cite>${esc(st.quote.who)}の言葉</cite></blockquote>` : ''}
        <span class="card-more">ケーススタディを読む<span aria-hidden="true">→</span></span>
      </div>
    </a>
  </li>`;
}

function moreWorks() {
  const dots = buildDots();
  const pub = dots.filter((d) => d.kind !== 'private').length;
  const shallow = tracks.filter((t) => !t.sections);
  const rows = shallow.map((t) => {
    const links = t.links.map((l) => (l.href === 'PREPARING'
      ? `<span class="muted">${esc(l.label)}は準備中</span>`
      : ext(l.href, esc(l.label)))).join('');
    return `<li class="more-row">
      <p class="more-t">${esc(t.title)}</p>
      <p class="more-d">${text(t.lead)}${t.note ? ` ${esc(t.note)}` : ''}</p>
      ${links ? `<p class="more-l">${links}</p>` : ''}
    </li>`;
  }).join('');
  return `<section class="sec sec-more" id="more" aria-labelledby="more-h">
  <div class="sec-head reveal">
    <p class="sec-no">05</p>
    <h2 class="sec-h" id="more-h">ほかにも、作り続けています。</h2>
    <p class="sec-lead">2025年12月から2026年11月までに作った、動く可能性のあるもの<b>58本</b>（公開${pub}本、非公開${dots.length - pub}本）。点1つが1本です。</p>
  </div>
  <div class="band reveal">
    <canvas id="band-canvas" tabindex="0" role="img" aria-label="作った日の順に並んだ58本の制作物。2025年12月から2026年11月まで、ほぼ毎月作っている"></canvas>
    <div class="tip" id="tip" role="status" hidden></div>
    <p class="band-hint">点にカーソルを重ねる（またはタップ、矢印キー）と、作品名が出ます。非公開のものは名前を伏せています。</p>
  </div>
  <ul class="more-list reveal">${rows}</ul>
  <p class="more-gh reveal">${ext(site.github, 'GitHub ですべて見る')}</p>
  ${memo(siteNotes.more)}
</section>`;
}

function how() {
  return `<section class="sec" id="how" aria-labelledby="how-h">
  <div class="sec-head reveal">
    <p class="sec-no">03</p>
    <h2 class="sec-h" id="how-h">進め方</h2>
    <p class="sec-lead">${esc(process.rule)}</p>
  </div>
  <ol class="steps reveal">${process.steps.map((s) => `<li class="step"><span class="step-no">${s.no}</span><h3 class="step-t">${esc(s.title)}</h3><p>${esc(s.body)}</p></li>`).join('')}</ol>
  <div class="split reveal">${process.ai.map((g, i) => `<div class="split-col${i ? ' is-me' : ''}"><h3 class="split-h">${esc(g.who)}</h3><ul>${g.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>
  <p class="how-note reveal">${esc(process.tools)} ${esc(process.meta)}</p>
  ${memo(siteNotes.how)}
</section>`;
}

function me() {
  return `<section class="sec" id="me" aria-labelledby="me-h">
  <div class="sec-head reveal">
    <p class="sec-no">04</p>
    <h2 class="sec-h" id="me-h">人となり</h2>
    <p class="sec-lead">${esc(profile.headline)}</p>
  </div>
  <div class="me-grid reveal">
    <div class="me-body">${profile.body.slice(0, 2).map((p) => `<p>${esc(p)}</p>`).join('')}</div>
    <dl class="me-kv">
      <div><dt>所属</dt><dd>${esc(site.affiliation)}</dd></div>
      <div><dt>周りから</dt><dd>${profile.said.map((x) => `「${esc(x)}」`).join(' ')}と言われます</dd></div>
      <div><dt>好きなこと</dt><dd>${profile.likes.map(esc).join('、')}</dd></div>
      <div><dt>希望職種</dt><dd>PM、プロダクトデザイナー、UI/UXエンジニア、社内SE</dd></div>
    </dl>
  </div>
  ${memo(siteNotes.me)}
</section>`;
}

function contact() {
  return `<section class="sec sec-contact" id="contact" aria-labelledby="contact-h">
  <div class="reveal">
    <p class="sec-no">06</p>
    <h2 class="sec-h" id="contact-h">お話しできるのを、楽しみにしています。</h2>
    <p class="contact-mail">${site.email.startsWith('TODO:') ? text(site.email) : `<a href="mailto:${esc(site.email)}">${esc(site.email)}</a>`}</p>
    <p class="contact-sub">${ext(site.github, 'GitHub')}</p>
  </div>
  ${memo(siteNotes.contact)}
</section>`;
}

function work() {
  return `<section class="sec" id="work" aria-labelledby="work-h">
  <div class="sec-head reveal">
    <p class="sec-no">01</p>
    <h2 class="sec-h" id="work-h">代表作</h2>
    <p class="sec-lead">どれも、誰かの困りごとや思いつきから始まり、実際に使われるところまで持っていきました。</p>
  </div>
  <ol class="cards">${stories.map(caseCard).join('')}</ol>
  ${memo(siteNotes.work)}
</section>`;
}

// =========================================================
// トップ（縦に読むページ）
// =========================================================
/**
 * 最初の画面で「誰が・何を・どれくらい実際に使われたか」まで分かるようにする。
 * 押せる大きなボタンは「代表作を見る」の1つだけ。島の地図は、読み終えたあとの「おまけ」として置く。
 */
function hero() {
  const dots = buildDots();
  const shift = track('shift');
  const proof: [string, string, string][] = [
    ['#case-shift', '約10人・約4か月', 'アルバイト先で、シフトアプリを本番運用'],
    ['#case-mogiten', '2店舗・3日間', '文化祭で、模擬店の会計アプリを本番運用'],
    ['#more', `${dots.length}本`, '12か月（2025年12月〜2026年11月）に作ったもの'],
  ];
  return `<section class="hero" id="hero" aria-labelledby="hero-h">
  <div class="hero-text">
    <p class="hero-who"><b>${esc(site.name)}</b><span>${esc(site.affiliation)}</span></p>
    <p class="hero-roles">${esc(site.roles)}</p>
    <h1 class="hero-h" id="hero-h"><span>現場の困りごとを聞いて、</span><span>実際に使われるアプリにする。</span></h1>
    <p class="hero-sub">${esc(site.sub)}</p>
    <ul class="proof" aria-label="実際に使われた実績">${proof.map(([href, n, d]) => `<li><a href="${href}"><b>${esc(n)}</b><span>${esc(d)}</span></a></li>`).join('')}</ul>
    <p class="hero-cta"><a class="btn" href="#work">代表作を見る（3つ）<span aria-hidden="true">↓</span></a></p>
    <p class="hero-note">右上の「設計メモ」を押すと、このページのどこに行動経済学の考え方を使ったかが重なって表示されます。</p>
  </div>
  <a class="hero-art" href="#case-shift" aria-label="代表作 CASE 01 シフトアプリを見る">
    ${shotImg(shift.shots![0], 'hero-pc', true)}
    ${shotImg(shift.shots![1], 'hero-sp', true)}
  </a>
  ${memo(siteNotes.hero)}
  ${memo(siteNotes.nav)}
</section>`;
}

/** 島の地図への入口（おまけ） */
function islandTeaser() {
  return `<section class="sec" id="island" aria-labelledby="island-h">
  <div class="isl reveal">
    <div class="isl-text">
      <p class="sec-no">おまけ</p>
      <h2 class="sec-h" id="island-h">同じ中身を、1つの島の地図にもしました。</h2>
      <p class="sec-lead">開くたびに違う島がその場で生まれ、代表作や自己紹介が建物として建ちます。WebGL2 を、ライブラリなしで書いています。</p>
      <p class="isl-cta"><a class="btn btn-ghost" href="/island/">島の地図を開く<span aria-hidden="true"> →</span></a></p>
    </div>
    <a class="isl-img" href="/island/" tabindex="-1" aria-hidden="true"><img src="/shots/island.webp" alt="" width="1200" height="750" loading="lazy" decoding="async"></a>
  </div>
  ${memo(siteNotes.island)}
</section>`;
}

function home(): Page {
  return {
    path: '/', slug: 'home',
    title: site.title,
    description: `${site.name}（${site.affiliation}）のポートフォリオ。${site.sub}`,
    main: `${hero()}
${work()}
${can()}
${how()}
${me()}
${moreWorks()}
${islandTeaser()}
${contact()}`,
  };
}

function islandPage(): Page {
  return {
    path: '/island/', slug: 'island',
    title: `島の地図 ― ${site.name}`,
    description: `${site.name}の作品と自己紹介を、1つの島の地図にしたページ。`,
    main: `${islandHero()}
<div class="read" id="read" tabindex="-1" aria-label="文章で読む">
<div class="read-bar"><button type="button" class="il-b read-close" id="read-close">← 地図に戻る</button></div>
${work()}
${can()}
${how()}
${me()}
${moreWorks()}
${contact()}
</div>`,
  };
}

// =========================================================
// ケーススタディ
// =========================================================
const STEP_NAMES: Record<string, [string, string]> = {
  plan: ['01', 'きっかけと判断'],
  ux: ['02', '画面と体験'],
  tech: ['03', '仕組み'],
  ops: ['04', '結果'],
};

function casePage(st: Story, i: number): Page {
  const t = track(st.slug);
  const next = stories[(i + 1) % stories.length];
  const nt = track(next.slug);
  const main = t.links.find((l) => !l.label.startsWith('GitHub'));
  const others = t.links.filter((l) => l !== main);
  const extraShots = t.shots!.filter((_, k) => k !== st.pinShot);
  return {
    path: workPath(st.slug), slug: st.slug,
    title: `${t.title} ― ${site.name}`,
    description: `${t.title}：${t.lead}`,
    main: `<article class="case">
  <header class="case-head">
    <p class="crumb"><a href="/#work">← 代表作</a></p>
    <p class="case-no">CASE ${st.no}</p>
    <h1 class="case-h">${esc(t.title)}</h1>
    <p class="case-lead">${esc(t.lead)}</p>
    <div class="case-trigger">
      <p class="voice-k">${esc(st.triggerLabel)}</p>
      <p class="case-q">${esc(st.trigger)}</p>
      <p class="case-c">${esc(st.context)}</p>
    </div>
    <dl class="case-meta">
      ${t.made ? `<div><dt>形になるまで</dt><dd>${esc(t.made)}<small>${esc(t.madeNote ?? '')}</small></dd></div>` : ''}
      <div><dt>使われ方</dt><dd>${t.badges.map(esc).join('・')}</dd></div>
      <div><dt>担当</dt><dd>${esc(st.role)}</dd></div>
    </dl>
    <p class="case-cta">${main ? ext(main.href, esc(main.label), 'btn') : ''}${main?.note ? `<span class="muted">${esc(main.note)}</span>` : ''}${others.map((l) => ext(l.href, esc(l.label), 'btn btn-ghost')).join('')}</p>
  </header>
  <div class="case-shot vt-${st.slug}">${pinnedShot(st, t)}</div>
  <div class="case-body">
    ${t.sections!.map((s) => {
      const [no, name] = STEP_NAMES[s.key];
      return `<section class="cs reveal" aria-labelledby="cs-${s.key}">
        <p class="cs-no">${no}</p>
        <div><h2 class="cs-h" id="cs-${s.key}">${esc(name)}<span class="role">${esc(s.role)}</span></h2>
        ${s.body.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
      </section>`;
    }).join('')}
    ${extraShots.map((s) => `<figure class="extra reveal">${shotImg(s)}</figure>`).join('')}
    <section class="cs reveal" aria-labelledby="cs-stack"><p class="cs-no">05</p><div><h2 class="cs-h" id="cs-stack">使った技術</h2><ul class="chips">${t.tech.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></section>
  </div>
  <nav class="case-next" aria-label="次の作品">
    <a href="${workPath(next.slug)}"><span class="muted">次の作品 CASE ${next.no}</span><b>${esc(nt.title)}<span aria-hidden="true"> →</span></b></a>
  </nav>
</article>`,
  };
}

/** 以前の試作（映画館）の URL。リンクを持っている人のために、トップへの案内だけ置く */
function gonePage(path: string): Page {
  return {
    path, slug: 'gone',
    title: `このページは終了しました ― ${site.name}`,
    description: '以前の試作ページは終了しました。',
    main: `<section class="sec gone"><h1 class="sec-h">このページは終了しました</h1><p class="sec-lead">以前の試作（映画館）は、伝えたいことに集中するために片付けました。</p><p><a class="btn" href="/">トップへ</a></p></section>`,
  };
}

export function pages(): Page[] {
  return [home(), islandPage(), ...stories.map(casePage), ...['/cinema/', '/cinema/intro/shift/', '/cinema/intro/mogiten/'].map(gonePage)];
}

/** シェル（index.html）に、ページの中身を差し込む */
export function fill(shell: string, p: Page): string {
  return shell
    .replaceAll('%TITLE%', esc(p.title))
    .replaceAll('%DESC%', esc(p.description))
    .replace('%PAGE%', p.slug)
    .replace('<!--@main-->', p.main);
}

