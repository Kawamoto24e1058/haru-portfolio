/**
 * 各ページの HTML をビルド時に作る（vite.config.ts から呼ぶ）。
 *   /                 トップ（縦に読むページ：最初の画面、代表作、できること、進め方、人となり、ほかの作品、連絡先）
 *   /work/<slug>/     作品のケーススタディ（シフトアプリ・模擬店会計・Hand Chess）
 */
import { buildDots } from '../lib/dots';
import { type Decision, type Fix, type Shot, type Story, type Track, process, profile, site, siteNotes, skills, stories, tracks } from './data';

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
  return `<li class="card c-${st.slug}${i === 0 ? ' is-lead' : ''} reveal" id="case-${st.slug}">
    <a class="card-a" href="${workPath(st.slug)}">
      <div class="card-img vt-${st.slug}">${shotImg(s)}</div>
      <div class="card-text">
        <p class="card-no">CASE ${st.no}<span>${esc(t.badges.join('・'))}</span></p>
        <h3 class="card-t vtt-${st.slug}">${esc(t.title)}</h3>
        <p class="card-lead">${esc(t.lead)}</p>
        <dl class="flow">
          <div><dt>きっかけ</dt><dd><b>${esc(st.trigger)}</b><span>${esc(st.context)}</span></dd></div>
          <div><dt>やったこと</dt><dd>${esc(st.did)}</dd></div>
          <div><dt>結果</dt><dd>${esc(st.result)}</dd></div>
        </dl>
        <ul class="chips card-tech" aria-label="使った技術">${t.tech.slice(0, 5).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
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
  <div class="loop reveal">
    <div class="loop-line" aria-hidden="true"><i class="loop-dot"></i><span class="loop-back">くり返す ↺</span></div>
    <ol class="steps">${process.steps.map((s) => `<li class="step"><span class="step-no">${s.no}</span><h3 class="step-t">${esc(s.title)}</h3><p>${esc(s.body)}</p></li>`).join('')}</ol>
  </div>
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
      <div><dt>希望職種</dt><dd>フロントエンド寄りのプロダクトエンジニア（自社プロダクトのフルスタック）</dd></div>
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
    <p class="contact-mail">${site.email.startsWith('TODO:') ? text(site.email) : `<span class="ring"><a href="mailto:${esc(site.email)}">${esc(site.email)}</a><svg class="scribble-ring" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path pathLength="1" d="M168 7 C 80 2, 8 16, 7 40 C 6 66, 92 76, 162 74 C 236 72, 295 60, 293 35 C 291 13, 214 3, 118 10"/></svg></span>`}</p>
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
 * 押せる大きなボタンは「代表作を見る」の1つだけにする。
 */
function hero() {
  const dots = buildDots();
  const shift = track('shift');
  const proof: [string, string, string][] = [
    ['#case-shift', '約10人・約4か月', 'アルバイト先で、シフトアプリを本番運用'],
    ['#case-mogiten', '2店舗・3日間', '文化祭で、模擬店の会計アプリを本番運用'],
    ['#more', `${dots.length}本`, '12か月（2025年12月〜2026年11月）に作ったもの'],
  ];
  const verbs = [...process.steps.map((x) => x.title), '直す'];
  const run = verbs.map((v, i) => `<span class="${i % 2 ? 'mq-o' : ''}">${esc(v)}</span><i>→</i>`).join('');
  return `<section class="hero" id="hero" aria-labelledby="hero-h">
  <div class="hero-meta">
    <p class="hero-who"><b>${esc(site.name)}</b><span>${esc(site.affiliation)}</span></p>
    <p class="hero-roles">${esc(site.roles)}</p>
  </div>
  <h1 class="hero-h" id="hero-h"><span class="hl"><span class="hl-in">現場の困りごとを聞いて、</span></span><span class="hl"><span class="hl-in"><em class="mark">実際に使われる</em>アプリにする。</span></span></h1>
  <div class="hero-grid">
    <div class="hero-text">
      <p class="hero-sub">${esc(site.sub)}</p>
      <ul class="proof" aria-label="実際に使われた実績">${proof.map(([href, n, d]) => `<li><a href="${href}"><b>${esc(n)}</b><span>${esc(d)}</span></a></li>`).join('')}</ul>
      <p class="hero-cta"><a class="btn" href="#work">代表作を見る（3つ）<span aria-hidden="true">↓</span></a></p>
      <p class="hero-note">右上の「設計メモ」を押すと、このページのどこに行動経済学の考え方を使ったかが重なって表示されます。</p>
    </div>
    <a class="hero-art c-shift" href="#case-shift" aria-label="代表作 CASE 01 シフトアプリを見る">
      ${shotImg(shift.shots![0], 'hero-pc', true)}
      ${shotImg(shift.shots![1], 'hero-sp', true)}
    </a>
  </div>
  ${memo(siteNotes.hero)}
  ${memo(siteNotes.nav)}
</section>
<div class="marquee" aria-hidden="true"><div class="mq-track">${run}${run}</div></div>`;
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
${contact()}`,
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

/** 運用中に直した問題。起きたこと → 原因 → 直し方 の順で並べる */
function fixList(fixes: Fix[]): string {
  return `<ol class="fixes">${fixes.map((f, k) => `<li class="fix">
    <h3 class="fix-t"><span class="fix-no">${k + 1}</span>${esc(f.title)}</h3>
    <dl class="flow"><div><dt>起きたこと</dt><dd>${esc(f.what)}</dd></div><div><dt>原因</dt><dd>${esc(f.cause)}</dd></div><div><dt>直し方</dt><dd>${esc(f.fix)}</dd></div></dl>
  </li>`).join('')}</ol>`;
}

/** 作るときの判断。前のやり方（最初の案） → 選んだ方法 */
function decisionList(ds: Decision[]): string {
  return `<ul class="fixes">${ds.map((d) => `<li class="fix">
    <h3 class="fix-t">${esc(d.title)}</h3>
    <dl class="flow"><div><dt>${esc(d.beforeLabel ?? '前')}</dt><dd>${esc(d.before)}</dd></div><div><dt>${esc(d.afterLabel ?? '選んだ方法')}</dt><dd>${esc(d.after)}</dd></div></dl>
  </li>`).join('')}</ul>`;
}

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
    main: `<article class="case c-${st.slug}">
  <header class="case-head">
    <p class="crumb"><a href="/#work">← 代表作</a></p>
    <p class="case-no">CASE ${st.no}</p>
    <h1 class="case-h vtt-${st.slug}">${esc(t.title)}</h1>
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
        ${s.body.map((p) => `<p>${esc(p)}</p>`).join('')}
        ${s.key === 'plan' && t.constraints ? `<h3 class="sub-h">守る必要があったこと</h3><dl class="flow flow-plain">${t.constraints.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
        ${s.key === 'plan' && t.decisions ? `<h3 class="sub-h">決めたこと</h3>${decisionList(t.decisions)}` : ''}
        ${s.key === 'ops' && t.fixes ? `<h3 class="sub-h">運用中に直したこと</h3>${fixList(t.fixes)}` : ''}
        ${s.key === 'ops' && t.review ? `<h3 class="sub-h">振り返り</h3><dl class="flow flow-plain">${t.review.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}</div>
      </section>`;
    }).join('')}
    ${extraShots.map((s) => `<figure class="extra reveal">${shotImg(s)}</figure>`).join('')}
    <section class="cs reveal" aria-labelledby="cs-stack"><p class="cs-no">05</p><div><h2 class="cs-h" id="cs-stack">使った技術</h2><ul class="chips">${t.tech.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></section>
  </div>
  <nav class="case-next c-${next.slug}" aria-label="次の作品">
    <a href="${workPath(next.slug)}"><span class="muted">次の作品 CASE ${next.no}</span><b>${esc(nt.title)}<span aria-hidden="true"> →</span></b></a>
  </nav>
</article>`,
  };
}

/** 以前の試作（映画館・島の地図）の URL。リンクを持っている人のために、トップへの案内だけ置く */
function gonePage(path: string, what: string): Page {
  return {
    path, slug: 'gone',
    title: `このページは終了しました ― ${site.name}`,
    description: '以前の試作ページは終了しました。',
    main: `<section class="sec gone"><h1 class="sec-h">このページは終了しました</h1><p class="sec-lead">以前の試作（${esc(what)}）は、伝えたいことに集中するために片付けました。</p><p><a class="btn" href="/">トップへ</a></p></section>`,
  };
}

export function pages(): Page[] {
  return [
    home(), ...stories.map(casePage),
    ...['/cinema/', '/cinema/intro/shift/', '/cinema/intro/mogiten/'].map((x) => gonePage(x, '映画館')),
    gonePage('/island/', '島の地図'),
  ];
}

/** シェル（index.html）に、ページの中身を差し込む */
export function fill(shell: string, p: Page): string {
  return shell
    .replaceAll('%TITLE%', esc(p.title))
    .replaceAll('%DESC%', esc(p.description))
    .replace('%PAGE%', p.slug)
    .replace('<!--@main-->', p.main);
}

