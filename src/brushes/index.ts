import { MyPaint } from "../paint/mypaint";
import engineUrl from "./engine.wasm?url";
import chalk from "./chalk.myb?raw";
import charcoal from "./charcoal.myb?raw";
import ink from "./ink.myb?raw";
import pencil from "./pencil.myb?raw";
import softPaint from "./soft-paint.myb?raw";

/** The painterly brushes, with the size (picture pixels) each was made for: much bigger, their grain turns to blobs. */
export const TIPS = {
  pencil: { text: pencil, size: 4 },
  charcoal: { text: charcoal, size: 6 },
  chalk: { text: chalk, size: 4 },
  ink: { text: ink, size: 9 },
  softPaint: { text: softPaint, size: 28 },
} as const;
export type TipId = keyof typeof TIPS;

let loading: Promise<MyPaint> | undefined;
/** The brush engine, fetched the first time a painterly brush is picked. */
export function myPaint(): Promise<MyPaint> {
  loading ??= fetch(engineUrl)
    .then((r) => { if (!r.ok) throw new Error("no brush engine"); return r.arrayBuffer(); })
    .then((bytes) => WebAssembly.instantiate(bytes))
    .then(({ instance }) => new MyPaint(instance.exports));
  loading.catch(() => { loading = undefined; });
  return loading;
}
