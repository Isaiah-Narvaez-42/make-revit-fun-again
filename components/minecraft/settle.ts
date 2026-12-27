import { keyOf, type Brick, type createSections } from "./sections";
import type { CubeCoords } from "@/lib/use-grid-points";

export type Edits = {
  added: CubeCoords[];
  removed: ReadonlySet<string>;
  settled: ReadonlyMap<string,Brick>;
};

// Apply all departures before any arrivals, including where the lower
// brick of a stack vacates the cell that the next brick moves into.
export function settle(world: ReturnType<typeof createSections>, edits: Edits, moves: Float64Array, start: number): Edits {
  const removed = new Set(edits.removed);
  const settled = new Map(edits.settled);
  const pending: Brick[] = [];
  for (let i=0; i<moves.length; i+=2) {
    const index = world.index.cells.get(moves[i]);
    if (index===undefined) throw new Error("Outdated support check");
    const brick = world.cubes[index];
    const [x,y,z] = brick.position;
    const from = keyOf(x,y,z);
    removed.add(from);
    settled.delete(from);
    const drop = moves[i+1]*world.index.size[1];
    pending.push({...brick,position:[x,y-drop,z],drop});
  }
  const added = edits.added.filter(p=>!removed.has(keyOf(...p)));
  for (const brick of pending) {
    brick.start = start;
    const target = keyOf(...brick.position);
    removed.add(target);
    settled.set(target,brick);
  }
  return {removed,added,settled};
}
