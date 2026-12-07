/**
 * 映画館の試作：スクリーンで動かすサイトの設定。
 *   kind: 'intro' ＝ このポートフォリオの中に作った紹介サイト（intro.ts）。実物を埋め込めない作品に使う
 *   kind: 'real'  ＝ 作品の実物のサイト。相手のサイトが埋め込みを許しているときだけ
 * どちらも「スクリーンで動かす」を押したときだけ読み込む。CSP の frame-src もここから作る。
 */
export interface Live {
  kind: 'intro' | 'real';
  /** スクリーンに映すページ */
  url: string;
  /** 実物（新しいタブで開く先） */
  real: string;
  /** 押す前に出す説明（見る人向け） */
  note: string;
}

export const live: Record<string, Live> = {
  shift: {
    kind: 'intro', url: '/cinema/intro/shift/', real: 'https://shift-app-demo-pi.vercel.app',
    note: 'このポートフォリオの中に作った紹介サイトを映します。実物のデモ版は、新しいタブで開けます。',
  },
  mogiten: {
    kind: 'intro', url: '/cinema/intro/mogiten/', real: 'https://tech-mogiten-club.momotech.workers.dev',
    note: 'このポートフォリオの中に作った紹介サイトを映します。実物は、新しいタブで開けます。',
  },
  'hand-chess': {
    kind: 'real', url: 'https://hand-chess.momotech.workers.dev', real: 'https://hand-chess.momotech.workers.dev',
    note: '作品の実物のサイト（hand-chess.momotech.workers.dev）を読み込みます。ここではカメラは使いません。マウスかタッチで駒を動かせます。',
  },
};

/** CSP の frame-src に入れる配信元（紹介サイトは同じサイトなので 'self'） */
export const LIVE_FRAMES = ["'self'", ...new Set(Object.values(live).filter((l) => l.kind === 'real').map((l) => new URL(l.url).origin))];
