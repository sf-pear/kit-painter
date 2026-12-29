import { MyPaint } from "../paint/mypaint";
import engineUrl from "./engine.wasm?url";
import airbrush from "./airbrush.myb?raw";
import chalk from "./chalk.myb?raw";
import charcoal from "./charcoal.myb?raw";
import ink from "./ink.myb?raw";
import pencil from "./pencil.myb?raw";
import softPaint from "./soft-paint.myb?raw";
import solid from "./solid.myb?raw";

/**
 * The brushes. `size`: what each starts at, in picture pixels; the grain of pencil, charcoal and chalk is made of tiny
 * dabs, so much bigger they turn to blobs. `mouse`: how hard a mouse or finger presses, which can't say it themselves.
 */
export const TIPS = {
  ink: { text: ink, size: 24, mouse: 1 },
  solid: { text: solid, size: 24, mouse: 1 },
  softPaint: { text: softPaint, size: 28, mouse: 0.7 },
  airbrush: { text: airbrush, size: 80, mouse: 0.7 },
  pencil: { text: pencil, size: 4, mouse: 0.7 },
  charcoal: { text: charcoal, size: 6, mouse: 0.7 },
  chalk: { text: chalk, size: 4, mouse: 0.7 },
} as const;
export type TipId = keyof typeof TIPS;

let loading: Promise<MyPaint> | undefined;
/** The brush engine, fetched once. */
export function myPaint(): Promise<MyPaint> {
  loading ??= fetch(engineUrl)
    .then((r) => { if (!r.ok) throw new Error("no brush engine"); return r.arrayBuffer(); })
    .then((bytes) => WebAssembly.instantiate(bytes))
    .then(({ instance }) => new MyPaint(instance.exports));
  loading.catch(() => { loading = undefined; });
  return loading;
}
