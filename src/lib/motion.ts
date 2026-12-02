/** 演出のオン・オフ。OS の「視覚効果を減らす」設定を初期値にし、ボタンでの指定を優先する */
type Listener = (off: boolean) => void;

const mq = matchMedia('(prefers-reduced-motion: reduce)');
let user: string | null = null;
try { user = localStorage.getItem('motion'); } catch { /* 保存できない環境 */ }
const listeners = new Set<Listener>();

export const isMotionOff = () => user === 'off' || (user !== 'on' && mq.matches);

function apply() {
  const off = isMotionOff();
  document.documentElement.classList.toggle('motion-off', off);
  listeners.forEach((l) => l(off));
}

export function setMotionOff(off: boolean) {
  user = off ? 'off' : 'on';
  try { localStorage.setItem('motion', user); } catch { /* noop */ }
  apply();
}

export function onMotion(l: Listener) { listeners.add(l); }

mq.addEventListener('change', () => apply());
