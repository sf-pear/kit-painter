import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { MATERIALS, rampCss, rampGradient, rampOf, type Material } from "./paint/ramp";
import { Painting } from "./paint/painting";
import type { Brush } from "./paint/surface";
import { createToneMapper } from "./paint/tone-map";
import { read, remove, write } from "./store";
import {
  EYE_COLOURS, HAIR_COLOURS, LOOKS, START, USUAL_PARTS, greyOf, leaderOf, pickOf, randomLook, readDoc, readKitFile, stackOf, withPick,
  type Doc, type KitFile, type Look, type Part,
} from "./kit";
import { COPY, MATERIAL_NAMES } from "./copy";
import { exportForGodot } from "./export";

/** Every drawing's size in pixels. */
export const SIZE = 768;
const PREVIEW = 256;

type Mode = "draw" | "build";
type Tool = { erase: boolean; size: number; soft: number; strength: number; shade: number };
const START_TOOL: Tool = { erase: false, size: 24, soft: 0.2, strength: 1, shade: Math.round(MATERIALS.skin.base * 255) };

const paintingKey = (option: string) => `painting:${option}`;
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

  const main = useRef<HTMLCanvasElement>(null);
  const grey = useRef<HTMLCanvasElement>(null);
  const previews = useRef(new Map<string, HTMLCanvasElement>());
  const now = useRef({ doc, mode, tool });
  now.current = { doc, mode, tool };

  const tone = doc.tones.find((t) => t.id === doc.toneId) ?? doc.tones[0]!;
  const part = doc.parts.find((p) => p.id === doc.partId) ?? doc.parts[0]!;
  const look = doc.looks[doc.lookAt] ?? doc.looks[0]!;
  const option = pickOf(look, part);
  const ramp = rampOf(part.material, { skin: tone.colour, hair: look.hair, eyes: look.eyes });

  // ----- showing: every view is the look's options stacked, each through its material's ramp -----
  const frame = useRef(0);
  /** Options whose layer changed since the graphics card last got it. */
  const stale = useRef(new Set<string>());
  const show = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      for (const id of stale.current) if (painting.has(id)) mapper.setLayer(id, painting.layer(id).canvas);
      stale.current.clear();
      const { doc: d, mode: m } = now.current;
      const p = d.parts.find((x) => x.id === d.partId) ?? d.parts[0]!;
      const shown = d.looks[d.lookAt] ?? d.looks[0]!;
      const drawn = pickOf(shown, p);
      const skin = (d.tones.find((t) => t.id === d.toneId) ?? d.tones[0]!).colour;
      if (main.current) mapper.render(stackOf(d.parts, shown, skin), main.current);
      if (grey.current) mapper.render(greyOf(drawn), grey.current);
      d.looks.forEach((l, i) => {
        // While drawing, every column shows the option being drawn, on its own combination of the other parts.
        const column = m === "draw" && drawn ? withPick(d.parts, l, p.id, drawn.id) : l;
        for (const t of d.tones) {
          const small = previews.current.get(`${i}:${t.id}`);
          if (small) mapper.render(stackOf(d.parts, column, t.colour), small);
        }
      });
    });
  }, [mapper, painting]);
  useEffect(show, [show, doc, mode, ready]);

  // ----- saving: in this browser, a moment after the last change; each option's layer is its own picture -----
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
        for (const one of ids) if (painting.has(one)) await write(paintingKey(one), await painting.layer(one).png());
      } finally {
        if (!unsaved.current.size) setSaving(false);
      }
    }, 600);
  }, [painting]);

  /** Replaces everything with a kit from a file. */
  const openKit = useCallback(async (kit: KitFile) => {
    for (const id of painting.ids()) { painting.drop(id); mapper.dropLayer(id); void remove(paintingKey(id)); }
    unsaved.current.clear();
    for (const [id, url] of Object.entries(kit.pictures)) {
      const picture = await createImageBitmap(await (await fetch(url)).blob());
      painting.layer(id).load(picture);
      stale.current.add(id);
      saveSoon(id);
    }
    setSteps({ undo: false, redo: false });
    setDoc(kit.doc);
  }, [painting, mapper, saveSoon]);

  useEffect(() => {
    void (async () => {
      // ?kit=<address>: opens a kit file from the web (how an example is linked to).
      const linked = new URLSearchParams(location.search).get("kit");
      if (linked) {
        history.replaceState(null, "", location.pathname);
        const kit = readKitFile(await (await fetch(linked)).text().catch(() => ""));
        if (kit) { await openKit(kit); setReady(true); return; }
      }
      const d = readDoc(await read<unknown>("doc")) ?? START;
      for (const o of d.parts.flatMap((p) => p.options)) {
        // "painting" is the one layer kept before there were parts: it becomes the first face.
        const picture = (await read<Blob>(paintingKey(o.id))) ?? (o.id === "body" ? await read<Blob>("painting") : undefined);
        if (!picture) continue;
        painting.layer(o.id).load(await createImageBitmap(picture));
        stale.current.add(o.id);
      }
      setDoc(d);
      setReady(true);
    })();
  }, [painting, openKit]);
  useEffect(() => { if (ready) void write("doc", doc); }, [doc, ready]);

  const changed = useCallback((id: string | undefined) => {
    setSteps({ undo: painting.canUndo, redo: painting.canRedo });
    if (!id) return;
    stale.current.add(id);
    show();
    saveSoon(id);
  }, [painting, show, saveSoon]);
  const undo = useCallback(() => changed(painting.undo()), [painting, changed]);
  const redo = useCallback(() => changed(painting.redo()), [painting, changed]);

  // ----- drawing: always on the chosen part's option shown in the chosen look -----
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
    if (mode !== "draw" || !option || (e.pointerType === "touch" && penSeen.current) || e.button !== 0 || drawing.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = { pointer: e.pointerId, id: option.id };
    const brush: Brush = { ...now.current.tool };
    painting.remember(option.id);
    painting.layer(option.id).begin(brush, ...at(e), pressure(e));
    stale.current.add(option.id);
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

  // ----- looks -----
  const editLook = (change: (l: Look, d: Doc) => Look) =>
    setDoc((d) => ({ ...d, looks: d.looks.map((l, i) => (i === d.lookAt ? change(l, d) : l)) }));
  const pick = (partId: string, optionId: string | null) => editLook((l, d) => withPick(d.parts, l, partId, optionId));

  // ----- parts and their options -----
  const choosePart = (p: Part) => {
    // Drawing needs something to draw on: a part left off in this look shows its first option again.
    setDoc((d) => {
      const l = d.looks[d.lookAt]!;
      const looks = pickOf(l, p) ? d.looks : d.looks.map((x, i) => (i === d.lookAt ? withPick(d.parts, x, p.id, p.options[0]!.id) : x));
      return { ...d, partId: p.id, looks };
    });
    if (p.material !== part.material) setTool((t) => ({ ...t, shade: Math.round(MATERIALS[p.material].base * 255) }));
  };
  const editPart = (change: Partial<Part>) => setDoc((d) => ({ ...d, parts: d.parts.map((p) => (p.id === part.id ? { ...p, ...change } : p)) }));
  const addPart = (picked: string) => {
    const name = (picked === COPY.otherPart ? window.prompt(COPY.namePart) : picked)?.trim();
    if (!name) return;
    const usual = USUAL_PARTS.find((u) => u.name === name);
    const id = crypto.randomUUID();
    const made: Part = { id, name, material: usual?.material ?? "plain", canBeEmpty: usual?.canBeEmpty, options: [{ id: crypto.randomUUID(), name: `${name} 1` }] };
    // A new part goes in front of the chosen one, like a new layer.
    setDoc((d) => {
      const parts = [...d.parts];
      parts.splice(d.parts.findIndex((p) => p.id === d.partId) + 1, 0, made);
      return { ...d, parts, partId: id };
    });
    setTool((t) => ({ ...t, shade: Math.round(MATERIALS[made.material].base * 255) }));
  };
  const movePart = (by: 1 | -1) =>
    setDoc((d) => {
      const i = d.parts.findIndex((p) => p.id === d.partId), j = i + by;
      if (i < 0 || j < 0 || j >= d.parts.length) return d;
      const parts = [...d.parts];
      [parts[i], parts[j]] = [parts[j]!, parts[i]!];
      return { ...d, parts };
    });
  const forget = (ids: string[]) => {
    for (const id of ids) { painting.drop(id); mapper.dropLayer(id); unsaved.current.delete(id); void remove(paintingKey(id)); }
    setSteps({ undo: painting.canUndo, redo: painting.canRedo });
  };
  const deletePart = () => {
    if (doc.parts.length < 2 || !window.confirm(COPY.deletePart(part.name))) return;
    forget(part.options.map((o) => o.id));
    setDoc((d) => {
      const parts = d.parts.filter((p) => p.id !== part.id);
      return { ...d, parts, partId: parts[Math.max(0, d.parts.findIndex((p) => p.id === part.id) - 1)]!.id };
    });
  };
  const addOption = () => {
    const id = crypto.randomUUID();
    const taken = new Set(part.options.map((o) => o.name));
    let n = part.options.length + 1;
    while (taken.has(`${part.name} ${n}`)) n++;
    setDoc((d) => ({
      ...d,
      parts: d.parts.map((p) => (p.id === part.id ? { ...p, options: [...p.options, { id, name: `${part.name} ${n}` }] } : p)),
      looks: d.looks.map((l, i) => (i === d.lookAt ? { ...l, picks: { ...l.picks, [part.id]: id } } : l)),
    }));
  };
  const renameOption = () => {
    if (!option) return;
    const name = window.prompt(COPY.nameOption, option.name)?.trim();
    if (name) editPart({ options: part.options.map((o) => (o.id === option.id ? { ...o, name } : o)) });
  };
  const deleteOption = () => {
    if (!option || part.options.length < 2 || !window.confirm(COPY.deleteOption(option.name))) return;
    forget([option.id]);
    editPart({ options: part.options.filter((o) => o.id !== option.id) });
  };
  const picker = useRef<HTMLInputElement>(null);
  const kitPicker = useRef<HTMLInputElement>(null);
  const bringIn = async (file: File | undefined) => {
    if (!file || !option) return;
    const picture = await createImageBitmap(file);
    painting.remember(option.id);
    painting.layer(option.id).bringIn(picture, picture.width, picture.height);
    changed(option.id);
  };
  const partAt = doc.parts.findIndex((p) => p.id === part.id);
  const unusedNames = USUAL_PARTS.map((u) => u.name).filter((n) => !doc.parts.some((p) => p.name === n));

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

  // ----- files -----
  const pictures = () => Object.fromEntries(doc.parts.flatMap((p) => p.options).filter((o) => painting.has(o.id)).map((o) => [o.id, painting.layer(o.id).canvas.toDataURL("image/png")]));
  const saveKit = () => download(new Blob([JSON.stringify({ kit: 1, size: SIZE, doc, pictures: pictures() } satisfies KitFile)], { type: "application/json" }), "character.kit.json");
  const openKitFile = async (file: File | undefined) => {
    if (!file) return;
    const kit = readKitFile(await file.text());
    if (!kit) { window.alert(COPY.notAKit); return; }
    if (painting.ids().length && !window.confirm(COPY.replaceKit)) return;
    await openKit(kit);
  };
  const savePicture = () => main.current?.toBlob((b) => b && download(b, `character-${fileName(tone.name)}.png`), "image/png");
  const saveGrey = async () => option && download(await painting.layer(option.id).png(), `${fileName(part.name)}-${fileName(option.name)}.png`);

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
      <input type="color" value={value} onChange={(e) => set(e.target.value)} />
    </div>
  );
  const lookTabs = (
    <div className="looks">
      {doc.looks.map((_, i) => (
        <button key={i} className="small" aria-pressed={i === doc.lookAt} onClick={() => setDoc({ ...doc, lookAt: i })}>{COPY.look(i + 1)}</button>
      ))}
    </div>
  );

  return (
    <div className={`app ${mode}`}>
      <header className="top">
        <strong>{COPY.app}</strong>
        <div className="pill">
          <button className="small" aria-pressed={mode === "draw"} onClick={() => setMode("draw")}>{COPY.draw}</button>
          <button className="small" aria-pressed={mode === "build"} onClick={() => setMode("build")}>{COPY.build}</button>
        </div>
        <span className="status">{saving ? COPY.saving : COPY.saved}</span>
        <span className="gap" />
        <button className="small" onClick={() => kitPicker.current?.click()}>{COPY.openKit}</button>
        <button className="small" onClick={saveKit}>{COPY.saveKit}</button>
        <button className="small" onClick={() => void exportForGodot(doc, painting)}>{COPY.exportGodot}</button>
        <input ref={kitPicker} type="file" accept=".json,application/json" hidden onChange={(e) => { void openKitFile(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { void bringIn(e.target.files?.[0]); e.target.value = ""; }} />
      </header>

      {mode === "draw" && (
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

          <div className="group">
            <div className="heading">{COPY.parts}</div>
            <div className="list">
              {/* Front on top, like a layer list. */}
              {[...doc.parts].reverse().map((p) => (
                <button key={p.id} className="part" aria-pressed={p.id === part.id} onClick={() => choosePart(p)}>
                  <span>{p.name}</span><em>{p.options.length}</em>
                </button>
              ))}
            </div>
            <select className="add" value="" onChange={(e) => addPart(e.target.value)}>
              <option value="" disabled>{COPY.addPart}</option>
              {unusedNames.map((n) => <option key={n}>{n}</option>)}
              <option>{COPY.otherPart}</option>
            </select>
            <div className="trio">
              <button className="small" title={COPY.forward} aria-label={COPY.forward} disabled={partAt >= doc.parts.length - 1} onClick={() => movePart(1)}>↑</button>
              <button className="small" title={COPY.back} aria-label={COPY.back} disabled={partAt <= 0} onClick={() => movePart(-1)}>↓</button>
              <button className="small" disabled={doc.parts.length < 2} onClick={deletePart}>{COPY.remove}</button>
            </div>
            <label className="row two">
              <span>{COPY.material}</span>
              <select value={part.material} onChange={(e) => editPart({ material: e.target.value as Material })}>
                {(Object.keys(MATERIALS) as Material[]).map((m) => <option key={m} value={m}>{MATERIAL_NAMES[m]}</option>)}
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={!!part.canBeEmpty} onChange={(e) => editPart({ canBeEmpty: e.target.checked || undefined })} />
              {COPY.canBeEmpty}
            </label>
          </div>

          <div className="group">
            <div className="heading">
              <span>{COPY.options(part.name)}</span>
              <button className="small" title={COPY.addOption} aria-label={COPY.addOption} onClick={addOption}>+</button>
            </div>
            <div className="wrap">
              {part.options.map((o) => (
                <button key={o.id} className="small" aria-pressed={o.id === option?.id} onClick={() => pick(part.id, o.id)}>{o.name}</button>
              ))}
            </div>
            <div className="pair">
              <button className="small" disabled={!option} onClick={renameOption}>{COPY.rename}</button>
              <button className="small" disabled={!option || part.options.length < 2} onClick={deleteOption}>{COPY.remove}</button>
            </div>
            <button className="small" disabled={!option} onClick={() => picker.current?.click()}>{COPY.openPicture}</button>
            <button className="small" disabled={!option} onClick={() => { if (option) { painting.remember(option.id); painting.layer(option.id).clear(); changed(option.id); } }}>{COPY.clear}</button>
            <button className="small" disabled={!option} onClick={() => void saveGrey()}>{COPY.saveGrey}</button>
          </div>
        </aside>
      )}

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

      {mode === "draw" ? (
        <aside className="side">
          <div className="heading">{COPY.grey(option?.name ?? part.name)}</div>
          <canvas ref={grey} className="grey" width={PREVIEW} height={PREVIEW} />

          <div className="heading">
            <span>{COPY.tones}</span>
            <button className="small" title={COPY.addTone} aria-label={COPY.addTone} onClick={addTone}>+</button>
          </div>
          <div className="current">
            <input type="color" aria-label={COPY.colour} value={tone.colour} onChange={(e) => recolour(e.target.value)} />
            <button className="small" disabled={doc.tones.length < 2} onClick={removeTone}>{COPY.remove}</button>
          </div>

          <div className="heading">{COPY.combinations}</div>
          {lookTabs}
          <div className="grid" style={{ gridTemplateColumns: `repeat(${LOOKS}, 1fr)` }}>
            {doc.tones.map((t) =>
              doc.looks.map((_, i) => (
                <button
                  key={`${i}:${t.id}`}
                  className="cell"
                  aria-pressed={i === doc.lookAt && t.id === doc.toneId}
                  aria-label={`${COPY.look(i + 1)} · ${t.name}`}
                  onClick={() => setDoc({ ...doc, lookAt: i, toneId: t.id })}
                >
                  <canvas width={PREVIEW} height={PREVIEW} ref={(el) => { if (el) previews.current.set(`${i}:${t.id}`, el); else previews.current.delete(`${i}:${t.id}`); }} />
                </button>
              )),
            )}
          </div>
        </aside>
      ) : (
        <aside className="side">
          {lookTabs}
          <div className="pair">
            <button onClick={() => setDoc({ ...doc, looks: doc.looks.map((l, i) => (i === doc.lookAt ? randomLook(doc.parts) : l)), toneId: doc.tones[Math.floor(Math.random() * doc.tones.length)]!.id })}>{COPY.random}</button>
            <button onClick={savePicture}>{COPY.savePicture}</button>
          </div>

          <div className="heading">{COPY.skin}</div>
          <div className="swatches">
            {doc.tones.map((t) => (
              <button key={t.id} className="swatch" style={{ background: t.colour }} aria-pressed={t.id === doc.toneId} aria-label={t.name} title={t.name} onClick={() => setDoc({ ...doc, toneId: t.id })} />
            ))}
          </div>
          <div className="heading">{COPY.hairColour}</div>
          {swatches(HAIR_COLOURS, look.hair, (hair) => editLook((l) => ({ ...l, hair })))}
          <div className="heading">{COPY.eyeColour}</div>
          {swatches(EYE_COLOURS, look.eyes, (eyes) => editLook((l) => ({ ...l, eyes })))}

          {doc.parts.filter((p) => !leaderOf(doc.parts, p)).map((p) => (
            <div className="group" key={p.id}>
              <div className="heading">{p.name}</div>
              <div className="wrap">
                {p.canBeEmpty && <button className="small" aria-pressed={!pickOf(look, p)} onClick={() => pick(p.id, null)}>{COPY.none}</button>}
                {p.options.map((o) => (
                  <button key={o.id} className="small" aria-pressed={pickOf(look, p)?.id === o.id} onClick={() => pick(p.id, o.id)}>{o.name}</button>
                ))}
              </div>
            </div>
          ))}
        </aside>
      )}
    </div>
  );
}
