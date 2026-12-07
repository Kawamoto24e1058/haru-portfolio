/**
 * 映画館の試作：スクリーンで「実物のサイト」を動かす設定。
 * frame: true の作品だけ、押したときに iframe で読み込む（CSP の frame-src もここから作る）。
 * frame: false は、相手のサイトが「他のサイトの中に表示しない」設定（X-Frame-Options: DENY など）のもの。
 * 映せるようにするには、そのサイト側でこのポートフォリオのドメインを許可する必要がある。
 */
export interface Live {
  url: string;
  frame: boolean;
  /** スクリーンに映せないときの理由（見る人向け） */
  why?: string;
  /** 操作の注意（見る人向け） */
  note?: string;
}

export const live: Record<string, Live> = {
  shift: {
    url: 'https://shift-app-demo-pi.vercel.app',
    frame: false,
    why: 'デモ版のサイトが、安全のため他のサイトの中に表示しない設定になっているため、ここでは動かせません。',
  },
  mogiten: {
    url: 'https://tech-mogiten-club.momotech.workers.dev',
    frame: false,
    why: '実際に使える本番のサイトで、安全のため他のサイトの中に表示しない設定になっているため、ここでは動かせません。',
  },
  'hand-chess': {
    url: 'https://hand-chess.momotech.workers.dev',
    frame: true,
    note: 'ここではカメラは使いません。マウスかタッチで駒を動かせます。',
  },
};

/** CSP の frame-src に入れる配信元 */
export const LIVE_FRAMES = Object.values(live).filter((l) => l.frame).map((l) => new URL(l.url).origin);
