"use client";

import { useEffect, useRef, useSyncExternalStore, type PointerEvent } from "react";
import { ArrowBigUp, Box, Crosshair, Pickaxe } from "lucide-react";
import { useStore } from "zustand";
import { creationStore } from "@/components/sketch-to-3d/core/creationStore";
import { resetTouch, touchAction, touchInput } from "@/components/controls/touchInput";

const query = "(any-pointer: coarse)";
function subscribe(notify: () => void) {
  const media = matchMedia(query);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}
export function useTouchScreen() {
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches, () => false);
}

export function TouchControls({ laser, onPlay }: { laser: boolean; onPlay: () => void }) {
  const editing = useStore(creationStore, (s) => !!s.selectedId);
  const root = useRef<HTMLDivElement>(null);
  const pad = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const surface = root.current?.parentElement?.querySelector<HTMLElement>(".scene-canvas-wrap");
    if (!surface || editing) return;
    let finger: number | null = null;
    let x = 0, y = 0;
    const start = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== "touch" || finger !== null) return;
      surface.setPointerCapture(e.pointerId);
      finger = e.pointerId;
      x = e.clientX;
      y = e.clientY;
    };
    const move = (e: globalThis.PointerEvent) => {
      if (finger !== e.pointerId) return;
      touchInput.dx += e.clientX - x;
      touchInput.dy += e.clientY - y;
      x = e.clientX;
      y = e.clientY;
    };
    const end = (e: globalThis.PointerEvent) => {
      if (finger === e.pointerId) finger = null;
    };
    // A tap must not turn into a mouse-lock request in drei.
    const click = (e: MouseEvent) => {
      if ("pointerType" in e && e.pointerType === "touch") e.stopPropagation();
    };
    const reset = () => {
      finger = null;
      resetTouch();
      if (pad.current) pad.current.style.transform = "";
    };
    surface.addEventListener("pointerdown", start);
    surface.addEventListener("pointermove", move);
    surface.addEventListener("lostpointercapture", end);
    surface.addEventListener("click", click, true);
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", reset);
    return () => {
      reset();
      surface.removeEventListener("pointerdown", start);
      surface.removeEventListener("pointermove", move);
      surface.removeEventListener("lostpointercapture", end);
      surface.removeEventListener("click", click, true);
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", reset);
    };
  }, [editing]);

  function steer(e: PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    const scale = Math.max(rect.width * 0.3, Math.hypot(x, y));
    touchInput.x = x / scale;
    touchInput.y = y / scale;
    if (pad.current) pad.current.style.transform = `translate(${30*x/scale}%, ${30*y/scale}%)`;
  }

  if (editing) return null;
  return (
    <div className="touch-controls" ref={root} onPointerDown={onPlay}>
      <div className="walk-pad" role="group" aria-label="Drag to walk"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); steer(e); }}
        onPointerMove={steer}
        onLostPointerCapture={() => {
          touchInput.x = touchInput.y = 0;
          if (pad.current) pad.current.style.transform = "";
        }}>
        <div ref={pad}><span /></div>
      </div>
      <div className="touch-actions">
        {!laser && <button type="button" aria-label="Place" onClick={() => touchAction(2)}><Box size={21}/></button>}
        <button type="button" aria-label={laser ? "Fire" : "Break"} onClick={() => touchAction(0)}>{laser ? <Crosshair size={23}/> : <Pickaxe size={21}/>}</button>
        <button type="button" aria-label="Jump" onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          touchInput.jump = true;
        }} onLostPointerCapture={() => { touchInput.jump = false; }}><ArrowBigUp size={26} fill="currentColor"/></button>
      </div>
    </div>
  );
}
