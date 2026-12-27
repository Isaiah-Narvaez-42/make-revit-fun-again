"use client";

import { useRef, useState } from "react";
import { Settings, X } from "lucide-react";
import { actions, views, useAnalysis, breakCount, DEFAULT_BREAK, MAX_BREAK, useDemolition } from "../minecraft/demolition";
import { useCubeStore } from "../minecraft/Cube";

export function BlockSettings({close}: {close:()=>void}) {
  const {gravity,count,status,view,load,magnify,damage} = useDemolition();
  const [draft,setDraft] = useState<string|null>(null);
  function commit() {
    if (draft !== null && draft.trim()) useDemolition.setState({count:breakCount(Number(draft))});
    setDraft(null);
  }
  return <div className="block-settings">
    <label className="block-option">
      <span>Gravity</span>
      <input type="checkbox" role="switch" checked={gravity}
        onChange={e=>useDemolition.setState({gravity:e.target.checked,damage:false,status:""})}/>
    </label>
    <p>Detached blocks fall together. Connected blocks can sag or lean.</p>
    {gravity && <>
      <label className="block-option"><span>Progressive damage</span>
        <input type="checkbox" role="switch" checked={damage}
          onChange={e=>useDemolition.setState({damage:e.target.checked})}/>
      </label>
      <p>Overloaded blocks keep breaking until stable, even in an intact model. Switch off to pause.</p>
    </>}
    <label className="block-option"><span>Color view</span>
      <select value={view} onChange={e=>useDemolition.setState({view:+e.target.value})}>
        {views.map((name,i)=><option value={i} key={name}>{name}</option>)}
      </select>
    </label>
    <p>Inspect with gravity off to keep the building intact. Values are game estimates using assumed materials.</p>
    {(gravity || view!==0) && <>
      <label className="block-option"><span>Self-weight</span>
        <select value={load} onChange={e=>useDemolition.setState({load:+e.target.value})}>
          {[.25,.5,1,2,5,10].map(n=><option key={n} value={n}>{n}×</option>)}
        </select>
      </label>
      <label className="block-option"><span>Deformation</span>
        <select value={magnify} onChange={e=>useDemolition.setState({magnify:+e.target.value})}>
          {[0,1,3,5].map(n=><option key={n} value={n}>{n?n+"×":"Off"}</option>)}
        </select>
      </label>
      <p>Deformation is visual. Aim and walk on the original grid.</p>
    </>}
    <label className="block-option">
      <span>Blocks per smash</span>
      <input type="number" inputMode="numeric" min={1} max={MAX_BREAK} step={1}
        value={draft ?? count}
        onChange={e=>{
          const value=e.target.value;
          setDraft(value);
          if (value && Number.isInteger(Number(value))) useDemolition.setState({count:breakCount(Number(value))});
        }}
        onBlur={commit}
        onKeyDown={e=>{ if(e.key==="Enter") e.currentTarget.blur(); }}/>
    </label>
    <p>From 1 to {MAX_BREAK}, including the block you hit. Default is {DEFAULT_BREAK}. A collapse can move more.</p>
    {status && <p role="status">{status}</p>}
    <div className="block-buttons">
      <button type="button" onClick={()=>{
        useDemolition.setState({gravity:false,damage:false,view:0,load:1,magnify:1,status:""});
        useCubeStore.getState().reset();
        close();
      }}>Restore building</button>
      <button type="button" onClick={()=>{commit(); close();}}>Done</button>
    </div>
    <p>Restore clears edits and turns gravity off.</p>
  </div>;
}

export function DesktopSettings() {
  const dialog = useRef<HTMLDialogElement>(null);
  const close=()=>dialog.current?.close();
  return <>
    <button type="button" className="round-action" aria-label="Block settings" title="Block settings"
      onClick={()=>dialog.current?.showModal()}><Settings size={20}/></button>
    <dialog className="block-dialog" aria-label="Block settings" ref={dialog}
      onClick={e=>{if(e.target===dialog.current) close();}}>
      <div>
        <header>Block settings<button type="button" aria-label="Close settings" onClick={close}><X size={20}/></button></header>
        <BlockSettings close={close}/>
      </div>
    </dialog>
  </>;
}

const bins=["#2e87ff","#21d485","#ffdb36","#ff8a1f","#ff3845","#c45eff"];
export function DemandLegend(){
  const {view,status,damage,gravity}=useDemolition();
  const r=useAnalysis(s=>s.result);
  if(!view) return null;
  const peak=r && r.critical>=0 ? actions[r.values[r.critical*9+7]] : "";
  return <details open className="demand-key" onPointerDown={e=>e.stopPropagation()}>
    <summary>{views[view]} {status?" · Updating":""}</summary>
    {view===1 ? <>
      <div className="demand-bars">{bins.map(c=><i key={c} style={{background:c}}/>)}</div>
      <div className="demand-labels">{["0",".25",".60",".85","1","1.2+"].map(n=><span key={n}>{n}</span>)}</div>
    </> : view===4 ? <div>Same hue follows a dominant<br/>support. Colors repeat.</div> : <>
      <div className="demand-gradient"/>
      <div className="demand-labels"><span>0</span><span>{r && (view===5 ? r.maxDrift.toFixed(3)+" blocks" :
        Math.round(view===3?r.maxReaction:r.maxForce).toLocaleString()+" wt")}</span></div>
      {view===3 && <div>Reaction at dominant base</div>}
      {view===6 && <div>Zoom in for transfer arrows</div>}
    </>}
    {r && <>
      <div>Peak D/C {r.peak.toFixed(2)} · {peak}</div>
      <div>{r.overloaded.toLocaleString()} over capacity{damage && gravity && r.overloaded>0 ? " · Breaking" : ""}</div>
      {r.unsupported>0 && <div>Gray · {r.unsupported} unsupported</div>}
      <small>Game estimate · {view===5?"before scaling":"relative units"}</small>
    </>}
  </details>;
}
