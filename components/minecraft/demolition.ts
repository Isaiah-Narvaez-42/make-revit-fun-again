import { create } from "zustand";

export const DEFAULT_BREAK = 11;
export const MAX_BREAK = 500;
export function breakCount(value: number) {
  return Number.isFinite(value) ? Math.max(1,Math.min(MAX_BREAK,Math.round(value))) : DEFAULT_BREAK;
}
export const useDemolition = create(() => ({
  gravity:false,
  count:DEFAULT_BREAK,
  status:"" as "" | "Checking supports…" | "Gravity unavailable",
}));
