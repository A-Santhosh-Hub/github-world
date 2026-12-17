/** Render loop with a delta-time callback registry. */
export type UpdateFn = (dt: number) => void;

export interface Loop {
  /** Register an update function. Returns an unregister function. */
  add(fn: UpdateFn): () => void;
  start(): void;
  stop(): void;
}

/** dt is clamped so tab-switching doesn't cause huge jumps. */
const MAX_DT = 0.1;

export function createLoop(render: () => void): Loop {
  const fns = new Set<UpdateFn>();
  let raf = 0;
  let last = 0;

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_DT);
    last = now;
    for (const fn of fns) fn(dt);
    render();
  };

  return {
    add(fn) {
      fns.add(fn);
      return () => fns.delete(fn);
    },
    start() {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}
