/**
 * The fingers on the canvas: two move and zoom the view, and a quick tap with two or three is undo or redo, as in
 * other drawing apps on a tablet. No screens or React in here.
 */
export type Finger = { id: number; x: number; y: number; /** Milliseconds. */ time: number };
/** How the fingers moved since last asked: from this middle to that one, and how many times further apart. */
export type Pinch = { from: { x: number; y: number }; to: { x: number; y: number }; by: number };

/** How far (screen pixels) two fingers move before it is a pinch and no longer a tap. */
export const SLACK = 8;
/** How long a tap may last, from the first finger down to the last one up. */
export const TAP_MS = 350;

type Spot = { x: number; y: number };
const between = (a: Spot, b: Spot) => ({ d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export class Touches {
  // bounded: the fingers on the screen
  private on = new Map<number, Spot>();
  private was: ReturnType<typeof between> | undefined;
  private began = 0;
  private most = 0;
  private tap = false;
  /** The two fingers have moved: it is a pinch until they lift. */
  pinching = false;

  get count() { return this.on.size; }
  has(id: number) { return this.on.has(id); }

  /** `first`: the browser says no other finger is down, so any still counted here was lost on the way. */
  down({ id, x, y, time }: Finger, first: boolean) {
    if (first) this.clear();
    if (!this.on.size) { this.began = time; this.most = 0; this.tap = true; this.pinching = false; }
    this.on.set(id, { x, y });
    this.most = Math.max(this.most, this.on.size);
    this.measure();
  }
  move({ id, x, y }: Finger): Pinch | undefined {
    if (!this.on.has(id)) return undefined;
    this.on.set(id, { x, y });
    const was = this.was, now = this.two();
    if (!was || !now) return undefined;
    if (!this.pinching) {
      if (Math.abs(now.d - was.d) < SLACK && Math.hypot(now.x - was.x, now.y - was.y) < SLACK) return undefined;
      // It starts from here, so the view doesn't jump by what was waited for.
      this.pinching = true;
      this.tap = false;
      this.was = now;
      return undefined;
    }
    this.was = now;
    return { from: was, to: now, by: now.d / was.d };
  }
  /** A finger lifted, or was `lost` (the system took it). Says how many tapped, once the last of them is up. */
  up({ id, time }: Pick<Finger, "id" | "time">, lost = false): 2 | 3 | undefined {
    if (!this.on.delete(id)) return undefined;
    if (lost) this.tap = false;
    this.measure();
    if (this.on.size) return undefined;
    const tapped = this.tap && time - this.began <= TAP_MS && (this.most === 2 || this.most === 3) ? this.most : undefined;
    this.clear();
    return tapped;
  }
  clear() { this.on.clear(); this.was = undefined; this.tap = this.pinching = false; }

  private two() { const [a, b] = this.on.values(); return a && b && between(a, b); }
  /** Another number of fingers: measured afresh, so the view stays where it is. */
  private measure() { this.was = this.two(); }
}
