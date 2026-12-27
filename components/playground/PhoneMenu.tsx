"use client";

import { useRef } from "react";
import { Check, Expand, Menu, Minimize, Minus, Plus, RotateCcw, Upload, Volume2, VolumeX, X } from "lucide-react";
import { useBuildingStore } from "@/lib/building-store";
import { ThemeHud } from "@/components/world/ThemeHud";
import { ACTIVITY_ICONS } from "./icons";
import { EXTRA_MODES, MODE_ORDER, MODES } from "./modes";
import { usePlayground } from "./playground-context";
import { StageToolbar } from "./StageToolbar";
import { BlockSettings } from "./BlockSettings";

export function PhoneMenu() {
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const { mode, setMode, sound, toggleSound, fullscreen, toggleFullscreen, zoomIn, zoomOut, resetView } = usePlayground();
  const { activeId, buildings, select, importFiles, busy } = useBuildingStore();
  const current = buildings.find((item) => item.id === activeId);
  const close = () => dialog.current?.close();
  return (
    <div className="phone-ui">
      <button type="button" className="phone-menu" aria-label="Building and game menu" aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}>
        <Menu size={19} /><span>{current?.name || "Buildings"}</span>
      </button>
      <button type="button" className="phone-expand" aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
        onClick={toggleFullscreen}>{fullscreen ? <Minimize size={19} /> : <Expand size={19} />}</button>
      <dialog ref={dialog} className="phone-sheet" aria-label="Game settings"
        onClick={(e) => { if (e.target === dialog.current) close(); }}>
        <div className="phone-content">
          <header><h2>Playground</h2><button type="button" aria-label="Close menu" onClick={close}><X size={20}/></button></header>
          <h3>Block settings</h3>
          <BlockSettings close={close}/>
          <h3>Building</h3>
          {buildings.map((item) => (
            <button type="button" key={item.id} className="phone-building" aria-pressed={item.id === activeId}
              onClick={async () => {
                if (item.id !== activeId && await select(item.id)) resetView();
                close();
              }}>
              <span>{item.name}</span>{item.id === activeId && <Check size={18} />}
            </button>
          ))}
          <input hidden type="file" multiple accept=".json,application/json" ref={file}
            onChange={async (e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (await importFiles(files)) resetView();
              close();
            }} />
          <button type="button" disabled={busy} onClick={() => file.current?.click()}><Upload size={16}/> Import building</button>
          <h3>Activity</h3>
          <div className="phone-options">
            {[...MODE_ORDER, ...EXTRA_MODES].map((id) => {
              const Icon = ACTIVITY_ICONS[id];
              return <button key={id} type="button" aria-pressed={mode === id} onClick={() => { setMode(id); close(); }}>
                <Icon />{MODES[id].activityTitle}
              </button>;
            })}
          </div>
          <h3>View</h3>
          <div className="phone-options">
            <button type="button" onClick={() => { resetView(); close(); }}><RotateCcw size={16}/> Reset</button>
            <button type="button" aria-label="Zoom out" onClick={zoomOut}><Minus size={18}/></button>
            <button type="button" aria-label="Zoom in" onClick={zoomIn}><Plus size={18}/></button>
            <button type="button" aria-label="Sound" aria-pressed={sound} onClick={toggleSound}>{sound ? <Volume2 size={18}/> : <VolumeX size={18}/>}</button>
          </div>
          <ThemeHud className="phone-themes" creativeToggle={false}/>
          <h3>Controls</h3>
          <p>Drag the left stick to walk. Swipe the scene to look around.</p>
          <StageToolbar closeMenu={close} />
        </div>
      </dialog>
    </div>
  );
}
