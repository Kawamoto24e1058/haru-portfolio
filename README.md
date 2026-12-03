# haru-portfolio

「作るのが速い人の、ミックステープ」。川本 晴春の就活用ポートフォリオ（v1）です。

## 開発

```bash
npm install
npm run dev      # 開発サーバー
npm run build    # 型チェック + dist/ へ出力（_headers も生成）
```

- 画面は5つのタブ：`/`（テープ＝カセット）、`/works/`（作品＝配信アプリ。`/works/shift/` などの詳細と `/works/all/` を含む）、`/artist/`（アーティスト＝配信アプリ）、`/making/`（作り方＝録音デッキ）、`/letter/`（手紙＝カセットのケース）
- 中身: `src/content/data.ts`（`TODO:` で始まる値は画面に［要入力］の目印付きで出る）
- ページの HTML: `src/content/pages.ts`。ビルド時に `index.html`（共通の枠）へ差し込んで書き出す（`vite.config.ts`）
- 点のデータ: `src/data/dots.json`（58件。`hidden_names` は名前とリンクを伏せる）
- 作品の画面: `public/shots/`（各作品の公開URL・デモ版から撮影）

## フォント

Zen Kaku Gothic New（SIL OFL 1.1）を、使う文字だけに絞って `public/fonts/` に置いています。
文言を変えたら作り直してください（`fonts-src/` に元の TTF を置き、`pip install fonttools brotli` のうえ `npm run font`）。

## 公開（Cloudflare Pages）

- ビルドコマンド: `npm run build` ／ 出力先: `dist`
- `dist/_headers` に CSP（外部への通信を禁止。埋め込み先の2サイトのみ iframe を許可）を出力します。
