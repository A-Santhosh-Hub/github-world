/**
 * Procedural low-poly "newcomer" avatar: cap, backpack with bedroll, swinging
 * arms and legs. No external assets. Model forward is +Z, feet at y = 0.
 * This is a factory (not a loop module): the controller owns and animates it.
 */
import * as THREE from 'three';

export type AvatarMode = 'walk' | 'run' | 'bike';

export interface Avatar {
  root: THREE.Group;
  /** Advances the pose. speed is the current ground speed in m/s. */
  animate(dt: number, speed: number, mode: AvatarMode): void;
}

const HIP_Y = 0.85;
const SIT_LEAN = 0.55;
const SIT_ARMS = -1.25;
const SIT_LEG = -0.6;
const SIT_LEG_SCALE = 0.7;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function createAvatar(): Avatar {
  const mat = (color: number) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85 });
  const skin = mat(0xf0c8a0);
  const shirt = mat(0x2f80ed);
  const pants = mat(0x37415a);
  const shoe = mat(0x1f2430);
  const pack = mat(0xf2a33a);
  const roll = mat(0x5aa469);
  const cap = mat(0xe5484d);
  const dark = mat(0x151515);

  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Upper body pivots at the hips so it can lean (running, riding).
  const upper = new THREE.Group();
  upper.position.y = HIP_Y;
  body.add(upper);

  add(upper, box(0.46, 0.6, 0.26), shirt, 0, 0.3, 0); // torso
  add(upper, box(0.3, 0.3, 0.3), skin, 0, 0.77, 0); // head
  add(upper, box(0.32, 0.1, 0.32), cap, 0, 0.95, 0); // cap
  add(upper, box(0.28, 0.03, 0.14), cap, 0, 0.9, 0.2); // brim
  add(upper, box(0.05, 0.05, 0.02), dark, -0.07, 0.79, 0.151); // eyes
  add(upper, box(0.05, 0.05, 0.02), dark, 0.07, 0.79, 0.151);
  add(upper, box(0.36, 0.46, 0.18), pack, 0, 0.3, -0.22); // backpack
  const bedroll = add(upper, new THREE.CylinderGeometry(0.08, 0.08, 0.4, 7), roll, 0, 0.6, -0.22);
  bedroll.rotation.z = Math.PI / 2;

  const makeArm = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.55, 0);
    add(pivot, box(0.13, 0.5, 0.13), shirt, 0, -0.25, 0);
    add(pivot, box(0.12, 0.12, 0.12), skin, 0, -0.56, 0); // hand
    upper.add(pivot);
    return pivot;
  };
  const armL = makeArm(0.31);
  const armR = makeArm(-0.31);

  const makeLeg = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, HIP_Y, 0);
    add(pivot, box(0.17, 0.77, 0.17), pants, 0, -0.385, 0);
    add(pivot, box(0.19, 0.1, 0.28), shoe, 0, -0.8, 0.04);
    body.add(pivot);
    return pivot;
  };
  const legL = makeLeg(0.12);
  const legR = makeLeg(-0.12);

  let phase = 0;
  let amp = 0;
  let sit = 0;
  let lean = 0;

  return {
    root,
    animate(dt, speed, mode) {
      const k = 1 - Math.exp(-12 * dt);
      const biking = mode === 'bike';

      if (biking) phase += dt * (2 + speed * 1.1);
      else if (speed > 0.1) phase += dt * (4 + speed * 1.6);

      const ampTarget = biking || speed < 0.1 ? 0 : Math.min(0.9, 0.3 + speed * 0.09);
      amp += (ampTarget - amp) * k;
      sit += ((biking ? 1 : 0) - sit) * k;
      const leanTarget = biking ? 0 : Math.min(speed / 7, 1) * (mode === 'run' ? 0.22 : 0.08);
      lean += (leanTarget - lean) * k;

      const s = Math.sin(phase);
      const swing = s * amp;
      legL.rotation.x = lerp(swing, SIT_LEG + s * 0.3, sit);
      legR.rotation.x = lerp(-swing, SIT_LEG - s * 0.3, sit);
      const legScale = lerp(1, SIT_LEG_SCALE, sit);
      legL.scale.y = legScale;
      legR.scale.y = legScale;
      armL.rotation.x = lerp(-swing * 0.9, SIT_ARMS, sit);
      armR.rotation.x = lerp(swing * 0.9, SIT_ARMS, sit);
      upper.rotation.x = lerp(lean, SIT_LEAN, sit);

      // Bounce while stepping; sit on the bike seat when riding.
      const bob = Math.abs(s) * 0.045 * amp * (1 - sit);
      body.position.set(0, bob + 0.08 * sit, -0.25 * sit);
    },
  };
}
