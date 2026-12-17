import * as THREE from 'three';
import { CAMERA, COLORS, WORLD } from './config';

export function createScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.sky);
  scene.fog = new THREE.Fog(COLORS.sky, 150, 600);

  scene.add(new THREE.HemisphereLight(0xdfefff, 0x4a6b49, 1.0));

  const sun = new THREE.DirectionalLight(0xfff2d6, 2.0);
  sun.position.set(80, 120, 60);
  scene.add(sun);

  // Placeholder flat ground; world/terrain will replace it.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.size, WORLD.size),
    new THREE.MeshStandardMaterial({ color: COLORS.ground }),
  );
  ground.name = 'ground';
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const grid = new THREE.GridHelper(WORLD.size, WORLD.size / 10, 0x2f4f2f, 0x4a774a);
  grid.position.y = 0.01;
  scene.add(grid);

  return scene;
}

export function createCamera(): THREE.PerspectiveCamera {
  return new THREE.PerspectiveCamera(
    CAMERA.fov,
    window.innerWidth / window.innerHeight,
    CAMERA.near,
    CAMERA.far,
  );
}
