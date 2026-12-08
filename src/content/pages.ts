/**
 * 各ページの HTML をビルド時に作る（vite.config.ts から呼ぶ）。
 *   /                 トップ（紙とメモ → アプリの画面に変わる最初の画面、代表作、できること、進め方、人となり、ほかの作品、連絡先）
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
// トップ
// =========================================================
/**
 * 最初の画面：左に「誰で、何ができるか」（最初から読める）、右のスマホで「相談 → アプリ → 使われ方」が流れる。
 * スマホは待たせる入口ではなく、横で流れる図。見なくても左だけで伝わる。
 * チャットは実際のやりとりの再現（シフトアプリは口頭、模擬店会計は自分からの提案）。その旨を画面に書く。
 */
type Msg =
  | { who: 'them' | 'me'; text: string; by?: string }
  | { who: 'sys'; text: string }
  | { who: 'shot'; slug: string; i: number }
  | { who: 'end'; slug: string; text: string };
const CHATS: { slug: string; title: string; note: string; msgs: Msg[] }[] = [
  {
    slug: 'shift', title: 'シフトアプリ', note: '口頭での会話を、チャット風に再現',
    msgs: [
      { who: 'sys', text: 'アルバイト先の焼肉店。シフトは紙に手作業、完成まで約5日' },
      { who: 'them', by: 'アルバイト先', text: '時間がかかって不便' },
      { who: 'me', text: '希望の提出から共有まで、1つのアプリにしてみます' },
      { who: 'shot', slug: 'shift', i: 1 },
      { who: 'sys', text: '約1週間で形に' },
      { who: 'end', slug: 'shift', text: '約10人が、約4か月使っている' },
    ],
  },
  {
    slug: 'mogiten', title: '模擬店会計', note: '自分からの提案を、チャット風に再現',
    msgs: [
      { who: 'sys', text: '文化祭の模擬店。毎年のように、釣り銭のミスと注文の通し忘れ' },
      { who: 'me', text: '会計と注文を、スマホとタブレットでつなぐアプリを作ってみます' },
      { who: 'shot', slug: 'mogiten', i: 0 },
      { who: 'sys', text: '約5時間で形に。3日間・2店舗・約10人で使用' },
      { who: 'them', by: '使った人', text: 'ミスが明らかに減った' },
      { who: 'end', slug: 'mogiten', text: '詳しく読む' },
    ],
  },
];

function msg(m: Msg) {
  if (m.who === 'sys') return `<li class="cm cm-sys">${esc(m.text)}</li>`;
  if (m.who === 'shot') {
    const sh = track(m.slug).shots![m.i];
    return `<li class="cm cm-me cm-shot"><img src="${sh.src}" alt="${esc(sh.alt)}" width="${sh.w}" height="${sh.h}" decoding="async"></li>`;
  }
  if (m.who === 'end') return `<li class="cm cm-end"><a href="${workPath(m.slug)}"><b>${esc(m.text)}</b><span>${esc(track(m.slug).title)}の事例を読む →</span></a></li>`;
  return `<li class="cm cm-${m.who}">${m.who === 'them' && m.by ? `<small>${esc(m.by)}</small>` : ''}<p>${m.who === 'them' ? `「${esc(m.text)}」` : esc(m.text)}</p></li>`;
}

const HC_FACTS = [
  ['課題解決', '紙で約5日 → 1つのアプリに'],
  ['DX・運用', '約10人 × 約4か月、使われている'],
  ['現場の声', '「ミスが明らかに減った」'],
];

function hero() {
  return `<section class="hc" id="hero" aria-labelledby="hero-h">
  <div class="hc-in">
    <div class="hc-info">
      <p class="hc-who"><b>${esc(site.name)}</b><span>${esc(site.affiliation)}</span><span>${esc(site.roles)}</span></p>
      <h1 class="hc-h" id="hero-h"><span>現場の困りごとを聞いて、</span><span>実際に使われるアプリにする。</span></h1>
      <dl class="hc-facts">${HC_FACTS.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <p class="hc-cta"><a class="btn" href="#work">代表作を見る<span aria-hidden="true">↓</span></a></p>
    </div>
    <figure class="ph" aria-labelledby="ph-cap">
      <div class="ph-frame">
        ${CHATS.map((c, k) => `<div class="ph-chat" id="ph-${c.slug}" data-chat="${c.slug}"${k ? ' hidden' : ''}>
          <p class="ph-head"><b>${esc(c.title)}</b><span>${esc(c.note)}</span></p>
          <ol class="ph-log">${c.msgs.map(msg).join('')}</ol>
        </div>`).join('')}
      </div>
      <figcaption class="ph-foot">
        <span id="ph-cap" class="vh">相談からアプリができ、使われるまでの流れ（チャット風の再現）</span>
        <span class="ph-tabs" role="group" aria-label="作品を切り替える">${CHATS.map((c, k) => `<button type="button" class="ph-tab" data-to="${c.slug}" aria-pressed="${k === 0}">${esc(c.title)}</button>`).join('')}</span>
        <button type="button" class="ph-again" id="ph-again" hidden>もう一度</button>
      </figcaption>
    </figure>
  </div>
  ${memo(siteNotes.hero)}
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

function caseCard(st: Story) {
  const t = track(st.slug);
  const s = t.shots![0];
  return `<li class="card reveal">
    <a class="card-a" href="${workPath(st.slug)}">
      <div class="card-text">
        <p class="card-no">CASE ${st.no}</p>
        <p class="card-k">${esc(st.triggerLabel)}</p>
        <p class="card-q">${esc(st.trigger)}</p>
        <p class="card-arrow" aria-hidden="true">↓</p>
        <h3 class="card-t">${esc(t.title)}</h3>
        <p class="card-lead">${esc(t.lead)}</p>
        <ul class="badges">${t.badges.map((b) => `<li>${esc(b)}</li>`).join('')}${t.made ? `<li>形になるまで ${esc(t.made)}</li>` : ''}</ul>
        <span class="card-more">ケーススタディを読む<span aria-hidden="true">→</span></span>
      </div>
      <div class="card-img vt-${st.slug}">${shotImg(s)}</div>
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

function home(): Page {
  return {
    path: '/', slug: 'home',
    title: site.title,
    description: `${site.name}（${site.affiliation}）のポートフォリオ。${site.sub}`,
    main: `${hero()}
<section class="sec" id="work" aria-labelledby="work-h">
  <div class="sec-head reveal">
    <p class="sec-no">01</p>
    <h2 class="sec-h" id="work-h">代表作</h2>
    <p class="sec-lead">どれも、誰かの困りごとや思いつきから始まり、実際に使われるところまで持っていきました。</p>
  </div>
  <ol class="cards">${stories.map(caseCard).join('')}</ol>
  ${memo(siteNotes.work)}
</section>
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
  return [home(), ...stories.map(casePage), ...['/cinema/', '/cinema/intro/shift/', '/cinema/intro/mogiten/'].map(gonePage)];
}

/** シェル（index.html）に、ページの中身を差し込む */
export function fill(shell: string, p: Page): string {
  return shell
    .replaceAll('%TITLE%', esc(p.title))
    .replaceAll('%DESC%', esc(p.description))
    .replace('%PAGE%', p.slug)
    .replace('<!--@main-->', p.main);
}

