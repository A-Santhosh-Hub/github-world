/**
 * Districts: lays out the 5 districts from core/config.ts (ground tints, props,
 * canvas-texture signage, Arrival Gate arch, 60 numbered Repository Town lots,
 * roads, and instanced low-poly trees).
 */
import * as THREE from 'three';
import type { Context } from '../core/context';
import { COLLIDERS, DISTRICTS, FOLIAGE, LOTS, ROADS, TERRAIN } from '../core/config';
import { registerCollider } from '../player/colliders';
import * as arrival from './arrival';
import * as houses from './houses';
import { createRng } from './noise';
import * as roads from './roads';
import { getHeightAt } from './terrain';

export interface LotPosition {
  id: number;
  x: number;
  y: number;
  z: number;
  rotationY: number;
}

const cachedLots: LotPosition[] = [];

function computeLotPositions(): LotPosition[] {
  if (cachedLots.length > 0) {
    return cachedLots.map((l) => ({ ...l }));
  }

  const cx = DISTRICTS.repos.x;
  const cz = DISTRICTS.repos.z;
  const offsets = LOTS.offsets;

  const quadrants: readonly { sx: -1 | 1; sz: -1 | 1 }[] = [
    { sx: -1, sz: 1 },  // SW (closest to Arrival Gate)
    { sx: 1, sz: 1 },   // SE
    { sx: -1, sz: -1 }, // NW
    { sx: 1, sz: -1 },  // NE
  ];

  let nextId = 1;
  for (const q of quadrants) {
    for (let row = 0; row < offsets.length; row++) {
      for (let col = 0; col < offsets.length; col++) {
        // Skip the single outermost corner in each quadrant: 4 * 15 = 60 lots
        if (row === offsets.length - 1 && col === offsets.length - 1) continue;

        const x = cx + q.sx * offsets[col];
        const z = cz + q.sz * offsets[row];

        // Row 0 faces the E-W avenue (z = cz); remaining rows face the central N-S avenue (x = cx)
        let rotationY: number;
        if (row === 0) {
          rotationY = q.sz > 0 ? Math.PI : 0;
        } else {
          rotationY = q.sx < 0 ? Math.PI / 2 : -Math.PI / 2;
        }

        cachedLots.push({
          id: nextId++,
          x,
          y: getHeightAt(x, z),
          z,
          rotationY,
        });
      }
    }
  }

  return cachedLots.map((l) => ({ ...l }));
}

/**
 * Returns the deterministic grid of 60 numbered empty lots in Repository Town.
 * Houses will be placed on these lots by another module.
 */
export function getLotPositions(): LotPosition[] {
  return computeLotPositions();
}

function createSignCanvasTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  borderHex: string,
  textHex: string,
  width = 512,
  height = 192,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d')!;

  g.fillStyle = bgHex;
  g.fillRect(0, 0, width, height);

  g.strokeStyle = borderHex;
  g.lineWidth = Math.max(6, Math.round(height * 0.05));
  g.strokeRect(8, 8, width - 16, height - 16);

  g.textAlign = 'center';
  g.textBaseline = 'middle';

  if (subtitle) {
    g.fillStyle = textHex;
    g.font = `700 ${Math.round(height * 0.23)}px system-ui, -apple-system, Segoe UI, sans-serif`;
    g.fillText(title, width / 2, height * 0.39, width - 64);

    g.fillStyle = borderHex;
    g.font = `600 ${Math.round(height * 0.135)}px system-ui, -apple-system, Segoe UI, sans-serif`;
    g.fillText(subtitle, width / 2, height * 0.70, width - 64);
  } else {
    g.fillStyle = textHex;
    g.font = `700 ${Math.round(height * 0.28)}px system-ui, -apple-system, Segoe UI, sans-serif`;
    g.fillText(title, width / 2, height * 0.5, width - 64);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function addDistrictSign(
  scene: THREE.Scene,
  x: number,
  z: number,
  rotY: number,
  title: string,
  subtitle: string,
  accentHex: string,
): void {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const postMat = new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 0.85 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x353b42, roughness: 0.7 });
  const tex = createSignCanvasTexture(title, subtitle, '#f6f1e6', accentHex, '#1f262e');
  const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65 });

  const postGeo = new THREE.BoxGeometry(0.18, 2.7, 0.18);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(-1.35, 1.3, 0);
  leftPost.castShadow = true;
  group.add(leftPost);

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(1.35, 1.3, 0);
  rightPost.castShadow = true;
  group.add(rightPost);

  const board = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 0.14), frameMat);
  board.position.set(0, 2.25, 0);
  board.castShadow = true;
  group.add(board);

  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(3.04, 1.06), faceMat);
  frontFace.position.set(0, 2.25, 0.075);
  group.add(frontFace);

  const backFace = new THREE.Mesh(new THREE.PlaneGeometry(3.04, 1.06), faceMat);
  backFace.position.set(0, 2.25, -0.075);
  backFace.rotation.y = Math.PI;
  group.add(backFace);

  scene.add(group);
}

function addPlazaDisc(scene: THREE.Scene, x: number, z: number, radius: number, color: number, y = 0.008): void {
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius + 0.35, 0.04, 24),
    new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true }),
  );
  disc.position.set(x, y - 0.015, z);
  disc.receiveShadow = true;
  scene.add(disc);
}

function buildArrivalGate(scene: THREE.Scene): void {
  const d = DISTRICTS.arrival;
  addPlazaDisc(scene, d.x, d.z, 21, 0xd8ccb4, 0.008);

  // Welcome Gate Arch spanning the north exit road at (0, 143)
  const arch = new THREE.Group();
  arch.position.set(0, 0, 143);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xded5c3, roughness: 0.82, flatShading: true });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.65, flatShading: true });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xc96a4b, roughness: 0.75, flatShading: true });

  const pillarX = 6.2;
  const plinthGeo = new THREE.BoxGeometry(1.7, 0.9, 1.7);
  const colGeo = new THREE.BoxGeometry(1.15, 5.0, 1.15);
  const capGeo = new THREE.ConeGeometry(1.0, 0.95, 4);

  for (const side of [-1, 1] as const) {
    const px = side * pillarX;
    const plinth = new THREE.Mesh(plinthGeo, stoneMat);
    plinth.position.set(px, 0.4, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    arch.add(plinth);

    const col = new THREE.Mesh(colGeo, stoneMat);
    col.position.set(px, 3.0, 0);
    col.castShadow = true;
    col.receiveShadow = true;
    arch.add(col);

    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(px, 6.0, 0);
    cap.rotation.y = Math.PI / 4;
    cap.castShadow = true;
    arch.add(cap);

    registerCollider({
      type: 'circle',
      x: px,
      z: 143,
      radius: COLLIDERS.gatePillarRadius,
    });
  }

  // Overhead lintel beam
  const beam = new THREE.Mesh(new THREE.BoxGeometry(13.8, 1.85, 1.0), trimMat);
  beam.position.set(0, 5.45, 0);
  beam.castShadow = true;
  beam.receiveShadow = true;
  arch.add(beam);

  const roofRidge = new THREE.Mesh(new THREE.BoxGeometry(14.3, 0.32, 1.3), capMat);
  roofRidge.position.set(0, 6.52, 0);
  roofRidge.castShadow = true;
  arch.add(roofRidge);

  // Welcome banner on both faces (player spawns at +Z looking -Z, so +Z face is seen immediately)
  const welcomeTex = createSignCanvasTexture(
    "Welcome to Santhosh's GitHub City",
    'ARRIVAL GATE  •  WALK ALONG ROADS TO EXPLORE',
    '#fdf7ea',
    '#2f6690',
    '#1b2530',
    1024,
    256,
  );
  const bannerMat = new THREE.MeshStandardMaterial({
    map: welcomeTex,
    emissiveMap: welcomeTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.22,
    roughness: 0.55,
  });

  const frontBanner = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 1.65), bannerMat);
  frontBanner.position.set(0, 5.45, 0.52);
  arch.add(frontBanner);

  const backBanner = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 1.65), bannerMat);
  backBanner.position.set(0, 5.45, -0.52);
  backBanner.rotation.y = Math.PI;
  arch.add(backBanner);

  scene.add(arch);

  // District name sign & directional signpost flanking spawn plaza
  addDistrictSign(scene, -7.8, 152, 0.35, 'Arrival Gate', 'Start Your City Tour', '#2f6690');
  addDistrictSign(scene, 7.8, 152, -0.35, 'City Guide', 'Profile • Gallery • Repos • Plaza', '#c96a4b');

  // Flanking decorative stone bollards
  const bollardGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.85, 6);
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xb8af9e, roughness: 0.85, flatShading: true });
  const bollards = new THREE.InstancedMesh(bollardGeo, bollardMat, 8);
  bollards.castShadow = true;
  bollards.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const bollardPts: [number, number][] = [
    [-9.5, 165], [9.5, 165],
    [-12.5, 158], [12.5, 158],
    [-11.5, 149], [11.5, 149],
    [-6.5, 168], [6.5, 168],
  ];
  for (let i = 0; i < bollardPts.length; i++) {
    dummy.position.set(bollardPts[i][0], 0.4, bollardPts[i][1]);
    dummy.rotation.set(0, i * 0.4, 0);
    dummy.updateMatrix();
    bollards.setMatrixAt(i, dummy.matrix);
  }
  bollards.instanceMatrix.needsUpdate = true;
  scene.add(bollards);
}

function buildProfileQuarter(scene: THREE.Scene): void {
  const d = DISTRICTS.profile;
  addPlazaDisc(scene, d.x, d.z, 26, 0xcda78c, 0.008);
  addDistrictSign(scene, d.x + 11, d.z + 11, -Math.PI * 0.25, 'Profile Quarter', 'About • Skills • Contact', '#b85d3b');

  // Stylized octagonal bio pavilion in the open west quadrant
  const gx = d.x - 16;
  const gz = d.z - 2;
  const gazebo = new THREE.Group();
  gazebo.position.set(gx, 0, gz);

  const baseMat = new THREE.MeshStandardMaterial({ color: 0xd9cfc1, roughness: 0.85, flatShading: true });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5138, roughness: 0.8, flatShading: true });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xc26546, roughness: 0.72, flatShading: true });

  const dais = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.6, 0.35, 8), baseMat);
  dais.position.y = 0.16;
  dais.receiveShadow = true;
  dais.castShadow = true;
  gazebo.add(dais);

  const pillarGeo = new THREE.CylinderGeometry(0.18, 0.22, 3.4, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new THREE.Mesh(pillarGeo, woodMat);
    p.position.set(Math.cos(a) * 4.1, 2.0, Math.sin(a) * 4.1);
    p.castShadow = true;
    gazebo.add(p);
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.4, 2.4, 8), roofMat);
  roof.position.y = 4.9;
  roof.castShadow = true;
  gazebo.add(roof);

  // Center pedestal kiosk inside gazebo
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.3, 0.7), baseMat);
  pedestal.position.y = 0.95;
  pedestal.castShadow = true;
  gazebo.add(pedestal);

  const bioTex = createSignCanvasTexture('Santhosh', 'Full-Stack & 3D Web Dev', '#242b33', '#e08b5f', '#f4f0e8');
  const bioScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.55),
    new THREE.MeshStandardMaterial({ map: bioTex, roughness: 0.4 }),
  );
  bioScreen.position.set(0, 1.65, 0.2);
  bioScreen.rotation.x = -0.45;
  gazebo.add(bioScreen);

  scene.add(gazebo);

  // 4 benches around the plaza
  const benchGeo = new THREE.BoxGeometry(2.4, 0.48, 0.75);
  const benches = new THREE.InstancedMesh(benchGeo, woodMat, 4);
  benches.castShadow = true;
  benches.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const benchSpots: [number, number, number][] = [
    [d.x + 12, d.z - 10, -Math.PI * 0.75],
    [d.x + 15, d.z - 2, -Math.PI * 0.5],
    [d.x - 10, d.z + 15, 0.3],
    [d.x - 15, d.z - 14, Math.PI * 0.75],
  ];
  for (let i = 0; i < benchSpots.length; i++) {
    dummy.position.set(benchSpots[i][0], 0.24, benchSpots[i][1]);
    dummy.rotation.set(0, benchSpots[i][2], 0);
    dummy.updateMatrix();
    benches.setMatrixAt(i, dummy.matrix);
  }
  benches.instanceMatrix.needsUpdate = true;
  scene.add(benches);
}

function buildGalleryDistrict(scene: THREE.Scene): void {
  const d = DISTRICTS.gallery;
  addPlazaDisc(scene, d.x, d.z, 28, 0xbab5ce, 0.008);
  addDistrictSign(scene, d.x + 12, d.z + 14, -Math.PI * 0.2, 'Gallery District', 'Demos • Visuals • Showcases', '#6b5ca5');

  const pedMat = new THREE.MeshStandardMaterial({ color: 0xe3e0eb, roughness: 0.8, flatShading: true });
  const sculpMatA = new THREE.MeshStandardMaterial({ color: 0xe07a5f, roughness: 0.45, metalness: 0.25, flatShading: true });
  const sculpMatB = new THREE.MeshStandardMaterial({ color: 0x3d8b8c, roughness: 0.35, metalness: 0.4, flatShading: true });
  const sculpMatC = new THREE.MeshStandardMaterial({ color: 0xe6b655, roughness: 0.35, metalness: 0.5, flatShading: true });

  // 3 geometric outdoor sculptures in the west & north open quadrants
  const sculptures: { x: number; z: number; kind: 0 | 1 | 2 }[] = [
    { x: d.x - 17, z: d.z - 4, kind: 0 },
    { x: d.x - 12, z: d.z - 18, kind: 1 },
    { x: d.x + 8, z: d.z - 18, kind: 2 },
  ];

  const pedGeo = new THREE.BoxGeometry(2.2, 1.3, 2.2);
  for (const s of sculptures) {
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.set(s.x, 0.65, s.z);
    ped.castShadow = true;
    ped.receiveShadow = true;
    scene.add(ped);

    if (s.kind === 0) {
      const crystal = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 0), sculpMatA);
      crystal.position.set(s.x, 2.55, s.z);
      crystal.rotation.set(0.3, 0.5, 0.2);
      crystal.castShadow = true;
      scene.add(crystal);
    } else if (s.kind === 1) {
      const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.72, 0.22, 32, 6), sculpMatB);
      knot.position.set(s.x, 2.45, s.z);
      knot.castShadow = true;
      scene.add(knot);
    } else {
      const prism = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), sculpMatC);
      prism.position.set(s.x, 2.5, s.z);
      prism.scale.set(0.85, 1.4, 0.85);
      prism.castShadow = true;
      scene.add(prism);
    }
  }

  // 3 outdoor exhibition display boards with procedural art canvases
  const artConfigs: { x: number; z: number; rotY: number; title: string; c1: string; c2: string }[] = [
    { x: d.x - 18, z: d.z + 11, rotY: Math.PI * 0.32, title: 'WebGL Shaders', c1: '#264653', c2: '#e9c46a' },
    { x: d.x + 17, z: d.z - 8, rotY: -Math.PI * 0.35, title: 'Procedural Cities', c1: '#4a4e69', c2: '#f28482' },
    { x: d.x - 2, z: d.z - 22, rotY: 0, title: 'Interactive Tools', c1: '#2a9d8f', c2: '#e76f51' },
  ];

  const easelPostMat = new THREE.MeshStandardMaterial({ color: 0x353b42, roughness: 0.7 });
  for (const a of artConfigs) {
    const tex = createSignCanvasTexture(a.title, 'GALLERY EXHIBIT', a.c1, a.c2, '#ffffff');
    const g = new THREE.Group();
    g.position.set(a.x, 0, a.z);
    g.rotation.y = a.rotY;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 0.16), easelPostMat);
    frame.position.y = 1.9;
    frame.castShadow = true;
    g.add(frame);

    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(3.15, 1.75),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }),
    );
    art.position.set(0, 1.9, 0.09);
    g.add(art);

    const legGeo = new THREE.BoxGeometry(0.16, 1.2, 0.16);
    const l1 = new THREE.Mesh(legGeo, easelPostMat);
    l1.position.set(-1.3, 0.6, 0);
    g.add(l1);
    const l2 = new THREE.Mesh(legGeo, easelPostMat);
    l2.position.set(1.3, 0.6, 0);
    g.add(l2);

    scene.add(g);
  }
}

function buildPortfolioPlaza(scene: THREE.Scene): void {
  const d = DISTRICTS.plaza;
  addPlazaDisc(scene, d.x, d.z, 28, 0xe2d5b7, 0.008);
  addDistrictSign(scene, d.x - 13, d.z + 13, Math.PI * 0.25, 'Portfolio Plaza', 'Featured Work & Links', '#c48f2d');

  // Grand Beacon Spire Monument in the north open quadrant
  const mx = d.x + 6;
  const mz = d.z - 20;
  const monument = new THREE.Group();
  monument.position.set(mx, 0, mz);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xebe3d0, roughness: 0.8, flatShading: true });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf0be4d,
    roughness: 0.3,
    metalness: 0.65,
    flatShading: true,
  });

  const step1 = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.6, 0.4, 8), stoneMat);
  step1.position.y = 0.2;
  step1.receiveShadow = true;
  step1.castShadow = true;
  monument.add(step1);

  const step2 = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.4, 8), stoneMat);
  step2.position.y = 0.6;
  step2.receiveShadow = true;
  step2.castShadow = true;
  monument.add(step2);

  const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.15, 7.2, 4), stoneMat);
  obelisk.position.y = 4.2;
  obelisk.rotation.y = Math.PI / 4;
  obelisk.castShadow = true;
  monument.add(obelisk);

  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), goldMat);
  star.position.y = 8.7;
  star.castShadow = true;
  monument.add(star);

  // 4 flanking ornamental columns
  const colGeo = new THREE.CylinderGeometry(0.32, 0.4, 3.2, 8);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const col = new THREE.Mesh(colGeo, stoneMat);
    col.position.set(Math.cos(ang) * 4.8, 1.8, Math.sin(ang) * 4.8);
    col.castShadow = true;
    monument.add(col);
  }

  scene.add(monument);
}

/**
 * Builds Repository Town's central plaza, district sign, and the 60 numbered empty lots
 * using instanced pads/stakes + 1 merged UV-atlas plaque mesh (4 draw calls total).
 */
function buildRepositoryTown(scene: THREE.Scene): void {
  const d = DISTRICTS.repos;
  addPlazaDisc(scene, d.x, d.z, 13.5, 0xb5bdc4, 0.008);
  addDistrictSign(scene, d.x - 10.5, d.z + 73, 0, 'Repository Town', '60 House Lots • One Per Repo', '#3a7d5c');

  const lots = computeLotPositions();
  if (lots.length === 0) return;

  // 1. Instanced lot ground pads
  const padGeo = new THREE.BoxGeometry(LOTS.size, 0.03, LOTS.size);
  const padMat = new THREE.MeshStandardMaterial({ color: 0xc8cfd4, roughness: 0.92 });
  const pads = new THREE.InstancedMesh(padGeo, padMat, lots.length);
  pads.name = 'lotPads';
  pads.receiveShadow = true;

  // 2. Instanced corner stakes (4 per lot)
  const stakeGeo = new THREE.BoxGeometry(0.18, 0.42, 0.18);
  const stakeMat = new THREE.MeshStandardMaterial({ color: 0xd49246, roughness: 0.75 });
  const stakes = new THREE.InstancedMesh(stakeGeo, stakeMat, lots.length * 4);
  stakes.name = 'lotStakes';
  stakes.castShadow = true;

  // 3. Instanced plaque posts
  const postGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.75, 6);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.7 });
  const posts = new THREE.InstancedMesh(postGeo, postMat, lots.length);
  posts.castShadow = true;

  // 4. Merged UV-atlas geometry for all 60 numbered lot plaques (#01..#60)
  const atlasSize = 1024;
  const grid = 8;
  const cell = atlasSize / grid;
  const canvas = document.createElement('canvas');
  canvas.width = atlasSize;
  canvas.height = atlasSize;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#f5f0e3';
  g.fillRect(0, 0, atlasSize, atlasSize);
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  for (let i = 0; i < lots.length; i++) {
    const col = i % grid;
    const row = Math.floor(i / grid);
    const ox = col * cell;
    const oy = row * cell;

    g.fillStyle = '#2e4a3e';
    g.fillRect(ox + 6, oy + 6, cell - 12, cell - 12);
    g.fillStyle = '#f5f0e3';
    g.fillRect(ox + 12, oy + 12, cell - 24, cell - 24);

    g.fillStyle = '#2e4a3e';
    g.font = '700 44px system-ui, -apple-system, Segoe UI, sans-serif';
    g.fillText(String(lots[i].id).padStart(2, '0'), ox + cell / 2, oy + cell * 0.56);

    g.fillStyle = '#73827a';
    g.font = '600 18px system-ui, -apple-system, Segoe UI, sans-serif';
    g.fillText('LOT', ox + cell / 2, oy + cell * 0.27);
  }

  const atlasTex = new THREE.CanvasTexture(canvas);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = 4;

  const plaquePositions = new Float32Array(lots.length * 4 * 3);
  const plaqueNormals = new Float32Array(lots.length * 4 * 3);
  const plaqueUvs = new Float32Array(lots.length * 4 * 2);
  const plaqueIndices = new Uint32Array(lots.length * 6);

  const dummy = new THREE.Object3D();
  const halfCorner = LOTS.size * 0.5 - 0.15;
  const cornerOffsets: readonly [number, number][] = [
    [-halfCorner, -halfCorner],
    [halfCorner, -halfCorner],
    [-halfCorner, halfCorner],
    [halfCorner, halfCorner],
  ];

  const vTmp = new THREE.Vector3();
  const nTmp = new THREE.Vector3();
  const tilt = -0.35; // Slight upward tilt for readability

  for (let i = 0; i < lots.length; i++) {
    const lot = lots[i];

    // Pad
    dummy.position.set(lot.x, lot.y + 0.005, lot.z);
    dummy.rotation.set(0, lot.rotationY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pads.setMatrixAt(i, dummy.matrix);

    // 4 Corner stakes
    for (let c = 0; c < 4; c++) {
      dummy.position.set(
        lot.x + cornerOffsets[c][0],
        lot.y + 0.2,
        lot.z + cornerOffsets[c][1],
      );
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      stakes.setMatrixAt(i * 4 + c, dummy.matrix);
    }

    // Plaque post positioned along the front edge (+Z in lot's local rotated frame)
    const sinR = Math.sin(lot.rotationY);
    const cosR = Math.cos(lot.rotationY);
    const localX = 3.2;
    const localZ = LOTS.size * 0.5 - 0.35;
    const px = lot.x + localX * cosR + localZ * sinR;
    const pz = lot.z - localX * sinR + localZ * cosR;

    dummy.position.set(px, lot.y + 0.36, pz);
    dummy.rotation.set(0, lot.rotationY, 0);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);

    // Plaque quad corners in world space (facing outward in local +Z, tilted up)
    const pw = 0.42;
    const ph = 0.42;
    const centerY = lot.y + 0.78;
    const localQuad: readonly [number, number, number][] = [
      [-pw, -ph, 0],
      [pw, -ph, 0],
      [pw, ph, 0],
      [-pw, ph, 0],
    ];

    const vBase = i * 4;
    for (let k = 0; k < 4; k++) {
      const lx = localQuad[k][0];
      const ly = localQuad[k][1];
      // Rotate around local X by tilt, then around Y by lot.rotationY
      const ty = ly * Math.cos(tilt);
      const tz = -ly * Math.sin(tilt);
      const wx = px + lx * cosR + tz * sinR;
      const wy = centerY + ty;
      const wz = pz - lx * sinR + tz * cosR;

      vTmp.set(wx, wy, wz);
      plaquePositions[(vBase + k) * 3] = vTmp.x;
      plaquePositions[(vBase + k) * 3 + 1] = vTmp.y;
      plaquePositions[(vBase + k) * 3 + 2] = vTmp.z;

      // Normal
      const ny = -Math.sin(tilt);
      const nz = Math.cos(tilt);
      nTmp.set(nz * sinR, ny, nz * cosR).normalize();
      plaqueNormals[(vBase + k) * 3] = nTmp.x;
      plaqueNormals[(vBase + k) * 3 + 1] = nTmp.y;
      plaqueNormals[(vBase + k) * 3 + 2] = nTmp.z;
    }

    // Atlas UVs (note canvas Y=0 is top, WebGL V=1 is top)
    const col = i % grid;
    const row = Math.floor(i / grid);
    const u0 = col / grid;
    const u1 = (col + 1) / grid;
    const v1 = 1 - row / grid;
    const v0 = 1 - (row + 1) / grid;

    plaqueUvs[vBase * 2 + 0] = u0; plaqueUvs[vBase * 2 + 1] = v0;
    plaqueUvs[vBase * 2 + 2] = u1; plaqueUvs[vBase * 2 + 3] = v0;
    plaqueUvs[vBase * 2 + 4] = u1; plaqueUvs[vBase * 2 + 5] = v1;
    plaqueUvs[vBase * 2 + 6] = u0; plaqueUvs[vBase * 2 + 7] = v1;

    const iBase = i * 6;
    plaqueIndices[iBase + 0] = vBase;
    plaqueIndices[iBase + 1] = vBase + 1;
    plaqueIndices[iBase + 2] = vBase + 2;
    plaqueIndices[iBase + 3] = vBase;
    plaqueIndices[iBase + 4] = vBase + 2;
    plaqueIndices[iBase + 5] = vBase + 3;
  }

  pads.instanceMatrix.needsUpdate = true;
  stakes.instanceMatrix.needsUpdate = true;
  posts.instanceMatrix.needsUpdate = true;

  const plaqueGeo = new THREE.BufferGeometry();
  plaqueGeo.setAttribute('position', new THREE.BufferAttribute(plaquePositions, 3));
  plaqueGeo.setAttribute('normal', new THREE.BufferAttribute(plaqueNormals, 3));
  plaqueGeo.setAttribute('uv', new THREE.BufferAttribute(plaqueUvs, 2));
  plaqueGeo.setIndex(new THREE.BufferAttribute(plaqueIndices, 1));

  const plaqueMat = new THREE.MeshStandardMaterial({
    map: atlasTex,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });
  const plaques = new THREE.Mesh(plaqueGeo, plaqueMat);
  plaques.name = 'lotPlaques';

  scene.add(pads);
  scene.add(stakes);
  scene.add(posts);
  scene.add(plaques);
}

function mergeBufferGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const p of parts) {
    totalVerts += p.attributes.position.count;
    totalIdx += p.index ? p.index.count : p.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;
  for (const p of parts) {
    const pos = p.attributes.position;
    const norm = p.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      positions[(vOff + i) * 3] = pos.getX(i);
      positions[(vOff + i) * 3 + 1] = pos.getY(i);
      positions[(vOff + i) * 3 + 2] = pos.getZ(i);
      normals[(vOff + i) * 3] = norm.getX(i);
      normals[(vOff + i) * 3 + 1] = norm.getY(i);
      normals[(vOff + i) * 3 + 2] = norm.getZ(i);
    }
    if (p.index) {
      for (let i = 0; i < p.index.count; i++) {
        indices[iOff++] = p.index.getX(i) + vOff;
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOff++] = vOff + i;
      }
    }
    vOff += pos.count;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  return out;
}

/** Instanced low-poly trees and hillside boulders scattered outside roads and district plazas. */
function buildFoliage(scene: THREE.Scene): void {
  const rng = createRng(TERRAIN.seed + 909);
  const districtList = Object.values(DISTRICTS);
  const roadClearance = ROADS.halfWidth + ROADS.sidewalkWidth + 3.6;

  const trees: { x: number; y: number; z: number; scale: number; rot: number; pine: boolean; shade: number }[] = [];
  let attempts = 0;
  while (trees.length < FOLIAGE.treeCount && attempts < FOLIAGE.treeCount * 14) {
    attempts++;
    const x = (rng() * 2 - 1) * 215;
    const z = (rng() * 2 - 1) * 215;

    if (roads.getDistanceToRoad(x, z) < roadClearance) continue;

    let blocked = false;
    for (const d of districtList) {
      const clearR = d.id === 'repos' ? d.radius + 3 : Math.max(24, d.radius * 0.72);
      if (Math.hypot(x - d.x, z - d.z) < clearR) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    const y = Math.min(
      getHeightAt(x, z),
      getHeightAt(x - 1.5, z),
      getHeightAt(x + 1.5, z),
      getHeightAt(x, z - 1.5),
      getHeightAt(x, z + 1.5),
    );
    if (y > 22) continue;

    // Keep trees from overlapping each other too closely
    let crowded = false;
    for (let i = Math.max(0, trees.length - 40); i < trees.length; i++) {
      if (Math.hypot(x - trees[i].x, z - trees[i].z) < 4.5) {
        crowded = true;
        break;
      }
    }
    if (crowded) continue;

    trees.push({
      x,
      y,
      z,
      scale: 0.8 + rng() * 0.75,
      rot: rng() * Math.PI * 2,
      pine: rng() < 0.55,
      shade: rng(),
    });
  }

  if (trees.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 2.4, 6);
    trunkGeo.translate(0, 0.72, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4b33, roughness: 0.9, flatShading: true });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
    trunks.name = 'treeTrunks';
    trunks.castShadow = true;

    const pineLower = new THREE.ConeGeometry(1.45, 2.4, 6);
    pineLower.translate(0, 2.55, 0);
    const pineUpper = new THREE.ConeGeometry(1.05, 2.0, 6);
    pineUpper.translate(0, 3.85, 0);
    const pineGeo = mergeBufferGeometries([pineLower, pineUpper]);
    pineLower.dispose();
    pineUpper.dispose();

    const pineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, flatShading: true });
    const pines = trees.filter((t) => t.pine);
    const pineMesh = new THREE.InstancedMesh(pineGeo, pineMat, Math.max(1, pines.length));
    pineMesh.name = 'pineTrees';
    pineMesh.castShadow = true;
    pineMesh.receiveShadow = true;

    const roundGeo = new THREE.IcosahedronGeometry(1.45, 0);
    roundGeo.scale(1.05, 0.95, 1.05);
    roundGeo.translate(0, 2.55, 0);
    const roundMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, flatShading: true });
    const rounds = trees.filter((t) => !t.pine);
    const roundMesh = new THREE.InstancedMesh(roundGeo, roundMat, Math.max(1, rounds.length));
    roundMesh.name = 'roundTrees';
    roundMesh.castShadow = true;
    roundMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const pineA = new THREE.Color(0x366e42);
    const pineB = new THREE.Color(0x4a8a51);
    const roundA = new THREE.Color(0x4e8c45);
    const roundB = new THREE.Color(0x6da653);

    let pIdx = 0;
    let rIdx = 0;
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      dummy.position.set(t.x, t.y - 0.35, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      if (t.pine) {
        pineMesh.setMatrixAt(pIdx, dummy.matrix);
        color.copy(pineA).lerp(pineB, t.shade);
        pineMesh.setColorAt(pIdx, color);
        pIdx++;
      } else {
        roundMesh.setMatrixAt(rIdx, dummy.matrix);
        color.copy(roundA).lerp(roundB, t.shade);
        roundMesh.setColorAt(rIdx, color);
        rIdx++;
      }
    }

    trunks.instanceMatrix.needsUpdate = true;
    pineMesh.instanceMatrix.needsUpdate = true;
    if (pineMesh.instanceColor) pineMesh.instanceColor.needsUpdate = true;
    roundMesh.instanceMatrix.needsUpdate = true;
    if (roundMesh.instanceColor) roundMesh.instanceColor.needsUpdate = true;

    scene.add(trunks);
    if (pines.length > 0) scene.add(pineMesh);
    if (rounds.length > 0) scene.add(roundMesh);

    // Register up to COLLIDERS.maxTreeColliders (300), preferring trees near roads and district pads
    const prioritized = trees.map((t) => {
      let minDist = roads.getDistanceToRoad(t.x, t.z);
      for (const d of districtList) {
        const edgeDist = Math.max(0, Math.hypot(t.x - d.x, t.z - d.z) - d.radius);
        if (edgeDist < minDist) minDist = edgeDist;
      }
      return { t, minDist };
    });
    prioritized.sort((a, b) => a.minDist - b.minDist);

    const colliderCap = Math.min(prioritized.length, COLLIDERS.maxTreeColliders);
    for (let i = 0; i < colliderCap; i++) {
      const { t } = prioritized[i];
      registerCollider({
        type: 'circle',
        x: t.x,
        z: t.z,
        radius: COLLIDERS.treeRadius * t.scale,
      });
    }
  }

  // Low-poly rocks on slopes and edges
  const rockGeo = new THREE.DodecahedronGeometry(0.95, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x858a8c, roughness: 0.92, flatShading: true });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, FOLIAGE.rockCount);
  rocks.name = 'rocks';
  rocks.castShadow = true;
  rocks.receiveShadow = true;

  const dummy = new THREE.Object3D();
  let placedRocks = 0;
  let rockTries = 0;
  while (placedRocks < FOLIAGE.rockCount && rockTries < FOLIAGE.rockCount * 15) {
    rockTries++;
    const x = (rng() * 2 - 1) * 225;
    const z = (rng() * 2 - 1) * 225;
    if (roads.getDistanceToRoad(x, z) < roadClearance) continue;

    let inDistrict = false;
    for (const d of districtList) {
      if (Math.hypot(x - d.x, z - d.z) < d.radius + 2) {
        inDistrict = true;
        break;
      }
    }
    if (inDistrict) continue;

    const y = Math.min(
      getHeightAt(x, z),
      getHeightAt(x - 1.2, z),
      getHeightAt(x + 1.2, z),
      getHeightAt(x, z - 1.2),
      getHeightAt(x, z + 1.2),
    );
    if (y < 1.5) continue;

    const s = 0.6 + rng() * 1.4;
    dummy.position.set(x, y - 0.35 * s, z);
    dummy.rotation.set(rng() * 2, rng() * Math.PI * 2, rng() * 2);
    dummy.scale.set(s * (0.9 + rng() * 0.4), s * (0.6 + rng() * 0.4), s * (0.9 + rng() * 0.4));
    dummy.updateMatrix();
    rocks.setMatrixAt(placedRocks++, dummy.matrix);
  }
  rocks.count = placedRocks;
  rocks.instanceMatrix.needsUpdate = true;
  if (placedRocks > 0) scene.add(rocks);
}

export function init(ctx: Context): void {
  roads.init(ctx);
  buildArrivalGate(ctx.scene);
  buildProfileQuarter(ctx.scene);
  buildGalleryDistrict(ctx.scene);
  buildPortfolioPlaza(ctx.scene);
  buildRepositoryTown(ctx.scene);
  buildFoliage(ctx.scene);
  houses.init(ctx);
  arrival.init(ctx);
}

export function update(dt: number): void {
  roads.update(dt);
  houses.update(dt);
  arrival.update(dt);
}
