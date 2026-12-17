# Reference Notes (Step 0)

Time-boxed research via web search + page fetch. Patterns only; **no code copied**.

## Sources and licenses
| Project | What it is | License |
|---|---|---|
| Repolis ([thread](https://discourse.threejs.org/t/repolis-a-walkable-three-js-city-for-github-repos/92391)) | Walkable city, 1 repo = 1 building, plain Three.js, single index.html | Not stated, so treat as all-rights-reserved |
| Git City ([srizzon/git-city](https://github.com/srizzon/git-city)) | Profiles as buildings, Next.js + R3F, instancing + LOD, Supabase | **AGPL-3.0** (trailer kit MIT). Do not copy code |
| RepoVerse ([thread](https://discourse.threejs.org/t/repoverse-turning-a-github-repo-into-a-navigable-3d-city/93702)) | Repo files as buildings, treemap layout, R3F | Not stated, so don't copy |
| Code City variants | Several unrelated projects share the name (e.g. manavarya09/code-city, MIT) | Check per repo |

## Findings (public descriptions only; the sources' code was not read)
- Repolis: activity drives building height, detail, night glow. A "taxi" search flies you to a named repo. No instancing/LOD/perf numbers published; the author asked for device feedback.
- RepoVerse: squarified treemap for lots; layout seeded from a hash of names (no Math.random, so the city is stable). One InstancedMesh per category (buildings, cars, lamps, trees). Windows are drawn in the shader (onBeforeCompile) with a per-instance lit-count attribute, not textures. Author flags density and lighting as the weak spots.
- Git City: instanced meshes plus LOD (full detail near, simplified far). Data is baked server-side (Supabase); free-flight camera; click to visit.

## Adopt
1. **Deterministic layout**: seed placement from a hash of repo id/name so the city never reshuffles.
2. **Data-driven size**: map stars/bytes/recency to height/width/glow, defined in one mapping module.
3. **InstancedMesh per category** and shader-drawn windows (per-instance attributes) instead of per-building meshes/textures.
4. **Static JSON snapshot** (public/data/repos.json), refreshed by a script or Action. No runtime GitHub API calls, which avoids rate limits on a static host.
5. **Search-to-teleport** ("taxi") for newcomers to find a repo quickly.
6. Cap pixel ratio at 2, keep shadows off by default, clamp dt (already done in core/).

## Avoid
- Per-building meshes/materials at scale (draw-call blowup); one material per category.
- Per-frame allocation in update loops; reuse vectors.
- Textures for windows (memory + UV problems on a shared unit cube).
- Copying AGPL code; reading licensed code verbatim.
- InstancedMesh + LOD needs custom code: three.js does no per-instance culling, so bucket instances by distance ourselves.
- Heavy post-processing (SSAO/bloom) by default; gate it behind a quality setting.

## MCP tools
- Available: blender, rea (reverse engineering: web capture, binaries, ADB, Frida), claude-artifacts, claude.ai Docs, Trade (finance), VS Code diagnostics.
- Used: none of the MCP tools were needed for research (WebSearch + page fetch sufficed). Ghidra not used.
- rea's `capture_web_screenshot` needs a CDP endpoint (Chrome started with remote debugging); none was running, so it was not usable here. It could later screenshot-test the running app.
- Blender MCP: potentially useful later for authoring building/house models (glTF), not now.
