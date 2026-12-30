declare const __VERSION__: string;
declare const __BUILT__: string;

/** This copy of the app: its number, and when it was built. */
export const VERSION = { version: __VERSION__, built: __BUILT__ };
/** When it was built, as a date and a time to read. */
export const builtOn = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
/** Whether a newer one is published. Nothing: it couldn't be asked (no network). */
export async function newerVersion(): Promise<boolean | undefined> {
  try {
    const r = await fetch(`./version.json?at=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return undefined;
    const there = (await r.json()) as { built?: string };
    return typeof there.built === "string" ? there.built !== VERSION.built : undefined;
  } catch { return undefined; }
}
