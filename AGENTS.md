# AGENTS.md: read first

1. **One module per task.** Do only what the task names; no extra features.
2. **Stay inside your folder** (`world/`, `player/`, `ui/`, `interiors/`, `data/`). Touch `main.ts` only to register your module.
3. **Never change `src/core/config.ts` or `src/data/types.ts` without saying so** in your final report, with the reason.
4. Every module exports `init(ctx)` and `update(dt)`. No globals; use `ctx`. Config numbers come from `core/config.ts`.
5. No per-frame allocations; use `InstancedMesh` for repeated objects. Build asset paths with `import.meta.env.BASE_URL`.
6. Finish with `npm run build` passing (zero TS errors). Fix your own errors.
7. Read `docs/PROJECT_BRIEF.md` and `docs/REFERENCE_NOTES.md`. Don't copy code from AGPL/unlicensed projects.

## Available MCP tools
Proved useful in Step 0: none were required. Research was done with WebSearch and page fetching.
Potentially useful later:
- **rea** `capture_web_screenshot` / `inspect_web_page`: screenshot or inspect the running app, but needs a Chrome with a CDP endpoint (remote debugging) running.
- **blender**: author or inspect 3D models (house/building assets, glTF export).
Not relevant here: Ghidra and the binary/ADB/Frida tools, Trade, Docs.
