/**
 * One painted layer: soft-edged, kept as grey + see-through (the colour comes later, from a ramp).
 * A stroke is a row of round stamps whose size follows the pen's pressure. No screens or React in here.
 */
export type Brush = {
  /** Eraser takes paint away instead of adding it. */
  erase: boolean;
  /** Diameter in picture pixels at full pressure. */
  size: number;
  /** 0 = a crisp edge, 1 = fading out from the middle. */
  soft: number;
  /** 0–1: how much one pass lays down. */
  strength: number;
  /** The grey painted with, 0 (deepest shadow) – 255 (highlight). */
  shade: number;
};

const TIP = 128;

function makeTip(shade: number, soft: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = TIP;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(TIP / 2, TIP / 2, 0, TIP / 2, TIP / 2, TIP / 2);
  const rgb = `${shade},${shade},${shade}`;
  g.addColorStop(0, `rgba(${rgb},1)`);
  g.addColorStop((1 - soft) * 0.94, `rgba(${rgb},1)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, TIP, TIP);
  return c;
}

export class Surface {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private stroke: { brush: Brush; tip: HTMLCanvasElement; x: number; y: number; p: number; left: number } | undefined;

  constructor(readonly w: number, readonly h: number) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext("2d")!;
  }

  /** The layer as it is now, to go back to later (`restore`). */
  snapshot() { return this.ctx.getImageData(0, 0, this.w, this.h); }
  restore(data: ImageData) { this.ctx.putImageData(data, 0, 0); }

  private stamp(x: number, y: number, p: number) {
    const s = this.stroke!;
    const d = Math.max(1, s.brush.size * (0.15 + 0.85 * p));
    this.ctx.globalAlpha = s.brush.strength;
    this.ctx.drawImage(s.tip, x - d / 2, y - d / 2, d, d);
  }

  begin(brush: Brush, x: number, y: number, p: number) {
    this.stroke = { brush, tip: makeTip(brush.shade, brush.soft), x, y, p, left: 0 };
    this.ctx.globalCompositeOperation = brush.erase ? "destination-out" : "source-over";
    this.stamp(x, y, p);
  }

  move(x: number, y: number, p: number) {
    const s = this.stroke;
    if (!s) return;
    const dist = Math.hypot(x - s.x, y - s.y);
    if (dist === 0) return;
    // Stamps sit a small part of the brush's width apart, so the line is even whatever the speed of the hand.
    let at = s.left;
    for (;;) {
      const f = at / dist;
      if (f > 1) break;
      const p1 = s.p + (p - s.p) * f;
      this.stamp(s.x + (x - s.x) * f, s.y + (y - s.y) * f, p1);
      at += Math.max(0.5, s.brush.size * (0.15 + 0.85 * p1) * 0.08);
    }
    s.left = at - dist;
    s.x = x; s.y = y; s.p = p;
  }

  end() {
    this.stroke = undefined;
    this.ctx.globalAlpha = 1;
    this.ctx.globalCompositeOperation = "source-over";
  }

  clear() { this.ctx.clearRect(0, 0, this.w, this.h); }

  /** Puts a saved picture back (opening the page again). */
  load(picture: CanvasImageSource) {
    this.clear();
    this.ctx.drawImage(picture, 0, 0);
  }

  png(): Promise<Blob> {
    return new Promise((done, fail) => this.canvas.toBlob((b) => (b ? done(b) : fail(new Error("no picture"))), "image/png"));
  }
}
