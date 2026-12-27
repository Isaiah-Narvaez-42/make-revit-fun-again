import { cellKey, cellOf, type VoxelIndex } from "./voxel-pick";
import type { CubeCoords } from "@/lib/use-grid-points";

import type { Brick } from "./sections";

// Only the draw buffer is compacted. Picking, editing and collisions retain
// individual bricks. Validate physical adjacency even for off-grid imports.
export function renderRuns(cubes: Brick[], index: VoxelIndex) {
  const used = new Uint8Array(cubes.length);
  const runs: { start: number; axis: number; low: number; high: number }[] = [];
  for (let i = 0; i < cubes.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const { position, color } = cubes[i];
    const cell = cellOf(index, position);
    for (const axis of [0, 2, 1]) {
      const step = index.size[axis];
      const base = cell[axis];
      const extend = (direction: number) => {
        let distance = 0;
        while (step > 0) {
          const offset = distance + direction;
          cell[axis] = base + offset;
          const j = index.cells.get(cellKey(...cell));
          if (j === undefined || used[j] || cubes[j].drop !== cubes[i].drop || cubes[j].start !== cubes[i].start || cubes[j].layer !== cubes[i].layer || cubes[j].color !== color) break;
          const target = cubes[j].position;
          if (target.some((v, k) => Math.abs(v - position[k] - (k === axis ? offset * step : 0)) > 1e-7)) break;
          used[j] = 1;
          distance = offset;
        }
        cell[axis] = base;
        return distance;
      };
      const low = extend(-1);
      const high = extend(1);
      if (low !== high || axis === 1) {
        runs.push({ start: i, axis, low, high });
        break;
      }
    }
  }
  return runs;
}
