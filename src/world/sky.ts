/**
 * Sky: 8-minute day/night cycle with orbiting sun & moon, gradient sky dome,
 * night stars, time-driven lighting/fog/street-lamp glow, and player-following shadows.
 */
import * as THREE from 'three';
import type { Context } from '../core/context';
import { SKY, TERRAIN } from '../core/config';
import { createRng } from './noise';
import { setLampGlow } from './roads';

interface SkyKeyframe {
  t: number;
  zenith: THREE.Color;
  horizon: THREE.Color;
  ground: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  dirColor: THREE.Color;
  dirIntensity: number;
  starOpacity: number;
  lampGlow: number;
  sunGlow: number;
}

const KEYFRAMES: SkyKeyframe[] = [
  {
    t: 0.0,
    zenith: new THREE.Color(0x070d1f),
    horizon: new THREE.Color(0x131f3b),
    ground: new THREE.Color(0x090e1c),
    hemiSky: new THREE.Color(0x2a3f6e),
    hemiGround: new THREE.Color(0x131a26),
    hemiIntensity: 0.56,
    dirColor: new THREE.Color(0x94b8ff),
    dirIntensity: 0.48,
    starOpacity: 1.0,
    lampGlow: 2.4,
    sunGlow: 0.0,
  },
  {
    t: 0.2,
    zenith: new THREE.Color(0x19264d),
    horizon: new THREE.Color(0x4a406b),
    ground: new THREE.Color(0x1a1e2b),
    hemiSky: new THREE.Color(0x525e8c),
    hemiGround: new THREE.Color(0x1f252e),
    hemiIntensity: 0.6,
    dirColor: new THREE.Color(0x9eb5eb),
    dirIntensity: 0.26,
    starOpacity: 0.65,
    lampGlow: 2.0,
    sunGlow: 0.12,
  },
  {
    t: 0.25,
    zenith: new THREE.Color(0x4573a8),
    horizon: new THREE.Color(0xf2a172),
    ground: new THREE.Color(0x5e4a40),
    hemiSky: new THREE.Color(0xffcfb0),
    hemiGround: new THREE.Color(0x475443),
    hemiIntensity: 0.88,
    dirColor: new THREE.Color(0xffa769),
    dirIntensity: 1.35,
    starOpacity: 0.05,
    lampGlow: 0.85,
    sunGlow: 0.75,
  },
  {
    t: 0.33,
    zenith: new THREE.Color(0x4d99de),
    horizon: new THREE.Color(0xbce0f7),
    ground: new THREE.Color(0x5a7358),
    hemiSky: new THREE.Color(0xdbf0ff),
    hemiGround: new THREE.Color(0x4d6b4b),
    hemiIntensity: 1.02,
    dirColor: new THREE.Color(0xfff1d6),
    dirIntensity: 1.95,
    starOpacity: 0.0,
    lampGlow: 0.0,
    sunGlow: 0.35,
  },
  {
    t: 0.5,
    zenith: new THREE.Color(0x3a8ad8),
    horizon: new THREE.Color(0xa8d6f5),
    ground: new THREE.Color(0x5b7a58),
    hemiSky: new THREE.Color(0xe6f4ff),
    hemiGround: new THREE.Color(0x52734e),
    hemiIntensity: 1.12,
    dirColor: new THREE.Color(0xfff8eb),
    dirIntensity: 2.2,
    starOpacity: 0.0,
    lampGlow: 0.0,
    sunGlow: 0.28,
  },
  {
    t: 0.67,
    zenith: new THREE.Color(0x4b91d4),
    horizon: new THREE.Color(0xc8dff2),
    ground: new THREE.Color(0x5c7556),
    hemiSky: new THREE.Color(0xe3f0ff),
    hemiGround: new THREE.Color(0x4f6b4b),
    hemiIntensity: 1.02,
    dirColor: new THREE.Color(0xffe7bd),
    dirIntensity: 1.85,
    starOpacity: 0.0,
    lampGlow: 0.0,
    sunGlow: 0.38,
  },
  {
    t: 0.75,
    zenith: new THREE.Color(0x3b4880),
    horizon: new THREE.Color(0xf08a62),
    ground: new THREE.Color(0x4a3438),
    hemiSky: new THREE.Color(0xf2a988),
    hemiGround: new THREE.Color(0x3d3b42),
    hemiIntensity: 0.84,
    dirColor: new THREE.Color(0xff8b59),
    dirIntensity: 1.25,
    starOpacity: 0.15,
    lampGlow: 1.45,
    sunGlow: 0.8,
  },
  {
    t: 0.82,
    zenith: new THREE.Color(0x141d3d),
    horizon: new THREE.Color(0x3e355c),
    ground: new THREE.Color(0x151724),
    hemiSky: new THREE.Color(0x424f7d),
    hemiGround: new THREE.Color(0x1b202b),
    hemiIntensity: 0.58,
    dirColor: new THREE.Color(0x94b8ff),
    dirIntensity: 0.34,
    starOpacity: 0.82,
    lampGlow: 2.2,
    sunGlow: 0.1,
  },
  {
    t: 1.0,
    zenith: new THREE.Color(0x070d1f),
    horizon: new THREE.Color(0x131f3b),
    ground: new THREE.Color(0x090e1c),
    hemiSky: new THREE.Color(0x2a3f6e),
    hemiGround: new THREE.Color(0x131a26),
    hemiIntensity: 0.56,
    dirColor: new THREE.Color(0x94b8ff),
    dirIntensity: 0.48,
    starOpacity: 1.0,
    lampGlow: 2.4,
    sunGlow: 0.0,
  },
];

export const skyEvents = new EventTarget();

let ctx: Context | null = null;
let timeOfDay: number = SKY.initialTime;
let scrubLeft = false;
let scrubRight = false;

let hemiLight: THREE.HemisphereLight | null = null;
let dirLight: THREE.DirectionalLight | null = null;

let skyDome: THREE.Mesh | null = null;
let sunGroup: THREE.Group | null = null;
let moonMesh: THREE.Mesh | null = null;
let starsPoints: THREE.Points | null = null;
let starMaterial: THREE.PointsMaterial | null = null;

const uZenithColor = new THREE.Color();
const uHorizonColor = new THREE.Color();
const uGroundColor = new THREE.Color();
const uSunDir = new THREE.Vector3(0, 1, 0);
const skyUniforms = {
  uZenithColor: { value: uZenithColor },
  uHorizonColor: { value: uHorizonColor },
  uGroundColor: { value: uGroundColor },
  uSunDir: { value: uSunDir },
  uSunGlow: { value: 0.3 },
};

const sunDir = new THREE.Vector3();
const moonDir = new THREE.Vector3();
const lightDir = new THREE.Vector3();
const tmpHemiSky = new THREE.Color();
const tmpHemiGround = new THREE.Color();
const tmpDirColor = new THREE.Color();

function normalizeTime(t: number): number {
  return ((t % 1) + 1) % 1;
}

function didCrossThreshold(prevT: number, nextT: number, delta: number, threshold: number): boolean {
  if (delta === 0) return false;
  if (delta > 0) {
    if (prevT <= nextT) {
      return prevT < threshold && nextT >= threshold;
    }
    return prevT < threshold || nextT >= threshold;
  } else {
    if (prevT >= nextT) {
      return prevT > threshold && nextT <= threshold;
    }
    return prevT > threshold || nextT <= threshold;
  }
}

function emitEvent(name: 'dawn' | 'dusk'): void {
  skyEvents.dispatchEvent(new CustomEvent(name, { detail: { timeOfDay } }));
  window.dispatchEvent(new CustomEvent(name, { detail: { timeOfDay } }));
}

/** Sets normalized time of day in [0, 1) and immediately updates sky and lighting. */
export function setTimeOfDay(t: number): void {
  const prev = timeOfDay;
  const next = normalizeTime(t);
  timeOfDay = next;

  let diff = next - prev;
  if (diff > 0.5) diff -= 1;
  if (diff < -0.5) diff += 1;

  if (didCrossThreshold(prev, next, diff, SKY.dawnTime)) emitEvent('dawn');
  if (didCrossThreshold(prev, next, diff, SKY.duskTime)) emitEvent('dusk');

  applySkyState();
}

/** Returns current normalized time of day in [0, 1). */
export function getTimeOfDay(): number {
  return timeOfDay;
}

function findLights(scene: THREE.Scene): void {
  for (const child of scene.children) {
    if (!hemiLight && child instanceof THREE.HemisphereLight) {
      hemiLight = child;
    } else if (!dirLight && child instanceof THREE.DirectionalLight) {
      dirLight = child;
    }
  }

  if (!hemiLight) {
    hemiLight = new THREE.HemisphereLight(0xdfefff, 0x4a6b49, 1.0);
    scene.add(hemiLight);
  }
  if (!dirLight) {
    dirLight = new THREE.DirectionalLight(0xfff2d6, 2.0);
    scene.add(dirLight);
  }

  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(SKY.shadowMapSize, SKY.shadowMapSize);
  dirLight.shadow.camera.left = -SKY.shadowRange;
  dirLight.shadow.camera.right = SKY.shadowRange;
  dirLight.shadow.camera.top = SKY.shadowRange;
  dirLight.shadow.camera.bottom = -SKY.shadowRange;
  dirLight.shadow.camera.near = 5;
  dirLight.shadow.camera.far = 220;
  dirLight.shadow.bias = -0.0005;
  dirLight.shadow.normalBias = 0.02;
  if (!dirLight.target.parent) {
    scene.add(dirLight.target);
  }
}

function buildSkyDome(scene: THREE.Scene): void {
  const geo = new THREE.SphereGeometry(SKY.domeRadius, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunDir;
      uniform float uSunGlow;
      varying vec3 vLocalDir;

      void main() {
        vec3 dir = normalize(vLocalDir);
        float h = dir.y;
        vec3 col;
        if (h >= 0.0) {
          float t = pow(clamp(h, 0.0, 1.0), 0.52);
          col = mix(uHorizonColor, uZenithColor, t);
        } else {
          float t = smoothstep(0.0, -0.25, h);
          col = mix(uHorizonColor, uGroundColor, t);
        }

        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunAmt, 16.0) * 0.45 + pow(sunAmt, 128.0) * 0.55;
        float horizonVis = smoothstep(-0.12, 0.08, h);
        col += vec3(1.0, 0.78, 0.48) * halo * uSunGlow * horizonVis;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  skyDome = new THREE.Mesh(geo, mat);
  skyDome.name = 'skyDome';
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -10;
  scene.add(skyDome);
}

function buildCelestialBodies(scene: THREE.Scene): void {
  // Sun core + additive halo
  sunGroup = new THREE.Group();
  sunGroup.name = 'sun';

  const sunCore = new THREE.Mesh(
    new THREE.IcosahedronGeometry(20, 1),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4, fog: false }),
  );
  sunGroup.add(sunCore);

  const sunHalo = new THREE.Mesh(
    new THREE.IcosahedronGeometry(30, 1),
    new THREE.MeshBasicMaterial({
      color: 0xffc966,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  sunGroup.add(sunHalo);
  scene.add(sunGroup);

  // Moon
  moonMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(15, 1),
    new THREE.MeshBasicMaterial({ color: 0xdce8ff, fog: false }),
  );
  moonMesh.name = 'moon';
  scene.add(moonMesh);

  // Stars sphere
  const count = SKY.starCount;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const rng = createRng(TERRAIN.seed + 555);
  const starR = SKY.orbitRadius - 18;

  for (let i = 0; i < count; i++) {
    const u = rng();
    const v = rng();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    positions[i * 3] = starR * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = starR * Math.cos(phi);
    positions[i * 3 + 2] = starR * Math.sin(phi) * Math.sin(theta);

    const b = 0.65 + rng() * 0.35;
    const warm = rng();
    colors[i * 3] = b * (0.85 + warm * 0.15);
    colors[i * 3 + 1] = b * (0.88 + warm * 0.1);
    colors[i * 3 + 2] = b;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  starMaterial = new THREE.PointsMaterial({
    size: 2.4,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });

  starsPoints = new THREE.Points(starGeo, starMaterial);
  starsPoints.name = 'stars';
  starsPoints.frustumCulled = false;
  scene.add(starsPoints);
}

function sampleKeyframes(t: number): { a: SkyKeyframe; b: SkyKeyframe; alpha: number } {
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    const a = KEYFRAMES[i];
    const b = KEYFRAMES[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = b.t - a.t;
      const alpha = span > 0 ? (t - a.t) / span : 0;
      return { a, b, alpha };
    }
  }
  return { a: KEYFRAMES[0], b: KEYFRAMES[0], alpha: 0 };
}

function applySkyState(): void {
  if (!ctx) return;

  const { a, b, alpha } = sampleKeyframes(timeOfDay);

  uZenithColor.copy(a.zenith).lerp(b.zenith, alpha);
  uHorizonColor.copy(a.horizon).lerp(b.horizon, alpha);
  uGroundColor.copy(a.ground).lerp(b.ground, alpha);
  skyUniforms.uSunGlow.value = THREE.MathUtils.lerp(a.sunGlow, b.sunGlow, alpha);

  if (ctx.scene.background instanceof THREE.Color) {
    ctx.scene.background.copy(uHorizonColor);
  } else {
    ctx.scene.background = uHorizonColor.clone();
  }
  if (ctx.scene.fog instanceof THREE.Fog) {
    ctx.scene.fog.color.copy(uHorizonColor);
  }

  // Sun & moon orbital direction (0.25 = sunrise East +X, 0.50 = noon, 0.75 = sunset West -X)
  const orbitAngle = (timeOfDay - 0.25) * Math.PI * 2;
  const tiltZ = 0.28;
  sunDir.set(
    Math.cos(orbitAngle),
    Math.sin(orbitAngle) * Math.cos(tiltZ),
    Math.sin(orbitAngle) * Math.sin(tiltZ),
  ).normalize();
  uSunDir.copy(sunDir);
  moonDir.copy(sunDir).negate();

  const camPos = ctx.camera.position;

  if (skyDome) {
    skyDome.position.copy(camPos);
  }

  if (sunGroup) {
    sunGroup.position.copy(camPos).addScaledVector(sunDir, SKY.orbitRadius);
    sunGroup.visible = sunDir.y > -0.1;
  }

  if (moonMesh) {
    moonMesh.position.copy(camPos).addScaledVector(moonDir, SKY.orbitRadius);
    moonMesh.visible = moonDir.y > -0.1;
  }

  const starAlpha = THREE.MathUtils.lerp(a.starOpacity, b.starOpacity, alpha);
  if (starsPoints && starMaterial) {
    starsPoints.position.copy(camPos);
    starsPoints.rotation.z = orbitAngle * 0.25;
    starMaterial.opacity = starAlpha;
    starsPoints.visible = starAlpha > 0.01;
  }

  // Lighting
  if (hemiLight) {
    tmpHemiSky.copy(a.hemiSky).lerp(b.hemiSky, alpha);
    tmpHemiGround.copy(a.hemiGround).lerp(b.hemiGround, alpha);
    hemiLight.color.copy(tmpHemiSky);
    hemiLight.groundColor.copy(tmpHemiGround);
    hemiLight.intensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, alpha);
  }

  if (dirLight) {
    tmpDirColor.copy(a.dirColor).lerp(b.dirColor, alpha);
    dirLight.color.copy(tmpDirColor);
    dirLight.intensity = THREE.MathUtils.lerp(a.dirIntensity, b.dirIntensity, alpha);

    // Use sun during day, moon during night, clamping elevation so shadows never stretch infinitely
    if (sunDir.y >= -0.02) {
      lightDir.copy(sunDir);
    } else {
      lightDir.copy(moonDir);
    }
    if (lightDir.y < 0.16) {
      lightDir.y = 0.16;
      lightDir.normalize();
    }

    dirLight.position.copy(ctx.player.position).addScaledVector(lightDir, 100);
    dirLight.target.position.copy(ctx.player.position);
    dirLight.target.updateMatrixWorld();
  }

  // Street lamp emissive glow
  const lampGlow = THREE.MathUtils.lerp(a.lampGlow, b.lampGlow, alpha);
  setLampGlow(lampGlow);
}

export function init(c: Context): void {
  ctx = c;

  ctx.renderer.shadowMap.enabled = true;
  ctx.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const playerMesh = ctx.scene.getObjectByName('player');
  if (playerMesh) {
    playerMesh.castShadow = true;
  }

  if (ctx.scene.fog instanceof THREE.Fog) {
    ctx.scene.fog.near = SKY.fogNear;
    ctx.scene.fog.far = SKY.fogFar;
  } else {
    ctx.scene.fog = new THREE.Fog(uHorizonColor.getHex(), SKY.fogNear, SKY.fogFar);
  }

  findLights(ctx.scene);
  buildSkyDome(ctx.scene);
  buildCelestialBodies(ctx.scene);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'BracketLeft') {
      scrubLeft = true;
      if (!e.repeat) setTimeOfDay(timeOfDay - 0.02);
    }
    if (e.code === 'BracketRight') {
      scrubRight = true;
      if (!e.repeat) setTimeOfDay(timeOfDay + 0.02);
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'BracketLeft') scrubLeft = false;
    if (e.code === 'BracketRight') scrubRight = false;
  });
  window.addEventListener('blur', () => {
    scrubLeft = false;
    scrubRight = false;
  });

  applySkyState();
}

export function update(dt: number): void {
  if (!ctx) return;

  const prev = timeOfDay;
  let delta = dt / SKY.cycleSeconds;
  if (scrubLeft) delta -= SKY.scrubSpeed * dt;
  if (scrubRight) delta += SKY.scrubSpeed * dt;

  const next = normalizeTime(prev + delta);
  timeOfDay = next;

  if (didCrossThreshold(prev, next, delta, SKY.dawnTime)) emitEvent('dawn');
  if (didCrossThreshold(prev, next, delta, SKY.duskTime)) emitEvent('dusk');

  applySkyState();
}
