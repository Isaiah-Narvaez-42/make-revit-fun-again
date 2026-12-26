// Sampled by the same frame loops as keyboard input, without React updates.
export const touchInput = { x: 0, y: 0, jump: false, dx: 0, dy: 0 };

export function resetTouch() {
  touchInput.x = touchInput.y = touchInput.dx = touchInput.dy = 0;
  touchInput.jump = false;
}

export function touchAction(button: 0 | 2) {
  document.dispatchEvent(new CustomEvent("playground-action", { detail: button }));
}

export function listenTouchAction(action: (button: number) => void) {
  const listener = (event: Event) => action((event as CustomEvent<number>).detail);
  document.addEventListener("playground-action", listener);
  return () => document.removeEventListener("playground-action", listener);
}
