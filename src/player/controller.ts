/**
 * Player placeholder (capsule) moved with WASD relative to the camera yaw.
 * Hold Shift to run. Writes ctx.player; does not touch the camera.
 */
import * as THREE from 'three';
import type { Context } from '../core/context';
import { PLAYER, SPAWN, WORLD } from '../core/config';

let ctx: Context;
let mesh: THREE.Mesh;
const keys = new Set<string>();
const move = new THREE.Vector3();

export function init(c: Context): void {
  ctx = c;
  const bodyLength = PLAYER.height - 2 * PLAYER.radius;
  mesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(PLAYER.radius, bodyLength, 4, 12),
    new THREE.MeshStandardMaterial({ color: 0xf2a33a }),
  );
  mesh.name = 'player';
  ctx.scene.add(mesh);

  ctx.player.position.set(SPAWN.x, 0, SPAWN.z);
  ctx.view.yaw = SPAWN.yaw;

  window.addEventListener('keydown', (e) => keys.add(e.code));
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
}

export function update(dt: number): void {
  const fwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  const right = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);

  if (fwd !== 0 || right !== 0) {
    // Camera sits at +yaw behind the player, so "forward" is -yaw direction.
    const yaw = ctx.view.yaw;
    move.set(
      right * Math.cos(yaw) - fwd * Math.sin(yaw),
      0,
      -right * Math.sin(yaw) - fwd * Math.cos(yaw),
    ).normalize();
    const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? PLAYER.runSpeed : PLAYER.walkSpeed;
    ctx.player.position.addScaledVector(move, speed * dt);
    ctx.player.heading = Math.atan2(move.x, move.z);

    const half = WORLD.size / 2 - PLAYER.radius;
    ctx.player.position.x = THREE.MathUtils.clamp(ctx.player.position.x, -half, half);
    ctx.player.position.z = THREE.MathUtils.clamp(ctx.player.position.z, -half, half);
  }

  mesh.position.set(ctx.player.position.x, PLAYER.height / 2, ctx.player.position.z);
  mesh.rotation.y = ctx.player.heading;
}
