import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fill, pages } from './src/content/pages';

/**
 * 1つのシェル（index.html）から、各ページを書き出す。
 * 開発時は URL に合わせて中身を差し込み、ビルド時は各パスの index.html を出力する。
 */
function sitePages(): Plugin {
  let hashes: string[] = [];
  const all = () => pages();
  const pick = (url: string) => {
    const path = url.split(/[?#]/)[0].replace(/index\.html$/, '');
    const norm = path.endsWith('/') ? path : path + '/';
    return all().find((p) => p.path === norm) ?? all()[0];
  };
  return {
    name: 'site-pages',
    enforce: 'post',
    transformIndexHtml(html, ctx) {
      if (ctx.server) return fill(html, pick(ctx.originalUrl ?? ctx.path));
      return html; // ビルド時は generateBundle でまとめて書き出す
    },
    generateBundle(_, bundle) {
      const shell = bundle['index.html'];
      if (!shell || shell.type !== 'asset') return;
      const src = String(shell.source);
      hashes = [...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
        (m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`,
      );
      for (const p of all()) {
        const html = fill(src, p);
        if (p.path === '/') shell.source = html;
        else this.emitFile({ type: 'asset', fileName: `${p.path.slice(1)}index.html`, source: html });
      }
      // Cloudflare Pages 用のヘッダー（_headers）。外部への通信を CSP で止める（スクリーンに映す作品のサイトだけ例外）
      const csp = [
        "default-src 'self'",
        `script-src 'self' ${hashes.join(' ')}`,
        "style-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "frame-src 'none'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'none'",
        "frame-ancestors 'none'",
      ].join('; ');
      // Vercel 用：同じヘッダーを vercel.json に書き出す（Vercel はビルド前にこのファイルを読むため、変わったらコミットする）
      const common = [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
      ];
      const immutable = [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }];
      const vercel = {
        $schema: 'https://openapi.vercel.sh/vercel.json',
        framework: 'vite',
        buildCommand: 'npm run build',
        outputDirectory: 'dist',
        trailingSlash: true,
        headers: [
          { source: '/(.*)', headers: common },
          { source: '/assets/(.*)', headers: immutable },
          { source: '/fonts/(.*)', headers: immutable },
        ],
      };
      const vjson = `${JSON.stringify(vercel, null, 2)}\n`;
      const vpath = resolve(__dirname, 'vercel.json');
      if (!existsSync(vpath) || readFileSync(vpath, 'utf8') !== vjson) {
        writeFileSync(vpath, vjson);
        this.warn('vercel.json を更新しました。コミットしてからデプロイしてください');
      }
      this.emitFile({
        type: 'asset',
        fileName: '_headers',
        source: `/*\n  Content-Security-Policy: ${csp}\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()\n\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n`,
      });
    },
  };
}

/**
 * 非公開扱いの名前（hidden_names）を、ブラウザに送る JS に入れない。
 * 名前を null に置き換え、一覧そのものも空にする（ビルド時に HTML を作る側は元のデータを使う）。
 */
function hideNames(): Plugin {
  return {
    name: 'hide-names',
    enforce: 'pre',
    transform(code, id) {
      if (!id.replace(/\?.*$/, '').endsWith('/src/data/dots.json')) return null;
      const d = JSON.parse(code) as { public: [string, string][]; hidden_names: string[]; private: unknown[] };
      const hidden = new Set(d.hidden_names);
      return { code: JSON.stringify({ ...d, public: d.public.map(([n, date]) => [hidden.has(n) ? null : n, date]), hidden_names: [] }), map: null };
    },
  };
}

export default defineConfig({
  plugins: [hideNames(), sitePages()],
  build: { target: 'es2020', cssCodeSplit: false, modulePreload: { polyfill: false } },
});
