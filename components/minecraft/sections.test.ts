import {expect,it} from "vitest";
import {createSections, keyOf, type Brick} from "./sections";
import {pickVoxel} from "./voxel-pick";
import {renderRuns} from "./render-runs";
import {buildVoxelIndex} from "./voxel-pick";

const brick = (x:number):Brick=>({position:[x,0,0],color:"red"});
it("updates picking, geometry and nearby solids without rebuilding remote sections",()=>{
  const w=createSections([brick(0),brick(1),brick(1),brick(45)],[1,1,1],"blue");
  const remote=w.nearby(45,0,0,3,3)[0];
  const local=()=>w.nearby(0,0,0,3,3).flat().map(b=>b.position[0]).sort();
  const aim=()=>pickVoxel(w.index,{x:-2,y:0,z:0},{x:1,y:0,z:0},6)?.instanceId;
  expect(aim()).toBe(0);
  expect(local()).toEqual([0,1]);
  const mask=new Set([keyOf(0,0,0)]);
  expect(w.sync(mask,[])).toBe(1);
  expect(aim()).toBe(1);
  expect(local()).toEqual([1]);
  expect(w.nearby(45,0,0,3,3)[0]).toBe(remote);
  expect(w.sync(mask,[])).toBe(0);
  w.sync(new Set(),[[0,0,0],[2,0,0]]);
  expect(aim()).toBe(0);
  expect(local()).toEqual([0,1,2]);
  w.sync(new Set(),[]);
  expect(local()).toEqual([0,1]);
});
it("creates and removes an isolated section on an empty grid",()=>{
 const w=createSections([], [1,1,1],"blue");
 w.sync(new Set(),[[-13,2,-1]]);
 expect(w.chunks.size).toBe(1);
 w.sync(new Set(),[]);
 expect(w.chunks.size).toBe(0);
 expect(w.index.cells.size).toBe(0);
});
it("keeps different finishes distinct when colours match",()=>{
 const bricks=[{...brick(0),layer:"stone"},{...brick(1),layer:"wood"}];
 expect(renderRuns(bricks,buildVoxelIndex(bricks,[1,1,1]))).toHaveLength(2);
});
