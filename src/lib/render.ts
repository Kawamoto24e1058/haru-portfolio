/**
 * HTML 文字列を作る関数群。ビルド時（vite.config.ts）に実行して index.html に埋め込む。
 * そのため、ブラウザ側で作品データを読み込む JavaScript は不要。
 */
import works from '../data/works.json';
import { buildDots, dotLabel } from './dots';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** "TODO:" で始まる値は、画面上でダミーと分かる目印を付ける */
export function text(s: string): string {
  if (s.startsWith('TODO:')) return `<mark class="todo">［要入力］${esc(s.slice(5))}</mark>`;
  return esc(s);
}

interface Link { label: string; href: string }
interface Work {
  id: string; title: string; lead: string; status: string; badges: string[];
  problem: string; craft: string; result: string[]; tech: string[]; links: Link[];
  note?: string; embed?: string; preview: { kind: string; alt: string };
}

const NEW_TAB = '<span class="vh">（新しいタブで開きます）</span>';

function link(l: Link): string {
  if (l.href === 'PREPARING')
    return `<li><span class="link-preparing"><span class="lamp" aria-hidden="true"></span>${esc(l.label)}：準備中（修正中のため、公開までお待ちください）</span></li>`;
  if (l.href.startsWith('TODO:')) return `<li><span class="link-todo">${esc(l.label)}：${text(l.href)}</span></li>`;
  return `<li><a href="${esc(l.href)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}<span class="arrow" aria-hidden="true">↗</span>${NEW_TAB}</a></li>`;
}

function card(w: Work, index: number): string {
  const idl = w.id.toLowerCase();
  const preview = w.embed
    ? `<div class="pv" data-embed="${esc(w.embed)}" data-title="${esc(w.title)}">
         <div class="pv-screen"><p class="pv-msg"><mark class="todo">［要入力］プレビュー画像</mark></p></div>
         <button type="button" class="btn btn-ghost pv-load">実物をここで動かす<span class="vh">（${esc(w.title)}。外部のサイトを読み込みます）</span></button>
       </div>`
    : `<div class="pv"><div class="pv-screen" role="img" aria-label="${esc(w.preview.alt)}"><p class="pv-msg" aria-hidden="true"><mark class="todo">［要入力］プレビュー画像</mark></p></div></div>`;
  return `
<article class="track" id="track-${idl}" aria-labelledby="${idl}-title" data-status="${esc(w.status)}" data-i="${index}">
  <div class="track-bar" aria-hidden="true"></div>
  <header class="track-hd">
    <span class="track-no" aria-hidden="true">${esc(w.id)}</span>
    <div class="track-ttl">
      <h3 id="${idl}-title"><span class="vh">${esc(w.id)} </span>${esc(w.title)}</h3>
      <p class="track-lead">${text(w.lead)}</p>
    </div>
    <ul class="badges" aria-label="区分">${w.badges.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
  </header>
  <div class="track-body">
    <dl class="notes">
      <div><dt>課題</dt><dd>${text(w.problem)}</dd></div>
      <div><dt>工夫</dt><dd>${text(w.craft)}</dd></div>
      <div><dt>結果</dt><dd><ul>${w.result.map((r) => `<li>${text(r)}</li>`).join('')}</ul></dd></div>
      <div><dt>技術</dt><dd><ul class="tags">${w.tech.map((t) => `<li>${text(t)}</li>`).join('')}</ul></dd></div>
    </dl>
    <div class="track-side">
      ${preview}
      ${w.links.length ? `<ul class="links" aria-label="${esc(w.title)}のリンク">${w.links.map(link).join('')}</ul>` : ''}
      ${w.note ? `<p class="track-note">${esc(w.note)}</p>` : ''}
    </div>
  </div>
</article>`;
}

export function renderSide(side: 'a' | 'b'): string {
  const list = (works[side] as Work[]).map(card).join('');
  if (side === 'a') return list;
  const n = works.bNote;
  return (
    list +
    `
<article class="track track-plain" aria-labelledby="b4-title">
  <header class="track-hd">
    <span class="track-no" aria-hidden="true">${esc(n.id)}</span>
    <div class="track-ttl">
      <h3 id="b4-title"><span class="vh">${esc(n.id)} </span>${esc(n.text)}</h3>
      <p class="track-lead">${esc(n.sub)}</p>
    </div>
  </header>
</article>`
  );
}

/** 58本の一覧（演出オフ・キーボード・読み上げでも同じ情報にたどり着けるように） */
export function renderDotList(): string {
  return buildDots()
    .map((d) => {
      const label = dotLabel(d);
      const name = d.url
        ? `<a href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">${esc(label)}${NEW_TAB}</a>`
        : `<span class="muted">${esc(label)}</span>`;
      return `<li><time datetime="${d.date}">${esc(d.date.replaceAll('-', '.'))}${d.approx ? '頃' : ''}</time>${name}</li>`;
    })
    .join('');
}
