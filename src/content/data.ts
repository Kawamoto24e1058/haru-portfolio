/**
 * サイトに載せる中身。すべて本人の回答、または公開されている実物で確認できた事実だけを書く。
 * "TODO:" で始まる文字列は、画面上で［要入力］の目印付きで表示される。
 */

export interface Shot { src: string; alt: string; w: number; h: number; tall?: boolean }
export interface Link { label: string; href: string; note?: string }
export interface Section { key: string; role: string; title: string; body: string[] }

export interface Track {
  id: string;           // A1 など
  side: 'A' | 'B';
  slug?: string;        // 詳細ページがある曲だけ
  title: string;
  lead: string;
  /** 形になるまで（配信アプリの「再生時間」の位置に出す） */
  made?: string;
  madeNote?: string;
  /** カウンターに出す日付（作成日。分からない場合は無し） */
  date?: string;
  badges: string[];
  tech: string[];
  links: Link[];
  shots?: Shot[];
  sections?: Section[];
  /** 浅い曲の補足 */
  note?: string;
  /** 一覧には出すが、作品として扱わない（依頼案件） */
  plain?: boolean;
  /** 運用中に直した問題（起きたこと・原因・直し方） */
  fixes?: Fix[];
  /** 作るときの判断（前のやり方・最初の案 → 選んだ方法） */
  decisions?: Decision[];
  /** 作るときの制約（見出し・中身） */
  constraints?: [string, string][];
}
export interface Decision { title: string; before: string; after: string }
export interface Fix { title: string; what: string; cause: string; fix: string }

export const site = {
  name: '川本 晴春',
  title: '川本 晴春 ― 現場の困りごとを聞いて、実際に使われるアプリにする。',
  roles: 'フロントエンド寄りのプロダクトエンジニア（自社プロダクトのフルスタック）を志望',
  sub: '経済学部で人の行動を学びながら、使う人の話を聞き、画面を考え、自分で作って運用まで回しています。',
  affiliation: '桃山学院大学 経済学部（2028年卒業予定）',
  github: 'https://github.com/Kawamoto24e1058',
  email: 'kharu2514@gmail.com',
};

export const tracks: Track[] = [
  {
    id: 'A1', side: 'A', slug: 'shift', title: 'シフトアプリ',
    lead: 'アルバイト先の焼肉店で、シフトを自動で作って全員に共有するアプリ。',
    made: '約1週間', madeNote: '形になるまで。本番の運用は約1か月後から',
    badges: ['実運用', '約10人・約4か月'],
    tech: ['Svelte', 'Tailwind CSS', 'PWA', 'Web Push', 'Vercel', 'AIでのシフト自動生成'],
    links: [{ label: 'デモ版を開く', href: 'https://shift-app-demo-pi.vercel.app', note: '架空のお店・ダミーデータ。操作は保存されません' }],
    shots: [
      { src: '/shots/shift-admin.webp', alt: 'シフトアプリのデモ版。店長の画面で、月のカレンダーと、選んだ日の自分のシフト、その日に出勤するメンバーが並んでいる', w: 1200, h: 750 },
      { src: '/shots/shift-staff.webp', alt: 'シフトアプリのデモ版をスマホで開いたスタッフの画面。月のカレンダーに、定休日と調整中の日が表示されている', w: 520, h: 1125, tall: true },
    ],
    sections: [
      { key: 'plan', role: '企画・PM', title: '課題と判断', body: [
        'アルバイト先の焼肉店では、店長が紙に手作業でシフトを組んでいて、希望の締め切りから完成まで約5日かかっていた。「時間がかかって不便」という声を聞き、作ることにした。',
        '希望の提出、シフトの作成、全員への共有までを、1つのアプリにまとめた。',
      ] },
      { key: 'ux', role: 'デザイン', title: '画面と体験', body: [
        '開いてすぐ、自分のシフトの日程が分かる画面にした。',
        '機能を「シフト確認」「希望提出」「お知らせ」に分け、1つの画面でやることを絞った。情報を減らし、分けて見せることで、迷わず使えるようにしている。',
        'ホーム画面に追加して、アプリのように使える（PWA）。',
      ] },
      { key: 'tech', role: 'エンジニア', title: '技術', body: [
        '集まった希望から、シフトを自動で生成する。確定したシフトは、Webのプッシュ通知で全員に知らせる。',
        '提出の締め切りと締め切り後のロック、ホールやキッチンなどの担当、人手が足りない日の警告、定休日や臨時休業の設定も持たせた。',
      ] },
      { key: 'ops', role: '運用・社内SE', title: '運用と結果', body: [
        '約1週間で形にし、約1か月後から本番で運用。約10人が、約4か月使っている。',
        '運用しながら、下の3つの問題を直した。',
        '店名と実際のデータは伏せ、架空のお店のデモ版で紹介している。',
      ] },
    ],
    constraints: [
      ['お金', '学生なので、無料でできる範囲で作る。'],
      ['シフト', '一人ひとりの希望を反映する。未成年や新人は、基本的に1人にしない。'],
    ],
    decisions: [
      { title: '希望の集め方',
        before: 'LINEで希望を聞いていた。',
        after: 'アプリから希望を出す形に変えた。集まった希望を、そのままシフトの生成に使える。' },
      { title: '確定したシフトの知らせ方',
        before: '最初は、LINEで知らせる予定だった。',
        after: 'Webのプッシュ通知を使えるようにできたので、そちらを選んだ。' },
    ],
    fixes: [
      { title: '生成したシフトが、希望を無視する',
        what: '出した希望が、作られたシフトに反映されないことがあった。',
        cause: '希望の出し方が「休みたい日を出す」「出勤したい日を出す」の2種類あり、片方の希望が生成のときに弾かれていた。',
        fix: '2種類の希望を1つの形に整理してから、シフトを組むようにした。' },
      { title: '確定後に日付がずれて見える',
        what: 'シフトを確定したあと、画面上で日付がずれて表示されることがあった。',
        cause: '古いキャッシュが、そのまま表示されていた。',
        fix: '確定したシフトは、いつも最新を取りに行って表示するようにした。' },
      { title: 'ログインに約10秒かかる',
        what: '開くたびに、ログインに約10秒かかっていた。',
        cause: '毎回ログインし直す必要があった。',
        fix: '使っている端末を覚え、一度ログインした人は、次から自動で入れるようにした。' },
    ],
  },
  {
    id: 'A2', side: 'A', slug: 'mogiten', title: '模擬店会計',
    lead: '文化祭の模擬店のための会計アプリ。レジ、厨房、呼び出し表示をつなぐ。',
    made: '約5時間', madeNote: '形になるまで。修正を重ね、約3日で運用できる状態に',
    badges: ['実運用', '2店舗・約10人・3日間'],
    tech: ['React', 'Vite', 'Cloudflare Workers', 'WebSocket', 'QRコード'],
    links: [
      { label: '模擬店レジを開く', href: 'https://tech-mogiten-club.momotech.workers.dev', note: '誰でも使える形で公開中' },
    ],
    shots: [
      { src: '/shots/mogiten.webp', alt: '模擬店レジのトップ画面。札を渡す、会計する、番号で呼ぶ、の3段階の流れが図で示されている', w: 1200, h: 750 },
    ],
    sections: [
      { key: 'plan', role: '企画・PM', title: '課題と判断', body: [
        '文化祭の模擬店では、釣り銭のミスや、受けた注文が厨房に通っていないことがよく起きていた。',
        '会計と注文の受け渡しを、スマホとタブレットだけで回せるようにした。',
      ] },
      { key: 'ux', role: 'デザイン', title: '画面と体験', body: [
        '「札を渡す → 会計する → 番号で呼ぶ」の3段階に分け、1つの画面でやることを1つにした。',
        '注文を受けながらでも操作しやすいように、配置を整えた。レジ、厨房、呼び出し表示は、役割ごとに別の画面にしている。',
      ] },
      { key: 'tech', role: 'エンジニア', title: '技術', body: [
        'レジで受けた注文を、厨房の画面にリアルタイムで届ける（WebSocket）。',
        '売り切れ、割引、お釣りの計算、日報、レジ締めまで用意した。部員はQRコードやリンクから参加できる。',
      ] },
      { key: 'ops', role: '運用・社内SE', title: '運用と結果', body: [
        '約5時間で形にし、修正を重ねて約3日で運用できる状態にした。文化祭の3日間、2店舗・約10人が使った。',
        '過去の文化祭を知る人から「ミスが明らかに減った」と聞いた。会計の担当者が慌てる場面もなかった。数字での比較はしていない。',
        '誰でも使える形で公開している。使ったのは、まだ自分たちの店舗だけ。',
      ] },
    ],
  },
  {
    id: 'A3', side: 'A', slug: 'tech-hp', title: 'テック部公式HP',
    lead: '大学のテック部の公式サイト。チーム開発で、初期設定を除く実装を担当。',
    badges: ['チーム開発'],
    tech: ['Notion連携', 'ISR', 'メモリキャッシュ', '多言語化', 'ダークモード'],
    note: '4日間でデザイン、多言語化、ダークモード、問い合わせメールを実装。のちにNotion連携と高速化、黒画面バグの原因調査と修正。',
    links: [
      { label: 'GitHub', href: 'https://github.com/momoyama-tech/momoyama-tech-hp' },
      { label: '公開URL', href: 'PREPARING' },
    ],
  },
  {
    id: 'B1', side: 'B', slug: 'hand-chess', title: 'Hand Chess', date: '2026-09-27',
    lead: 'Webカメラの前で、指をつまんで駒を動かすチェス。',
    made: '当日', madeNote: 'LT会の当日に作って、そのまま発表',
    badges: ['LT発表', '2026年9月27日'],
    tech: ['MediaPipe', 'Stockfish', 'Three.js', 'Cloudflare Workers', 'WebSocket'],
    links: [
      { label: 'Hand Chess を開く', href: 'https://hand-chess.momotech.workers.dev', note: 'Webカメラを使います' },
      { label: 'GitHub', href: 'https://github.com/Kawamoto24e1058/hand-chess' },
    ],
    shots: [
      { src: '/shots/handchess.webp', alt: 'Hand Chess のトップ画面。3Dのチェス盤の上で、手が駒をつまんでいる', w: 1200, h: 750 },
    ],
    sections: [
      { key: 'plan', role: '企画・PM', title: '課題と判断', body: [
        'Webでチェスを指してみたかったことと、MediaPipe（手の動きを読み取る技術）を試したかったことがきっかけ。',
        '駒をつまんで持ち上げられない人でも、チェスを体験できるのではと考えた。',
      ] },
      { key: 'ux', role: 'デザイン', title: '画面と体験', body: [
        'いちばん難しかったのは、どうすれば直感的に駒を動かせるか。',
        '画面に自分の姿と手のカーソルを映し、今どこをつまんでいるかが分かるようにした。カメラが使えないときは、マウスやタッチでも操作できる。',
      ] },
      { key: 'tech', role: 'エンジニア', title: '技術', body: [
        'MediaPipe で親指と人差し指の位置を読み取り、「つまむ」「離す」を判定する。',
        '対戦相手のAIは Stockfish（チェスのエンジン）をブラウザの中で動かし、盤面は Three.js で3Dにした。Cloudflare Workers で配信している。',
      ] },
      { key: 'ops', role: '運用・社内SE', title: '発表と反応', body: [
        '2026年9月27日、近畿大学のLT会の当日に作り、そのまま発表した。',
        '触った人から「操作感が面白い」と言われた。',
      ] },
    ],
  },
  {
    id: 'B2', side: 'B', slug: 'rakugaki', title: 'rakugaki-battle', date: '2026-09-01',
    lead: '紙に描いた落書きを取り込んで戦わせるゲーム。',
    badges: ['更新中'], tech: [],
    note: '2026年9月から11月まで、更新を続けている。',
    links: [
      { label: '公開URL', href: 'https://rakugaki-battle-one.vercel.app' },
      { label: 'GitHub', href: 'https://github.com/Kawamoto24e1058/rakugaki-battle' },
    ],
  },
  {
    id: 'B3', side: 'B', slug: 'kaku-shogi', title: 'kaku-shogi', date: '2026-06-16',
    lead: 'TODO:一行説明',
    badges: ['更新中'], tech: [],
    note: '2026年6月から11月まで、更新を続けている。',
    links: [
      { label: '公開URL', href: 'https://kaku-shogi.vercel.app' },
      { label: 'GitHub', href: 'https://github.com/Kawamoto24e1058/kaku-shogi' },
    ],
  },
  {
    id: 'B4', side: 'B', title: '依頼案件', plain: true,
    lead: '依頼主の掲載許可を確認中のため、詳細は控えています。',
    badges: [], tech: [], links: [],
  },
];

/** できること。作品で実際にやったことだけを書く */
export const skills = [
  { area: '企画', role: 'PM', what: '現場の声から課題を決め、作るかどうか、どこまで作るかを判断する。', proof: [
    ['シフトアプリ', '紙で約5日かかっていたシフト作りを、希望の提出から共有まで1つのアプリにまとめた'],
    ['模擬店会計', '釣り銭のミスと注文の通し忘れを、スマホとタブレットだけで回せる形にした'],
  ] },
  { area: '設計', role: 'デザイン', what: '1つの画面でやることを絞り、情報を減らし、分けて見せる。', proof: [
    ['シフトアプリ', '開いてすぐ自分のシフトが分かる画面。機能を3つのタブに分けた'],
    ['模擬店会計', '「札を渡す → 会計する → 番号で呼ぶ」の3段階。役割ごとに別の画面'],
    ['Hand Chess', '自分の姿と手のカーソルを映し、どこをつまんでいるか分かるようにした'],
  ] },
  { area: '実装', role: 'エンジニア', what: 'コードは主に AI（Claude Code）に書かせ、提案が良いかを自分で判断して形にする。', proof: [
    ['使った技術', 'Svelte、React、Vite、Tailwind CSS、PWA、Web Push、WebSocket、Cloudflare Workers、Vercel、MediaPipe、Three.js、Stockfish'],
  ] },
  { area: '運用', role: '社内SE', what: '実際に使ってもらい、出てきた問題を直し続ける。', proof: [
    ['シフトアプリ', '約4か月の運用中に「希望が反映されない」「日付がずれて見える」「ログインに約10秒かかる」の3点を、原因を調べて直した'],
    ['模擬店会計', '文化祭の3日間、2店舗・約10人の本番で使った'],
  ] },
];

/** 作品の画面に重ねる設計メモ。x, y は画像の左上からの割合（%）。画面から読み取れる事実と、本人の回答だけを書く */
export interface Pin { x: number; y: number; text: string }
export interface Story {
  slug: string;
  no: string;
  /** きっかけの種類（声・困りごと・思いつき） */
  triggerLabel: string;
  trigger: string;
  context: string;
  role: string;
  /** トップのカードに出す「やったこと」「結果」（どちらも sections に書いた事実から） */
  did: string;
  result: string;
  /** 使った人・触った人から聞いた言葉（本人の回答にあるものだけ） */
  quote?: { text: string; who: string };
  /** 設計メモを重ねる画面（shots の番号） */
  pinShot: number;
  pins: Pin[];
}

export const stories: Story[] = [
  {
    slug: 'shift', no: '01', triggerLabel: 'アルバイト先で聞いた声',
    trigger: '「時間がかかって不便」',
    context: '店長が紙に手作業でシフトを組み、希望の締め切りから完成まで約5日かかっていた。',
    role: '企画・画面設計・判断・運用（コードは主に Claude Code）',
    did: '希望の提出、シフトの自動作成、全員への共有を、1つのアプリにまとめた。',
    result: '約1週間で形にし、約10人が約4か月、本番で使っている。運用しながら3つの問題を直した。',
    pinShot: 1,
    pins: [
      { x: 95, y: 9.5, text: '機能を「シフト表」「希望提出」「管理者」に分け、1つの画面でやることを絞る。' },
      { x: 95, y: 27, text: '日付の下に、状態（調整中・定休）を短い言葉で添える。' },
      { x: 95, y: 45, text: '開いてすぐ、自分のシフトが分かる位置に置く。' },
      { x: 95, y: 62, text: 'その日に一緒に働く人と担当も、同じ画面で分かる。' },
    ],
  },
  {
    slug: 'mogiten', no: '02', triggerLabel: '自分から提案した困りごと',
    trigger: '釣り銭のミスと、厨房に通っていない注文',
    context: '文化祭の模擬店では、毎年のようにこの2つが起きていた。',
    role: '企画・画面設計・判断・運用（コードは主に Claude Code）',
    did: '会計と注文の受け渡しを、スマホとタブレットだけで回せるようにした。',
    result: '文化祭の3日間、2店舗・約10人が本番で使った。',
    quote: { text: 'ミスが明らかに減った', who: '過去の文化祭を知る人' },
    pinShot: 0,
    pins: [
      { x: 6.5, y: 37, text: '何ができるかを、最初の一文で言い切る（スマホとタブレットで、会計を）。' },
      { x: 7.5, y: 64, text: '入口を「代表者」と「部員」の2つに分け、役割ごとに別の画面へ進ませる。' },
      { x: 54, y: 36, text: '「札を渡す → 会計する → 番号で呼ぶ」の3段階に分け、1つの画面でやることを1つにする。' },
    ],
  },
  {
    slug: 'hand-chess', no: '03', triggerLabel: '思いつき',
    trigger: '駒をつまめない人でも、チェスを',
    context: 'MediaPipe（手の動きを読み取る技術）を試したかったことと、Webでチェスを指したかったことがきっかけ。',
    role: '企画・操作の設計・判断・発表（コードは主に Claude Code）',
    did: '指でつまむ動きを読み取り、カメラの前で駒を動かせるようにした。',
    result: 'LT会の当日に作り、そのまま発表した。',
    quote: { text: '操作感が面白い', who: '触った人' },
    pinShot: 0,
    pins: [
      { x: 60, y: 27, text: '「つまむ」「離す」という、現実の駒と同じ動きで操作する。' },
      { x: 63, y: 52, text: '使っている技術を、画面の中で短く示す。' },
      { x: 62, y: 83, text: '操作の説明を「親指と人差し指をつまむだけ」の1文にする。カメラが使えないときは、マウスやタッチでも動かせる。' },
    ],
  },
];

/** このサイト自体の設計メモ（右上の「設計メモ」で表示） */
export const siteNotes = {
  hero: '【初頭効果・アンカリング】最初に目に入る所へ、実際に使われた事実（人数・期間・本数）を置く。最初の情報が、そのあとの読み方の基準になりやすいため。【選択肢を絞る】最初の画面で押せる大きなボタンは「代表作を見る」の1つだけにする。',
  work: '【顕著性】いちばん長く使われているシフトアプリを大きく、ほかの2つを小さくして、見る順番を作る。【チャンク化】3つとも「きっかけ → やったこと → 結果」の同じ欄で並べ、比べやすくする。【社会的証明】使った人から実際に聞いた言葉だけを、そのまま載せる。',
  can: '「できること」は自己評価で書かず、作品で実際にやったことだけを根拠として並べる。',
  how: 'AIに任せることと自分がやることを、左右に分けて見せる。',
  me: '作品の各段に観点のラベル（企画・デザイン・エンジニア・運用）を付け、企画から運用まで1人で回していることが分かるようにする。',
  more: '58本は一覧にせず、点で量と時期だけを見せる。詳しく見たい人だけが触れればよい。',
  contact: '【ピーク・エンドの法則】最後の印象が残りやすいので、最後は1つの行動（連絡）だけにする。',
  nav: '【目標勾配効果】上の帯に、どこまで読んだかを細い線で出す。終わりが見えると、最後まで読み進めやすくなるため。',
};

export const profile = {
  headline: '「困った」と「欲しい」を、動くものにする。',
  body: [
    '人の困りごとを解決したり、自分の欲しいものを形にしたりするのが楽しくて、作り続けています。作り始めるきっかけは、「不便だ」という声を聞いたときと、新しい技術を見て「これならできるのでは」と思いついたときです。',
    '文系だからこそ、使う人と話し、困りごとを言葉にできます。経済学部で学ぶ行動経済学や心理学の考え方を、画面づくりに使っています。たとえば、1つの画面に出す情報や選択肢を減らし、分けて見せることで、迷わず操作できるようにしています。',
    'いちばん嬉しかったのは、模擬店の会計アプリで「ミスが減った」と聞いたことです。使う人は限られていましたが、ある程度幅広い人が使えたことに、使いやすさの手応えを感じました。',
  ],
  said: ['行動力がある', '困ったときに頼れる'],
  likes: ['ゲーム', '映画', 'ビリヤード', 'ダーツ', 'サバゲー', 'バイク'],
  intro: 'TODO:自己紹介の一行（例：桃山学院大学 経済学部・28卒。作ることが好きです。）',
};

export const process = {
  steps: [
    { no: '01', title: '思いつく', body: '「不便だ」という声を聞いたとき、または新しい技術を見て「こんなこともできるのでは」と思ったとき。' },
    { no: '02', title: '詰める', body: 'AI（Claude）と壁打ちして中身を詰め、要件書にまとめる。' },
    { no: '03', title: '作る', body: 'コードを書く作業は、主に Claude Code に任せる。出てきた提案が良いかを、自分が判断する。' },
    { no: '04', title: '試す', body: '依頼主に実際に使ってもらう。部員やOBに触ってもらい、意見を直しに反映する。' },
  ],
  ai: [
    { who: 'AIに任せること', items: ['壁打ちの相手', 'コードを書く作業'] },
    { who: '自分がやること', items: ['企画と提案', 'AIの提案が良いかの判断', '作るかどうか、どこまで作るかの判断', '使う人に試してもらい、直すこと'] },
  ],
  tools: 'Claude と Claude Code が基本。調べものだけのときは Gemini なども使う。',
  rule: '作るかどうかは、作る価値を感じるかで決める。',
  meta: 'このサイトも、要件書を書いて、Claude Code と作りました。',
};
