import { Surface, greyed, mapped } from "./surface";

/**
 * Every layer of one picture (a kit's slots: body, eyes, hair…), each its own Surface, with ONE undo for all of
 * them: a step remembers which layer it changed, and the budget is shared, so many layers never mean many
 * times the memory. No screens or React in here.
 */
export const MAX_STEPS = 20;
/** `tied`: undone and redone together with the step under it (a move from one layer to another is two). */
type Step = { id: string; data: ImageData; tied?: boolean } | Change;
/** A change to the kit's lists among the strokes. `key`: the next one with the same key is the same step (dragging a slider). */
export type Change = { key?: string | undefined; tied?: boolean; before: object; after: object; apply: (from: object, to: object) => void };

export class Painting {
  // bounded: one per slot of the kit, removed with its slot (drop)
  private layers = new Map<string, Surface>();
  private past: Step[] = [];
  private future: Step[] = [];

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
  remember(id: string, tied = false) {
    // Only the layer being worked on keeps what liquify needs: it is big.
    for (const [other, s] of this.layers) if (other !== id) s.settle();
    this.push({ id, data: this.layer(id).snapshot(), tied });
  }
  /** Something other than paint changed: undone and redone in its turn, by what it brings. */
  note(change: Change) {
    const last = this.past.at(-1);
    if (change.key && last && !("data" in last) && last.key === change.key && !this.future.length) last.after = change.after;
    else this.push(change);
  }
  private push(step: Step) {
    this.past.push(step);
    if (this.past.length > MAX_STEPS) { this.past.shift(); if (this.past[0]) this.past[0].tied = false; }
    this.future = [];
  }

  /** Moves what one layer has inside a loop to another layer, where it is: one undo step for the two. `greys`: what each grey becomes on the way; `grey`: its colours are left behind. */
  moveInside(loop: readonly (readonly [number, number])[], from: string, to: string, greys?: Uint8Array, grey = false) {
    this.remember(from);
    this.remember(to, true);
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
      to.push({ id: step.id, data: layer.snapshot(), tied: n > 0 });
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
}
