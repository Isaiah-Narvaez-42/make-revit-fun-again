import { setDisplay } from "./structural-display";
import { useDemolition, useAnalysis, materials, type Analysis } from "./demolition";
import { settle } from "./settle";
import { StaticShadows } from "../canvas/StaticShadows";
import { usePlan } from "./overhead";
import { listenTouchAction } from "../controls/touchInput";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { create } from "zustand";
import {
  neighborPosition,
  occupiedPointCoords,
  useGridPoints,
  type CubeCoords,
} from "@/lib/use-grid-points";
import { useBuildingStore } from "@/lib/building-store";
import { SCENE } from "@/lib/palette";
import { useGestureStore } from "../gesture/store";
import { laserTagState } from "../lasertag/laserTagStore";
import { createSections, keyOf, type Brick as CubeInstance } from "./sections";
import { architecturalFinish, finishOf, fallTime } from "./finishes";
import { renderRuns } from "./render-runs";
import { BreakDebris, spawnBreakDebris } from "./break-fx";
import { playBreak, playPlace } from "@/components/world/sfx";
import { playerOrigin } from "./player-origin";
import { useHeroStore } from "@/components/world/store";
import {
  buildVoxelIndex,
  cellKey,
  nearestInstances,
  pickVoxel,
  type VoxelIndex,
} from "./voxel-pick";
import { THEMES, type LayerId } from "@/lib/themes";
import { useSceneTheme, useThemeStore } from "../world/themeStore";
import { sketchStore } from "../sketch3d/core/strokeStore";
import {
  applyWithoutBroadcast,
  publishLocalEdit,
} from "../multiplayer/core/editBus";
import type { EditOp } from "../multiplayer/core/protocol";

// How far the player can reach to break or place, in world units. Also caps the
// per-frame raycast, so a block across the map can't be edited by aiming at it.
const REACH = 8;


const dummy = new THREE.Object3D();
const tint = new THREE.Color();

// Pointer lock freezes the mouse, so every pick is straight down the camera's
// facing — i.e. the crosshair the page draws over the canvas.
const viewDir = new THREE.Vector3();

type CubeStore = {
  settled: ReadonlyMap<string,CubeInstance>;
  added: CubeCoords[];
  /** Coordinate keys subtracted from the merged set — see `removeCube`. */
  removed: ReadonlySet<string>;
  addCube: (x: number, y: number, z: number) => void;
  removeCube: (x: number, y: number, z: number) => void;
  removeCubes: (positions: CubeCoords[]) => void;
  /** Drop every edit. Used when a different building loads. */
  reset: () => void;
};

// Exported so gesture-driven building (GestureBuilder) can queue cubes
// without going through a pointer event.
// Every action announces itself on the edit bus after applying, so the network
// layer can mirror it to the other players. The announcement is deliberately
// AFTER the `set` and outside the updater: zustand updaters are expected to be
// pure, and a side effect inside one fires again on any future replay.
//
// `publishLocalEdit` is a no-op with nothing subscribed, so single-player
// behaviour and every existing test are unchanged.
export const useCubeStore = create<CubeStore>((set) => ({
  added: [],
  settled: new Map(),
  removed: new Set<string>(),
  addCube: (x, y, z) => {
    set((state) => {
      const key = keyOf(x, y, z);
      if (state.settled.has(key)) return state;
      // Placing where something was broken un-breaks it, rather than stacking a
      // duplicate that the mask would immediately hide again.
      const removed = new Set(state.removed);
      removed.delete(key);
      const already = state.added.some((coords) => keyOf(...coords) === key);
      return {
        removed,
        added: already ? state.added : [...state.added, [x, y, z]],
      };
    });
    publishLocalEdit({ kind: "add", positions: [[x, y, z]] });
  },
  removeCube: (x, y, z) => {
    set((state) => maskRemoved(state, [[x, y, z]]));
    publishLocalEdit({ kind: "remove", positions: [[x, y, z]] });
  },
  removeCubes: (positions) => {
    set((state) => maskRemoved(state, positions));
    publishLocalEdit({ kind: "remove", positions });
  },
  // Local only, and deliberately not published: the coordinates mean nothing
  // in the building the other players are still standing in.
  reset: () => set({ added: [], removed: new Set<string>(), settled: new Map() }),
}));

/**
 * Replay an edit that another player made.
 *
 * Goes through the ordinary store actions rather than writing state directly,
 * which is what makes this safe without any merge logic: `addCube` already
 * no-ops on a coordinate that exists, and `removed` is a Set, so applying the
 * same edit twice — or applying two players' edits in different orders on
 * different machines — lands everyone in the same state.
 *
 * Broadcasting is suppressed for the duration; without that, receiving an edit
 * would rebroadcast it and the room would amplify a single click forever.
 */
export function applyRemoteEdit(op: EditOp) {
  applyWithoutBroadcast(() => {
    const { addCube, removeCubes } = useCubeStore.getState();
    if (op.kind === "add") {
      for (const [x, y, z] of op.positions) addCube(x, y, z);
    } else {
      removeCubes(op.positions);
    }
  });
}

function maskRemoved(state: CubeStore, positions: CubeCoords[]) {
  const removed = new Set(state.removed);
  const keys = new Set<string>();
  const settled = new Map(state.settled);
  for (const coords of positions) {
    const key = keyOf(...coords);
    keys.add(key);
    settled.delete(key);
    // Seeded cubes arrive from the loaded point files, so they can't be
    // spliced out at the source. Deletion is recorded as a mask instead,
    // and the merge step subtracts it.
    removed.add(key);
  }
  return {
    settled,
    added: state.added.filter((coords) => !keys.has(keyOf(...coords))),
    removed,
  };
}

/**
 * Drop cubes that are completely surrounded — they can never be seen, but they
 * are drawn, shadowed, raycast and collided against like any other.
 *
 * The model is a voxelised building, so most of its volume is interior: this is
 * the cheapest large win available, and it compounds with everything else
 * (fewer instances makes the crosshair raycast proportionally cheaper too).
 *
 * Errors here are one-sided by construction. A cell key that fails to match its
 * neighbour — floating point drift along the lattice, say — makes a cube look
 * *exposed*, so it is kept and drawn. The failure mode is a cube too many, not
 * a hole in the wall.
 */
function cullEnclosed(cubes: CubeInstance[], size: CubeCoords): CubeInstance[] {
  const [sx, sy, sz] = size;
  if (!sx || !sy || !sz) return cubes;

  const cellOf = (p: CubeCoords) =>
    [Math.round(p[0] / sx), Math.round(p[1] / sy), Math.round(p[2] / sz)] as const;

  const occupied = new Set<number>();
  for (const cube of cubes) occupied.add(cellKey(...cellOf(cube.position)));

  const visible: CubeInstance[] = [];
  for (const cube of cubes) {
    const [ix, iy, iz] = cellOf(cube.position);
    const enclosed =
      occupied.has(cellKey(ix + 1, iy, iz)) &&
      occupied.has(cellKey(ix - 1, iy, iz)) &&
      occupied.has(cellKey(ix, iy + 1, iz)) &&
      occupied.has(cellKey(ix, iy - 1, iz)) &&
      occupied.has(cellKey(ix, iy, iz + 1)) &&
      occupied.has(cellKey(ix, iy, iz - 1));
    if (!enclosed) visible.push(cube);
  }
  return visible;
}

/**
 * The brick aimed at plus its nearest neighbours. Neighbours come from the
 * voxel index — expanding shells around the origin cell — rather than by
 * scoring every cube in the world and sorting the result.
 */
function breakCluster(
  origin: CubeInstance,
  cubes: CubeInstance[],
  index: VoxelIndex,
  extra: number,
): CubeInstance[] {
  const neighbours = nearestInstances(index, origin.position, extra)
    .map((i) => cubes[i])
    .filter((cube): cube is CubeInstance => !!cube && cube !== origin);
  return [origin, ...neighbours];
}

export const Cubes = () => {
  const reset = useCubeStore((state) => state.reset);
  const themeId = useThemeStore((state) => state.id);
  const theme = THEMES[themeId];
  const activeBuildingId = useBuildingStore((state) => state.activeId);
  const { data, blockSize } = useGridPoints();

  // Edits are coordinates in the building they were made in. Carrying them
  // into the next one leaves bricks floating in mid-air and holes punched
  // through walls that were never broken.
  useEffect(() => {
    reset();
  }, [activeBuildingId, reset]);

  const world = useMemo(() => createSections(occupiedPointCoords(data.points).map(point => ({
    position: point.position, layer: point.layer,
    color: theme.layers[point.layer as LayerId] ?? point.color,
  })), blockSize, theme.playerBlock), [data.points, blockSize, theme]);

  return <>
    <InstancedCubes world={world} size={blockSize} />
    <BreakDebris size={blockSize} />
  </>;
};

type World = ReturnType<typeof createSections>;

const Section = memo(function Section({ bricks, size, index }: { index:VoxelIndex; bricks: CubeInstance[]; size: CubeCoords }) {
  const theme = useSceneTheme();
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const cubes = useMemo(() => cullEnclosed(bricks,size), [bricks,size]);
  const {view,gravity,magnify}=useDemolition();
  const active=gravity || view!==0;
  const result=useAnalysis(s=>s.result);
  const runs = useMemo(() => active ? cubes.map((_,start)=>({start,axis:1,low:0,high:0})) :
    renderRuns(cubes,buildVoxelIndex(cubes,size)), [cubes,size,active]);
  // The instance buffer only ever grows; shrinking it would remount the mesh on
  // every break. `mesh.count` below is what actually hides removed instances.
  const [capacity, setCapacity] = useState(Math.max(runs.length, 1));
  if (runs.length > capacity) {
    // Leave room for successive placements without rebuilding the mesh each time.
    setCapacity(Math.max(runs.length, Math.ceil(capacity * 1.1)));
  }

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    mesh.layers.enable(2);
    let attribute = mesh.geometry.getAttribute("finishId");
    if (!attribute || attribute.count !== capacity) {
      attribute = new THREE.InstancedBufferAttribute(new Float32Array(capacity),1);
      mesh.geometry.setAttribute("finishId", attribute);
    }
    let falls = mesh.geometry.getAttribute("fall");
    if (!falls || falls.count !== capacity) {
      falls = new THREE.InstancedBufferAttribute(new Float32Array(capacity*2),2);
      mesh.geometry.setAttribute("fall", falls);
    }
    let maxDrop = 0;
    for (let i = 0; i < runs.length; i++) {
      const { start, axis, low, high } = runs[i];
      const brick = cubes[start];
      falls.setXY(i, brick.drop ?? 0, brick.start ?? 0);
      maxDrop = Math.max(maxDrop, brick.drop ?? 0);
      attribute.setX(i, finishOf(cubes[start].layer));
      dummy.position.set(...cubes[start].position);
      dummy.position.setComponent(axis, cubes[start].position[axis] + (low + high) * size[axis] / 2);
      dummy.scale.set(1, 1, 1).setComponent(axis, high - low + 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tint.set(cubes[start].color));
    }
    falls.needsUpdate = true;
    attribute.needsUpdate = true;
    mesh.count = runs.length;
    mesh.instanceMatrix.needsUpdate = true;
    // `setColorAt` creates the attribute on first use, so this can't be hoisted.
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // InstancedMesh.raycast rejects against the instance bounding sphere first,
    // so it has to be refreshed or newly-placed cubes become unpickable.
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) mesh.boundingSphere.radius += maxDrop;
  }, [capacity, cubes, runs, size]);
  useLayoutEffect(()=>{
    if(meshRef.current) setDisplay(meshRef.current,index,cubes,active?result:null,view,magnify);
  },[index,cubes,capacity,result,active,view,magnify]);

  return (
      <instancedMesh
        key={capacity}
        ref={meshRef}
        args={[undefined, undefined, capacity]}

        castShadow
        receiveShadow
      >
        <boxGeometry args={size} />
        {/* White base so per-instance layer colours come through as authored. */}
        <meshStandardMaterial
          onBeforeCompile={architecturalFinish}
          roughness={theme.cubeRoughness}
          metalness={theme.cubeMetalness}
        />
      </instancedMesh>
  );
});

function InstancedCubes({ world, size }: {
  world: World; size: CubeCoords;
}) {
  useGravity(world);
  const { cubes, index: voxelIndex } = world;
  const [snapshot,setSnapshot] = useState(() => ({ world, chunks:new Map(world.chunks) }));
  const chunks = snapshot.world === world ? snapshot.chunks : world.chunks;
  const fast = useThemeStore(state=>state.fast);
  const plan = usePlan(state=>state.open);
  const camera = useThree((state) => state.camera);
  const addCube = useCubeStore((state) => state.addCube);
  const removeCubes = useCubeStore((state) => state.removeCubes);
  const [hovered, setHovered] = useState<number | null>(null);
  // The pointerdown handler needs the pick synchronously, and React state is a
  // frame behind, so the authoritative copy lives in a ref. `hovered` exists
  // only to drive the highlight render.
  // The normal is a plain axis vector, not a THREE.Vector3: the voxel walk knows
  // which face it crossed, and neighborPosition only reads x/y/z.
  const hit = useRef<{
    index: number;
    normal: { x: number; y: number; z: number };
  } | null>(null);

  const clearHit = useCallback(() => {
    if (!hit.current) return;
    hit.current = null;
    setHovered(null);
  }, []);

  useLayoutEffect(() => {
    function sync({removed, added, settled}: CubeStore) {
      if (world.sync(removed, added, settled) || snapshot.world !== world) {
        clearHit();
        setSnapshot({world, chunks:new Map(world.chunks)});
      }
    }
    sync(useCubeStore.getState());
    return useCubeStore.subscribe(sync);
  }, [world, snapshot.world, clearHit]);

  /**
   * Break the brick at an instance index, with its cluster, debris and sound.
   * Shared by the left click and the gesture so the two can't drift apart — and
   * so the gesture picks up anything added to the mouse path later.
   *
   * Takes the index into the authoritative cube array rather than a position
   * read back out of the instance matrix: that buffer is Float32, and these are
   * voxelised model coordinates rather than a tidy integer grid, so the round
   * trip shifts the low digits. keyOf's 4dp rounding would currently absorb
   * that, but relying on it would make deletion depend on a rounding choice
   * made elsewhere.
   */
  const breakAt = useCallback(
    (index: number) => {
      const target = cubes[index];
      if (!target) return;
      const cluster = breakCluster(target, cubes, voxelIndex, useDemolition.getState().count - 1);
      removeCubes(cluster.map((cube) => cube.position));
      spawnBreakDebris(cluster.slice(0,24), size);
      playBreak(cluster.length);
    },
    [removeCubes, voxelIndex, cubes, size],
  );

  useFrame((_,delta) => {
    // Large geometry uploads should not skip the entire drop on slow devices.
    fallTime.value += Math.min(delta, 0.05);
    // Consumed up front, even when nothing is under the crosshair: a queued
    // break that missed should be dropped, not held until the player happens to
    // aim at a block later.
    const breakQueued = useGestureStore.getState().consumeBreak();
    if (!voxelIndex.cells.size || usePlan.getState().open) return clearHit();

    // Marching the voxel grid is a couple of dozen map lookups regardless of
    // world size, so this can run every frame again — the throttle this
    // replaces existed only to make an O(instances) raycast affordable.
    camera.getWorldDirection(viewDir);
    const found = pickVoxel(voxelIndex, camera.position, viewDir, REACH);
    if (!found) return clearHit();
    if (hit.current?.index !== found.instanceId) setHovered(found.instanceId);
    hit.current = { index: found.instanceId, normal: found.normal };

    // Laser Tag owns breaking while a round is live — same gate as pointerdown.
    // `found.instanceId` rather than `hit.current.index`: they hold the same
    // value (it was assigned from `found` three lines up), but reading the local
    // keeps this independent of the ref.
    if (breakQueued && !laserTagState.active) breakAt(found.instanceId);
  });

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      // Listen on the document, not the canvas: drei's PointerLockControls
      // locks r3f's event target — the wrapper div above the canvas — and a
      // locked element receives mouse events itself rather than passing them
      // down to its descendants. Any held lock means the scene owns the mouse.
      // This also skips the first click, the one that grabs the lock, which
      // shouldn't edit the world.
      if (document.pointerLockElement) act(e.button);
    };
    const act = (button: number) => {
      // Draw mode owns the left mouse button — see
      // docs/specs/2026-08-22-sketch-3d-design.md §6.1. Without this, every
      // stroke would also smash whatever block the crosshair passed over.
      // (Selection needs no guard here: it releases pointer lock, so the check
      // above has already returned.)
      if (usePlan.getState().open || sketchStore.getState().drawMode) return;
      // Laser Tag owns the left button while it is running — a shot must not
      // also demolish the arena you are hunting in. Right-click placement goes
      // with it, which is what you want mid-round.
      if (laserTagState.active) return;
      const current = hit.current;
      if (!current) return;
      const target = cubes[current.index];
      if (!target) return;
      if (button === 0) {
        // Spider owns the left button: it shoots a web instead. Without this
        // a click both fired the web and smashed the surface being aimed at,
        // which then dropped the player.
        if (useHeroStore.getState().active.includes("climb")) return;
        breakAt(current.index);
      } else if (button === 2) {
        // Instances are translation-only, so the local face normal is already
        // the world-space unit axis pointing out of the face that was hit.
        addCube(
          ...neighborPosition(target.position, current.normal, size),
        );
        playPlace();
      }
    };
    // Only while the scene holds the mouse — otherwise this would swallow the
    // context menu for the ordinary page chrome around the canvas.
    const onContextMenu = (e: MouseEvent) => {
      if (document.pointerLockElement) e.preventDefault();
    };
    const stopTouch = listenTouchAction(act);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("contextmenu", onContextMenu);
    return () => {
      stopTouch();
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("contextmenu", onContextMenu);
    };
  }, [addCube, breakAt, cubes, size]);

  const hoverPos = hovered != null ? cubes[hovered]?.position : undefined;
  const half = useMemo<CubeCoords>(() => [size[0] / 2, size[1] / 2, size[2] / 2], [size]);



  return (
    <>
      <StaticShadows deps={[chunks, fast, plan]} />
      {Array.from(chunks, ([id, bricks]) => <Section key={id} index={voxelIndex} bricks={bricks} size={size} />)}
      <NearbyColliders world={world} revision={chunks} half={half} />
      {hoverPos && (
        <mesh position={hoverPos} scale={1.02} raycast={() => {}}>
          <boxGeometry args={size} />
          <meshBasicMaterial
            color={SCENE.highlight}
            transparent
            opacity={0.35}
            depthWrite={false}
          />
        </mesh>
      )}
    </>
  );
}

// Physics is culled to the player's immediate surroundings. The Rhino grid
// seeds thousands of cubes, and mounting a collider for every one of them cost
// ~1.2s of blocked main thread at load. Only blocks the player can actually
// walk into need to exist to Rapier — the rest are scenery.
/** Horizontal reach around the capsule — a 10-unit sphere around the camera
 *  let a dense wall eat the whole budget, then stairs underfoot had no
 *  collider until one popped in around the body. */
const COLLIDER_RADIUS = 4;
const COLLIDER_HEIGHT = 3;
const MAX_COLLIDERS = 1024;
const REBUILD_DISTANCE = 1.2;

function NearbyColliders({
  world, revision,
  half,
}: {
  world: World; revision: Map<number,CubeInstance[]>;
  half: CubeCoords;
}) {
  const [nearby, setNearby] = useState<CubeCoords[]>([]);
  // Sentinel: infinitely far from anywhere, so the first frame always builds.
  const builtAt = useRef(new THREE.Vector3(Infinity, Infinity, Infinity));

  const rebuild = useCallback(
    (origin: THREE.Vector3) => {
      const radiusSq = COLLIDER_RADIUS * COLLIDER_RADIUS;
      const inRange: { coords: CubeCoords; distanceSq: number }[] = [];
      for (const section of world.nearby(origin.x, origin.y, origin.z, COLLIDER_RADIUS, COLLIDER_HEIGHT)) for (const cube of section) {
        const coords = cube.position;
        const dx = coords[0] - origin.x;
        const dy = coords[1] - origin.y;
        const dz = coords[2] - origin.z;
        if (Math.abs(dy) > COLLIDER_HEIGHT) continue;
        const planarSq = dx * dx + dz * dz;
        if (planarSq > radiusSq) continue;
        inRange.push({ coords, distanceSq: planarSq + dy * dy });
      }
      // Nearest-first, so the cap trims the blocks least able to be reached
      // before the next rebuild.
      inRange.sort((a, b) => a.distanceSq - b.distanceSq);

      const next = inRange.slice(0, MAX_COLLIDERS).map(({ coords }) => coords);
      setNearby(next);
      builtAt.current.copy(origin);
    },
    [world],
  );

  // A block placed at arm's length must become solid immediately, so a change
  // to the cube list forces a rebuild regardless of how far the player moved.
  useEffect(() => {
    builtAt.current.set(Infinity, Infinity, Infinity);
  }, [revision]);

  useFrame(() => {
    if (
      playerOrigin.distanceToSquared(builtAt.current) <
      REBUILD_DISTANCE * REBUILD_DISTANCE
    ) {
      return;
    }
    rebuild(playerOrigin);
  });

  if (nearby.length === 0) return null;

  return (
    <RigidBody type="fixed" colliders={false}>
      {/* Keyed by coordinate: crossing a rebuild boundary changes only the
          blocks at the edge of the shell, so React keeps the colliders in the
          middle mounted instead of tearing down all of them. */}
      {nearby.map((coords) => (
        <CuboidCollider
          key={keyOf(...coords)}
          args={half}
          position={coords}
          friction={0}
        />
      ))}
    </RigidBody>
  );
}

// Keep support searches off the input/render thread. Never apply an old
// answer after an edit, a model change, a restore or a disabled toggle.
export function useGravity(world: World) {
  const gravity = useDemolition(s=>s.gravity);
  const active = useDemolition(s=>s.gravity || s.view!==0);
  const load = useDemolition(s=>s.load);
  const damage = useDemolition(s=>s.damage && s.gravity);
  useEffect(() => {
    if (!active || !world.cubes.length) return;
    function unavailable() {
      useDemolition.setState({gravity:false,view:0,damage:false,status:"Gravity unavailable"});
    }
    let worker: Worker;
    try {
      worker = new Worker("/structure-v1.js?v=2",{type:"module"});
    } catch {
      unavailable();
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    let failure: ReturnType<typeof setTimeout>;
    let busy = false;
    let submitted: CubeStore;
    let offsets: Int32Array, ids: Uint32Array;
    function check() {
      if (busy) return;
      busy = true;
      submitted = useCubeStore.getState();
      const { cells, origin, size } = world.index;
      const ground = Math.round((size[1]/2-origin[1])/size[1]);
      const keys = new Float64Array(cells.size);
      ids=new Uint32Array(cells.size);
      offsets=new Int32Array(world.cubes.length).fill(-1);
      const types=new Uint8Array(cells.size);
      let i=0;
      cells.forEach((id,key)=>{
        keys[i]=key;
        ids[i]=id;
        offsets[id]=9*i;
        types[i++]=materials[world.cubes[id].layer ?? ""] ?? 0;
      });
      useDemolition.setState({status:"Checking supports…"});
      worker.postMessage({keys,ground,types,load,gravity},[keys.buffer,types.buffer]);
    }
    function schedule() {
      clearTimeout(failure);
      clearTimeout(timer);
      timer = setTimeout(check,100);
    }
    worker.onerror = unavailable;
    worker.onmessage = ({data}:MessageEvent<Omit<Analysis,"offsets"> & {moves?:Float64Array}>) => {
      busy = false;
      const now=useDemolition.getState();
      if(now.gravity!==gravity || now.load!==load || (now.gravity && now.damage)!==damage) return;
      if (useCubeStore.getState() !== submitted) return schedule();
      useDemolition.setState({status:""});
      if (data.moves) {
        useCubeStore.setState(settle(world,submitted,data.moves,fallTime.value));
        return;
      }
      useAnalysis.setState({result:{...data,offsets}});
      // Each wave permanently removes at least one occupied cell. Recheck
      // after every wave and fall, including when the last support breaks.
      if(damage && data.failures.length){
        failure=setTimeout(()=>{
          if(submitted!==useCubeStore.getState() || !useDemolition.getState().damage || !useDemolition.getState().gravity) return;
          useCubeStore.setState(maskRemoved(submitted,data.failures.map(i=>world.cubes[ids[i]].position)));
        },data.peak>2 ? 180 : 400);
      }
    };
    const unsubscribe = useCubeStore.subscribe(schedule);
    schedule();
    return () => {
      clearTimeout(timer);
      clearTimeout(failure);
      unsubscribe();
      worker.terminate();
      useAnalysis.setState({result:null});
      if (useDemolition.getState().status==="Checking supports…") useDemolition.setState({status:""});
    };
  },[active,gravity,damage,load,world]);
}
