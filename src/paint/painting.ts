import { Surface, mapped } from "./surface";

/**
 * Every layer of one picture (a kit's slots: body, eyes, hair…), each its own Surface, with ONE undo for all of
 * them: a step remembers which layer it changed, and the budget is shared, so many layers never mean many
 * times the memory. No screens or React in here.
 */
export const MAX_STEPS = 20;
/** `tied`: undone and redone together with the step under it (a move from one layer to another is two). */
type Step = { id: string; data: ImageData; tied?: boolean };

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
    this.past = this.past.filter((s) => s.id !== id);
    this.future = this.future.filter((s) => s.id !== id);
  }

  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }

  /** Call before changing a layer: what it looks like now becomes an undo step. */
  remember(id: string, tied = false) {
    // Only the layer being worked on keeps what liquify needs: it is big.
    for (const [other, s] of this.layers) if (other !== id) s.settle();
    this.past.push({ id, data: this.layer(id).snapshot(), tied });
    if (this.past.length > MAX_STEPS) { this.past.shift(); if (this.past[0]) this.past[0].tied = false; }
    this.future = [];
  }

  /** Moves what one layer has inside a loop to another layer, where it is: one undo step for the two. `greys`: what each grey becomes on the way. */
  moveInside(loop: readonly (readonly [number, number])[], from: string, to: string, greys?: Uint8Array) {
    this.remember(from);
    this.remember(to, true);
    this.layer(to).takeInside(loop, greys ? mapped(this.layer(from).canvas, greys) : this.layer(from).canvas);
    this.layer(from).cutInside(loop);
  }

  private swap(from: Step[], to: Step[]): string[] {
    const ids: string[] = [];
    for (;;) {
      const step = from.pop();
      if (!step) break;
      const layer = this.layer(step.id);
      to.push({ id: step.id, data: layer.snapshot(), tied: ids.length > 0 });
      layer.restore(step.data);
      ids.push(step.id);
      if (!step.tied) break;
    }
    return ids;
  }
  /** Both give back the slots whose layers changed. */
  undo() { return this.swap(this.past, this.future); }
  /** Undoes a stroke that was never meant (a palm, a first finger of two): it can't be redone. */
  takeBack() { const ids = this.undo(); this.future = []; return ids; }
  redo() { return this.swap(this.future, this.past); }
}
