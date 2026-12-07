/**
 * 映画館の試作：スクリーンに映して操作する「作品の紹介サイト」。
 * 実物のサイトを埋め込めない作品のために、このポートフォリオの中に作る（外部への通信なし）。
 * 3作品が同じ見た目にならないよう、作品ごとに別の型にする。
 *   シフトアプリ ＝ カレンダー：機能をマス目に置き、押すと説明が出る。画面の設計メモを番号で触れる
 *   模擬店会計   ＝ 会計カウンター：「札を渡す → 会計する → 番号で呼ぶ」を押すと、札・レシート・呼び出し表示が動く
 *   Hand Chess   ＝ 実物のサイトをそのまま動かす（live.ts）
 * 中身は data.ts の確認済みの事実だけ。実物と違う動き（偽のシフト作成など）は作らない。
 */
import { esc, type Page } from './pages';
import { site, stories, tracks } from './data';

const track = (slug: string) => tracks.find((t) => t.slug === slug)!;
const story = (slug: string) => stories.find((s) => s.slug === slug)!;
const NEW_TAB = '<span class="vh">（新しいタブで開きます）</span>';
const ext = (href: string, label: string, cls: string) =>
  `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}<span aria-hidden="true"> ↗</span>${NEW_TAB}</a>`;
/** スクリーン（iframe）の中から、読むモードのページへは画面全体で移る */
const top = (href: string, label: string, cls: string) => `<a class="${cls}" href="${href}" target="_top">${esc(label)}</a>`;

// =========================================================
// シフトアプリ：カレンダー
// =========================================================
const SHIFT_CELLS: [string, string][] = [
  ['シフト確認', '開いてすぐ、自分のシフトの日程が分かる画面にした。'],
  ['希望提出', 'スタッフが、出られる日の希望をアプリから出す。提出には締め切りがある。'],
  ['お知らせ', '機能を「シフト確認」「希望提出」「お知らせ」に分け、1つの画面でやることを絞った。'],
  ['自動生成', '集まった希望から、シフトを自動で生成する。'],
  ['', ''],
  ['プッシュ通知', '確定したシフトを、プッシュ通知で全員に届ける。'],
  ['LINE通知', '確定したシフトを、LINEグループへの通知でも共有する。'],
  ['締め切り', '提出の締め切りと、締め切り後のロックを持たせた。'],
  ['担当', 'ホールやキッチンなどの担当を、シフトと一緒に扱う。'],
  ['', ''],
  ['人手の警告', '人手が足りない日に、警告を出す。'],
  ['定休・臨時休業', '定休日や臨時休業を設定できる。'],
  ['ホームに追加', 'ホーム画面に追加して、アプリのように使える（PWA）。'],
  ['', ''],
];

/**
 * 前（紙・手作業）と後（アプリ）を、つまみで見比べる。
 * 「前」は当時の状態を表した図（イメージ）で、実物の写真ではない。
 * JS が無いときは、前と後が上下に並ぶだけ（どちらも読める）。
 */
function ba(id: string, before: string, after: { src: string; alt: string; w: number; h: number }, note: string): string {
  return `<section class="ba" aria-labelledby="${id}">
    <h2 class="ba-h" id="${id}">前と後を、見比べる</h2>
    <div class="ba-box">
      <figure class="ba-after"><img src="${after.src}" alt="${esc(after.alt)}" width="${after.w}" height="${after.h}" decoding="async"><figcaption class="ba-lb">後：アプリ</figcaption></figure>
      <figure class="ba-before">${before}<figcaption class="ba-lb">前：紙・手作業<small>（図はイメージ）</small></figcaption></figure>
      <span class="ba-bar" aria-hidden="true"></span>
      <input class="ba-r" type="range" min="0" max="100" value="100" aria-label="前と後の見比べ。値が小さいほど「後：アプリ」が広く見えます">
    </div>
    <p class="ba-hint"><span aria-hidden="true">← </span>つまみを左へ引くと、アプリの画面になります。${esc(note)}</p>
  </section>`;
}

function shiftIntro(): Page {
  const t = track('shift');
  const st = story('shift');
  const demo = t.links[0];
  const staff = t.shots![1];
  const admin = t.shots![0];
  return {
    path: '/cinema/intro/shift/', slug: 'intro-shift',
    title: `シフトアプリ ― 紹介（${site.name}）`,
    description: 'アルバイト先の焼肉店で、シフトを自動で作って全員に共有するアプリの紹介。',
    main: `<div class="ix ix-shift">
  <header class="xs-top"><b><span class="xs-dot" aria-hidden="true"></span>シフトアプリ</b><span>紹介サイト</span></header>

  <section class="xs-hero" aria-labelledby="xs-h">
    <p class="xs-k">アルバイト先の焼肉店で聞いた「時間がかかって不便」から</p>
    <h1 class="xs-h" id="xs-h">紙で<em>約5日</em>かかっていたシフト作りを、<br>1つのアプリに。</h1>
    <p class="xs-sub">希望の提出、シフトの作成、全員への共有まで。</p>
    <dl class="xs-nums">
      <div><dt>使っている人</dt><dd>約10人</dd></div>
      <div><dt>運用</dt><dd>約4か月</dd></div>
      <div><dt>形になるまで</dt><dd>約1週間</dd></div>
    </dl>
  </section>

  ${ba('xs-ba', `<div class="bb-paper">
        <p class="bb-t">○月 シフト表<span>（手書き）</span></p>
        <div class="bb-grid">${Array.from({ length: 28 }, (_, i) => `<i class="${[2, 5, 9, 12, 16, 19, 23, 26].includes(i) ? 'x' : [7, 14, 21].includes(i) ? 'q' : ''}"></i>`).join('')}</div>
        <ul class="bb-memo"><li>希望を集めて、手で書き込む</li><li>書き直しと確認がくり返し</li></ul>
        <p class="bb-days">完成まで<b>約5日</b></p>
      </div>`, admin, '同じ月のカレンダーを、店長の画面で開いたところです。')}

  <section class="xs-cal" aria-labelledby="xs-cal-h">
    <h2 class="xs-h2" id="xs-cal-h">できること</h2>
    <p class="xs-lead">マスを押すと、説明が出ます。</p>
    <div class="cal">
      <div class="cal-w" aria-hidden="true">${['日', '月', '火', '水', '木', '金', '土'].map((d) => `<span>${d}</span>`).join('')}</div>
      <ul class="cal-g">${SHIFT_CELLS.map(([k, v], i) => k
        ? `<li><button type="button" class="cal-c" data-text="${esc(v)}" aria-pressed="false"><small>${i + 1}</small>${esc(k)}</button></li>`
        : `<li class="cal-off" aria-hidden="true"><small>${i + 1}</small></li>`).join('')}</ul>
      <p class="cal-out" id="cal-out" aria-live="polite">マスを1つ選んでください。</p>
    </div>
  </section>

  <section class="xs-scr" aria-labelledby="xs-scr-h">
    <h2 class="xs-h2" id="xs-scr-h">画面の設計メモ</h2>
    <div class="xs-tabs" role="tablist" aria-label="画面の切り替え">
      <button type="button" role="tab" aria-selected="true" aria-controls="xs-p1" id="xs-t1">スタッフの画面</button>
      <button type="button" role="tab" aria-selected="false" aria-controls="xs-p2" id="xs-t2" tabindex="-1">店長の画面</button>
    </div>
    <div class="xs-pane" role="tabpanel" id="xs-p1" aria-labelledby="xs-t1">
      <figure class="xs-phone">
        <div class="xs-phone-in">
          <img src="${staff.src}" alt="${esc(staff.alt)}" width="${staff.w}" height="${staff.h}" loading="lazy" decoding="async">
          ${st.pins.map((p, i) => `<button type="button" class="xs-pin" data-x="${p.x}" data-y="${p.y}" data-n="${i}" aria-label="設計メモ ${i + 1}">${i + 1}</button>`).join('')}
        </div>
      </figure>
      <ol class="xs-notes">${st.pins.map((p, i) => `<li data-n="${i}">${esc(p.text)}</li>`).join('')}</ol>
    </div>
    <div class="xs-pane" role="tabpanel" id="xs-p2" aria-labelledby="xs-t2" hidden>
      <figure class="xs-pc"><img src="${admin.src}" alt="${esc(admin.alt)}" width="${admin.w}" height="${admin.h}" loading="lazy" decoding="async"></figure>
    </div>
    <p class="xs-note">店名と実際のデータは伏せ、架空のお店のデモ版で紹介しています。</p>
  </section>

  <section class="xs-fix" aria-labelledby="xs-fix-h">
    <h2 class="xs-h2" id="xs-fix-h">使われながら、直したこと</h2>
    <ul>${['生成したシフトが崩れる', '共有がうまくいかない', 'ログインに時間がかかる'].map((x) => `<li><span class="xs-ok" aria-hidden="true">修正済み</span>${esc(x)}</li>`).join('')}</ul>
  </section>

  <section class="xs-role" aria-labelledby="xs-role-h">
    <h2 class="xs-h2" id="xs-role-h">分担</h2>
    <div class="xs-role-g">
      <div><p>自分</p><b>企画・画面設計・AIの提案が良いかの判断・運用と改修</b></div>
      <div><p>AI（Claude Code）</p><b>コードを書く作業</b></div>
    </div>
    <p class="xs-tech">${t.tech.map(esc).join('・')}</p>
  </section>

  <footer class="xs-foot">
    ${ext(demo.href, demo.label, 'xs-btn')}
    <span>${esc(demo.note ?? '')}</span>
    ${top('/work/shift/', '詳しく読む（読むモード）', 'xs-more')}
  </footer>
</div>`,
  };
}

// =========================================================
// 模擬店会計：会計カウンター
// =========================================================
function mogitenIntro(): Page {
  const t = track('mogiten');
  const st = story('mogiten');
  const shot = t.shots![0];
  const app = t.links[0];
  const line = (k: string, v = '') => `<li><span>${esc(k)}</span>${v ? `<b>${esc(v)}</b>` : ''}</li>`;
  return {
    path: '/cinema/intro/mogiten/', slug: 'intro-mogiten',
    title: `模擬店会計 ― 紹介（${site.name}）`,
    description: '文化祭の模擬店のための会計アプリの紹介。',
    main: `<div class="ix ix-mogi">
  <header class="xm-top"><b>模擬店会計</b><span>文化祭の模擬店のための会計アプリ</span></header>

  ${ba('xm-ba', `<div class="bb-desk">
        <div class="bb-tray" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
        <ul class="bb-slips"><li>注文A ×2<span>通した？</span></li><li>注文B ×1<span>？</span></li><li>注文C ×3</li></ul>
        <p class="bb-trouble"><b>釣り銭のミス</b><b>注文の通し忘れ</b></p>
      </div>`, shot, '会計と注文を、スマホとタブレットで受け持つ形にしました。')}

  <ol class="xm-steps" aria-label="アプリの3つの段階。押すと、それぞれの台が動きます">
    <li><button type="button" class="xm-step" data-step="1"><i>1</i>札を渡す</button></li>
    <li><button type="button" class="xm-step" data-step="2"><i>2</i>会計する</button></li>
    <li><button type="button" class="xm-step" data-step="3"><i>3</i>番号で呼ぶ</button></li>
  </ol>

  <div class="xm-counter">
    <section class="xm-st xm-tag-st" aria-labelledby="xm-1">
      <h2 class="xm-h" id="xm-1">札　<small>困りごと</small></h2>
      <div class="xm-tag" id="xm-tag"><span class="xm-tag-n">02</span><span class="xm-tag-hole" aria-hidden="true"></span></div>
      <ul class="xm-trouble"><li>釣り銭のミス</li><li>受けた注文が、厨房に通っていない</li></ul>
      <p class="xm-p">文化祭の模擬店で、毎年のように起きていた。会計と注文の受け渡しを、スマホとタブレットだけで回せるようにした。</p>
    </section>

    <section class="xm-st xm-reg-st" aria-labelledby="xm-2">
      <h2 class="xm-h" id="xm-2">レジ　<small>できること</small></h2>
      <div class="xm-printer" aria-hidden="true"></div>
      <div class="xm-receipt" id="xm-receipt">
        <p class="rc-h">模擬店会計</p>
        <ul class="rc">
          ${line('レジ・厨房・呼び出し表示')}
          ${line('注文を厨房へ', 'リアルタイム')}
          ${line('売り切れ・割引')}
          ${line('お釣りの計算')}
          ${line('日報・レジ締め')}
          ${line('部員の参加', 'QRコード')}
        </ul>
        <ul class="rc">
          ${line('形になるまで', '約5時間')}
          ${line('運用できるまで', '約3日')}
          ${line('本番', '3日間')}
          ${line('', '2店舗・約10人')}
        </ul>
        <ul class="rc">
          ${line('自分', '企画・画面設計・判断・当日の運用')}
          ${line('AI', 'コードを書く作業')}
        </ul>
        <p class="rc-tech">${t.tech.map(esc).join(' / ')}</p>
        <p class="rc-end">ご利用ありがとうございました</p>
      </div>
    </section>

    <section class="xm-st xm-call-st" aria-labelledby="xm-3">
      <h2 class="xm-h" id="xm-3">呼び出し　<small>使った人の声</small></h2>
      <div class="xm-board" id="xm-board">
        <p class="xm-board-k">お呼び出し</p>
        <p class="xm-board-n">02</p>
        <p class="xm-board-q">「ミスが明らかに減った」</p>
      </div>
      <p class="xm-p">過去の文化祭を知る人から聞いた言葉。会計の担当者が慌てる場面もなかった。数字での比較はしていない。</p>
    </section>
  </div>

  <section class="xm-scr" aria-labelledby="xm-scr-h">
    <h2 class="xm-h" id="xm-scr-h">実際の画面　<small>番号を押すと、設計メモが出ます</small></h2>
    <div class="xm-scr-g">
      <figure class="xm-shot">
        <img src="${shot.src}" alt="${esc(shot.alt)}" width="${shot.w}" height="${shot.h}" loading="lazy" decoding="async">
        ${st.pins.map((p, i) => `<button type="button" class="xm-pin" data-x="${p.x}" data-y="${p.y}" data-n="${i}" aria-label="設計メモ ${i + 1}">${i + 1}</button>`).join('')}
      </figure>
      <ol class="xm-notes">${st.pins.map((p, i) => `<li data-n="${i}">${esc(p.text)}</li>`).join('')}</ol>
    </div>
  </section>

  <footer class="xm-foot">
    ${ext(app.href, app.label, 'xm-btn')}
    <span>${esc(app.note ?? '')}。使ったのは、まだ自分たちの店舗だけ。</span>
    ${top('/work/mogiten/', '詳しく読む（読むモード）', 'xm-more')}
  </footer>
</div>`,
  };
}

export const introPages = (): Page[] => [shiftIntro(), mogitenIntro()];
