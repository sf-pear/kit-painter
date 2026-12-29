import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { makeRamp, rampCss, rampGradient, BASE_AT, type Tone } from "./paint/ramp";
import { Painting } from "./paint/painting";
import type { Brush } from "./paint/surface";
import { createToneMapper } from "./paint/tone-map";
import { read, remove, write } from "./store";

/** The picture's size in pixels (a power of two, which keeps the small previews smooth). */
const SIZE = 1024;
const PREVIEW = 320;

const COPY = {
  brush: "Brush",
  eraser: "Eraser",
  undo: "Undo",
  redo: "Redo",
  clear: (slot: string) => `Clear ${slot}`,
  size: "Size",
  soft: "Soft edge",
  strength: "Strength",
  shade: "Shade",
  shadow: "Shadow",
  highlight: "Highlight",
  slots: "Slots",
  addSlot: "Add slot…",
  otherSlot: "Other…",
  nameSlot: "Name the slot",
  forward: "Bring forward",
  back: "Send back",
  remove: "Delete",
  deleteSlot: (slot: string) => `Delete ${slot} and what is drawn on it?`,
  slotColour: "Colour",
  skin: "Skin tone",
  own: "Own colour",
  tones: "Tones",
  addTone: "Add tone",
  colour: "Colour",
  savePicture: "Save picture",
  saveGrey: (slot: string) => `Save ${slot} grey`,
  saving: "Saving…",
  saved: "Saved",
  newTone: (n: number) => `Tone ${n}`,
} as const;

/** A slot of the kit, like Pixel Forge's: one part of the character, drawn on its own layer. `own`: its own colour; without one it takes the skin tone. */
type Slot = { id: string; name: string; own?: string | undefined };
/** Slots are kept back to front: the body first. */
type Doc = { tones: Tone[]; toneId: string; slots: Slot[]; slotId: string };
type Tool = { erase: boolean; size: number; soft: number; strength: number; shade: number };

/** Pixel Forge's built-in slot types, with the colour a new one starts in when it isn't skin. */
const SLOT_NAMES: readonly [string, string?][] = [
  ["Body"], ["Eyes", "#6a4a32"], ["Eyebrows", "#4a3326"], ["Nose"], ["Mouth"], ["Ears"], ["Hair", "#4a3326"], ["Beard", "#4a3326"],
  ["Hat", "#7b6aa8"], ["Shirt", "#6f8fb0"], ["Pants", "#5a5f73"], ["Shoes", "#5b4636"], ["Accessory", "#c9a04a"],
];
const OTHER_COLOUR = "#8a8f9c";

const START: Doc = {
  toneId: "medium",
  tones: [
    { id: "pale", name: "Pale", colour: "#f6ddd0" },
    { id: "medium", name: "Medium", colour: "#c68a5e" },
    { id: "deep", name: "Deep", colour: "#4a2a1e" },
    { id: "green", name: "Green", colour: "#8fae7a" },
  ],
  slots: [{ id: "body", name: "Body" }],
  slotId: "body",
};
const START_TOOL: Tool = { erase: false, size: 40, soft: 0.2, strength: 1, shade: Math.round(BASE_AT * 255) };

function isDoc(v: unknown): v is Doc {
  const d = v as Doc;
  return !!d && typeof d === "object" && Array.isArray(d.tones) && d.tones.length > 0 && typeof d.toneId === "string"
    && Array.isArray(d.slots) && d.slots.length > 0 && typeof d.slotId === "string";
}

const paintingKey = (slot: string) => `painting:${slot}`;
const fileName = (s: string) => s.toLowerCase().replace(/\s+/g, "-");

// bounded: emptied once it holds 200 ramps (dragging in a colour picker makes one per colour passed)
const rampCache = new Map<string, Uint8Array>();
function rampOf(colour: string): Uint8Array {
  let r = rampCache.get(colour);
  if (!r) {
    if (rampCache.size >= 200) rampCache.clear();
    rampCache.set(colour, (r = makeRamp(colour)));
  }
  return r;
}

function download(blob: Blob, name: string) {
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
  const [tool, setTool] = useState<Tool>(START_TOOL);
  const [steps, setSteps] = useState({ undo: false, redo: false });
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);

  const main = useRef<HTMLCanvasElement>(null);
  const previews = useRef(new Map<string, HTMLCanvasElement>());
  const docNow = useRef(doc);
  docNow.current = doc;
  const toolNow = useRef(tool);
  toolNow.current = tool;

  const tone = doc.tones.find((t) => t.id === doc.toneId) ?? doc.tones[0]!;
  const slot = doc.slots.find((s) => s.id === doc.slotId) ?? doc.slots[0]!;
  const ramp = rampOf(slot.own ?? tone.colour);

  // ----- showing: every view (the big one and each tone's small one) is the slots stacked, each through its ramp -----
  const frame = useRef(0);
  /** Slots whose layer changed since the graphics card last got it. */
  const stale = useRef(new Set<string>());
  const show = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      for (const id of stale.current) if (painting.has(id)) mapper.setLayer(id, painting.layer(id).canvas);
      stale.current.clear();
      const d = docNow.current;
      for (const t of d.tones) {
        const stack = d.slots.map((s) => ({ id: s.id, ramp: rampOf(s.own ?? t.colour) }));
        if (t.id === d.toneId && main.current) mapper.render(stack, main.current);
        const small = previews.current.get(t.id);
        if (small) mapper.render(stack, small);
      }
    });
  }, [mapper, painting]);
  useEffect(show, [show, doc, ready]);

  // ----- saving: in this browser, a moment after the last change; each slot's layer is its own picture -----
  const saveTimer = useRef(0);
  const unsaved = useRef(new Set<string>());
  const saveSoon = useCallback((slotId: string) => {
    unsaved.current.add(slotId);
    setSaving(true);
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      const ids = [...unsaved.current];
      unsaved.current.clear();
      try {
        for (const id of ids) if (painting.has(id)) await write(paintingKey(id), await painting.layer(id).png());
      } finally {
        if (!unsaved.current.size) setSaving(false);
      }
    }, 600);
  }, [painting]);
  useEffect(() => {
    void (async () => {
      const saved = await read<unknown>("doc");
      const d = isDoc(saved) ? saved : START;
      for (const s of d.slots) {
        // "painting" is the one layer kept before there were slots: it becomes the body.
        const picture = (await read<Blob>(paintingKey(s.id))) ?? (s.id === "body" ? await read<Blob>("painting") : undefined);
        if (!picture) continue;
        painting.layer(s.id).load(await createImageBitmap(picture));
        stale.current.add(s.id);
      }
      setDoc(d);
      setReady(true);
    })();
  }, [painting]);
  useEffect(() => { if (ready) void write("doc", doc); }, [doc, ready]);

  const changed = useCallback((slotId: string | undefined) => {
    setSteps({ undo: painting.canUndo, redo: painting.canRedo });
    if (!slotId) return;
    stale.current.add(slotId);
    show();
    saveSoon(slotId);
  }, [painting, show, saveSoon]);
  const undo = useCallback(() => changed(painting.undo()), [painting, changed]);
  const redo = useCallback(() => changed(painting.redo()), [painting, changed]);

  // ----- drawing: always on the chosen slot's layer -----
  const drawing = useRef<{ pointer: number; slot: string } | null>(null);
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
    if ((e.pointerType === "touch" && penSeen.current) || e.button !== 0 || drawing.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const id = slot.id;
    drawing.current = { pointer: e.pointerId, slot: id };
    const brush: Brush = { ...toolNow.current };
    painting.remember(id);
    painting.layer(id).begin(brush, ...at(e), pressure(e));
    stale.current.add(id);
    show();
  };
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drawing.current;
    if (d?.pointer !== e.pointerId) return;
    const native = e.nativeEvent;
    const points = native.getCoalescedEvents?.() ?? [];
    for (const p of points.length ? points : [native]) painting.layer(d.slot).move(...at(p), pressure(p));
    stale.current.add(d.slot);
    show();
  };
  const up = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drawing.current;
    if (d?.pointer !== e.pointerId) return;
    drawing.current = null;
    painting.layer(d.slot).end();
    changed(d.slot);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const k = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && k === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.metaKey || e.ctrlKey) && k === "y") { e.preventDefault(); redo(); }
      else if (k === "b") setTool((t) => ({ ...t, erase: false }));
      else if (k === "e") setTool((t) => ({ ...t, erase: true }));
      else if (k === "[") setTool((t) => ({ ...t, size: Math.max(1, t.size - 4) }));
      else if (k === "]") setTool((t) => ({ ...t, size: Math.min(300, t.size + 4) }));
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

  // ----- slots -----
  const editSlot = (change: Partial<Slot>) => setDoc((d) => ({ ...d, slots: d.slots.map((s) => (s.id === slot.id ? { ...s, ...change } : s)) }));
  const addSlot = (picked: string) => {
    const name = (picked === COPY.otherSlot ? window.prompt(COPY.nameSlot) : picked)?.trim();
    if (!name) return;
    const usual = SLOT_NAMES.find(([n]) => n === name);
    const id = crypto.randomUUID();
    // A new slot goes in front of the chosen one, like a new layer.
    setDoc((d) => {
      const i = d.slots.findIndex((s) => s.id === d.slotId);
      const slots = [...d.slots];
      slots.splice(i + 1, 0, { id, name, own: usual ? usual[1] : OTHER_COLOUR });
      return { ...d, slots, slotId: id };
    });
  };
  const moveSlot = (by: 1 | -1) =>
    setDoc((d) => {
      const i = d.slots.findIndex((s) => s.id === d.slotId), j = i + by;
      if (i < 0 || j < 0 || j >= d.slots.length) return d;
      const slots = [...d.slots];
      [slots[i], slots[j]] = [slots[j]!, slots[i]!];
      return { ...d, slots };
    });
  const deleteSlot = () => {
    if (doc.slots.length < 2 || !window.confirm(COPY.deleteSlot(slot.name))) return;
    painting.drop(slot.id);
    mapper.dropLayer(slot.id);
    unsaved.current.delete(slot.id);
    void remove(paintingKey(slot.id));
    setSteps({ undo: painting.canUndo, redo: painting.canRedo });
    setDoc((d) => {
      const slots = d.slots.filter((s) => s.id !== slot.id);
      return { ...d, slots, slotId: slots[Math.max(0, d.slots.findIndex((s) => s.id === slot.id) - 1)]!.id };
    });
  };
  const slotAt = doc.slots.findIndex((s) => s.id === slot.id);
  const unusedNames = SLOT_NAMES.map(([n]) => n).filter((n) => !doc.slots.some((s) => s.name === n));

  // ----- tones -----
  const recolour = (colour: string) => setDoc((d) => ({ ...d, tones: d.tones.map((t) => (t.id === d.toneId ? { ...t, colour } : t)) }));
  const addTone = () =>
    setDoc((d) => {
      const id = crypto.randomUUID();
      return { ...d, toneId: id, tones: [...d.tones, { id, name: COPY.newTone(d.tones.length + 1), colour: tone.colour }] };
    });
  const removeTone = () =>
    setDoc((d) => {
      if (d.tones.length < 2) return d;
      const tones = d.tones.filter((t) => t.id !== d.toneId);
      return { ...d, tones, toneId: tones[0]!.id };
    });

  const savePicture = () => main.current?.toBlob((b) => b && download(b, `kit-${fileName(tone.name)}.png`), "image/png");
  const saveGrey = async () => download(await painting.layer(slot.id).png(), `kit-${fileName(slot.name)}-grey.png`);

  const slider = (label: string, value: number, min: number, max: number, set: (v: number) => void, shown: string) => (
    <label className="row">
      <span>{label}</span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => set(Number(e.target.value))} />
      <span className="num">{shown}</span>
    </label>
  );

  return (
    <div className="app">
      <aside className="tools">
        <div className="pair">
          <button aria-pressed={!tool.erase} onClick={() => setTool({ ...tool, erase: false })}>{COPY.brush}</button>
          <button aria-pressed={tool.erase} onClick={() => setTool({ ...tool, erase: true })}>{COPY.eraser}</button>
        </div>
        <div className="pair">
          <button disabled={!steps.undo} onClick={undo}>{COPY.undo}</button>
          <button disabled={!steps.redo} onClick={redo}>{COPY.redo}</button>
        </div>

        <div className="group">
          <div className="heading">{COPY.shade}</div>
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

        <div className="group slots">
          <div className="heading">{COPY.slots}</div>
          <div className="list">
            {/* Front on top, like a layer list. */}
            {[...doc.slots].reverse().map((s) => (
              <button key={s.id} className="slot" aria-pressed={s.id === slot.id} onClick={() => setDoc({ ...doc, slotId: s.id })}>
                <i style={{ background: s.own ?? tone.colour }} />{s.name}
              </button>
            ))}
          </div>
          <select className="add" value="" onChange={(e) => addSlot(e.target.value)}>
            <option value="" disabled>{COPY.addSlot}</option>
            {unusedNames.map((n) => <option key={n}>{n}</option>)}
            <option>{COPY.otherSlot}</option>
          </select>
          <div className="trio">
            <button className="small" title={COPY.forward} aria-label={COPY.forward} disabled={slotAt >= doc.slots.length - 1} onClick={() => moveSlot(1)}>↑</button>
            <button className="small" title={COPY.back} aria-label={COPY.back} disabled={slotAt <= 0} onClick={() => moveSlot(-1)}>↓</button>
            <button className="small" disabled={doc.slots.length < 2} onClick={deleteSlot}>{COPY.remove}</button>
          </div>
          <div className="heading">{COPY.slotColour}</div>
          <div className="pair">
            <button className="small" aria-pressed={!slot.own} onClick={() => editSlot({ own: undefined })}>{COPY.skin}</button>
            <button className="small" aria-pressed={!!slot.own} onClick={() => editSlot({ own: slot.own ?? OTHER_COLOUR })}>{COPY.own}</button>
          </div>
          <input type="color" disabled={!slot.own} value={slot.own ?? tone.colour} onChange={(e) => editSlot({ own: e.target.value })} />
        </div>

        <div className="group end">
          <button onClick={() => { painting.remember(slot.id); painting.layer(slot.id).clear(); changed(slot.id); }}>{COPY.clear(slot.name)}</button>
          <button onClick={savePicture}>{COPY.savePicture}</button>
          <button onClick={() => void saveGrey()}>{COPY.saveGrey(slot.name)}</button>
          <div className="status">{saving ? COPY.saving : COPY.saved}</div>
        </div>
      </aside>

      <main className="stage">
        <canvas
          ref={main}
          className="painting"
          width={SIZE}
          height={SIZE}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onContextMenu={(e) => e.preventDefault()}
        />
      </main>

      <aside className="tones">
        <div className="heading">
          <span>{COPY.tones}</span>
          <button className="small" title={COPY.addTone} aria-label={COPY.addTone} onClick={addTone}>+</button>
        </div>
        <div className="current">
          <label className="row">
            <span>{COPY.colour}</span>
            <input type="color" value={tone.colour} onChange={(e) => recolour(e.target.value)} />
          </label>
          <button className="small" disabled={doc.tones.length < 2} onClick={removeTone}>{COPY.remove}</button>
        </div>
        <div className="strip">
          {doc.tones.map((t) => (
            <button key={t.id} className="tone" aria-pressed={t.id === doc.toneId} onClick={() => setDoc({ ...doc, toneId: t.id })}>
              <canvas
                width={PREVIEW}
                height={PREVIEW}
                ref={(el) => { if (el) previews.current.set(t.id, el); else previews.current.delete(t.id); }}
              />
              <span><i style={{ background: t.colour }} />{t.name}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}
