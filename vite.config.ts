import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { renderDotList, renderSide } from './src/lib/render';

/** 作品カードと58本の一覧を、ビルド時に HTML へ埋め込む */
function prerender(): Plugin {
  let inlineHashes: string[] = [];
  return {
    name: 'prerender-content',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const out = html
          .replace('<!--@side-a-->', renderSide('a'))
          .replace('<!--@side-b-->', renderSide('b'))
          .replace('<!--@dotlist-->', renderDotList());
        inlineHashes = [...out.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
          (m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`,
        );
        return out;
      },
    },
    generateBundle() {
      // Cloudflare Pages 用のヘッダー。外部への通信を CSP で止める（iframe の埋め込み先だけ許可）
      const csp = [
        "default-src 'self'",
        `script-src 'self' ${inlineHashes.join(' ')}`,
        "style-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        'frame-src https://rakugaki-battle-one.vercel.app https://kaku-shogi.vercel.app',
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
  plugins: [prerender()],
  build: { target: 'es2020', cssCodeSplit: false, modulePreload: { polyfill: false } },
});
