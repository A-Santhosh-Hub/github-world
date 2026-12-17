/**
 * Houses: maps repositories onto Repository Town lots using InstancedMesh per tier
 * and part, shared canvas-atlas door signs, time-of-day lit windows, weathered/active
 * age styling, and tight box colliders leaving the front door approachable.
 */
import * as THREE from 'three';
import type { Context } from '../core/context';
import { HOUSES, SKY } from '../core/config';
import type { Repo } from '../data/types';
import { registerCollider } from '../player/colliders';
import { getActiveArrival } from './arrival';
import { getLotPositions } from './districts';
import { getTimeOfDay } from './sky';

export interface HouseInfo {
  repo: Repo;
  lotId: number;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  doorX: number;
  doorZ: number;
  tier: 'small' | 'medium' | 'large';
  topLanguage: string;
}

type Tier = 'small' | 'medium' | 'large';

interface TierDims {
  w: number;
  d: number;
  wallH: number;
  roofH: number;
  floors: 1 | 2 | 3;
}

const TIER_DIMS: Record<Tier, TierDims> = {
  small: { w: 4.8, d: 4.6, wallH: 3.0, roofH: 1.55, floors: 1 },
  medium: { w: 5.8, d: 5.2, wallH: 5.2, roofH: 1.85, floors: 2 },
  large: { w: 6.6, d: 5.8, wallH: 7.4, roofH: 2.15, floors: 3 },
};

const BODY_CENTER_Z = -0.35;

interface InternalHouse {
  info: HouseInfo;
  tier: Tier;
  tierIdx: number;
  activeIdx: number;
  signVertStart: number;
  signBasePos: Float32Array;
}

interface TierMeshes {
  bodies: THREE.InstancedMesh | null;
  roofs: THREE.InstancedMesh | null;
  windows: THREE.InstancedMesh | null;
}

const houses: HouseInfo[] = [];
const internalHouses: InternalHouse[] = [];
const byLotId = new Map<number, InternalHouse>();

const tierMeshes: Record<Tier, TierMeshes> = {
  small: { bodies: null, roofs: null, windows: null },
  medium: { bodies: null, roofs: null, windows: null },
  large: { bodies: null, roofs: null, windows: null },
};

let activePolesMesh: THREE.InstancedMesh | null = null;
let activeFlagsMesh: THREE.InstancedMesh | null = null;
let doorSignsMesh: THREE.Mesh | null = null;
let windowMaterial: THREE.MeshStandardMaterial | null = null;

let lastScaledLotId: number | null = null;
let lastGlowValue = -1;
const dummy = new THREE.Object3D();

/** Returns all placed repo houses. */
export function getHouses(): HouseInfo[] {
  return houses.map((h) => ({ ...h }));
}

/** Returns the closest house within maxDist (XZ distance to house lot centre), or null. */
export function getNearestHouse(x: number, z: number, maxDist: number): HouseInfo | null {
  let best: HouseInfo | null = null;
  let bestSq = maxDist * maxDist;

  for (let i = 0; i < houses.length; i++) {
    const h = houses[i];
    const dx = x - h.x;
    const dz = z - h.z;
    const sq = dx * dx + dz * dz;
    if (sq <= bestSq) {
      bestSq = sq;
      best = h;
    }
  }
  return best ? { ...best } : null;
}

interface ColoredBuilder {
  positions: number[];
  normals: number[];
  colors: number[];
  indices: number[];
}

function createBuilder(): ColoredBuilder {
  return { positions: [], normals: [], colors: [], indices: [] };
}

function pushBox(
  b: ColoredBuilder,
  w: number,
  h: number,
  d: number,
  ox: number,
  oy: number,
  oz: number,
  r: number,
  g: number,
  bl: number,
): void {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(ox, oy, oz);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const base = b.positions.length / 3;

  for (let i = 0; i < pos.count; i++) {
    b.positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    b.normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
    b.colors.push(r, g, bl);
  }
  const idx = geo.index!;
  for (let i = 0; i < idx.count; i++) {
    b.indices.push(idx.getX(i) + base);
  }
  geo.dispose();
}

function pushTriFace(
  b: ColoredBuilder,
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
  x2: number, y2: number, z2: number,
  r: number, g: number, bl: number,
): void {
  const ux = x1 - x0;
  const uy = y1 - y0;
  const uz = z1 - z0;
  const vx = x2 - x0;
  const vy = y2 - y0;
  const vz = z2 - z0;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;

  const base = b.positions.length / 3;
  b.positions.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);
  b.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  b.colors.push(r, g, bl, r, g, bl, r, g, bl);
  b.indices.push(base, base + 1, base + 2);
}

function finalizeBuilder(b: ColoredBuilder): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(b.colors, 3));
  geo.setIndex(b.indices);
  return geo;
}

function buildTierBodyGeometry(tier: Tier): THREE.BufferGeometry {
  const { w, d, wallH, roofH, floors } = TIER_DIMS[tier];
  const b = createBuilder();
  const cz = BODY_CENTER_Z;

  // Stone plinth foundation
  pushBox(b, w + 0.24, 0.36, d + 0.24, 0, 0.16, cz, 0.56, 0.57, 0.6);

  // Main plaster walls (slightly inset from plinth top)
  pushBox(b, w, wallH, d, 0, 0.34 + wallH * 0.5, cz, 1, 1, 1);

  // Gable end triangles on left/right walls (+X/-X) so pitched roof sits flush
  const eaveY = 0.34 + wallH;
  const peakY = eaveY + roofH;
  const hw = w * 0.5;
  const hd = d * 0.5;
  pushTriFace(b, hw, eaveY, cz + hd, hw, eaveY, cz - hd, hw, peakY, cz, 0.96, 0.95, 0.93);
  pushTriFace(b, -hw, eaveY, cz - hd, -hw, eaveY, cz + hd, -hw, peakY, cz, 0.96, 0.95, 0.93);

  // Front wooden door + stone doorstep
  const doorZ = cz + hd;
  pushBox(b, 1.05, 2.05, 0.1, 0, 1.32, doorZ + 0.03, 0.44, 0.27, 0.16);
  pushBox(b, 1.9, 0.18, 0.85, 0, 0.09, doorZ + 0.42, 0.72, 0.71, 0.69);

  // Porch pillars for medium and large houses
  if (floors >= 2) {
    pushBox(b, 0.22, 2.15, 0.22, -0.95, 1.24, doorZ + 0.65, 0.86, 0.84, 0.8);
    pushBox(b, 0.22, 2.15, 0.22, 0.95, 1.24, doorZ + 0.65, 0.86, 0.84, 0.8);
  }

  // Corner pilasters for large 3-floor houses
  if (floors === 3) {
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        pushBox(b, 0.3, wallH, 0.3, sx * hw, 0.34 + wallH * 0.5, cz + sz * hd, 0.88, 0.87, 0.84);
      }
    }
  }

  return finalizeBuilder(b);
}

function buildTierRoofGeometry(tier: Tier): THREE.BufferGeometry {
  const { w, d, wallH, roofH, floors } = TIER_DIMS[tier];
  const b = createBuilder();
  const cz = BODY_CENTER_Z;
  const eaveY = 0.34 + wallH;
  const peakY = eaveY + roofH;
  const halfD = d * 0.5;
  const overhang = 0.36;
  const hw = w * 0.5 + overhang;
  const slopeAng = Math.atan2(roofH, halfD);
  const fullRun = halfD + overhang;
  const fullRise = fullRun * (roofH / halfD);
  const slopeLen = Math.hypot(fullRun, fullRise);
  const midZ = fullRun * 0.5;
  const midY = peakY - fullRise * 0.5 + 0.07;

  // Front roof slope (flush on gable triangle + overhanging eaves)
  const fGeo = new THREE.BoxGeometry(hw * 2, 0.16, slopeLen);
  fGeo.rotateX(slopeAng);
  fGeo.translate(0, midY, cz + midZ);
  {
    const pos = fGeo.attributes.position;
    const norm = fGeo.attributes.normal;
    const base = b.positions.length / 3;
    for (let i = 0; i < pos.count; i++) {
      b.positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      b.normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      b.colors.push(1, 1, 1);
    }
    const idx = fGeo.index!;
    for (let i = 0; i < idx.count; i++) b.indices.push(idx.getX(i) + base);
    fGeo.dispose();
  }

  // Back roof slope
  const bGeo = new THREE.BoxGeometry(hw * 2, 0.16, slopeLen);
  bGeo.rotateX(-slopeAng);
  bGeo.translate(0, midY, cz - midZ);
  {
    const pos = bGeo.attributes.position;
    const norm = bGeo.attributes.normal;
    const base = b.positions.length / 3;
    for (let i = 0; i < pos.count; i++) {
      b.positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      b.normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      b.colors.push(0.92, 0.92, 0.92);
    }
    const idx = bGeo.index!;
    for (let i = 0; i < idx.count; i++) b.indices.push(idx.getX(i) + base);
    bGeo.dispose();
  }

  // Ridge cap & chimney
  pushBox(b, hw * 2 + 0.06, 0.18, 0.28, 0, peakY + 0.08, cz, 0.84, 0.84, 0.86);
  pushBox(b, 0.52, 1.05, 0.52, hw * 0.45, peakY - 0.1, cz - halfD * 0.35, 0.72, 0.72, 0.75);

  // Porch canopy trim above door (language colored)
  const doorZ = cz + d * 0.5;
  pushBox(b, 2.3, 0.16, 0.95, 0, 2.38, doorZ + 0.45, 0.95, 0.95, 0.95);

  // Floor divider trim bands for medium/large
  for (let f = 1; f < floors; f++) {
    const bandY = 0.34 + f * (wallH / floors);
    pushBox(b, w + 0.18, 0.16, d + 0.18, 0, bandY, cz, 0.92, 0.92, 0.92);
  }

  return finalizeBuilder(b);
}

function buildTierWindowsGeometry(tier: Tier): THREE.BufferGeometry {
  const { w, d, wallH, floors } = TIER_DIMS[tier];
  const cz = BODY_CENTER_Z;
  const b = createBuilder();
  const floorH = wallH / floors;

  for (let f = 0; f < floors; f++) {
    const wy = 0.34 + f * floorH + floorH * 0.52;

    // Front (+Z) & Back (-Z) windows
    const frontCols = floors === 3 ? [-1.9, 0, 1.9] : [-1.45, 1.45];
    for (const wx of frontCols) {
      // Skip center window on ground floor where the door & sign sit
      if (!(f === 0 && Math.abs(wx) < 0.5)) {
        pushBox(b, 0.78, 0.88, 0.08, wx, wy, cz + d * 0.5 + 0.03, 1, 1, 1);
      }
      pushBox(b, 0.78, 0.88, 0.08, wx, wy, cz - d * 0.5 - 0.03, 1, 1, 1);
    }

    // Left (-X) & Right (+X) side windows
    const sideCols = floors >= 2 ? [-1.25, 1.25] : [0];
    for (const wz of sideCols) {
      pushBox(b, 0.08, 0.88, 0.78, w * 0.5 + 0.03, wy, cz + wz, 1, 1, 1);
      pushBox(b, 0.08, 0.88, 0.78, -w * 0.5 - 0.03, wy, cz + wz, 1, 1, 1);
    }
  }

  return finalizeBuilder(b);
}

function getTopLanguage(repo: Repo): string {
  if (!repo.languages || repo.languages.length === 0) return 'Text';
  let top = repo.languages[0];
  for (let i = 1; i < repo.languages.length; i++) {
    if (repo.languages[i].bytes > top.bytes) top = repo.languages[i];
  }
  return top.name || 'Text';
}

function getTotalBytes(repo: Repo): number {
  let total = 0;
  for (let i = 0; i < repo.languages.length; i++) {
    total += repo.languages[i].bytes;
  }
  return total;
}

function getTierFromBytes(bytes: number): Tier {
  if (bytes < HOUSES.smallMaxBytes) return 'small';
  if (bytes < HOUSES.mediumMaxBytes) return 'medium';
  return 'large';
}

function createDoorSignsAtlasAndMesh(
  scene: THREE.Scene,
  entries: InternalHouse[],
): void {
  if (entries.length === 0) return;

  const grid = 8;
  const cellW = 256;
  const cellH = 128;
  const canvas = document.createElement('canvas');
  canvas.width = grid * cellW;
  canvas.height = grid * cellH;
  const g = canvas.getContext('2d')!;

  g.fillStyle = '#1e2730';
  g.fillRect(0, 0, canvas.width, canvas.height);

  const positions = new Float32Array(entries.length * 4 * 3);
  const normals = new Float32Array(entries.length * 4 * 3);
  const uvs = new Float32Array(entries.length * 4 * 2);
  const indices = new Uint32Array(entries.length * 6);

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const { repo, tier, topLanguage } = entry.info;
    const col = i % grid;
    const row = Math.floor(i / grid);
    const ox = col * cellW;
    const oy = row * cellH;

    const langHex = HOUSES.languageColors[topLanguage] ?? HOUSES.languageColors.default;
    const accent = `#${langHex.toString(16).padStart(6, '0')}`;

    // Sign plaque background
    g.fillStyle = '#f6f1e6';
    g.fillRect(ox + 4, oy + 4, cellW - 8, cellH - 8);
    g.fillStyle = accent;
    g.fillRect(ox + 4, oy + 4, cellW - 8, 16);
    g.strokeStyle = '#2c3540';
    g.lineWidth = 4;
    g.strokeRect(ox + 4, oy + 4, cellW - 8, cellH - 8);

    // Repo name
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#1c242d';
    g.font = '700 28px system-ui, -apple-system, Segoe UI, sans-serif';
    const label = repo.name.length > 20 ? `${repo.name.slice(0, 18)}..` : repo.name;
    g.fillText(label, ox + cellW * 0.5, oy + 52, cellW - 24);

    // Bottom language tag
    g.textAlign = 'left';
    g.fillStyle = '#4e5d6c';
    g.font = '600 18px system-ui, -apple-system, Segoe UI, sans-serif';
    g.fillText(topLanguage, ox + 16, oy + 98, cellW * 0.52);

    // Star badge (bottom-right)
    const starText = `★ ${repo.stars}`;
    g.font = '700 18px system-ui, -apple-system, Segoe UI, sans-serif';
    const badgeW = Math.min(92, Math.max(52, g.measureText(starText).width + 18));
    const bx = ox + cellW - 14 - badgeW;
    const by = oy + 82;
    g.fillStyle = '#24313d';
    g.fillRect(bx, by, badgeW, 30);
    g.fillStyle = '#ffd166';
    g.textAlign = 'center';
    g.fillText(starText, bx + badgeW * 0.5, by + 16, badgeW - 8);

    // World-space quad mounted on the front edge of the porch canopy above the door
    const dims = TIER_DIMS[tier];
    const localZ = BODY_CENTER_Z + dims.d * 0.5 + 0.96;
    const localY = 2.68;
    const hw = 1.05;
    const hh = 0.40;
    const sinR = Math.sin(entry.info.rotationY);
    const cosR = Math.cos(entry.info.rotationY);

    const vBase = i * 4;
    entry.signVertStart = vBase;
    const corners: readonly [number, number][] = [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ];

    for (let k = 0; k < 4; k++) {
      const lx = corners[k][0];
      const ly = localY + corners[k][1];
      const wx = entry.info.x + lx * cosR + localZ * sinR;
      const wy = entry.info.y + ly;
      const wz = entry.info.z - lx * sinR + localZ * cosR;

      const idx3 = (vBase + k) * 3;
      positions[idx3] = wx;
      positions[idx3 + 1] = wy;
      positions[idx3 + 2] = wz;
      entry.signBasePos[k * 3] = wx;
      entry.signBasePos[k * 3 + 1] = wy;
      entry.signBasePos[k * 3 + 2] = wz;

      normals[idx3] = sinR;
      normals[idx3 + 1] = 0;
      normals[idx3 + 2] = cosR;
    }

    const u0 = col / grid;
    const u1 = (col + 1) / grid;
    const v1 = 1 - row / grid;
    const v0 = 1 - (row + 1) / grid;
    uvs[vBase * 2 + 0] = u0; uvs[vBase * 2 + 1] = v0;
    uvs[vBase * 2 + 2] = u1; uvs[vBase * 2 + 3] = v0;
    uvs[vBase * 2 + 4] = u1; uvs[vBase * 2 + 5] = v1;
    uvs[vBase * 2 + 6] = u0; uvs[vBase * 2 + 7] = v1;

    const iBase = i * 6;
    indices[iBase + 0] = vBase;
    indices[iBase + 1] = vBase + 1;
    indices[iBase + 2] = vBase + 2;
    indices[iBase + 3] = vBase;
    indices[iBase + 4] = vBase + 2;
    indices[iBase + 5] = vBase + 3;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: 0xffffff,
    emissiveIntensity: 0.16,
    roughness: 0.55,
  });

  doorSignsMesh = new THREE.Mesh(geo, mat);
  doorSignsMesh.name = 'houseDoorSigns';
  scene.add(doorSignsMesh);
}

function setHouseInstanceScale(entry: InternalHouse, scale: number): void {
  const { info, tier, tierIdx, activeIdx } = entry;
  dummy.position.set(info.x, info.y, info.z);
  dummy.rotation.set(0, info.rotationY, 0);
  dummy.scale.setScalar(scale);
  dummy.updateMatrix();

  const tm = tierMeshes[tier];
  if (tm.bodies) {
    tm.bodies.setMatrixAt(tierIdx, dummy.matrix);
    tm.bodies.instanceMatrix.needsUpdate = true;
  }
  if (tm.roofs) {
    tm.roofs.setMatrixAt(tierIdx, dummy.matrix);
    tm.roofs.instanceMatrix.needsUpdate = true;
  }
  if (tm.windows) {
    tm.windows.setMatrixAt(tierIdx, dummy.matrix);
    tm.windows.instanceMatrix.needsUpdate = true;
  }

  if (activeIdx >= 0 && activePolesMesh && activeFlagsMesh) {
    activePolesMesh.setMatrixAt(activeIdx, dummy.matrix);
    activePolesMesh.instanceMatrix.needsUpdate = true;
    activeFlagsMesh.setMatrixAt(activeIdx, dummy.matrix);
    activeFlagsMesh.instanceMatrix.needsUpdate = true;
  }

  if (doorSignsMesh) {
    const posAttr = doorSignsMesh.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let k = 0; k < 4; k++) {
      const i3 = (entry.signVertStart + k) * 3;
      const b3 = k * 3;
      arr[i3] = info.x + (entry.signBasePos[b3] - info.x) * scale;
      arr[i3 + 1] = info.y + (entry.signBasePos[b3 + 1] - info.y) * scale;
      arr[i3 + 2] = info.z + (entry.signBasePos[b3 + 2] - info.z) * scale;
    }
    posAttr.needsUpdate = true;
  }
}

function updateWindowGlow(): void {
  if (!windowMaterial) return;
  const t = getTimeOfDay();
  // Match street lamp night curve: glow starts around dusk (~0.70) and fades after dawn (~0.29)
  let glow = 0;
  if (t >= 0.78 || t <= 0.21) {
    glow = 1.85;
  } else if (t > 0.69 && t < 0.78) {
    glow = ((t - 0.69) / 0.09) * 1.85;
  } else if (t > 0.21 && t < 0.29) {
    glow = (1 - (t - 0.21) / 0.08) * 1.85;
  }

  if (Math.abs(glow - lastGlowValue) > 0.01) {
    lastGlowValue = glow;
    windowMaterial.emissiveIntensity = glow;
  }
}

export function init(ctx: Context): void {
  houses.length = 0;
  internalHouses.length = 0;
  byLotId.clear();
  lastScaledLotId = null;
  lastGlowValue = -1;

  const lots = getLotPositions();
  const sortedRepos = [...ctx.repos].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id - b.id,
  );
  const placeCount = Math.min(sortedRepos.length, lots.length);
  const overflow = sortedRepos.length - placeCount;
  if (overflow > 0) {
    console.info(`Repository Town capacity reached: placed ${placeCount} repos, ${overflow} overflow.`);
  }
  if (placeCount === 0) return;

  const nowMs = Date.now();
  const weatheredCutoffMs = nowMs - HOUSES.weatheredDays * 86_400_000;
  const activeCutoffMs = nowMs - HOUSES.activeDays * 86_400_000;

  const tierGroups: Record<Tier, InternalHouse[]> = { small: [], medium: [], large: [] };
  const activeList: InternalHouse[] = [];
  const weatheredFlags: boolean[] = [];

  for (let i = 0; i < placeCount; i++) {
    const repo = sortedRepos[i];
    const lot = lots[i];
    const topLanguage = getTopLanguage(repo);
    const tier = getTierFromBytes(getTotalBytes(repo));
    const dims = TIER_DIMS[tier];

    const sinR = Math.sin(lot.rotationY);
    const cosR = Math.cos(lot.rotationY);
    const doorLocalZ = BODY_CENTER_Z + dims.d * 0.5 + 0.95;
    const doorX = lot.x + doorLocalZ * sinR;
    const doorZ = lot.z + doorLocalZ * cosR;

    const info: HouseInfo = {
      repo,
      lotId: lot.id,
      x: lot.x,
      y: lot.y,
      z: lot.z,
      rotationY: lot.rotationY,
      doorX,
      doorZ,
      tier,
      topLanguage,
    };

    const pushedMs = Date.parse(repo.pushedAt);
    const isWeathered = Number.isFinite(pushedMs) && pushedMs < weatheredCutoffMs;
    const isActive = Number.isFinite(pushedMs) && pushedMs >= activeCutoffMs;

    const entry: InternalHouse = {
      info,
      tier,
      tierIdx: tierGroups[tier].length,
      activeIdx: isActive ? activeList.length : -1,
      signVertStart: 0,
      signBasePos: new Float32Array(12),
    };

    houses.push(info);
    internalHouses.push(entry);
    byLotId.set(lot.id, entry);
    tierGroups[tier].push(entry);
    weatheredFlags.push(isWeathered);
    if (isActive) activeList.push(entry);

    // Tight box collider around the house walls so the front door stays approachable
    const wallCenterX = lot.x + BODY_CENTER_Z * sinR;
    const wallCenterZ = lot.z + BODY_CENTER_Z * cosR;
    registerCollider({
      type: 'box',
      x: wallCenterX,
      z: wallCenterZ,
      halfWidth: dims.w * 0.5 + 0.12,
      halfDepth: dims.d * 0.5 + 0.12,
      rotation: lot.rotationY,
    });
  }

  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.72 });
  windowMaterial = new THREE.MeshStandardMaterial({
    color: 0x354454,
    emissive: 0xffcf70,
    emissiveIntensity: 0,
    roughness: 0.3,
  });

  const healthyBody = new THREE.Color(0xf7f2e8);
  const weatheredBody = new THREE.Color(0xa6a095);
  const weatheredGrey = new THREE.Color(0x6c6b66);
  const color = new THREE.Color();

  for (const tier of ['small', 'medium', 'large'] as const) {
    const group = tierGroups[tier];
    if (group.length === 0) continue;

    const bodies = new THREE.InstancedMesh(buildTierBodyGeometry(tier), bodyMat, group.length);
    bodies.name = `houseBodies_${tier}`;
    bodies.castShadow = true;
    bodies.receiveShadow = true;

    const roofs = new THREE.InstancedMesh(buildTierRoofGeometry(tier), roofMat, group.length);
    roofs.name = `houseRoofs_${tier}`;
    roofs.castShadow = true;
    roofs.receiveShadow = true;

    const windows = new THREE.InstancedMesh(buildTierWindowsGeometry(tier), windowMaterial, group.length);
    windows.name = `houseWindows_${tier}`;

    for (let i = 0; i < group.length; i++) {
      const entry = group[i];
      const { info } = entry;
      const globalIdx = internalHouses.indexOf(entry);
      const isWeathered = weatheredFlags[globalIdx];

      dummy.position.set(info.x, info.y, info.z);
      dummy.rotation.set(0, info.rotationY, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();

      bodies.setMatrixAt(i, dummy.matrix);
      roofs.setMatrixAt(i, dummy.matrix);
      windows.setMatrixAt(i, dummy.matrix);

      bodies.setColorAt(i, isWeathered ? weatheredBody : healthyBody);

      const langHex = HOUSES.languageColors[info.topLanguage] ?? HOUSES.languageColors.default;
      color.setHex(langHex);
      if (isWeathered) {
        color.lerp(weatheredGrey, 0.65).multiplyScalar(0.75);
      }
      roofs.setColorAt(i, color);
    }

    bodies.instanceMatrix.needsUpdate = true;
    roofs.instanceMatrix.needsUpdate = true;
    windows.instanceMatrix.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    if (roofs.instanceColor) roofs.instanceColor.needsUpdate = true;

    ctx.scene.add(bodies);
    ctx.scene.add(roofs);
    ctx.scene.add(windows);

    tierMeshes[tier] = { bodies, roofs, windows };
  }

  // Recently-active corner scaffolding pole + bright pennant flag (front-left yard, clear of all 3 tiers)
  if (activeList.length > 0) {
    const poleB = createBuilder();
    pushBox(poleB, 0.1, 3.6, 0.1, -3.25, 1.8, 3.05, 0.72, 0.52, 0.32);
    pushBox(poleB, 0.1, 3.6, 0.1, -2.55, 1.8, 3.05, 0.72, 0.52, 0.32);
    pushBox(poleB, 0.85, 0.08, 0.08, -2.9, 2.3, 3.05, 0.72, 0.52, 0.32);
    pushBox(poleB, 0.85, 0.08, 0.08, -2.9, 1.2, 3.05, 0.72, 0.52, 0.32);

    activePolesMesh = new THREE.InstancedMesh(
      finalizeBuilder(poleB),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
      activeList.length,
    );
    activePolesMesh.name = 'houseActiveScaffolds';
    activePolesMesh.castShadow = true;

    const flagGeo = new THREE.ConeGeometry(0.45, 1.05, 3);
    flagGeo.rotateZ(-Math.PI / 2);
    flagGeo.translate(-2.05, 3.35, 3.05);
    activeFlagsMesh = new THREE.InstancedMesh(
      flagGeo,
      new THREE.MeshStandardMaterial({ color: 0x2ecc71, emissive: 0x168043, emissiveIntensity: 0.3, flatShading: true }),
      activeList.length,
    );
    activeFlagsMesh.name = 'houseActiveFlags';

    for (let i = 0; i < activeList.length; i++) {
      const { info } = activeList[i];
      dummy.position.set(info.x, info.y, info.z);
      dummy.rotation.set(0, info.rotationY, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      activePolesMesh.setMatrixAt(i, dummy.matrix);
      activeFlagsMesh.setMatrixAt(i, dummy.matrix);
    }
    activePolesMesh.instanceMatrix.needsUpdate = true;
    activeFlagsMesh.instanceMatrix.needsUpdate = true;
    ctx.scene.add(activePolesMesh);
    ctx.scene.add(activeFlagsMesh);
  }

  createDoorSignsAtlasAndMesh(ctx.scene, internalHouses);

  // Sync initial glow
  if (SKY.initialTime >= 0) {
    updateWindowGlow();
  }
}

export function update(_dt: number): void {
  updateWindowGlow();

  const arrival = getActiveArrival();
  if (arrival) {
    if (lastScaledLotId !== null && lastScaledLotId !== arrival.lotId) {
      const prev = byLotId.get(lastScaledLotId);
      if (prev) setHouseInstanceScale(prev, 1);
    }
    const curr = byLotId.get(arrival.lotId);
    if (curr) {
      setHouseInstanceScale(curr, arrival.scale);
      lastScaledLotId = arrival.lotId;
    }
  } else if (lastScaledLotId !== null) {
    const prev = byLotId.get(lastScaledLotId);
    if (prev) setHouseInstanceScale(prev, 1);
    lastScaledLotId = null;
  }
}
