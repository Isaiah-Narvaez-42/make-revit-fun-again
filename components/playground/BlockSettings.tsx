"use client";

import { useRef, useState } from "react";
import { Settings, X } from "lucide-react";
import { breakCount, DEFAULT_BREAK, MAX_BREAK, useDemolition } from "../minecraft/demolition";
import { useCubeStore } from "../minecraft/Cube";

export function BlockSettings({close}: {close:()=>void}) {
  const {gravity,count,status} = useDemolition();
  const [draft,setDraft] = useState<string|null>(null);
  function commit() {
    if (draft !== null && draft.trim()) useDemolition.setState({count:breakCount(Number(draft))});
    setDraft(null);
  }
  return <div className="block-settings">
    <label className="block-option">
      <span>Gravity</span>
      <input type="checkbox" role="switch" checked={gravity}
        onChange={e=>useDemolition.setState({gravity:e.target.checked,status:""})}/>
    </label>
    <p>Blocks fall together if they lose their connection to the ground. Only shared faces count.</p>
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
        useDemolition.setState({gravity:false,status:""});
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
