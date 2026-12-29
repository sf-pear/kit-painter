import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { GREY, MATERIALS, hexRgb, rampCss, rampGradient, rampOf } from "./paint/ramp";
import { Painting } from "./paint/painting";
import type { Brush } from "./paint/surface";
import { createToneMapper, type Crop } from "./paint/tone-map";
import { read, remove, write } from "./store";
import {
  COMPARE_EYES, COMPARE_HAIR, EYE_COLOURS, HAIR_COLOURS, START, columnsOf, greyOf, newPart, pickOf, pictureKey, pictureKeys,
  oneOf, randomCharacter, readDoc, readKitFile, skinOf, stackOf, toggled, wearingOnly, withPick, wornOf,
  type Character, type Doc, type KitFile, type Layer, type Option, type OwnPart, type Part,
} from "./kit";
import { COPY } from "./copy";
import { exportForGodot } from "./export";
import { PartSettings } from "./PartSettings";
import { NewPart } from "./NewPart";
import { ColourDot } from "./ColourDot";
import { BrushIcon, DiceIcon, EraserIcon, EyeIcon, EyeOffIcon, TrashIcon, GearIcon, FitIcon, FoldAwayIcon, FoldOutIcon, GridIcon, MoveIcon, RedoIcon, UndoIcon } from "./icons";
import { Compare, WHOLE, clampView, cropOfView, type View } from "./Compare";

/** Every drawing's size in pixels. */
export const SIZE = 768;
const CELL = 192;
const THUMB = 144;

type Mode = "draw" | "build";
const NO_ZOOM = { z: 1, x: 0, y: 0 };
const MAX_ZOOM = 16;
/** The shades offered as swatches, dark to light, as greys (0–255). */
const SHADES = [20, 54, 88, 122, 150, 178, 204, 226, 244] as const;
type Tool = { erase: boolean; size: number; soft: number; strength: number; shade: number };
const START_TOOL: Tool = { erase: false, size: 24, soft: 0.2, strength: 1, shade: Math.round(MATERIALS.skin.base * 255) };

const stored = (key: string) => `picture:${key}`;
const fileName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "-");

export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function App() {
  const [painting] = useState(() => new Painting(SIZE, SIZE));
  const [mapper] = useState(() => createToneMapper(SIZE));
  const [doc, setDoc] = useState<Doc>(START);
  const [mode, setMode] = useState<Mode>("draw");
  const [tool, setTool] = useState<Tool>(START_TOOL);
  const [steps, setSteps] = useState({ undo: false, redo: false });
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState(false);
  const [adding, setAdding] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [tonesOpen, setTonesOpen] = useState(true);
  /** Asking what a new option starts from. */
  const [starting, setStarting] = useState(false);
  /** The canvas as the plain grey that is really painted, instead of through the colour ramps. */
  const [greyView, setGreyView] = useState(false);
  /** The picture just chosen to draw on: for a moment everything else on the canvas is faint, so it shows. */
  const [flash, setFlash] = useState(false);
  const flashTimer = useRef(0);
  const flashLayer = () => { setFlash(true); clearTimeout(flashTimer.current); flashTimer.current = window.setTimeout(() => setFlash(false), 900); };
  const [view, setView] = useState<View>(WHOLE);
  /** Of a part worn several at once: the option being drawn. */
  const [drawnId, setDrawnId] = useState<string>();

  const main = useRef<HTMLCanvasElement>(null);
  const grey = useRef<HTMLCanvasElement>(null);
  /** The small canvases: grid cells ("cell:<column>:<tone>") and option thumbnails ("option:<id>"). */
  const smalls = useRef(new Map<string, HTMLCanvasElement>());
  const small = (key: string) => (el: HTMLCanvasElement | null) => { if (el) smalls.current.set(key, el); else smalls.current.delete(key); };
  /** Categories hidden from the drawing canvas while you work: only a view, the character still wears them. */
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const now = useRef({ doc, tool, drawnId, view, greyView, flash, hidden, mode });
  now.current = { doc, tool, drawnId, view, greyView, flash, hidden, mode };

  const part = doc.parts.find((p) => p.id === doc.partId) ?? doc.parts[0]!;
  const layer = part.layers.find((l) => l.id === doc.layerId) ?? part.layers[0]!;
  const character = doc.character;
  const worn = wornOf(character, part);
  const option = worn.find((o) => o.id === drawnId) ?? pickOf(character, part);
  const target = option ? pictureKey(option, layer) : undefined;
  const tone = doc.tones.find((t) => t.id === character.toneId) ?? doc.tones[0]!;
  const colourRamp = rampOf(layer.material, { skin: tone.colour, hair: character.hair, eyes: character.eyes, brows: character.brows }, layer.colour);
  // Ink has no colour of its own: its shades are shown as they look on the skin.
  const inkOnSkin = useMemo(() => {
    const [r, g, b] = hexRgb(tone.colour), out = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) out.set([(r * i) / 255, (g * i) / 255, (b * i) / 255, 255], i * 4);
    return out;
  }, [tone.colour]);
  const ramp = greyView ? GREY : layer.material === "ink" ? inkOnSkin : colourRamp;
  const columns = columnsOf(doc);

  // ----- showing: every view is a character's layers stacked, each through its material's ramp -----
  const frame = useRef(0);
  /** Pictures that changed since the graphics card last got them. */
  const stale = useRef(new Set<string>());
  // bounded: one per picture of the kit, removed when its picture changes or goes
  const boxes = useRef(new Map<string, { x: number; y: number; w: number; h: number } | undefined>());
  /** The square piece of the picture that holds an option, so a small nose still fills its thumbnail. */
  const cropOf = useCallback((p: Part, o: Option): Crop | undefined => {
    let x0 = SIZE, y0 = SIZE, x1 = 0, y1 = 0;
    for (const l of p.layers) {
      const key = pictureKey(o, l);
      if (!painting.has(key)) continue;
      if (!boxes.current.has(key)) boxes.current.set(key, painting.layer(key).bounds());
      const b = boxes.current.get(key);
      if (!b) continue;
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
    }
    if (x1 <= x0) return undefined;
    const side = Math.min(SIZE, Math.max(x1 - x0, y1 - y0, 120) * 1.2);
    const left = Math.min(SIZE - side, Math.max(0, (x0 + x1 - side) / 2)), top = Math.min(SIZE - side, Math.max(0, (y0 + y1 - side) / 2));
    return [left / SIZE, top / SIZE, side / SIZE, side / SIZE];
  }, [painting]);

  const show = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      for (const id of stale.current) if (painting.has(id)) mapper.setLayer(id, painting.layer(id).canvas);
      stale.current.clear();
      const d = now.current.doc;
      const p = d.parts.find((x) => x.id === d.partId) ?? d.parts[0]!;
      const l = p.layers.find((x) => x.id === d.layerId) ?? p.layers[0]!;
      const c = d.character;
      const drawn = wornOf(c, p).find((o) => o.id === now.current.drawnId) ?? pickOf(c, p);
      const drawnKey = drawn && pictureKey(drawn, l);
      if (main.current) {
        mapper.render(
          stackOf(d, c, skinOf(d, c)).filter((x) => now.current.mode !== "draw" || !d.parts.some((q) => now.current.hidden.has(q.id) && q.layers.some((y) => x.id.endsWith(`:${y.id}`))))
          .map((x) => ({
            ...x,
            ...(now.current.greyView ? { ramp: GREY } : {}),
            ...(now.current.flash && x.id !== drawnKey ? { opacity: (x.opacity ?? 1) * 0.2 } : {}),
          })),
          main.current,
        );
      }
      if (grey.current) mapper.render(greyOf(drawn, l), grey.current);
      for (const t of d.tones) {
        const card = smalls.current.get(`tone:${t.id}`);
        if (card) mapper.render(stackOf(d, c, t.colour), card);
      }
      const crop = cropOfView(now.current.view);
      for (const column of columnsOf(d)) {
        for (const t of d.tones) {
          const cell = smalls.current.get(`cell:${column.key}:${t.id}`);
          if (cell) mapper.render(stackOf(d, column.character, t.colour), cell, crop);
        }
      }
      // Build's tiles: every part's options, each on the character and zoomed to the option.
      for (const bp of d.parts) {
        for (const o of bp.options) {
          const tile = smalls.current.get(`build:${o.id}`);
          if (tile) mapper.render(stackOf(d, wearingOnly(c, bp, o.id), skinOf(d, c)), tile, cropOf(bp, o));
        }
      }
      for (const o of p.options) {
        const thumb = smalls.current.get(`option:${o.id}`);
        if (thumb) mapper.render(stackOf(d, wearingOnly(c, p, o.id), skinOf(d, c)), thumb, cropOf(p, o));
      }
    });
  }, [mapper, painting, cropOf]);
  useEffect(show, [show, doc, mode, ready, drawnId, comparing, view, greyView, flash, hidden]);

  /** The view that fills the pictures with what is being compared (a part's drawings, the hair, the irises). */
  const focusOn = useCallback((d: Doc, compare: string): View => {
    const material = compare === COMPARE_HAIR ? "hair" : compare === COMPARE_EYES ? "eyes" : undefined;
    let x0 = SIZE, y0 = SIZE, x1 = 0, y1 = 0;
    for (const p of d.parts) {
      if (!material && p.id !== compare) continue;
      for (const l of p.layers) {
        if (material && l.material !== material) continue;
        for (const o of p.options) {
          const key = pictureKey(o, l);
          if (!painting.has(key)) continue;
          if (!boxes.current.has(key)) boxes.current.set(key, painting.layer(key).bounds());
          const b = boxes.current.get(key);
          if (!b) continue;
          x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
        }
      }
    }
    if (x1 <= x0) return WHOLE;
    const z = SIZE / (Math.max(x1 - x0, y1 - y0) * 1.25);
    return z < 1.25 ? WHOLE : clampView({ x: (x0 + x1) / 2 / SIZE, y: (y0 + y1) / 2 / SIZE, z });
  }, [painting]);
  const openCompare = () => { setView(focusOn(doc, doc.compare)); setComparing(true); };

  // ----- saving: in this browser, a moment after the last change; each picture is its own file -----
  const saveTimer = useRef(0);
  const unsaved = useRef(new Set<string>());
  const saveSoon = useCallback((id: string) => {
    unsaved.current.add(id);
    setSaving(true);
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      const ids = [...unsaved.current];
      unsaved.current.clear();
      try {
        for (const one of ids) if (painting.has(one)) await write(stored(one), await painting.layer(one).png());
      } finally {
        if (!unsaved.current.size) setSaving(false);
      }
    }, 600);
  }, [painting]);

  const forget = useCallback((ids: string[]) => {
    for (const id of ids) { painting.drop(id); mapper.dropLayer(id); unsaved.current.delete(id); boxes.current.delete(id); void remove(stored(id)); }
    setSteps({ undo: painting.canUndo, redo: painting.canRedo });
  }, [painting, mapper]);

  /** Replaces everything with a kit from a file. */
  const openKit = useCallback(async (kit: KitFile) => {
    forget(painting.ids());
    for (const [id, url] of Object.entries(kit.pictures)) {
      painting.layer(id).load(await createImageBitmap(await (await fetch(url)).blob()));
      stale.current.add(id);
      saveSoon(id);
    }
    setDoc(kit.doc);
  }, [painting, forget, saveSoon]);

  useEffect(() => {
    void (async () => {
      // ?kit=<address>: opens a kit file from the web (how an example is linked to).
      const linked = new URLSearchParams(location.search).get("kit");
      if (linked) {
        history.replaceState(null, "", location.pathname);
        const kit = readKitFile(await (await fetch(linked)).text().catch(() => ""));
        if (kit) { await openKit(kit); setReady(true); return; }
      }
      const d = readDoc(await read<unknown>("kit")) ?? START;
      for (const key of pictureKeys(d)) {
        const picture = await read<Blob>(stored(key));
        if (!picture) continue;
        painting.layer(key).load(await createImageBitmap(picture));
        stale.current.add(key);
      }
      setDoc(d);
      setReady(true);
    })();
  }, [painting, openKit]);
  useEffect(() => { if (ready) void write("kit", doc); }, [doc, ready]);

  const changed = useCallback((id: string | undefined) => {
    setSteps({ undo: painting.canUndo, redo: painting.canRedo });
    if (!id) return;
    boxes.current.delete(id);
    stale.current.add(id);
    show();
    saveSoon(id);
  }, [painting, show, saveSoon]);
  const undo = useCallback(() => changed(painting.undo()), [painting, changed]);
  const redo = useCallback(() => changed(painting.redo()), [painting, changed]);

  // ----- the view: the canvas zoomed and moved on screen; the picture and where strokes land are untouched -----
  const [zoom, setZoom] = useState(NO_ZOOM);
  const stage = useRef<HTMLDivElement>(null);
  const kept = (v: { z: number; x: number; y: number }) => {
    const z = Math.min(MAX_ZOOM, Math.max(1, v.z));
    if (z === 1) return NO_ZOOM;
    const limit = ((main.current?.offsetWidth ?? 0) * z) / 2;
    return { z, x: Math.min(limit, Math.max(-limit, v.x)), y: Math.min(limit, Math.max(-limit, v.y)) };
  };
  /** Zooms by a factor, the point at (mx, my) on screen staying where it is. */
  const zoomAt = useCallback((mx: number, my: number, factor: number) => {
    const r = stage.current?.getBoundingClientRect();
    if (!r) return;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    setZoom((v) => {
      const z = Math.min(MAX_ZOOM, Math.max(1, v.z * factor)), k = z / v.z;
      return kept({ z, x: v.x + (mx - cx - v.x) * (1 - k), y: v.y + (my - cy - v.y) * (1 - k) });
    });
  }, []);
  /** Zooms to an amount, what is in the middle of the view staying there. */
  const zoomTo = (z: number) => setZoom((v) => kept({ z, x: (v.x * Math.min(MAX_ZOOM, Math.max(1, z))) / v.z, y: (v.y * Math.min(MAX_ZOOM, Math.max(1, z))) / v.z }));
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoomAt]);
  // bounded: the fingers on the screen
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; cx: number; cy: number } | null>(null);
  const pan = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const space = useRef(false);
  /** The Move tool: a drag moves the view and paints nothing. */
  const [moving, setMoving] = useState(false);
  const movingNow = useRef(moving);
  movingNow.current = moving;
  const measure = () => {
    const [a, b] = [...touches.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
    return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  };
  const stageDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest("button, input, .zoombar")) return;
    if (e.pointerType === "touch") {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.current.size !== 2) {
        // The Move tool: one finger moves the view.
        if (movingNow.current && touches.current.size === 1) { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); pan.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY }; }
        return;
      }
      pan.current = null;
      // A second finger: the first one wasn't drawing after all.
      const d = drawing.current;
      if (d) { drawing.current = null; painting.layer(d.id).end(); changed(painting.undo()); }
      pinch.current = measure();
    } else if (e.button === 1 || space.current || (movingNow.current && e.button === 0)) {
      e.stopPropagation();
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      pan.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY };
    }
  };
  const stageMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = pan.current;
    if (p?.pointer === e.pointerId) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      pan.current = { ...p, x: e.clientX, y: e.clientY };
      setZoom((v) => kept({ ...v, x: v.x + dx, y: v.y + dy }));
      return;
    }
    if (!touches.current.has(e.pointerId)) return;
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = pinch.current;
    if (!g || touches.current.size < 2) return;
    e.stopPropagation();
    const m = measure();
    zoomAt(m.cx, m.cy, m.d / g.d);
    setZoom((v) => kept({ ...v, x: v.x + m.cx - g.cx, y: v.y + m.cy - g.cy }));
    pinch.current = m;
  };
  const stageUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pan.current?.pointer === e.pointerId) pan.current = null;
    touches.current.delete(e.pointerId);
    if (touches.current.size < 2) pinch.current = null;
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== "Space" || (e.target instanceof HTMLInputElement && e.target.type === "text") || e.target instanceof HTMLSelectElement) return;
      e.preventDefault();
      space.current = e.type === "keydown";
    };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("keyup", key); };
  }, []);

  // ----- drawing: on the chosen layer of the option the character shows for the chosen part -----
  const drawing = useRef<{ pointer: number; id: string } | null>(null);
  const penSeen = useRef(false);
  const at = (e: { clientX: number; clientY: number }) => {
    const box = main.current!.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * SIZE, ((e.clientY - box.top) / box.height) * SIZE] as const;
  };
  // Only a pen says how hard it is pressed; a mouse or finger paints at full size.
  const pressure = (e: { pointerType: string; pressure: number }) => (e.pointerType === "pen" ? e.pressure : 1);

  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "pen") penSeen.current = true;
    // Once a pen has drawn, a touch is a resting hand, not a stroke.
    if (mode !== "draw" || !target || (e.pointerType === "touch" && penSeen.current) || e.button !== 0 || drawing.current || space.current || touches.current.size > 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = { pointer: e.pointerId, id: target };
    const brush: Brush = { ...now.current.tool };
    painting.remember(target);
    painting.layer(target).begin(brush, ...at(e), pressure(e));
    stale.current.add(target);
    show();
  };
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drawing.current;
    if (d?.pointer !== e.pointerId) return;
    const native = e.nativeEvent;
    const points = native.getCoalescedEvents?.() ?? [];
    for (const p of points.length ? points : [native]) painting.layer(d.id).move(...at(p), pressure(p));
    stale.current.add(d.id);
    show();
  };
  const up = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drawing.current;
    if (d?.pointer !== e.pointerId) return;
    drawing.current = null;
    painting.layer(d.id).end();
    changed(d.id);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const k = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && k === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.metaKey || e.ctrlKey) && k === "y") { e.preventDefault(); redo(); }
      else if (k === "b") { setMoving(false); setTool((t) => ({ ...t, erase: false })); }
      else if (k === "e") { setMoving(false); setTool((t) => ({ ...t, erase: true })); }
      else if (k === "h") setMoving(true);
      else if (k === "[") setTool((t) => ({ ...t, size: Math.max(1, t.size - 4) }));
      else if (k === "]") setTool((t) => ({ ...t, size: Math.min(300, t.size + 4) }));
      else if (k === "0") setZoom(NO_ZOOM);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [undo, redo]);

  // ----- the shade: where on the ramp the brush paints -----
  const pickShade = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = e.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    setTool((t) => ({ ...t, shade: Math.round(f * 255), erase: false }));
  };
  /** A layer of another material starts on that material's own colour. */
  const shadeFor = (next: Layer) => { if (next.material !== layer.material) setTool((t) => ({ ...t, shade: Math.round(MATERIALS[next.material].base * 255) })); };

  // ----- the character, parts and options -----
  const setCharacter = (change: (c: Character) => Character) => setDoc((d) => ({ ...d, character: change(d.character) }));
  const choosePart = (p: Part) => {
    const next = p.layers[p.layers.length - 1]!;
    setDoc((d) => ({ ...d, partId: p.id, layerId: next.id }));
    shadeFor(next);
    flashLayer();
  };
  const chooseLayer = (l: Layer) => { setDoc((d) => ({ ...d, layerId: l.id })); shadeFor(l); flashLayer(); };
  const addPart = (name: string, own?: OwnPart) => { setAdding(false); setDoc((d) => newPart(d, name, own)); };
  /** A tap on an option's tile: wears it; of a part worn several at once, a tap on the one being drawn takes it off. */
  const tapOption = (o: Option) => {
    if (!part.many) setCharacter((c) => withPick(c, part.id, o.id));
    else if (!worn.some((w) => w.id === o.id)) { setCharacter((c) => toggled(c, part, o.id)); setDrawnId(o.id); }
    else if (o.id === option?.id) setCharacter((c) => toggled(c, part, o.id));
    else setDrawnId(o.id);
  };
  /** A new option: empty, or starting as a copy of one the part already has. */
  const addOption = (from?: Option) => {
    setStarting(false);
    const id = crypto.randomUUID();
    if (from) {
      for (const l of part.layers) {
        const source = pictureKey(from, l), copy = pictureKey({ id, name: "" }, l);
        if (!painting.has(source)) continue;
        painting.layer(copy).load(painting.layer(source).canvas);
        stale.current.add(copy);
        saveSoon(copy);
      }
    }
    const taken = new Set(part.options.map((o) => o.name));
    let n = part.options.length + 1;
    while (taken.has(`${part.name} ${n}`)) n++;
    setDoc((d) => ({
      ...d,
      parts: d.parts.map((p) => (p.id === part.id ? { ...p, options: [...p.options, { id, name: `${part.name} ${n}` }] } : p)),
      character: part.many ? toggled(d.character, part, id) : withPick(d.character, part.id, id),
    }));
    setDrawnId(id);
  };
  const editPart = (change: (p: Part) => Part) => setDoc((d) => ({ ...d, parts: d.parts.map((p) => (p.id === part.id ? change(p) : p)) }));
  const renameOption = () => {
    if (!option) return;
    const name = window.prompt(COPY.nameOption, option.name)?.trim();
    if (name) editPart((p) => ({ ...p, options: p.options.map((o) => (o.id === option.id ? { ...o, name } : o)) }));
  };
  const deleteOption = () => {
    if (!option || part.options.length < 2 || !window.confirm(COPY.deleteOption(option.name))) return;
    forget(part.layers.map((l) => pictureKey(option, l)));
    editPart((p) => ({ ...p, options: p.options.filter((o) => o.id !== option.id) }));
  };
  const picker = useRef<HTMLInputElement>(null);
  const kitPicker = useRef<HTMLInputElement>(null);
  const bringIn = async (file: File | undefined) => {
    if (!file || !target) return;
    const picture = await createImageBitmap(file);
    painting.remember(target);
    painting.layer(target).bringIn(picture, picture.width, picture.height);
    changed(target);
  };

  // ----- skin tones -----
  const recolour = (id: string, colour: string) => setDoc((d) => ({ ...d, tones: d.tones.map((t) => (t.id === id ? { ...t, colour } : t)) }));
  const addTone = () =>
    setDoc((d) => {
      const id = crypto.randomUUID();
      return { ...d, tones: [...d.tones, { id, name: COPY.newTone(d.tones.length + 1), colour: tone.colour }], character: { ...d.character, toneId: id } };
    });
  const removeTone = () =>
    window.confirm(COPY.askDelete(tone.name)) && setDoc((d) => {
      if (d.tones.length < 2) return d;
      const tones = d.tones.filter((t) => t.id !== tone.id);
      return { ...d, tones, character: { ...d.character, toneId: tones[0]!.id } };
    });

  // ----- files -----
  const pictures = () => Object.fromEntries(pictureKeys(doc).filter((k) => painting.has(k)).map((k) => [k, painting.layer(k).canvas.toDataURL("image/png")]));
  const saveKit = () => download(new Blob([JSON.stringify({ kit: 2, size: SIZE, doc, pictures: pictures() } satisfies KitFile)], { type: "application/json" }), "character.kit.json");
  const openKitFile = async (file: File | undefined) => {
    if (!file) return;
    const kit = readKitFile(await file.text());
    if (!kit) { window.alert(COPY.notAKit); return; }
    if (painting.ids().length && !window.confirm(COPY.replaceKit)) return;
    await openKit(kit);
  };
  const savePicture = () => main.current?.toBlob((b) => b && download(b, `${fileName(character.name?.trim() || `character-${tone.name}`)}.png`), "image/png");
  const saveGrey = async () => target && option && download(await painting.layer(target).png(), `${fileName(part.name)}-${fileName(option.name)}-${fileName(layer.name)}.png`);

  // ----- characters kept in Build -----
  const keepCharacter = () => {
    const name = character.name?.trim() || window.prompt(COPY.nameCharacter, COPY.character(doc.saved.length + 1))?.trim();
    if (name) setDoc((d) => ({ ...d, saved: [...d.saved, { ...d.character, id: crypto.randomUUID(), name }] }));
  };

  const slider = (label: string, value: number, min: number, max: number, set: (v: number) => void, shown: string) => (
    <label className="row">
      <span>{label}</span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => set(Number(e.target.value))} />
      <span className="num">{shown}</span>
    </label>
  );
  const swatches = (colours: readonly string[], value: string, set: (c: string) => void) => (
    <div className="swatches">
      {colours.map((c) => (
        <button key={c} className="swatch" style={{ background: c }} aria-pressed={c.toLowerCase() === value.toLowerCase()} aria-label={c} onClick={() => set(c)} />
      ))}
      <ColourDot className="own" label={COPY.anotherColour} value={value} onChange={set} />
    </div>
  );
  const toneSwatches = (
    <div className="swatches">
      {doc.tones.map((t) => (
        <button key={t.id} className="swatch" style={{ background: t.colour }} aria-pressed={t.id === tone.id} aria-label={t.name} title={t.name} onClick={() => setCharacter((c) => ({ ...c, toneId: t.id }))} />
      ))}
    </div>
  );

  return (
    <div className={`app ${mode}${mode === "draw" && !tonesOpen ? " narrow" : ""}`}>
      <header className="top">
        <strong>{COPY.app}</strong>
        <div className="pill">
          <button className="small" aria-pressed={mode === "draw"} onClick={() => setMode("draw")}>{COPY.draw}</button>
          <button className="small" aria-pressed={mode === "build"} onClick={() => setMode("build")}>{COPY.build}</button>
        </div>
        <span className="status">{saving ? COPY.saving : COPY.saved}</span>
        <span className="gap" />
        <span className="credit">
          {COPY.madeBy} <a href="https://github.com/sf-pear" target="_blank" rel="noreferrer">Sabrina Pereira</a> {COPY.at} <a href="https://tinydevhouse.com" target="_blank" rel="noreferrer">Tiny Dev House</a>
        </span>
        <button className="small" onClick={() => kitPicker.current?.click()}>{COPY.openKit}</button>
        <button className="small" onClick={saveKit}>{COPY.saveKit}</button>
        <button className="small" onClick={() => void exportForGodot(doc, painting)}>{COPY.exportGodot}</button>
        <input ref={kitPicker} type="file" accept=".json,application/json" hidden onChange={(e) => { void openKitFile(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { void bringIn(e.target.files?.[0]); e.target.value = ""; }} />
      </header>

      {mode === "draw" && (
        <aside className="tools">
          <div className="toolrow">
            <button className="square" title={COPY.brush} aria-label={COPY.brush} aria-pressed={!moving && !tool.erase} onClick={() => { setMoving(false); setTool({ ...tool, erase: false }); }}><BrushIcon /></button>
            <button className="square" title={COPY.eraser} aria-label={COPY.eraser} aria-pressed={!moving && tool.erase} onClick={() => { setMoving(false); setTool({ ...tool, erase: true }); }}><EraserIcon /></button>
            <button className="square" title={COPY.undo} aria-label={COPY.undo} disabled={!steps.undo} onClick={undo}><UndoIcon /></button>
            <button className="square" title={COPY.redo} aria-label={COPY.redo} disabled={!steps.redo} onClick={redo}><RedoIcon /></button>
          </div>
          <div className="pill wide" role="group" aria-label={COPY.showAs}>
            <button className="small" aria-pressed={!greyView} onClick={() => setGreyView(false)}>{COPY.inColour}</button>
            <button className="small" aria-pressed={greyView} onClick={() => setGreyView(true)}>{COPY.inGrey}</button>
          </div>
          <div className="group">
            <div className="heading">{COPY.shade}</div>
            <div className="shades">
              {SHADES.map((g) => (
                <button key={g} className="swatch" style={{ background: rampCss(ramp, g) }} aria-pressed={!tool.erase && Math.abs(tool.shade - g) < 8} aria-label={COPY.shadeAt(Math.round((g / 255) * 100))} onClick={() => setTool({ ...tool, shade: g, erase: false })} />
              ))}
            </div>
            <div className="ramp" style={{ background: rampGradient(ramp) }} onPointerDown={pickShade} onPointerMove={pickShade}>
              <div className="mark" style={{ left: `${(tool.shade / 255) * 100}%`, background: rampCss(ramp, tool.shade) }} />
            </div>
            <div className="ends"><span>{COPY.shadow}</span><span>{COPY.highlight}</span></div>
          </div>
          <div className="group">
            {slider(COPY.size, tool.size, 1, 300, (size) => setTool({ ...tool, size }), `${tool.size}`)}
            {slider(COPY.soft, Math.round(tool.soft * 100), 0, 100, (v) => setTool({ ...tool, soft: v / 100 }), `${Math.round(tool.soft * 100)}%`)}
            {slider(COPY.strength, Math.round(tool.strength * 100), 5, 100, (v) => setTool({ ...tool, strength: v / 100 }), `${Math.round(tool.strength * 100)}%`)}
          </div>
          <div className="group end">
            <div className="heading">{COPY.wearing}</div>
            <div className="wearing">
              {doc.parts.filter((p) => wornOf(character, p).length).map((p) => (
                <div className="cat" key={p.id}>
                  <button className="small" aria-pressed={p.id === part.id} onClick={() => choosePart(p)}>
                    <span className="kind">{p.name}</span><span className="on">{wornOf(character, p).map((o) => o.name).join(", ")}</span>
                  </button>
                  <button className="bare" aria-pressed={hidden.has(p.id)} title={hidden.has(p.id) ? COPY.showPart(p.name) : COPY.hidePart(p.name)} aria-label={hidden.has(p.id) ? COPY.showPart(p.name) : COPY.hidePart(p.name)} onClick={() => setHidden((h) => { const n = new Set(h); if (!n.delete(p.id)) n.add(p.id); return n; })}>
                    {hidden.has(p.id) ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>
              ))}
            </div>
            <div className="heading">{[part.name, option?.name, part.layers.length > 1 ? layer.name : undefined].filter(Boolean).join(" · ")}</div>
            <canvas ref={grey} className="grey" width={CELL} height={CELL} />
            <button className="small" disabled={!target} onClick={() => picker.current?.click()}>{COPY.openPicture}</button>
            <button className="small" disabled={!target} onClick={() => void saveGrey()}>{COPY.saveGrey}</button>
          </div>
        </aside>
      )}

      <main className="middle">
        <div className="stage" ref={stage} onPointerDownCapture={stageDown} onPointerMoveCapture={stageMove} onPointerUpCapture={stageUp} onPointerCancelCapture={stageUp}>
          <canvas
            ref={main}
            className={`painting${moving ? " moving" : ""}`}
            style={{ transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.z})` }}
            width={SIZE}
            height={SIZE}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onContextMenu={(e) => e.preventDefault()}
          />
          {mode === "draw" && <button className="square onstage" title={COPY.random} aria-label={COPY.random} onClick={() => setDoc({ ...doc, character: { ...randomCharacter(doc), toneId: character.toneId, name: character.name } })}><DiceIcon /></button>}
          <div className="zoombar onstage">
            <button className="square" title={COPY.move} aria-label={COPY.move} aria-pressed={moving} onClick={() => setMoving(true)}><MoveIcon /></button>
            <button className="square" title={COPY.zoomOut} aria-label={COPY.zoomOut} disabled={zoom.z <= 1} onClick={() => zoomTo(zoom.z / 1.5)}>−</button>
            <input type="range" aria-label={COPY.zoom} min={100} max={MAX_ZOOM * 100} value={Math.round(zoom.z * 100)} onChange={(e) => zoomTo(Number(e.target.value) / 100)} />
            <button className="square" title={COPY.zoomIn} aria-label={COPY.zoomIn} disabled={zoom.z >= MAX_ZOOM} onClick={() => zoomTo(zoom.z * 1.5)}>+</button>
            <span className="num">{Math.round(zoom.z * 100)}%</span>
            <button className="square" title={COPY.fit(Math.round(zoom.z * 100))} aria-label={COPY.fit(Math.round(zoom.z * 100))} disabled={zoom.z === 1} onClick={() => setZoom(NO_ZOOM)}><FitIcon /></button>
          </div>
          {mode === "draw" && !target && <div className="hint">{COPY.nothingToDraw(part.name)}</div>}
        </div>

        {mode === "draw" && (
          <div className="dock">
            <div className="cats">
              {doc.parts.map((p) => (
                <button key={p.id} className="small" aria-pressed={p.id === part.id} onClick={() => choosePart(p)}><span>{p.name}</span><span className="count">{p.options.length}</span></button>
              ))}
              <button className="small add" onClick={() => setAdding(true)}>{COPY.addPart}</button>
            </div>
            <div className="dockmain">
            <div className="tabs">
              <span className="heading">{part.name}</span>
              <span className="gap" />
              {part.layers.length > 1 && <span className="status">{COPY.drawingOn}</span>}
              {part.layers.length > 1 && (
                <div className="pill" role="group" aria-label={COPY.drawingOn}>
                  {part.layers.map((l) => (
                    <button key={l.id} className="small" aria-pressed={l.id === layer.id} onClick={() => chooseLayer(l)}>{l.name}</button>
                  ))}
                </div>
              )}
              <button className="bare" title={COPY.partSettings(part.name)} aria-label={COPY.partSettings(part.name)} onClick={() => setSettings(true)}><GearIcon /></button>
            </div>
            <div className="options">
              {part.canBeEmpty && !part.many && (
                <button className="option" aria-pressed={!option} onClick={() => setCharacter((c) => withPick(c, part.id, null))}>
                  <span className="empty" /><span>{COPY.none}</span>
                </button>
              )}
              {part.options.map((o) => (
                <button key={o.id} className={`option${o.id === option?.id ? " drawing" : ""}`} aria-pressed={worn.some((w) => w.id === o.id)} onClick={() => tapOption(o)}>
                  <canvas width={THUMB} height={THUMB} ref={small(`option:${o.id}`)} /><span>{o.name}</span>
                </button>
              ))}
              <button className="option add" onClick={() => (part.options.some((o) => cropOf(part, o)) ? setStarting(true) : addOption())}><span className="empty">+</span><span>{COPY.newOne(oneOf(part))}</span></button>
              <span className="gap" />
              <div className="stackv">
                <button className="small" disabled={!option} title={option && COPY.renameIt(option.name)} onClick={renameOption}>{COPY.rename}</button>
                <button className="small" disabled={!target} onClick={() => { if (target && option && window.confirm(COPY.askClear(option.name))) { painting.remember(target); painting.layer(target).clear(); changed(target); } }}>{COPY.clearShort}</button>
                <button className="small" disabled={!option || part.options.length < 2} title={option && COPY.deleteIt(option.name)} onClick={deleteOption}>{COPY.remove}</button>
              </div>
            </div>
            </div>
          </div>
        )}
      </main>

      {mode === "draw" ? (
        <aside className={tonesOpen ? "side" : "side strip"}>
          {tonesOpen ? (
            <div className="heading">
              <span>{COPY.tones}</span>
              <button className="square" title={COPY.hideTones} aria-label={COPY.hideTones} aria-expanded onClick={() => setTonesOpen(false)}><FoldAwayIcon /></button>
            </div>
          ) : (
            <>
              <button className="square" title={COPY.showTones} aria-label={COPY.showTones} aria-expanded={false} onClick={() => setTonesOpen(true)}><FoldOutIcon /></button>
              {doc.tones.map((t) => (
                <ColourDot key={t.id} label={COPY.toneColour(t.name)} value={t.colour} onChange={(c) => recolour(t.id, c)} selected={t.id === tone.id} onSelect={() => setCharacter((c) => ({ ...c, toneId: t.id }))} />
              ))}
              <button className="dot plus" title={COPY.addTone} aria-label={COPY.addTone} onClick={addTone}>+</button>
              <button className="square" title={COPY.deleteTone(tone.name)} aria-label={COPY.deleteTone(tone.name)} disabled={doc.tones.length < 2} onClick={removeTone}><TrashIcon /></button>
              <button className="square" title={COPY.openCompare} aria-label={COPY.openCompare} onClick={openCompare}><GridIcon /></button>
            </>
          )}
          {tonesOpen && (
            <>
          <div className="tonecards">
            {doc.tones.map((t) => (
              <div className="tonecard" key={t.id}>
                <button className="option" aria-pressed={t.id === tone.id} onClick={() => setCharacter((c) => ({ ...c, toneId: t.id }))}>
                  <canvas width={CELL} height={CELL} ref={small(`tone:${t.id}`)} /><span>{t.name}</span>
                </button>
                <ColourDot label={COPY.toneColour(t.name)} value={t.colour} onChange={(c) => recolour(t.id, c)} />
              </div>
            ))}
            <button className="option add" onClick={addTone}><span className="empty">+</span><span>{COPY.addTone}</span></button>
          </div>
          <button className="small withicon" disabled={doc.tones.length < 2} onClick={removeTone}><TrashIcon /><span>{COPY.deleteTone(tone.name)}</span></button>
            </>
          )}
          {tonesOpen && <button className="withicon" onClick={openCompare}><GridIcon /><span>{COPY.openCompare}</span></button>}
        </aside>
      ) : (
        <aside className="side">
          <div className="pair">
            <button onClick={() => setDoc({ ...doc, character: randomCharacter(doc) })}>{COPY.random}</button>
            <button onClick={savePicture}>{COPY.savePicture}</button>
          </div>
          <label className="row two">
            <span>{COPY.name}</span>
            <input type="text" value={character.name ?? ""} placeholder={COPY.unnamed} onChange={(e) => setCharacter((c) => ({ ...c, name: e.target.value || undefined }))} />
          </label>
          <div className="heading">{COPY.skin}</div>
          {toneSwatches}
          <div className="heading">{COPY.hairColour}</div>
          {swatches(HAIR_COLOURS, character.hair, (hair) => setCharacter((c) => ({ ...c, hair })))}
          <div className="heading">{COPY.eyeColour}</div>
          {swatches(EYE_COLOURS, character.eyes, (eyes) => setCharacter((c) => ({ ...c, eyes })))}
          {doc.parts.some((p) => p.layers.some((l) => l.material === "brows")) && (
            <>
              <div className="heading">
                <span>{COPY.browColour}</span>
                <button className="small" aria-pressed={!character.brows} onClick={() => setCharacter((c) => ({ ...c, brows: undefined }))}>{COPY.matchHair}</button>
              </div>
              {swatches(HAIR_COLOURS, character.brows ?? character.hair, (brows) => setCharacter((c) => ({ ...c, brows })))}
            </>
          )}

          {doc.parts.map((p) => (
            <div className="group" key={p.id}>
              <div className="heading">{p.name}</div>
              <div className="tiles">
                {p.canBeEmpty && !p.many && (
                  <button className="option" aria-pressed={!pickOf(character, p)} onClick={() => setCharacter((c) => withPick(c, p.id, null))}>
                    <span className="empty" /><span>{COPY.none}</span>
                  </button>
                )}
                {p.options.map((o) => (
                  <button key={o.id} className="option" aria-pressed={wornOf(character, p).some((w) => w.id === o.id)} onClick={() => setCharacter((c) => (p.many ? toggled(c, p, o.id) : withPick(c, p.id, o.id)))}>
                    <canvas width={THUMB} height={THUMB} ref={small(`build:${o.id}`)} /><span>{o.name}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div className="group">
            <div className="heading">
              <span>{COPY.characters}</span>
              <button className="small" onClick={keepCharacter}>{COPY.keepCharacter}</button>
            </div>
            {doc.saved.map((s) => (
              <div className="kept" key={s.id}>
                <button className="small" onClick={() => setDoc({ ...doc, character: { picks: s.picks, hair: s.hair, eyes: s.eyes, brows: s.brows, toneId: s.toneId, name: s.name } })}>{s.name}</button>
                <button className="small" aria-label={COPY.deleteCharacter(s.name)} title={COPY.deleteCharacter(s.name)} onClick={() => window.confirm(COPY.askDelete(s.name)) && setDoc({ ...doc, saved: doc.saved.filter((x) => x.id !== s.id) })}>×</button>
              </div>
            ))}
          </div>
        </aside>
      )}

      {comparing && (
        <Compare
          doc={doc}
          columns={columns}
          view={view}
          setView={setView}
          setCompare={(compare) => { setDoc({ ...doc, compare }); setView(focusOn(doc, compare)); }}
          wear={(c) => setDoc({ ...doc, character: c })}
          small={small}
          focus={() => setView(focusOn(doc, doc.compare))}
          close={() => setComparing(false)}
        />
      )}
      {starting && (
        <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) setStarting(false); }}>
          <div className="window" role="dialog" aria-label={COPY.startFrom}>
            <div className="heading"><span>{COPY.startFrom}</span><button className="small" onClick={() => setStarting(false)}>{COPY.cancel}</button></div>
            <button onClick={() => addOption()}>{COPY.blank}</button>
            {part.options.filter((o) => cropOf(part, o)).map((o) => <button key={o.id} onClick={() => addOption(o)}>{COPY.copyOf(o.name)}</button>)}
          </div>
        </div>
      )}
      {adding && <NewPart doc={doc} add={addPart} close={() => setAdding(false)} />}
      {settings && <PartSettings doc={doc} part={part} setDoc={setDoc} forget={forget} close={() => setSettings(false)} />}
    </div>
  );
}
