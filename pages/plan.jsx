import {useLayoutEffect,useMemo,useRef,useState,useEffect} from "react";
import {useBuildingStore} from "@/lib/building-store";
import {useGridPoints,occupiedPointCoords} from "@/lib/use-grid-points";
import {createSections} from "@/components/minecraft/sections";
import {useCubeStore,useGravity} from "@/components/minecraft/Cube";
import {useAnalysis,useDemolition} from "@/components/minecraft/demolition";
import {cellOf,cellKey} from "@/components/minecraft/voxel-pick";

export function Plan({reason,retry,attempt}){
  const {buildings,activeId,select,hydrate}=useBuildingStore();
  const {data,blockSize,isLoading,error}=useGridPoints();
  useEffect(()=>{hydrate()},[hydrate]);
  return <div className="flat">
    <header><strong>BIM Blocks</strong>
      <select aria-label="Building" value={activeId} onChange={e=>select(e.target.value)}>
        {buildings.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      <button onClick={retry}>Try 3D</button>
    </header>
    <section role="status"><b>2D plan</b> · {reason}{attempt>0?" on retry":""}.
      {reason.includes("selected")?"":" In Edge, check graphics acceleration and restart the browser."}</section>
    {isLoading?<p>Loading building…</p>:error || !data.points.length ?
      <p>Unable to load this building. <button onClick={()=>select(activeId)}>Retry</button></p>:
      <Drawing key={activeId} points={data.points} size={blockSize}/>}
  </div>
}

function Drawing({points,size}){
  const world=useMemo(()=>createSections(occupiedPointCoords(points),size,"#00a38c"),[points,size]);
  const changes=useCubeStore(), {gravity,view,status}=useDemolition();
  const result=useAnalysis(s=>s.result);
  useLayoutEffect(()=>{
    const sync=({removed,added,settled})=>world.sync(removed,added,settled);
    useCubeStore.getState().reset();
    sync(useCubeStore.getState());
    return useCubeStore.subscribe(sync);
  },[world]);
  useGravity(world);
  const bounds=useMemo(()=>{
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(const p of points){
      const c=cellOf(world.index,[p.x,p.y,p.z]);
      for(let a=0;a<3;a++){lo[a]=Math.min(lo[a],c[a]);hi[a]=Math.max(hi[a],c[a]);}
    }
    return {lo,hi};
  },[points,world]);
  const {lo,hi}=bounds;
  const [cut,setCut]=useState(hi[1]+1);
  const [tool,setTool]=useState("Look");
  const [note,setNote]=useState("Move the slice down to see inside.");
  const canvas=useRef(null), top=useRef(new Map());
  const w=hi[0]-lo[0]+1,h=hi[2]-lo[2]+1;
  const pitch=Math.min(14,Math.max(1,Math.floor(1900/Math.max(w,h))));
  useLayoutEffect(()=>{
    const ctx=canvas.current.getContext("2d");
    ctx.clearRect(0,0,w*pitch,h*pitch);
    const columns=top.current;
    columns.clear();
    for(const id of world.index.cells.values()){
      const [x,y,z]=cellOf(world.index,world.cubes[id].position);
      if(cut<=hi[1] && y>cut)continue;
      const k=(z-lo[2])*w+x-lo[0];
      if(!columns.has(k)||columns.get(k).y<y)columns.set(k,{id,y});
    }
    for(const [key,{id,y}] of columns){
      const brick=world.cubes[id];
      const offset=result?.offsets[id];
      const r=offset>=0?result.values[offset]:undefined;
      ctx.fillStyle=view===1 && r!==undefined ?
        r<0?"#9aaac0":r<.25?"#2e87ff":r<.6?"#21d485":r<.85?"#ffdb36":r<1?"#ff8a1f":r<=1.2?"#ff3845":"#c45eff":
        brick.layer==="A-ROOF"?"#556d8d":brick.layer==="A-WALL"?"#b06849":brick.color;
      const x=key%w*pitch,z=Math.floor(key/w)*pitch;
      ctx.fillRect(x,z,pitch,pitch);
      ctx.fillStyle="rgba(15,26,57,"+(view===1?0:.32*(hi[1]-y)/Math.max(1,hi[1]-lo[1]))+")";
      ctx.fillRect(x,z,pitch,pitch);
      if(pitch>=5){ctx.strokeStyle="#15234025";ctx.strokeRect(x,z,pitch,pitch)}
    }
  },[changes,world,result,view,cut,hi,lo,pitch,h,w]);
  function pick(e){
    const rect=canvas.current.getBoundingClientRect();
    const x=Math.floor((e.clientX-rect.left)*w/rect.width),z=Math.floor((e.clientY-rect.top)*h/rect.height);
    const hit=top.current.get(z*w+x);
    if(!hit)return setNote("Select a visible block.");
    const brick=world.cubes[hit.id],p=brick.position;
    if(tool==="Break"){changes.removeCube(...p);return setNote("Block removed.")}
    if(tool==="Place"){
      if(world.index.cells.has(cellKey(x+lo[0],hit.y+1,z+lo[2])))return setNote("A hidden block occupies that space.");
      changes.addCube(p[0],p[1]+size[1],p[2]);
      if(cut===hit.y)setCut(cut+1);
      return setNote("Block placed on top.");
    }
    const off=result?.offsets[hit.id],r=off>=0?result.values[off]:undefined;
    setNote((brick.layer||"Block")+" · Level "+hit.y+(r===undefined?"":r<0?" · Unsupported":" · D/C "+r.toFixed(2)));
  }
  return <>
    <main><canvas aria-label="Interactive building plan" ref={canvas} width={w*pitch} height={h*pitch} onClick={pick}/></main>
    <footer>
      <label>Slice <input type="range" min={lo[1]} max={hi[1]+1} value={cut} onChange={e=>setCut(+e.target.value)}/>{cut>hi[1]?"Roof":cut}</label>
      <div>{["Look","Place","Break"].map(t=><button key={t} aria-pressed={tool===t} onClick={()=>{setTool(t);setNote("Select a block in the plan.")}}>{t}</button>)}
      <button aria-pressed={gravity} onClick={()=>useDemolition.setState({gravity:!gravity,damage:false})}>Gravity</button>
      <button aria-pressed={view===1} onClick={()=>useDemolition.setState({view:view===1?0:1})}>Demand</button>
      <button onClick={()=>{changes.reset();setCut(hi[1]+1);setNote("Building restored.")}}>Restore</button></div>
      <small>{status||note} {view===1 && " · Red and violet indicate demand at or above capacity."}</small>
    </footer>
  </>
}
