/**
 * HUD (DOM overlay): district-name toast, day/night clock with sun/moon icon,
 * and a controls hint that fades after HUD.hintSeconds.
 */
import type { Context } from '../core/context';
import { DISTRICTS, HUD, SKY, type District } from '../core/config';
import { getPlayerState } from '../player/controller';
import { getTimeOfDay } from '../world/sky';

const FONT = 'system-ui,-apple-system,Segoe UI,sans-serif';

let toastEl: HTMLDivElement;
let clockEl: HTMLDivElement;
let iconEl: HTMLSpanElement;
let timeEl: HTMLSpanElement;
let hintEl: HTMLDivElement;

const districtList: District[] = Object.values(DISTRICTS);
let currentDistrict: District | null = null;
let toastT = 0;
let hintT = 0;
let hintGone = false;
let lastMinute = -1;
let lastDay: boolean | null = null;

function makeDiv(css: string): HTMLDivElement {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;pointer-events:none;z-index:10;font-family:${FONT};${css}`;
  document.body.appendChild(el);
  return el;
}

export function init(_ctx: Context): void {
  toastEl = makeDiv(
    'top:12%;left:50%;transform:translateX(-50%);padding:10px 26px;border-radius:999px;' +
      'background:rgba(10,16,28,.72);color:#fff;font-size:22px;letter-spacing:.04em;opacity:0;white-space:nowrap',
  );

  clockEl = makeDiv(
    'top:10px;right:10px;padding:5px 12px;border-radius:999px;background:rgba(10,16,28,.6);' +
      'color:#fff;font-size:15px;display:flex;gap:8px;align-items:center;font-variant-numeric:tabular-nums',
  );
  iconEl = document.createElement('span');
  iconEl.style.cssText = 'font-size:17px;line-height:1';
  timeEl = document.createElement('span');
  clockEl.append(iconEl, timeEl);

  hintEl = makeDiv(
    'bottom:14px;left:50%;transform:translateX(-50%);padding:7px 16px;border-radius:8px;' +
      'background:rgba(10,16,28,.6);color:#e6edf7;font-size:13px;white-space:nowrap',
  );
  hintEl.textContent =
    'WASD move  ·  Shift run  ·  B bike  ·  Drag to look  ·  L pointer lock  ·  ` debug';
}

/** The district containing (x, z); where several overlap, the one the point is deepest inside. */
function districtAt(x: number, z: number): District | null {
  let best: District | null = null;
  let bestRatio = 1;
  for (let i = 0; i < districtList.length; i++) {
    const d = districtList[i];
    const dx = x - d.x;
    const dz = z - d.z;
    const ratio = Math.sqrt(dx * dx + dz * dz) / d.radius;
    if (ratio < bestRatio) {
      bestRatio = ratio;
      best = d;
    }
  }
  return best;
}

export function update(dt: number): void {
  const p = getPlayerState();

  // District toast.
  const d = districtAt(p.x, p.z);
  if (d !== currentDistrict) {
    currentDistrict = d;
    if (d) {
      toastEl.textContent = d.name;
      toastT = HUD.toastSeconds;
    }
  }
  if (toastT > 0) {
    toastT -= dt;
    const fadeIn = Math.min(1, (HUD.toastSeconds - toastT) / 0.35);
    const fadeOut = Math.min(1, Math.max(0, toastT) / 0.8);
    toastEl.style.opacity = String(Math.min(fadeIn, fadeOut));
  }

  // Clock (0 = midnight, 0.5 = noon).
  const t = getTimeOfDay();
  const minuteOfDay = Math.floor(t * 1440) % 1440;
  if (minuteOfDay !== lastMinute) {
    lastMinute = minuteOfDay;
    const h = Math.floor(minuteOfDay / 60);
    const m = minuteOfDay % 60;
    timeEl.textContent = `${h < 10 ? '0' : ''}${h}:${m < 10 ? '0' : ''}${m}`;
  }
  const day = t >= SKY.dawnTime && t < SKY.duskTime;
  if (day !== lastDay) {
    lastDay = day;
    iconEl.textContent = day ? '\u2600' : '\u263E';
    iconEl.style.color = day ? '#ffd24a' : '#cdd8ff';
  }

  // Controls hint.
  if (!hintGone) {
    hintT += dt;
    if (hintT > HUD.hintSeconds) {
      const o = 1 - (hintT - HUD.hintSeconds) / HUD.hintFadeSeconds;
      if (o <= 0) {
        hintGone = true;
        hintEl.style.display = 'none';
      } else {
        hintEl.style.opacity = String(o);
      }
    }
  }
}
