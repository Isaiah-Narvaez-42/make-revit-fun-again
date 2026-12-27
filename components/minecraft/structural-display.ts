import * as THREE from "three";
import { cellKey, cellOf, type VoxelIndex } from "./voxel-pick";
import type { Brick } from "./sections";
import type { Analysis } from "./demolition";

// Reuse GPU buffers across edits. Only the active analysis needs per-cell detail.
export function setDisplay(mesh:THREE.InstancedMesh, index:VoxelIndex, cubes:Brick[],
  result:Analysis|null, view:number, magnify:number) {
  const geometry=mesh.geometry;
  const buffer=(name:string)=>{
    let a=geometry.getAttribute(name);
    if(!a || a.count!==mesh.instanceMatrix.count){
      a=new THREE.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count*4),4);
      geometry.setAttribute(name,a);
    }
    a.needsUpdate=true;
    return a;
  };
  const shape=buffer("shapeData"), info=buffer("forceData");
  shape.array.fill(0);
  info.array.fill(0);
  if(!result) return;
  const {values:v, offsets,maxForce,maxDrift,maxReaction}=result;
  const offset=(key:number)=>{
    const id=index.cells.get(key);
    return id===undefined ? -1 : offsets[id] ?? -1;
  };
  const slope=(key:number,step:number,p:number)=>{
    const a=offset(key-step),b=offset(key+step);
    return ((b<0?v[p+5]:v[b+5])-(a<0?v[p+5]:v[a+5]))/(a>=0&&b>=0?2:1);
  };
  for(let i=0;i<cubes.length;i++){
    const key=cellKey(...cellOf(index,cubes[i].position)), p=offset(key);
    if(p<0) continue;
    const ratio=v[p], x=v[p+4], y=v[p+5], z=v[p+6];
    const metric=view===2 || view===6?v[p+1]/(maxForce||1):
      view===3?v[v[p+3]*9+2]/(maxReaction||1):view===4?(v[p+3]%17)/17:
      view===5?Math.hypot(x,y,z)/(maxDrift||1):ratio;
    const scale=magnify*index.size[1];
    shape.setXYZW(i,x*scale,y*scale,z*scale,view===6?6+v[p+8]*.1:view);
    info.setXYZW(i,ratio<0?-1:metric,ratio,magnify*slope(key,4294967296,p),magnify*slope(key,1,p));
  }
}
