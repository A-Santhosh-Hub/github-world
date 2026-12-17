/**
 * Third-person follow camera. Mouse-drag rotates the orbit (ctx.view.yaw/pitch);
 * the camera sits behind/above ctx.player and looks at it.
 */
import * as THREE from 'three';
import type { Context } from '../core/context';
import { CAMERA } from '../core/config';

let ctx: Context;
let dragging = false;
const target = new THREE.Vector3();

export function init(c: Context): void {
  ctx = c;
  ctx.view.pitch = CAMERA.defaultPitch;
  const el = ctx.renderer.domElement;
  el.addEventListener('pointerdown', (e) => {
    dragging = true;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointerup', (e) => {
    dragging = false;
    el.releasePointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    ctx.view.yaw -= e.movementX * CAMERA.dragSensitivity;
    ctx.view.pitch = THREE.MathUtils.clamp(
      ctx.view.pitch + e.movementY * CAMERA.dragSensitivity,
      CAMERA.minPitch,
      CAMERA.maxPitch,
    );
  });
}

export function update(_dt: number): void {
  const { yaw, pitch } = ctx.view;
  target.copy(ctx.player.position).y += CAMERA.followHeight;
  const horizontal = Math.cos(pitch) * CAMERA.followDistance;
  ctx.camera.position.set(
    target.x + Math.sin(yaw) * horizontal,
    target.y + Math.sin(pitch) * CAMERA.followDistance,
    target.z + Math.cos(yaw) * horizontal,
  );
  ctx.camera.lookAt(target);
}
