import * as THREE from 'three';

export function createRenderer(): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  // Cap pixel ratio: a common perf pitfall on hi-DPI screens.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = false; // enable per-feature later, deliberately
  document.body.appendChild(renderer.domElement);
  return renderer;
}
