"use client";

import { useEffect, useRef } from "react";

/**
 * Points an anchored character at the pointer. The element keeps its place on
 * the page; only `--look-x` / `--look-y` change, both clamped to -1…1, so the
 * stylesheet can lean the eyes, head, and torso toward the cursor.
 */
export function useCursorLook<T extends HTMLElement>() {
  const ref = useRef<T>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const setLook = (x: number, y: number) => {
      node.style.setProperty("--look-x", `${x}`);
      node.style.setProperty("--look-y", `${y}`);
    };

    let frame = 0;
    let x = 0;
    let y = 0;
    const draw = () => {
      frame = 0;
      if (document.pointerLockElement) return;
      const bounds = node.getBoundingClientRect();
      const offsetX = x - (bounds.left + bounds.width / 2);
      const offsetY = y - (bounds.top + bounds.height / 2);
      // Far-away pointers get a full lean, close ones only a nudge.
      const distance = Math.max(1, Math.hypot(offsetX, offsetY));
      const strength = Math.min(1, distance / 180);
      setLook((offsetX / distance) * strength, (offsetY / distance) * strength);
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch" || document.pointerLockElement) return;
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const onRest = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      setLook(0, 0);
    };

    window.addEventListener("pointermove", onMove);
    document.documentElement.addEventListener("mouseleave", onRest);
    window.addEventListener("blur", onRest);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("mouseleave", onRest);
      window.removeEventListener("blur", onRest);
    };
  }, []);

  return ref;
}
