import {it,expect} from "vitest";
import {designBuilding, originals} from "./architecture";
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
  for(let y=front;y<front+6;y++) for(let z=12;z<19;z++) expect(addresses.has([0,y,z].join(","))).toBe(false);
});
