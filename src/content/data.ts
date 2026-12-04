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
}

export const site = {
  name: '川本 晴春',
  title: '川本 晴春 ― 作るのが速い人の、ミックステープ',
  catch: '思いついたら、まず動くものにする。',
  stat: '約11か月で58本',
  statNote: '2025年12月から2026年11月までに作った、動く可能性のあるもの58本（公開51本、非公開7本）。',
  affiliation: '桃山学院大学 経済学部（2028年卒業予定）',
  github: 'https://github.com/Kawamoto24e1058',
  email: 'TODO:本人が指定したメールアドレス',
};

export const tracks: Track[] = [
  {
    id: 'A1', side: 'A', slug: 'shift', title: 'シフトアプリ',
    lead: 'アルバイト先の焼肉店で、シフトを自動で作って全員に共有するアプリ。',
    made: '約1週間', madeNote: '形になるまで。本番の運用は約1か月後から',
    badges: ['実運用', '約10人・約4か月'],
    tech: ['Svelte', 'Tailwind CSS', 'PWA', 'Web Push', 'LINE通知', 'Vercel', 'AIでのシフト自動生成'],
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
        '集まった希望から、シフトを自動で生成する。確定したシフトは、プッシュ通知とLINEグループへの通知で全員に共有する。',
        '提出の締め切りと締め切り後のロック、ホールやキッチンなどの担当、人手が足りない日の警告、定休日や臨時休業の設定も持たせた。',
      ] },
      { key: 'ops', role: '運用・社内SE', title: '運用と結果', body: [
        '約1週間で形にし、約1か月後から本番で運用。約10人が、約4か月使っている。',
        '運用しながら、「生成したシフトが崩れる」「共有がうまくいかない」「ログインに時間がかかる」の3点を直した。',
        '店名と実際のデータは伏せ、架空のお店のデモ版で紹介している。',
      ] },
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

/** ライナーノーツ（4つの段）まで書いた曲 */
export const deepTracks = tracks.filter((t) => t.sections);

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
