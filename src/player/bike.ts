/**
 * Procedural low-poly bike. Model forward is +Z, wheels rest on y = 0.
 * Factory (not a loop module): the controller owns it and calls animate().
 */
import * as THREE from 'three';
import { BIKE } from '../core/config';

export interface Bike {
  root: THREE.Group;
  /** speed in m/s (signed); steerRight is the front-wheel angle in radians (+ = right). */
  animate(dt: number, speed: number, steerRight: number): void;
}

export function createBike(): Bike {
  const root = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xd94f3d, flatShading: true, roughness: 0.6 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x23262e, flatShading: true, roughness: 0.8 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xb8bec9, flatShading: true, roughness: 0.4, metalness: 0.3 });

  const up = new THREE.Vector3(0, 1, 0);
  const tube = (parent: THREE.Object3D, a: [number, number, number], b: [number, number, number], r: number, m: THREE.Material) => {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dir.length(), 6), m);
    mesh.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    mesh.quaternion.setFromUnitVectors(up, dir.normalize());
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const makeWheel = () => {
    const wheel = new THREE.Group();
    const r = BIKE.wheelRadius;
    const tire = new THREE.Mesh(new THREE.TorusGeometry(r - 0.04, 0.04, 6, 16).rotateY(Math.PI / 2), darkMat);
    tire.castShadow = true;
    wheel.add(tire);
    // Crossed spokes so the spin is visible.
    for (let i = 0; i < 2; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.02, (r - 0.04) * 2, 0.02), metal);
      spoke.rotation.x = (i * Math.PI) / 2;
      wheel.add(spoke);
    }
    return wheel;
  };

  const rearZ = -0.55;
  const frontZ = 0.55;
  const r = BIKE.wheelRadius;

  const rear = makeWheel();
  rear.position.set(0, r, rearZ);
  root.add(rear);

  // Front fork: pivots about Y for steering and carries the wheel and handlebar.
  const fork = new THREE.Group();
  fork.position.set(0, r, frontZ);
  const front = makeWheel();
  fork.add(front);
  tube(fork, [0, 0, 0], [0, 0.58, -0.06], 0.025, metal);
  const bar = tube(fork, [-0.3, 0.6, -0.06], [0.3, 0.6, -0.06], 0.022, darkMat);
  bar.castShadow = true;
  root.add(fork);

  // Frame.
  const bb: [number, number, number] = [0, 0.34, 0];
  const seat: [number, number, number] = [0, 0.88, -0.32];
  const head: [number, number, number] = [0, 0.86, 0.5];
  const rearAxle: [number, number, number] = [0, r, rearZ];
  tube(root, bb, seat, 0.03, frameMat);
  tube(root, bb, head, 0.03, frameMat);
  tube(root, seat, head, 0.028, frameMat);
  tube(root, bb, rearAxle, 0.022, frameMat);
  tube(root, seat, rearAxle, 0.022, frameMat);

  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.3), darkMat);
  saddle.position.set(0, 0.91, -0.32);
  saddle.castShadow = true;
  root.add(saddle);

  for (const x of [-0.15, 0.15]) {
    const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.14), metal);
    pedal.position.set(x, 0.34, 0.03);
    root.add(pedal);
  }

  return {
    root,
    animate(dt, speed, steerRight) {
      const spin = (speed / BIKE.wheelRadius) * dt;
      rear.rotation.x += spin;
      front.rotation.x += spin;
      fork.rotation.y = -steerRight;
    },
  };
}
