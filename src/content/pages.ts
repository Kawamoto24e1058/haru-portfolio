/**
 * 各ページの HTML をビルド時に作る（vite.config.ts から呼ぶ）。
 *   /                 トップ（縦に読むページ：最初の画面、代表作、できること、進め方、人となり、ほかの作品、連絡先）
 *   /work/<slug>/     作品のケーススタディ（シフトアプリ・模擬店会計・Hand Chess）
 */
import { buildDots } from '../lib/dots';
import { type Decision, type Fix, type Shot, type Story, type Track, process, profile, site, shiftSteps, siteNotes, skills, stories, tracks } from './data';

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

/** 章の終わりに置く「次はここ」。読む人が迷わず次へ進めるようにする */
const nextHint = (href: string, no: string, name: string) =>
  `<p class="next-hint reveal"><span>この章はここまで。</span><a href="${href}">次は <b>${no ? `${no} ` : ''}${esc(name)}</b><span aria-hidden="true"> ↓</span></a></p>`;

/** できること：シフトアプリの画面が 企画 → 設計 → 実装 → 運用 と育っていく舞台。番号は右のカードの番号と対応する */
function stage() {
  const t = track('shift');
  const s = t.shots![0];
  return `<figure class="stage">
    <div class="stage-box" aria-hidden="true">
      <div class="st-paper">
        <p class="st-big"><b>紙で約5日</b><span>希望の締め切りから、シフトが完成するまで</span></p>
        <p class="st-to">→ 1つのアプリにまとめると決めた</p>
        <small>紙で組んでいたころ（イメージ）</small>
      </div>
      <div class="st-screen">
        <img src="${s.src}" alt="" width="${s.w}" height="${s.h}" loading="lazy" decoding="async">
        ${[1, 2, 3, 4].map((n) => `<span class="st-blk b${n}"><em>${n}</em></span>`).join('')}
        <ul class="st-tech">${t.tech.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        ${[1, 2, 3].map((n) => `<span class="st-fix f${n}">${n}</span>`).join('')}
        <span class="st-live">約10人が、約4か月使っている</span>
      </div>
    </div>
    <figcaption class="stage-cap"><span class="sc0">企画：まず、今のやり方を知る</span><span class="sc1">設計：画面の骨組みを決める（番号は右と対応）</span><span class="sc2">実装：AIに書かせて、完成画面に</span><span class="sc3">運用：使われながら、問題を直す（番号は右と対応）</span></figcaption>
  </figure>`;
}

function can() {
  const shift = track('shift');
  return `<section class="sec" id="can" aria-labelledby="can-h">
  <div class="sec-head reveal">
    <p class="sec-no">02</p>
    <h2 class="sec-h" id="can-h">できること</h2>
    <p class="sec-lead">企画から運用まで、1人で回しています。シフトアプリを例に、画面が4つの段階で形になるまでを見せます。</p>
  </div>
  <div class="pipe" data-s="3">
    <div class="stage-col">
      <nav class="stage-tabs" aria-label="できることの4段階">
        <ol>${skills.map((k, n) => `<li><a href="#skill-${n + 1}"${n === 3 ? ' aria-current="step"' : ''}><span class="pn-no" aria-hidden="true">${n + 1}</span>${esc(k.area)}</a></li>`).join('')}</ol>
      </nav>
      ${stage()}
    </div>
    <ol class="skills">${skills.map((k, n) => {
      const st = shiftSteps[n];
      const other = k.proof.filter(([w]) => w !== 'シフトアプリ' && w !== '使った技術');
      const pts = st.pts.length ? `<p class="skill-ex">シフトアプリでは</p><ol class="skill-pts${st.num ? ' is-num' : ''}">${st.pts.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : '';
      const tech = n === 2 ? `<p class="skill-ex">使った技術（シフトアプリ）</p><ul class="skill-tech">${shift.tech.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="skill-also"><span>ほかの作品も含めると</span>${esc(k.proof[0][1])}</p>` : '';
      const also = other.length ? `<dl class="skill-also">${other.map(([w, d]) => `<div><dt>${esc(w)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>` : '';
      return `<li class="skill" id="skill-${n + 1}">
      <div class="skill-head"><p class="skill-no" aria-hidden="true">${n + 1}</p><h3 class="skill-a">${esc(k.area)}</h3><span class="role">${esc(k.role)}</span></div>
      <p class="skill-what">${esc(k.what)}</p>
      ${pts}${tech}${also}
    </li>`;
    }).join('')}</ol>
  </div>
  ${nextHint('#how', '03', '進め方')}
  ${memo(siteNotes.can)}
</section>`;
}

/** 代表作のカード。結果は書き切らず「このケースで分かること」を見せて、続きを読みたくなるようにする */
function caseCard(st: Story, i: number) {
  const t = track(st.slug);
  const s = t.shots![0];
  return `<li class="card c-${st.slug}${i === 0 ? ' is-lead' : ''}" id="case-${st.slug}">
    <a class="card-a" href="${workPath(st.slug)}">
      <div class="card-img vt-${st.slug}">${i === 0 ? '<span class="card-tag">★ おすすめ</span>' : ''}${shotImg(s)}</div>
      <div class="card-text">
        <p class="card-no">CASE ${st.no}<span>${esc(st.triggerLabel)}</span></p>
        <h3 class="card-t vtt-${st.slug}">${esc(t.title)}</h3>
        <p class="card-lead">${esc(t.lead)}</p>
        <dl class="card-learn"><dt>このケースで分かること</dt><dd>${esc(st.learn)}</dd></dl>
        <span class="card-more">ケースを読む<span class="card-go" aria-hidden="true">→</span></span>
      </div>
    </a>
  </li>`;
}

/** 月ごとに作った本数。名前は出さず、量と時期だけを見せる */
function monthBars() {
  const dots = buildDots();
  const months: { label: string; n: number }[] = [];
  for (let k = 0; k < 12; k++) {
    const d = new Date(Date.UTC(2025, 11 + k, 1));
    const key = d.toISOString().slice(0, 7);
    months.push({ label: `${d.getUTCMonth() + 1}月`, n: dots.filter((x) => x.date.startsWith(key)).length });
  }
  const max = Math.max(...months.map((m) => m.n), 1);
  return `<ol class="bars" aria-label="月ごとに作った本数">${months.map((m, k) => `<li class="bar" data-h="${Math.round((m.n / max) * 100)}" data-k="${k}"><span class="bar-n">${m.n}</span><span class="bar-c" aria-hidden="true"><i></i></span><span class="bar-m">${m.label}${k === 0 ? '<small>2025</small>' : k === 1 ? '<small>2026</small>' : ''}</span><span class="vh">に${m.n}本</span></li>`).join('')}</ol>`;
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
    <p class="sec-no">MORE</p>
    <h2 class="sec-h" id="more-h">ほかにも、作り続けています。</h2>
  </div>
  <div class="more-grid">
    <div class="tally reveal">
      <p class="tally-n"><b class="count">${dots.length}</b>本</p>
      <p class="tally-d">2025年12月〜2026年11月の12か月に作った、動く可能性のあるもの（公開${pub}本・非公開${dots.length - pub}本）。ほぼ毎月作っています。</p>
      ${monthBars()}
    </div>
    <ul class="more-list">${rows}</ul>
  </div>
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
  <div class="split">${process.ai.map((g, i) => `<div class="split-col${i ? ' is-me' : ''}"><h3 class="split-h">${esc(g.who)}</h3><ul>${g.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>
  <p class="how-note reveal">${esc(process.tools)} ${esc(process.meta)}</p>
  ${nextHint('#me', '04', '人となり')}
  ${memo(siteNotes.how)}
</section>`;
}

/** ** で囲んだところに、線を引く印を付ける */
const hi = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, '<mark class="hi">$1</mark>');

/** 人となり：答えの横に置く「証拠」の小さな図。どれも作品や回答の事実だけで作る */
function meVisual(n: number) {
  const shift = track('shift').shots![0];
  const chess = track('hand-chess').shots![0];
  const reg = track('mogiten').shots![0];
  const img = (s: Shot, cls = '') => `<img class="${cls}" src="${s.src}" alt="" width="${s.w}" height="${s.h}" loading="lazy" decoding="async">`;
  if (n === 0) return `
    <div class="mv-row"><p class="mv-say"><small>アルバイト先で聞いた声</small>「時間がかかって不便」</p><span class="mv-arrow"><i></i></span><figure class="mv-shot">${img(shift)}<figcaption>シフトアプリ</figcaption></figure></div>
    <div class="mv-row"><p class="mv-say"><small>新しい技術を見て</small>「これならできるのでは」</p><span class="mv-arrow"><i></i></span><figure class="mv-shot">${img(chess)}<figcaption>Hand Chess</figcaption></figure></div>`;
  if (n === 1) return `
    <div class="mv-tabs">
      <div class="mv-many">${'<i></i>'.repeat(9)}</div>
      <div class="mv-three"><b>シフト表</b><b>希望提出</b><b>管理者</b></div>
    </div>
    <p class="mv-cap">1つの画面の選択肢を減らし、3つのタブに分けた（シフトアプリ）</p>`;
  if (n === 2) return `
    <figure class="mv-reg">${img(reg)}<span class="mv-ring"></span></figure>
    <p class="mv-quote">「ミスが明らかに減った」<small>― 過去の文化祭を知る人</small></p>`;
  return `<div class="mv-fork">
    <p class="mv-fork-q">迷ったら</p>
    <svg class="mv-road" viewBox="0 0 300 150" preserveAspectRatio="none" focusable="false"><path class="r-stay" pathLength="1" d="M20 75 H120 C 160 75, 170 120, 280 120"/><path class="r-go" pathLength="1" d="M20 75 H120 C 160 75, 170 30, 280 30"/></svg>
    <span class="mv-dot"></span>
    <span class="mv-opt is-go">動く</span>
    <span class="mv-opt is-stay">現状維持</span>
    <span class="mv-bias">現状維持バイアス</span>
  </div>`;
}

function me() {
  const made = buildDots().length;
  return `<section class="sec" id="me" aria-labelledby="me-h">
  <div class="sec-head reveal">
    <p class="sec-no">04</p>
    <h2 class="sec-h" id="me-h">人となり</h2>
    <p class="sec-lead">${esc(profile.headline)}</p>
  </div>
  <div class="pf">
    <div class="pf-main">
      <p class="pf-label">PROFILE</p>
      <p class="pf-name"><span>${esc(site.name)}</span></p>
      <p class="pf-aff">桃山学院大学 経済学部<span>2028年卒業予定</span></p>
      <p class="pf-role"><small>志望</small><b>フロントエンド寄りのプロダクトエンジニア</b><span>自社プロダクトのフルスタック</span></p>
      <p class="pf-sub">${esc(site.sub)}</p>
    </div>
    <dl class="pf-facts">
      <div><dt>12か月で作ったもの</dt><dd><b class="count">${made}</b>本<small>2025年12月〜2026年11月。ほぼ毎月</small></dd></div>
      <div><dt>本番で使われたもの</dt><dd><b class="count">2</b>つ<small>シフトアプリ（約10人・約4か月）、模擬店会計（文化祭の3日間）</small></dd></div>
      <div><dt>周りから</dt><dd class="pf-said">${profile.said.map((x) => `「${esc(x)}」`).join('')}と言われます</dd></div>
      <div><dt>好きなこと</dt><dd><ul class="likes">${profile.likes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></dd></div>
      <div><dt>連絡先</dt><dd class="pf-links"><a href="mailto:${esc(site.email)}">${esc(site.email)}</a>${ext(site.github, 'GitHub')}</dd></div>
    </dl>
  </div>
  <ol class="qa2-list">${profile.qa.map((x, n) => `<li class="qa2">
    <div class="qa2-text">
      <p class="qa2-q"><span class="qa-no">Q.${String(n + 1).padStart(2, '0')}</span>${esc(x.q)}</p>
      <p class="qa2-a">${hi(x.a[0])}</p>
      ${x.a.slice(1).map((t) => `<p class="qa2-sub">${hi(t)}</p>`).join('')}
    </div>
    <div class="qa2-vis v${n + 1}" aria-hidden="true">${meVisual(n)}</div>
  </li>`).join('')}</ol>
  ${nextHint('#more', '', 'ほかの作品')}
  ${memo(siteNotes.me)}
</section>`;
}

function contact() {
  return `<section class="sec sec-contact" id="contact" aria-labelledby="contact-h">
  <div class="contact-box">
    <p class="sec-no">CONTACT</p>
    <h2 class="sec-h" id="contact-h">お話しできるのを、楽しみにしています。</h2>
    <p class="contact-mail">${site.email.startsWith('TODO:') ? text(site.email) : `<span class="ring"><a href="mailto:${esc(site.email)}">${esc(site.email)}</a><svg class="scribble-ring" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path pathLength="1" d="M168 7 C 80 2, 8 16, 7 40 C 6 66, 92 76, 162 74 C 236 72, 295 60, 293 35 C 291 13, 214 3, 118 10"/></svg></span>`}</p>
    <p class="contact-sub">${ext(site.github, 'GitHub')}</p>
  </div>
  ${memo(siteNotes.contact)}
</section>`;
}

function work() {
  return `<section class="sec" id="work" aria-labelledby="work-h">
  <div class="hs"><div class="hs-stick">
  <div class="sec-head reveal">
    <p class="sec-no">01</p>
    <h2 class="sec-h" id="work-h">代表作</h2>
    <p class="sec-lead">カードを押すと、作った理由・判断・直したことまで読めます。</p>
  </div>
  <ol class="cards">${stories.map(caseCard).join('')}</ol>
  <div class="hs-nav" aria-hidden="true"><span class="hs-count"><b>01</b> / ${String(stories.length).padStart(2, '0')}</span><span class="hs-bar"><i></i></span><span class="hs-tip">スクロールで次の作品へ</span></div>
  </div></div>
  ${nextHint('#can', '02', 'できること')}
  ${memo(siteNotes.work)}
</section>`;
}

// =========================================================
// トップ（縦に読むページ）
// =========================================================
/**
 * 最初の画面は「見出し・一言・ボタン1つ・代表作1つ」だけにする。
 * 数字（実際に使われた事実）は、スクロールしてすぐの帯に置く。
 */
/** 最初の画面：シフトアプリを部品に分けて、奥行きのある位置に浮かせる（スクロールで1枚に重なる） */
const EX_PARTS: [string, string][] = [
  ['tabs', '3つのタブ'],
  ['cal', 'カレンダー'],
  ['mine', '自分のシフト'],
  ['team', '一緒に働く人'],
];
function heroExplode(s: Shot) {
  return `<div class="hero-pc ex">
      ${shotImg(s, 'ex-base', true)}
      ${EX_PARTS.map(([k, label]) => `<span class="ex-l ex-${k}" aria-hidden="true"><img src="${s.src}" alt="" width="${s.w}" height="${s.h}" decoding="async"><em>${label}</em></span>`).join('')}
    </div>`;
}

function hero() {
  const dots = buildDots();
  const shift = track('shift');
  const proof: [string, string, string][] = [
    ['#case-shift', '約10人', 'シフトアプリを、約4か月本番で利用'],
    ['#case-mogiten', '3日間', '文化祭で、2店舗が会計アプリを利用'],
    ['#more', `${dots.length}本`, '12か月（2025年12月〜2026年11月）に作ったもの'],
  ];
  return `<section class="hero" id="hero" aria-labelledby="hero-h">
  <div class="hero-text tile">
    <h1 class="hero-h" id="hero-h"><span class="hl"><span class="hl-in">現場の困りごとを聞いて、</span></span><span class="hl"><span class="hl-in"><em class="mark">実際に使われる</em></span></span><span class="hl"><span class="hl-in">アプリにする。</span></span></h1>
    <p class="hero-sub">${esc(site.affiliation.replace('（2028年卒業予定）', '・2028卒'))}／プロダクトエンジニア志望。<br>使う人の話を聞き、作って、運用まで回しています。</p>
    <p class="hero-cta"><a class="btn" href="#work">代表作を読む<span aria-hidden="true"> →</span></a><a class="hero-link" href="#contact">連絡先</a></p>
  </div>
  <a class="hero-art tile c-shift" href="${workPath('shift')}">
    <span class="hero-cap"><small>CASE 01・約10人が約4か月使用</small><b>シフトアプリ</b><span class="vh">のケースを読む</span></span>
    <span class="hero-go" aria-hidden="true">→</span>
    ${heroExplode(shift.shots![0])}
    ${shotImg(shift.shots![1], 'hero-sp', true)}
  </a>
  ${memo(siteNotes.hero)}
  ${memo(siteNotes.nav)}
</section>
<ul class="proof reveal" aria-label="実際に使われた実績">${proof.map(([href, n, d]) => `<li><a href="${href}"><b class="count">${esc(n)}</b><span>${esc(d)}</span></a></li>`).join('')}</ul>
`;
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

/** 見どころ（3つ）。どれもデータに書いた事実から作り、押すと「くわしく読む」の該当箇所へ進む */
function highlights(st: Story, t: Track): string {
  const cards: { k: string; h: string; items: string[]; to: string }[] = [];
  if (t.decisions) cards.push({ k: '判断', h: `作るときに決めたこと ${t.decisions.length}つ`, items: t.decisions.map((d) => `${d.title}：${d.after}`), to: 'cs-plan' });
  if (t.fixes) cards.push({ k: '運用', h: `運用中に直したこと ${t.fixes.length}つ`, items: t.fixes.map((f) => (t.fixes!.length === 1 ? `${f.title}：${f.fix}` : f.title)), to: 'cs-ops' });
  else cards.push({ k: '画面', h: '画面の工夫', items: st.pins.map((p) => p.text), to: 'cs-ux' });
  const ops = t.sections!.find((x) => x.key === 'ops')!;
  cards.push({
    k: t.review ? '振り返り' : '反応',
    h: st.quote ? `「${st.quote.text}」（${st.quote.who}）` : '振り返り',
    items: t.review ? t.review.map(([a, b]) => `${a}：${b}`) : ops.body,
    to: 'cs-ops',
  });
  return `<section class="hls" aria-labelledby="hls-h">
    <h2 class="hls-h" id="hls-h">見どころ</h2>
    <ol class="hl-cards">${cards.slice(0, 3).map((c, n) => `<li class="hl-card">
      <p class="hl-k"><span>${n + 1}</span>${esc(c.k)}</p>
      <h3 class="hl-h">${esc(c.h)}</h3>
      <ul class="hl-items">${c.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <a class="hl-more" href="#${c.to}">くわしく<span aria-hidden="true"> →</span></a>
    </li>`).join('')}</ol>
  </section>`;
}

function casePage(st: Story, i: number): Page {
  const t = track(st.slug);
  const next = stories[(i + 1) % stories.length];
  const nt = track(next.slug);
  const main = t.links.find((l) => !l.label.startsWith('GitHub'));
  const others = t.links.filter((l) => l !== main);
  const extraShots = t.shots!.filter((_, k) => k !== st.pinShot && k !== 0);
  const roles = t.sections!.map((s) => [s.key, s.role.split('・')[0], STEP_NAMES[s.key][1]] as const);
  return {
    path: workPath(st.slug), slug: st.slug,
    title: `${t.title} ― ${site.name}`,
    description: `${t.title}：${t.lead}`,
    main: `<article class="case c-${st.slug}">
  <header class="case-head">
    <div class="case-intro">
      <p class="crumb"><a href="/#work">← 代表作</a></p>
      <p class="case-no">CASE ${st.no}</p>
      <h1 class="case-h vtt-${st.slug}">${esc(t.title)}</h1>
      <p class="case-lead">${esc(t.lead)}</p>
      <dl class="sum">
        <div><dt>困りごと</dt><dd><b>${esc(st.trigger)}</b>${esc(st.context)}</dd></div>
        <div><dt>やったこと</dt><dd>${esc(st.did)}</dd></div>
        <div><dt>結果</dt><dd><b>${esc(st.result)}</b></dd></div>
      </dl>
      <p class="case-cta">${main ? ext(main.href, esc(main.label), 'btn') : ''}${others.map((l) => ext(l.href, esc(l.label), 'btn btn-ghost')).join('')}${main?.note ? `<span class="muted">${esc(main.note)}</span>` : ''}</p>
    </div>
    <div class="case-art vt-${st.slug}">${shotImg(t.shots![0], '', true)}</div>
  </header>
  <nav class="roles" aria-label="担当した範囲（押すと、くわしい説明へ進みます）">
    <p class="roles-k">1人で担当した範囲</p>
    <ol>${roles.map(([k, r, name]) => `<li><a href="#cs-${k}"><b>${esc(r)}</b><span>${esc(name)}</span></a></li>`).join('')}</ol>
    <p class="roles-note">${esc(st.role)}</p>
  </nav>
  ${highlights(st, t)}
  <details class="detail" id="detail">
    <summary><span class="detail-t">くわしく読む</span><span class="detail-d">企画・画面・仕組み・運用を、順番に説明しています。</span></summary>
    <div class="case-shot">${pinnedShot(st, t)}</div>
    <div class="case-body">
    ${t.sections!.map((s) => {
      const [no, name] = STEP_NAMES[s.key];
      return `<section class="cs" aria-labelledby="cs-${s.key}">
        <p class="cs-no">${no}</p>
        <div><h2 class="cs-h" id="cs-${s.key}">${esc(name)}<span class="role">${esc(s.role)}</span></h2>
        ${s.body.map((p) => `<p>${esc(p)}</p>`).join('')}
        ${s.key === 'plan' && t.constraints ? `<h3 class="sub-h">守る必要があったこと</h3><dl class="flow flow-plain">${t.constraints.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
        ${s.key === 'plan' && t.decisions ? `<h3 class="sub-h">決めたこと</h3>${decisionList(t.decisions)}` : ''}
        ${s.key === 'ops' && st.quote ? `<blockquote class="voice"><p>「${esc(st.quote.text)}」</p><cite>${esc(st.quote.who)}の言葉</cite></blockquote>` : ''}
        ${s.key === 'ops' && t.fixes ? `<h3 class="sub-h">運用中に直したこと</h3>${fixList(t.fixes)}` : ''}
        ${s.key === 'ops' && t.review ? `<h3 class="sub-h">振り返り</h3><dl class="flow flow-plain">${t.review.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}</div>
      </section>`;
    }).join('')}
    ${extraShots.map((s) => `<figure class="extra">${shotImg(s)}</figure>`).join('')}
    <section class="cs" aria-labelledby="cs-stack"><p class="cs-no">05</p><div><h2 class="cs-h" id="cs-stack">使った技術</h2><ul class="chips">${t.tech.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></section>
    </div>
  </details>
  <nav class="case-next c-${next.slug}" aria-label="次の作品">
    <a class="case-next-a" href="${workPath(next.slug)}"><span class="muted">次の作品 CASE ${next.no}</span><b>${esc(nt.title)}<span aria-hidden="true"> →</span></b></a>
    <a class="case-next-c" href="/#contact"><span class="muted">話を聞いてみたい方は</span><b>連絡する<span aria-hidden="true"> →</span></b></a>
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

