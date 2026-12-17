/**
 * Minimap (2D canvas, north-up): the static layer (playable bounds, districts,
 * roads from getRoadSegments) is drawn once; each frame only blits it and draws
 * the rotating player arrow.
 */
import type { Context } from '../core/context';
import { DISTRICTS, HUD, PLAY_LIMIT, ROADS } from '../core/config';
import { getPlayerState } from '../player/controller';
import { getRoadSegments } from '../world/roads';

const SIZE = HUD.minimapSize;
const EXTENT = PLAY_LIMIT + 8; // world half-extent shown (metres)
const SCALE = SIZE / (EXTENT * 2); // px per metre

const DISTRICT_COLORS: Record<string, string> = {
  arrival: '#f2c94c',
  profile: '#bb86fc',
  repos: '#56ccf2',
  gallery: '#f2994a',
  plaza: '#6fcf97',
};

let canvas: HTMLCanvasElement;
let g: CanvasRenderingContext2D;
let staticLayer: HTMLCanvasElement;
let dpr = 1;

const sx = (x: number) => (x + EXTENT) * SCALE;
const sz = (z: number) => (z + EXTENT) * SCALE;

function drawStatic(): void {
  staticLayer = document.createElement('canvas');
  staticLayer.width = SIZE * dpr;
  staticLayer.height = SIZE * dpr;
  const s = staticLayer.getContext('2d')!;
  s.scale(dpr, dpr);

  s.fillStyle = '#17331f';
  s.fillRect(0, 0, SIZE, SIZE);

  // Playable bounds.
  s.fillStyle = '#2d5a36';
  s.fillRect(sx(-PLAY_LIMIT), sz(-PLAY_LIMIT), PLAY_LIMIT * 2 * SCALE, PLAY_LIMIT * 2 * SCALE);

  // Districts.
  s.font = '600 9px system-ui,sans-serif';
  s.textAlign = 'center';
  for (const d of Object.values(DISTRICTS)) {
    const col = DISTRICT_COLORS[d.id] ?? '#fff';
    s.beginPath();
    s.arc(sx(d.x), sz(d.z), d.radius * SCALE, 0, Math.PI * 2);
    s.fillStyle = col + '44';
    s.fill();
    s.strokeStyle = col;
    s.lineWidth = 1;
    s.stroke();
  }

  // Roads.
  s.strokeStyle = '#d7dde8';
  s.lineCap = 'round';
  s.lineWidth = Math.max(1.5, ROADS.halfWidth * 2 * SCALE);
  s.beginPath();
  for (const seg of getRoadSegments()) {
    s.moveTo(sx(seg.ax), sz(seg.az));
    s.lineTo(sx(seg.bx), sz(seg.bz));
  }
  s.stroke();

  // District labels on top of the roads.
  s.fillStyle = '#ffffff';
  s.strokeStyle = 'rgba(0,0,0,.7)';
  s.lineWidth = 2;
  for (const d of Object.values(DISTRICTS)) {
    const label = d.name.split(' ')[0];
    s.strokeText(label, sx(d.x), sz(d.z) + 3);
    s.fillText(label, sx(d.x), sz(d.z) + 3);
  }
  s.font = '700 10px system-ui,sans-serif';
  s.fillStyle = '#fff';
  s.fillText('N', SIZE / 2, 11);
}

export function init(_ctx: Context): void {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas = document.createElement('canvas');
  canvas.width = SIZE * dpr;
  canvas.height = SIZE * dpr;
  canvas.style.cssText =
    `position:fixed;right:10px;bottom:10px;width:${SIZE}px;height:${SIZE}px;z-index:10;` +
    'border-radius:12px;border:2px solid rgba(255,255,255,.7);box-shadow:0 2px 10px rgba(0,0,0,.4);pointer-events:none';
  document.body.appendChild(canvas);
  g = canvas.getContext('2d')!;
  drawStatic();
}

export function update(_dt: number): void {
  const p = getPlayerState();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(staticLayer, 0, 0);
  g.scale(dpr, dpr);

  // Arrow: points along the heading (sin h, cos h) with screen z pointing down.
  g.save();
  g.translate(sx(p.x), sz(p.z));
  g.rotate(-p.heading);
  g.beginPath();
  g.moveTo(0, 7);
  g.lineTo(-4.5, -4.5);
  g.lineTo(0, -2);
  g.lineTo(4.5, -4.5);
  g.closePath();
  g.fillStyle = '#ff7a1a';
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = '#fff';
  g.stroke();
  g.restore();
}
