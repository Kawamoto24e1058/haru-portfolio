import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { fill, pages } from './src/content/pages';

/**
 * 1つのシェル（index.html）から、6つのページを書き出す。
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
      // Cloudflare Pages 用のヘッダー。外部への通信を CSP で止める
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
      this.emitFile({
        type: 'asset',
        fileName: '_headers',
        source: `/*\n  Content-Security-Policy: ${csp}\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()\n\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n`,
      });
    },
  };
}

export default defineConfig({
  plugins: [sitePages()],
  build: { target: 'es2020', cssCodeSplit: false, modulePreload: { polyfill: false } },
});
