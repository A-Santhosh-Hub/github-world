/**
 * Arrival animation: plays a procedural "new resident arrives" sequence when a repo
 * is newly created (within ARRIVAL.recentDays or after the visitor's last visit).
 * Debug key N replays the sequence on a random house.
 */
import * as THREE from 'three';
import type { Context } from '../core/context';
import { ARRIVAL, DISTRICTS } from '../core/config';
import { createRng } from './noise';
import { getHouses, type HouseInfo } from './houses';

type ArrivalPhase = 'idle' | 'truck' | 'grow' | 'celebrate';

interface Waypoint {
  x: number;
  z: number;
}

const SPARKLE_COLORS = [0xffe066, 0x70e4ff, 0xffffff, 0xff9f68];

let ctx: Context | null = null;
let truckGroup: THREE.Group | null = null;
let truckMesh: THREE.Mesh | null = null;
let sparkleMesh: THREE.InstancedMesh | null = null;
let signMesh: THREE.Mesh | null = null;
let signTexture: THREE.CanvasTexture | null = null;
let signCanvas: HTMLCanvasElement | null = null;
let signCtx: CanvasRenderingContext2D | null = null;

let activeHouse: HouseInfo | null = null;
let phase: ArrivalPhase = 'idle';
let phaseTime = 0;
let activeScale = 1;
let lastSignName = '';

// Pre-allocated truck path waypoints (max 5 points) and segment lengths
const MAX_WAYPOINTS = 5;
const waypoints: Waypoint[] = Array.from({ length: MAX_WAYPOINTS }, () => ({ x: 0, z: 0 }));
const segLengths = new Float32Array(MAX_WAYPOINTS);
let waypointCount = 0;
let totalPathLen = 0;

// Departure path (after house grows)
let departStartX = 0;
let departStartZ = 0;
let departEndX = 0;
let departEndZ = 0;
let departYaw = 0;

// Pre-allocated sparkle particle state
const sparklePos = new Float32Array(ARRIVAL.sparkleCount * 3);
const sparkleVel = new Float32Array(ARRIVAL.sparkleCount * 3);
const sparklePhase = new Float32Array(ARRIVAL.sparkleCount);
const dummy = new THREE.Object3D();

/** Returns the active arriving house lotId and current scale, or null when idle. */
export function getActiveArrival(): { lotId: number; scale: number } | null {
  if (!activeHouse || phase === 'idle') return null;
  if (phase === 'truck' || phase === 'grow') {
    return { lotId: activeHouse.lotId, scale: activeScale };
  }
  return null;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = t - 1;
  return 1 + c3 * x * x * x + c1 * x * x;
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function pushBoxWithColor(
  positions: number[],
  normals: number[],
  colors: number[],
  indices: number[],
  w: number,
  h: number,
  d: number,
  ox: number,
  oy: number,
  oz: number,
  hex: number,
): void {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(ox, oy, oz);
  const pos = g.attributes.position;
  const norm = g.attributes.normal;
  const col = new THREE.Color(hex);
  const base = positions.length / 3;

  for (let i = 0; i < pos.count; i++) {
    positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
    colors.push(col.r, col.g, col.b);
  }
  const idx = g.index!;
  for (let i = 0; i < idx.count; i++) {
    indices.push(idx.getX(i) + base);
  }
  g.dispose();
}

function buildTruck(scene: THREE.Scene): void {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  // Chassis
  pushBoxWithColor(positions, normals, colors, indices, 1.55, 0.25, 3.8, 0, 0.42, 0, 0x2b3038);
  // Cargo container (+Z is front, so cargo sits in back -Z)
  pushBoxWithColor(positions, normals, colors, indices, 1.75, 1.45, 2.55, 0, 1.27, -0.58, 0xf4f1ea);
  // Cargo accent stripe
  pushBoxWithColor(positions, normals, colors, indices, 1.79, 0.26, 2.57, 0, 1.25, -0.58, 0x2f6690);
  // Cab
  pushBoxWithColor(positions, normals, colors, indices, 1.56, 1.12, 1.15, 0, 1.1, 1.32, 0xe05a47);
  // Windshield
  pushBoxWithColor(positions, normals, colors, indices, 1.34, 0.52, 0.08, 0, 1.32, 1.88, 0x8ecae6);
  // 4 Wheels
  const wheelCoords: readonly [number, number][] = [
    [-0.78, 1.25],
    [0.78, 1.25],
    [-0.78, -1.25],
    [0.78, -1.25],
  ];
  for (const [wx, wz] of wheelCoords) {
    pushBoxWithColor(positions, normals, colors, indices, 0.26, 0.62, 0.62, wx, 0.31, wz, 0x1e2228);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.72,
  });

  truckMesh = new THREE.Mesh(geo, mat);
  truckMesh.castShadow = true;
  truckMesh.receiveShadow = true;

  truckGroup = new THREE.Group();
  truckGroup.name = 'arrivalTruck';
  truckGroup.visible = false;
  truckGroup.add(truckMesh);
  scene.add(truckGroup);
}

function buildSparkles(scene: THREE.Scene): void {
  const geo = new THREE.OctahedronGeometry(0.2, 0);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  sparkleMesh = new THREE.InstancedMesh(geo, mat, ARRIVAL.sparkleCount);
  sparkleMesh.name = 'arrivalSparkles';
  sparkleMesh.visible = false;
  sparkleMesh.frustumCulled = false;

  const c = new THREE.Color();
  for (let i = 0; i < ARRIVAL.sparkleCount; i++) {
    c.setHex(SPARKLE_COLORS[i % SPARKLE_COLORS.length]);
    sparkleMesh.setColorAt(i, c);
  }
  if (sparkleMesh.instanceColor) sparkleMesh.instanceColor.needsUpdate = true;
  scene.add(sparkleMesh);
}

function buildBannerSign(scene: THREE.Scene): void {
  signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 128;
  signCtx = signCanvas.getContext('2d')!;

  signTexture = new THREE.CanvasTexture(signCanvas);
  signTexture.colorSpace = THREE.SRGBColorSpace;
  signTexture.anisotropy = 4;

  const geo = new THREE.PlaneGeometry(5.4, 1.35);
  const mat = new THREE.MeshStandardMaterial({
    map: signTexture,
    emissiveMap: signTexture,
    emissive: 0xffffff,
    emissiveIntensity: 0.35,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });

  signMesh = new THREE.Mesh(geo, mat);
  signMesh.name = 'arrivalBannerSign';
  signMesh.visible = false;
  scene.add(signMesh);
}

function updateSignText(repoName: string): void {
  if (!signCtx || !signTexture || !signCanvas || lastSignName === repoName) return;
  lastSignName = repoName;

  const w = signCanvas.width;
  const h = signCanvas.height;
  const g = signCtx;

  g.fillStyle = '#1b2b3a';
  g.fillRect(0, 0, w, h);

  g.strokeStyle = '#ffd166';
  g.lineWidth = 8;
  g.strokeRect(6, 6, w - 12, h - 12);

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffd166';
  g.font = '700 22px system-ui, -apple-system, Segoe UI, sans-serif';
  g.fillText('NEW RESIDENT', w / 2, h * 0.31, w - 40);

  g.fillStyle = '#ffffff';
  g.font = '700 34px system-ui, -apple-system, Segoe UI, sans-serif';
  const label = `New resident: ${repoName}`;
  g.fillText(label, w / 2, h * 0.67, w - 44);

  signTexture.needsUpdate = true;
}

function setupTruckRoute(house: HouseInfo): void {
  const cx = DISTRICTS.repos.x;
  const cz = DISTRICTS.repos.z;
  const isRow0 = Math.abs(house.z - cz) < 20;

  // Route enters Repository Town from the south avenue (60, 84) along paved roads
  waypoints[0].x = cx;
  waypoints[0].z = cz + 84;

  if (isRow0) {
    waypoints[1].x = cx;
    waypoints[1].z = cz;
    waypoints[2].x = house.x;
    waypoints[2].z = cz;
    waypoints[3].x = house.x;
    waypoints[3].z = cz + (house.z < cz ? -2.1 : 2.1);
    waypointCount = 4;

    departStartX = waypoints[3].x;
    departStartZ = waypoints[3].z;
    departEndX = cx + (house.x >= cx ? 68 : -68);
    departEndZ = cz;
    departYaw = Math.atan2(departEndX - departStartX, departEndZ - departStartZ);
  } else {
    waypoints[1].x = cx;
    waypoints[1].z = house.z;
    waypoints[2].x = cx + (house.x > cx ? 2.1 : -2.1);
    waypoints[2].z = house.z;
    waypointCount = 3;

    departStartX = waypoints[2].x;
    departStartZ = waypoints[2].z;
    departEndX = cx;
    departEndZ = house.z > cz ? cz + 88 : cz - 88;
    departYaw = Math.atan2(departEndX - departStartX, departEndZ - departStartZ);
  }

  totalPathLen = 0;
  for (let i = 0; i < waypointCount - 1; i++) {
    const len = Math.hypot(waypoints[i + 1].x - waypoints[i].x, waypoints[i + 1].z - waypoints[i].z);
    segLengths[i] = len;
    totalPathLen += len;
  }
}

function initSparkles(house: HouseInfo): void {
  const rng = createRng(house.repo.id ^ 0x5f3759df);
  for (let i = 0; i < ARRIVAL.sparkleCount; i++) {
    const angle = rng() * Math.PI * 2;
    const speed = 2.2 + rng() * 4.2;
    sparklePos[i * 3 + 0] = house.x + (rng() - 0.5) * 2.4;
    sparklePos[i * 3 + 1] = house.y + 1.4 + rng() * 2.4;
    sparklePos[i * 3 + 2] = house.z + (rng() - 0.5) * 2.4;

    sparkleVel[i * 3 + 0] = Math.cos(angle) * speed;
    sparkleVel[i * 3 + 1] = 3.5 + rng() * 4.5;
    sparkleVel[i * 3 + 2] = Math.sin(angle) * speed;
    sparklePhase[i] = rng() * Math.PI * 2;
  }
}

function startArrival(house: HouseInfo): void {
  activeHouse = house;
  phase = 'truck';
  phaseTime = 0;
  activeScale = 0.001;

  setupTruckRoute(house);
  initSparkles(house);
  updateSignText(house.repo.name);

  if (truckGroup) {
    truckGroup.visible = true;
    truckGroup.position.set(waypoints[0].x, house.y, waypoints[0].z);
    truckGroup.rotation.set(0, Math.PI, 0);
  }
  if (sparkleMesh) sparkleMesh.visible = false;
  if (signMesh) signMesh.visible = false;
}

function triggerRandomArrival(): void {
  const houses = getHouses();
  if (houses.length === 0) return;

  let pickIdx = Math.floor(Math.random() * houses.length);
  if (houses.length > 1 && activeHouse && houses[pickIdx].lotId === activeHouse.lotId) {
    pickIdx = (pickIdx + 1) % houses.length;
  }
  startArrival(houses[pickIdx]);
}

function readLastVisitMs(): number | null {
  try {
    const raw = window.localStorage.getItem(ARRIVAL.storageKey);
    if (!raw) return null;
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? ms : null;
  } catch {
    return null;
  }
}

function writeLastVisitNow(): void {
  try {
    window.localStorage.setItem(ARRIVAL.storageKey, new Date().toISOString());
  } catch {
    // Storage unavailable (private mode / sandboxed iframe): ignore safely.
  }
}

function findInitialNewHouse(houses: HouseInfo[]): HouseInfo | null {
  const nowMs = Date.now();
  const recentCutoffMs = nowMs - ARRIVAL.recentDays * 86_400_000;
  const lastVisitMs = readLastVisitMs();
  writeLastVisitNow();

  let newest: HouseInfo | null = null;
  let newestMs = -Infinity;

  for (let i = 0; i < houses.length; i++) {
    const h = houses[i];
    const createdMs = Date.parse(h.repo.createdAt);
    if (!Number.isFinite(createdMs)) continue;

    const isRecent = createdMs >= recentCutoffMs;
    const isSinceLastVisit = lastVisitMs !== null && createdMs > lastVisitMs;
    if ((isRecent || isSinceLastVisit) && createdMs >= newestMs) {
      newestMs = createdMs;
      newest = h;
    }
  }
  return newest;
}

export function init(c: Context): void {
  ctx = c;
  buildTruck(ctx.scene);
  buildSparkles(ctx.scene);
  buildBannerSign(ctx.scene);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyN' && !e.repeat) {
      triggerRandomArrival();
    }
  });

  const initialHouse = findInitialNewHouse(getHouses());
  if (initialHouse) {
    startArrival(initialHouse);
  }
}

function updateTruckAlongRoute(progress: number): void {
  if (!truckGroup || !activeHouse || totalPathLen <= 0.01) return;

  const targetDist = easeInOut(Math.min(1, Math.max(0, progress))) * totalPathLen;
  let accum = 0;
  let segIdx = 0;
  while (segIdx < waypointCount - 2 && accum + segLengths[segIdx] < targetDist) {
    accum += segLengths[segIdx];
    segIdx++;
  }

  const len = Math.max(0.001, segLengths[segIdx]);
  const localT = Math.min(1, Math.max(0, (targetDist - accum) / len));
  const a = waypoints[segIdx];
  const b = waypoints[segIdx + 1];

  const x = a.x + (b.x - a.x) * localT;
  const z = a.z + (b.z - a.z) * localT;
  const bounce = Math.sin(progress * Math.PI * 16) * 0.025 * (1 - progress * 0.7);

  truckGroup.position.set(x, activeHouse.y + Math.max(0, bounce), z);
  truckGroup.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z), 0);
}

function updateSparkles(dt: number, elapsed: number): void {
  if (!sparkleMesh) return;
  const norm = elapsed / ARRIVAL.sparkleDuration;
  if (norm >= 1) {
    sparkleMesh.visible = false;
    return;
  }

  sparkleMesh.visible = true;
  const scale = Math.max(0, 1 - norm * norm);

  for (let i = 0; i < ARRIVAL.sparkleCount; i++) {
    sparkleVel[i * 3 + 1] -= 7.5 * dt;
    sparklePos[i * 3 + 0] += sparkleVel[i * 3 + 0] * dt;
    sparklePos[i * 3 + 1] += sparkleVel[i * 3 + 1] * dt;
    sparklePos[i * 3 + 2] += sparkleVel[i * 3 + 2] * dt;

    dummy.position.set(sparklePos[i * 3], Math.max(0.1, sparklePos[i * 3 + 1]), sparklePos[i * 3 + 2]);
    dummy.rotation.set(elapsed * 4 + sparklePhase[i], elapsed * 5, 0);
    dummy.scale.setScalar(scale * (0.7 + 0.5 * Math.sin(elapsed * 12 + sparklePhase[i])));
    dummy.updateMatrix();
    sparkleMesh.setMatrixAt(i, dummy.matrix);
  }
  sparkleMesh.instanceMatrix.needsUpdate = true;
}

export function update(dt: number): void {
  if (!ctx || !activeHouse || phase === 'idle') return;
  phaseTime += dt;

  if (phase === 'truck') {
    const p = Math.min(1, phaseTime / ARRIVAL.truckDuration);
    updateTruckAlongRoute(p);
    activeScale = 0.001;

    if (p >= 1) {
      phase = 'grow';
      phaseTime = 0;
    }
    return;
  }

  if (phase === 'grow') {
    const p = Math.min(1, phaseTime / ARRIVAL.growDuration);
    activeScale = Math.max(0.001, easeOutBack(p));

    if (p >= 1) {
      activeScale = 1;
      phase = 'celebrate';
      phaseTime = 0;
      if (signMesh) {
        const tierHeight = activeHouse.tier === 'large' ? 11.4 : activeHouse.tier === 'medium' ? 8.8 : 6.4;
        signMesh.position.set(activeHouse.x, activeHouse.y + tierHeight, activeHouse.z);
        signMesh.rotation.set(0, activeHouse.rotationY, 0);
        signMesh.visible = true;
      }
    }
    return;
  }

  if (phase === 'celebrate') {
    updateSparkles(dt, phaseTime);

    // Gently bob the "New resident" sign
    if (signMesh && signMesh.visible) {
      const baseH = activeHouse.tier === 'large' ? 11.4 : activeHouse.tier === 'medium' ? 8.8 : 6.4;
      signMesh.position.y = activeHouse.y + baseH + Math.sin(phaseTime * 2.5) * 0.14;
    }

    // Drive truck smoothly away down the avenue
    if (truckGroup && truckGroup.visible) {
      const driveT = Math.min(1, phaseTime / 2.2);
      const eased = driveT * driveT;
      truckGroup.position.set(
        departStartX + (departEndX - departStartX) * eased,
        activeHouse.y,
        departStartZ + (departEndZ - departStartZ) * eased,
      );
      truckGroup.rotation.set(0, departYaw, 0);
      if (driveT >= 1) truckGroup.visible = false;
    }

    if (phaseTime >= ARRIVAL.signDuration) {
      if (signMesh) signMesh.visible = false;
      if (sparkleMesh) sparkleMesh.visible = false;
      if (truckGroup) truckGroup.visible = false;
      phase = 'idle';
      activeHouse = null;
    }
  }
}
