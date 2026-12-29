import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { makeRamp, rampCss, rampGradient, BASE_AT, type Tone } from "./paint/ramp";
import { Surface, type Brush } from "./paint/surface";
import { createToneMapper } from "./paint/tone-map";
import { read, write } from "./store";

/** The painting's size in pixels (a power of two, which keeps the small previews smooth). */
const SIZE = 1024;
const PREVIEW = 320;

const COPY = {
  brush: "Brush",
  eraser: "Eraser",
  undo: "Undo",
  redo: "Redo",
  clear: "Clear",
  size: "Size",
  soft: "Soft edge",
  strength: "Strength",
  shade: "Shade",
  shadow: "Shadow",
  highlight: "Highlight",
  tones: "Tones",
  addTone: "Add tone",
  remove: "Delete",
  colour: "Colour",
  savePicture: "Save picture",
  saveGrey: "Save grey",
  saving: "Saving…",
  saved: "Saved",
  newTone: (n: number) => `Tone ${n}`,
} as const;

type Doc = { tones: Tone[]; toneId: string };
type Tool = { erase: boolean; size: number; soft: number; strength: number; shade: number };

const START: Doc = {
  toneId: "beige",
  tones: [
    { id: "porcelain", name: "Porcelain", colour: "#f3d3c1" },
    { id: "beige", name: "Warm beige", colour: "#e0ac86" },
    { id: "tan", name: "Tan", colour: "#c68a5e" },
    { id: "brown", name: "Brown", colour: "#8d5a3b" },
    { id: "deep", name: "Deep", colour: "#5a3626" },
    { id: "moss", name: "Moss", colour: "#8fae7a" },
  ],
};
const START_TOOL: Tool = { erase: false, size: 40, soft: 0.2, strength: 1, shade: Math.round(BASE_AT * 255) };

const isDoc = (v: unknown): v is Doc =>
  !!v && typeof v === "object" && Array.isArray((v as Doc).tones) && (v as Doc).tones.length > 0 && typeof (v as Doc).toneId === "string";

function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function App() {
  const [surface] = useState(() => new Surface(SIZE, SIZE));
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

  const ramps = useMemo(() => new Map(doc.tones.map((t) => [t.id, makeRamp(t.colour)])), [doc.tones]);
  const rampsNow = useRef(ramps);
  rampsNow.current = ramps;
  const tone = doc.tones.find((t) => t.id === doc.toneId) ?? doc.tones[0]!;
  const ramp = ramps.get(tone.id)!;

  // ----- showing: every view (the big one and each tone's small one) is redrawn from the one grey painting -----
  const frame = useRef(0);
  const show = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      mapper.setSource(surface.canvas);
      const d = docNow.current;
      for (const t of d.tones) {
        const r = rampsNow.current.get(t.id);
        if (!r) continue;
        if (t.id === d.toneId && main.current) mapper.draw(r, main.current);
        const small = previews.current.get(t.id);
        if (small) mapper.draw(r, small);
      }
    });
  }, [mapper, surface]);
  useEffect(show, [show, doc, ready]);

  // ----- saving: in this browser, a moment after the last change -----
  const saveTimer = useRef(0);
  const savePainting = useCallback(() => {
    setSaving(true);
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      try { await write("painting", await surface.png()); } finally { setSaving(false); }
    }, 600);
  }, [surface]);
  useEffect(() => {
    void (async () => {
      const [saved, painting] = await Promise.all([read<unknown>("doc"), read<Blob>("painting")]);
      if (isDoc(saved)) setDoc(saved);
      if (painting) surface.load(await createImageBitmap(painting));
      setReady(true);
    })();
  }, [surface]);
  useEffect(() => { if (ready) void write("doc", doc); }, [doc, ready]);

  const changed = useCallback(() => {
    setSteps({ undo: surface.canUndo, redo: surface.canRedo });
    show();
    savePainting();
  }, [surface, show, savePainting]);
  const undo = useCallback(() => { surface.undo(); changed(); }, [surface, changed]);
  const redo = useCallback(() => { surface.redo(); changed(); }, [surface, changed]);

  // ----- drawing -----
  const drawing = useRef<number | null>(null);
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
    if ((e.pointerType === "touch" && penSeen.current) || e.button !== 0 || drawing.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = e.pointerId;
    const brush: Brush = { ...toolNow.current };
    surface.begin(brush, ...at(e), pressure(e));
    show();
  };
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (drawing.current !== e.pointerId) return;
    const native = e.nativeEvent;
    const points = native.getCoalescedEvents?.() ?? [];
    for (const p of points.length ? points : [native]) surface.move(...at(p), pressure(p));
    show();
  };
  const up = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (drawing.current !== e.pointerId) return;
    drawing.current = null;
    surface.end();
    changed();
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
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

  // ----- tones -----
  const setTone = (id: string) => setDoc((d) => ({ ...d, toneId: id }));
  const recolour = (colour: string) => setDoc((d) => ({ ...d, tones: d.tones.map((t) => (t.id === d.toneId ? { ...t, colour } : t)) }));
  const addTone = () =>
    setDoc((d) => {
      const id = crypto.randomUUID();
      return { toneId: id, tones: [...d.tones, { id, name: COPY.newTone(d.tones.length + 1), colour: tone.colour }] };
    });
  const removeTone = () =>
    setDoc((d) => {
      if (d.tones.length < 2) return d;
      const tones = d.tones.filter((t) => t.id !== d.toneId);
      return { tones, toneId: tones[0]!.id };
    });

  const savePicture = () => main.current?.toBlob((b) => b && download(b, `kit-${tone.name.toLowerCase().replace(/\s+/g, "-")}.png`), "image/png");
  const saveGrey = async () => download(await surface.png(), "kit-grey.png");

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

        <div className="group end">
          <button onClick={() => { surface.clear(); changed(); }}>{COPY.clear}</button>
          <button onClick={savePicture}>{COPY.savePicture}</button>
          <button onClick={() => void saveGrey()}>{COPY.saveGrey}</button>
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
            <button key={t.id} className="tone" aria-pressed={t.id === doc.toneId} onClick={() => setTone(t.id)}>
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
