//! One layer being painted on with a MyPaint brush.
//!
//! The layer comes in and goes out as RGBA8 (grey + alpha, straight). While a stroke runs it is kept in Hokusai's
//! 15-bit tiles, made only where the brush reaches. The greys are painted as they are, with no light-curve
//! conversion, as the app's own brush does.

use hokusai_core::brushmodes::draw_dab_default;
use hokusai_core::tile::{empty_tile, TilePixels, TILE_SIZE};
use hokusai_core::{Brush, BrushSetting, BrushState, Dab, SettingValue, TiledSurface};
use std::cell::OnceCell;

const T: i32 = TILE_SIZE as i32;
const ONE: u32 = 1 << 15;

struct Layer {
    w: i32,
    h: i32,
    across: i32,
    down: i32,
    pixels: Vec<u8>,
    tiles: Vec<OnceCell<Box<TilePixels>>>,
    dirty: Vec<bool>,
    /// What lies off the canvas is painted here and forgotten.
    off: Box<TilePixels>,
    /// Mirror: every dab is also made on the other side of this upright line.
    mirror: Option<f32>,
    painted: bool,
}

/// A stored pixel as the tiles keep it: 15 bits, multiplied by its alpha.
fn wide(px: &[u8]) -> [u16; 4] {
    let a = (px[3] as u32 * ONE + 127) / 255;
    let c = |v: u8| ((v as u32 * a + 127) / 255) as u16;
    [c(px[0]), c(px[1]), c(px[2]), a as u16]
}

impl Layer {
    fn index(&self, tx: i32, ty: i32) -> Option<usize> {
        (tx >= 0 && ty >= 0 && tx < self.across && ty < self.down).then(|| (ty * self.across + tx) as usize)
    }
    fn tile(&self, i: usize) -> &TilePixels {
        self.tiles[i].get_or_init(|| {
            let mut tile = empty_tile();
            let (tx, ty) = (i as i32 % self.across, i as i32 / self.across);
            for y in 0..T.min(self.h - ty * T) {
                for x in 0..T.min(self.w - tx * T) {
                    let at = (((ty * T + y) * self.w + tx * T + x) * 4) as usize;
                    tile[y as usize][x as usize] = wide(&self.pixels[at..at + 4]);
                }
            }
            tile
        })
    }
    /// Writes the painted tiles back to the pixels. Returns the box they cover: x, y, w, h.
    fn flush(&mut self) -> [i32; 4] {
        let (mut x0, mut y0, mut x1, mut y1) = (self.w, self.h, 0, 0);
        for i in 0..self.tiles.len() {
            if !std::mem::take(&mut self.dirty[i]) {
                continue;
            }
            let Some(tile) = self.tiles[i].get() else { continue };
            let (left, top) = (i as i32 % self.across * T, i as i32 / self.across * T);
            for y in 0..T.min(self.h - top) {
                for x in 0..T.min(self.w - left) {
                    let at = (((top + y) * self.w + left + x) * 4) as usize;
                    let (px, new) = (&mut self.pixels[at..at + 4], tile[y as usize][x as usize]);
                    // Untouched pixels keep exactly the bytes they had.
                    if wide(px) == new {
                        continue;
                    }
                    let a = new[3] as u32;
                    let grey = if a == 0 { 0 } else { ((new[1] as u32 * 255 + a / 2) / a).min(255) as u8 };
                    px[0] = grey;
                    px[1] = grey;
                    px[2] = grey;
                    px[3] = ((a * 255 + ONE / 2) / ONE) as u8;
                }
            }
            x0 = x0.min(left);
            y0 = y0.min(top);
            x1 = x1.max((left + T).min(self.w));
            y1 = y1.max((top + T).min(self.h));
        }
        if x1 <= x0 { [0; 4] } else { [x0, y0, x1 - x0, y1 - y0] }
    }
}

/// A dab finer than a pixel would fall between the pixels and leave nothing: it is made a pixel wide, and fainter
/// the finer it was.
fn fine(dab: &Dab) -> Dab {
    let share = if dab.hardness <= 0.0 {
        // What the brush's own edge smoothing makes of a dab too small for it.
        (1.0 + dab.hardness) / (1.0 - dab.hardness)
    } else if dab.radius < 1.0 {
        dab.radius
    } else if dab.radius < 1.5 && dab.hardness < 0.5 {
        // As small and so soft, it would be too faint to see.
        return Dab { hardness: 0.5, ..*dab };
    } else {
        return *dab;
    };
    Dab { radius: 1.0, hardness: 0.5, aspect_ratio: 1.0, opaque: dab.opaque * share.clamp(0.25, 1.0), ..*dab }
}

impl TiledSurface for Layer {
    fn tile_request_start(&mut self, tx: i32, ty: i32) -> &mut TilePixels {
        let Some(i) = self.index(tx, ty) else { return &mut self.off };
        self.tile(i);
        self.dirty[i] = true;
        self.tiles[i].get_mut().unwrap()
    }
    fn tile_request_end(&mut self, _tx: i32, _ty: i32) {}
    fn tile_lookup(&self, tx: i32, ty: i32) -> Option<&TilePixels> {
        self.index(tx, ty).map(|i| self.tile(i))
    }
    fn draw_dab(&mut self, dab: &Dab) -> bool {
        let dab = &fine(dab);
        let mut hit = draw_dab_default(self, dab);
        if let Some(line) = self.mirror {
            hit |= draw_dab_default(self, &Dab { x: 2.0 * line - dab.x, angle: -dab.angle, ..*dab });
        }
        self.painted |= hit;
        hit
    }
}

pub struct Engine {
    layer: Layer,
    /// The brush as its file has it, and as it is for this stroke.
    picked: Brush,
    brush: Brush,
    state: BrushState,
    last: (f32, f32, f32),
    out: [i32; 4],
}

#[no_mangle]
pub extern "C" fn take(len: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; len].into_boxed_slice()) as *mut u8
}

/// # Safety
/// `ptr` and `len` must be what `take` was given and gave.
#[no_mangle]
pub unsafe extern "C" fn give(ptr: *mut u8, len: usize) {
    drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)));
}

#[no_mangle]
pub extern "C" fn engine_new(w: i32, h: i32) -> *mut Engine {
    let (across, down) = ((w + T - 1) / T, (h + T - 1) / T);
    let n = (across * down) as usize;
    Box::into_raw(Box::new(Engine {
        layer: Layer {
            w, h, across, down,
            pixels: vec![0; (w * h * 4) as usize],
            tiles: (0..n).map(|_| OnceCell::new()).collect(),
            dirty: vec![false; n],
            off: empty_tile(),
            mirror: None,
            painted: false,
        },
        picked: Brush::new(),
        brush: Brush::new(),
        state: BrushState::default(),
        last: (0.0, 0.0, 0.0),
        out: [0; 4],
    }))
}

/// # Safety
/// `e` must come from `engine_new`, and not be used again.
#[no_mangle]
pub unsafe extern "C" fn engine_free(e: *mut Engine) {
    drop(Box::from_raw(e));
}

/// The layer's pixels, to be filled in before `begin` and read after `flush`.
#[no_mangle]
pub extern "C" fn pixels(e: &mut Engine) -> *mut u8 {
    e.layer.pixels.as_mut_ptr()
}

/// Picks the brush (a `.myb` file's text). Returns whether it could be read.
///
/// # Safety
/// `text` must point to `len` bytes.
#[no_mangle]
pub unsafe extern "C" fn pick(e: &mut Engine, text: *const u8, len: usize) -> bool {
    let read = std::str::from_utf8(std::slice::from_raw_parts(text, len)).ok().and_then(|t| hokusai_brush::from_str(t).ok());
    let Some(brush) = read else { return false };
    e.picked = brush;
    true
}

/// Starts a stroke on the pixels as they are now, with the brush last picked. `mirror` is NaN for none.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn begin(e: &mut Engine, size: f32, strength: f32, shade: f32, mirror: f32, x: f32, y: f32, pressure: f32, tilt_x: f32, tilt_y: f32) {
    for (tile, dirty) in e.layer.tiles.iter_mut().zip(e.layer.dirty.iter_mut()) {
        tile.take();
        *dirty = false;
    }
    e.layer.mirror = (!mirror.is_nan()).then_some(mirror);
    e.layer.painted = false;
    e.brush = e.picked.clone();
    let brush = &mut e.brush;
    brush.get_mut(BrushSetting::Radius).base_value = (size / 2.0).max(0.1).ln();
    let opaque = brush.get_mut(BrushSetting::Opaque);
    opaque.base_value *= strength;
    for point in opaque.inputs.iter_mut().flat_map(|input| input.points.iter_mut()) {
        point.1 *= strength;
    }
    brush.set(BrushSetting::ColorH, SettingValue::constant(0.0));
    brush.set(BrushSetting::ColorS, SettingValue::constant(0.0));
    brush.set(BrushSetting::ColorV, SettingValue::constant(shade / 255.0));
    // Greys only: no pigment mixing, which would tint them.
    brush.set(BrushSetting::Paint, SettingValue::constant(0.0));
    // The random numbers go on from the last stroke, so no two have the same grain.
    e.state.reset();
    // The first dab is thinned for the ones that will overlap it, like all the rest: else it is a dark blob.
    for dabs in [BrushSetting::DabsPerActualRadius, BrushSetting::DabsPerBasicRadius, BrushSetting::DabsPerSecond] {
        e.state.prev_settings.values[dabs.index()] = e.brush.get(dabs).base_value;
    }
    e.last = (x, y, pressure);
    e.brush.stroke_to(&mut e.state, &mut e.layer, x, y, pressure, tilt_x, tilt_y, 0.0);
}

/// The pen has moved (or was held still) for `seconds`.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn stroke(e: &mut Engine, x: f32, y: f32, pressure: f32, tilt_x: f32, tilt_y: f32, seconds: f64) {
    e.last = (x, y, pressure);
    // Five seconds or more would count as a new stroke.
    e.brush.stroke_to(&mut e.state, &mut e.layer, x, y, pressure, tilt_x, tilt_y, seconds.min(4.0));
}

/// The pen is lifted: what lags behind it is painted, and a tap leaves a mark.
#[no_mangle]
pub extern "C" fn finish(e: &mut Engine) {
    e.brush.finish_stroke(&mut e.state, &mut e.layer);
    let (x, y, p) = e.last;
    let step = e.brush.get(BrushSetting::Radius).base_value.exp() * 0.25;
    if !e.layer.painted {
        // A tap is one dab with none to overlap it: it is laid down in full.
        e.state.prev_settings = Default::default();
    }
    for i in 1..=8 {
        if e.layer.painted {
            break;
        }
        e.brush.stroke_to(&mut e.state, &mut e.layer, x + if i % 2 == 0 { 0.0 } else { step }, y, p, 0.0, 0.0, 0.02);
    }
}

/// Brings the pixels up to date. Returns where the box that changed is: x, y, w, h (w = 0 for nothing).
#[no_mangle]
pub extern "C" fn flush(e: &mut Engine) -> *const i32 {
    e.out = e.layer.flush();
    e.out.as_ptr()
}
