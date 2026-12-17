# GitHub World: Project Brief

## Concept
A walkable 3D city (Three.js) that is my developer portfolio (github.com/A-Santhosh-Hub). Every repository is a house the visitor can enter. The visitor is a **newcomer who just arrived**: they spawn at the Arrival Gate and are guided toward the districts. Static site, deployed to GitHub Pages.

## Stack
Vite + TypeScript (strict) + three. No React. No backend.

## Districts (defined in `src/core/config.ts`)
| Id | Name | Purpose |
|---|---|---|
| arrival | Arrival Gate | Spawn, orientation, signposts |
| profile | Profile Quarter | Bio, skills, contact |
| repos | Repository Town | One house per repo |
| gallery | Gallery District | Screenshots/demos |
| plaza | Portfolio Plaza | Highlights, links, CTA |

## Module map
```
src/main.ts        boot only: builds Context, inits modules, starts loop
src/core/          config, context, renderer, scene, loop, resize
src/world/         terrain, districts, sky
src/player/        controller (WASD capsule), camera (drag + follow)
src/data/          types.ts (contract), loadRepos.ts
src/ui/            hud, minimap, debug (FPS + coords, backtick toggles)
src/interiors/     interior (inside a repo house)
public/data/       repos.json (snapshot data)
```

## Data contract
`public/data/repos.json` is an array of `Repo` (see `src/data/types.ts`):
`id, name, description|null, languages[{name,bytes}], stars, createdAt, pushedAt (ISO), homepage|null, htmlUrl`.
Loaded once at boot into `ctx.repos`. The snapshot contains public, non-fork repositories and is refreshed at deploy time, with the committed copy available as a fallback.

## Coding rules
1. Small modules, one responsibility each.
2. No globals: shared things travel through `ctx` (`core/context.ts`). Module-private state is fine; exported mutable state is not.
3. Every module exports `init(ctx: Context): void` and `update(dt: number): void`. `main.ts` registers them in order on the loop.
4. All world numbers (sizes, positions, speeds) live in `core/config.ts`; never hard-code them elsewhere.
5. No per-frame allocation in `update`. Instance repeated geometry (`InstancedMesh`).
6. Asset URLs must use `import.meta.env.BASE_URL` (GitHub Pages sub-path).
7. `npm run build` must pass with zero TS errors before you finish.

## Controls
WASD move, Shift run, mouse-drag rotate camera, backtick toggles debug overlay.

## Deployment
`.github/workflows/deploy.yml` builds with `BASE_PATH=/<repo-name>/` and publishes `dist/` to Pages. Enable Settings, Pages, Source: GitHub Actions.
