/**
 * Third-person follow camera.
 * - Mouse-drag rotates the orbit (ctx.view.yaw/pitch); press L for pointer lock (Esc exits).
 * - Never goes below the terrain: the boom is pulled in when a hill blocks it and
 *   the final position is clamped above the ground.
 */
import type { Context } from '../core/context';
import { CAMERA, CAMERA_RIG } from '../core/config';
import { getHeightAt } from '../world/terrain';
import { getPlayerState } from './controller';

let ctx: Context;
let dragging = false;
let locked = false;
let distance: number = CAMERA.followDistance;

export function init(c: Context): void {
  ctx = c;
  ctx.view.pitch = CAMERA.defaultPitch;
  const el = ctx.renderer.domElement;

  const rotate = (dx: number, dy: number, sens: number) => {
    ctx.view.yaw -= dx * sens;
    const p = ctx.view.pitch + dy * sens;
    ctx.view.pitch = Math.max(CAMERA.minPitch, Math.min(CAMERA.maxPitch, p));
  };

  el.addEventListener('pointerdown', (e) => {
    dragging = true;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointerup', (e) => {
    dragging = false;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (locked) rotate(e.movementX, e.movementY, CAMERA_RIG.lockedSensitivity);
    else if (dragging) rotate(e.movementX, e.movementY, CAMERA.dragSensitivity);
  });

  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === el;
  });
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyL' || e.repeat) return;
    if (locked) document.exitPointerLock();
    else el.requestPointerLock();
  });
}

export function update(dt: number): void {
  const p = getPlayerState();
  const { yaw, pitch } = ctx.view;
  const tx = p.x;
  const ty = p.y + CAMERA.followHeight;
  const tz = p.z;

  const cp = Math.cos(pitch);
  const dirX = Math.sin(yaw) * cp;
  const dirY = Math.sin(pitch);
  const dirZ = Math.cos(yaw) * cp;

  const wanted = p.mode === 'bike' ? CAMERA_RIG.bikeDistance : CAMERA.followDistance;

  // Walk the boom outwards; stop at the first sample that is under the terrain.
  let allowed: number = wanted;
  const n = CAMERA_RIG.raySamples;
  for (let i = 1; i <= n; i++) {
    const d = (wanted * i) / n;
    const px = tx + dirX * d;
    const pz = tz + dirZ * d;
    if (ty + dirY * d < getHeightAt(px, pz) + CAMERA_RIG.terrainClearance) {
      allowed = (wanted * (i - 1)) / n;
      break;
    }
  }
  if (allowed < CAMERA_RIG.minDistance) allowed = CAMERA_RIG.minDistance;

  const rate = allowed < distance ? CAMERA_RIG.pullInRate : CAMERA_RIG.releaseRate;
  distance += (allowed - distance) * (1 - Math.exp(-rate * dt));

  const cx = tx + dirX * distance;
  const cz = tz + dirZ * distance;
  const floor = getHeightAt(cx, cz) + CAMERA_RIG.terrainClearance;
  const cy = Math.max(ty + dirY * distance, floor);

  ctx.camera.position.set(cx, cy, cz);
  ctx.camera.lookAt(tx, ty, tz);
}
