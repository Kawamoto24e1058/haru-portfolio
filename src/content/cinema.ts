/**
 * 試作：ポートフォリオ全体を、映画館で上映しているものに見立てる。
 *   入口の入場券 ＝ 自己紹介（誰か・何ができるか・根拠の数字）。半券をもぎって入場する
 *   スクリーン   ＝ 映写機の光で、すべてをここに映す
 *     プログラム → 作品3本（幕ごとの字幕。最後の幕は「自分とAIの分担」）→ 上映記録（58本）→ 次回作（連絡先）
 * エンドロールは置かない。終わりではなく「つづく」で締める（これからも作り続けるため）。
 * 架空の館名は付けない。実在の映画・映画館のロゴやポスターも使わない。
 */
import { esc, text, type Page } from './pages';
import { pillars, site, tracks } from './data';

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
      <p class="tk-stub-k">上映記録</p>
      <p class="tk-stub-n">58<small>本</small></p>
      <button type="button" class="tk-tear" id="tk-tear">もぎって入場<span aria-hidden="true"> →</span></button>
    </div>
  </div>
  <p class="cn-hint">半券を右へドラッグしてもぎる、またはボタンを押す</p>
</section>`;
}

/** プログラム：今日の上映の一覧。ここから好きな作品へ飛べる */
function program() {
  return `<div class="reel" data-reel="program" hidden>
  <div class="cut cut-prog is-on">
    <p class="rk">本日の上映</p>
    <ol class="prog">
      ${films.map((f) => {
        const t = track(f.slug);
        return `<li><a href="#${f.slug}"><span class="prog-no">${f.no}</span><span class="prog-t">${esc(t.title)}</span><span class="prog-tag">${esc(f.tagline)}</span><span class="prog-meta">${esc(t.badges.join('・'))}${t.made ? `　形になるまで ${esc(t.made)}` : ''}</span></a></li>`;
      }).join('')}
      <li class="is-sub"><a href="#record"><span class="prog-no">＋</span><span class="prog-t">上映記録</span><span class="prog-tag">約11か月で58本</span></a></li>
    </ol>
  </div>
</div>`;
}

function filmReel(f: Film) {
  const t = track(f.slug);
  const shot = (i?: number) => {
    if (i === undefined) return '';
    const s = t.shots![i];
    return `<img class="sc-img${s.tall ? ' is-tall' : ''}" src="${s.src}" alt="${esc(s.alt)}" width="${s.w}" height="${s.h}" loading="lazy" decoding="async">`;
  };
  const main = t.links.find((l) => !l.label.startsWith('GitHub'));
  const n = f.cuts.length + 1;
  return `<div class="reel" data-reel="${f.slug}" aria-label="${esc(t.title)}" hidden>
  <div class="cut cut-title"><p class="rk">上映作品 ${f.no}</p><p class="ct-h">${esc(t.title)}</p><p class="ct-tag">${esc(f.tagline)}</p><p class="ct-lead">${esc(t.lead)}</p></div>
  ${f.cuts.map((c) => `<div class="cut${c.shot === undefined ? ' is-text' : ''}">${shot(c.shot)}<p class="sub"><span class="sub-act">${esc(c.act)}</span>${esc(c.line)}</p></div>`).join('')}
  <div class="cut cut-split">
    <p class="rk">第${n}幕　分担</p>
    <div class="split2">
      <div><p class="split2-h">自分がやったこと</p><ul>${f.me.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div><p class="split2-h">AIに任せたこと</p><ul>${f.ai.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    </div>
    <p class="split2-tech">使った技術　${t.tech.map(esc).join('・')}</p>
    <p class="reel-links">${main ? `<a href="${esc(main.href)}" target="_blank" rel="noopener noreferrer">${esc(main.label)}<span aria-hidden="true"> ↗</span>${NEW_TAB}</a>` : ''}<a href="/work/${f.slug}/">詳しく読む</a></p>
  </div>
</div>`;
}

function record() {
  return `<div class="reel" data-reel="record" hidden>
  <div class="cut cut-rec">
    <p class="rk">上映記録</p>
    <p class="rec-h">2025年12月から2026年11月までに、<b>58本</b>。</p>
    <div class="band">
      <canvas id="band-canvas" tabindex="0" role="img" aria-label="作った日の順に並んだ58本の制作物。2025年12月から2026年11月まで、ほぼ毎月作っている"></canvas>
      <div class="tip" id="tip" role="status" hidden></div>
    </div>
    <p class="rec-note">点1つが1本（公開51本、非公開7本）。カーソルを重ねる（またはタップ、矢印キー）と作品名が出ます。非公開のものは名前を伏せています。</p>
  </div>
</div>`;
}

function nextReel() {
  return `<div class="reel" data-reel="next" hidden>
  <div class="cut cut-next">
    <p class="rk">次回作</p>
    <p class="nx-h">次の作品は、<br>あなたの現場で。</p>
    <p class="nx-mail">${text(site.email)}</p>
    <p class="reel-links"><a href="${site.github}" target="_blank" rel="noopener noreferrer">GitHub<span aria-hidden="true"> ↗</span>${NEW_TAB}</a><a href="/">読むモードで全部を見る</a></p>
    <p class="nx-cont">つづく</p>
  </div>
</div>`;
}

function theater() {
  return `<section class="cn-theater" id="cn-theater" aria-label="スクリーン">
  <canvas class="beam" id="cn-beam" aria-hidden="true"></canvas>
  <div class="stage" id="cn-stage">
    <div class="screen" id="cn-screen">
      <div class="leader" aria-hidden="true"><span></span></div>
      ${program()}
      ${films.map(filmReel).join('')}
      ${record()}
      ${nextReel()}
    </div>
    <div class="curtain is-l" aria-hidden="true"></div><div class="curtain is-r" aria-hidden="true"></div>
  </div>
  <div class="seats" aria-hidden="true"></div>
  <nav class="th-ctl" aria-label="上映の操作">
    <a class="th-btn is-ghost" href="#program" id="th-prog">プログラム</a>
    <button type="button" class="th-btn" id="th-prev" aria-label="前へ">←</button>
    <span class="th-count" id="th-count"></span>
    <button type="button" class="th-btn is-main" id="th-next">次へ<span aria-hidden="true"> →</span></button>
  </nav>
</section>`;
}

export function cinemaPage(): Page {
  return {
    path: '/cinema/', slug: 'cinema',
    title: `${site.name} ― ポートフォリオ（試作：映画館）`,
    description: `${site.name}（${site.affiliation}）のポートフォリオを、映画館のスクリーンに映す試作。`,
    main: `<div class="cn" id="cn" data-scene="entry">
  <div class="cn-bar">
    <a class="cn-logo" href="#" id="cn-home">${esc(site.name)}</a>
    <div class="cn-tools">
      <a class="cn-tool" href="/">読むモード</a>
      <button type="button" class="cn-tool" id="cn-motion" aria-pressed="false">演出オフ</button>
    </div>
  </div>
  ${ticket()}
  ${theater()}
</div>`,
  };
}
