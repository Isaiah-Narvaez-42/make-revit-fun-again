import {it,expect} from "vitest";
import {preparePoints, snapToGroundGrid} from "./use-grid-points";
import {depths, entranceWedge, designBuilding, originals} from "./architecture";
import {findBuiltInBuilding} from "./building-projects";

it.each(originals)("generates $name with open entry, unique cells and a roof",({id,layers})=>{
  expect(findBuiltInBuilding(id)?.layers).toBe(layers);
  const model=designBuilding(id);
  const cells=Object.values(model).flat();
  expect(model["A-ROOF"].length).toBeGreaterThan(100);
  expect(model["A-FLOR"].length).toBeGreaterThan(100);
  expect(Math.min(...cells.map(p=>p.z))).toBe(0);
  const addresses=new Set(cells.map(p=>[p.x,p.y,p.z].join(",")));
  expect(addresses.size).toBe(cells.length);
  const front=Math.min(...cells.map(p=>p.y));
  for(let y=front;y<front+6;y++) for(let z=1;z<8;z++) expect(addresses.has([0,y,z].join(","))).toBe(false);
});

it.each(originals)("rests $name on the ground and connects both entrances to the slab", ({id,layers})=>{
  const model=designBuilding(id);
  const {points,blockSize}=preparePoints(layers.map(layer=>({layer,raw:model[layer.id] ?? []})));
  const half=blockSize[1]/2;
  expect(Math.min(...points.map(p=>p.y-half))).toBeCloseTo(0);
  const wedge=entranceWedge(depths[id],blockSize[0]);
  expect(wedge[1]).toBe(0);
  expect(wedge[14]).toBeGreaterThan(wedge[2]);
  for(const sign of [-1,1]) {
    const entry=points.find(p=>p.layer==="A-FLOR" && Math.abs(p.x)<1e-6 &&
      Math.abs(sign*p.z-depths[id]*blockSize[2])<1e-6);
    expect(entry?.y).toBeCloseTo(snapToGroundGrid(0,0,blockSize)[1]);
    expect(entry!.y+half).toBeCloseTo(wedge[7]);
    expect(sign*entry!.z+blockSize[2]/2).toBeCloseTo(wedge[2]);
  }
});
