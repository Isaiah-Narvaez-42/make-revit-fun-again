import { create } from "zustand";

export const DEFAULT_BREAK = 11;
export const MAX_BREAK = 500;
export function breakCount(value: number) {
  return Number.isFinite(value) ? Math.max(1,Math.min(MAX_BREAK,Math.round(value))) : DEFAULT_BREAK;
}
export const useDemolition = create(() => ({
  gravity:false,
  view:0, damage:false, load:1, magnify:1,
  count:DEFAULT_BREAK,
  status:"" as "" | "Checking supports…" | "Gravity unavailable",
}));

export const views = ["Finishes", "Demand / capacity", "Carried load", "Base reactions", "Tributary zones", "Displacement", "Load paths"] as const;
export const actions = ["Base","Compression","Bending","Shear","Buckling"];
export const materials: Record<string,number> = {
  "A-WALL":1,wood:2,"S-STRS":2,metal:3,stone:4,"A-COLS":4,"S-FNDN":4,"A-FLOR":4,
  glass:5,"A-CLNG":6,"I-WALL":6
};
export type Analysis = ReturnType<typeof import("../../public/structure-v1.js").analyse> & {
  offsets: Int32Array;
};
export const useAnalysis = create(() => ({result:null as Analysis|null}));
