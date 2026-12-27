import type { CubeCoords } from "@/lib/use-grid-points";
import { buildVoxelIndex, cellKey, cellOf } from "./voxel-pick";

export type Brick = { position: CubeCoords; color: string; layer?: string; drop?: number; start?: number };
export const keyOf = (x: number,y: number,z: number) =>
  `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;

const span = 9;
const section = (p: CubeCoords) => cellKey(...p.map(v => Math.floor(v / span)) as CubeCoords);

// One persistent picking grid. Only sections intersecting an edit receive
// new render arrays. The original bricks never change, even across resets.
export function createSections(source: Brick[], size: CubeCoords, playerColor: string) {
  const cubes: Brick[] = [];
  const original = new Map<string, number>();
  const groups = new Map<number, Set<number>>();
  function group(p: CubeCoords) {
    const id = section(p);
    let g = groups.get(id);
    if (!g) groups.set(id, g = new Set());
    return g;
  }
  for (const brick of source) {
    const key = keyOf(...brick.position);
    if (original.has(key)) continue;
    original.set(key, cubes.length);
    group(brick.position).add(cubes.length);
    cubes.push(brick);
  }
  const index = buildVoxelIndex(cubes,size);
  const address = (p: CubeCoords) => cellKey(...cellOf(index,p));
  const inserted = new Map<string,number>();
  const free: number[] = [];
  const chunks = new Map<number,Brick[]>();
  const refresh = (id: number) => {
    const g = groups.get(id);
    if (g?.size) chunks.set(id, Array.from(g,i => cubes[i]));
    else chunks.delete(id);
  };
  groups.forEach((_,id) => refresh(id));
  let previous: ReadonlySet<string> = new Set();
  function sync(removed: ReadonlySet<string>, added: CubeCoords[], settled: ReadonlyMap<string,Brick> = new Map()) {
    const dirty = new Set<number>();
    function toggle(i: number, show: boolean) {
      const p = cubes[i].position;
      const k = address(p);
      if (show) {
        group(p).add(i);
        if (!index.cells.has(k)) index.cells.set(k,i);
      } else {
        group(p).delete(i);
        if (index.cells.get(k) === i) index.cells.delete(k);
      }
      dirty.add(section(p));
    }
    const wanted = new Set(added.map(p => keyOf(...p)));
    for (const [key,i] of inserted) if (!wanted.has(key) && settled.get(key) !== cubes[i]) {
      toggle(i,false);
      inserted.delete(key);
      free.push(i);
    }
    for (const key of previous) if (!removed.has(key)) {
      const i = original.get(key);
      if (i !== undefined) toggle(i,true);
    }
    for (const key of removed) if (!previous.has(key)) {
      const i = original.get(key);
      if (i !== undefined) toggle(i,false);
    }
    previous = removed;
    for (const p of added) {
      const key = keyOf(...p);
      if (original.has(key) || inserted.has(key) || index.cells.has(address(p))) continue;
      const i = free.pop() ?? cubes.length;
      cubes[i] = { position:p, color:playerColor, layer:"wood" };
      inserted.set(key,i);
      toggle(i,true);
    }
    for (const [key, brick] of settled) {
      if (inserted.has(key) || index.cells.has(address(brick.position))) continue;
      const i = free.pop() ?? cubes.length;
      cubes[i] = brick;
      inserted.set(key,i);
      toggle(i,true);
    }
    dirty.forEach(refresh);
    return dirty.size;
  }
  function nearby(x:number,y:number,z:number,r:number,h:number) {
    const out: Brick[][] = [];
    for(let i=Math.floor((x-r)/span); i<=Math.floor((x+r)/span); i++)
      for(let j=Math.floor((y-h)/span); j<=Math.floor((y+h)/span); j++)
        for(let k=Math.floor((z-r)/span); k<=Math.floor((z+r)/span); k++) {
          const part=chunks.get(cellKey(i,j,k));
          if (part) out.push(part);
        }
    return out;
  }
  return { cubes, index, chunks, sync, nearby };
}
