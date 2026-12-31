import { MyPaint, testing, widthPainted, type Painter } from "../paint/mypaint";
import { Stamps, sizeAt, type StampBrush } from "../paint/stamps";
import type { Tries } from "./reading";
import { ownBrush, picsOf } from "./own";
import { engineSize, softOf, strokeWidth, widerBy, withSoftness } from "./settings";
import engineUrl from "./engine.wasm?url";
import airbrush from "./airbrush.myb?raw";
import chalk from "./chalk.myb?raw";
import charcoal from "./charcoal.myb?raw";
import ink from "./ink.myb?raw";
import pencil from "./pencil.myb?raw";
import softPaint from "./soft-paint.myb?raw";
import solid from "./solid.myb?raw";

/**
 * The brushes. `size`: how wide a stroke each starts with, in picture pixels; `mouse`: how hard a mouse or finger
 * presses, which can't say it themselves. How soft each starts is its file's own (`softOf`).
 */
export const TIPS = {
  ink: { text: ink, size: 12, mouse: 1 },
  solid: { text: solid, size: 24, mouse: 1 },
  softPaint: { text: softPaint, size: 28, mouse: 0.7 },
  airbrush: { text: airbrush, size: 64, mouse: 0.7 },
  powder: { text: airbrush, size: 110, mouse: 0.45 },
  liner: { text: ink, size: 6, mouse: 1 },
  pencil: { text: pencil, size: 6, mouse: 0.7 },
  charcoal: { text: charcoal, size: 20, mouse: 0.7 },
  chalk: { text: chalk, size: 30, mouse: 0.7 },
} as const;
export type BuiltIn = keyof typeof TIPS;
/** A brush: one of the app's, or one opened from a file (`own.ts`). */
export type TipId = BuiltIn | `own:${string}`;
type Tip = { text: string; size: number; mouse: number; wide?: number; stamp?: string };

export const isOwn = (tip: TipId): tip is `own:${string}` => tip.startsWith("own:");
/** One opened from a file and since deleted paints as Ink. */
export const tipOf = (tip: TipId): Tip => (isOwn(tip) ? ownBrush(tip) ?? TIPS.ink : TIPS[tip]);
/** It stamps a picture, whose edge is its own: Soft edge does nothing. */
export const isStamp = (tip: TipId) => !!tipOf(tip).stamp;
export const softOfTip = (tip: TipId) => (isStamp(tip) ? 0 : softOf(tipOf(tip).text));
const stampRead = new Map<string, StampBrush>();
const stampOf = (text: string): StampBrush => { let s = stampRead.get(text); if (!s) { if (stampRead.size > 200) stampRead.clear(); stampRead.set(text, s = JSON.parse(text) as StampBrush); } return s; };
/** What the engine is given for a brush at a size and softness: a mouse's stroke is `size` wide, rim to rim. */
export const brushFor = (tip: TipId, size: number, soft: number) => { const { text, mouse, wide, stamp } = tipOf(tip); return stamp ? { text, size: size / (wide ?? 1) } : { text: withSoftness(text, soft), size: wide ? size / wide : engineSize(text, size, mouse) }; };
/** How wide a stroke of it is where paint can be seen: the circle round the pointer. */
export const widthOf = (tip: TipId, size: number, soft: number, pressure: number = tipOf(tip).mouse) => {
  if (isStamp(tip)) { const s = stampOf(tipOf(tip).text); return size * (sizeAt(s, pressure) / (sizeAt(s, 1) || 1)); }
  const brush = brushFor(tip, size, soft), { text, mouse, wide } = tipOf(tip);
  if (wide) return size * widerBy(brush.text, pressure, text, mouse);
  return strokeWidth(brush.text, brush.size, pressure);
};

/** The two engines of one place that paints. */
export type Painters = { myPaint: MyPaint; stamps: Stamps };
/** What a stroke with a brush is given to `Surface`, or nothing while its pictures aren't here (`loadPics`). */
export function painterFor(tip: TipId, size: number, soft: number, { myPaint, stamps }: Painters): { size: number; painter: { engine: Painter; text: string } } | undefined {
  const made = brushFor(tip, size, soft);
  if (!isStamp(tip)) return { size: made.size, painter: { engine: myPaint, text: made.text } };
  const pics = picsOf(tip);
  if (!pics) return undefined;
  stamps.use(stampOf(made.text), pics);
  return { size: made.size, painter: { engine: stamps, text: "" } };
}

let compiling: Promise<WebAssembly.Module> | undefined;
/** The engine's code, fetched once. */
const engineCode = (): Promise<WebAssembly.Module> => {
  compiling ??= fetch(engineUrl)
    .then((r) => { if (!r.ok) throw new Error("no brush engine"); return r.arrayBuffer(); })
    .then((bytes) => WebAssembly.compile(bytes));
  compiling.catch(() => { compiling = undefined; });
  return compiling;
};
const engineOnce = () => {
  let loading: Promise<Painters> | undefined;
  return (): Promise<Painters> => {
    loading ??= engineCode().then((code) => WebAssembly.instantiate(code)).then((instance) => ({ myPaint: new MyPaint(instance.exports), stamps: new Stamps() }));
    loading.catch(() => { loading = undefined; });
    return loading;
  };
};
/** Tries brushes from files on an engine of their own, so one that breaks it breaks no other. */
export const brushTester = async (): Promise<Tries> => {
  const code = await engineCode(), stamps = new Stamps();
  return { myb: testing(() => new MyPaint(new WebAssembly.Instance(code).exports)), stamp: (brush, pics) => { stamps.use(brush, pics); return widthPainted(stamps, "", 1) || undefined; } };
};
/** What paints on the canvas, fetched once. */
export const canvasPaint = engineOnce();
/** One of its own for the preview in the Brush panel, so it never touches a stroke on the canvas. */
export const previewPaint = engineOnce();
