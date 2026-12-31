/**
 * Undo and redo: one list of steps, used by the kit (`Painting` adds pictures to it) and by Build, for the character
 * being made. No screens or React in here.
 */
/** The most steps kept. Those that hold a picture have a lower limit of their own (`MAX_STEPS` in painting.ts). */
export const MAX_CHANGES = 200;
/** A change to anything but a picture. `key`: the next one with the same key is the same step (one drag of a slider, one visit to a text box). */
export type Change = { key?: string | undefined; tied?: boolean; label?: string | undefined; before: object; after: object; apply: (from: object, to: object) => void };
/** What a layer looked like. */
export type Picture = { id: string; data: ImageData; tied?: boolean; label?: string | undefined };
/** `tied`: undone and redone together with the step under it (a move from one layer to another is two). */
export type Step = (Picture | Change) & { /** Counts up, and stays with the step when it is undone and redone. */ made: number; /** Where in the app it was made. */ where?: string | undefined };
export type HistoryEntry = { index: number; label: string; undone: boolean; made: number };
export const isPicture = (s: Step): s is Step & Picture => "data" in s;

export class Steps {
  protected past: Step[] = [];
  protected future: Step[] = [];
  /** What the last step took away from redo: given back when that step was never meant. */
  private cut: Step[] = [];
  /** How many steps were ever made: those after a certain moment have a higher number. */
  made = 0;
  /** Where in the app steps are being made. */
  where: string | undefined;
  /** Where the step last undone or redone was made. */
  went: string | undefined;

  clear() { this.past = []; this.future = []; this.cut = []; }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }

  /** Something changed: undone and redone in its turn, by what it brings. */
  note(change: Change) {
    const last = this.past.at(-1);
    if (change.key && last && !isPicture(last) && last.key === change.key && !this.future.length) last.after = change.after;
    else this.push(change);
  }
  protected push(step: Picture | Change) {
    this.past.push({ ...step, made: ++this.made, where: this.where });
    // The oldest go first, each with what is tied to it.
    while (this.full()) do this.past.shift(); while (this.past[0]?.tied);
    if (!step.tied) this.cut = this.future;
    this.future = [];
  }
  protected full() { return this.past.length > MAX_CHANGES; }

  /** Turns one step back or on; gives what turns it the other way, and the layer whose picture changed. */
  protected turn(step: Step, way: "back" | "on"): { step: Step; id?: string } {
    if (!isPicture(step)) { if (way === "back") step.apply(step.after, step.before); else step.apply(step.before, step.after); }
    return { step };
  }
  private swap(from: Step[], to: Step[], way: "back" | "on"): string[] {
    const ids: string[] = [];
    for (let n = 0; ; n++) {
      const step = from.pop();
      if (!step) break;
      const turned = this.turn(step, way);
      to.push({ ...turned.step, tied: n > 0 });
      if (turned.id) ids.push(turned.id);
      this.went = step.where;
      if (!step.tied) break;
    }
    return ids;
  }
  /** Both give back the slots whose layers changed. */
  undo() { return this.swap(this.past, this.future, "back"); }
  redo() { return this.swap(this.future, this.past, "on"); }
  /** Undoes a stroke that was never meant (a palm, a first finger of two): it can't be redone, and what could be before it still can. */
  takeBack() { const ids = this.undo(); this.future = this.cut; return ids; }

  /** Number of grouped undo steps currently applied (0 = start). */
  get position(): number { return this.past.filter((s) => !s.tied).length; }
  /** Every step in order, oldest first (past applied steps followed by undone future steps). */
  entries(): HistoryEntry[] {
    const own = (list: Step[], undone: boolean) => list.filter((s) => !s.tied).map((s) => ({ label: s.label ?? "Edit", undone, made: s.made }));
    return [...own(this.past, false), ...own(this.future, true).reverse()].map((e, i) => ({ index: i + 1, ...e }));
  }
  /** Jumps to `target` applied steps (0 = before the first recorded step), returning all changed layer ids. */
  jumpTo(target: number): string[] {
    const ids = new Set<string>();
    while (this.position > target && this.canUndo) for (const id of this.undo()) ids.add(id);
    while (this.position < target && this.canRedo) for (const id of this.redo()) ids.add(id);
    return [...ids];
  }
  /** What every change goes from and to: what undo and redo may still need. */
  held(): object[] { return [...this.past, ...this.future].flatMap((s) => (isPicture(s) ? [] : [s.before, s.after])); }
}
