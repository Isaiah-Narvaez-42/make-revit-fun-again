import type { BuildingSource, RawPoint } from "./building-projects";

const palette = {
  "A-FLOR":"#c49364", "A-WALL":"#a9543c", "I-WALL":"#eee6d6",
  "A-COLS":"#c9bda6","S-STRS":"#99643b", "A-ROOF":"#384955", "A-CLNG":"#faf5eb",
  wood:"#935833", metal:"#34454a", glass:"#518796", stone:"#b7ac99",
};
type Finish = keyof typeof palette;
// Half depth of the ground slab in cells. The doors and ramps share this edge.
export const depths: Readonly<Record<string, number>> = {
  "cedar-hall": 34, "garden-court": 31, "harbor-light": 22,
};

export function entranceWedge(depth: number, block: number) {
  const edge = (depth + 0.5) * block;
  const end = edge + 5 * block;
  const w = 3.5 * block;
  return new Float32Array([
    -w,0,edge, w,0,edge, -w,block,edge, w,block,edge, -w,0,end, w,0,end,
  ]);
}

const designs = [
  ["cedar-hall","Cedar Hall","Gabled reading room · library stacks"],
  ["garden-court","Garden Court","Open courtyard · shaded colonnade"],
  ["harbor-light","Harbor Light","Three levels · wraparound balconies"],
] as const;
export const originals: BuildingSource[] = designs.map(([id,name,detail]) => ({
  id,name,detail, layers:Object.entries(palette).map(([layer,color]) => ({
    id:layer,color,enabled:true,design:id,
  })),
}));

// Dimensions in thirds of a world unit, local floor at zero. Positive Z
// faces the arriving player. Emit the same Z-up data as the Revit exports.
export function designBuilding(id:string) {
  const depth = depths[id];
  const cells = new Map<number, Finish>();
  function box(material:Finish | null,x0:number,x1:number,y0:number,y1:number,z0:number,z1:number) {
    for(let x=x0;x<=x1;x++) for(let y=y0;y<=y1;y++) for(let z=z0;z<=z1;z++) {
      const key = (x+128)*65536+(y+128)*256+z+128;
      if(material) cells.set(key,material); else cells.delete(key);
    }
  }
  function perimeter(m:Finish,w:number,d:number,y:number,h:number) {
    for(const sign of [-1,1]) {
      box(m,-w,w,y,h,d*sign,d*sign);
      box(m,w*sign,w*sign,y,h,-d,d);
    }
  }
  function storey(w:number,d:number,y:number,h:number,material:Finish) {
    box("A-FLOR",-w,w,y,y,-d,d);
    perimeter(material,w,d,y+1,y+h);
    perimeter("stone",w,d,y+1,y+2);
    for(const sign of [-1,1]) {
      for(let c=8;c<=w-4;c+=10) for(const side of [-1,1]) {
        const x=c*side,z=d*sign;
        box(null,x-3,x+3,y+4,y+h-2,z,z);
        box("metal",x,x,y+4,y+h-2,z,z);
        box("stone",x-4,x+4,y+3,y+3,z-1,z+1);
      }
      for(let z=-d+7;z<=d-5;z+=10) {
        box(null,w*sign,w*sign,y+4,y+h-2,z-3,z+3);
        box("metal",w*sign,w*sign,y+4,y+h-2,z,z);
      }
      box("wood",-4,4,y+1,y+10,d*sign,d*sign);
      box(null,-3,3,y+1,y+9,d*sign,d*sign);
    }
    perimeter("metal",w,d,y+h,y+h);
  }
  function bench(x:number,z:number) {
    for(const dx of [-4,4]) box("metal",x+dx,x+dx,1,1,z-1,z+1);
    box("wood",x-5,x+5,2,2,z-1,z+1);
  }
  if (id === "cedar-hall") {
    storey(25,depth,0,17,"A-WALL");
    for(let x=-28;x<=28;x++) {
      const roof=18+Math.floor((28-Math.abs(x))*.55);
      box("A-ROOF",x,x,roof,roof+1,-37,37);
      for(const z of [-34,34]) if(Math.abs(x)<=25)
        box(Math.abs(x)<6 ? "glass":"wood",x,x,18,roof-1,z,z);
      for(const z of [-30,-15,0,15,30]) box("wood",x,x,roof-2,roof-1,z,z);
    }
    for(const x of [-18,18]) for(const z of [-23,-7,9,25]) {
      box("wood",x-1,x+1,1,8,z-5,z+5);
      for(const y of [2,5,8]) box("stone",x-2,x+2,y,y,z-5,z+5);
      for(let i=-4;i<=4;i++) box(i%2?"glass":"A-WALL",x-2,x+2,3,4,z+i,z+i);
    }
    for(const z of [-18,0,18]) { bench(0,z-4); bench(0,z+4); box("wood",-5,5,3,3,z-1,z+1); box("metal",-1,1,1,2,z,z); }
  } else if(id==="garden-court") {
    storey(39,depth,0,13,"I-WALL");
    box("A-CLNG",-40,40,14,14,-32,32);
    box("A-ROOF",-42,42,15,15,-34,34);
    box(null,-18,18,1,16,-13,13);
    box("stone",-18,18,0,0,-13,13);
    perimeter("stone",19,14,14,15);
    for(const x of [-19,-10,10,19]) for(const z of [-14,14]) box("A-COLS",x-1,x+1,1,13,z-1,z+1);
    for(const x of [-25,25]) {
      box("A-WALL",x,x,1,13,-30,30);
      for(const z of [-19,0,19]) box(null,x,x,1,9,z-3,z+3);
      for(const z of [-12,12]) bench(x<0?-32:32,z);
    }
    box("stone",-10,10,1,2,-6,6);
    box("glass",-9,9,2,2,-5,5);
    for(const z of [-10,10]) bench(0,z);
  } else if(id==="harbor-light") {
    for(let level=0;level<3;level++) {
      const y=level*13;
      storey(23,depth,y,12,level===0?"A-WALL":"I-WALL");
      if(level) {
        perimeter("metal",26,25,y+1,y+3);
        box("stone",-26,26,y,y,-25,25);
        box("A-FLOR",-22,22,y,y,-21,21);
        box(null,-20,-14,y,y,-12,6);
      }
      if(level<2) for(let i=1;i<=13;i++) box("S-STRS",-20,-14,y+Math.max(1,i-1),y+i,13-2*i,14-2*i);
      box("wood",7,7,y+1,y+12,-21,11);
      box(null,7,7,y+1,y+9,-2,4);
      box("wood",11,18,y+1,y+2,-16,-12);
    }
    box("A-ROOF",-27,27,39,40,-26,26);
    for(const sign of [-1,1]) for(const side of [-1,1]) box("metal",sign*25,sign*25,1,39,side*24,side*24);
    bench(0,14);
  } else throw new Error("Unknown design");
  const result: Record<string,RawPoint[]> = {};
  for(const [key,m] of cells) (result[m] ??= []).push({
    x:(key>>16)-128, y:128-(key&255), z:((key>>8)&255)-128,
  });
  return result;
}
