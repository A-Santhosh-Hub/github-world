/**
 * Roads: ring road, spokes from Arrival Gate to every district, sidewalks,
 * road markings, and instanced street lamp posts.
 */
import * as THREE from 'three';
import type { Context } from '../core/context';
import { DISTRICTS, ROADS } from '../core/config';

export interface RoadSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  length: number;
  dirX: number;
  dirZ: number;
  /** Minimum AABB bounds (padded) for quick distance reject. */
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface RoadNode {
  id: string;
  x: number;
  z: number;
  angles: number[];
}

const NODE_COORDS: Record<string, readonly [number, number]> = {
  arrival: [DISTRICTS.arrival.x, DISTRICTS.arrival.z],
  gateHub: [0, 134],
  profile: [DISTRICTS.profile.x, DISTRICTS.profile.z],
  gallery: [DISTRICTS.gallery.x, DISTRICTS.gallery.z],
  plaza: [DISTRICTS.plaza.x, DISTRICTS.plaza.z],
  westJunction: [-62.6, 0],
  reposSouth: [DISTRICTS.repos.x, 74],
  reposCenter: [DISTRICTS.repos.x, DISTRICTS.repos.z],
  reposNorth: [DISTRICTS.repos.x, -74],
  reposWest: [-16, 0],
  reposEast: [135, 0],
  eastRingSouth: [148, 72],
  eastRingMid: [148, 0],
};

const EDGE_PAIRS: readonly [string, string][] = [
  // Arrival Gate plaza through the welcome arch to the central hub
  ['arrival', 'gateHub'],
  // Spokes radiating from the Arrival Gate hub to every district
  ['gateHub', 'profile'],
  ['gateHub', 'westJunction'],
  ['westJunction', 'gallery'],
  ['gateHub', 'reposSouth'],
  ['gateHub', 'eastRingSouth'],
  // Outer ring road loop connecting districts around the perimeter
  ['profile', 'gallery'],
  ['gallery', 'plaza'],
  ['plaza', 'eastRingMid'],
  ['eastRingMid', 'eastRingSouth'],
  // Repository Town avenues and connections
  ['reposSouth', 'reposCenter'],
  ['reposCenter', 'reposNorth'],
  ['reposNorth', 'plaza'],
  ['westJunction', 'reposWest'],
  ['reposWest', 'reposCenter'],
  ['reposCenter', 'reposEast'],
  ['reposEast', 'eastRingMid'],
];

const nodes: RoadNode[] = [];
const segments: RoadSegment[] = [];
let builtGraph = false;

let lampBulbMaterial: THREE.MeshStandardMaterial | null = null;

function ensureGraph(): void {
  if (builtGraph) return;
  builtGraph = true;

  const nodeMap = new Map<string, RoadNode>();
  for (const [id, [x, z]] of Object.entries(NODE_COORDS)) {
    const node: RoadNode = { id, x, z, angles: [] };
    nodeMap.set(id, node);
    nodes.push(node);
  }

  const pad = ROADS.halfWidth + ROADS.sidewalkWidth + ROADS.terrainBlendWidth + 2;

  for (const [aId, bId] of EDGE_PAIRS) {
    const a = nodeMap.get(aId);
    const b = nodeMap.get(bId);
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.01) continue;
    const dirX = dx / length;
    const dirZ = dz / length;

    a.angles.push(Math.atan2(dz, dx));
    b.angles.push(Math.atan2(-dz, -dx));

    segments.push({
      ax: a.x,
      az: a.z,
      bx: b.x,
      bz: b.z,
      length,
      dirX,
      dirZ,
      minX: Math.min(a.x, b.x) - pad,
      maxX: Math.max(a.x, b.x) + pad,
      minZ: Math.min(a.z, b.z) - pad,
      maxZ: Math.max(a.z, b.z) + pad,
    });
  }

  for (const n of nodes) {
    n.angles.sort((u, v) => u - v);
  }
}

/** Returns the minimum Euclidean distance from world (x, z) to any road centerline. */
export function getDistanceToRoad(x: number, z: number): number {
  ensureGraph();
  let minSq = Infinity;

  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
    const vx = x - s.ax;
    const vz = z - s.az;
    const proj = Math.max(0, Math.min(s.length, vx * s.dirX + vz * s.dirZ));
    const px = s.ax + s.dirX * proj;
    const pz = s.az + s.dirZ * proj;
    const dx = x - px;
    const dz = z - pz;
    const sq = dx * dx + dz * dz;
    if (sq < minSq) minSq = sq;
  }

  // Also check nodes directly in case AABB was slightly outside for an endpoint
  if (minSq === Infinity) {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const dx = x - n.x;
      const dz = z - n.z;
      const sq = dx * dx + dz * dz;
      if (sq < minSq) minSq = sq;
    }
  }

  return Math.sqrt(minSq);
}

export function getRoadSegments(): readonly RoadSegment[] {
  ensureGraph();
  return segments;
}

/** Sets emissive intensity of all street lamp bulbs (driven by world/sky at night). */
export function setLampGlow(intensity: number): void {
  if (lampBulbMaterial) {
    lampBulbMaterial.emissiveIntensity = intensity;
  }
}

interface MeshBuilder {
  positions: number[];
  normals: number[];
  indices: number[];
}

function pushQuad(
  b: MeshBuilder,
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
  x2: number, y2: number, z2: number,
  x3: number, y3: number, z3: number,
  nx: number, ny: number, nz: number,
): void {
  const base = b.positions.length / 3;
  b.positions.push(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3);
  b.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);

  // Ensure CCW winding matches intended normal (nx, ny, nz)
  const ux = x1 - x0;
  const uy = y1 - y0;
  const uz = z1 - z0;
  const vx = x2 - x0;
  const vy = y2 - y0;
  const vz = z2 - z0;
  const cx = uy * vz - uz * vy;
  const cy = uz * vx - ux * vz;
  const cz = ux * vy - uy * vx;

  if (cx * nx + cy * ny + cz * nz >= 0) {
    b.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  } else {
    b.indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
}

function pushTri(
  b: MeshBuilder,
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
  x2: number, y2: number, z2: number,
  nx: number, ny: number, nz: number,
): void {
  const base = b.positions.length / 3;
  b.positions.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);
  b.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);

  const ux = x1 - x0;
  const uy = y1 - y0;
  const uz = z1 - z0;
  const vx = x2 - x0;
  const vy = y2 - y0;
  const vz = z2 - z0;
  const cx = uy * vz - uz * vy;
  const cy = uz * vx - ux * vz;
  const cz = ux * vy - uy * vx;

  if (cx * nx + cy * ny + cz * nz >= 0) {
    b.indices.push(base, base + 1, base + 2);
  } else {
    b.indices.push(base, base + 2, base + 1);
  }
}

function buildGeometry(b: MeshBuilder): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
  geo.setIndex(b.indices);
  return geo;
}

/** Minimum distance from (x, z) to any road segment OTHER than skipSegIdx. */
function getDistanceToOtherRoad(x: number, z: number, skipSegIdx: number): number {
  let minSq = Infinity;
  for (let i = 0; i < segments.length; i++) {
    if (i === skipSegIdx) continue;
    const s = segments[i];
    if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
    const vx = x - s.ax;
    const vz = z - s.az;
    const proj = Math.max(0, Math.min(s.length, vx * s.dirX + vz * s.dirZ));
    const px = s.ax + s.dirX * proj;
    const pz = s.az + s.dirZ * proj;
    const dx = x - px;
    const dz = z - pz;
    const sq = dx * dx + dz * dz;
    if (sq < minSq) minSq = sq;
  }
  return Math.sqrt(minSq);
}

/**
 * Builds one merged BufferGeometry for all road asphalt surfaces and one for all sidewalks,
 * avoiding coplanar overlap at intersections and clipping sidewalks where spokes fork.
 */
function createRoadAndSidewalkMeshes(scene: THREE.Scene): void {
  const roadB: MeshBuilder = { positions: [], normals: [], indices: [] };
  const sideB: MeshBuilder = { positions: [], normals: [], indices: [] };

  const hw = ROADS.halfWidth;
  const sw = ROADS.sidewalkWidth;
  const rHub = ROADS.hubRadius;
  const rTop = ROADS.surfaceY;
  const sTop = ROADS.sidewalkY;
  const bot = -0.1;

  // Compute chord distance where a road edge meets the circular hub perimeter
  const chordDist = Math.sqrt(rHub * rHub - hw * hw);
  const sideStart = rHub;
  const sliceLen = 2.0;

  // 1. Road segment strips (trimmed cleanly to hub perimeter chord so zero coplanar overlap)
  for (let sIdx = 0; sIdx < segments.length; sIdx++) {
    const s = segments[sIdx];
    if (s.length <= chordDist * 2 + 0.5) continue;
    const rx = -s.dirZ;
    const rz = s.dirX;

    const ax = s.ax + s.dirX * chordDist;
    const az = s.az + s.dirZ * chordDist;
    const bx = s.bx - s.dirX * chordDist;
    const bz = s.bz - s.dirZ * chordDist;

    // Top asphalt quad
    const aLx = ax - rx * hw;
    const aLz = az - rz * hw;
    const aRx = ax + rx * hw;
    const aRz = az + rz * hw;
    const bLx = bx - rx * hw;
    const bLz = bz - rz * hw;
    const bRx = bx + rx * hw;
    const bRz = bz + rz * hw;

    pushQuad(roadB, aLx, rTop, aLz, bLx, rTop, bLz, bRx, rTop, bRz, aRx, rTop, aRz, 0, 1, 0);

    // Sidewalks flanking both sides, sliced so we never draw sidewalk across an adjacent forked road
    const usableLen = s.length - sideStart * 2;
    if (usableLen <= 0.5) continue;
    const steps = Math.max(1, Math.ceil(usableLen / sliceLen));
    const stepD = usableLen / steps;

    for (const side of [-1, 1] as const) {
      const innerOff = hw * side;
      const outerOff = (hw + sw) * side;
      const midOff = (hw + sw * 0.5) * side;

      for (let k = 0; k < steps; k++) {
        const d0 = sideStart + k * stepD;
        const d1 = sideStart + (k + 1) * stepD;
        const dMid = (d0 + d1) * 0.5;

        const mx = s.ax + s.dirX * dMid + rx * midOff;
        const mz = s.az + s.dirZ * dMid + rz * midOff;
        const ixMid = s.ax + s.dirX * dMid + rx * innerOff;
        const izMid = s.az + s.dirZ * dMid + rz * innerOff;

        // Skip slice if it enters another road's carriageway or any intersection hub
        if (
          getDistanceToOtherRoad(mx, mz, sIdx) < hw + 0.15 ||
          getDistanceToOtherRoad(ixMid, izMid, sIdx) < hw + 0.05
        ) {
          continue;
        }
        let inHub = false;
        for (let ni = 0; ni < nodes.length; ni++) {
          if (Math.hypot(mx - nodes[ni].x, mz - nodes[ni].z) < rHub + 0.1) {
            inHub = true;
            break;
          }
        }
        if (inHub) continue;

        const sax = s.ax + s.dirX * d0;
        const saz = s.az + s.dirZ * d0;
        const sbx = s.ax + s.dirX * d1;
        const sbz = s.az + s.dirZ * d1;

        const iAx = sax + rx * innerOff;
        const iAz = saz + rz * innerOff;
        const oAx = sax + rx * outerOff;
        const oAz = saz + rz * outerOff;
        const iBx = sbx + rx * innerOff;
        const iBz = sbz + rz * innerOff;
        const oBx = sbx + rx * outerOff;
        const oBz = sbz + rz * outerOff;

        pushQuad(sideB, iAx, sTop, iAz, iBx, sTop, iBz, oBx, sTop, oBz, oAx, sTop, oAz, 0, 1, 0);
        // Inner curb vertical wall facing road
        pushQuad(sideB, iAx, bot, iAz, iBx, bot, iBz, iBx, sTop, iBz, iAx, sTop, iAz, -rx * side, 0, -rz * side);
        // Outer curb vertical wall facing terrain
        pushQuad(sideB, oAx, bot, oAz, oBx, bot, oBz, oBx, sTop, oBz, oAx, sTop, oAz, rx * side, 0, rz * side);
      }
    }
  }

  // 2. Circular intersection hubs + sidewalk corner rings between incident roads
  const hubSegs = 48;
  for (const n of nodes) {
    // Asphalt disc
    for (let i = 0; i < hubSegs; i++) {
      const a0 = (i / hubSegs) * Math.PI * 2;
      const a1 = ((i + 1) / hubSegs) * Math.PI * 2;
      const x0 = n.x + Math.cos(a0) * rHub;
      const z0 = n.z + Math.sin(a0) * rHub;
      const x1 = n.x + Math.cos(a1) * rHub;
      const z1 = n.z + Math.sin(a1) * rHub;
      pushTri(roadB, n.x, rTop, n.z, x1, rTop, z1, x0, rTop, z0, 0, 1, 0);
    }

    // Sidewalk annular arcs in gaps between incident road corridors
    const rOut = rHub + sw;
    const clearAngle = Math.asin(Math.min(0.95, hw / rHub)) + 0.04;
    const arcSteps = 48;
    for (let i = 0; i < arcSteps; i++) {
      const a0 = (i / arcSteps) * Math.PI * 2 - Math.PI;
      const a1 = ((i + 1) / arcSteps) * Math.PI * 2 - Math.PI;
      const aMid = (a0 + a1) * 0.5;

      let blocked = false;
      for (const ang of n.angles) {
        let diff = aMid - ang;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) < clearAngle) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      const cMid = Math.cos(aMid);
      const sMid = Math.sin(aMid);
      const arcMidX = n.x + cMid * (rHub + sw * 0.5);
      const arcMidZ = n.z + sMid * (rHub + sw * 0.5);
      if (getDistanceToRoad(arcMidX, arcMidZ) < hw + 0.1) continue;

      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);

      const ix0 = n.x + c0 * rHub;
      const iz0 = n.z + s0 * rHub;
      const ox0 = n.x + c0 * rOut;
      const oz0 = n.z + s0 * rOut;
      const ix1 = n.x + c1 * rHub;
      const iz1 = n.z + s1 * rHub;
      const ox1 = n.x + c1 * rOut;
      const oz1 = n.z + s1 * rOut;

      pushQuad(sideB, ix0, sTop, iz0, ox0, sTop, oz0, ox1, sTop, oz1, ix1, sTop, iz1, 0, 1, 0);
      // Inner & outer curb rims
      pushQuad(sideB, ix1, bot, iz1, ix0, bot, iz0, ix0, sTop, iz0, ix1, sTop, iz1, -c0, 0, -s0);
      pushQuad(sideB, ox0, bot, oz0, ox1, bot, oz1, ox1, sTop, oz1, ox0, sTop, oz0, c0, 0, s0);
    }
  }

  const roadMesh = new THREE.Mesh(
    buildGeometry(roadB),
    new THREE.MeshStandardMaterial({
      color: 0x3a4048,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );
  roadMesh.name = 'roads';
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  const sideMesh = new THREE.Mesh(
    buildGeometry(sideB),
    new THREE.MeshStandardMaterial({
      color: 0xc2bcb0,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );
  sideMesh.name = 'sidewalks';
  sideMesh.receiveShadow = true;
  scene.add(sideMesh);
}

/** Instanced dashed centerline stripes along every road segment. */
function createRoadMarkings(scene: THREE.Scene): void {
  const dashTransforms: { x: number; z: number; rotY: number }[] = [];
  const margin = ROADS.hubRadius + 2.5;
  const step = 6.0;

  for (const s of segments) {
    if (s.length <= margin * 2 + 2) continue;
    const rotY = Math.atan2(s.dirX, s.dirZ);
    for (let d = margin + 1.5; d <= s.length - margin - 1.5; d += step) {
      dashTransforms.push({
        x: s.ax + s.dirX * d,
        z: s.az + s.dirZ * d,
        rotY,
      });
    }
  }

  if (dashTransforms.length === 0) return;

  const dashGeo = new THREE.BoxGeometry(0.18, 0.012, 2.4);
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0xeae2cc,
    roughness: 0.85,
  });

  const mesh = new THREE.InstancedMesh(dashGeo, dashMat, dashTransforms.length);
  mesh.name = 'roadMarkings';
  mesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < dashTransforms.length; i++) {
    const t = dashTransforms[i];
    dummy.position.set(t.x, ROADS.surfaceY + 0.008, t.z);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  scene.add(mesh);
}

function mergeSimpleGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const p of parts) {
    totalVerts += p.attributes.position.count;
    totalIdx += p.index ? p.index.count : p.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;

  for (const p of parts) {
    const pos = p.attributes.position;
    const norm = p.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      positions[(vOffset + i) * 3] = pos.getX(i);
      positions[(vOffset + i) * 3 + 1] = pos.getY(i);
      positions[(vOffset + i) * 3 + 2] = pos.getZ(i);
      normals[(vOffset + i) * 3] = norm.getX(i);
      normals[(vOffset + i) * 3 + 1] = norm.getY(i);
      normals[(vOffset + i) * 3 + 2] = norm.getZ(i);
    }

    if (p.index) {
      for (let i = 0; i < p.index.count; i++) {
        indices[iOffset++] = p.index.getX(i) + vOffset;
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOffset++] = vOffset + i;
      }
    }
    vOffset += pos.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

/** Instanced street lamp posts along the sidewalks of every road. */
function createLampPosts(scene: THREE.Scene): void {
  const placements: { x: number; z: number; rotY: number }[] = [];
  const margin = ROADS.hubRadius + 5.5;
  const sideOffset = ROADS.halfWidth + ROADS.sidewalkWidth * 0.6;
  const minClearanceFromNodes = ROADS.hubRadius + ROADS.sidewalkWidth + 2.5;
  const minSpacingBetweenLamps = 11;

  for (let sIdx = 0; sIdx < segments.length; sIdx++) {
    const s = segments[sIdx];
    if (s.length <= margin * 2) continue;

    const rx = -s.dirZ;
    const rz = s.dirX;
    let stepIdx = 0;

    for (let d = margin; d <= s.length - margin; d += ROADS.lampSpacing) {
      const side = (stepIdx + sIdx) % 2 === 0 ? 1 : -1;
      stepIdx++;

      const lx = s.ax + s.dirX * d + rx * sideOffset * side;
      const lz = s.az + s.dirZ * d + rz * sideOffset * side;

      // Avoid placing lamps inside nearby road junctions, Arrival Gate arch, or other road carriageways
      if (Math.hypot(lx - 0, lz - 143) < 9.5) continue;
      let clear = true;
      for (const n of nodes) {
        if (Math.hypot(lx - n.x, lz - n.z) < minClearanceFromNodes) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;

      if (getDistanceToRoad(lx, lz) < ROADS.halfWidth + 0.6) continue;

      // Avoid duplicate lamps close to one another at angled forks
      let tooClose = false;
      for (const p of placements) {
        if (Math.hypot(lx - p.x, lz - p.z) < minSpacingBetweenLamps) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      // Face inward toward the road centerline (+Z in local lamp space points to road)
      const inwardX = -rx * side;
      const inwardZ = -rz * side;
      const rotY = Math.atan2(inwardX, inwardZ);
      placements.push({ x: lx, z: lz, rotY });
    }
  }

  if (placements.length === 0) return;

  // Build merged pole geometry (base + vertical post + horizontal arm + lantern cap)
  const baseGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.35, 8);
  baseGeo.translate(0, 0.14, 0);

  const postGeo = new THREE.CylinderGeometry(0.08, 0.12, 4.4, 8);
  postGeo.translate(0, 2.35, 0);

  const armGeo = new THREE.BoxGeometry(0.1, 0.1, 1.15);
  armGeo.translate(0, 4.5, 0.52);

  const capGeo = new THREE.ConeGeometry(0.28, 0.22, 6);
  capGeo.translate(0, 4.45, 1.05);

  const poleGeo = mergeSimpleGeometries([baseGeo, postGeo, armGeo, capGeo]);
  baseGeo.dispose();
  postGeo.dispose();
  armGeo.dispose();
  capGeo.dispose();

  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x2c3440,
    roughness: 0.55,
    metalness: 0.45,
  });

  const bulbGeo = new THREE.CylinderGeometry(0.16, 0.12, 0.28, 6);
  bulbGeo.translate(0, 4.22, 1.05);

  lampBulbMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff0c2,
    emissive: 0xffb347,
    emissiveIntensity: 0,
    roughness: 0.3,
  });

  const poles = new THREE.InstancedMesh(poleGeo, poleMat, placements.length);
  poles.name = 'lampPoles';
  poles.castShadow = true;

  const bulbs = new THREE.InstancedMesh(bulbGeo, lampBulbMaterial, placements.length);
  bulbs.name = 'lampBulbs';

  const dummy = new THREE.Object3D();
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    dummy.position.set(p.x, ROADS.sidewalkY - 0.03, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    bulbs.setMatrixAt(i, dummy.matrix);
  }
  poles.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;

  scene.add(poles);
  scene.add(bulbs);
}

export function init(ctx: Context): void {
  ensureGraph();
  createRoadAndSidewalkMeshes(ctx.scene);
  createRoadMarkings(ctx.scene);
  createLampPosts(ctx.scene);
}

export function update(_dt: number): void {
  // Static road geometry; lamp glow is updated by world/sky via setLampGlow().
}
