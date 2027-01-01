/** Types for the part of Kit Painter's code the page uses. */
export interface Palette {
  id: string;
  colours?: { id: string; name: string; colour: string }[];
  shades: { id: string; at: number }[];
}
export interface Levels {
  black: number;
  white: number;
  gamma: number;
}
/** 256 colours, four bytes each. */
export function rampOf(palette: Palette, colour: string, id: string): Uint8Array;
export function levelledRamp(ramp: Uint8Array, levels: Levels | undefined): Uint8Array;
/** The palette with a colour's own shades. */
export function rampMaterial(palette: Palette, id: string): Palette;
/** Black, the shades and white, evenly: what the shades are moved along. Four bytes each. */
export function stripOf(palette: Palette, colour: string, id: string): Uint8Array;
/** Where each shade is along the strip, 0 to 1. */
export function spotsOf(palette: Palette, id: string): number[];
/** A shade moved along the strip, stopping at the ones beside it. */
export function withShadeAt(palette: Palette, id: string, shade: string, at: number): Palette;
export function untuned(palette: Palette, colour: string): Palette;
