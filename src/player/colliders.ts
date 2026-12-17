/**
 * Collider registry + resolution for the player and bike.
 *
 * Other modules (e.g. houses in world/) call registerCollider() at init and
 * unregisterCollider() on teardown. The world bounds (+/- PLAY_LIMIT) are
 * built in and always enforced. All colliders are 2D shapes on the XZ plane.
 */
import { PLAY_LIMIT } from '../core/config';

/** A circle (trees, posts, round props). */
export interface CircleCollider {
  type: 'circle';
  x: number;
  z: number;
  radius: number;
}

/** A box (houses, walls). `rotation` is radians about Y, same sign as THREE's object.rotation.y. */
export interface BoxCollider {
  type: 'box';
  x: number;
  z: number;
  halfWidth: number; // half extent along local X
  halfDepth: number; // half extent along local Z
  rotation?: number;
}

export type Collider = CircleCollider | BoxCollider;

interface Entry {
  id: number;
  isBox: boolean;
  x: number;
  z: number;
  radius: number;
  halfW: number;
  halfD: number;
  cos: number;
  sin: number;
  /** Bounding-circle radius for the broad-phase reject. */
  reach: number;
}

/** Anything with x/z (a plain object or a THREE.Vector3) can be resolved in place. */
export interface XZ {
  x: number;
  z: number;
}

const entries: Entry[] = [];
let nextId = 1;

/** Adds a collider. Returns an id for unregisterCollider(). The shape is copied. */
export function registerCollider(c: Collider): number {
  const id = nextId++;
  if (c.type === 'circle') {
    entries.push({ id, isBox: false, x: c.x, z: c.z, radius: c.radius, halfW: 0, halfD: 0, cos: 1, sin: 0, reach: c.radius });
  } else {
    const r = c.rotation ?? 0;
    entries.push({
      id,
      isBox: true,
      x: c.x,
      z: c.z,
      radius: 0,
      halfW: c.halfWidth,
      halfD: c.halfDepth,
      cos: Math.cos(r),
      sin: Math.sin(r),
      reach: Math.hypot(c.halfWidth, c.halfDepth),
    });
  }
  return id;
}

/** Removes a collider by the id registerCollider() returned. Returns false if unknown. */
export function unregisterCollider(id: number): boolean {
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].id === id) {
      entries[i] = entries[entries.length - 1];
      entries.pop();
      return true;
    }
  }
  return false;
}

/** Number of registered colliders (the built-in world bounds are not counted). */
export function getColliderCount(): number {
  return entries.length;
}

function clampBounds(p: XZ, radius: number): number {
  const lim = PLAY_LIMIT - radius;
  const ox = p.x;
  const oz = p.z;
  if (p.x > lim) p.x = lim;
  else if (p.x < -lim) p.x = -lim;
  if (p.z > lim) p.z = lim;
  else if (p.z < -lim) p.z = -lim;
  return Math.abs(p.x - ox) + Math.abs(p.z - oz);
}

/**
 * Pushes the circle (p, radius) out of every collider and back inside the world
 * bounds, mutating p. Allocation-free. Returns the total correction distance
 * (0 when nothing was hit), which callers can use to detect impacts.
 */
export function resolveCollisions(p: XZ, radius: number): number {
  let moved = clampBounds(p, radius);

  for (let pass = 0; pass < 2; pass++) {
    let hit = false;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const reach = e.reach + radius;
      if (dx * dx + dz * dz >= reach * reach) continue;

      if (!e.isBox) {
        const d = Math.sqrt(dx * dx + dz * dz);
        const min = e.radius + radius;
        if (d >= min) continue;
        const nx = d > 1e-6 ? dx / d : 1;
        const nz = d > 1e-6 ? dz / d : 0;
        const push = min - d;
        p.x += nx * push;
        p.z += nz * push;
        moved += push;
        hit = true;
        continue;
      }

      // Box: work in its local frame (inverse of THREE's rotation.y).
      const lx = dx * e.cos - dz * e.sin;
      const lz = dx * e.sin + dz * e.cos;
      const cx = Math.max(-e.halfW, Math.min(e.halfW, lx));
      const cz = Math.max(-e.halfD, Math.min(e.halfD, lz));
      const ex = lx - cx;
      const ez = lz - cz;
      const d2 = ex * ex + ez * ez;
      if (d2 >= radius * radius) continue;

      let nlx: number;
      let nlz: number;
      let push: number;
      if (d2 > 1e-12) {
        const d = Math.sqrt(d2);
        nlx = ex / d;
        nlz = ez / d;
        push = radius - d;
      } else {
        // Centre is inside the box: leave through the nearest face.
        const px = e.halfW - Math.abs(lx);
        const pz = e.halfD - Math.abs(lz);
        if (px < pz) {
          nlx = lx >= 0 ? 1 : -1;
          nlz = 0;
          push = px + radius;
        } else {
          nlx = 0;
          nlz = lz >= 0 ? 1 : -1;
          push = pz + radius;
        }
      }
      p.x += (nlx * e.cos + nlz * e.sin) * push;
      p.z += (-nlx * e.sin + nlz * e.cos) * push;
      moved += push;
      hit = true;
    }
    moved += clampBounds(p, radius);
    if (!hit) break;
  }
  return moved;
}
