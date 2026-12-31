import { useEffect, useRef, useState } from "react";
import { isStamp, painterFor, previewPaint, softOfTip, tipOf, type Painters, type TipId } from "./brushes";
import { loadPics } from "./brushes/own";
import { needsPaint } from "./brushes/settings";
import { Surface } from "./paint/surface";

/** The picture's own size: twice what it is shown at, for sharp screens. */
const W = 360, H = 112, SHARP = 2, STEPS = 64;
/** How wide the stroke is shown, in screen pixels: as it is while small; a big brush grows slower, so it stays inside. */
const shownSize = (size: number) => (size <= 16 ? Math.max(2, size) : 16 + 14 * (1 - Math.exp((16 - size) / 90)));

/** A stroke of the brush as it is set now, painted by the brush itself. `tip`: absent for the round tools (eraser, smudge). */
export function BrushStroke({ tip, size, soft, strength, colour: [r, g, b], small }: { tip: TipId | undefined; size: number; soft: number; strength: number; colour: readonly [number, number, number]; /** In the list of brushes: painted wider, as it is shown smaller. */ small?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<Painters>();
  // The app says it when the brushes can't be fetched.
  useEffect(() => { let live = true; previewPaint().then((e) => { if (live) setEngine(e); }, () => undefined); return () => { live = false; }; }, []);
  /** The brush whose pictures are here. */
  const [ready, setReady] = useState<TipId>();
  useEffect(() => { let live = true; if (tip && isStamp(tip)) void loadPics(tip).then((its) => { if (live && its) setReady(tip); }); return () => { live = false; }; }, [tip]);
  useEffect(() => {
    const to = canvas.current?.getContext("2d");
    if (!to || (tip && !engine)) return;
    const wide = shownSize(size) * SHARP * (small ? 1.7 : 1), made = tip && engine && painterFor(tip, wide, soft, engine), press = tip ? tipOf(tip).mouse : 1;
    if (tip && !made) return;
    // The dry and airy brushes fade when pressed lightly: they keep to about what a mouse gives.
    const light = press < 1 ? 0.8 : 0.25;
    const surface = new Surface(W, H);
    // An S from left to right, pressed lightly at both ends.
    const spot = (i: number) => {
      const t = i / STEPS, edge = 36;
      return [edge + t * (W - 2 * edge), H / 2 - Math.sin(t * Math.PI * 2) * 20, press * (light + (1 - light) * Math.sin(t * Math.PI)), { time: i * 8, tiltX: 0, tiltY: 0 }] as const;
    };
    // A brush that only rubs out, or drags paint along, is shown on some.
    const on = made && tip && !isStamp(tip) && needsPaint(made.painter.text);
    if (on) { const c = surface.canvas.getContext("2d")!; c.fillStyle = "#8c8c8c"; if (on === "under") c.fillRect(20, 24, W - 40, H - 48); else c.fillRect(0, 0, W * 0.4, H); }
    surface.begin({ kind: "paint", size: made?.size ?? wide, soft, strength, shade: 255, ...(on ? {} : { colour: [r, g, b] as const }), ...(made ? { painter: made.painter } : {}) }, ...spot(0));
    for (let i = 1; i <= STEPS; i++) surface.move(...spot(i));
    surface.end();
    to.clearRect(0, 0, W, H);
    to.drawImage(surface.canvas, 0, 0);
  }, [engine, ready, tip, size, soft, strength, r, g, b, small]);
  return <canvas ref={canvas} className={small ? "brushline" : "brushpreview"} width={W} height={H} aria-hidden="true" />;
}

/** The text's colour: in the list a brush is about its stroke, not its colour. */
const PLAIN = [232, 230, 227] as const;
/** A brush in the list, as it comes: its own size and soft edge. */
export const BrushSample = ({ tip }: { tip: TipId }) => <BrushStroke small tip={tip} size={tipOf(tip).size} soft={softOfTip(tip)} strength={1} colour={PLAIN} />;
