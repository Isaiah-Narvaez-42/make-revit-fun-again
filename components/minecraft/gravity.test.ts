import { expect, it } from "vitest";
import { drops } from "../../public/support-v1.js";
import { cellKey, nearestInstances } from "./voxel-pick";
import { breakCount, DEFAULT_BREAK, MAX_BREAK } from "./demolition";
import { createSections, keyOf } from "./sections";
import { settle } from "./settle";
import type { CubeCoords } from "../../lib/use-grid-points";

function fall(points: CubeCoords[], ground=0) {
  const result = drops(Float64Array.from(points,p=>cellKey(...p)),ground);
  const moves = new Map<number,number>();
  for(let i=0;i<result.length;i+=2) moves.set(result[i],result[i+1]);
  return points.map(p=>moves.get(cellKey(...p)) ?? 0);
}

it("keeps a cantilever connected to a column and drops a detached slab together",()=>{
  expect(fall([[0,0,0],[0,1,0],[0,2,0],[1,2,0],[2,2,0]])).toEqual([0,0,0,0,0]);
  expect(fall([[0,0,0],[0,2,0],[1,2,0],[2,2,0]])).toEqual([0,1,1,1]);
});
it("ignores corner contact and handles negative foundation levels",()=>{
  expect(fall([[0,-1,0],[0,0,0],[1,1,1],[-1,1,0]],0)).toEqual([0,0,1,1]);
  expect(fall([[1,3,1]],1)).toEqual([2]);
});
it("stacks separate falling groups without letting them overlap",()=>{
  expect(fall([[1,10,0],[1,7,0],[1,5,0],[1,4,0],[1,0,0]])).toEqual([6,4,3,3,0]);
  expect(fall([[0,3,0],[1,3,0],[1,0,0],[1,1,0]])).toEqual([1,1,0,0]);
});
it("uses a sparse lookup for large empty spans",()=>{
  expect(fall([[-20000,0,0],[20000,20,1000],[20000,21,1000]])).toEqual([0,20,20]);
});
it("preserves the material of falling blocks and restores a collapsed stack",()=>{
  const source = [0,1,2].map(y=>({position:[0,y,0] as CubeCoords, color:String(y),layer:"stone"}));
  const world=createSections(source,[1,1,1],"red");
  const edits={removed:new Set([keyOf(0,0,0)]),added:[],settled:new Map()};
  world.sync(edits.removed,[]);
  const moves=drops(Float64Array.from(world.index.cells.keys()),0);
  const next=settle(world,edits,moves,0);
  world.sync(next.removed,next.added,next.settled);
  const colors=()=>[0,1,2].map(y=>world.cubes[world.index.cells.get(cellKey(0,y,0)) ?? -1]?.color);
  expect(colors()).toEqual(["1","2",undefined]);
  expect(world.nearby(0,0,0,2,2).flat().length).toBe(2);
  expect(drops(Float64Array.from(world.index.cells.keys()),0)).toHaveLength(0);
  world.sync(new Set(),[]);
  expect(colors()).toEqual(["0","1","2"]);
});
it("honors a total smash size including the target",()=>{
  expect([0,1,3.7,999,NaN].map(breakCount)).toEqual([1,1,4,MAX_BREAK,DEFAULT_BREAK]);
  const floor=Array.from({length:625},(_,i)=>({position:[i%25-12,0,Math.floor(i/25)-12] as CubeCoords,color:"red"}));
  const w=createSections(floor,[1,1,1],"red");
  for(const n of [1,11,100,500]) expect(nearestInstances(w.index,[0,0,0],n-1).length+1).toBe(n);
});
