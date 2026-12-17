/** Debug overlay: FPS + player coordinates. Toggle with the backtick (`) key. */
import type { Context } from '../core/context';
import { getPlayerState } from '../player/controller';

let ctx: Context;
let el: HTMLDivElement;
let frames = 0;
let acc = 0;
let fps = 0;

export function init(c: Context): void {
  ctx = c;
  el = document.createElement('div');
  el.style.cssText =
    'position:fixed;top:8px;left:8px;padding:6px 10px;background:rgba(0,0,0,.6);color:#9f9;' +
    'font:12px/1.4 monospace;border-radius:4px;pointer-events:none;white-space:pre;display:none;z-index:10';
  document.body.appendChild(el);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Backquote') el.style.display = el.style.display === 'none' ? 'block' : 'none';
  });
}

export function update(dt: number): void {
  frames++;
  acc += dt;
  if (acc < 0.25) return;
  fps = Math.round(frames / acc);
  frames = 0;
  acc = 0;
  if (el.style.display === 'none') return;
  const p = ctx.player.position;
  el.textContent = `FPS ${fps}  ${getPlayerState().mode}\nX ${p.x.toFixed(1)}  Y ${p.y.toFixed(1)}  Z ${p.z.toFixed(1)}`;
}
