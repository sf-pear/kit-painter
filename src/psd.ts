/** Writes a layered PSD: 8-bit RGB, layers in groups, as Photoshop, Krita, Unity and Live2D read it. */
import type { Blend } from "./paint/blend";

const KEYS: Record<Blend, string> = { normal: "norm", multiply: "mul ", overlay: "over", "soft-light": "sLit", "skin-ink": "mul ", "skin-makeup": "mul " };
export type PsdLayer = { name: string; pixels: ImageData; box: { x: number; y: number; w: number; h: number }; opacity: number; blend: Blend; hidden: boolean };
export type PsdGroup = { name: string; layers: PsdLayer[] };

class Bytes {
  private parts: Uint8Array[] = [];
  length = 0;
  raw(b: Uint8Array) { this.parts.push(b); this.length += b.length; return this; }
  text(s: string) { return this.raw(Uint8Array.from(s, (c) => c.charCodeAt(0) & 255)); }
  u8(...v: number[]) { return this.raw(Uint8Array.from(v)); }
  u16(v: number) { return this.u8((v >> 8) & 255, v & 255); }
  u32(v: number) { return this.u8((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); }
  /** Something with its length in front. */
  sized(b: Bytes) { this.u32(b.length); return this.all(b); }
  all(b: Bytes) { for (const p of b.parts) this.raw(p); return this; }
  out() { const o = new Uint8Array(this.length); let at = 0; for (const p of this.parts) { o.set(p, at); at += p.length; } return o; }
}

/** One row squeezed the way PSD does (PackBits): runs of the same byte as a count. */
function packed(row: Uint8Array): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < row.length; ) {
    let run = 1;
    while (i + run < row.length && run < 128 && row[i + run] === row[i]) run++;
    if (run > 2) { out.push(257 - run, row[i]!); i += run; continue; }
    const from = i;
    while (i < row.length && i - from < 128 && !(row[i] === row[i + 1] && row[i] === row[i + 2] && i + 2 < row.length)) i++;
    out.push(i - from - 1, ...row.subarray(from, i));
  }
  return Uint8Array.from(out);
}
/** A channel's rows: their lengths, then the rows. */
function channel(d: ImageData, box: PsdLayer["box"], which: number): { counts: Bytes; rows: Bytes } {
  const counts = new Bytes(), rows = new Bytes(), row = new Uint8Array(box.w);
  for (let y = 0; y < box.h; y++) {
    for (let x = 0; x < box.w; x++) row[x] = d.data[((box.y + y) * d.width + box.x + x) * 4 + which]!;
    const p = packed(row);
    counts.u16(p.length);
    rows.raw(p);
  }
  return { counts, rows };
}

/** `groups` back to front, and their layers too. `merged`: the whole picture, for what doesn't read layers. */
export function psd(width: number, height: number, groups: PsdGroup[], merged: ImageData): Uint8Array {
  const records = new Bytes(), pixels = new Bytes();
  let count = 0;
  const record = (name: string, layer: PsdLayer | undefined, section?: number) => {
    count++;
    const box = layer?.box ?? { x: 0, y: 0, w: 0, h: 0 };
    records.u32(box.y).u32(box.x).u32(box.y + box.h).u32(box.x + box.w).u16(4);
    for (const [id, which] of [[0xffff, 3], [0, 0], [1, 1], [2, 2]] as const) {
      const c = layer ? new Bytes().u16(1) : new Bytes().u16(0);
      if (layer) { const { counts, rows } = channel(layer.pixels, box, which); c.all(counts).all(rows); }
      records.u16(id).u32(c.length);
      pixels.all(c);
    }
    // Bit 2: hidden. Bits 8 and 16: a group's own record, which has no pixels.
    records.text("8BIM").text(KEYS[layer?.blend ?? "normal"]).u8(Math.round((layer?.opacity ?? 1) * 255), 0, (layer?.hidden ? 2 : 0) | (section ? 24 : 0), 0);
    const extra = new Bytes().u32(0).u32(0);
    const ascii = name.replace(/[^\x20-\x7e]/g, "_").slice(0, 255);
    extra.u8(ascii.length).text(ascii);
    while ((extra.length - 8) % 4) extra.u8(0);
    const unicode = new Bytes().u32(name.length);
    for (let i = 0; i < name.length; i++) unicode.u16(name.charCodeAt(i));
    if (unicode.length % 4) unicode.u16(0);
    extra.text("8BIMluni").sized(unicode);
    if (section) extra.text("8BIMlsct").sized(section === 3 ? new Bytes().u32(3) : new Bytes().u32(section).text("8BIMpass"));
    records.sized(extra);
  };
  for (const g of groups) {
    record("</Layer group>", undefined, 3);
    for (const l of g.layers) record(l.name, l);
    record(g.name, undefined, 1);
  }
  // A negative count: the merged picture's fourth channel is what is see-through.
  const info = new Bytes().u16(-count & 0xffff).all(records).all(pixels);
  while (info.length % 4) info.u8(0);
  const out = new Bytes().text("8BPS").u16(1).u8(0, 0, 0, 0, 0, 0).u16(4).u32(height).u32(width).u16(8).u16(3);
  out.u32(0).u32(0).sized(new Bytes().sized(info).u32(0));
  const whole = [0, 1, 2, 3].map((which) => channel(merged, { x: 0, y: 0, w: width, h: height }, which));
  out.u16(1);
  for (const c of whole) out.all(c.counts);
  for (const c of whole) out.all(c.rows);
  return out.out();
}
