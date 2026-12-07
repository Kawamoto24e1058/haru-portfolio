/**
 * 試作：ポートフォリオ全体を、映画館に見立てる。「次へ」でめくるスライドにはしない。
 *   入口の入場券 ＝ 自己紹介（誰か・何ができるか・根拠の数字）。半券をもぎって入場する
 *   映写室       ＝ 棚のフィルム缶58本が制作量。机の缶3本が代表作。缶を映写機に掛けると上映が始まる
 *   スクリーン   ＝ 下のフィルムを手で引いて物語を送る（幕ごとの画面写真と字幕。最後の幕は分担）
 *   客席         ＝ 使ってくれた人。最後の幕で、使った人の数だけ灯り、確認できた声だけを出す
 *   空のリール   ＝ 次回作（連絡先）。エンドロールは置かず「つづく」で締める
 * 架空の館名は付けない。実在の映画・映画館のロゴやポスターも使わない。
 */
import { esc, text, type Page } from './pages';
import { pillars, site, tracks } from './data';
import { buildDots, dotDate, dotLabel } from '../lib/dots';

interface Cut {
  /** 幕の名前（第1幕 きっかけ など） */
  act: string;
  /** 字幕 */
  line: string;
  /** スクリーンに映す画面写真（無ければ文字だけ） */
  shot?: number;
}
interface Film {
  slug: string;
  no: string;
  tagline: string;
  cuts: Cut[];
  /** 自分がやったこと／AIに任せたこと */
  me: string[];
  ai: string[];
  /** 客席：灯す頭の数（使った人数が分かるときだけ）と、確認できた声 */
  aud: { lit: number; note: string; quote?: string; who?: string };
}

export const films: Film[] = [
  {
    slug: 'shift', no: '01', tagline: '「時間がかかって不便」',
    cuts: [
      { act: '第1幕　きっかけ', line: 'アルバイト先の焼肉店。店長が紙に手作業でシフトを組み、希望の締め切りから完成まで約5日かかっていた。', shot: 0 },
      { act: '第2幕　判断', line: '希望の提出、シフトの作成、全員への共有までを、1つのアプリにまとめることにした。', shot: 0 },
      { act: '第3幕　画面', line: '開いてすぐ、自分のシフトが分かる画面に。機能を3つに分け、1つの画面でやることを絞った。', shot: 1 },
      { act: '第4幕　仕組み', line: '集まった希望からシフトを自動で作り、プッシュ通知とLINEで全員に届ける。', shot: 1 },
      { act: '第5幕　いま', line: '約1週間で形にし、約10人が約4か月使っている。運用しながら、出てきた3つの不具合を直した。', shot: 0 },
    ],
    me: ['企画', '画面設計', 'AIの提案が良いかの判断', '運用と改修'],
    ai: ['コードを書く作業（Claude Code）'],
    aud: { lit: 10, note: '約10人が、約4か月使っている' },
  },
  {
    slug: 'mogiten', no: '02', tagline: '釣り銭のミスと、厨房に通っていない注文',
    cuts: [
      { act: '第1幕　きっかけ', line: '文化祭の模擬店では、釣り銭のミスや、受けた注文が厨房に通っていないことが毎年のように起きていた。' },
      { act: '第2幕　判断', line: '会計と注文の受け渡しを、スマホとタブレットだけで回せるようにすることにした。', shot: 0 },
      { act: '第3幕　画面', line: '「札を渡す → 会計する → 番号で呼ぶ」の3段階に分け、1つの画面でやることを1つにした。', shot: 0 },
      { act: '第4幕　仕組み', line: 'レジで受けた注文を、厨房の画面にリアルタイムで届ける。部員はQRコードから参加できる。', shot: 0 },
      { act: '第5幕　その後', line: '約5時間で形にし、約3日で運用できる状態に。文化祭の3日間、2店舗・約10人が使い、「ミスが明らかに減った」と聞いた。', shot: 0 },
    ],
    me: ['企画', '画面設計', 'AIの提案が良いかの判断', '当日の運用'],
    ai: ['コードを書く作業（Claude Code）'],
    aud: { lit: 10, note: '文化祭の3日間、2店舗・約10人が使った', quote: 'ミスが明らかに減った', who: '過去の文化祭を知る人' },
  },
  {
    slug: 'hand-chess', no: '03', tagline: '駒をつまめない人でも、チェスを',
    cuts: [
      { act: '第1幕　きっかけ', line: '手の動きを読み取る技術（MediaPipe）を試したかったことと、Webでチェスを指したかったことから。' },
      { act: '第2幕　判断', line: '駒をつまんで持ち上げられない人でも、チェスを体験できるのではと考えた。', shot: 0 },
      { act: '第3幕　画面', line: '自分の姿と手のカーソルを映し、今どこをつまんでいるかが分かるようにした。', shot: 0 },
      { act: '第4幕　仕組み', line: '親指と人差し指の位置から「つまむ」「離す」を判定する。相手のAI（Stockfish）はブラウザの中で動く。', shot: 0 },
      { act: '第5幕　その後', line: '2026年9月27日、LT会の当日に作り、そのまま発表した。触った人から「操作感が面白い」と言われた。', shot: 0 },
    ],
    me: ['企画', '操作の設計', 'AIの提案が良いかの判断', '発表'],
    ai: ['コードを書く作業（Claude Code）'],
    aud: { lit: 0, note: 'LT会の当日に作り、そのまま発表した', quote: '操作感が面白い', who: '触った人' },
  },
];

const track = (slug: string) => tracks.find((t) => t.slug === slug)!;
const NEW_TAB = '<span class="vh">（新しいタブで開きます）</span>';

function ticket() {
  return `<section class="cn-entry" id="cn-entry" aria-labelledby="tk-h">
  <div class="tk" id="tk">
    <div class="tk-main">
      <p class="tk-kind"><span>入場券</span><span class="tk-en" aria-hidden="true">ADMIT ONE</span></p>
      <p class="tk-who"><b>${esc(site.name)}</b>${esc(site.affiliation)}</p>
      <h1 class="tk-h" id="tk-h"><span>現場の「困った」を聞いて、</span><span>AIと一緒に、</span><span>使われるまで作りきる。</span></h1>
      <dl class="tk-fields">${pillars.map((p) => `<div><dt>${esc(p.key)}</dt><dd>${esc(p.num)}</dd></div>`).join('')}</dl>
      <p class="tk-role">志望　${esc(site.roles.replace(' を志望', ''))}</p>
    </div>
    <div class="tk-stub" id="tk-stub">
      <p class="tk-stub-k">上映作品</p>
      <p class="tk-stub-n">3<small>本</small></p>
      <p class="tk-stub-k">フィルム缶</p>
      <p class="tk-stub-n">58<small>本</small></p>
      <button type="button" class="tk-tear" id="tk-tear">もぎって入場<span aria-hidden="true"> →</span></button>
    </div>
  </div>
  <p class="cn-hint">半券を右へドラッグしてもぎる、またはボタンを押す</p>
</section>`;
}

/** 映写室：机の缶3本（代表作）、棚の缶58本（制作物）、空のリール（次回作） */
function booth() {
  const dots = buildDots();
  return `<section class="cn-booth" id="cn-booth" aria-labelledby="bo-h">
  <canvas class="bo-3d" id="bo-3d" aria-hidden="true" hidden></canvas>
  <div class="bo-ui">
    <header class="bo-head">
      <h2 class="bo-h" id="bo-h" tabindex="-1">映写室</h2>
      <p class="bo-hint" id="bo-hint">フィルム缶を選ぶと、スクリーンで上映が始まります。</p>
    </header>
    <ol class="bo-feat" aria-label="上映できるフィルム（代表作）">${films.map((f) => {
      const t = track(f.slug);
      return `<li><a class="can-big" href="#${f.slug}" data-slug="${f.slug}"><span class="can-disc" aria-hidden="true"><span>${f.no}</span></span><span class="can-tx"><span class="can-t">${esc(t.title)}</span><span class="can-tag">${esc(f.tagline)}</span><span class="can-meta">${esc(t.badges.join('・'))}</span></span></a></li>`;
    }).join('')}</ol>
    <div class="bo-shelf-wrap">
      <h3 class="bo-sh">棚　これまでに作ったもの <b>58本</b><span>2025年12月〜2026年11月</span></h3>
      <ol class="bo-shelf" id="bo-shelf" tabindex="0" aria-label="作った日の順に並んだ58本の制作物。矢印キーで1本ずつ選べます">${dots.map((d, i) => `<li class="sc sc-${d.kind}" data-i="${i}" data-label="${esc(dotLabel(d))}" data-date="${esc(dotDate(d))}"${d.url ? ` data-url="${esc(d.url)}"` : ''}></li>`).join('')}</ol>
      <div class="bo-tip" id="bo-tip" role="status" hidden></div>
      <p class="bo-note">公開51本、非公開7本。非公開のものは名前を伏せています。</p>
    </div>
    <a class="can-next" href="#next" id="bo-next-btn"><span class="reel-ico" aria-hidden="true"></span>空のリール　次回作のご案内</a>
  </div>
  <div class="bo-next" id="bo-next" role="dialog" aria-labelledby="nx-h" hidden>
    <p class="rk">次回作</p>
    <h3 class="nx-h" id="nx-h" tabindex="-1">次の作品は、<br>あなたの現場で。</h3>
    <p class="nx-mail">${text(site.email)}</p>
    <p class="reel-links"><a href="${site.github}" target="_blank" rel="noopener noreferrer">GitHub<span aria-hidden="true"> ↗</span>${NEW_TAB}</a><a href="/">読むモードで全部を見る</a></p>
    <p class="nx-cont">つづく</p>
    <a class="nx-close" href="#booth">映写室に戻る</a>
  </div>
</section>`;
}

function filmReel(f: Film) {
  const t = track(f.slug);
  const img = (i: number | undefined, cls: string, lazy = true) => {
    if (i === undefined) return '';
    const s = t.shots![i];
    return `<img class="${cls}${s.tall ? ' is-tall' : ''}" src="${s.src}" alt="${cls === 'sc-img' ? esc(s.alt) : ''}" width="${s.w}" height="${s.h}"${lazy ? ' loading="lazy"' : ''} decoding="async">`;
  };
  const main = t.links.find((l) => !l.label.startsWith('GitHub'));
  const n = f.cuts.length + 1;
  const cuts = [
    `<div class="cut cut-title"><p class="rk">上映作品 ${f.no}</p><p class="ct-h">${esc(t.title)}</p><p class="ct-tag">${esc(f.tagline)}</p><p class="ct-lead">${esc(t.lead)}</p></div>`,
    ...f.cuts.map((c) => `<div class="cut${c.shot === undefined ? ' is-text' : ''}">${img(c.shot, 'sc-img')}<p class="sub"><span class="sub-act">${esc(c.act)}</span>${esc(c.line)}</p></div>`),
    `<div class="cut cut-split">
    <p class="rk">第${n}幕　分担</p>
    <div class="split2">
      <div><p class="split2-h">自分がやったこと</p><ul>${f.me.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div><p class="split2-h">AIに任せたこと</p><ul>${f.ai.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    </div>
    <p class="split2-tech">使った技術　${t.tech.map(esc).join('・')}</p>
    <p class="reel-links">${main ? `<a href="${esc(main.href)}" target="_blank" rel="noopener noreferrer">${esc(main.label)}<span aria-hidden="true"> ↗</span>${NEW_TAB}</a>` : ''}<a href="/work/${f.slug}/">詳しく読む</a></p>
  </div>`,
  ];
  // 下に流すフィルムのコマ（各幕の縮小）
  const frames = [
    `<span class="fr fr-t">${esc(t.title)}</span>`,
    ...f.cuts.map((c) => (c.shot === undefined ? `<span class="fr fr-x">${esc(c.act.split('　')[0])}</span>` : `<span class="fr">${img(c.shot, 'fr-img')}</span>`)),
    `<span class="fr fr-x">分担</span>`,
  ];
  return `<div class="reel" data-reel="${f.slug}" data-lit="${f.aud.lit}" aria-label="${esc(t.title)}" hidden>
  ${cuts.join('')}
  <template class="frames">${frames.join('')}</template>
  <template class="say"><b>${esc(f.aud.note)}</b>${f.aud.quote ? `<span>「${esc(f.aud.quote)}」<small>${esc(f.aud.who ?? '')}</small></span>` : ''}</template>
</div>`;
}

function theater() {
  return `<section class="cn-theater" id="cn-theater" aria-label="スクリーン">
  <canvas class="beam" id="cn-beam" aria-hidden="true"></canvas>
  <div class="stage" id="cn-stage">
    <div class="screen" id="cn-screen">${films.map(filmReel).join('')}</div>
    <div class="curtain is-l" aria-hidden="true"></div><div class="curtain is-r" aria-hidden="true"></div>
  </div>
  <div class="aud" id="aud">
    <div class="aud-row" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i data-i="${i}"></i>`).join('')}</div>
    <p class="aud-say" id="aud-say" aria-live="polite" hidden></p>
  </div>
  <div class="seats" aria-hidden="true"></div>
  <div class="strip" id="strip">
    <div class="strip-gate" aria-hidden="true"></div>
    <div class="strip-in" id="strip-in" role="slider" tabindex="0" aria-label="フィルムを送る（左右にドラッグ、または矢印キー）" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0"></div>
  </div>
  <p class="strip-hint" id="strip-hint">フィルムを左へ引くと、物語が進みます</p>
  <a class="th-back" href="#booth">映写室に戻る</a>
</section>`;
}

export function cinemaPage(): Page {
  return {
    path: '/cinema/', slug: 'cinema',
    title: `${site.name} ― ポートフォリオ（試作：映画館）`,
    description: `${site.name}（${site.affiliation}）のポートフォリオを、映画館に見立てた試作。`,
    main: `<div class="cn" id="cn" data-scene="entry">
  <div class="cn-bar">
    <a class="cn-logo" href="#" id="cn-home">${esc(site.name)}</a>
    <div class="cn-tools">
      <a class="cn-tool" href="/">読むモード</a>
      <button type="button" class="cn-tool" id="cn-motion" aria-pressed="false">演出オフ</button>
    </div>
  </div>
  ${ticket()}
  ${booth()}
  ${theater()}
</div>`,
  };
}
