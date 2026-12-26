import { expect, test } from "vitest";
import { renderRuns } from "./render-runs";
import { buildVoxelIndex } from "./voxel-pick";
import type { CubeCoords } from "@/lib/use-grid-points";

test("join in both directions while preserving holes, materials and off-grid bricks", () => {
  const bricks = [1, 0, 2, 4, 5, 6.1].map(x => ({ position: [x,0,0] as CubeCoords, color: x < 5 ? "red" : "blue" }));
  const runs = renderRuns(bricks, buildVoxelIndex(bricks,[1,1,1]));
  expect(runs).toHaveLength(4);
  expect(runs[0]).toEqual({start:0,axis:0,low:-1,high:1});
});

test("combine vertical and depth rows on a fractional lattice", () => {
  const bricks = [[0,0,0],[0,0,0.3],[2,0,0],[2,0.4,0]].map(p => ({ position:p as CubeCoords, color:"red" }));
  const runs = renderRuns(bricks, buildVoxelIndex(bricks,[1,0.4,0.3]));
  expect(runs.map(r => [r.axis, r.high])).toEqual([[2,1],[1,1]]);
});
