import { Surface, greyed, mapped } from "./surface";

/**
 * Every layer of one picture (a kit's slots: body, eyes, hair…), each its own Surface, with ONE undo for all of
 * them: a step remembers which layer it changed, and the budget is shared, so many layers never mean many
 * times the memory. No screens or React in here.
 */
export const MAX_STEPS = 40;
/** `tied`: undone and redone together with the step under it (a move from one layer to another is two). */
type Step = ({ id: string; data: ImageData; tied?: boolean; label?: string | undefined } | Change) & { /** Counts up, and stays with the step when it is undone and redone. */ made: number };
/** A change to the kit's lists among the strokes. `key`: the next one with the same key is the same step (dragging a slider). */
export type Change = { key?: string | undefined; tied?: boolean; label?: string | undefined; before: object; after: object; apply: (from: object, to: object) => void };
export type HistoryEntry = { index: number; label: string; undone: boolean; made: number };

export class Painting {
  // bounded: one per slot of the kit, removed with its slot (drop)
  private layers = new Map<string, Surface>();
  private past: Step[] = [];
  private future: Step[] = [];
  /** How many steps were ever made: those after a certain moment have a higher number. */
  made = 0;

  constructor(public w: number, public h: number) {}

  /** Another size: every layer and undo step goes; what should stay is put back by whoever asked. */
  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.layers.clear();
    this.past = [];
    this.future = [];
  }

  /** A slot's layer, made empty the first time it is asked for. */
  layer(id: string): Surface {
    let s = this.layers.get(id);
    if (!s) this.layers.set(id, (s = new Surface(this.w, this.h)));
    return s;
  }
  has(id: string) { return this.layers.has(id); }
  ids() { return [...this.layers.keys()]; }

  /** Forgets a deleted slot's layer and its undo steps. */
  drop(id: string) {
    this.layers.delete(id);
    const others = (s: Step) => !("data" in s) || s.id !== id;
    this.past = this.past.filter(others);
    this.future = this.future.filter(others);
  }

  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }

  /** Call before changing a layer: what it looks like now becomes an undo step. */
  remember(id: string, tied = false, label?: string) {
    // Only the layer being worked on keeps what liquify needs: it is big.
    for (const [other, s] of this.layers) if (other !== id) s.settle();
    this.push({ id, data: this.layer(id).snapshot(), tied, label });
  }
  /** Something other than paint changed: undone and redone in its turn, by what it brings. */
  note(change: Change) {
    const last = this.past.at(-1);
    if (change.key && last && !("data" in last) && last.key === change.key && !this.future.length) last.after = change.after;
    else this.push(change);
  }
  private push(step: { id: string; data: ImageData; tied?: boolean; label?: string | undefined } | Change) {
    this.past.push({ ...step, made: ++this.made });
    if (this.past.length > MAX_STEPS) { this.past.shift(); if (this.past[0]) this.past[0].tied = false; }
    this.future = [];
  }

  /** Moves what one layer has inside a loop to another layer, where it is: one undo step for the two. `greys`: what each grey becomes on the way; `grey`: its colours are left behind. */
  moveInside(loop: readonly (readonly [number, number])[], from: string, to: string, greys?: Uint8Array, grey = false, label = "Move selection") {
    this.remember(from, false, label);
    this.remember(to, true, label);
    const was = grey ? greyed(this.layer(from).canvas) : this.layer(from).canvas;
    this.layer(to).takeInside(loop, greys ? mapped(was, greys) : was);
    this.layer(from).cutInside(loop);
  }

  private swap(from: Step[], to: Step[], way: "back" | "on"): string[] {
    const ids: string[] = [];
    for (let n = 0; ; n++) {
      const step = from.pop();
      if (!step) break;
      if (!("data" in step)) { to.push({ ...step, tied: n > 0 }); if (way === "back") step.apply(step.after, step.before); else step.apply(step.before, step.after); if (!step.tied) break; continue; }
      const layer = this.layer(step.id);
      to.push({ id: step.id, data: layer.snapshot(), tied: n > 0, label: step.label, made: step.made });
      layer.restore(step.data);
      ids.push(step.id);
      if (!step.tied) break;
    }
    return ids;
  }
  /** Both give back the slots whose layers changed. */
  undo() { return this.swap(this.past, this.future, "back"); }
  /** Undoes a stroke that was never meant (a palm, a first finger of two): it can't be redone. */
  takeBack() { const ids = this.undo(); this.future = []; return ids; }
  redo() { return this.swap(this.future, this.past, "on"); }

  /** Number of grouped undo steps currently applied (0 = start). */
  get position(): number {
    return this.past.filter((s) => !s.tied).length;
  }
  /** Every step in order, oldest first (past applied steps followed by undone future steps). */
  entries(): HistoryEntry[] {
    const out: HistoryEntry[] = [];
    let index = 1;
    for (const s of this.past) if (!s.tied) out.push({ index: index++, label: s.label ?? "Edit", undone: false, made: s.made });
    for (let i = this.future.length - 1; i >= 0; i--) {
      const s = this.future[i]!;
      if (!s.tied) out.push({ index: index++, label: s.label ?? "Edit", undone: true, made: s.made });
    }
    return out;
  }
  /** Jumps to `target` applied steps (0 = before the first recorded step), returning all changed layer ids. */
  jumpTo(target: number): string[] {
    const ids = new Set<string>();
    while (this.position > target && this.canUndo) for (const id of this.undo()) ids.add(id);
    while (this.position < target && this.canRedo) for (const id of this.redo()) ids.add(id);
    return [...ids];
  }
}
