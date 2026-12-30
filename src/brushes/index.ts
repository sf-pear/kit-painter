import { MyPaint } from "../paint/mypaint";
import engineUrl from "./engine.wasm?url";
import airbrush from "./airbrush.myb?raw";
import chalk from "./chalk.myb?raw";
import charcoal from "./charcoal.myb?raw";
import ink from "./ink.myb?raw";
import pencil from "./pencil.myb?raw";
import smudge from "./smudge.myb?raw";
import softPaint from "./soft-paint.myb?raw";
import solid from "./solid.myb?raw";

/**
 * The brushes. `size`: what each starts at, in picture pixels; `soft`: default feathering (0 crisp – 1 ultra-soft);
 * `mouse`: how hard a mouse or finger presses, which can't say it themselves.
 */
export const TIPS = {
  ink: { text: ink, size: 12, soft: 0.05, mouse: 1 },
  solid: { text: solid, size: 24, soft: 0.05, mouse: 1 },
  softPaint: { text: softPaint, size: 28, soft: 0.45, mouse: 0.7 },
  airbrush: { text: airbrush, size: 64, soft: 0.78, mouse: 0.7 },
  powder: { text: airbrush, size: 110, soft: 0.94, mouse: 0.45 },
  smudge: { text: smudge, size: 36, soft: 0.82, mouse: 0.75 },
  liner: { text: ink, size: 6, soft: 0.05, mouse: 1 },
  pencil: { text: pencil, size: 4, soft: 0.15, mouse: 0.7 },
  charcoal: { text: charcoal, size: 6, soft: 0.25, mouse: 0.7 },
  chalk: { text: chalk, size: 4, soft: 0.2, mouse: 0.7 },
} as const;
export type TipId = keyof typeof TIPS;

const softCache = new Map<string, string>();
/** Returns a `.myb` JSON string with its `hardness` overridden from a 0–1 softness (feathering) value. */
export function withSoftness(text: string, soft: number): string {
  const s = Math.max(0, Math.min(1, Math.round(soft * 50) / 50));
  const key = `${text.length}:${text.slice(0, 48)}:${s}`;
  let cached = softCache.get(key);
  if (!cached) {
    const parsed = JSON.parse(text) as { settings: Record<string, { base_value: number; inputs: Record<string, unknown> }> };
    // Map soft 0..1 -> MyPaint hardness 1.0..0.06 (ultra-feathered even at small sizes)
    const hardness = Number((1 - s * 0.94).toFixed(3));
    parsed.settings["hardness"] = { base_value: hardness, inputs: {} };
    cached = JSON.stringify(parsed);
    if (softCache.size > 200) softCache.clear();
    softCache.set(key, cached);
  }
  return cached;
}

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
