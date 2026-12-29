import { Surface } from "./surface";

/**
 * Every layer of one picture (a kit's slots: body, eyes, hair…), each its own Surface, with ONE undo for all of
 * them: a step remembers which layer it changed, and the budget is shared, so many layers never mean many
 * times the memory. No screens or React in here.
 */
const MAX_STEPS = 20;
type Step = { id: string; data: ImageData };

export class Painting {
  // bounded: one per slot of the kit, removed with its slot (drop)
  private layers = new Map<string, Surface>();
  private past: Step[] = [];
  private future: Step[] = [];

  constructor(readonly w: number, readonly h: number) {}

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
  remember(id: string) {
    this.past.push({ id, data: this.layer(id).snapshot() });
    if (this.past.length > MAX_STEPS) this.past.shift();
    this.future = [];
  }

  private swap(from: Step[], to: Step[]): string | undefined {
    const step = from.pop();
    if (!step) return undefined;
    const layer = this.layer(step.id);
    to.push({ id: step.id, data: layer.snapshot() });
    layer.restore(step.data);
    return step.id;
  }
  /** Both give back the slot whose layer changed, if any. */
  undo() { return this.swap(this.past, this.future); }
  redo() { return this.swap(this.future, this.past); }
}
