import { COPY } from "./copy";

/**
 * Every key there is, with the button that does the same: `name` is what that button is called. A key without a button
 * can't be written down here, and `test/touch.test.mjs` fails when no button on screen uses `tip` with its id.
 * `held`: what holding another key does meanwhile, and `as` the button for that.
 */
type Key = { name: string; keys: readonly string[]; shift?: true; ctrl?: true; /** With Alt, as a browser has them. */ alt?: true; held?: { key: string; as: string } };
export const KEYS = {
  undo: { name: COPY.undo, keys: ["z"], ctrl: true },
  redo: { name: COPY.redo, keys: ["y"], ctrl: true },
  back: { name: COPY.goBack, keys: ["arrowleft"], alt: true },
  forward: { name: COPY.goForward, keys: ["arrowright"], alt: true },
  pick: { name: COPY.pickTool, keys: ["v"] },
  paint: { name: COPY.brush, keys: ["b"] },
  erase: { name: COPY.eraser, keys: ["e"] },
  dodge: { name: COPY.dodge, keys: ["o"], held: { key: "Alt", as: COPY.burn } },
  burn: { name: COPY.burn, keys: ["o"], shift: true, held: { key: "Alt", as: COPY.dodge } },
  push: { name: COPY.liquify, keys: ["w"] },
  smudge: { name: COPY.smudge, keys: ["u"] },
  dropper: { name: COPY.dropper, keys: ["i"] },
  mirror: { name: COPY.mirror, keys: ["m"] },
  select: { name: COPY.select, keys: ["l"] },
  transform: { name: COPY.transform, keys: ["t"] },
  move: { name: COPY.move, keys: ["h"], held: { key: "Space", as: COPY.move } },
  smaller: { name: COPY.size, keys: ["["] },
  larger: { name: COPY.size, keys: ["]"] },
  fit: { name: COPY.fitShort, keys: ["0"] },
  whole: { name: COPY.wholeCharacter, keys: ["s"] },
  pinned: { name: COPY.hidePinned, keys: ["s"], shift: true },
  grey: { name: COPY.inGrey, keys: ["c"] },
  compare: { name: COPY.compare, keys: ["p"] },
  guide: { name: COPY.guide, keys: ["g"] },
} as const satisfies Record<string, Key>;
export type KeyId = keyof typeof KEYS;

const WRITTEN: Record<string, string> = { arrowleft: "←", arrowright: "→" };
/** The key as it is written beside a menu row: "Ctrl Z". */
export const keyHint = (id: KeyId): string => { const k: Key = KEYS[id]; return [k.ctrl && "Ctrl", k.alt && "Alt", k.shift && "Shift", WRITTEN[k.keys[0]!] ?? k.keys[0]!.toUpperCase()].filter(Boolean).join(" "); };
/** The tooltip of a button that has a key: its name, and the key. `name`: where the button is called something else just now. */
export const tip = (id: KeyId, name?: string): string => {
  const k: Key = KEYS[id], held = k.held && (k.held.as === k.name ? `, ${k.held.key}` : `, ${COPY.heldFor(k.held.key, k.held.as)}`);
  return `${name ?? k.name} (${keyHint(id)}${held ?? ""})`;
};
/** The key pressed, by its id. Ctrl and Cmd are the browser's but for undo; with Alt they are how some keyboards type [ and ]. */
export const keyOf = (e: Pick<KeyboardEvent, "key" | "shiftKey" | "ctrlKey" | "metaKey" | "altKey">): KeyId | undefined => {
  const steps = undoKey(e);
  if (steps || ((e.ctrlKey || e.metaKey) && !e.altKey)) return steps;
  const its = (Object.entries(KEYS) as [KeyId, Key][]).filter(([, k]) => !k.ctrl && (!k.alt || e.altKey) && k.keys.includes(e.key.toLowerCase()));
  return (its.find(([, k]) => !!k.shift === e.shiftKey) ?? its.find(([, k]) => !k.shift))?.[0];
};

/** Hears every key of the list. `steps` and `rest`: whether undo and redo, and the others, do anything just now. */
export function listenForKeys(act: () => Record<KeyId, () => void>, may: { steps: () => boolean; rest: () => boolean; /** Alt means something to the tool in hand. */ alt: () => boolean }): () => void {
  const key = (e: KeyboardEvent) => {
    const id = keyOf(e);
    if (isTyping(e.target)) return;
    if (id === "undo" || id === "redo") {
      if (!may.steps()) return;
      e.preventDefault();
      act()[id]();
      return;
    }
    if (id === "back" || id === "forward") {
      // Or the browser leaves the app.
      e.preventDefault();
      if (may.rest()) act()[id]();
      return;
    }
    if (!may.rest() || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    // It shouldn't open the browser's menu too.
    if (e.key === "Alt" && may.alt()) e.preventDefault();
    if (id) act()[id]();
  };
  window.addEventListener("keydown", key);
  return () => window.removeEventListener("keydown", key);
}
/** Space, for as long as it is held. */
export function listenForSpace(set: (held: boolean) => void): () => void {
  const key = (e: KeyboardEvent) => {
    if (e.code !== "Space" || (e.target instanceof HTMLInputElement && e.target.type === "text") || e.target instanceof HTMLSelectElement) return;
    e.preventDefault();
    set(e.type === "keydown");
  };
  window.addEventListener("keydown", key);
  window.addEventListener("keyup", key);
  return () => { window.removeEventListener("keydown", key); window.removeEventListener("keyup", key); };
}
/** Escape: what it closes has a button that closes it too. */
export function listenForEscape(close: () => void): () => void {
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
  window.addEventListener("keydown", key);
  return () => window.removeEventListener("keydown", key);
}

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
 * next time is one undo step. A hand resting on the screen while the pen drags is no new hold, and neither is the
 * focus that a press itself gives: a drag that changes something as it starts stays one step.
 */
export function watchHolds(each: () => void): () => void {
  let pen = false;
  const pressed = new Set<number>();
  const down = (e: PointerEvent) => { pressed.add(e.pointerId); if (e.pointerType === "touch" && pen) return; if (e.pointerType === "pen") pen = true; each(); };
  const up = (e: PointerEvent) => { pressed.delete(e.pointerId); if (e.pointerType === "pen") pen = false; };
  const into = () => { if (!pressed.size) each(); };
  window.addEventListener("pointerdown", down, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", up, true);
  window.addEventListener("focusin", into, true);
  return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("pointerup", up, true); window.removeEventListener("pointercancel", up, true); window.removeEventListener("focusin", into, true); };
}
