/**
 * 紹介サイト（/cinema/intro/）の動き。
 *   シフトアプリ：カレンダーのマスを押すと説明、画面の切り替え、設計メモの番号
 *   模擬店会計  ：「札を渡す → 会計する → 番号で呼ぶ」で台が動く、設計メモの番号
 * 中身はすべて最初から HTML にあり、動きは見せ方だけ（JS が無くても読める）。
 */
import { isMotionOff } from './motion';

export function initIntro() {
  const root = document.querySelector<HTMLElement>('.ix');
  if (!root) return;
  root.classList.add('is-js');

  // ---------- 設計メモの番号：画面の上に置き、押すと対応するメモを光らせる ----------
  root.querySelectorAll<HTMLElement>('.xs-pin, .xm-pin').forEach((p) => {
    p.style.setProperty('left', `${p.dataset.x}%`);
    p.style.setProperty('top', `${p.dataset.y}%`);
  });
  root.addEventListener('click', (e) => {
    const pin = (e.target as HTMLElement).closest<HTMLElement>('.xs-pin, .xm-pin');
    if (!pin) return;
    const n = pin.dataset.n;
    const scope = pin.closest('section')!;
    scope.querySelectorAll<HTMLElement>('.xs-pin, .xm-pin').forEach((x) => x.classList.toggle('is-on', x === pin));
    scope.querySelectorAll<HTMLElement>('[data-n]:is(li)').forEach((li) => li.classList.toggle('is-on', li.dataset.n === n));
  });

  // ---------- 前と後の見比べ：つまみの値を --p に ----------
  root.querySelectorAll<HTMLInputElement>('.ba-r').forEach((r) => {
    const box = r.closest<HTMLElement>('.ba-box')!;
    const set = () => box.style.setProperty('--p', r.value);
    r.addEventListener('input', set);
    set();
  });

  // ---------- シフトアプリ：カレンダー ----------
  const out = document.getElementById('cal-out');
  root.querySelectorAll<HTMLButtonElement>('.cal-c').forEach((c) => c.addEventListener('click', () => {
    root.querySelectorAll('.cal-c').forEach((x) => x.setAttribute('aria-pressed', String(x === c)));
    if (out) {
      out.replaceChildren(Object.assign(document.createElement('b'), { textContent: c.lastChild?.textContent ?? '' }), document.createTextNode(c.dataset.text ?? ''));
      out.classList.remove('is-new'); void out.offsetWidth; out.classList.add('is-new');
    }
  }));
  // 画面の切り替え（タブ）
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const select = (t: HTMLButtonElement) => tabs.forEach((x) => {
    const on = x === t;
    x.setAttribute('aria-selected', String(on));
    x.tabIndex = on ? 0 : -1;
    document.getElementById(x.getAttribute('aria-controls')!)!.hidden = !on;
  });
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(t));
    t.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      const n = tabs[(i + d + tabs.length) % tabs.length];
      select(n); n.focus();
    });
  });

  // ---------- 模擬店会計：押した段階の台が動く（ほかの台はそのまま） ----------
  root.querySelectorAll<HTMLButtonElement>('.xm-step').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.step!;
    b.classList.add('is-done');
    const st = root.querySelector<HTMLElement>(`.xm-st:nth-child(${k})`)!;
    st.classList.remove('is-go'); void st.offsetWidth; st.classList.add('is-go');
    if (!isMotionOff()) st.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }));
}
