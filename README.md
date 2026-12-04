# haru-portfolio

川本 晴春の就活用ポートフォリオです。伝えたいことは「人の『困った』を、使われる仕組みに。」（文系 × 技術）。

- 最初の画面：アルバイト先で聞いた声が、シフトアプリの画面に変わる（約2.8秒。操作すると即完成形、演出オフでは最初から完成形）
- 3つの作品：同じ順番（きっかけ → 判断 → 仕組み → 結果）のケーススタディ。作品の画面に番号付きの設計メモを重ねる
- 右上の「設計メモ」：このサイト自体の設計意図を、各ブロックに赤いメモで表示する

## 開発

```bash
npm install
npm run dev      # 開発サーバー
npm run build    # 型チェック + dist/ へ出力（_headers も生成）
```

- ページ：`/`（トップ）、`/work/shift/`、`/work/mogiten/`、`/work/hand-chess/`
- 中身: `src/content/data.ts`（作品のきっかけと設計メモは `stories`、サイトの設計メモは `siteNotes`。`TODO:` で始まる値は画面に［要入力］の目印付きで出る）
- ページの HTML: `src/content/pages.ts`。ビルド時に `index.html`（共通の枠）へ差し込んで書き出す（`vite.config.ts`）
- 点のデータ: `src/data/dots.json`（58件。`hidden_names` は名前とリンクを伏せる）
- 作品の画面: `public/shots/`（各作品の公開URL・デモ版から撮影）

## フォント

Zen Kaku Gothic New（SIL OFL 1.1）を、使う文字だけに絞って `public/fonts/` に置いています。
文言を変えたら作り直してください（`fonts-src/` に元の TTF を置き、`pip install fonttools brotli` のうえ `npm run font`）。

## 公開（Cloudflare Pages）

- ビルドコマンド: `npm run build` ／ 出力先: `dist`
- `dist/_headers` に CSP（外部への通信を禁止。iframe も不可）を出力します。
