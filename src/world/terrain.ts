/**
 * Terrain: deterministic low-poly stylized terrain with seeded hills,
 * flat district pads, and a mountain rim hiding the world boundary.
 */
import * as THREE from 'three';
import type { Context } from '../core/context';
import { DISTRICTS, ROADS, TERRAIN } from '../core/config';
import { fbm2D, smoothstep } from './noise';
import { getDistanceToRoad } from './roads';

const DISTRICT_LIST = Object.values(DISTRICTS);

const COLOR_VALLEY = new THREE.Color(0x5f9457);
const COLOR_MEADOW = new THREE.Color(0x73aa62);
const COLOR_HIGHLAND = new THREE.Color(0x88996c);
const COLOR_ROCK = new THREE.Color(0x7f858a);
const COLOR_PEAK = new THREE.Color(0xa6adb2);
const DISTRICT_TINTS: Record<string, THREE.Color> = {
  arrival: new THREE.Color(0x78aa63),
  profile: new THREE.Color(0x7ea466),
  repos: new THREE.Color(0x699b60),
  gallery: new THREE.Color(0x6f9972),
  plaza: new THREE.Color(0x84aa68),
};
const tmpColor = new THREE.Color();

let terrainMesh: THREE.Mesh | null = null;

/** Computes the flatness factor [0 = flat district/road, 1 = full terrain] at (x, z). */
function getFlatMask(x: number, z: number): number {
  let mask = 1;
  for (let i = 0; i < DISTRICT_LIST.length; i++) {
    const d = DISTRICT_LIST[i];
    const dx = x - d.x;
    const dz = z - d.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const localMask = smoothstep(d.radius, d.radius + TERRAIN.districtBlendWidth, dist);
    if (localMask < mask) mask = localMask;
  }

  const roadEdge = ROADS.halfWidth + ROADS.sidewalkWidth + 3.0;
  const roadDist = getDistanceToRoad(x, z);
  const roadMask = smoothstep(roadEdge, roadEdge + ROADS.terrainBlendWidth, roadDist);
  return Math.min(mask, roadMask);
}

/**
 * Returns the terrain surface height (metres, Y-up) at world (x, z).
 * Flat districts and roads sit at Y = 0; hills rise outside them.
 */
export function getHeightAt(x: number, z: number): number {
  const flatMask = getFlatMask(x, z);

  // Rolling interior hills
  const n = fbm2D(x * 0.011, z * 0.011, TERRAIN.seed, 4);
  const hillBase = Math.max(0, n - 0.34) / 0.66;
  const interior = Math.pow(hillBase, 1.35) * TERRAIN.interiorHillHeight * flatMask;

  // Perimeter mountain ring outside the 400 m playable boundary
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  const rimMask = smoothstep(TERRAIN.rimStart, TERRAIN.rimStart + TERRAIN.rimWidth, edgeDist);
  if (rimMask <= 0) return interior;

  const ridgeRaw = fbm2D(x * 0.016, z * 0.016, TERRAIN.seed + 777, 4);
  const ridge = 1 - Math.abs(ridgeRaw * 2 - 1);
  const rimHeight = (TERRAIN.rimHeight + ridge * TERRAIN.rimNoiseHeight) * rimMask;

  return Math.max(interior, rimHeight * Math.max(flatMask, rimMask * 0.85));
}

/** Slightly depresses terrain vertices directly beneath road asphalt to eliminate z-fighting. */
function getMeshVertexHeight(x: number, z: number): number {
  const base = getHeightAt(x, z);
  const roadDist = getDistanceToRoad(x, z);
  if (roadDist <= ROADS.halfWidth + ROADS.sidewalkWidth * 0.5) {
    const bedFactor = 1 - smoothstep(ROADS.halfWidth + 0.3, ROADS.halfWidth + ROADS.sidewalkWidth * 0.5, roadDist);
    return base + ROADS.bedDepth * bedFactor;
  }
  return base;
}

function sampleTerrainColor(x: number, z: number, height: number, out: THREE.Color): void {
  const patch = fbm2D(x * 0.025, z * 0.025, TERRAIN.seed + 313, 2);
  out.copy(COLOR_VALLEY).lerp(COLOR_MEADOW, smoothstep(0.25, 0.75, patch));

  if (height > 2) {
    out.lerp(COLOR_HIGHLAND, smoothstep(2, 12, height));
  }
  if (height > 11) {
    out.lerp(COLOR_ROCK, smoothstep(11, 24, height));
  }
  if (height > 28) {
    out.lerp(COLOR_PEAK, smoothstep(28, 42, height));
  }

  for (let i = 0; i < DISTRICT_LIST.length; i++) {
    const d = DISTRICT_LIST[i];
    const dist = Math.hypot(x - d.x, z - d.z);
    if (dist < d.radius + 10) {
      const tint = DISTRICT_TINTS[d.id];
      if (tint) {
        const w = 1 - smoothstep(d.radius * 0.6, d.radius + 10, dist);
        out.lerp(tint, w * 0.65);
      }
    }
  }
}

function removePlaceholders(scene: THREE.Scene): void {
  const toRemove: THREE.Object3D[] = [];
  for (const child of scene.children) {
    if (child.name === 'ground' || child instanceof THREE.GridHelper) {
      toRemove.push(child);
    }
  }
  for (const obj of toRemove) {
    scene.remove(obj);
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) m.dispose();
      } else {
        obj.material.dispose();
      }
    }
  }
}

function buildTerrainGeometry(): THREE.BufferGeometry {
  const size = TERRAIN.meshSize;
  const segs = TERRAIN.segments;
  const half = size / 2;
  const step = size / segs;
  const cols = segs + 1;
  const vertCount = cols * cols;

  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);

  for (let iz = 0; iz <= segs; iz++) {
    const z = -half + iz * step;
    for (let ix = 0; ix <= segs; ix++) {
      const x = -half + ix * step;
      const idx = iz * cols + ix;
      const y = getMeshVertexHeight(x, z);

      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;

      sampleTerrainColor(x, z, y, tmpColor);
      colors[idx * 3] = tmpColor.r;
      colors[idx * 3 + 1] = tmpColor.g;
      colors[idx * 3 + 2] = tmpColor.b;
    }
  }

  const indices = new Uint32Array(segs * segs * 6);
  let ptr = 0;
  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iz * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;

      if ((ix + iz) % 2 === 0) {
        indices[ptr++] = a;
        indices[ptr++] = c;
        indices[ptr++] = b;
        indices[ptr++] = b;
        indices[ptr++] = c;
        indices[ptr++] = d;
      } else {
        indices[ptr++] = a;
        indices[ptr++] = c;
        indices[ptr++] = d;
        indices[ptr++] = a;
        indices[ptr++] = d;
        indices[ptr++] = b;
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

export function init(ctx: Context): void {
  removePlaceholders(ctx.scene);

  const geometry = buildTerrainGeometry();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.92,
    metalness: 0.0,
  });

  terrainMesh = new THREE.Mesh(geometry, material);
  terrainMesh.name = 'terrain';
  terrainMesh.receiveShadow = true;
  ctx.scene.add(terrainMesh);
}

export function update(_dt: number): void {
  // Terrain is static; no per-frame work needed.
}
