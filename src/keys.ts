/** Something to type in, where Ctrl+Z takes back letters. A slider, a tick or a list isn't. */
const NOT_TYPED = ["range", "checkbox", "radio", "button", "submit", "file", "color"];
export const isTyping = (on: EventTarget | null): boolean => on instanceof HTMLTextAreaElement || (on instanceof HTMLInputElement && !NOT_TYPED.includes(on.type));
/** Whether keys pressed mean undo or redo: Ctrl or Cmd with Z, with Shift, or with Y. */
export const undoKey = (e: Pick<KeyboardEvent, "metaKey" | "ctrlKey" | "shiftKey" | "key">): "undo" | "redo" | undefined => {
  const k = e.key.toLowerCase();
  return !(e.metaKey || e.ctrlKey) ? undefined : k === "y" || (k === "z" && e.shiftKey) ? "redo" : k === "z" ? "undo" : undefined;
};
/**
 * Tells each time something is taken hold of, or gone into with the keyboard: what is dragged or typed until the
 * next time is one undo step. A hand resting on the screen while the pen drags is no new hold.
 */
export function watchHolds(each: () => void): () => void {
  let pen = false;
  const down = (e: PointerEvent) => { if (e.pointerType === "touch" && pen) return; if (e.pointerType === "pen") pen = true; each(); };
  const up = (e: PointerEvent) => { if (e.pointerType === "pen") pen = false; };
  window.addEventListener("pointerdown", down, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", up, true);
  window.addEventListener("focusin", each, true);
  return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("pointerup", up, true); window.removeEventListener("pointercancel", up, true); window.removeEventListener("focusin", each, true); };
}
