"use client";

import { useEffect, useState } from "react";
import {
  ExitFullscreenIcon,
  FullscreenIcon,
  ResetIcon,
} from "./icons";
import GestureTracker from "@/components/gesture/GestureTracker";
import HeroHud from "@/components/world/HeroHud";
import { AbilityEmblems } from "@/components/world/AbilityEmblems";
import { DinoFragments } from "@/components/world/DinoFragments";
import { DinoPickup, DinoReveal } from "@/components/world/DinoPanel";
import { LaserTag } from "@/components/lasertag/LaserTag";
import { LaserTagHud } from "@/components/lasertag/LaserTagHud";
import FloodHud from "@/components/world/FloodHud";
import { MinecraftViewport } from "./MinecraftViewport";
import { TouchControls, useTouchScreen } from "./TouchControls";
import { Layers3, Footprints, Scan } from "lucide-react";
import { togglePlan, usePlan } from "../minecraft/overhead";
import { PhoneMenu } from "./PhoneMenu";
import { DemandLegend, DesktopSettings } from "./BlockSettings";
import { MiniMap } from "./MiniMap";
import { MODES } from "./modes";
import { usePlayground } from "./playground-context";
import { SketchOverlay } from "./SketchOverlay";
import { StageToolbar } from "./StageToolbar";
import { ThemeHud } from "@/components/world/ThemeHud";
import {
  useControlMode,
  type ControlModeId,
} from "@/components/controls/controlModeStore";
import TreasureHud from "@/components/world/TreasureHud";
import PowerupHud from "@/components/world/PowerupHud";
import { SketchToWorld } from "@/components/sketch-to-3d/SketchToWorld";
import { PaletteHUD } from "@/components/sketch3d/ui/PaletteHUD";
import type { ModeId } from "./modes";
import { useGridPoints } from "@/lib/use-grid-points";
import { useBuildingStore } from "@/lib/building-store";

function BuildingStatus() {
  const { isLoading, error, incomplete } = useGridPoints();
  const select = useBuildingStore(s => s.select);
  const activeId = useBuildingStore(s => s.activeId);
  if (!isLoading && !error && !incomplete) return null;
  return (
    <div className="building-status" role="status">
      {isLoading ? "Loading building…" : error ? "Building failed to load." : "Some layers are missing."}
      {!isLoading && <button type="button" onClick={() => void select(activeId)}>Retry</button>}
    </div>
  );
}

/**
 * First-run nudge inside the viewport. The control mode wins over the activity:
 * "Click to look around" is a lie in keyboard and hands mode, and being told to
 * click something that will not respond is worse than no hint at all.
 */
function lookHint(control: ControlModeId, mode: ModeId): string {
  if (control === "keyboard") return "Arrow keys to look · WASD to walk";
  if (control === "hands") return "Turn your head to look around";
  if (control === "crayon") return "Draw on the picture";
  if (control === "draw") return "Click to look, then hold to draw";
  if (mode === "lasertag") return "Click to take aim";
  if (mode === "race") return "Click to look, WASD to run";
  return "Click to look around";
}

export function ModelStage() {
  const {
    mode,
    stageRef,
    fullscreen,
    toggleFullscreen,
    resetView,
    fov,
    sceneEpoch,
    markSpun,
    spun,
    zoomIn,
    zoomOut,
  } = usePlayground();
  const control = useControlMode();
  const touch = useTouchScreen();
  const plan = usePlan(s=>s.open);
  useEffect(() => {
    if(mode !== "explore") togglePlan(false);
    const escape = (e: KeyboardEvent) => { if(e.key==="Escape") togglePlan(false); };
    window.addEventListener("keydown",escape);
    return () => { window.removeEventListener("keydown",escape); togglePlan(false); };
  },[mode]);
  const drive = touch && (control === "pointerlock" || control === "keyboard");
  const config = MODES[mode];
  const [pointerLocked, setPointerLocked] = useState(false);

  useEffect(() => {
    const onLock = () => {
      const locked = Boolean(document.pointerLockElement);
      setPointerLocked(locked);
      if (locked) markSpun();
    };
    document.addEventListener("pointerlockchange", onLock);
    return () => document.removeEventListener("pointerlockchange", onLock);
  }, [markSpun]);

  return (
    <section
      ref={stageRef}
      data-expanded={fullscreen}
      className="model-stage"
      onContextMenu={(event) => {
        if (event.target instanceof Element && !event.target.closest("input,textarea,[contenteditable=true],a,dialog")) {
          event.preventDefault();
        }
      }}
      aria-label="Interactive architectural model"
    >
      <PhoneMenu />
      <div className="stage-top">
        <div>
          <span className="mode-pill">{config.pill}</span>
          <h2>{config.title}</h2>
        </div>
        <div className="stage-actions">
          <DesktopSettings />
          <button
            type="button"
            className="round-action"
            aria-label="Reset model view"
            title="Reset view"
            onClick={resetView}
          >
            <ResetIcon />
          </button>
          <button
            type="button"
            className="round-action"
            aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            aria-pressed={fullscreen}
            title={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            onClick={toggleFullscreen}
          >
            {fullscreen ? <ExitFullscreenIcon /> : <FullscreenIcon />}
          </button>
        </div>
      </div>

      {/* `data-control` is here rather than only in the toolbar so the CSS can
          stand the flat sketch overlay down when the child asks for real 3D
          lines — it is a sibling of the look-lock element, so while it is up it
          swallows the click that would grab the pointer. */}
      <div
        className={`model-viewport mode-${mode}`}
        data-mode={mode}
        data-control={control}
      >
        <MinecraftViewport
          fov={touch ? Math.min(85, fov + 20) : fov}
          sceneEpoch={sceneEpoch}
          onPlay={markSpun}
          touch={touch}
        >
          {mode === "lasertag" ? <LaserTag /> : null}
          {/* The hunt is Treasure Hunt's, not the whole playground's: the
              other modes stay uncluttered, and nothing is collectable in
              them. */}
          {mode === "treasure" ? (
            <>
              <AbilityEmblems />
              <DinoFragments />
            </>
          ) : null}
        </MinecraftViewport>
        <BuildingStatus />
        <DemandLegend />
        {mode==="explore" && <button type="button" className="plan-toggle" aria-pressed={plan}
          aria-label={plan?"Return to walking":"Overhead view"} title={plan?"Return to walking":"Overhead view"}
          onClick={()=>togglePlan(!plan)}>
          {plan ? <Footprints size={20}/> : <Layers3 size={20}/>}<span>{plan?"Walk":"Overhead"}</span>
        </button>}
        {plan ? <PlanTools/> : <>
        {/* Keyboard mode never takes the lock, but the centre of the screen is
            still where the arrow keys aim, so it needs the reticle just as
            much. */}
        {drive ? <TouchControls key={mode} laser={mode === "lasertag"} onPlay={markSpun} /> : null}
        {drive || pointerLocked || control === "keyboard" ? (
          <div className="crosshair" aria-hidden />
        ) : null}
        {mode === "lasertag" ? <LaserTagHud /> : null}
        {/* Water depth, breath and the drowned card. Only in the race: every
            other mode runs creative, where the flood is frozen and there is
            nothing for this to report. */}
        {mode === "race" ? <FloodHud className="world-hud-water" /> : null}

        <div className={`orbit-hint${spun ? " hidden" : ""}`}>
          <span>↔</span> {drive ? "Drag to look · Pad to walk" : lookHint(control, mode)}
        </div>

        {/* No 🛠 Creative button: the activity rail owns creative mode now. */}
        <ThemeHud
          className="stage-themes top-4 left-4 right-auto items-start"
          creativeToggle={false}
        />

        {/* The DOM half of the shared world, mounted here for the same reason
            app/minecraft/page.js mounts it: none of this can live inside
            <Canvas>, so every host of <MinecraftScene/> has to remount it by
            hand. The scene already renders <Stars/>, <Powerups/>, <Flood/>,
            <SketchController/> and <Creations/> on this page — without the
            components below the star count, the breath bar, the drown-restart
            button and the `E`/`B` key bindings simply did not exist here, with
            no error to say so.

            All of these are `absolute`, so they land inside .model-viewport
            (position: relative) rather than over the playground chrome. */}
        {/* The stars/water pills stack in the bottom-left of the viewport. Two
            modes park a panel in that same corner, so playground.css lifts the
            stack clear of them — see .world-hud-* there. */}
        {/* The star pill belongs to the other modes. Treasure Hunt has its own
            two collections — the animal powers and the dinosaur — and a third
            counter in the same corner only muddles what you are hunting. */}
        {mode !== "treasure" ? (
          <TreasureHud className="world-hud-stars" />
        ) : null}
        <PowerupHud />
        {/* top-14 rather than the default top-4: the orbit hint owns the top
            centre of this viewport. */}
        <SketchToWorld playground={mode === "sketch" ? "sketch" : "play"} modeStripClassName="top-14 z-20" />
        <PaletteHUD />

        <SketchOverlay />

        {/* Camera hand/head control for the Minecraft scene. The tracker owns
            its own Hands button, so it must live inside the viewport (the same
            box the scene fills) on every mode. */}
        <div className="gesture-tracker">
          <GestureTracker />
        </div>

        {/* Ability-card HUD (counter, unlock animation, numbered slots).
            Collection happens inside the scene, so without this a collected
            card would vanish with no feedback. */}
        {mode === "treasure" ? (
          <div className="hero-hud">
            <HeroHud />
            <DinoPickup />
            <DinoReveal />
          </div>
        ) : null}

        <div className="zoom-controls">
          <button type="button" aria-label="Zoom in" onClick={zoomIn}>
            +
          </button>
          <button type="button" aria-label="Zoom out" onClick={zoomOut}>
            −
          </button>
        </div>
        <MiniMap />
        </>}
      </div>

      <StageToolbar />
    </section>
  );
}

function PlanTools() {
  const cut = usePlan(s=>s.cut);
  return <div className="plan-tools">
    <label>{cut===100?"Roof":"Cut "+cut+"%"}
      <input type="range" min={1} max={100} aria-label="Section height" value={cut}
        onChange={e=>usePlan.setState({cut:Number(e.target.value)})}/>
    </label>
    <button type="button" aria-label="Fit building" title="Fit building"
      onClick={()=>usePlan.setState(s=>({fit:s.fit+1}))}><Scan size={20}/></button>
  </div>;
}
