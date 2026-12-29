import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { MATERIALS, rampCss, rampGradient, rampOf } from "./paint/ramp";
import { Painting } from "./paint/painting";
import type { Brush } from "./paint/surface";
import { createToneMapper, type Crop } from "./paint/tone-map";
import { read, remove, write } from "./store";
import {
  COMPARE_EYES, COMPARE_HAIR, EYE_COLOURS, HAIR_COLOURS, START, USUAL_PARTS, columnsOf, greyOf, newPart, pickOf, pictureKey, pictureKeys,
  randomCharacter, readDoc, readKitFile, skinOf, stackOf, withPick,
  type Character, type Doc, type KitFile, type Layer, type Option, type Part,
} from "./kit";
import { COPY } from "./copy";
import { exportForGodot } from "./export";
import { PartSettings } from "./PartSettings";

/** Every drawing's size in pixels. */
export const SIZE = 768;
const CELL = 192;
const THUMB = 144;

type Mode = "draw" | "build";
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

  const main = useRef<HTMLCanvasElement>(null);
  const grey = useRef<HTMLCanvasElement>(null);
  /** The small canvases: grid cells ("cell:<column>:<tone>") and option thumbnails ("option:<id>"). */
  const smalls = useRef(new Map<string, HTMLCanvasElement>());
  const small = (key: string) => (el: HTMLCanvasElement | null) => { if (el) smalls.current.set(key, el); else smalls.current.delete(key); };
  const now = useRef({ doc, tool });
  now.current = { doc, tool };

  const part = doc.parts.find((p) => p.id === doc.partId) ?? doc.parts[0]!;
  const layer = part.layers.find((l) => l.id === doc.layerId) ?? part.layers[0]!;
  const character = doc.character;
  const option = pickOf(character, part);
  const target = option ? pictureKey(option, layer) : undefined;
  const tone = doc.tones.find((t) => t.id === character.toneId) ?? doc.tones[0]!;
  const ramp = rampOf(layer.material, { skin: tone.colour, hair: character.hair, eyes: character.eyes });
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
      if (main.current) mapper.render(stackOf(d, c, skinOf(d, c)), main.current);
      if (grey.current) mapper.render(greyOf(pickOf(c, p), l), grey.current);
      for (const column of columnsOf(d)) {
        for (const t of d.tones) {
          const cell = smalls.current.get(`cell:${column.key}:${t.id}`);
          if (cell) mapper.render(stackOf(d, column.character, t.colour), cell);
        }
      }
      for (const o of p.options) {
        const thumb = smalls.current.get(`option:${o.id}`);
        if (thumb) mapper.render(stackOf(d, withPick(c, p.id, o.id), skinOf(d, c), p), thumb, cropOf(p, o));
      }
    });
  }, [mapper, painting, cropOf]);
  useEffect(show, [show, doc, mode, ready]);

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
    if (mode !== "draw" || !target || (e.pointerType === "touch" && penSeen.current) || e.button !== 0 || drawing.current) return;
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
  /** A layer of another material starts on that material's own colour. */
  const shadeFor = (next: Layer) => { if (next.material !== layer.material) setTool((t) => ({ ...t, shade: Math.round(MATERIALS[next.material].base * 255) })); };

  // ----- the character, parts and options -----
  const setCharacter = (change: (c: Character) => Character) => setDoc((d) => ({ ...d, character: change(d.character) }));
  const choosePart = (p: Part) => {
    const next = p.layers[p.layers.length - 1]!;
    setDoc((d) => ({ ...d, partId: p.id, layerId: next.id }));
    shadeFor(next);
  };
  const chooseLayer = (l: Layer) => { setDoc((d) => ({ ...d, layerId: l.id })); shadeFor(l); };
  const addPart = (picked: string) => {
    const name = (picked === COPY.otherPart ? window.prompt(COPY.namePart) : picked)?.trim();
    if (name) setDoc((d) => newPart(d, name));
  };
  const addOption = () => {
    const id = crypto.randomUUID();
    const taken = new Set(part.options.map((o) => o.name));
    let n = part.options.length + 1;
    while (taken.has(`${part.name} ${n}`)) n++;
    setDoc((d) => ({
      ...d,
      parts: d.parts.map((p) => (p.id === part.id ? { ...p, options: [...p.options, { id, name: `${part.name} ${n}` }] } : p)),
      character: withPick(d.character, part.id, id),
    }));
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
  const recolour = (colour: string) => setDoc((d) => ({ ...d, tones: d.tones.map((t) => (t.id === tone.id ? { ...t, colour } : t)) }));
  const addTone = () =>
    setDoc((d) => {
      const id = crypto.randomUUID();
      return { ...d, tones: [...d.tones, { id, name: COPY.newTone(d.tones.length + 1), colour: tone.colour }], character: { ...d.character, toneId: id } };
    });
  const removeTone = () =>
    setDoc((d) => {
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
  const savePicture = () => main.current?.toBlob((b) => b && download(b, `character-${fileName(tone.name)}.png`), "image/png");
  const saveGrey = async () => target && option && download(await painting.layer(target).png(), `${fileName(part.name)}-${fileName(option.name)}-${fileName(layer.name)}.png`);

  // ----- characters kept in Build -----
  const keepCharacter = () => {
    const name = window.prompt(COPY.nameCharacter, COPY.character(doc.saved.length + 1))?.trim();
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
      <input type="color" value={value} onChange={(e) => set(e.target.value)} />
    </div>
  );
  const toneSwatches = (
    <div className="swatches">
      {doc.tones.map((t) => (
        <button key={t.id} className="swatch" style={{ background: t.colour }} aria-pressed={t.id === tone.id} aria-label={t.name} title={t.name} onClick={() => setCharacter((c) => ({ ...c, toneId: t.id }))} />
      ))}
    </div>
  );
  const unusedNames = USUAL_PARTS.map((u) => u.name).filter((n) => !doc.parts.some((p) => p.name === n));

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
          <div className="group end">
            <div className="heading">{COPY.grey(layer.name)}</div>
            <canvas ref={grey} className="grey" width={CELL} height={CELL} />
            <button className="small" disabled={!target} onClick={() => picker.current?.click()}>{COPY.openPicture}</button>
            <button className="small" disabled={!target} onClick={() => void saveGrey()}>{COPY.saveGrey}</button>
            <button className="small" disabled={!target} onClick={() => { if (target) { painting.remember(target); painting.layer(target).clear(); changed(target); } }}>{COPY.clear}</button>
          </div>
        </aside>
      )}

      <main className="middle">
        <div className="stage">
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
        </div>

        {mode === "draw" && (
          <div className="dock">
            <div className="tabs">
              {doc.parts.map((p) => (
                <button key={p.id} className="small" aria-pressed={p.id === part.id} onClick={() => choosePart(p)}>{p.name}</button>
              ))}
              <select className="add" value="" aria-label={COPY.addPart} onChange={(e) => addPart(e.target.value)}>
                <option value="" disabled>{COPY.addPart}</option>
                {unusedNames.map((n) => <option key={n}>{n}</option>)}
                <option>{COPY.otherPart}</option>
              </select>
              <span className="gap" />
              {part.layers.length > 1 && (
                <div className="pill" role="group" aria-label={COPY.layer}>
                  {part.layers.map((l) => (
                    <button key={l.id} className="small" aria-pressed={l.id === layer.id} onClick={() => chooseLayer(l)}>{l.name}</button>
                  ))}
                </div>
              )}
              <button className="small" onClick={() => setSettings(true)}>{COPY.partSettings(part.name)}</button>
            </div>
            <div className="options">
              {part.canBeEmpty && (
                <button className="option" aria-pressed={!option} onClick={() => setCharacter((c) => withPick(c, part.id, null))}>
                  <span className="empty" /><span>{COPY.none}</span>
                </button>
              )}
              {part.options.map((o) => (
                <button key={o.id} className="option" aria-pressed={o.id === option?.id} onClick={() => setCharacter((c) => withPick(c, part.id, o.id))}>
                  <canvas width={THUMB} height={THUMB} ref={small(`option:${o.id}`)} /><span>{o.name}</span>
                </button>
              ))}
              <button className="option add" onClick={addOption}><span className="empty">+</span><span>{COPY.addOption}</span></button>
              <span className="gap" />
              <div className="stackv">
                <button className="small" disabled={!option} onClick={renameOption}>{COPY.rename}</button>
                <button className="small" disabled={!option || part.options.length < 2} onClick={deleteOption}>{COPY.remove}</button>
              </div>
            </div>
          </div>
        )}
      </main>

      {mode === "draw" ? (
        <aside className="side">
          <div className="heading">
            <span>{COPY.tones}</span>
            <button className="small" title={COPY.addTone} aria-label={COPY.addTone} onClick={addTone}>+</button>
          </div>
          {toneSwatches}
          <div className="current">
            <label className="row two">
              <span>{COPY.toneColour(tone.name)}</span>
              <input type="color" value={tone.colour} onChange={(e) => recolour(e.target.value)} />
            </label>
            <button className="small" disabled={doc.tones.length < 2} onClick={removeTone}>{COPY.remove}</button>
          </div>

          <label className="row two">
            <span className="heading">{COPY.compare}</span>
            <select value={doc.compare} onChange={(e) => setDoc({ ...doc, compare: e.target.value })}>
              {doc.parts.map((p) => <option key={p.id} value={p.id}>{COPY.everyOption(p.name)}</option>)}
              <option value={COMPARE_HAIR}>{COPY.hairColours}</option>
              <option value={COMPARE_EYES}>{COPY.eyeColours}</option>
            </select>
          </label>
          <div className="gridwrap">
            <div className="grid" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(84px, 1fr))` }}>
              {columns.map((c) => (
                <div key={c.key} className="colname">
                  {c.name || <i style={{ background: c.key }} />}
                </div>
              ))}
              {doc.tones.map((t) =>
                columns.map((c) => (
                  <button key={`${c.key}:${t.id}`} className="cell" aria-label={`${c.name || c.key} · ${t.name}`} onClick={() => setDoc({ ...doc, character: { ...c.character, toneId: t.id } })}>
                    <canvas width={CELL} height={CELL} ref={small(`cell:${c.key}:${t.id}`)} />
                  </button>
                )),
              )}
            </div>
          </div>
        </aside>
      ) : (
        <aside className="side">
          <div className="pair">
            <button onClick={() => setDoc({ ...doc, character: randomCharacter(doc) })}>{COPY.random}</button>
            <button onClick={savePicture}>{COPY.savePicture}</button>
          </div>
          <div className="heading">{COPY.skin}</div>
          {toneSwatches}
          <div className="heading">{COPY.hairColour}</div>
          {swatches(HAIR_COLOURS, character.hair, (hair) => setCharacter((c) => ({ ...c, hair })))}
          <div className="heading">{COPY.eyeColour}</div>
          {swatches(EYE_COLOURS, character.eyes, (eyes) => setCharacter((c) => ({ ...c, eyes })))}

          {doc.parts.map((p) => (
            <div className="group" key={p.id}>
              <div className="heading">{p.name}</div>
              <div className="wrap">
                {p.canBeEmpty && <button className="small" aria-pressed={!pickOf(character, p)} onClick={() => setCharacter((c) => withPick(c, p.id, null))}>{COPY.none}</button>}
                {p.options.map((o) => (
                  <button key={o.id} className="small" aria-pressed={pickOf(character, p)?.id === o.id} onClick={() => setCharacter((c) => withPick(c, p.id, o.id))}>{o.name}</button>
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
                <button className="small" onClick={() => setDoc({ ...doc, character: { picks: s.picks, hair: s.hair, eyes: s.eyes, toneId: s.toneId } })}>{s.name}</button>
                <button className="small" aria-label={COPY.deleteCharacter(s.name)} title={COPY.deleteCharacter(s.name)} onClick={() => setDoc({ ...doc, saved: doc.saved.filter((x) => x.id !== s.id) })}>×</button>
              </div>
            ))}
          </div>
        </aside>
      )}

      {settings && <PartSettings doc={doc} part={part} setDoc={setDoc} forget={forget} close={() => setSettings(false)} />}
    </div>
  );
}
