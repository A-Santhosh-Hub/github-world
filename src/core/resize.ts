import type * as THREE from 'three';

export function initResize(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera): void {
  const apply = () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', apply);
}
