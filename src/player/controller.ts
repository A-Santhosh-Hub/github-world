/**
 * Player controller: on-foot walk/run and a toggleable bike (B).
 *
 * - Follows the terrain (getHeightAt) with smoothing, blocks too-steep slopes.
 * - Resolves collisions against the registry in ./colliders (incl. world bounds).
 * - Writes ctx.player (position, heading) and exposes getPlayerState().
 * Camera rotation is owned by ./camera (ctx.view.yaw); walking is camera-relative.
 */
import * as THREE from 'three';
import type { Context } from '../core/context';
import { BIKE, MOVEMENT, PLAYER, SPAWN } from '../core/config';
import { getHeightAt } from '../world/terrain';
import { getDistanceToRoad } from '../world/roads';
import { createAvatar, type Avatar } from './avatar';
import { createBike, type Bike } from './bike';
import { resolveCollisions } from './colliders';

export { registerCollider, unregisterCollider } from './colliders';
export type { Collider, CircleCollider, BoxCollider } from './colliders';

export type PlayerMode = 'walk' | 'run' | 'bike';

export interface PlayerSnapshot {
  x: number;
  y: number;
  z: number;
  /** Radians about Y; the avatar faces (sin h, cos h) on the XZ plane. */
  heading: number;
  mode: PlayerMode;
}

let ctx: Context;
let root: THREE.Group;
let avatar: Avatar;
let bike: Bike;

const keys = new Set<string>();
const pos = { x: 0, z: 0 };
const snapshot: PlayerSnapshot = { x: 0, y: 0, z: 0, heading: 0, mode: 'walk' };

let y = 0; // smoothed feet height
let groundH = 0; // terrain height at pos
let heading = 0;
let velX = 0;
let velZ = 0;
let biking = false;
let running = false;
let bikeSpeed = 0;
let steerRight = 0; // smoothed steering angle (+ = right)
let lean = 0;
let pitch = 0;

/**
 * Current player state for other modules. The returned object is shared and
 * updated in place every frame (no per-call allocation): read it, don't keep it.
 */
export function getPlayerState(): Readonly<PlayerSnapshot> {
  return snapshot;
}

export function init(c: Context): void {
  ctx = c;

  avatar = createAvatar();
  bike = createBike();
  bike.root.visible = false;

  // Named 'player' so world/sky can find it for shadows; limbs cast shadows themselves.
  root = new THREE.Group();
  root.name = 'player';
  root.rotation.order = 'YXZ';
  root.add(bike.root);
  root.add(avatar.root);
  ctx.scene.add(root);

  pos.x = SPAWN.x;
  pos.z = SPAWN.z;
  heading = Math.PI; // face the city (-Z), matching the camera behind the player
  ctx.view.yaw = SPAWN.yaw;
  groundH = getHeightAt(pos.x, pos.z);
  y = groundH;

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'KeyB' && !e.repeat) toggleBike();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
}

function toggleBike(): void {
  biking = !biking;
  bike.root.visible = biking;
  bikeSpeed = 0;
  steerRight = 0;
  lean = 0;
  pitch = 0;
  velX = 0;
  velZ = 0;
}

/**
 * Moves pos by (sx, sz) unless the terrain ahead is steeper than maxSlope.
 * If blocked, tries sliding along each axis. Updates groundH. Returns true if moved.
 */
function tryMove(sx: number, sz: number, maxSlope: number): boolean {
  const len = Math.hypot(sx, sz);
  if (len < 1e-6) return false;

  let nx = pos.x + sx;
  let nz = pos.z + sz;
  let h = getHeightAt(nx, nz);
  if ((h - groundH) / len <= maxSlope) {
    pos.x = nx;
    pos.z = nz;
    groundH = h;
    return true;
  }

  // Slide along the steeper-blocked direction: try the larger axis first.
  const xFirst = Math.abs(sx) >= Math.abs(sz);
  for (let i = 0; i < 2; i++) {
    const useX = (i === 0) === xFirst;
    const ax = useX ? sx : 0;
    const az = useX ? 0 : sz;
    const alen = Math.abs(useX ? sx : sz);
    if (alen < 1e-6) continue;
    nx = pos.x + ax;
    nz = pos.z + az;
    h = getHeightAt(nx, nz);
    if ((h - groundH) / alen <= maxSlope) {
      pos.x = nx;
      pos.z = nz;
      groundH = h;
      return true;
    }
  }
  return false;
}

function shortestAngle(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  else if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function updateWalk(dt: number): void {
  const fwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  const right = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const hasInput = fwd !== 0 || right !== 0;
  running = hasInput && (keys.has('ShiftLeft') || keys.has('ShiftRight'));

  // Camera sits behind the player at +yaw, so "forward" is (-sin yaw, -cos yaw).
  let dirX = 0;
  let dirZ = 0;
  if (hasInput) {
    const yaw = ctx.view.yaw;
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    dirX = right * c - fwd * s;
    dirZ = -right * s - fwd * c;
    const l = Math.hypot(dirX, dirZ);
    dirX /= l;
    dirZ /= l;
  }

  const speed = running ? MOVEMENT.runSpeed : MOVEMENT.walkSpeed;
  const wantX = dirX * speed;
  const wantZ = dirZ * speed;
  const ex = wantX - velX;
  const ez = wantZ - velZ;
  const el = Math.hypot(ex, ez);
  if (el > 1e-6) {
    const step = Math.min(el, (hasInput ? MOVEMENT.acceleration : MOVEMENT.friction) * dt);
    velX += (ex / el) * step;
    velZ += (ez / el) * step;
  }

  if (velX !== 0 || velZ !== 0) {
    if (!tryMove(velX * dt, velZ * dt, MOVEMENT.maxSlope)) {
      velX = 0;
      velZ = 0;
    }
    if (resolveCollisions(pos, PLAYER.radius) > 0) groundH = getHeightAt(pos.x, pos.z);
  }

  if (hasInput) {
    const target = Math.atan2(dirX, dirZ);
    heading += shortestAngle(heading, target) * (1 - Math.exp(-MOVEMENT.turnSharpness * dt));
  }
}

function updateBike(dt: number): void {
  const throttle = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  const steerInput = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);

  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);

  // Slope along the heading (uphill positive) from two samples either side.
  const hFront = getHeightAt(pos.x + sinH * 0.6, pos.z + cosH * 0.6);
  const hBack = getHeightAt(pos.x - sinH * 0.6, pos.z - cosH * 0.6);
  const slope = (hFront - hBack) / 1.2;

  // Surface: road gives the full top speed, grass less, hills/steep ground least.
  const onRoad = getDistanceToRoad(pos.x, pos.z) <= BIKE.roadWidth;
  let surface = onRoad ? 1 : BIKE.offRoadFactor;
  if (!onRoad && (groundH > BIKE.roughHeight || Math.abs(slope) > BIKE.roughSlope)) surface = BIKE.roughFactor;
  const slopeFactor = Math.max(0.45, Math.min(1.15, 1 - slope * 0.8));
  const top = BIKE.topSpeed * surface * slopeFactor;

  if (throttle > 0) {
    if (bikeSpeed < top) bikeSpeed = Math.min(top, bikeSpeed + BIKE.acceleration * dt);
  } else if (throttle < 0) {
    bikeSpeed = Math.max(-BIKE.reverseSpeed, bikeSpeed - BIKE.brake * dt);
  } else if (bikeSpeed > 0) {
    bikeSpeed = Math.max(0, bikeSpeed - BIKE.coastDrag * dt);
  } else if (bikeSpeed < 0) {
    bikeSpeed = Math.min(0, bikeSpeed + BIKE.coastDrag * dt);
  }
  if (bikeSpeed > top) bikeSpeed = Math.max(top, bikeSpeed - BIKE.overspeedDrag * dt);

  // Steering has momentum (smoothed) and less authority at speed.
  const maxSteer = BIKE.maxSteer / (1 + Math.abs(bikeSpeed) * 0.12);
  steerRight += (steerInput * maxSteer - steerRight) * (1 - Math.exp(-BIKE.steerResponse * dt));
  // Right turn lowers the heading (forward is (sin h, cos h), +x is to the right when facing -Z).
  heading -= (bikeSpeed * Math.tan(steerRight) * dt) / BIKE.wheelBase;

  if (Math.abs(bikeSpeed) > 1e-4) {
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    if (!tryMove(fx * bikeSpeed * dt, fz * bikeSpeed * dt, BIKE.maxSlope)) bikeSpeed *= 0.3;
    const hit = resolveCollisions(pos, BIKE.collisionRadius);
    if (hit > 0) {
      groundH = getHeightAt(pos.x, pos.z);
      if (hit > 0.05) bikeSpeed *= 0.5; // head-on bump; grazing a wall barely slows you
    }
  }

  const speedFrac = Math.min(1, Math.abs(bikeSpeed) / BIKE.topSpeed);
  const leanTarget = (steerRight / BIKE.maxSteer) * speedFrac * BIKE.maxLean * 2;
  const k = 1 - Math.exp(-6 * dt);
  lean += (Math.max(-BIKE.maxLean, Math.min(BIKE.maxLean, leanTarget)) - lean) * k;
  pitch += (-Math.atan(slope) - pitch) * k;
}

export function update(dt: number): void {
  if (biking) updateBike(dt);
  else updateWalk(dt);

  // Ground follow: ease towards the surface, never sink below it.
  y += (groundH - y) * (1 - Math.exp(-MOVEMENT.groundSmoothing * dt));
  if (y < groundH - MOVEMENT.groundSlack) y = groundH - MOVEMENT.groundSlack;
  if (Math.abs(groundH - y) > 2) y = groundH; // teleports / spawn

  const speed = biking ? Math.abs(bikeSpeed) : Math.hypot(velX, velZ);
  const mode: PlayerMode = biking ? 'bike' : running ? 'run' : 'walk';

  root.position.set(pos.x, y, pos.z);
  root.rotation.set(biking ? pitch : 0, heading, biking ? lean : 0);
  avatar.animate(dt, speed, mode);
  if (biking) bike.animate(dt, bikeSpeed, steerRight);

  ctx.player.position.set(pos.x, y, pos.z);
  ctx.player.heading = heading;
  snapshot.x = pos.x;
  snapshot.y = y;
  snapshot.z = pos.z;
  snapshot.heading = heading;
  snapshot.mode = mode;
}
