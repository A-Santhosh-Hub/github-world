/** Districts: lays out the 5 districts from core/config.ts (buildings, roads, signage). */
import type { Context } from '../core/context';
import * as roads from './roads';

export function init(ctx: Context): void {
  roads.init(ctx);
}

export function update(dt: number): void {
  roads.update(dt);
}
