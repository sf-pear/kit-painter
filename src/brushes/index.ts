import { MyPaint } from "../paint/mypaint";
import { engineSize, softOf, strokeWidth, withSoftness } from "./settings";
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
export type TipId = keyof typeof TIPS;

export const softOfTip = (tip: TipId) => softOf(TIPS[tip].text);
/** What the engine is given for a brush at a size and softness: a mouse's stroke is `size` wide, rim to rim. */
export const brushFor = (tip: TipId, size: number, soft: number) => ({ text: withSoftness(TIPS[tip].text, soft), size: engineSize(TIPS[tip].text, size, TIPS[tip].mouse) });
/** How wide a stroke of it is where paint can be seen: the circle round the pointer. */
export const widthOf = (tip: TipId, size: number, soft: number, pressure: number = TIPS[tip].mouse) => {
  const brush = brushFor(tip, size, soft);
  return strokeWidth(brush.text, brush.size, pressure);
};

const engineOnce = () => {
  let loading: Promise<MyPaint> | undefined;
  return (): Promise<MyPaint> => {
    loading ??= fetch(engineUrl)
      .then((r) => { if (!r.ok) throw new Error("no brush engine"); return r.arrayBuffer(); })
      .then((bytes) => WebAssembly.instantiate(bytes))
      .then(({ instance }) => new MyPaint(instance.exports));
    loading.catch(() => { loading = undefined; });
    return loading;
  };
};
/** The brush engine, fetched once. */
export const myPaint = engineOnce();
/** One of its own for the preview in the Brush panel, so it never touches a stroke on the canvas. */
export const previewPaint = engineOnce();
