import { expect, it } from "vitest";
import { designBuilding } from "../../lib/architecture";
import { drops } from "../../public/support-v1.js";
import { analyse } from "../../public/structure-v1.js";
import { materials } from "./demolition";
import { createSections, keyOf, type Brick } from "./sections";
import { settle, type Edits } from "./settle";

// Cedar Hall with the walls cut away except for one narrow pier.
it("continues redistributing and settling a damaged Cedar Hall to equilibrium",{timeout:15000},()=>{
  const bricks:Brick[]=[];
  for(const [layer,points] of Object.entries(designBuilding("cedar-hall"))){
    for(const {x,y,z} of points){
      if(z>0 && z<17 && !(x===25 && Math.abs(y)<=1)) continue;
      bricks.push({position:[x,z,-y],layer,color:"red"});
    }
  }
  const world=createSections(bricks,[1,1,1],"red");
  let edits:Edits={removed:new Set(),added:[],settled:new Map()};
  let waves=0, maxDrop=0;
  for(let iteration=0;iteration<100;iteration++){
    const {cells,origin}=world.index;
    const keys=Float64Array.from(cells.keys());
    const ground=-origin[1];
    const moves=drops(keys,ground);
    if(moves.length){
      for(let i=1;i<moves.length;i+=2) maxDrop=Math.max(maxDrop,moves[i]);
      edits=settle(world,edits,moves,iteration);
    }else{
      const ids=Array.from(cells.values());
      const types=Uint8Array.from(ids,i=>materials[world.cubes[i].layer ?? ""]??0);
      const r=analyse(keys,ground,types);
      if(!r.failures.length){
        expect(r.peak).toBeLessThanOrEqual(1);
        expect(r.unsupported).toBe(0);
        expect(maxDrop).toBeGreaterThan(10);
        expect(waves).toBeGreaterThan(5);
        return;
      }
      waves++;
      const removed=new Set(edits.removed), settled=new Map(edits.settled);
      for(const i of r.failures){
        const key=keyOf(...world.cubes[ids[i]].position);
        removed.add(key);
        settled.delete(key);
      }
      edits={...edits,removed,settled};
    }
    world.sync(edits.removed,edits.added,edits.settled);
  }
  throw new Error("Roof never stabilized");
});
