import type * as THREE from 'three';
import type { Loop } from './loop';
import type { Repo } from '../data/types';

/** Mutable player state shared between player/, ui/ and world/. Owned by player/controller. */
export interface PlayerState {
  position: THREE.Vector3;
  /** Facing direction of the capsule (radians, around Y). */
  heading: number;
}

/** Camera orbit angles around the player. Owned by player/camera. */
export interface ViewState {
  yaw: number;
  pitch: number;
}

/**
 * Dependency bag handed to every module's init(ctx). Replaces globals:
 * if a module needs something, it comes from ctx.
 */
export interface Context {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  loop: Loop;
  player: PlayerState;
  view: ViewState;
  /** Loaded repo data (empty array until loaded). */
  repos: Repo[];
}
