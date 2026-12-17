/** Boot only: build the context, init modules, start the loop. No feature logic here. */
import * as THREE from 'three';
import type { Context } from './core/context';
import { createLoop } from './core/loop';
import { createRenderer } from './core/renderer';
import { createCamera, createScene } from './core/scene';
import { initResize } from './core/resize';
import { loadRepos } from './data/loadRepos';
import * as controller from './player/controller';
import * as followCamera from './player/camera';
import * as terrain from './world/terrain';
import * as districts from './world/districts';
import * as sky from './world/sky';
import * as hud from './ui/hud';
import * as minimap from './ui/minimap';
import * as interior from './interiors/interior';
import * as debug from './ui/debug';

async function boot(): Promise<void> {
  const renderer = createRenderer();
  const scene = createScene();
  const camera = createCamera();
  const loop = createLoop(() => renderer.render(scene, camera));
  initResize(renderer, camera);

  const ctx: Context = {
    renderer,
    scene,
    camera,
    loop,
    player: { position: new THREE.Vector3(), heading: 0 },
    view: { yaw: 0, pitch: 0 },
    repos: [],
  };

  try {
    ctx.repos = await loadRepos();
  } catch (err) {
    console.error('Could not load repos.json; continuing with an empty city.', err);
  }

  // Order matters: player moves first, then the camera follows, then UI reads.
  const modules = [controller, followCamera, terrain, districts, sky, interior, hud, minimap, debug];
  for (const m of modules) {
    m.init(ctx);
    loop.add(m.update);
  }
  loop.start();
}

void boot();
