import { Surface, greyed, mapped } from "./surface";
import { Steps, isPicture, type Step } from "./steps";

/**
 * Every layer of one picture (a kit's slots: body, eyes, hair…), each its own Surface, with ONE undo for all of
 * them and for the kit itself: a step remembers which layer it changed, and the budget is shared, so many layers
 * never mean many times the memory. No screens or React in here.
 */
/** The most pictures the steps keep. */
export const MAX_STEPS = 40;

export class Painting extends Steps {
  // bounded: one per slot of the kit, removed with its slot (drop)
  private layers = new Map<string, Surface>();

  constructor(public w: number, public h: number) { super(); }

  /** Another size: every layer and undo step goes; what should stay is put back by whoever asked. */
  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.layers.clear();
    this.clear();
  }

  /** A slot's layer, made empty the first time it is asked for. */
  layer(id: string): Surface {
    let s = this.layers.get(id);
    if (!s) this.layers.set(id, (s = new Surface(this.w, this.h)));
    return s;
  }
  has(id: string) { return this.layers.has(id); }
  ids() { return [...this.layers.keys()]; }

  /** Forgets a layer no step needs any more. A deleted one stays until then, to come back with undo. */
  drop(id: string) {
    this.layers.delete(id);
    const others = (s: Step) => !isPicture(s) || s.id !== id;
    this.past = this.past.filter(others);
    this.future = this.future.filter(others);
  }

  /** Call before changing a layer: what it looks like now becomes an undo step. */
  remember(id: string, tied = false, label?: string) {
    // Only the layer being worked on keeps what liquify needs: it is big.
    for (const [other, s] of this.layers) if (other !== id) s.settle();
    this.push({ id, data: this.layer(id).snapshot(), tied, label });
  }
  protected override full() { return super.full() || this.past.filter(isPicture).length > MAX_STEPS; }
  protected override turn(step: Step, way: "back" | "on") {
    if (!isPicture(step)) return super.turn(step, way);
    const layer = this.layer(step.id), now = { ...step, data: layer.snapshot() };
    layer.restore(step.data);
    return { step: now, id: step.id };
  }

  /** Moves what one layer has inside a loop to another layer, where it is: one undo step for the two. `greys`: what each grey becomes on the way; `grey`: its colours are left behind. */
  moveInside(loop: readonly (readonly [number, number])[], from: string, to: string, greys?: Uint8Array, grey = false, label = "Move selection") {
    this.remember(from, false, label);
    this.remember(to, true, label);
    const was = grey ? greyed(this.layer(from).canvas) : this.layer(from).canvas;
    this.layer(to).takeInside(loop, greys ? mapped(was, greys) : was);
    this.layer(from).cutInside(loop);
  }
}
