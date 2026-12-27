import { expect, it } from "vitest";
import { analyse } from "../../public/structure-v1.js";
import { cellKey } from "./voxel-pick";

function simulate(points:number[][],load=1) {
  return analyse(Float64Array.from(points,([x,y])=>cellKey(x,y,0)),0,
    Uint8Array.from(points,p=>p[2]??0),load);
}
const deck=Array.from({length:9},(_,i)=>[i,2]);
const supported=[[0,0],[0,1],...deck];

it("shares the span and redirects gravity after losing a support",()=>{
  const full=simulate([...supported,[8,1],[8,0]]);
  const cut=simulate(supported);
  expect(full.reaction).toBeCloseTo(13);
  expect(full.values[2]).toBeCloseTo(6.5);
  expect(cut.values[2]).toBeCloseTo(11);
  expect(cut.values[10*9+5]).toBeLessThan(full.values[10*9+5]);
  expect(cut.peak).toBeGreaterThan(full.peak);
  expect(cut.values[9+4]).toBeGreaterThan(0);
  expect(simulate(supported.map(([x,y])=>[-x,y])).values[9+4]).toBeLessThan(0);
});
it("favors the stiffer path and conserves reaction with dissimilar materials",()=>{
  const r=simulate([[0,0],[0,1,3],[1,1],[2,1,5],[2,0]]);
  expect(r.values[2]-2.6).toBeGreaterThan(r.values[38]-1.4);
  expect(r.reaction).toBeCloseTo(r.total);
});
it("flags floating cells independently and tolerates an empty building",()=>{
  const r=simulate([[0,0],[0,1],[1,2],[1,3]]);
  expect(r.unsupported).toBe(2);
  expect(r.values[18]).toBe(-1);
  expect(r.reaction).toBe(2);
  expect(simulate([]).peak).toBe(0);
});
it("increases utilization under higher gravity and limits each failure wave",()=>{
  const stack=Array.from({length:85},(_,i)=>[0,i,5]);
  const r=simulate(stack,10);
  expect(r.peak).toBeCloseTo(simulate(stack).peak*10);
  expect(r.failures.length).toBe(8);
  expect(r.failures).not.toContain(0);
  expect(r.values[9*r.critical+7]).toBe(4);
});
